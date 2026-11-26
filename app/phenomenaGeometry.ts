import {
  STAGE_HEIGHT,
  STAGE_WIDTH,
  type CircleBody,
  type ContactMilestone,
  type EclipseMode,
  type Vec2,
} from "./eclipseGeometry";

export type SceneMode = EclipseMode | "phases" | "seasons" | "transit";

export interface PhaseObserverState {
  kind: "phases";
  /** 0..1 synodic cycle (0 = New Moon, 0.25 = First Quarter, 0.5 = Full Moon, 0.75 = Last Quarter). */
  cycle: number;
  /** 0..1 illuminated fraction visible from Earth. */
  illumination: number;
  /** Lunar age in days (0..29.53). */
  lunarAgeDays: number;
  /** Sun-Earth-Moon elongation angle in degrees (0..360). */
  elongationDeg: number;
  phaseName: string;
}

export interface SeasonsObserverState {
  kind: "seasons";
  /** Subsolar latitude in degrees (-axialTilt .. +axialTilt). */
  subsolarLatDeg: number;
  /** Axial tilt in degrees (default 23.4). */
  axialTiltDeg: number;
  /** Noon solar altitude at 40°N in degrees. */
  noonAltitude40N: number;
  /** Approximate daylight duration at 40°N in hours. */
  daylightHours40N: number;
  /** 0..1 year progress (0 = Vernal Equinox, 0.25 = Summer Solstice, 0.5 = Autumnal, 0.75 = Winter). */
  yearFraction: number;
  seasonName: string;
}

export interface TransitObserverState {
  kind: "transit";
  /** Venus horizontal offset in solar radii (-1.5..+1.5). */
  offsetX: number;
  /** Venus vertical offset in solar radii. */
  offsetY: number;
  /** Venus apparent radius / Solar radius (~0.048 for clear visibility, true ~0.032). */
  venusRatio: number;
  /** True when Venus overlaps solar disc. */
  inTransit: boolean;
  /** Relative flux drop (1.0 outside transit, ~0.9990 during full ingress). */
  fluxPercent: number;
  /** 0..1 transit progress for light curve cursor. */
  progress01: number;
  /** Precomputed light curve points [{ x: 0..1, flux: 0..1 }]. */
  lightCurve: { t: number; dip: number }[];
  /** Angular separation in solar radii. */
  separation: number;
}

export type ExtendedObserverState =
  | PhaseObserverState
  | SeasonsObserverState
  | TransitObserverState;

export interface PhaseOrbitMarker {
  label: string;
  x: number;
  y: number;
  progress: number;
  active: boolean;
}

export interface PhasesGeometry {
  kind: "phases";
  sun: CircleBody;
  earth: CircleBody;
  moon: CircleBody;
  orbitCenter: Vec2;
  orbitRx: number;
  orbitRy: number;
  orbitMarkers: PhaseOrbitMarker[];
  moonSunDir: [number, number, number];
  phase: string;
  eventKind: string;
  eventSubtitle: string;
  timeReadout: string;
  timeCaption: string;
  insightTitle: string;
  insightBody: string;
  milestones: ContactMilestone[];
  observer: PhaseObserverState;
}

export interface SeasonStation {
  label: string;
  date: string;
  x: number;
  y: number;
  progress: number;
  active: boolean;
}

export interface SeasonsGeometry {
  kind: "seasons";
  sun: CircleBody;
  earth: CircleBody;
  /** GPU transform scale for perspective depth (keeps WebGL canvas width constant so it never resizes/flickers). */
  earthDepthScale: number;
  orbitCenter: Vec2;
  orbitRx: number;
  orbitRy: number;
  stations: SeasonStation[];
  earthSunDir: [number, number, number];
  /** Screen-plane vector for Earth's tilted north pole axis (fixed in inertial space). */
  axisTop: Vec2;
  axisBottom: Vec2;
  /** Direct solar ray hitting Earth's subsolar point. */
  subsolarHit: Vec2;
  phase: string;
  eventKind: string;
  eventSubtitle: string;
  timeReadout: string;
  timeCaption: string;
  insightTitle: string;
  insightBody: string;
  milestones: ContactMilestone[];
  observer: SeasonsObserverState;
}

export interface TransitGeometry {
  kind: "transit";
  sun: CircleBody;
  venus: CircleBody;
  earth: CircleBody;
  orbitPath: Vec2[];
  /** Parallax sightlines from Earth's north & south observatories through Venus onto Sun's disc. */
  parallaxRays: { x1: number; y1: number; x2: number; y2: number; label: string }[];
  solarRays: { x1: number; y1: number; x2: number; y2: number }[];
  alignmentScore: number;
  phase: string;
  eventKind: string;
  eventSubtitle: string;
  timeReadout: string;
  timeCaption: string;
  insightTitle: string;
  insightBody: string;
  milestones: ContactMilestone[];
  observer: TransitObserverState;
}

const CENTER_Y = 348;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computePhasesGeometry(progress: number): PhasesGeometry {
  const cycle = ((progress % 100) + 100) % 100 / 100; // 0..1
  const sun: CircleBody = { x: 136, y: CENTER_Y, r: 120 };
  const orbitCenter: Vec2 = { x: 748, y: CENTER_Y };
  const orbitRx = 228;
  const orbitRy = 186;
  const earth: CircleBody = { x: orbitCenter.x, y: orbitCenter.y, r: 58 };

  // Angle theta: 0 = New Moon (directly between Sun and Earth, left side at -X)
  // Counter-clockwise orbit viewed from North ecliptic pole:
  // cycle 0.00 -> angle PI (left, between Sun & Earth) = New Moon
  // cycle 0.25 -> angle PI/2 (bottom in screen Y+ down -> Wait: screen Y+ is down, so CCW is decreasing angle!)
  // Let's place First Quarter at bottom (y > center) and Full Moon on the right (+X), Last Quarter at top (y < center)
  const theta = Math.PI - cycle * Math.PI * 2;
  const moonX = orbitCenter.x + Math.cos(theta) * orbitRx;
  const moonY = orbitCenter.y + Math.sin(theta) * orbitRy;
  const moon: CircleBody = { x: moonX, y: moonY, r: 25 };

  // Sunlight always comes strongly from the left (-X) toward the Moon
  const dxS = sun.x - moonX;
  const dyS = sun.y - moonY;
  const len = Math.hypot(dxS, dyS) || 1;
  // Slightly tilt toward camera (+Z = 0.22) so the sunlit crescent is vivid in 3D
  const moonSunDir: [number, number, number] = [dxS / len, -dyS / len, 0.22];

  const elongationDeg = Math.round(cycle * 360) % 360;
  const illumination = (1 - Math.cos(cycle * Math.PI * 2)) * 0.5;
  const lunarAgeDays = cycle * 29.53;

  let phaseName = "新月（朔）";
  let insightTitle = "为何月相每 29.5 天循环一次？";
  let insightBody = "月球本身不发光，太阳始终照亮月球面向太阳的一半。随着月球绕地球公转，地球上能看到的亮面比例不断变化，形成朔望月周期。";

  if (cycle < 0.04 || cycle >= 0.96) {
    phaseName = "新月（朔）";
    insightTitle = "新月为何在夜空中看不见？";
    insightBody = "此时月球运行到太阳与地球之间，背向太阳的暗面朝向地球，且与太阳同升同落，淹没在白昼阳光之中。";
  } else if (cycle < 0.21) {
    phaseName = "蛾眉月";
    insightTitle = "黄昏西天的一弯蛾眉月";
    insightBody = "新月后数日，月球东移离开太阳视线，日落后不久在西方低空可见右半边微亮的弯月，暗面常带有地球反光照亮的「地照」。";
  } else if (cycle < 0.29) {
    phaseName = "上弦月";
    insightTitle = "「上上上西西」的上弦月";
    insightBody = "日、地、月呈 90° 直角，地球上看到月球西半边（右侧）被照亮，约在正午升起、半夜落下，上半夜挂在西天。";
  } else if (cycle < 0.46) {
    phaseName = "盈凸月";
    insightTitle = "日渐丰满的盈凸月";
    insightBody = "月球继续向满月运行，受光比例超过 50%，黄昏时已高悬东南天空，为即将到来的满月蓄势。";
  } else if (cycle < 0.54) {
    phaseName = "满月（望）";
    insightTitle = "日月相望的满月之夜";
    insightBody = "地球位于太阳与月球之间，太阳正面照亮朝向地球的整面月盘（被照率 100%）。因白道有 5.1° 倾角，多数满月不会落入地影。";
  } else if (cycle < 0.71) {
    phaseName = "亏凸月";
    insightTitle = "满月之后的亏凸月";
    insightBody = "望日过后月球亮面开始从西侧（右缘）逐渐亏缺，升起时间每天推迟约 50 分钟。";
  } else if (cycle < 0.79) {
    phaseName = "下弦月";
    insightTitle = "黎明东方的下弦月";
    insightBody = "日地月再次构成直角，地球上看到月球东半边（左侧）发亮，半夜升起、清晨高挂南天，日出后仍可在蓝天中看见。";
  } else {
    phaseName = "残月";
    insightTitle = "拂晓东方的一钩残月";
    insightBody = "在下一个朔望月开启前，月球再次逼近太阳方向，清晨日出前可在东方低空捕捉到纤细的残月弧光。";
  }

  const markerDefs = [
    { label: "新月", p: 0 },
    { label: "蛾眉月", p: 12.5 },
    { label: "上弦月", p: 25 },
    { label: "盈凸月", p: 37.5 },
    { label: "满月", p: 50 },
    { label: "亏凸月", p: 62.5 },
    { label: "下弦月", p: 75 },
    { label: "残月", p: 87.5 },
  ];

  const orbitMarkers: PhaseOrbitMarker[] = markerDefs.map((m) => {
    const a = Math.PI - (m.p / 100) * Math.PI * 2;
    return {
      label: m.label,
      x: orbitCenter.x + Math.cos(a) * (orbitRx + 42),
      y: orbitCenter.y + Math.sin(a) * (orbitRy + 32),
      progress: m.p,
      active: Math.abs(progress - m.p) < 4.5 || (m.p === 0 && progress > 95.5),
    };
  });

  const milestones: ContactMilestone[] = [
    { label: "新月", progress: 0 },
    { label: "上弦月", progress: 25 },
    { label: "满月", progress: 50, major: true },
    { label: "下弦月", progress: 75 },
    { label: "下轮新月", progress: 99 },
  ];

  return {
    kind: "phases",
    sun,
    earth,
    moon,
    orbitCenter,
    orbitRx,
    orbitRy,
    orbitMarkers,
    moonSunDir,
    phase: phaseName,
    eventKind: phaseName,
    eventSubtitle: `农历约第 ${Math.max(1, Math.min(30, Math.round(lunarAgeDays) + 1))} 日 · 亮面 ${Math.round(illumination * 100)}%`,
    timeReadout: `D+${lunarAgeDays.toFixed(1)}`,
    timeCaption: "月龄（天）",
    insightTitle,
    insightBody,
    milestones,
    observer: {
      kind: "phases",
      cycle,
      illumination,
      lunarAgeDays,
      elongationDeg,
      phaseName,
    },
  };
}

export function computeSeasonsGeometry(progress: number, axialTiltDeg: number): SeasonsGeometry {
  const yearFraction = ((progress % 100) + 100) % 100 / 100; // 0 = Vernal Equinox, 0.25 = Summer Solstice, 0.5 = Autumnal, 0.75 = Winter
  const orbitCenter: Vec2 = { x: 600, y: 348 };
  const sun: CircleBody = { x: orbitCenter.x, y: orbitCenter.y, r: 94 };
  const orbitRx = 395;
  const orbitRy = 196;

  // Place seasons counter-clockwise on tilted perspective ecliptic:
  // 0.00 (春分) = Bottom-center (front of orbit, closest to viewer)
  // 0.25 (夏至) = Right (+X, where fixed rightward/leftward tilt points North Pole toward Sun!)
  // Wait: Earth's North Pole tilts to the LEFT (-X, i.e., +23.4° CCW in screen space so top leans left):
  //   At Right (+X, x > sun.x), Sun is to the LEFT (-X), so North Pole leaning LEFT leans TOWARD the Sun -> SUMMER SOLSTICE!
  //   At Left (-X, x < sun.x), Sun is to the RIGHT (+X), so North Pole leaning LEFT leans AWAY from the Sun -> WINTER SOLSTICE!
  // Let's verify:
  //   yearFraction = 0.00 -> angle = +PI/2 (bottom, 春分)
  //   yearFraction = 0.25 -> angle = 0     (right, 夏至 — North Pole leans left toward Sun!)
  //   yearFraction = 0.50 -> angle = -PI/2 (top, 秋分)
  //   yearFraction = 0.75 -> angle = PI    (left, 冬至 — North Pole leans left away from Sun!)
  const angle = Math.PI / 2 - yearFraction * Math.PI * 2;
  const earthX = orbitCenter.x + Math.cos(angle) * orbitRx;
  const earthY = orbitCenter.y + Math.sin(angle) * orbitRy;
  // Keep earth.r constant so WebGL canvas never reallocates; apply depthScale via GPU transform!
  const depthScale = 1 + Math.sin(angle) * 0.14;
  const baseEarthR = 52;
  const visualEarthR = baseEarthR * depthScale;
  const earth: CircleBody = { x: earthX, y: earthY, r: baseEarthR };

  // Dynamic 3D sunlight vector from Sun toward Earth (pointing from Earth back to Sun)
  const dxToSun = sun.x - earthX;
  const dyToSun = sun.y - earthY;
  // Approximate z depth from sin(angle) so front Earth is lit from behind-top, back Earth from front!
  const dzToSun = -Math.sin(angle) * 260;
  const len3 = Math.hypot(dxToSun, dyToSun, dzToSun) || 1;
  // Note: Three.js Y is UP while SVG Y is DOWN -> invert dy
  const earthSunDir: [number, number, number] = [
    dxToSun / len3,
    -dyToSun / len3,
    dzToSun / len3 + 0.24,
  ];

  // Earth's inertial spin axis leans LEFT by axialTiltDeg
  const tiltRad = (axialTiltDeg * Math.PI) / 180;
  const axisLen = visualEarthR * 1.48;
  const axDx = -Math.sin(tiltRad) * axisLen;
  const axDy = -Math.cos(tiltRad) * axisLen;
  const axisTop: Vec2 = { x: earthX + axDx, y: earthY + axDy };
  const axisBottom: Vec2 = { x: earthX - axDx, y: earthY - axDy };

  // Subsolar declination: +axialTiltDeg at Summer Solstice (yearFraction = 0.25), -axialTiltDeg at Winter (0.75)
  const subsolarLatDeg = axialTiltDeg * Math.sin(yearFraction * Math.PI * 2);
  // Noon solar altitude at 40°N: 90 - |40 - declination|
  const noonAltitude40N = clamp(90 - Math.abs(40 - subsolarLatDeg), 0, 90);
  // Approximate daylight hours at 40°N using spherical astronomy hour-angle formula
  const lat40 = (40 * Math.PI) / 180;
  const decRad = (subsolarLatDeg * Math.PI) / 180;
  const cosH0 = clamp(-Math.tan(lat40) * Math.tan(decRad), -1, 1);
  const daylightHours40N = (2 * Math.acos(cosH0) * 12) / Math.PI;

  // Subsolar hit point on Earth's limb facing Sun
  const sunAngle2D = Math.atan2(sun.y - earthY, sun.x - earthX);
  const subsolarHit: Vec2 = {
    x: earthX + Math.cos(sunAngle2D) * visualEarthR * 0.88,
    y: earthY + Math.sin(sunAngle2D) * visualEarthR * 0.88,
  };

  // Calendar month/day readout (0.00 = Mar 21, 0.25 = Jun 21, 0.50 = Sep 23, 0.75 = Dec 22)
  const dayOfYear = (80 + Math.round(yearFraction * 365)) % 365;
  const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let rem = dayOfYear;
  let month = 1;
  for (let i = 0; i < 12; i++) {
    if (rem < monthDays[i]) {
      month = i + 1;
      break;
    }
    rem -= monthDays[i];
  }
  const dateStr = `${String(month).padStart(2, "0")}月${String(rem + 1).padStart(2, "0")}日`;

  let seasonName = "春分 · 昼夜平分";
  let insightTitle = "四季更替的真正原因是什么？";
  let insightBody = `地球公转时自转轴始终指向北极星方向（当前倾角 ${axialTiltDeg.toFixed(1)}°），使太阳直射点在南北回归线间往返移动，决定各纬度接收到的太阳辐射能量。`;

  if (axialTiltDeg < 1.5) {
    seasonName = "无四季变化";
    insightTitle = "若黄赤交角归零会怎样？";
    insightBody = "当自转轴垂直于黄道面（0° 倾角）时，太阳将终年直射赤道，全球各地全年昼夜等长，不再有春夏秋冬四季更替与极昼极夜。";
  } else if (yearFraction >= 0.19 && yearFraction <= 0.31) {
    seasonName = "夏至 · 北半球盛夏";
    insightTitle = "北半球白昼最长的一天";
    insightBody = `此时北极朝向太阳，太阳直射北纬 ${Math.abs(subsolarLatDeg).toFixed(1)}°（北回归线），北极圈内出现极昼，北半球正午太阳高度达到全年峰值。`;
  } else if (yearFraction >= 0.44 && yearFraction <= 0.56) {
    seasonName = "秋分 · 昼夜平分";
    insightTitle = "太阳直射点南移经过赤道";
    insightBody = "此时晨昏线正好穿过南北两极，全球昼夜等长（各约 12 小时），随后太阳直射点进入南半球，北半球渐入秋冬。";
  } else if (yearFraction >= 0.69 && yearFraction <= 0.81) {
    seasonName = "冬至 · 北半球隆冬";
    insightTitle = "并非距离太阳最远才寒冷";
    insightBody = `此时北极背向太阳，太阳直射南纬 ${Math.abs(subsolarLatDeg).toFixed(1)}°（南回归线），北半球太阳斜射且白昼最短；事实上地球在 1 月初反而处于近日点！`;
  } else if (yearFraction < 0.19 || yearFraction > 0.81) {
    seasonName = yearFraction < 0.19 ? "春分前后 · 气温回升" : "冬季回暖 · 奔向春分";
  } else if (yearFraction < 0.44) {
    seasonName = "盛夏向秋 · 昼渐短";
  } else {
    seasonName = "深秋入冬 · 昼渐短";
  }

  const stations: SeasonStation[] = [
    { label: "春分", date: "03/21", x: orbitCenter.x, y: orbitCenter.y + orbitRy + 68, progress: 0, active: yearFraction < 0.06 || yearFraction > 0.94 },
    { label: "夏至", date: "06/21", x: orbitCenter.x + orbitRx + 104, y: orbitCenter.y, progress: 25, active: Math.abs(progress - 25) < 6 },
    { label: "秋分", date: "09/23", x: orbitCenter.x, y: orbitCenter.y - orbitRy - 58, progress: 50, active: Math.abs(progress - 50) < 6 },
    { label: "冬至", date: "12/22", x: orbitCenter.x - orbitRx - 104, y: orbitCenter.y, progress: 75, active: Math.abs(progress - 75) < 6 },
  ];

  const milestones: ContactMilestone[] = [
    { label: "春分", progress: 0 },
    { label: "夏至", progress: 25, major: true },
    { label: "秋分", progress: 50 },
    { label: "冬至", progress: 75, major: true },
    { label: "次年春分", progress: 99 },
  ];

  return {
    kind: "seasons",
    sun,
    earth,
    earthDepthScale: depthScale,
    orbitCenter,
    orbitRx,
    orbitRy,
    stations,
    earthSunDir,
    axisTop,
    axisBottom,
    subsolarHit,
    phase: seasonName,
    eventKind: axialTiltDeg < 1.5 ? "无四季（0°倾角）" : `直射 ${subsolarLatDeg >= 0 ? "北纬" : "南纬"} ${Math.abs(subsolarLatDeg).toFixed(1)}°`,
    eventSubtitle: `40°N 正午太阳高度 ${noonAltitude40N.toFixed(1)}° · 昼长 ${daylightHours40N.toFixed(1)}h`,
    timeReadout: dateStr,
    timeCaption: "模拟日期",
    insightTitle,
    insightBody,
    milestones,
    observer: {
      kind: "seasons",
      subsolarLatDeg,
      axialTiltDeg,
      noonAltitude40N,
      daylightHours40N,
      yearFraction,
      seasonName,
    },
  };
}

export function computeTransitGeometry(progress: number, tilt: number): TransitGeometry {
  const u = (progress - 50) / 50; // -1..+1
  const sun: CircleBody = { x: 146, y: CENTER_Y, r: 132 };
  const earth: CircleBody = { x: 985, y: CENTER_Y, r: 54 };

  // Venus orbits closer to Earth than the Sun (0.72 AU from Sun, 0.28 AU from Earth)
  const baseVenusX = 718;
  const tiltOffsetY = tilt * 22;
  const swingY = 128;
  const venusX = baseVenusX - u * u * 22;
  const venusY = CENTER_Y + tiltOffsetY + u * swingY;
  const venus: CircleBody = { x: venusX, y: venusY, r: 22 };

  const orbitPath: Vec2[] = [];
  for (let i = -24; i <= 24; i++) {
    const s = i / 24;
    orbitPath.push({
      x: baseVenusX - s * s * 22,
      y: CENTER_Y + tiltOffsetY + s * swingY * 1.2,
    });
  }

  // Two parallax sightlines from Earth's North & South observatories through Venus onto the Sun's disc!
  const northObs: Vec2 = { x: earth.x - 10, y: earth.y - earth.r * 0.76 };
  const southObs: Vec2 = { x: earth.x - 10, y: earth.y + earth.r * 0.76 };

  const projectBackToSun = (obs: Vec2, v: Vec2): Vec2 => {
    const dx = v.x - obs.x;
    const dy = v.y - obs.y;
    const targetX = sun.x + sun.r * 0.45;
    const t = (targetX - obs.x) / Math.min(dx, -1);
    return { x: targetX, y: obs.y + dy * t };
  };

  const northHit = projectBackToSun(northObs, venus);
  const southHit = projectBackToSun(southObs, venus);

  const parallaxRays = [
    { x1: northObs.x, y1: northObs.y, x2: northHit.x, y2: northHit.y, label: "北半球观测视线" },
    { x1: southObs.x, y1: southObs.y, x2: southHit.x, y2: southHit.y, label: "南半球观测视线" },
  ];

  // Subtle solar irradiance rays toward Venus & Earth
  const solarRays = [-0.62, -0.25, 0.25, 0.62].map((f) => ({
    x1: sun.x + sun.r * Math.cos(Math.asin(f)),
    y1: sun.y + sun.r * f,
    x2: earth.x - earth.r,
    y2: CENTER_Y + f * 115,
  }));

  // Observer viewport sky coordinates (in solar radii)
  const venusRatio = 0.056; // slightly enlarged for crystal-clear visual legibility (real ratio ~0.032)
  const offsetX = u * 1.48;
  const offsetY = (tilt / 3.4) * 1.32;
  const separation = Math.hypot(offsetX, offsetY);

  // Compute smooth transit light curve dip (with realistic limb-darkening U-shape!)
  const calcDip = (ox: number, oy: number) => {
    const sep = Math.hypot(ox, oy);
    if (sep >= 1 + venusRatio) return 0;
    const ingress = clamp((1 + venusRatio - sep) / (2 * venusRatio), 0, 1);
    // Limb darkening makes center of solar disc slightly brighter -> deeper flux dip at mid-transit
    const mu = Math.sqrt(Math.max(0.05, 1 - Math.min(sep * sep, 0.96)));
    const limbBoost = 0.74 + 0.26 * mu;
    return ingress * limbBoost * 0.11; // ~0.11% real-world Venus transit flux drop!
  };

  const currentDip = calcDip(offsetX, offsetY);
  const fluxPercent = 100 - currentDip;
  const inTransit = separation < 1 + venusRatio;

  const lightCurve: { t: number; dip: number }[] = [];
  for (let i = 0; i <= 40; i++) {
    const frac = i / 40;
    const ox = (frac - 0.5) * 2 * 1.48;
    lightCurve.push({ t: frac, dip: calcDip(ox, offsetY) });
  }

  const peakSep = Math.abs(offsetY);
  const willTransit = peakSep < 1 + venusRatio;
  const alignmentScore = Math.round(clamp((1 - Math.abs(tilt) / 3.4) * 100, 0, 100));

  let phase = "凌始之前";
  if (!willTransit) {
    phase = "未发生凌日";
  } else if (separation >= 1 + venusRatio) {
    phase = u < 0 ? "凌始之前" : "凌终之后";
  } else if (separation > 1 - venusRatio) {
    phase = u < 0 ? "凌始（外切→内切）" : "凌终（内切→外切）";
  } else if (Math.abs(u) < 0.08) {
    phase = "凌甚";
  } else {
    phase = u < 0 ? "凌日进行中" : "逼近凌终";
  }

  const eventKind = willTransit ? "金星凌日" : "金星擦边而过";
  const eventSubtitle = willTransit
    ? `视差测距 1 AU · 光度微降 ${currentDip.toFixed(3)}%`
    : "金星轨道倾角 3.4° · 本次下合未投影日面";

  const insightTitle = willTransit
    ? "金星凌日如何帮人类量出日地距离？"
    : "为何金星凌日百年难遇？";
  const insightBody = willTransit
    ? "18 世纪天文学家在地球南北两地同时观测金星凌日，利用「视差」测出太阳视差角，首次精确算出 1 天文单位（1.496 亿公里）；如今开普勒与韦伯望远镜也用同样的凌日光变法搜寻系外行星。"
    : `金星公转轨道相对黄道倾斜 3.4°（当前模拟 ${tilt.toFixed(1)}°），绝大多数下合时刻金星都会从太阳北侧或南侧经过。下一次真实金星凌日要等到 2117 年！`;

  // Simulated 6h 40m transit clock (06:09 -> 12:49)
  const startMin = 6 * 60 + 9;
  const totalMin = startMin + Math.round(400 * (progress / 100));
  const timeReadout = `${String(Math.floor(totalMin / 60) % 24).padStart(2, "0")}:${String(totalMin % 60).padStart(2, "0")}`;

  const milestones: ContactMilestone[] = [
    { label: "凌始外切", progress: 15 },
    { label: "凌始内切", progress: 21 },
    { label: "凌甚", progress: 50, major: true },
    { label: "凌终内切", progress: 79 },
    { label: "凌终外切", progress: 85 },
  ];

  return {
    kind: "transit",
    sun,
    venus,
    earth,
    orbitPath,
    parallaxRays,
    solarRays,
    alignmentScore,
    phase,
    eventKind,
    eventSubtitle,
    timeReadout,
    timeCaption: "凌日时刻",
    insightTitle,
    insightBody,
    milestones,
    observer: {
      kind: "transit",
      offsetX,
      offsetY,
      venusRatio,
      inTransit,
      fluxPercent,
      progress01: progress / 100,
      lightCurve,
      separation,
    },
  };
}

export { STAGE_WIDTH, STAGE_HEIGHT };
