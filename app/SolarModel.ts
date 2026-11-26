import * as THREE from "three";

const NOISE_GLSL = `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm(vec3 p) {
  float val = 0.0;
  float amp = 0.52;
  float freq = 1.0;
  for (int i = 0; i < 5; i++) {
    val += amp * snoise(p * freq);
    freq *= 2.08;
    amp *= 0.49;
  }
  return val;
}
`;

// Layer 1: High-detail 3D procedural solar photosphere (convective granulation, active faculae, sunspots, physical blackbody ramp & Eddington limb darkening)
const PHOTOSPHERE_VERTEX = `
  varying vec3 vObjPos;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vObjPos = position;
    vNormalView = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PHOTOSPHERE_FRAGMENT = `
  uniform float uTime;
  varying vec3 vObjPos;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  ${NOISE_GLSL}

  // Physically inspired solar blackbody palette: deep crimson-orange -> molten amber -> radiant gold -> incandescent cream-white
  vec3 solarBlackbody(float t) {
    vec3 c0 = vec3(0.32, 0.055, 0.008); // dark intergranular lane / sunspot penumbra
    vec3 c1 = vec3(0.84, 0.24, 0.028);  // fiery orange-red plasma
    vec3 c2 = vec3(1.00, 0.56, 0.11);   // golden amber photosphere
    vec3 c3 = vec3(1.00, 0.84, 0.42);   // hot luminous yellow-gold
    vec3 c4 = vec3(1.00, 0.97, 0.88);   // incandescent solar core / active faculae

    vec3 col = mix(c0, c1, smoothstep(0.0, 0.26, t));
    col = mix(col, c2, smoothstep(0.24, 0.54, t));
    col = mix(col, c3, smoothstep(0.52, 0.82, t));
    col = mix(col, c4, smoothstep(0.78, 1.04, t));
    return col;
  }

  void main() {
    vec3 p = normalize(vObjPos);
    float t = uTime * 0.12;

    // Domain-warped supergranulation plasma currents
    vec3 warp = vec3(
      fbm(p * 2.4 + vec3(t, -t * 0.6, 0.0)),
      fbm(p * 2.4 + vec3(-t * 0.7, t * 0.5, 4.2)),
      fbm(p * 2.4 + vec3(2.1, t * 0.4, -t * 0.8))
    );

    // Fine convective solar granulation cells (high frequency ridged noise)
    float superCells = fbm(p * 3.8 + warp * 0.62 + vec3(t * 0.35));
    float midGranules = 1.0 - abs(snoise(p * 11.5 + warp * 0.85 - vec3(0.0, t * 0.55, 0.0)));
    float fineGranules = 1.0 - abs(snoise(p * 24.0 + warp * 0.45 + vec3(t * 0.7)));
    float microTexture = snoise(p * 44.0 + vec3(t * 0.9)) * 0.5 + 0.5;

    float granulation = 0.48 + superCells * 0.22 + pow(midGranules, 1.6) * 0.24 + pow(fineGranules, 1.8) * 0.14 + (microTexture - 0.5) * 0.08;

    // Active magnetic regions (bright faculae filaments concentrated around solar active latitudes +-10..32 deg)
    float latBand = exp(-pow((abs(p.y) - 0.28) / 0.22, 2.0));
    float activityField = fbm(p * 3.1 + warp * 0.4 + vec3(11.3, 0.0, -t * 0.2));
    float faculae = smoothstep(0.26, 0.68, activityField) * latBand;

    // Delicate realistic sunspot umbrae inside intense magnetic pockets
    float spotNoise = snoise(p * 5.2 + warp * 0.35 + vec3(7.4, -2.1, 3.8));
    float sunspot = smoothstep(0.68, 0.84, spotNoise) * latBand;

    // Viewing angle for Eddington limb darkening
    float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
    float limbDarkening = 0.28 + 0.72 * pow(ndotv, 0.54);

    // Combine temperature map
    float temp = granulation;
    temp += faculae * 0.34;
    temp -= sunspot * 0.52;
    // Slight bright magnetic ring around sunspots (plage)
    float plage = smoothstep(0.56, 0.70, spotNoise) * (1.0 - sunspot) * latBand;
    temp += plage * 0.22;

    // Apply physical limb darkening (center hotter/brighter white-gold, limb cooler deep fiery orange)
    float finalTemp = clamp(temp * (0.46 + 0.64 * limbDarkening), 0.02, 1.08);
    vec3 color = solarBlackbody(finalTemp);

    // Subtle luminous boost at solar disc center for authentic HDR star brilliance
    float coreRadiant = pow(ndotv, 1.55) * (0.28 + 0.22 * fineGranules);
    color += vec3(1.0, 0.92, 0.72) * coreRadiant;

    // Fiery ionized chromosphere rim transition right at the edge
    float chromoRim = pow(1.0 - ndotv, 3.4);
    float rimTurbulence = 0.65 + 0.35 * snoise(p * 14.0 + vec3(t * 1.4));
    color = mix(color, vec3(1.25, 0.42, 0.08) * rimTurbulence, chromoRim * 0.72);

    gl_FragColor = vec4(color, 1.0);
  }
`;

// Layer 2: Thin glowing turbulent chromosphere plasma shell hugging the solar limb
const CHROMOSPHERE_VERTEX = `
  uniform float uTime;
  varying vec3 vObjPos;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vObjPos = position;
    vNormalView = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CHROMOSPHERE_FRAGMENT = `
  uniform float uTime;
  varying vec3 vObjPos;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  ${NOISE_GLSL}

  void main() {
    vec3 p = normalize(vObjPos);
    float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);

    // Only glow strongly right along the limb (Fresnel shell)
    float rim = pow(1.0 - ndotv, 3.2) * smoothstep(0.0, 0.24, 1.0 - ndotv);
    float spicule = fbm(p * 9.0 + vec3(uTime * 0.25, -uTime * 0.18, uTime * 0.12)) * 0.5 + 0.5;
    float flare = pow(spicule, 1.5);

    vec3 col = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.78, 0.34), flare);
    float alpha = rim * (0.45 + 0.75 * flare) * 0.85;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

// Layer 3: Delicate glowing magnetic solar prominence loops (日珥磁环)
const PROMINENCE_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PROMINENCE_FRAGMENT = `
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;

  void main() {
    // Smooth fade into solar photosphere at both footpoints (vUv.x near 0 and 1)
    float archFade = sin(vUv.x * 3.14159265);
    // Soft tubular radial cross-section falloff
    float tubeFade = sin(vUv.y * 3.14159265);
    tubeFade = pow(max(tubeFade, 0.0), 1.4);

    // Flowing ionized plasma packets traveling along magnetic field lines
    float flow1 = 0.5 + 0.5 * sin(vUv.x * 16.0 - uTime * 1.4 + uSeed * 6.28);
    float flow2 = 0.5 + 0.5 * sin(vUv.x * 29.0 + uTime * 0.9 + uSeed * 11.1);
    float plasma = 0.52 + 0.32 * flow1 + 0.16 * flow2;

    // Brightest near footpoints and glowing coral-orange / incandescent gold along the arch
    vec3 col = mix(vec3(1.0, 0.34, 0.07), vec3(1.0, 0.76, 0.34), flow1 * 0.72);
    float alpha = pow(archFade, 0.75) * tubeFade * plasma * 0.78;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

// Layer 4: GPU Volumetric Solar Corona with subtle anisotropic solar wind streamers
const CORONA_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CORONA_FRAGMENT = `
  uniform float uTime;
  varying vec2 vUv;

  ${NOISE_GLSL}

  void main() {
    // Map plane [-1.92, +1.92] so r = 1.0 corresponds to the exact solar photosphere radius
    vec2 centered = (vUv - 0.5) * 3.84;
    float r = length(centered);
    float angle = atan(centered.y, centered.x);

    // Smooth boundary fade guaranteed to hit strict 0.0 well before quad edge (r = 1.92)
    float edgeFade = 1.0 - smoothstep(1.26, 1.86, r);
    // Keep center behind photosphere clean
    float d = max(r - 0.97, 0.0);

    // Multi-scale physical inverse-power coronal falloff
    float innerHalo = exp(-d * 7.8) * 1.15;
    float midCorona = exp(-d * 3.2) * 0.46;
    float outerRadiance = exp(-d * 1.45) * 0.16;

    // Subtle organic animated coronal streamers (radial polar noise)
    vec3 rayCoord = vec3(cos(angle) * 2.6, sin(angle) * 2.6, r * 0.65 - uTime * 0.16);
    float streamer1 = snoise(rayCoord * 1.45) * 0.5 + 0.5;
    float streamer2 = snoise(rayCoord * 3.1 + vec3(4.2, -2.8, -uTime * 0.12)) * 0.5 + 0.5;
    float streamers = pow(streamer1 * 0.65 + streamer2 * 0.35, 1.85);

    // Equatorial helmet-streamer emphasis (slightly fuller near solar equator like real solar minimum/mid corona)
    float equatorial = 0.78 + 0.22 * pow(abs(cos(angle)), 1.6);

    float intensity = (innerHalo + midCorona * (0.72 + 0.62 * streamers * equatorial) + outerRadiance * (0.65 + 0.55 * streamers)) * edgeFade;

    // Smooth temperature gradient from incandescent pale gold near limb -> warm amber -> deep cosmic orange
    vec3 innerCol = vec3(1.0, 0.92, 0.68);
    vec3 midCol = vec3(1.0, 0.60, 0.18);
    vec3 outerCol = vec3(0.92, 0.32, 0.06);

    vec3 col = mix(innerCol, midCol, smoothstep(0.0, 0.24, d));
    col = mix(col, outerCol, smoothstep(0.18, 0.68, d));

    float alpha = clamp(intensity, 0.0, 1.0);
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

export interface ProceduralSunRig {
  update: (elapsed: number, dt: number) => void;
}

/** Creates an arched 3D magnetic prominence loop anchored on the sphere surface at (theta, phi). */
function createProminenceLoop(options: {
  phi: number;       // longitude around Z/Y limb
  lat: number;       // latitude angle on limb
  span: number;      // angular separation between footpoints (rad)
  height: number;    // peak radial height above photosphere (in R=1 units)
  tilt: number;      // plane tilt of the arch
  radius: number;    // tube thickness
  seed: number;
  timeUniform: THREE.IUniform;
}): THREE.Mesh {
  const { phi, lat, span, height, tilt, radius, seed, timeUniform } = options;

  // Build points in local frame where arch sits along +X at surface R=0.985, bulging outward along +X
  const pts: THREE.Vector3[] = [];
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const s = i / steps; // 0..1
    const a = (s - 0.5) * span;
    const bulge = Math.sin(s * Math.PI);
    const r = 0.985 + height * Math.pow(bulge, 0.88);
    // Slight magnetic twist in Z
    const twist = Math.sin(s * Math.PI * 2.0) * height * 0.18;
    pts.push(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), twist));
  }

  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 32, radius, 8, false);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uSeed: { value: seed },
    },
    vertexShader: PROMINENCE_VERTEX,
    fragmentShader: PROMINENCE_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.order = "YXZ";
  mesh.rotation.y = phi;
  mesh.rotation.z = lat;
  mesh.rotation.x = tilt;
  return mesh;
}

export function buildProceduralSun(scene: THREE.Scene, globeGroup: THREE.Group): ProceduralSunRig {
  const uTime: THREE.IUniform = { value: 0 };

  // Layer 1: High-res 3D procedural photosphere (exact R = 1.0 to match geometric tangent rays)
  const photoGeo = new THREE.SphereGeometry(1.0, 96, 64);
  const photoMat = new THREE.ShaderMaterial({
    uniforms: { uTime },
    vertexShader: PHOTOSPHERE_VERTEX,
    fragmentShader: PHOTOSPHERE_FRAGMENT,
  });
  const photoMesh = new THREE.Mesh(photoGeo, photoMat);
  globeGroup.add(photoMesh);

  // Layer 2: Thin animated chromosphere rim shell
  const chromoGeo = new THREE.SphereGeometry(1.024, 72, 48);
  const chromoMat = new THREE.ShaderMaterial({
    uniforms: { uTime },
    vertexShader: CHROMOSPHERE_VERTEX,
    fragmentShader: CHROMOSPHERE_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const chromoMesh = new THREE.Mesh(chromoGeo, chromoMat);
  globeGroup.add(chromoMesh);

  // Layer 3: Subtle arched magnetic prominence loops distributed around active solar latitudes
  const prominenceGroup = new THREE.Group();
  const loopSpecs = [
    { phi: 0.08, lat: 0.44, span: 0.24, height: 0.115, tilt: 0.22, radius: 0.011, seed: 0.13 },
    { phi: 0.18, lat: -0.52, span: 0.2, height: 0.085, tilt: -0.35, radius: 0.009, seed: 0.47 },
    { phi: Math.PI - 0.12, lat: 0.36, span: 0.22, height: 0.095, tilt: 0.3, radius: 0.01, seed: 0.71 },
    { phi: Math.PI + 0.15, lat: -0.32, span: 0.18, height: 0.075, tilt: -0.2, radius: 0.0085, seed: 0.89 },
    { phi: 1.55, lat: 0.56, span: 0.19, height: 0.082, tilt: 0.18, radius: 0.009, seed: 0.31 },
  ];
  for (const spec of loopSpecs) {
    prominenceGroup.add(createProminenceLoop({ ...spec, timeUniform: uTime }));
  }
  globeGroup.add(prominenceGroup);

  // Layer 4: Camera-facing volumetric GPU corona plane behind the photosphere
  const coronaGeo = new THREE.PlaneGeometry(3.84, 3.84);
  const coronaMat = new THREE.ShaderMaterial({
    uniforms: { uTime },
    vertexShader: CORONA_VERTEX,
    fragmentShader: CORONA_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
  coronaMesh.position.z = -0.05;
  scene.add(coronaMesh);

  return {
    update: (elapsed: number, dt: number) => {
      uTime.value = elapsed;
      // Prograde west-to-east solar rotation (~74s visual revolution)
      const rotDelta = dt * 0.085;
      photoMesh.rotation.y += rotDelta;
      chromoMesh.rotation.y += rotDelta * 1.12;
      prominenceGroup.rotation.y += rotDelta;
    },
  };
}
