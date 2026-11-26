"use client";

import type { ObserverViewState } from "./eclipseGeometry";
import type { ExtendedObserverState } from "./phenomenaGeometry";

interface ObserverViewportProps {
  observer: ObserverViewState | ExtendedObserverState;
  phase: string;
}

/** Exact SVG path for the illuminated portion of a Moon disc at phase cycle 0..1 (Northern Hemisphere view). */
function buildLunarPhasePath(cx: number, cy: number, r: number, cycle: number): string {
  // cycle: 0 = New, 0.25 = First Quarter (right lit), 0.5 = Full, 0.75 = Last Quarter (left lit)
  const phi = cycle * Math.PI * 2;
  const rx = Math.abs(Math.cos(phi)) * r;

  if (cycle < 0.008 || cycle > 0.992) return "";
  if (Math.abs(cycle - 0.5) < 0.008) {
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
  }

  const waxing = cycle < 0.5;
  if (waxing) {
    // Outer right semicircle from top to bottom (sweep = 1)
    // Inner terminator ellipse from bottom back to top:
    //   crescent (cycle < 0.25): curves right (sweep = 0)
    //   gibbous  (cycle > 0.25): curves left  (sweep = 1)
    const innerSweep = cycle < 0.25 ? 0 : 1;
    return `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;
  }
  // Waning: outer left semicircle from top to bottom (sweep = 0)
  // Inner terminator from bottom back to top:
  //   gibbous  (cycle < 0.75): curves right (sweep = 0)
  //   crescent (cycle > 0.75): curves left  (sweep = 1)
  const innerSweep = cycle < 0.75 ? 0 : 1;
  return `M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;
}

export function ObserverViewport({ observer, phase }: ObserverViewportProps) {
  const cx = 110;
  const cy = 110;

  if ("kind" in observer) {
    if (observer.kind === "phases") {
      const r = 52;
      const litPath = buildLunarPhasePath(cx, cy, r, observer.cycle);
      return (
        <div className="observer-card" aria-label="地球观测视角 · 实时月相">
          <div className="observer-header">
            <div>
              <span className="observer-kicker">LUNAR PHASE VIEW</span>
              <strong>地球观测视角</strong>
            </div>
            <span className="observer-badge">{phase}</span>
          </div>

          <div className="observer-scope">
            <svg viewBox="0 0 220 220" role="img" aria-label={`地球夜空中的${observer.phaseName}`}>
              <defs>
                <clipPath id="obs-phase-scope">
                  <circle cx={cx} cy={cy} r="98" />
                </clipPath>
                <clipPath id="obs-phase-moon">
                  <circle cx={cx} cy={cy} r={r} />
                </clipPath>
                <radialGradient id="obs-phase-sky" cx="50%" cy="50%" r="65%">
                  <stop offset="0%" stopColor="#0d1730" />
                  <stop offset="100%" stopColor="#03060f" />
                </radialGradient>
                <radialGradient id="obs-phase-lit" cx="42%" cy="38%" r="64%">
                  <stop offset="0%" stopColor="#f3efe5" />
                  <stop offset="58%" stopColor="#d2cec3" />
                  <stop offset="100%" stopColor="#948f85" />
                </radialGradient>
              </defs>

              <g clipPath="url(#obs-phase-scope)">
                <rect x="0" y="0" width="220" height="220" fill="url(#obs-phase-sky)" />
                <g opacity="0.78">
                  <circle cx="38" cy="52" r="1" fill="#dbe8ff" />
                  <circle cx="176" cy="48" r="1.2" fill="#ffe5be" />
                  <circle cx="168" cy="172" r="1" fill="#cfe0ff" />
                  <circle cx="48" cy="166" r="0.9" fill="#ffffff" />
                  <circle cx="182" cy="116" r="0.9" fill="#e6efff" />
                </g>

                {/* Subtle moonlight halo proportional to illumination */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={r * 1.48}
                  fill="rgba(218, 228, 250, 0.14)"
                  opacity={observer.illumination * 0.85}
                />

                <g clipPath="url(#obs-phase-moon)">
                  {/* Unlit Earthshine lunar hemisphere */}
                  <circle cx={cx} cy={cy} r={r} fill="#141a2b" />
                  {/* Illuminated portion */}
                  {litPath && <path d={litPath} fill="url(#obs-phase-lit)" />}
                  {/* Lunar maria overlay for realistic surface detail */}
                  <ellipse cx={cx - 15} cy={cy - 12} rx="17" ry="13" fill="rgba(56, 58, 66, 0.28)" />
                  <ellipse cx={cx + 16} cy={cy - 6} rx="14" ry="16" fill="rgba(56, 58, 66, 0.26)" />
                  <ellipse cx={cx + 5} cy={cy + 20} rx="19" ry="10" fill="rgba(56, 58, 66, 0.22)" />
                  <circle cx={cx - 20} cy={cy + 15} r="9" fill="rgba(56, 58, 66, 0.2)" />
                </g>

                <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(194, 210, 240, 0.24)" strokeWidth="1" />
                <g stroke="rgba(160, 184, 224, 0.16)" strokeWidth="0.75">
                  <line x1={cx} y1="14" x2={cx} y2="28" />
                  <line x1={cx} y1="192" x2={cx} y2="206" />
                  <line x1="14" y1={cy} x2="28" y2={cy} />
                  <line x1="192" y1={cy} x2="206" y2={cy} />
                </g>
              </g>
              <circle cx={cx} cy={cy} r="99" fill="none" stroke="rgba(149, 168, 206, 0.26)" strokeWidth="1" />
            </svg>
          </div>

          <div className="observer-metrics">
            <div>
              <span>月龄</span>
              <b>{observer.lunarAgeDays.toFixed(1)}天</b>
            </div>
            <div>
              <span>受光比例</span>
              <b>{Math.round(observer.illumination * 100)}%</b>
            </div>
            <div>
              <span>日月距角</span>
              <b>{observer.elongationDeg}°</b>
            </div>
          </div>
        </div>
      );
    }

    if (observer.kind === "seasons") {
      // Inertial-space cross-section: Earth's N-S rotational axis stays 100% FIXED at -axialTiltDeg
      // (pointing toward Polaris) throughout the entire orbit, while the direction of sunlight & terminator
      // sweeps around Earth cleanly as Earth orbits the Sun!
      // yearFraction: 0.00 = 春分 (Sun behind -Z), 0.25 = 夏至 (Sun on left -X),
      //               0.50 = 秋分 (Sun in front +Z), 0.75 = 冬至 (Sun on right +X)
      const r = 52;
      const axisTilt = observer.axialTiltDeg;
      const tropicY = Math.sin((axisTilt * Math.PI) / 180) * r;
      const polarY = Math.cos((axisTilt * Math.PI) / 180) * r;
      const tropicHalfW = Math.sqrt(Math.max(1, r * r - tropicY * tropicY));
      const polarHalfW = Math.sqrt(Math.max(1, r * r - polarY * polarY));

      // Map Earth's orbital angle to exact 3D vertical terminator ellipse on the Earth disc:
      // phi = yearFraction * 2PI -> Sun azimuth in ecliptic plane:
      //   sx = -sin(phi) (-1 at 夏至 left, +1 at 冬至 right)
      //   sz = -cos(phi) (-1 at 春分 back, +1 at 秋分 front)
      const phi = observer.yearFraction * Math.PI * 2;
      const sx = -Math.sin(phi);
      const sz = -Math.cos(phi);
      // Map to our exact phase-ellipse builder (cycle=0 dark/back, 0.25 right lit, 0.5 front lit, 0.75 left lit)
      const litCycle = ((1 - observer.yearFraction) % 1 + 1) % 1;
      const litHemispherePath = buildLunarPhasePath(cx, cy, r, litCycle);

      // Subsolar point projected onto screen disk (always at ecliptic y = cy!)
      const subsolarX = cx + sx * r;
      const leftRayOpacity = Math.max(0, -sx);
      const rightRayOpacity = Math.max(0, sx);

      return (
        <div className="observer-card" aria-label="地球日照与直射点剖面视图">
          <div className="observer-header">
            <div>
              <span className="observer-kicker">INSOLATION PROFILE · 惯性视角</span>
              <strong>地轴恒定与昼夜剖面</strong>
            </div>
            <span className="observer-badge">{phase}</span>
          </div>

          <div className="observer-scope">
            <svg viewBox="0 0 220 220" role="img" aria-label="地轴方向恒定不变的地球公转日照剖面">
              <defs>
                <clipPath id="obs-season-scope">
                  <circle cx={cx} cy={cy} r="98" />
                </clipPath>
                <clipPath id="obs-season-earth">
                  <circle cx={cx} cy={cy} r={r} />
                </clipPath>
                <radialGradient id="obs-season-lit-grad" cx="50%" cy="46%" r="60%">
                  <stop offset="0%" stopColor="#3c8ad8" />
                  <stop offset="68%" stopColor="#235c9c" />
                  <stop offset="100%" stopColor="#143a68" />
                </radialGradient>
              </defs>

              <g clipPath="url(#obs-season-scope)">
                <rect x="0" y="0" width="220" height="220" fill="#050915" />

                {/* Incoming solar rays from LEFT (strongest at 夏至) */}
                {leftRayOpacity > 0.08 && (
                  <g opacity={leftRayOpacity} stroke="rgba(255, 204, 102, 0.42)" strokeWidth="1">
                    <line x1="14" y1={cy - 30} x2={cx - r - 6} y2={cy - 30} />
                    <line x1="14" y1={cy} x2={cx - r - 3} y2={cy} stroke="rgba(255, 214, 114, 0.95)" strokeWidth="1.7" />
                    <line x1="14" y1={cy + 30} x2={cx - r - 6} y2={cy + 30} />
                    <polygon points={`${cx - r - 2},${cy} ${cx - r - 9},${cy - 3.5} ${cx - r - 9},${cy + 3.5}`} fill="#ffd672" stroke="none" />
                  </g>
                )}

                {/* Incoming solar rays from RIGHT (strongest at 冬至) */}
                {rightRayOpacity > 0.08 && (
                  <g opacity={rightRayOpacity} stroke="rgba(255, 204, 102, 0.42)" strokeWidth="1">
                    <line x1="206" y1={cy - 30} x2={cx + r + 6} y2={cy - 30} />
                    <line x1="206" y1={cy} x2={cx + r + 3} y2={cy} stroke="rgba(255, 214, 114, 0.95)" strokeWidth="1.7" />
                    <line x1="206" y1={cy + 30} x2={cx + r + 6} y2={cy + 30} />
                    <polygon points={`${cx + r + 2},${cy} ${cx + r + 9},${cy - 3.5} ${cx + r + 9},${cy + 3.5}`} fill="#ffd672" stroke="none" />
                  </g>
                )}

                {/* Earth disc: dark night base + exact 3D sunlit hemisphere */}
                <g clipPath="url(#obs-season-earth)">
                  <circle cx={cx} cy={cy} r={r} fill="#081124" />
                  {litHemispherePath && <path d={litHemispherePath} fill="url(#obs-season-lit-grad)" />}

                  {/* Fixed latitude parallels locked permanently to Earth's axialTiltDeg! */}
                  <g transform={`rotate(${-axisTilt.toFixed(2)} ${cx} ${cy})`}>
                    {/* Equator */}
                    <line x1={cx - r} y1={cy} x2={cx + r} y2={cy} stroke="rgba(255, 214, 128, 0.78)" strokeWidth="1.15" />
                    {axisTilt > 2 && (
                      <>
                        {/* Tropics of Cancer & Capricorn */}
                        <line
                          x1={cx - tropicHalfW}
                          y1={cy - tropicY}
                          x2={cx + tropicHalfW}
                          y2={cy - tropicY}
                          stroke="rgba(255, 168, 76, 0.48)"
                          strokeDasharray="3 3"
                          strokeWidth="0.95"
                        />
                        <line
                          x1={cx - tropicHalfW}
                          y1={cy + tropicY}
                          x2={cx + tropicHalfW}
                          y2={cy + tropicY}
                          stroke="rgba(255, 168, 76, 0.48)"
                          strokeDasharray="3 3"
                          strokeWidth="0.95"
                        />
                        {/* Arctic & Antarctic Circles */}
                        <line
                          x1={cx - polarHalfW}
                          y1={cy - polarY}
                          x2={cx + polarHalfW}
                          y2={cy - polarY}
                          stroke="rgba(130, 206, 255, 0.58)"
                          strokeDasharray="2 3"
                          strokeWidth="0.95"
                        />
                        <line
                          x1={cx - polarHalfW}
                          y1={cy + polarY}
                          x2={cx + polarHalfW}
                          y2={cy + polarY}
                          stroke="rgba(130, 206, 255, 0.58)"
                          strokeDasharray="2 3"
                          strokeWidth="0.95"
                        />
                      </>
                    )}
                  </g>
                </g>

                {/* Subtle ecliptic vertical normal reference line */}
                <line
                  x1={cx}
                  y1={cy - r - 18}
                  x2={cx}
                  y2={cy + r + 18}
                  stroke="rgba(148, 174, 218, 0.18)"
                  strokeDasharray="2 4"
                  strokeWidth="0.9"
                />

                {/* FIXED Earth Rotational Axis (always leaning left at -axialTiltDeg toward Polaris!) */}
                <g transform={`rotate(${-axisTilt.toFixed(2)} ${cx} ${cy})`}>
                  <line x1={cx} y1={cy - r - 19} x2={cx} y2={cy + r + 19} stroke="rgba(176, 218, 255, 0.88)" strokeWidth="1.35" />
                  <circle cx={cx} cy={cy - r - 19} r="2.2" fill="#9cd2ff" />
                  <text x={cx + 5} y={cy - r - 11} fill="#b9dcff" fontSize="9" fontFamily="monospace">
                    N {axisTilt.toFixed(1)}°
                  </text>
                  <text x={cx + 5} y={cy + r + 18} fill="#7688aa" fontSize="9" fontFamily="monospace">
                    S
                  </text>
                </g>

                {/* Live Subsolar Direct-Hit Marker (solid gold on front hemisphere, hollow dashed when on far hemisphere) */}
                {sz >= -0.05 ? (
                  <circle cx={subsolarX} cy={cy} r="3.6" fill="#ffd870" stroke="#081124" strokeWidth="1" />
                ) : (
                  <circle
                    cx={subsolarX}
                    cy={cy}
                    r="3.6"
                    fill="none"
                    stroke="rgba(255, 214, 114, 0.72)"
                    strokeDasharray="2 1.5"
                    strokeWidth="1.2"
                  />
                )}

                <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(120, 192, 255, 0.45)" strokeWidth="1.2" />
              </g>
              <circle cx={cx} cy={cy} r="99" fill="none" stroke="rgba(149, 168, 206, 0.26)" strokeWidth="1" />
            </svg>
          </div>

          <div className="observer-metrics">
            <div>
              <span>太阳直射</span>
              <b>
                {observer.subsolarLatDeg >= 0 ? "N " : "S "}
                {Math.abs(observer.subsolarLatDeg).toFixed(1)}°
              </b>
            </div>
            <div>
              <span>40°N 正午</span>
              <b>{observer.noonAltitude40N.toFixed(1)}°</b>
            </div>
            <div>
              <span>40°N 昼长</span>
              <b>{observer.daylightHours40N.toFixed(1)}h</b>
            </div>
          </div>
        </div>
      );
    }

    // Transit of Venus viewfinder + live photometric light curve!
    const sunR = 54;
    const sunCy = 92;
    const vx = cx + observer.offsetX * sunR;
    const vy = sunCy + observer.offsetY * sunR;
    const vr = Math.max(3.2, sunR * observer.venusRatio);

    const curvePath = observer.lightCurve
      .map((pt, i) => {
        const px = 26 + pt.t * 168;
        const py = 170 + (pt.dip / 0.12) * 20;
        return `${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`;
      })
      .join(" ");
    const cursorX = 26 + observer.progress01 * 168;
    const cursorY = 170 + ((100 - observer.fluxPercent) / 0.12) * 20;

    return (
      <div className="observer-card" aria-label="地球观测视角 · 金星凌日与光变曲线">
        <div className="observer-header">
          <div>
            <span className="observer-kicker">TRANSIT PHOTOMETRY</span>
            <strong>凌日望远镜与光变曲线</strong>
          </div>
          <span className="observer-badge">{phase}</span>
        </div>

        <div className="observer-scope">
          <svg viewBox="0 0 220 220" role="img" aria-label="金星凌日太阳圆面与光度曲线">
            <defs>
              <clipPath id="obs-transit-scope">
                <circle cx={cx} cy={cy} r="98" />
              </clipPath>
              <radialGradient id="obs-transit-sun" cx="48%" cy="46%" r="54%">
                <stop offset="0%" stopColor="#fffdf0" />
                <stop offset="56%" stopColor="#ffdc7a" />
                <stop offset="86%" stopColor="#ff9f32" />
                <stop offset="100%" stopColor="#d95212" />
              </radialGradient>
            </defs>

            <g clipPath="url(#obs-transit-scope)">
              <rect x="0" y="0" width="220" height="220" fill="#040712" />
              {/* Soft solar glow */}
              <circle cx={cx} cy={sunCy} r={sunR * 1.48} fill="rgba(255, 178, 64, 0.16)" />
              {/* Solar photosphere */}
              <circle cx={cx} cy={sunCy} r={sunR} fill="url(#obs-transit-sun)" />

              {/* Transit chord dashed trajectory */}
              <line
                x1={cx - 82}
                y1={vy}
                x2={cx + 82}
                y2={vy}
                stroke="rgba(255, 224, 152, 0.25)"
                strokeDasharray="3 3"
                strokeWidth="0.9"
              />

              {/* Crisp dark Venus silhouette + subtle Cytherean atmospheric aureole */}
              <circle cx={vx} cy={vy} r={vr + 1.2} fill="none" stroke="rgba(255, 214, 138, 0.55)" strokeWidth="0.8" />
              <circle cx={vx} cy={vy} r={vr} fill="#05070f" />

              {/* Live Exoplanet-style Photometric Transit Light Curve at bottom */}
              <rect x="20" y="156" width="180" height="44" rx="6" fill="rgba(7, 12, 26, 0.86)" stroke="rgba(148, 172, 214, 0.18)" strokeWidth="0.8" />
              <line x1="26" y1="170" x2="194" y2="170" stroke="rgba(148, 172, 214, 0.16)" strokeDasharray="2 3" strokeWidth="0.7" />
              <path d={curvePath} fill="none" stroke="#ffc660" strokeWidth="1.5" />
              <circle cx={cursorX} cy={cursorY} r="3" fill="#ffffff" stroke="#ffc660" strokeWidth="1.5" />
              <text x="28" y="165" fill="#7c8ba8" fontSize="7.5" fontFamily="monospace">FLUX</text>
            </g>

            <circle cx={cx} cy={cy} r="99" fill="none" stroke="rgba(149, 168, 206, 0.26)" strokeWidth="1" />
          </svg>
        </div>

        <div className="observer-metrics">
          <div>
            <span>日面光度</span>
            <b>{observer.fluxPercent.toFixed(3)}%</b>
          </div>
          <div>
            <span>金星角距</span>
            <b>{observer.separation.toFixed(2)} R☉</b>
          </div>
          <div>
            <span>凌日状态</span>
            <b>{observer.inTransit ? "日面内" : "日面外"}</b>
          </div>
        </div>
      </div>
    );
  }

  // Original Solar & Lunar Eclipse Observer Viewfinder
  const baseR = observer.mode === "solar" ? 36 : 38;
  const isSolar = observer.mode === "solar";
  const moonX = cx + observer.offsetX * baseR;
  const moonY = cy + observer.offsetY * baseR;
  const moonR = baseR * observer.occluderRatio;

  const shadowX = cx + observer.offsetX * baseR;
  const shadowY = cy + observer.offsetY * baseR;
  const umbraR = baseR * observer.occluderRatio;
  const penumbraR = baseR * observer.penumbraRatio;

  const skyDarkness = isSolar ? Math.pow(observer.obscuration, 2.2) : 1;
  const diamondX = cx + Math.cos(observer.diamondAngle) * (baseR + 1);
  const diamondY = cy + Math.sin(observer.diamondAngle) * (baseR + 1);

  return (
    <div className="observer-card" aria-label="地球观测视角实时模拟">
      <div className="observer-header">
        <div>
          <span className="observer-kicker">EARTH OBSERVER VIEW</span>
          <strong>地球观测视角</strong>
        </div>
        <span className="observer-badge">{phase}</span>
      </div>

      <div className="observer-scope">
        <svg viewBox="0 0 220 220" role="img" aria-label={isSolar ? "从地球仰望太阳的日食实景" : "从地球仰望月球的月食实景"}>
          <defs>
            <clipPath id="obs-scope-clip">
              <circle cx={cx} cy={cy} r="98" />
            </clipPath>
            <clipPath id="obs-moon-clip">
              <circle cx={cx} cy={cy} r={baseR} />
            </clipPath>

            <radialGradient id="obs-sky-day" cx="50%" cy="50%" r="65%">
              <stop offset="0%" stopColor={isSolar ? `rgba(26, 48, 86, ${1 - skyDarkness * 0.85})` : "rgba(10, 16, 34, 1)"} />
              <stop offset="100%" stopColor="#040711" />
            </radialGradient>

            <radialGradient id="obs-sun-disc" cx="46%" cy="46%" r="54%">
              <stop offset="0%" stopColor="#fffdf0" />
              <stop offset="55%" stopColor="#ffe085" />
              <stop offset="86%" stopColor="#ffaa38" />
              <stop offset="100%" stopColor="#f06818" />
            </radialGradient>

            <radialGradient id="obs-corona-glow" cx="50%" cy="50%" r="50%">
              <stop offset="28%" stopColor="rgba(255, 248, 232, 0.92)" />
              <stop offset="44%" stopColor="rgba(216, 230, 255, 0.42)" />
              <stop offset="72%" stopColor="rgba(148, 182, 240, 0.12)" />
              <stop offset="100%" stopColor="rgba(80, 120, 200, 0)" />
            </radialGradient>

            <radialGradient id="obs-sun-bloom" cx="50%" cy="50%" r="50%">
              <stop offset="30%" stopColor="rgba(255, 198, 92, 0.5)" />
              <stop offset="65%" stopColor="rgba(255, 134, 34, 0.14)" />
              <stop offset="100%" stopColor="rgba(255, 100, 20, 0)" />
            </radialGradient>

            <radialGradient id="obs-moon-surface" cx="40%" cy="38%" r="65%">
              <stop offset="0%" stopColor="#ebe8e0" />
              <stop offset="55%" stopColor="#cbc7be" />
              <stop offset="100%" stopColor="#8a867e" />
            </radialGradient>

            <radialGradient id="obs-earth-umbra-red" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(96, 18, 10, 0.94)" />
              <stop offset="65%" stopColor="rgba(168, 48, 18, 0.88)" />
              <stop offset="92%" stopColor="rgba(214, 88, 32, 0.72)" />
              <stop offset="100%" stopColor="rgba(45, 76, 98, 0.0)" />
            </radialGradient>

            <radialGradient id="obs-earth-penumbra" cx="50%" cy="50%" r="50%">
              <stop offset="50%" stopColor="rgba(8, 12, 24, 0.46)" />
              <stop offset="100%" stopColor="rgba(8, 12, 24, 0)" />
            </radialGradient>

            <radialGradient id="obs-diamond" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="28%" stopColor="rgba(255, 246, 214, 0.95)" />
              <stop offset="65%" stopColor="rgba(255, 195, 102, 0.35)" />
              <stop offset="100%" stopColor="rgba(255, 180, 80, 0)" />
            </radialGradient>
          </defs>

          <g clipPath="url(#obs-scope-clip)">
            <rect x="0" y="0" width="220" height="220" fill="url(#obs-sky-day)" />

            <g opacity={isSolar ? 0.12 + skyDarkness * 0.88 : 0.85}>
              <circle cx="42" cy="48" r="1.1" fill="#dce8ff" />
              <circle cx="174" cy="54" r="1.3" fill="#ffe6c0" />
              <circle cx="164" cy="166" r="1" fill="#cfe0ff" />
              <circle cx="52" cy="162" r="0.9" fill="#ffffff" />
              <circle cx="84" cy="36" r="0.8" fill="#dbe7ff" />
              <circle cx="184" cy="112" r="1" fill="#ffd9a8" />
              <circle cx="34" cy="108" r="0.9" fill="#e6efff" />
              <circle cx="136" cy="182" r="0.8" fill="#ffffff" />
            </g>

            {isSolar ? (
              <>
                <circle
                  cx={cx}
                  cy={cy}
                  r={baseR * 2.15}
                  fill="url(#obs-sun-bloom)"
                  opacity={Math.max(0.18, 1 - observer.obscuration * 0.78)}
                />

                {observer.totality > 0.04 && (
                  <g opacity={observer.totality}>
                    <circle cx={cx} cy={cy} r={baseR * 2.55} fill="url(#obs-corona-glow)" />
                    <ellipse
                      cx={cx}
                      cy={cy}
                      rx={baseR * 2.45}
                      ry={baseR * 0.85}
                      fill="url(#obs-corona-glow)"
                      opacity="0.65"
                      transform={`rotate(-14 ${cx} ${cy})`}
                    />
                    <ellipse
                      cx={cx}
                      cy={cy}
                      rx={baseR * 1.95}
                      ry={baseR * 0.62}
                      fill="url(#obs-corona-glow)"
                      opacity="0.45"
                      transform={`rotate(22 ${cx} ${cy})`}
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={baseR + 1.5}
                      fill="none"
                      stroke="rgba(255, 86, 112, 0.85)"
                      strokeWidth="2.2"
                    />
                  </g>
                )}

                <circle cx={cx} cy={cy} r={baseR} fill="url(#obs-sun-disc)" />
                <circle cx={moonX} cy={moonY} r={moonR} fill="#060913" />
                <circle
                  cx={moonX}
                  cy={moonY}
                  r={moonR}
                  fill="none"
                  stroke="rgba(164, 194, 240, 0.16)"
                  strokeWidth="0.9"
                />

                {observer.diamondRing > 0.08 && (
                  <g opacity={observer.diamondRing}>
                    <circle cx={diamondX} cy={diamondY} r={22} fill="url(#obs-diamond)" />
                    <line
                      x1={diamondX - 24}
                      y1={diamondY}
                      x2={diamondX + 24}
                      y2={diamondY}
                      stroke="rgba(255,250,235,0.85)"
                      strokeWidth="1.2"
                    />
                    <line
                      x1={diamondX}
                      y1={diamondY - 24}
                      x2={diamondX}
                      y2={diamondY + 24}
                      stroke="rgba(255,250,235,0.85)"
                      strokeWidth="1.2"
                    />
                  </g>
                )}
              </>
            ) : (
              <>
                <circle
                  cx={shadowX}
                  cy={shadowY}
                  r={umbraR}
                  fill="none"
                  stroke="rgba(220, 96, 56, 0.24)"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />

                <g clipPath="url(#obs-moon-clip)">
                  <circle cx={cx} cy={cy} r={baseR} fill="url(#obs-moon-surface)" />
                  <ellipse cx={cx - 11} cy={cy - 9} rx="13" ry="10" fill="rgba(78, 76, 72, 0.35)" />
                  <ellipse cx={cx + 12} cy={cy - 4} rx="10" ry="12" fill="rgba(78, 76, 72, 0.32)" />
                  <ellipse cx={cx + 3} cy={cy + 14} rx="14" ry="8" fill="rgba(78, 76, 72, 0.28)" />
                  <circle cx={cx - 15} cy={cy + 11} r="7" fill="rgba(78, 76, 72, 0.24)" />

                  <circle cx={shadowX} cy={shadowY} r={penumbraR} fill="url(#obs-earth-penumbra)" />
                  <circle cx={shadowX} cy={shadowY} r={umbraR} fill="url(#obs-earth-umbra-red)" />
                </g>

                <circle
                  cx={cx}
                  cy={cy}
                  r={baseR}
                  fill="none"
                  stroke={observer.totality > 0.5 ? "rgba(235, 108, 52, 0.35)" : "rgba(225, 232, 245, 0.25)"}
                  strokeWidth="1"
                />
              </>
            )}

            <g stroke="rgba(160, 184, 224, 0.16)" strokeWidth="0.75">
              <line x1={cx} y1="14" x2={cx} y2="30" />
              <line x1={cx} y1="190" x2={cx} y2="206" />
              <line x1="14" y1={cy} x2="30" y2={cy} />
              <line x1="190" y1={cy} x2="206" y2={cy} />
            </g>
          </g>

          <circle cx={cx} cy={cy} r="99" fill="none" stroke="rgba(149, 168, 206, 0.26)" strokeWidth="1" />
          <circle cx={cx} cy={cy} r="105" fill="none" stroke="rgba(149, 168, 206, 0.1)" strokeDasharray="2 6" strokeWidth="1" />
        </svg>
      </div>

      <div className="observer-metrics">
        <div>
          <span>食分</span>
          <b>{observer.magnitude.toFixed(2)}</b>
        </div>
        <div>
          <span>{isSolar ? "日面遮蔽" : "入影比例"}</span>
          <b>{Math.round(observer.obscuration * 100)}%</b>
        </div>
        <div>
          <span>{isSolar ? "月/日视径比" : "本影/月径比"}</span>
          <b>{observer.occluderRatio.toFixed(2)}×</b>
        </div>
      </div>
    </div>
  );
}
