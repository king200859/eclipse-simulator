"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { EarthShaderEclipseState, MoonShaderEclipseState } from "./eclipseGeometry";
import { buildProceduralSun, type ProceduralSunRig } from "./SolarModel";

export type GlobeKind = "sun" | "earth" | "moon" | "venus";

interface CelestialGlobeProps {
  kind: GlobeKind;
  label: string;
  earthEclipse?: EarthShaderEclipseState;
  moonEclipse?: MoonShaderEclipseState;
  /** Live normalized sunlight direction [x, y, z] in globe camera frame (default Sun on left [-0.92, 0.14, 0.36]). */
  sunDirection?: [number, number, number];
  /** Optional dynamic axial tilt override in degrees (used in Earth Seasons scene). */
  axialTiltDeg?: number;
  /** Optional multiplier for axial rotation speed (e.g. faster visible diurnal spin in Seasons). */
  spinMultiplier?: number;
  /** Optional exact Y rotation angle (radians) for tidally-locked synchronous rotation (e.g. Moon in Phases). */
  lockedRotationY?: number;
}

// Obliquities relative to the ecliptic plane & base angular velocities (positive = prograde west->east, negative = retrograde east->west)
const SETTINGS: Record<GlobeKind, { tilt: number; speed: number; texture: string | null }> = {
  sun: { tilt: 7.25, speed: 0.0018, texture: null },
  earth: { tilt: 23.44, speed: 0.0036, texture: "/textures/earth-day-2k.jpg" },
  moon: { tilt: 1.54, speed: 0.0036 / 27.32, texture: "/textures/moon-2k.jpg" }, // Tidally locked (~27.32x slower than Earth)
  venus: { tilt: 2.64, speed: -0.0038, texture: null }, // Retrograde (177.36 deg axial tilt) + 4-day retrograde cloud super-rotation
};

const EARTH_VERTEX = `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;
  varying vec3 vObjPos;
  void main() {
    vUv = uv;
    vObjPos = position;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const EARTH_FRAGMENT = `
  uniform sampler2D uDayMap;
  uniform sampler2D uCloudMap;
  uniform float uCloudShift;
  uniform vec3 uSunDir;
  uniform float uShadowActive;
  uniform vec2 uShadowCenter;
  uniform float uUmbraRadius;
  uniform float uPenumbraRadius;
  uniform float uShadowIntensity;
  uniform float uIsAnnular;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;
  varying vec3 vObjPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(uSunDir);

    vec3 dayTex = texture2D(uDayMap, vUv).rgb;
    vec2 cloudUv = vec2(fract(vUv.x + uCloudShift), vUv.y);
    float cloud = texture2D(uCloudMap, cloudUv).r;

    float isOcean = smoothstep(0.05, 0.22, dayTex.b - max(dayTex.r, dayTex.g * 0.94));
    float isLand = 1.0 - isOcean;

    float ndotl = dot(N, L);
    float dayFactor = smoothstep(-0.14, 0.24, ndotl);
    float diffuse = max(ndotl, 0.0);

    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(N, H), 0.0), 32.0) * isOcean * (1.0 - cloud * 0.85) * 0.42 * dayFactor;

    float eclipseDim = 1.0;
    if (uShadowActive > 0.5) {
      vec2 surfPos = vViewNormal.xy;
      float d = length(surfPos - uShadowCenter);
      float penMask = 1.0 - smoothstep(uUmbraRadius * 0.85, max(uPenumbraRadius, uUmbraRadius + 0.05), d);
      float umbMask = 1.0 - smoothstep(uUmbraRadius * 0.35, max(uUmbraRadius, 0.03), d);
      float umbraDarkness = mix(0.92, 0.52, uIsAnnular);
      float shadowFactor = clamp(penMask * 0.55 + umbMask * umbraDarkness, 0.0, 0.95) * uShadowIntensity * dayFactor;
      eclipseDim = 1.0 - shadowFactor;
    }

    vec3 litSurface = dayTex * (0.09 + diffuse * 1.28) + vec3(0.75, 0.88, 1.0) * spec;
    vec3 cloudColor = vec3(0.96, 0.98, 1.0) * (0.07 + diffuse * 1.18);
    vec3 color = mix(litSurface, cloudColor, cloud * 0.58) * eclipseDim;

    float twilight = exp(-pow((ndotl + 0.02) / 0.13, 2.0)) * (1.0 - uShadowIntensity * 0.4);
    color += vec3(0.92, 0.44, 0.18) * twilight * 0.26;

    float nightFactor = smoothstep(0.08, -0.25, ndotl);
    color += dayTex * vec3(0.04, 0.07, 0.14) * nightFactor;

    vec2 cityGrid = floor(vUv * vec2(210.0, 105.0));
    float citySpark = step(0.915, hash21(cityGrid)) * hash21(cityGrid + 13.7);
    float latMask = 1.0 - smoothstep(0.32, 0.46, abs(vUv.y - 0.5));
    float cities = citySpark * isLand * latMask * (1.0 - cloud * 0.7) * nightFactor;
    color += vec3(1.0, 0.78, 0.42) * cities * 0.72;

    float fresnel = pow(1.0 - max(dot(normalize(vViewNormal), V), 0.0), 3.1);
    float atmoSun = 0.24 + 0.76 * smoothstep(-0.35, 0.45, ndotl);
    color += vec3(0.24, 0.62, 1.0) * fresnel * atmoSun * 0.95 * (0.35 + 0.65 * eclipseDim);

    gl_FragColor = vec4(color, 1.0);
  }
`;

const MOON_VERTEX = `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MOON_FRAGMENT = `
  uniform sampler2D uMap;
  uniform vec3 uSunDir;
  uniform float uEclipseActive;
  uniform vec2 uShadowOffset;
  uniform float uUmbraRadius;
  uniform float uPenumbraRadius;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    vec3 tex = texture2D(uMap, vUv).rgb;
    float lum = dot(tex, vec3(0.299, 0.587, 0.114));

    float eps = 0.0022;
    float lumR = dot(texture2D(uMap, vUv + vec2(eps, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
    float lumU = dot(texture2D(uMap, vUv + vec2(0.0, eps)).rgb, vec3(0.299, 0.587, 0.114));
    vec3 bumpN = normalize(vWorldNormal + vec3((lum - lumR) * 1.9, (lum - lumU) * 1.9, 0.0));

    vec3 L = normalize(uSunDir);
    vec3 V = normalize(vViewDir);
    float ndotl = dot(bumpN, L);

    float diffuse = max(ndotl, 0.0);
    float regolith = pow(diffuse, 0.82);

    vec3 baseLit = tex * (0.045 + regolith * 1.38);
    baseLit += tex * vec3(0.06, 0.09, 0.15) * smoothstep(0.15, -0.45, ndotl);

    vec3 color = baseLit;
    if (uEclipseActive > 0.5) {
      vec2 discPos = vViewNormal.xy;
      float d = length(discPos - uShadowOffset);

      float penumbraMask = 1.0 - smoothstep(uUmbraRadius * 0.92, uPenumbraRadius, d);
      float umbraMask = 1.0 - smoothstep(uUmbraRadius * 0.82, uUmbraRadius * 1.06, d);
      float umbraDepth = clamp(1.0 - d / max(uUmbraRadius, 0.1), 0.0, 1.0);

      color *= mix(1.0, 0.42, penumbraMask * 0.72);

      vec3 bloodGlow = tex * mix(vec3(0.76, 0.25, 0.09), vec3(0.32, 0.055, 0.025), pow(umbraDepth, 0.85));
      float ozoneBand = exp(-pow((d - uUmbraRadius * 0.97) / 0.12, 2.0));
      bloodGlow += tex * vec3(0.14, 0.28, 0.36) * ozoneBand * 0.35;

      color = mix(color, bloodGlow * (0.45 + 0.55 * (0.25 + regolith)), umbraMask);
    }

    float rim = pow(1.0 - max(dot(normalize(vViewNormal), V), 0.0), 4.0);
    color += vec3(0.32, 0.36, 0.44) * rim * 0.14;

    gl_FragColor = vec4(color, 1.0);
  }
`;

// Procedural 3D Venus: dense creamy-amber sulfuric-acid super-rotating cloud chevrons + thick Cytherean atmosphere
const VENUS_VERTEX = `
  varying vec3 vObjPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;
  void main() {
    vObjPos = position;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const VENUS_FRAGMENT = `
  uniform vec3 uSunDir;
  uniform float uTime;
  varying vec3 vObjPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float vnoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbmV(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = p * 2.15 + vec3(1.7, 3.2, 0.9);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 p = normalize(vObjPos);
    // Super-rotating Y-shaped equatorial cloud chevron bands flowing strictly retrograde (east->west) with Venus
    float chevron = p.y * 5.2 + sin(atan(p.z, p.x) * 2.0 - abs(p.y) * 3.8 - uTime * 0.18) * 0.55;
    float band1 = fbmV(vec3(p.x * 2.4, chevron, p.z * 2.4));
    float band2 = fbmV(vec3(p.x * 4.5 + band1 * 1.4, p.y * 8.0, p.z * 4.5));

    vec3 cream = vec3(0.95, 0.87, 0.68);
    vec3 ochre = vec3(0.82, 0.62, 0.36);
    vec3 deepBand = vec3(0.58, 0.38, 0.20);

    vec3 cloudAlbedo = mix(deepBand, ochre, smoothstep(0.22, 0.62, band1));
    cloudAlbedo = mix(cloudAlbedo, cream, smoothstep(0.45, 0.85, band2));

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(uSunDir);
    float ndotl = dot(N, L);
    float diffuse = pow(max(ndotl, 0.0), 0.78);

    // Thick atmosphere scatters warm amber light slightly past the terminator
    float wrapLight = smoothstep(-0.28, 0.32, ndotl);
    vec3 color = cloudAlbedo * (0.04 + diffuse * 1.25 + wrapLight * 0.14);

    // Golden-amber Cytherean atmospheric aureole on the limb
    float fresnel = pow(1.0 - max(dot(normalize(vViewNormal), V), 0.0), 2.7);
    float sunLimb = 0.32 + 0.68 * smoothstep(-0.35, 0.45, ndotl);
    color += vec3(1.0, 0.76, 0.38) * fresnel * sunLimb * 0.88;

    gl_FragColor = vec4(color, 1.0);
  }
`;

export function CelestialGlobe({
  kind,
  label,
  earthEclipse,
  moonEclipse,
  sunDirection,
  axialTiltDeg,
  spinMultiplier = 1,
  lockedRotationY,
}: CelestialGlobeProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const globeGroupRef = useRef<THREE.Group | null>(null);
  const earthUniformsRef = useRef<Record<string, THREE.IUniform> | null>(null);
  const earthAtmoUniformsRef = useRef<Record<string, THREE.IUniform> | null>(null);
  const moonUniformsRef = useRef<Record<string, THREE.IUniform> | null>(null);
  const venusUniformsRef = useRef<Record<string, THREE.IUniform> | null>(null);

  const latestEarthRef = useRef(earthEclipse);
  const latestMoonRef = useRef(moonEclipse);
  const latestSunDirRef = useRef(sunDirection);
  const latestTiltRef = useRef(axialTiltDeg);
  const latestSpinMultRef = useRef(spinMultiplier);
  const latestLockedRotYRef = useRef(lockedRotationY);

  useEffect(() => {
    latestSpinMultRef.current = spinMultiplier;
  }, [spinMultiplier]);

  useEffect(() => {
    latestLockedRotYRef.current = lockedRotationY;
  }, [lockedRotationY]);

  // Sync dynamic eclipse shader uniforms at 60fps without recreating the WebGL context
  useEffect(() => {
    latestEarthRef.current = earthEclipse;
    const u = earthUniformsRef.current;
    if (!u || !earthEclipse) return;
    u.uShadowActive.value = earthEclipse.active ? 1.0 : 0.0;
    (u.uShadowCenter.value as THREE.Vector2).set(earthEclipse.shadowX, earthEclipse.shadowY);
    u.uUmbraRadius.value = earthEclipse.umbraRadius;
    u.uPenumbraRadius.value = earthEclipse.penumbraRadius;
    u.uShadowIntensity.value = earthEclipse.intensity;
    u.uIsAnnular.value = earthEclipse.isAnnular ? 1.0 : 0.0;
  }, [earthEclipse]);

  useEffect(() => {
    latestMoonRef.current = moonEclipse;
    const u = moonUniformsRef.current;
    if (!u || !moonEclipse) return;
    u.uEclipseActive.value = moonEclipse.active ? 1.0 : 0.0;
    (u.uShadowOffset.value as THREE.Vector2).set(moonEclipse.shadowOffsetX, moonEclipse.shadowOffsetY);
    u.uUmbraRadius.value = moonEclipse.umbraRadius;
    u.uPenumbraRadius.value = moonEclipse.penumbraRadius;
  }, [moonEclipse]);

  // Sync live directional Sun lighting (used in Phases, Seasons, Transit, Eclipses)
  useEffect(() => {
    latestSunDirRef.current = sunDirection;
    const dir = sunDirection
      ? new THREE.Vector3(sunDirection[0], sunDirection[1], sunDirection[2]).normalize()
      : new THREE.Vector3(-0.92, 0.14, 0.36).normalize();

    if (earthUniformsRef.current) {
      (earthUniformsRef.current.uSunDir.value as THREE.Vector3).copy(dir);
    }
    if (earthAtmoUniformsRef.current) {
      (earthAtmoUniformsRef.current.uSunDir.value as THREE.Vector3).copy(dir);
    }
    if (moonUniformsRef.current) {
      (moonUniformsRef.current.uSunDir.value as THREE.Vector3).copy(dir);
    }
    if (venusUniformsRef.current) {
      (venusUniformsRef.current.uSunDir.value as THREE.Vector3).copy(dir);
    }
  }, [sunDirection]);

  // Sync dynamic axial tilt (e.g. Seasons 黄赤交角 slider)
  useEffect(() => {
    latestTiltRef.current = axialTiltDeg;
    if (globeGroupRef.current) {
      const deg = axialTiltDeg ?? SETTINGS[kind].tilt;
      globeGroupRef.current.rotation.z = THREE.MathUtils.degToRad(deg);
    }
  }, [axialTiltDeg, kind]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.z = kind === "sun" ? 6.8 : kind === "earth" ? 4.4 : 4.1;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      premultipliedAlpha: false,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setClearAlpha(0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = kind === "sun" ? 1.15 : 1.08;
    renderer.domElement.setAttribute("aria-label", label);
    renderer.domElement.setAttribute("role", "img");
    container.appendChild(renderer.domElement);

    const loader = new THREE.TextureLoader();
    const extraTextures: THREE.Texture[] = [];
    let mainMap: THREE.Texture | null = null;
    if (SETTINGS[kind].texture) {
      mainMap = loader.load(SETTINGS[kind].texture);
      mainMap.colorSpace = THREE.SRGBColorSpace;
      mainMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
      mainMap.wrapS = THREE.RepeatWrapping;
    }

    const globeGroup = new THREE.Group();
    globeGroup.rotation.z = THREE.MathUtils.degToRad(latestTiltRef.current ?? SETTINGS[kind].tilt);
    globeGroupRef.current = globeGroup;
    scene.add(globeGroup);

    const initSunDir = latestSunDirRef.current
      ? new THREE.Vector3(latestSunDirRef.current[0], latestSunDirRef.current[1], latestSunDirRef.current[2]).normalize()
      : new THREE.Vector3(-0.92, 0.14, 0.36).normalize();

    let sunRig: ProceduralSunRig | null = null;
    let sphereMesh: THREE.Mesh | null = null;

    if (kind === "sun") {
      sunRig = buildProceduralSun(scene, globeGroup);
    } else if (kind === "earth") {
      const sphereGeo = new THREE.SphereGeometry(1, 96, 64);
      const cloudMap = loader.load("/textures/earth-clouds-2k.jpg");
      cloudMap.wrapS = THREE.RepeatWrapping;
      cloudMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
      extraTextures.push(cloudMap);

      const initEarth = latestEarthRef.current;
      const earthUniforms: Record<string, THREE.IUniform> = {
        uDayMap: { value: mainMap },
        uCloudMap: { value: cloudMap },
        uCloudShift: { value: 0 },
        uSunDir: { value: initSunDir.clone() },
        uShadowActive: { value: initEarth?.active ? 1.0 : 0.0 },
        uShadowCenter: { value: new THREE.Vector2(initEarth?.shadowX ?? 0, initEarth?.shadowY ?? 0) },
        uUmbraRadius: { value: initEarth?.umbraRadius ?? 0.16 },
        uPenumbraRadius: { value: initEarth?.penumbraRadius ?? 0.7 },
        uShadowIntensity: { value: initEarth?.intensity ?? 0 },
        uIsAnnular: { value: initEarth?.isAnnular ? 1.0 : 0.0 },
      };
      earthUniformsRef.current = earthUniforms;

      const earthMat = new THREE.ShaderMaterial({
        uniforms: earthUniforms,
        vertexShader: EARTH_VERTEX,
        fragmentShader: EARTH_FRAGMENT,
      });
      sphereMesh = new THREE.Mesh(sphereGeo, earthMat);
      sphereMesh.rotation.y = 2.6;
      globeGroup.add(sphereMesh);

      const atmoUniforms: Record<string, THREE.IUniform> = { uSunDir: { value: initSunDir.clone() } };
      earthAtmoUniformsRef.current = atmoUniforms;
      const atmoGeo = new THREE.SphereGeometry(1.13, 64, 48);
      const atmoMat = new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        uniforms: atmoUniforms,
        vertexShader: `
          varying vec3 vWorldNormal;
          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          void main() {
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vViewNormal = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vViewDir = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform vec3 uSunDir;
          varying vec3 vWorldNormal;
          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          void main() {
            float rim = pow(clamp(0.68 - dot(normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0), 2.6);
            float sunSide = 0.22 + 0.78 * smoothstep(-0.35, 0.55, dot(normalize(vWorldNormal), normalize(uSunDir)));
            gl_FragColor = vec4(0.24, 0.66, 1.0, rim * sunSide * 0.78);
          }
        `,
      });
      globeGroup.add(new THREE.Mesh(atmoGeo, atmoMat));
    } else if (kind === "venus") {
      const sphereGeo = new THREE.SphereGeometry(1, 84, 56);
      const venusUniforms: Record<string, THREE.IUniform> = {
        uSunDir: { value: initSunDir.clone() },
        uTime: { value: 0 },
      };
      venusUniformsRef.current = venusUniforms;
      const venusMat = new THREE.ShaderMaterial({
        uniforms: venusUniforms,
        vertexShader: VENUS_VERTEX,
        fragmentShader: VENUS_FRAGMENT,
      });
      sphereMesh = new THREE.Mesh(sphereGeo, venusMat);
      globeGroup.add(sphereMesh);
    } else {
      const sphereGeo = new THREE.SphereGeometry(1, 96, 64);
      const initMoon = latestMoonRef.current;
      const moonUniforms: Record<string, THREE.IUniform> = {
        uMap: { value: mainMap },
        uSunDir: { value: initSunDir.clone() },
        uEclipseActive: { value: initMoon?.active ? 1.0 : 0.0 },
        uShadowOffset: { value: new THREE.Vector2(initMoon?.shadowOffsetX ?? 10, initMoon?.shadowOffsetY ?? 0) },
        uUmbraRadius: { value: initMoon?.umbraRadius ?? 2.5 },
        uPenumbraRadius: { value: initMoon?.penumbraRadius ?? 4.5 },
      };
      moonUniformsRef.current = moonUniforms;

      const moonMat = new THREE.ShaderMaterial({
        uniforms: moonUniforms,
        vertexShader: MOON_VERTEX,
        fragmentShader: MOON_FRAGMENT,
      });
      sphereMesh = new THREE.Mesh(sphereGeo, moonMat);
      sphereMesh.rotation.y = 1.2;
      globeGroup.add(sphereMesh);
    }

    let lastW = 0;
    let lastH = 0;
    const resize = () => {
      if (!container) return;
      const w = Math.max(1, Math.round(container.clientWidth));
      const h = Math.max(1, Math.round(container.clientHeight));
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      // Immediately render synchronously so WebGL drawing buffer is never cleared to blank between frames
      renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frameId = 0;
    let elapsed = 0;
    let lastNow = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      if (!reducedMotion) {
        elapsed += dt;
        const spinMult = latestSpinMultRef.current;
        if (sunRig) {
          sunRig.update(elapsed, dt);
        }
        if (sphereMesh && latestLockedRotYRef.current === undefined) {
          sphereMesh.rotation.y += SETTINGS[kind].speed * 60 * dt * spinMult;
        }
        if (earthUniformsRef.current) {
          const curShift = earthUniformsRef.current.uCloudShift.value as number;
          earthUniformsRef.current.uCloudShift.value = (curShift + dt * 0.0045 * Math.max(1, spinMult * 0.45)) % 1.0;
        }
        if (venusUniformsRef.current) {
          venusUniformsRef.current.uTime.value = elapsed;
        }
      }
      if (sphereMesh && latestLockedRotYRef.current !== undefined) {
        sphereMesh.rotation.y = latestLockedRotYRef.current;
      }
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(draw);
    };
    frameId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      globeGroupRef.current = null;
      earthUniformsRef.current = null;
      earthAtmoUniformsRef.current = null;
      moonUniformsRef.current = null;
      venusUniformsRef.current = null;
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
          obj.geometry?.dispose?.();
          const m = obj.material as THREE.Material;
          m?.dispose?.();
        }
      });
      mainMap?.dispose();
      for (const tex of extraTextures) tex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [kind, label]);

  return <div className={`globe-canvas globe-${kind}`} ref={hostRef} />;
}
