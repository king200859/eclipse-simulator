"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

type GlobeKind = "sun" | "earth" | "moon";

const fragmentShaders: Record<GlobeKind, string> = {
  sun: `
    varying vec2 vUv; varying vec3 vNormal;
    float pattern(vec2 p){ return sin(p.x*38.0+sin(p.y*22.0))*sin(p.y*31.0+cos(p.x*19.0)); }
    void main(){
      float cells=pattern(vUv)+.5*pattern(vUv*1.9+2.4)+.22*pattern(vUv*4.3);
      float hot=smoothstep(-.6,.9,cells);
      vec3 base=mix(vec3(.72,.09,.005),vec3(1.,.39,.015),hot);
      base=mix(base,vec3(1.,.91,.32),smoothstep(.55,1.15,cells));
      float limb=pow(max(dot(normalize(vNormal),vec3(0.,0.,1.)),0.),.36);
      gl_FragColor=vec4(base*(.58+.62*limb),1.);
    }`,
  earth: `
    varying vec2 vUv; varying vec3 vNormal;
    float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y); }
    float fbm(vec2 p){ float v=0.; v+=.5*noise(p);p*=2.03;v+=.25*noise(p);p*=2.01;v+=.125*noise(p);p*=2.07;v+=.0625*noise(p);return v; }
    void main(){
      vec2 p=vec2(vUv.x*7.2,vUv.y*4.1);
      float landNoise=fbm(p+vec2(sin(vUv.y*13.)*.5,0.));
      float continents=smoothstep(.47,.56,landNoise + .10*sin(vUv.x*18.)*sin(vUv.y*8.));
      vec3 ocean=mix(vec3(.01,.10,.23),vec3(.02,.34,.56),fbm(p*2.));
      vec3 land=mix(vec3(.10,.24,.10),vec3(.48,.42,.18),fbm(p*2.7));
      vec3 color=mix(ocean,land,continents);
      float ice=smoothstep(.78,.94,abs(vUv.y-.5)*2.);
      color=mix(color,vec3(.82,.9,.9),ice*.82);
      float cloud=fbm(p*3.2+vec2(3.1,8.7)); cloud=smoothstep(.61,.71,cloud)*.72;
      color=mix(color,vec3(.92,.96,1.),cloud);
      vec3 lightDir=normalize(vec3(-.75,.28,1.));
      float diffuse=max(dot(normalize(vNormal),lightDir),0.);
      float rim=pow(1.-max(dot(normalize(vNormal),vec3(0,0,1)),0.),3.);
      color=color*(.09+.98*diffuse)+vec3(.05,.34,.7)*rim*.62;
      gl_FragColor=vec4(color,1.);
    }`,
  moon: `
    varying vec2 vUv; varying vec3 vNormal;
    float hash(vec2 p){ return fract(sin(dot(p,vec2(41.7,289.1)))*43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y); }
    void main(){
      vec2 p=vUv*vec2(14.,8.); float terrain=.55*noise(p)+.28*noise(p*2.1)+.12*noise(p*4.3);
      float maria=smoothstep(.47,.33,.6*noise(vUv*5.+3.2)+.4*noise(vUv*9.));
      vec3 rock=mix(vec3(.43,.43,.41),vec3(.72,.7,.65),terrain);
      rock*=mix(1.,.58,maria*.48);
      float crater=0.;
      for(int i=0;i<7;i++){ vec2 c=vec2(hash(vec2(float(i),2.)),hash(vec2(9.,float(i)))); float d=distance(vUv,c); float r=.025+.025*hash(vec2(float(i),5.)); crater+=smoothstep(r,r*.72,d)-smoothstep(r*1.24,r,d); }
      rock*=1.-crater*.28;
      vec3 lightDir=normalize(vec3(-.8,.22,1.)); float diffuse=max(dot(normalize(vNormal),lightDir),0.);
      gl_FragColor=vec4(rock*(.055+1.08*diffuse),1.);
    }`,
};

const vertexShader = `
  varying vec2 vUv; varying vec3 vNormal;
  void main(){ vUv=uv; vNormal=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
`;

const settings = {
  sun: { tilt: 7.25, speed: .0038 },
  earth: { tilt: 23.44, speed: .007 },
  moon: { tilt: 6.68, speed: .0048 },
};

export function CelestialGlobe({ kind, label }: { kind: GlobeKind; label: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, .1, 10);
    camera.position.z = 3.2;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.setAttribute("aria-label", label);
    renderer.domElement.setAttribute("role", "img");
    host.current.appendChild(renderer.domElement);

    const geometry = new THREE.SphereGeometry(1, 72, 48);
    const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader: fragmentShaders[kind] });
    const sphere = new THREE.Mesh(geometry, material);
    sphere.rotation.z = THREE.MathUtils.degToRad(settings[kind].tilt);
    scene.add(sphere);

    const resize = () => {
      if (!host.current) return;
      const { width, height } = host.current.getBoundingClientRect();
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize); observer.observe(host.current); resize();
    let frame = 0;
    const draw = () => { sphere.rotation.y += settings[kind].speed; renderer.render(scene, camera); frame = requestAnimationFrame(draw); };
    draw();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); geometry.dispose(); material.dispose(); renderer.dispose(); renderer.domElement.remove(); };
  }, [kind, label]);

  return <div className={`globe-canvas globe-${kind}`} ref={host} />;
}
