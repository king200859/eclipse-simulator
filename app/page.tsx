"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CelestialGlobe } from "./CelestialGlobe";
import { EclipseAudioEngine } from "./EclipseAudioEngine";
import {
  STAGE_HEIGHT,
  STAGE_WIDTH,
  computeEclipseGeometry,
  type EclipseMode,
  type Vec2,
} from "./eclipseGeometry";
import { ObserverViewport } from "./ObserverViewport";
import {
  computePhasesGeometry,
  computeSeasonsGeometry,
  computeTransitGeometry,
  type SceneMode,
} from "./phenomenaGeometry";
import { StarfieldCanvas } from "./StarfieldCanvas";

// Exact WebGL box-to-sphere scale multipliers derived from PerspectiveCamera(fov=32) & camera.z:
// sun (z=6.8) -> 1.9286, earth (z=4.4) -> 1.2286, moon/venus (z=4.1) -> 1.1401
const GLOBE_BOX_SCALE = {
  sun: 1.9286,
  earth: 1.2286,
  moon: 1.1401,
  venus: 1.1401,
} as const;

const SCENE_TABS: { id: SceneMode; label: string; index: string; defaultProgress: number }[] = [
  { id: "solar", label: "日食", index: "01", defaultProgress: 50 },
  { id: "lunar", label: "月食", index: "02", defaultProgress: 50 },
  { id: "phases", label: "月相", index: "03", defaultProgress: 25 },
  { id: "seasons", label: "四季", index: "04", defaultProgress: 25 },
  { id: "transit", label: "凌日", index: "05", defaultProgress: 50 },
];

const AUDIO_MOOD_LABEL: Record<SceneMode, string> = {
  solar: "日食 · D 利底亚宇宙声景",
  lunar: "血月 · D 多利亚深空声景",
  phases: "月相 · C 利底亚星尘声景",
  seasons: "四季 · F 利底亚暖流声景",
  transit: "凌日 · E 多利亚深空五度",
};

const Icon = ({ name }: { name: "play" | "pause" | "reset" | "minus" | "plus" | "info" }) => {
  const paths = {
    play: <path d="M8 5v14l11-7z" />,
    pause: (
      <>
        <path d="M7 5h4v14H7z" />
        <path d="M14 5h4v14h-4z" />
      </>
    ),
    reset: (
      <>
        <path d="M4 4v6h6" />
        <path d="M5.5 15a7 7 0 1 0 .4-7.5L4 10" />
      </>
    ),
    minus: <path d="M5 12h14" />,
    plus: (
      <>
        <path d="M5 12h14" />
        <path d="M12 5v14" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6" />
        <path d="M12 7.5h.01" />
      </>
    ),
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      {paths[name]}
    </svg>
  );
};

function pointsToSvg(points: Vec2[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

function polylineToPath(points: Vec2[]): string {
  if (points.length === 0) return "";
  return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
}

export default function Home() {
  const [mode, setMode] = useState<SceneMode>("solar");
  const [progress, setProgress] = useState(50);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [tilt, setTilt] = useState(0); // Eclipse orbit tilt (-8..8)
  const [lunarDistance, setLunarDistance] = useState(0); // 0 = perigee (total), 1 = apogee (annular)
  const [axialTilt, setAxialTilt] = useState(23.4); // Earth axial tilt for Seasons (0..45)
  const [venusTilt, setVenusTilt] = useState(0.4); // Venus orbital inclination offset (-3.4..3.4)
  const [zoom, setZoom] = useState(1);
  const [showLight, setShowLight] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.65);
  const audioRef = useRef<EclipseAudioEngine | null>(null);

  const isEclipseMode = mode === "solar" || mode === "lunar";

  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const baseRate = mode === "phases" || mode === "seasons" ? 5.2 : 6.5;
      setProgress((current) => {
        const next = current + dt * baseRate * speed;
        return next >= 100 ? 0 : next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speed, mode]);

  // Compute active scene geometry
  const eclipseGeom = useMemo(
    () =>
      computeEclipseGeometry({
        mode: (isEclipseMode ? mode : "solar") as EclipseMode,
        progress,
        tilt,
        lunarDistance,
      }),
    [isEclipseMode, mode, progress, tilt, lunarDistance],
  );

  const phasesGeom = useMemo(
    () => (mode === "phases" ? computePhasesGeometry(progress) : null),
    [mode, progress],
  );

  const seasonsGeom = useMemo(
    () => (mode === "seasons" ? computeSeasonsGeometry(progress, axialTilt) : null),
    [mode, progress, axialTilt],
  );

  const transitGeom = useMemo(
    () => (mode === "transit" ? computeTransitGeometry(progress, venusTilt) : null),
    [mode, progress, venusTilt],
  );

  // Unified telemetry & panel metadata across all 5 scenes
  const sceneMeta = useMemo(() => {
    if (mode === "phases" && phasesGeom) {
      return {
        eyebrow: "LUNAR PHASES · SYNODIC CYCLE",
        title: "当月相沿朔望周而复始",
        subtitle: "太阳始终照亮月球面向太阳的一半，随着月球绕地球公转一周（29.5 天），地球视角呈现出阴晴圆缺。",
        phase: phasesGeom.phase,
        eventKind: phasesGeom.eventKind,
        eventSubtitle: phasesGeom.eventSubtitle,
        telemetryBadge: `亮面 ${Math.round(phasesGeom.observer.illumination * 100)}%`,
        timeReadout: phasesGeom.timeReadout,
        timeCaption: phasesGeom.timeCaption,
        timelineStart: "新月 D+0",
        timelineEnd: "D+29.5",
        insightTitle: phasesGeom.insightTitle,
        insightBody: phasesGeom.insightBody,
        milestones: phasesGeom.milestones,
        observer: phasesGeom.observer,
        audioTotality: phasesGeom.observer.illumination * 0.45,
        audioObscuration: phasesGeom.observer.illumination,
        scaleNote: "示意比例 · 360° 朔望月受光几何",
      };
    }
    if (mode === "seasons" && seasonsGeom) {
      return {
        eyebrow: "EARTH SEASONS · AXIAL OBLIQUITY",
        title: "当地轴倾斜驶过四季",
        subtitle: `地球携 ${axialTilt.toFixed(1)}° 恒定倾角的自转轴绕日公转，太阳直射点在南北回归线间周期往返，造就春夏秋冬。`,
        phase: seasonsGeom.phase,
        eventKind: seasonsGeom.eventKind,
        eventSubtitle: seasonsGeom.eventSubtitle,
        telemetryBadge: `黄赤交角 ${axialTilt.toFixed(1)}°`,
        timeReadout: seasonsGeom.timeReadout,
        timeCaption: seasonsGeom.timeCaption,
        timelineStart: "春分 03/21",
        timelineEnd: "次年春分",
        insightTitle: seasonsGeom.insightTitle,
        insightBody: seasonsGeom.insightBody,
        milestones: seasonsGeom.milestones,
        observer: seasonsGeom.observer,
        audioTotality: Math.abs(seasonsGeom.observer.subsolarLatDeg) / 45,
        audioObscuration: 0.4,
        scaleNote: "示意比例 · 地轴惯性定向与直射纬度求解",
      };
    }
    if (mode === "transit" && transitGeom) {
      return {
        eyebrow: "TRANSIT OF VENUS · 1 AU PARALLAX",
        title: "当金星化作黑点掠过日面",
        subtitle: "金星下合时若恰好靠近黄白交点，便会在耀眼日面上投下一枚漆黑剪影，曾助人类首次测出日地距离。",
        phase: transitGeom.phase,
        eventKind: transitGeom.eventKind,
        eventSubtitle: transitGeom.eventSubtitle,
        telemetryBadge: `光度 ${transitGeom.observer.fluxPercent.toFixed(3)}%`,
        timeReadout: transitGeom.timeReadout,
        timeCaption: transitGeom.timeCaption,
        timelineStart: "06:09",
        timelineEnd: "12:49",
        insightTitle: transitGeom.insightTitle,
        insightBody: transitGeom.insightBody,
        milestones: transitGeom.milestones,
        observer: transitGeom.observer,
        audioTotality: transitGeom.observer.inTransit ? 0.72 : 0.1,
        audioObscuration: transitGeom.observer.inTransit ? 0.65 : 0.15,
        scaleNote: "示意比例 · 南北视差测距与凌日光变曲线",
      };
    }
    // Solar / Lunar Eclipse
    return {
      eyebrow: mode === "solar" ? "SOLAR ECLIPSE · OPTICS LAB" : "LUNAR ECLIPSE · OPTICS LAB",
      title:
        mode === "solar"
          ? lunarDistance > 0.55
            ? "当伪本影投向地球"
            : "当月影掠过地球"
          : "当地影吞没月球",
      subtitle:
        mode === "solar"
          ? lunarDistance > 0.55
            ? "月球处于远地点，本影锥在抵达地球前收束，伪本影区的观测者将看见炽热的日环食。"
            : "太阳切线光线在月球后方收束成本影锥与扩散的半影区，月影沿全食带扫过地球。"
          : "地球遮挡太阳直射光形成巨大的本影与半影锥，月球穿过本影时受大气红光折射呈现血月。",
      phase: eclipseGeom.phase,
      eventKind: eclipseGeom.eventKind,
      eventSubtitle: eclipseGeom.eventSubtitle,
      telemetryBadge: `食分 ${eclipseGeom.observer.magnitude.toFixed(2)}`,
      timeReadout: eclipseGeom.time,
      timeCaption: "模拟时刻",
      timelineStart: mode === "solar" ? "09:15" : "20:02",
      timelineEnd: mode === "solar" ? "12:23" : "23:58",
      insightTitle: eclipseGeom.insightTitle,
      insightBody: eclipseGeom.insightBody,
      milestones: eclipseGeom.milestones,
      observer: eclipseGeom.observer,
      audioTotality: eclipseGeom.observer.totality,
      audioObscuration: eclipseGeom.observer.obscuration,
      scaleNote: "示意比例 · 真实切线光路求解",
    };
  }, [mode, lunarDistance, axialTilt, eclipseGeom, phasesGeom, seasonsGeom, transitGeom]);

  // Sync live astronomical state into the adaptive soundtrack
  useEffect(() => {
    audioRef.current?.updateScene({
      mode,
      totality: sceneMeta.audioTotality,
      obscuration: sceneMeta.audioObscuration,
      playing,
    });
  }, [mode, sceneMeta.audioTotality, sceneMeta.audioObscuration, playing]);

  useEffect(() => {
    audioRef.current?.setVolume(audioVolume);
  }, [audioVolume]);

  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  const toggleAudio = async () => {
    if (!audioRef.current) {
      audioRef.current = new EclipseAudioEngine();
    }
    if (audioEnabled) {
      audioRef.current.stop();
      setAudioEnabled(false);
    } else {
      await audioRef.current.start(
        {
          mode,
          totality: sceneMeta.audioTotality,
          obscuration: sceneMeta.audioObscuration,
          playing,
        },
        audioVolume,
      );
      setAudioEnabled(true);
    }
  };

  const switchMode = (nextMode: SceneMode) => {
    const tab = SCENE_TABS.find((t) => t.id === nextMode);
    setMode(nextMode);
    setProgress(tab?.defaultProgress ?? 50);
    setPlaying(true);
    setSpeed(1);
    if (nextMode === "solar" || nextMode === "lunar") {
      setTilt(0);
    }
  };

  const reset = () => {
    const tab = SCENE_TABS.find((t) => t.id === mode);
    setProgress(tab?.defaultProgress ?? 50);
    setPlaying(true);
    setTilt(0);
    setLunarDistance(0);
    setAxialTilt(23.4);
    setVenusTilt(0.4);
    setZoom(1);
    setSpeed(1);
  };

  const pctX = (x: number) => `${(x / STAGE_WIDTH) * 100}%`;
  const pctY = (y: number) => `${(y / STAGE_HEIGHT) * 100}%`;

  const globeBoxStyle = (
    cx: number,
    cy: number,
    r: number,
    scale: number,
    zIndex?: number,
    visualScale = 1,
  ): React.CSSProperties => {
    const diameter = r * 2 * scale;
    return {
      left: pctX(cx),
      top: pctY(cy),
      width: `${(diameter / STAGE_WIDTH) * 100}%`,
      ...(visualScale !== 1 ? { transform: `translate(-50%, -50%) scale(${visualScale.toFixed(4)})` } : {}),
      ...(zIndex !== undefined ? { zIndex } : {}),
    };
  };

  const activeTabIndex = SCENE_TABS.find((t) => t.id === mode)?.index ?? "01";

  // Active body coordinates for shared 3D Sun / Earth / Moon / Venus placement
  const sunCircle =
    mode === "phases" && phasesGeom
      ? phasesGeom.sun
      : mode === "seasons" && seasonsGeom
        ? seasonsGeom.sun
        : mode === "transit" && transitGeom
          ? transitGeom.sun
          : eclipseGeom.sun;

  const earthCircle =
    mode === "phases" && phasesGeom
      ? phasesGeom.earth
      : mode === "seasons" && seasonsGeom
        ? seasonsGeom.earth
        : mode === "transit" && transitGeom
          ? transitGeom.earth
          : eclipseGeom.earth;

  const moonCircle =
    mode === "phases" && phasesGeom ? phasesGeom.moon : isEclipseMode ? eclipseGeom.moon : null;

  const earthZIndex = mode === "seasons" && seasonsGeom ? (seasonsGeom.earth.y > seasonsGeom.sun.y ? 9 : 4) : 7;

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand" aria-label="食，光影实验室">
          <span className="brand-mark">
            <span />
          </span>
          <div>
            <strong>食</strong>
            <small>光影实验室 · ASTRO OPTICS</small>
          </div>
        </div>

        <nav className="mode-switch" aria-label="天文现象场景">
          {SCENE_TABS.map((tab) => (
            <button
              key={tab.id}
              className={mode === tab.id ? "active" : ""}
              onClick={() => switchMode(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="header-actions">
          <div className={`soundtrack-control ${audioEnabled ? "is-active" : ""}`}>
            <button
              type="button"
              className="soundtrack-toggle"
              onClick={() => void toggleAudio()}
              aria-pressed={audioEnabled}
              aria-label={audioEnabled ? "关闭星空配乐" : "开启星空配乐"}
              title={
                audioEnabled
                  ? `正在播放：${AUDIO_MOOD_LABEL[mode]}（点击静音）`
                  : "开启随天象实时演变的深空原声配乐"
              }
            >
              <span className={`eq-bars ${audioEnabled ? "playing" : ""}`} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span>{audioEnabled ? "配乐开" : "星空配乐"}</span>
            </button>
            {audioEnabled && (
              <input
                type="range"
                className="volume-slider"
                min="0"
                max="1"
                step="0.02"
                value={audioVolume}
                onChange={(e) => setAudioVolume(Number(e.target.value))}
                aria-label="背景音乐音量"
                title={`音量 ${Math.round(audioVolume * 100)}%`}
              />
            )}
          </div>
          <span className="telemetry-pill">
            <span>{sceneMeta.eventKind}</span>
            <i>·</i>
            <b>{sceneMeta.telemetryBadge}</b>
          </span>
          <span className={`status-dot ${playing ? "is-playing" : ""}`}>{playing ? "轨道运行中" : "实时模拟"}</span>
          <button className="icon-button" onClick={reset} aria-label="重置模拟" title="重置模拟">
            <Icon name="reset" />
          </button>
        </div>
      </header>

      <section className="workspace">
        <div className={`space-stage ${mode}`}>
          <StarfieldCanvas />

          <div className="stage-copy">
            <span className="eyebrow">{sceneMeta.eyebrow}</span>
            <h1>{sceneMeta.title}</h1>
            <p>{sceneMeta.subtitle}</p>
          </div>

          <div className="stage-viewport">
            <div className="stage-canvas-frame" style={{ transform: `scale(${zoom})` }}>
              {/* Precision Optical, Shadow Cone, Orbital Path & Leader Line SVG Layer */}
              <svg
                className="optics-svg"
                viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient
                    id="solar-wash"
                    cx={mode === "seasons" ? "50%" : "14%"}
                    cy="51%"
                    r={mode === "seasons" ? "48%" : "62%"}
                  >
                    <stop offset="0%" stopColor="rgba(255, 186, 74, 0.22)" />
                    <stop offset="32%" stopColor="rgba(255, 152, 46, 0.08)" />
                    <stop offset="72%" stopColor="rgba(255, 132, 36, 0.018)" />
                    <stop offset="100%" stopColor="rgba(255, 120, 28, 0)" />
                  </radialGradient>

                  <linearGradient id="penumbra-grad" x1="0%" y1="50%" x2="100%" y2="50%">
                    <stop offset="0%" stopColor="rgba(96, 120, 178, 0.30)" />
                    <stop offset="55%" stopColor="rgba(64, 84, 138, 0.18)" />
                    <stop offset="100%" stopColor="rgba(42, 58, 102, 0.05)" />
                  </linearGradient>

                  <linearGradient id="umbra-grad-solar" x1="0%" y1="50%" x2="100%" y2="50%">
                    <stop offset="0%" stopColor="rgba(2, 4, 12, 0.96)" />
                    <stop offset="80%" stopColor="rgba(4, 7, 18, 0.90)" />
                    <stop offset="100%" stopColor="rgba(8, 13, 28, 0.72)" />
                  </linearGradient>

                  <linearGradient id="umbra-grad-lunar" x1="0%" y1="50%" x2="100%" y2="50%">
                    <stop offset="0%" stopColor="rgba(4, 6, 14, 0.94)" />
                    <stop offset="45%" stopColor="rgba(78, 22, 16, 0.72)" />
                    <stop offset="82%" stopColor="rgba(128, 38, 22, 0.48)" />
                    <stop offset="100%" stopColor="rgba(148, 48, 24, 0.14)" />
                  </linearGradient>

                  <linearGradient id="antumbra-grad" x1="0%" y1="50%" x2="100%" y2="50%">
                    <stop offset="0%" stopColor="rgba(255, 166, 66, 0.24)" />
                    <stop offset="100%" stopColor="rgba(255, 140, 48, 0.06)" />
                  </linearGradient>

                  <linearGradient id="ray-outer-grad" x1="0%" y1="50%" x2="100%" y2="50%">
                    <stop offset="0%" stopColor="rgba(255, 212, 118, 0.88)" />
                    <stop offset="68%" stopColor="rgba(255, 194, 88, 0.56)" />
                    <stop offset="100%" stopColor="rgba(255, 180, 74, 0.26)" />
                  </linearGradient>

                  <linearGradient id="ray-inner-grad" x1="0%" y1="50%" x2="100%" y2="50%">
                    <stop offset="0%" stopColor="rgba(255, 198, 102, 0.42)" />
                    <stop offset="55%" stopColor="rgba(154, 182, 236, 0.34)" />
                    <stop offset="100%" stopColor="rgba(130, 164, 224, 0.14)" />
                  </linearGradient>

                  <linearGradient id="ray-beam-grad" x1="0%" y1="50%" x2="100%" y2="50%">
                    <stop offset="0%" stopColor="rgba(255, 216, 128, 0.36)" />
                    <stop offset="100%" stopColor="rgba(255, 196, 92, 0.09)" />
                  </linearGradient>
                </defs>

                {/* --- SCENE 1 & 2: SOLAR & LUNAR ECLIPSE OPTICS --- */}
                {isEclipseMode && (
                  <>
                    <line
                      x1={eclipseGeom.sun.x + eclipseGeom.sun.r + 12}
                      y1={eclipseGeom.sun.y}
                      x2={STAGE_WIDTH - 24}
                      y2={eclipseGeom.sun.y}
                      stroke="rgba(138, 174, 230, 0.14)"
                      strokeDasharray="3 7"
                      strokeWidth="1"
                    />
                    <path
                      d={polylineToPath(eclipseGeom.orbitPath)}
                      fill="none"
                      stroke="rgba(148, 186, 245, 0.28)"
                      strokeDasharray="4 6"
                      strokeWidth="1.25"
                    />
                    <g className={`optics-group ${showLight ? "is-visible" : "is-hidden"}`}>
                      <rect x="0" y="0" width={STAGE_WIDTH} height={STAGE_HEIGHT} fill="url(#solar-wash)" />
                      <polygon points={pointsToSvg(eclipseGeom.penumbraPolygon)} fill="url(#penumbra-grad)" />
                      {eclipseGeom.antumbraPolygon && (
                        <polygon points={pointsToSvg(eclipseGeom.antumbraPolygon)} fill="url(#antumbra-grad)" />
                      )}
                      <polygon
                        points={pointsToSvg(eclipseGeom.umbraPolygon)}
                        fill={mode === "solar" ? "url(#umbra-grad-solar)" : "url(#umbra-grad-lunar)"}
                      />
                      {mode === "lunar" && (
                        <polygon
                          points={pointsToSvg(eclipseGeom.umbraPolygon)}
                          fill="none"
                          stroke="rgba(235, 96, 48, 0.28)"
                          strokeWidth="1.2"
                        />
                      )}
                      {eclipseGeom.rays.map((ray, idx) => {
                        if (ray.kind === "outer-tangent") {
                          return (
                            <line
                              key={`ray-${idx}`}
                              x1={ray.x1}
                              y1={ray.y1}
                              x2={ray.x2}
                              y2={ray.y2}
                              stroke="url(#ray-outer-grad)"
                              strokeWidth="1.35"
                            />
                          );
                        }
                        if (ray.kind === "inner-tangent") {
                          return (
                            <line
                              key={`ray-${idx}`}
                              x1={ray.x1}
                              y1={ray.y1}
                              x2={ray.x2}
                              y2={ray.y2}
                              stroke="url(#ray-inner-grad)"
                              strokeWidth="1"
                              strokeDasharray="6 5"
                            />
                          );
                        }
                        if (ray.kind === "antumbra") {
                          return (
                            <line
                              key={`ray-${idx}`}
                              x1={ray.x1}
                              y1={ray.y1}
                              x2={ray.x2}
                              y2={ray.y2}
                              stroke="rgba(255, 174, 78, 0.58)"
                              strokeWidth="1.15"
                              strokeDasharray="4 4"
                            />
                          );
                        }
                        return (
                          <line
                            key={`ray-${idx}`}
                            x1={ray.x1}
                            y1={ray.y1}
                            x2={ray.x2}
                            y2={ray.y2}
                            stroke="url(#ray-beam-grad)"
                            strokeWidth="0.9"
                          />
                        );
                      })}
                      {(eclipseGeom.antumbraPolygon || mode === "lunar") &&
                        eclipseGeom.umbraApex.x > eclipseGeom.occluder.x &&
                        eclipseGeom.umbraApex.x < STAGE_WIDTH - 20 && (
                          <circle
                            cx={eclipseGeom.umbraApex.x}
                            cy={eclipseGeom.umbraApex.y}
                            r="3"
                            fill={eclipseGeom.antumbraPolygon ? "#ffae52" : "#e67347"}
                            opacity="0.88"
                          />
                        )}
                    </g>

                    {showLabels && showLight && (
                      <g className="leader-lines" stroke="rgba(164, 184, 218, 0.45)" strokeWidth="1" fill="none">
                        <polyline
                          points={`${eclipseGeom.labels.penumbra.anchor.x},${eclipseGeom.labels.penumbra.anchor.y} ${eclipseGeom.labels.penumbra.label.x},${eclipseGeom.labels.penumbra.label.y + 10}`}
                        />
                        <circle
                          cx={eclipseGeom.labels.penumbra.anchor.x}
                          cy={eclipseGeom.labels.penumbra.anchor.y}
                          r="2.5"
                          fill="#9bb6e6"
                        />
                        <polyline
                          points={`${eclipseGeom.labels.umbra.anchor.x},${eclipseGeom.labels.umbra.anchor.y} ${eclipseGeom.labels.umbra.label.x},${eclipseGeom.labels.umbra.label.y - 10}`}
                        />
                        <circle
                          cx={eclipseGeom.labels.umbra.anchor.x}
                          cy={eclipseGeom.labels.umbra.anchor.y}
                          r="2.5"
                          fill={mode === "lunar" ? "#e8784a" : "#e2eaf8"}
                        />
                        {eclipseGeom.labels.antumbra && (
                          <>
                            <polyline
                              points={`${eclipseGeom.labels.antumbra.anchor.x},${eclipseGeom.labels.antumbra.anchor.y} ${eclipseGeom.labels.antumbra.label.x},${eclipseGeom.labels.antumbra.label.y + 10}`}
                              stroke="rgba(255, 184, 92, 0.58)"
                            />
                            <circle
                              cx={eclipseGeom.labels.antumbra.anchor.x}
                              cy={eclipseGeom.labels.antumbra.anchor.y}
                              r="2.5"
                              fill="#ffb85c"
                            />
                          </>
                        )}
                      </g>
                    )}
                  </>
                )}

                {/* --- SCENE 3: LUNAR PHASES 360° ORBITAL OPTICS --- */}
                {mode === "phases" && phasesGeom && (
                  <>
                    <g className={`optics-group ${showLight ? "is-visible" : "is-hidden"}`}>
                      <rect x="0" y="0" width={STAGE_WIDTH} height={STAGE_HEIGHT} fill="url(#solar-wash)" />
                      {/* Parallel solar illumination lines sweeping across the Earth-Moon system */}
                      {[-180, -108, -36, 36, 108, 180].map((dy, i) => (
                        <line
                          key={`ph-ray-${i}`}
                          x1={phasesGeom.sun.x + phasesGeom.sun.r * 0.9}
                          y1={phasesGeom.sun.y + dy * 0.58}
                          x2={STAGE_WIDTH - 40}
                          y2={phasesGeom.sun.y + dy}
                          stroke="url(#ray-beam-grad)"
                          strokeWidth="1"
                        />
                      ))}
                      {/* Earth -> Moon observer sightline vector */}
                      <line
                        x1={phasesGeom.earth.x}
                        y1={phasesGeom.earth.y}
                        x2={phasesGeom.moon.x}
                        y2={phasesGeom.moon.y}
                        stroke="rgba(124, 198, 255, 0.72)"
                        strokeDasharray="5 4"
                        strokeWidth="1.4"
                      />
                      {/* Sun -> Earth reference axis */}
                      <line
                        x1={phasesGeom.sun.x + phasesGeom.sun.r}
                        y1={phasesGeom.sun.y}
                        x2={phasesGeom.earth.x}
                        y2={phasesGeom.earth.y}
                        stroke="rgba(255, 206, 114, 0.34)"
                        strokeDasharray="3 6"
                        strokeWidth="1"
                      />
                    </g>

                    {/* 360° Lunar Orbit Ring */}
                    <ellipse
                      cx={phasesGeom.orbitCenter.x}
                      cy={phasesGeom.orbitCenter.y}
                      rx={phasesGeom.orbitRx}
                      ry={phasesGeom.orbitRy}
                      fill="none"
                      stroke="rgba(148, 186, 245, 0.36)"
                      strokeDasharray="5 6"
                      strokeWidth="1.4"
                    />
                    {/* Subtle phase ticks along the orbit */}
                    {phasesGeom.orbitMarkers.map((m) => {
                      const a = Math.PI - (m.progress / 100) * Math.PI * 2;
                      const mx = phasesGeom.orbitCenter.x + Math.cos(a) * phasesGeom.orbitRx;
                      const my = phasesGeom.orbitCenter.y + Math.sin(a) * phasesGeom.orbitRy;
                      return (
                        <circle
                          key={`tick-${m.label}`}
                          cx={mx}
                          cy={my}
                          r={m.active ? 4.2 : 2.5}
                          fill={m.active ? "#ffc660" : "rgba(154, 182, 232, 0.52)"}
                        />
                      );
                    })}
                  </>
                )}

                {/* --- SCENE 4: EARTH SEASONS ECLIPTIC ORBIT --- */}
                {mode === "seasons" && seasonsGeom && (
                  <>
                    <g className={`optics-group ${showLight ? "is-visible" : "is-hidden"}`}>
                      <rect x="0" y="0" width={STAGE_WIDTH} height={STAGE_HEIGHT} fill="url(#solar-wash)" />
                      {/* Direct subsolar beam from Sun center to Earth's subsolar point */}
                      <line
                        x1={seasonsGeom.sun.x}
                        y1={seasonsGeom.sun.y}
                        x2={seasonsGeom.subsolarHit.x}
                        y2={seasonsGeom.subsolarHit.y}
                        stroke="rgba(255, 210, 108, 0.85)"
                        strokeWidth="1.8"
                      />
                      <circle cx={seasonsGeom.subsolarHit.x} cy={seasonsGeom.subsolarHit.y} r="4" fill="#ffd878" />
                      {/* Crosshair axes linking Equinoxes & Solstices */}
                      <line
                        x1={seasonsGeom.orbitCenter.x - seasonsGeom.orbitRx}
                        y1={seasonsGeom.orbitCenter.y}
                        x2={seasonsGeom.orbitCenter.x + seasonsGeom.orbitRx}
                        y2={seasonsGeom.orbitCenter.y}
                        stroke="rgba(148, 178, 224, 0.14)"
                        strokeDasharray="4 6"
                        strokeWidth="1"
                      />
                      <line
                        x1={seasonsGeom.orbitCenter.x}
                        y1={seasonsGeom.orbitCenter.y - seasonsGeom.orbitRy}
                        x2={seasonsGeom.orbitCenter.x}
                        y2={seasonsGeom.orbitCenter.y + seasonsGeom.orbitRy}
                        stroke="rgba(148, 178, 224, 0.14)"
                        strokeDasharray="4 6"
                        strokeWidth="1"
                      />
                    </g>

                    {/* Tilted Perspective Ecliptic Orbit */}
                    <ellipse
                      cx={seasonsGeom.orbitCenter.x}
                      cy={seasonsGeom.orbitCenter.y}
                      rx={seasonsGeom.orbitRx}
                      ry={seasonsGeom.orbitRy}
                      fill="none"
                      stroke="rgba(144, 186, 248, 0.36)"
                      strokeDasharray="6 6"
                      strokeWidth="1.5"
                    />

                    {/* Station markers on orbit */}
                    {seasonsGeom.stations.map((st) => {
                      const a = Math.PI / 2 - (st.progress / 100) * Math.PI * 2;
                      const sx = seasonsGeom.orbitCenter.x + Math.cos(a) * seasonsGeom.orbitRx;
                      const sy = seasonsGeom.orbitCenter.y + Math.sin(a) * seasonsGeom.orbitRy;
                      return (
                        <circle
                          key={`st-${st.label}`}
                          cx={sx}
                          cy={sy}
                          r={st.active ? 4.5 : 3}
                          fill={st.active ? "#ffc660" : "rgba(148, 184, 240, 0.55)"}
                        />
                      );
                    })}

                    {/* Earth's glowing North-South rotational axis rod (always visible above orbit) */}
                    <line
                      x1={seasonsGeom.axisTop.x}
                      y1={seasonsGeom.axisTop.y}
                      x2={seasonsGeom.axisBottom.x}
                      y2={seasonsGeom.axisBottom.y}
                      stroke="rgba(176, 218, 255, 0.85)"
                      strokeWidth="1.6"
                    />
                    <circle cx={seasonsGeom.axisTop.x} cy={seasonsGeom.axisTop.y} r="3" fill="#9cd2ff" />
                    <text
                      x={seasonsGeom.axisTop.x - 14}
                      y={seasonsGeom.axisTop.y - 6}
                      fill="#b8dcff"
                      fontSize="11"
                      fontFamily="monospace"
                    >
                      N ({axialTilt.toFixed(1)}°)
                    </text>
                  </>
                )}

                {/* --- SCENE 5: TRANSIT OF VENUS PARALLAX OPTICS --- */}
                {mode === "transit" && transitGeom && (
                  <>
                    <line
                      x1={transitGeom.sun.x + transitGeom.sun.r}
                      y1={transitGeom.sun.y}
                      x2={transitGeom.earth.x - transitGeom.earth.r}
                      y2={transitGeom.earth.y}
                      stroke="rgba(138, 174, 230, 0.14)"
                      strokeDasharray="3 7"
                      strokeWidth="1"
                    />
                    <path
                      d={polylineToPath(transitGeom.orbitPath)}
                      fill="none"
                      stroke="rgba(255, 202, 128, 0.34)"
                      strokeDasharray="4 6"
                      strokeWidth="1.35"
                    />
                    <g className={`optics-group ${showLight ? "is-visible" : "is-hidden"}`}>
                      <rect x="0" y="0" width={STAGE_WIDTH} height={STAGE_HEIGHT} fill="url(#solar-wash)" />
                      {transitGeom.solarRays.map((r, i) => (
                        <line
                          key={`tr-sun-${i}`}
                          x1={r.x1}
                          y1={r.y1}
                          x2={r.x2}
                          y2={r.y2}
                          stroke="url(#ray-beam-grad)"
                          strokeWidth="0.95"
                        />
                      ))}
                      {/* Convergent parallax sightlines from Earth's North & South observatories through Venus onto Sun */}
                      {transitGeom.parallaxRays.map((r, i) => (
                        <g key={`par-${i}`}>
                          <line
                            x1={r.x1}
                            y1={r.y1}
                            x2={r.x2}
                            y2={r.y2}
                            stroke={i === 0 ? "rgba(123, 196, 255, 0.78)" : "rgba(255, 194, 96, 0.78)"}
                            strokeDasharray="6 4"
                            strokeWidth="1.3"
                          />
                          <circle cx={r.x1} cy={r.y1} r="3" fill={i === 0 ? "#7bc4ff" : "#ffc660"} />
                          <circle cx={r.x2} cy={r.y2} r="3.2" fill={i === 0 ? "#7bc4ff" : "#ffc660"} />
                        </g>
                      ))}
                    </g>
                  </>
                )}
              </svg>

              {/* 3D WebGL Celestial Bodies locked 1:1 to exact geometric coordinates */}
              <div
                className="celestial-node node-sun"
                style={globeBoxStyle(sunCircle.x, sunCircle.y, sunCircle.r, GLOBE_BOX_SCALE.sun, 6)}
              >
                <CelestialGlobe kind="sun" label="沿自转轴旋转的三维太阳" />
              </div>

              <div
                className="celestial-node node-earth"
                style={globeBoxStyle(
                  earthCircle.x,
                  earthCircle.y,
                  earthCircle.r,
                  GLOBE_BOX_SCALE.earth,
                  earthZIndex,
                  mode === "seasons" && seasonsGeom ? seasonsGeom.earthDepthScale : 1,
                )}
              >
                <CelestialGlobe
                  kind="earth"
                  label="沿倾斜自转轴旋转的三维地球"
                  earthEclipse={isEclipseMode ? eclipseGeom.earthEclipse : undefined}
                  sunDirection={mode === "seasons" && seasonsGeom ? seasonsGeom.earthSunDir : undefined}
                  axialTiltDeg={mode === "seasons" ? axialTilt : 23.44}
                  spinMultiplier={
                    mode === "seasons"
                      ? playing
                        ? 9.5 * speed
                        : 3.2
                      : mode === "phases"
                        ? playing
                          ? 5.5 * speed
                          : 1.6
                        : 1.35
                  }
                />
              </div>

              {moonCircle && (
                <div
                  className="celestial-node node-moon"
                  style={globeBoxStyle(moonCircle.x, moonCircle.y, moonCircle.r, GLOBE_BOX_SCALE.moon, 8)}
                >
                  <CelestialGlobe
                    kind="moon"
                    label="潮汐锁定同步自转的三维月球"
                    moonEclipse={isEclipseMode ? eclipseGeom.moonEclipse : undefined}
                    sunDirection={mode === "phases" && phasesGeom ? phasesGeom.moonSunDir : undefined}
                    lockedRotationY={
                      mode === "phases" && phasesGeom
                        ? 1.2 + phasesGeom.observer.cycle * Math.PI * 2
                        : undefined
                    }
                    spinMultiplier={1.35}
                  />
                </div>
              )}

              {mode === "transit" && transitGeom && (
                <div
                  className="celestial-node node-moon"
                  style={globeBoxStyle(
                    transitGeom.venus.x,
                    transitGeom.venus.y,
                    transitGeom.venus.r,
                    GLOBE_BOX_SCALE.venus,
                    8,
                  )}
                >
                  <CelestialGlobe kind="venus" label="逆向自转的三维金星" />
                </div>
              )}

              {/* Precision Observatory Labels Layer */}
              {showLabels && (
                <div className="labels-layer">
                  {isEclipseMode && (
                    <>
                      <div
                        className="object-label"
                        style={{ left: pctX(eclipseGeom.labels.sun.x), top: pctY(eclipseGeom.labels.sun.y) }}
                      >
                        <b>太阳</b>
                        <span>恒星光源</span>
                      </div>
                      <div
                        className="object-label"
                        style={{ left: pctX(eclipseGeom.labels.moon.x), top: pctY(eclipseGeom.labels.moon.y) }}
                      >
                        <b>月球</b>
                        <span>
                          {mode === "solar"
                            ? "遮挡天体"
                            : eclipseGeom.moonEclipse.umbraCoverage > 0.3
                              ? "浸入本影"
                              : "轨道运行"}
                        </span>
                      </div>
                      <div
                        className="object-label"
                        style={{ left: pctX(eclipseGeom.labels.earth.x), top: pctY(eclipseGeom.labels.earth.y) }}
                      >
                        <b>地球</b>
                        <span>
                          {mode === "solar"
                            ? eclipseGeom.earthEclipse.active
                              ? "月影投射面"
                              : "未落入月影"
                            : "遮挡天体"}
                        </span>
                      </div>
                      {showLight && (
                        <>
                          <div
                            className="shadow-pill pill-penumbra"
                            style={{
                              left: pctX(eclipseGeom.labels.penumbra.label.x),
                              top: pctY(eclipseGeom.labels.penumbra.label.y),
                            }}
                          >
                            <i />
                            半影区
                          </div>
                          <div
                            className={`shadow-pill pill-umbra ${mode === "lunar" ? "is-lunar" : ""}`}
                            style={{
                              left: pctX(eclipseGeom.labels.umbra.label.x),
                              top: pctY(eclipseGeom.labels.umbra.label.y),
                            }}
                          >
                            <i />
                            本影区
                          </div>
                          {eclipseGeom.labels.antumbra && (
                            <div
                              className="shadow-pill pill-antumbra"
                              style={{
                                left: pctX(eclipseGeom.labels.antumbra.label.x),
                                top: pctY(eclipseGeom.labels.antumbra.label.y),
                              }}
                            >
                              <i />
                              伪本影区（环食）
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}

                  {mode === "phases" && phasesGeom && (
                    <>
                      <div
                        className="object-label"
                        style={{ left: pctX(phasesGeom.sun.x), top: pctY(phasesGeom.sun.y + phasesGeom.sun.r + 34) }}
                      >
                        <b>太阳</b>
                        <span>平行阳光入射</span>
                      </div>
                      <div
                        className="object-label"
                        style={{ left: pctX(phasesGeom.earth.x), top: pctY(phasesGeom.earth.y + phasesGeom.earth.r + 22) }}
                      >
                        <b>地球</b>
                        <span>观测中心</span>
                      </div>
                      {phasesGeom.orbitMarkers.map((m) => (
                        <button
                          key={m.label}
                          type="button"
                          className={`orbit-chip ${m.active ? "is-active" : ""}`}
                          style={{ left: pctX(m.x), top: pctY(m.y) }}
                          onClick={() => {
                            setPlaying(false);
                            setProgress(m.progress);
                            audioRef.current?.playMilestoneCue(m.progress === 50);
                          }}
                        >
                          {m.label}
                        </button>
                      ))}
                    </>
                  )}

                  {mode === "seasons" && seasonsGeom && (
                    <>
                      <div
                        className="object-label"
                        style={{ left: pctX(seasonsGeom.sun.x), top: pctY(seasonsGeom.sun.y + seasonsGeom.sun.r + 20) }}
                      >
                        <b>太阳</b>
                        <span>黄道中心</span>
                      </div>
                      {seasonsGeom.stations.map((st) => (
                        <button
                          key={st.label}
                          type="button"
                          className={`orbit-chip ${st.active ? "is-active" : ""}`}
                          style={{ left: pctX(st.x), top: pctY(st.y) }}
                          onClick={() => {
                            setPlaying(false);
                            setProgress(st.progress);
                            audioRef.current?.playMilestoneCue(st.progress === 25 || st.progress === 75);
                          }}
                        >
                          <b>{st.label}</b>
                          <small>{st.date}</small>
                        </button>
                      ))}
                    </>
                  )}

                  {mode === "transit" && transitGeom && (
                    <>
                      <div
                        className="object-label"
                        style={{ left: pctX(transitGeom.sun.x), top: pctY(transitGeom.sun.y + transitGeom.sun.r + 34) }}
                      >
                        <b>太阳</b>
                        <span>背景光球</span>
                      </div>
                      <div
                        className="object-label"
                        style={{
                          left: pctX(transitGeom.venus.x),
                          top: pctY(transitGeom.venus.y + transitGeom.venus.r + 28),
                        }}
                      >
                        <b>金星</b>
                        <span>0.72 AU · 逆向自转</span>
                      </div>
                      <div
                        className="object-label"
                        style={{ left: pctX(transitGeom.earth.x), top: pctY(transitGeom.earth.y + transitGeom.earth.r + 32) }}
                      >
                        <b>地球</b>
                        <span>南北天文台基线</span>
                      </div>
                      {showLight && (
                        <div
                          className="shadow-pill pill-antumbra"
                          style={{ left: pctX(520), top: pctY(215) }}
                        >
                          <i />
                          南北视差测距视线
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="stage-footer-bar">
            <div className="zoom-control" aria-label="视图缩放">
              <button
                onClick={() => setZoom((z) => Math.max(0.8, +(z - 0.1).toFixed(2)))}
                aria-label="缩小"
              >
                <Icon name="minus" />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button
                onClick={() => setZoom((z) => Math.min(1.3, +(z + 0.1).toFixed(2)))}
                aria-label="放大"
              >
                <Icon name="plus" />
              </button>
            </div>

            <div className="scale-note">
              <span>{sceneMeta.scaleNote}</span>
            </div>
          </div>
        </div>

        <aside className="control-panel">
          <div className="panel-heading">
            <div>
              <span>模拟控制</span>
              <b>{sceneMeta.phase}</b>
            </div>
            <span className="phase-index">{activeTabIndex}</span>
          </div>

          <ObserverViewport observer={sceneMeta.observer} phase={sceneMeta.eventKind} />

          <div className="fact-card">
            <Icon name="info" />
            <div>
              <strong>{sceneMeta.insightTitle}</strong>
              <p>{sceneMeta.insightBody}</p>
            </div>
          </div>

          {/* Scene-specific primary physical parameter slider */}
          {isEclipseMode && (
            <>
              <label className="range-row">
                <span>
                  <b>白道倾角（黄白交角）</b>
                  <output>{tilt > 0 ? `+${tilt.toFixed(1)}°` : `${tilt.toFixed(1)}°`}</output>
                </span>
                <input
                  type="range"
                  min="-8"
                  max="8"
                  step="0.1"
                  value={tilt}
                  onChange={(e) => setTilt(Number(e.target.value))}
                />
              </label>
              <div className="alignment-meter" aria-label={`三体对齐度 ${eclipseGeom.alignmentScore}%`}>
                <span>未对齐</span>
                <div className="meter-track">
                  <div className="meter-fill" style={{ width: `${eclipseGeom.alignmentScore}%` }} />
                  <i style={{ left: `${eclipseGeom.alignmentScore}%` }} />
                </div>
                <span>完美对齐 {eclipseGeom.alignmentScore}%</span>
              </div>
            </>
          )}

          {mode === "solar" && (
            <div className="distance-control">
              <div className="distance-head">
                <b>月球轨道位置</b>
                <output>{lunarDistance < 0.45 ? "近地点 · 全食" : lunarDistance > 0.55 ? "远地点 · 环食" : "过渡距离"}</output>
              </div>
              <div className="preset-pills">
                <button
                  type="button"
                  className={lunarDistance < 0.5 ? "active" : ""}
                  onClick={() => setLunarDistance(0)}
                >
                  近地点（日全食）
                </button>
                <button
                  type="button"
                  className={lunarDistance >= 0.5 ? "active" : ""}
                  onClick={() => setLunarDistance(1)}
                >
                  远地点（日环食）
                </button>
              </div>
            </div>
          )}

          {mode === "seasons" && (
            <div className="distance-control">
              <label className="range-row">
                <span>
                  <b>黄赤交角（地轴倾角）</b>
                  <output>{axialTilt.toFixed(1)}°</output>
                </span>
                <input
                  type="range"
                  min="0"
                  max="45"
                  step="0.1"
                  value={axialTilt}
                  onChange={(e) => setAxialTilt(Number(e.target.value))}
                />
              </label>
              <div className="preset-pills" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className={Math.abs(axialTilt - 23.4) < 0.5 ? "active" : ""}
                  onClick={() => setAxialTilt(23.4)}
                >
                  真实地球 23.4°
                </button>
                <button
                  type="button"
                  className={axialTilt < 0.5 ? "active" : ""}
                  onClick={() => setAxialTilt(0)}
                >
                  无倾角 0°（无四季）
                </button>
              </div>
            </div>
          )}

          {mode === "transit" && transitGeom && (
            <>
              <label className="range-row">
                <span>
                  <b>金星轨道倾角偏移</b>
                  <output>{venusTilt > 0 ? `+${venusTilt.toFixed(1)}°` : `${venusTilt.toFixed(1)}°`}</output>
                </span>
                <input
                  type="range"
                  min="-3.4"
                  max="3.4"
                  step="0.1"
                  value={venusTilt}
                  onChange={(e) => setVenusTilt(Number(e.target.value))}
                />
              </label>
              <div className="alignment-meter" aria-label={`凌日对齐度 ${transitGeom.alignmentScore}%`}>
                <span>错过日面</span>
                <div className="meter-track">
                  <div className="meter-fill" style={{ width: `${transitGeom.alignmentScore}%` }} />
                  <i style={{ left: `${transitGeom.alignmentScore}%` }} />
                </div>
                <span>过日心 {transitGeom.alignmentScore}%</span>
              </div>
            </>
          )}

          <div className="toggle-row">
            <div>
              <b>{isEclipseMode ? "太阳光线与影锥" : "辅助光路与视线"}</b>
              <span>{isEclipseMode ? "显示切线光路、本影与半影" : "显示阳光方向与观测辅助线"}</span>
            </div>
            <button
              className={showLight ? "toggle active" : "toggle"}
              onClick={() => setShowLight(!showLight)}
              aria-pressed={showLight}
            >
              <i />
            </button>
          </div>

          <div className="toggle-row">
            <div>
              <b>教学标注</b>
              <span>显示天体、节气与轨道节点名称</span>
            </div>
            <button
              className={showLabels ? "toggle active" : "toggle"}
              onClick={() => setShowLabels(!showLabels)}
              aria-pressed={showLabels}
            >
              <i />
            </button>
          </div>

          <div className="legend">
            {isEclipseMode ? (
              <>
                <span>
                  <i className="legend-ray" />
                  切线光线（决定影锥边界）
                </span>
                <span>
                  <i className="legend-penumbra" />
                  半影区（可见偏食）
                </span>
                <span>
                  <i className={`legend-umbra ${mode === "lunar" ? "is-lunar" : ""}`} />
                  {mode === "lunar" ? "本影区（红光折射·血月）" : "本影区（全食带）"}
                </span>
              </>
            ) : mode === "phases" ? (
              <>
                <span>
                  <i className="legend-ray" />
                  太阳平行入射光
                </span>
                <span>
                  <i className="legend-sight" />
                  地月观测视线（决定可见月相）
                </span>
              </>
            ) : mode === "seasons" ? (
              <>
                <span>
                  <i className="legend-ray" />
                  太阳直射光束（移动于南北回归线间）
                </span>
                <span>
                  <i className="legend-sight" />
                  地球自转轴（惯性定向不变）
                </span>
              </>
            ) : (
              <>
                <span>
                  <i className="legend-sight" />
                  北半球天文台视差视线
                </span>
                <span>
                  <i className="legend-ray" />
                  南半球天文台视差视线
                </span>
              </>
            )}
          </div>

          <a
            className="texture-credit"
            href="https://www.solarsystemscope.com/textures/"
            target="_blank"
            rel="noreferrer"
          >
            天体纹理：Solar System Scope · CC BY 4.0
          </a>
        </aside>
      </section>

      <section className="timeline-panel" aria-label="时间控制">
        <div className="transport-group">
          <button
            className="play-button"
            onClick={() => setPlaying(!playing)}
            aria-label={playing ? "暂停" : "播放"}
          >
            <Icon name={playing ? "pause" : "play"} />
          </button>
          <button
            type="button"
            className="speed-button"
            onClick={() => setSpeed((s) => (s === 0.5 ? 1 : s === 1 ? 2 : 0.5))}
            aria-label="切换播放倍速"
            title="切换播放倍速"
          >
            {speed}×
          </button>
        </div>

        <div className="time-readout">
          <strong>{sceneMeta.timeReadout}</strong>
          <span>{sceneMeta.timeCaption}</span>
        </div>

        <div className="timeline">
          <div className="timeline-labels">
            <span>{sceneMeta.timelineStart}</span>
            <b>{sceneMeta.phase}</b>
            <span>{sceneMeta.timelineEnd}</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            step="0.1"
            value={progress}
            onChange={(e) => {
              setPlaying(false);
              setProgress(Number(e.target.value));
            }}
            aria-label="天象过程时间"
          />
          <div className="milestones">
            {sceneMeta.milestones.map((m) => (
              <button
                key={m.label}
                type="button"
                className={`milestone-btn ${m.major ? "major" : ""} ${Math.abs(progress - m.progress) < 3.5 ? "current" : ""}`}
                style={{ left: `${m.progress}%` }}
                onClick={() => {
                  setPlaying(false);
                  setProgress(m.progress);
                  audioRef.current?.playMilestoneCue(Boolean(m.major));
                }}
              >
                <i />
                <span>{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="event-type">
          <span>{sceneMeta.eventKind}</span>
          <b>{sceneMeta.eventSubtitle}</b>
        </div>
      </section>
    </main>
  );
}
