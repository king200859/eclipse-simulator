"use client";

import { useEffect, useMemo, useState } from "react";

type EclipseMode = "solar" | "lunar";

const Icon = ({ name }: { name: "play" | "pause" | "reset" | "minus" | "plus" | "info" }) => {
  const paths = {
    play: <path d="M8 5v14l11-7z" />,
    pause: <><path d="M7 5h4v14H7z" /><path d="M14 5h4v14h-4z" /></>,
    reset: <><path d="M4 4v6h6" /><path d="M5.5 15a7 7 0 1 0 .4-7.5L4 10" /></>,
    minus: <path d="M5 12h14" />,
    plus: <><path d="M5 12h14" /><path d="M12 5v14" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6" /><path d="M12 7.5h.01" /></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24">{paths[name]}</svg>;
};

export default function Home() {
  const [mode, setMode] = useState<EclipseMode>("solar");
  const [progress, setProgress] = useState(50);
  const [playing, setPlaying] = useState(false);
  const [tilt, setTilt] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [showLight, setShowLight] = useState(true);
  const [showLabels, setShowLabels] = useState(true);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setProgress((current) => current >= 100 ? 0 : current + 0.25);
    }, 35);
    return () => window.clearInterval(timer);
  }, [playing]);

  const phase = useMemo(() => {
    if (progress < 18) return "食始之前";
    if (progress < 38) return mode === "solar" ? "初亏" : "半影食始";
    if (progress < 47) return mode === "solar" ? "食既" : "初亏";
    if (progress < 54) return "食甚";
    if (progress < 63) return mode === "solar" ? "生光" : "复圆中";
    if (progress < 83) return "复圆";
    return "食终之后";
  }, [progress, mode]);

  const time = useMemo(() => {
    const start = mode === "solar" ? 9 * 60 + 15 : 20 * 60 + 2;
    const total = mode === "solar" ? 188 : 214;
    const minutes = start + Math.round(total * progress / 100);
    return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  }, [progress, mode]);

  const reset = () => {
    setProgress(50); setPlaying(false); setTilt(0); setZoom(1);
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand" aria-label="食，光影实验室">
          <span className="brand-mark"><span /></span>
          <div><strong>食</strong><small>光影实验室</small></div>
        </div>
        <nav className="mode-switch" aria-label="食类型">
          <button className={mode === "solar" ? "active" : ""} onClick={() => { setMode("solar"); setProgress(50); }}>日食</button>
          <button className={mode === "lunar" ? "active" : ""} onClick={() => { setMode("lunar"); setProgress(50); }}>月食</button>
        </nav>
        <div className="header-actions">
          <span className="status-dot">实时模拟</span>
          <button className="icon-button" onClick={reset} aria-label="重置模拟"><Icon name="reset" /></button>
        </div>
      </header>

      <section className="workspace">
        <div className={`space-stage ${mode} ${showLight ? "light-on" : "light-off"}`} style={{ "--stage-zoom": zoom, "--tilt": `${tilt}deg`, "--progress": progress } as React.CSSProperties}>
          <div className="stars star-a" /><div className="stars star-b" />
          <div className="alignment-line" />
          <div className="light-field"><div className="ray ray-1" /><div className="ray ray-2" /><div className="ray ray-3" /><div className="ray ray-4" /><div className="ray ray-5" /></div>
          <div className="penumbra upper" /><div className="penumbra lower" /><div className="umbra" />

          <div className="celestial sun">
            <span className="corona" /><span className="solar-flares" /><span className="orb"><i className="solar-granules" /></span>
          </div>
          <div className="celestial earth">
            <span className="atmosphere" />
            <span className="orb"><i className="land land-a" /><i className="land land-b" /><i className="land land-c" /><i className="clouds" /><i className="earth-gloss" /></span>
            <span className="night" />
          </div>
          <div className="orbit"><div className="celestial moon"><span className="orb"><i className="maria" /><i className="craters" /></span></div></div>

          {showLabels && <>
            <div className="object-label label-sun"><b>太阳</b><span>光源</span></div>
            <div className="object-label label-moon"><b>月球</b><span>{mode === "solar" ? "遮挡光线" : "进入地影"}</span></div>
            <div className="object-label label-earth"><b>地球</b><span>{mode === "solar" ? "本影落点" : "遮挡光线"}</span></div>
            <div className="shadow-label label-penumbra"><i />半影区</div>
            <div className="shadow-label label-umbra"><i />本影区</div>
          </>}

          <div className="stage-copy">
            <span className="eyebrow">{mode === "solar" ? "SOLAR ECLIPSE" : "LUNAR ECLIPSE"}</span>
            <h1>{mode === "solar" ? "当月影掠过地球" : "当地影吞没月球"}</h1>
            <p>{mode === "solar" ? "月球运行到太阳与地球之间，影子投向地球。" : "地球运行到太阳与月球之间，月球进入地球的影子。"}</p>
          </div>

          <div className="zoom-control" aria-label="视图缩放">
            <button onClick={() => setZoom((z) => Math.max(.75, +(z - .1).toFixed(2)))} aria-label="缩小"><Icon name="minus" /></button>
            <span>{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(1.25, +(z + .1).toFixed(2)))} aria-label="放大"><Icon name="plus" /></button>
          </div>
        </div>

        <aside className="control-panel">
          <div className="panel-heading"><div><span>模拟控制</span><b>{phase}</b></div><span className="phase-index">{mode === "solar" ? "01" : "02"}</span></div>

          <div className="fact-card">
            <Icon name="info" />
            <div><strong>{mode === "solar" ? "为何不是每月都有日食？" : "为何月亮会变成红色？"}</strong><p>{mode === "solar" ? "月球轨道相对黄道倾斜约 5.1°，多数新月会从太阳上方或下方经过。" : "地球大气会散射蓝光，并将偏红的光线折射进本影，照亮月面。"}</p></div>
          </div>

          <label className="range-row"><span><b>轨道倾角</b><output>{tilt.toFixed(1)}°</output></span><input type="range" min="-8" max="8" step="0.1" value={tilt} onChange={(e) => setTilt(Number(e.target.value))} /></label>
          <div className="alignment-meter"><span>未对齐</span><div><i style={{ left: `${50 + Math.abs(tilt) * 5}%` }} /></div><span>完美对齐</span></div>

          <div className="toggle-row"><div><b>太阳光线</b><span>显示光线传播路径</span></div><button className={showLight ? "toggle active" : "toggle"} onClick={() => setShowLight(!showLight)} aria-pressed={showLight}><i /></button></div>
          <div className="toggle-row"><div><b>教学标注</b><span>显示天体与影区名称</span></div><button className={showLabels ? "toggle active" : "toggle"} onClick={() => setShowLabels(!showLabels)} aria-pressed={showLabels}><i /></button></div>

          <div className="legend"><span><i className="legend-ray" />太阳光线</span><span><i className="legend-penumbra" />半影</span><span><i className="legend-umbra" />本影</span></div>
        </aside>
      </section>

      <section className="timeline-panel" aria-label="时间控制">
        <button className="play-button" onClick={() => setPlaying(!playing)} aria-label={playing ? "暂停" : "播放"}><Icon name={playing ? "pause" : "play"} /></button>
        <div className="time-readout"><strong>{time}</strong><span>模拟时间</span></div>
        <div className="timeline">
          <div className="timeline-labels"><span>{mode === "solar" ? "09:15" : "20:02"}</span><b>{phase}</b><span>{mode === "solar" ? "12:23" : "23:36"}</span></div>
          <input type="range" min="0" max="100" step=".1" value={progress} onChange={(e) => setProgress(Number(e.target.value))} aria-label="食过程时间" />
          <div className="milestones"><i /><i /><i className="major" /><i /><i /></div>
        </div>
        <div className="event-type"><span>{mode === "solar" ? "日全食" : "月全食"}</span><b>{mode === "solar" ? "全食带中心线" : "月球位于本影中"}</b></div>
      </section>
    </main>
  );
}
