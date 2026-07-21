"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

type GlobeKind = "sun" | "earth" | "moon";

const settings = {
  sun: { tilt: 7.25, speed: .0028, texture: "/textures/sun-2k.jpg" },
  earth: { tilt: 23.44, speed: .0052, texture: "/textures/earth-day-2k.jpg" },
  moon: { tilt: 6.68, speed: .0038, texture: "/textures/moon-2k.jpg" },
};

export function CelestialGlobe({ kind, label }: { kind: GlobeKind; label: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, .1, 10);
    camera.position.z = 3.25;
    const renderer = new THREE.WebGLRenderer({ alpha: true, premultipliedAlpha: false, antialias: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0);
    renderer.setClearAlpha(0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = kind === "sun" ? 1.35 : 1.05;
    renderer.domElement.setAttribute("aria-label", label);
    renderer.domElement.setAttribute("role", "img");
    host.current.appendChild(renderer.domElement);

    const loader = new THREE.TextureLoader();
    const map = loader.load(settings[kind].texture);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const globe = new THREE.Group();
    globe.rotation.z = THREE.MathUtils.degToRad(settings[kind].tilt);
    scene.add(globe);

    const geometry = new THREE.SphereGeometry(1, 96, 64);
    const material = kind === "sun"
      ? new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.18, .8, .42) })
      : new THREE.MeshStandardMaterial({ map, roughness: kind === "moon" ? .92 : .67, metalness: 0, bumpMap: kind === "moon" ? map : undefined, bumpScale: kind === "moon" ? .035 : 0 });
    const sphere = new THREE.Mesh(geometry, material);
    globe.add(sphere);

    if (kind !== "sun") {
      scene.add(new THREE.AmbientLight(0x182238, kind === "earth" ? .72 : .42));
      const key = new THREE.DirectionalLight(kind === "earth" ? 0xfff4df : 0xfff0d1, kind === "earth" ? 3.2 : 2.65);
      key.position.set(-3.8, 2.2, 4.5); scene.add(key);
      const fill = new THREE.DirectionalLight(0x467fc4, kind === "earth" ? .34 : .08);
      fill.position.set(3, -1, 1); scene.add(fill);
    }

    let cloudSphere: THREE.Mesh | null = null;
    if (kind === "earth") {
      const cloudMap = loader.load("/textures/earth-clouds-2k.jpg");
      cloudMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap: cloudMap, transparent: true, opacity: .58, roughness: 1, depthWrite: false });
      cloudSphere = new THREE.Mesh(new THREE.SphereGeometry(1.013, 96, 64), cloudMaterial);
      globe.add(cloudSphere);

      const atmosphere = new THREE.Mesh(
        new THREE.SphereGeometry(1.035, 72, 48),
        new THREE.ShaderMaterial({
          transparent: true, side: THREE.BackSide, blending: THREE.NormalBlending, depthWrite: false,
          vertexShader: `varying vec3 n;varying vec3 v;void main(){n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
          fragmentShader: `varying vec3 n;varying vec3 v;void main(){float rim=pow(1.-max(dot(n,v),0.),4.2);gl_FragColor=vec4(.12,.48,1.,rim*.48);}`,
        })
      );
      globe.add(atmosphere);
    }

    if (kind === "sun") {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowTexture(), color: 0xff9a24, transparent: true, opacity: .62,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      halo.scale.set(3.05, 3.05, 1); halo.position.z = -.25; scene.add(halo);
    }

    const resize = () => {
      if (!host.current) return;
      const { width, height } = host.current.getBoundingClientRect();
      renderer.setSize(width, height, false); camera.aspect = width / Math.max(height, 1); camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize); observer.observe(host.current); resize();
    let frame = 0;
    const draw = () => {
      sphere.rotation.y += settings[kind].speed;
      if (cloudSphere) cloudSphere.rotation.y += settings[kind].speed * 1.035;
      renderer.render(scene, camera); frame = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(frame); observer.disconnect();
      scene.traverse((object) => { if (object instanceof THREE.Mesh || object instanceof THREE.Sprite) { object.geometry?.dispose?.(); const m = object.material as THREE.Material; m?.dispose?.(); } });
      map.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, [kind, label]);

  return <div className={`globe-canvas globe-${kind}`} ref={host} />;
}

function makeGlowTexture() {
  const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const glow = ctx.createRadialGradient(128, 128, 35, 128, 128, 128);
  glow.addColorStop(0, "rgba(255,255,255,1)"); glow.addColorStop(.34, "rgba(255,190,70,.64)"); glow.addColorStop(.68, "rgba(255,105,15,.16)"); glow.addColorStop(1, "rgba(255,80,0,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}
