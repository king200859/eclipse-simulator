export type EclipseMode = "solar" | "lunar";

export interface Vec2 {
  x: number;
  y: number;
}

export interface CircleBody {
  x: number;
  y: number;
  r: number;
}

export interface RaySegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: "outer-tangent" | "inner-tangent" | "solar-beam" | "antumbra";
  occluded?: boolean;
}

export interface EarthShaderEclipseState {
  active: boolean;
  /** Shadow center on Earth's visible front hemisphere in normalized sphere coords (-1..1). */
  shadowX: number;
  shadowY: number;
  /** Normalized umbra radius relative to Earth radius (0 when annular or missed). */
  umbraRadius: number;
  /** Normalized penumbra radius relative to Earth radius. */
  penumbraRadius: number;
  /** 0..1 shadow strength. */
  intensity: number;
  /** Whether annular antumbra falls on Earth instead of umbra. */
  isAnnular: boolean;
}

export interface MoonShaderEclipseState {
  active: boolean;
  /** Center of Earth's shadow relative to Moon center, in Moon-radius units. */
  shadowOffsetX: number;
  shadowOffsetY: number;
  /** Earth's umbra radius in Moon-radius units. */
  umbraRadius: number;
  /** Earth's penumbra radius in Moon-radius units. */
  penumbraRadius: number;
  /** 0..1 depth inside Earth's umbra (controls copper-red blood moon glow). */
  umbraCoverage: number;
  /** 0..1 depth inside Earth's penumbra. */
  penumbraCoverage: number;
}

export interface ObserverViewState {
  mode: EclipseMode;
  /** Horizontal offset of moving disc relative to target disc (in target radii). */
  offsetX: number;
  /** Vertical offset of moving disc relative to target disc (in target radii). */
  offsetY: number;
  /** Moving disc radius / target disc radius (Moon/Sun for solar, Umbra/Moon for lunar). */
  occluderRatio: number;
  /** Penumbra/Moon ratio for lunar mode. */
  penumbraRatio: number;
  /** 0..1 totality intensity (for solar corona / diamond ring or lunar blood moon). */
  totality: number;
  /** 0..1 diamond ring intensity near 2nd and 3rd contact in total solar eclipse. */
  diamondRing: number;
  /** Angle (radians) of diamond ring flash. */
  diamondAngle: number;
  /** True if annular solar eclipse at current instant. */
  isAnnular: boolean;
  /** Eclipse magnitude (食分). */
  magnitude: number;
  /** Disc area obscuration 0..1 (食面积比). */
  obscuration: number;
}

export interface ContactMilestone {
  label: string;
  progress: number;
  major?: boolean;
}

export interface EclipseGeometry {
  viewWidth: number;
  viewHeight: number;
  sun: CircleBody;
  earth: CircleBody;
  moon: CircleBody;
  occluder: CircleBody;
  target: CircleBody;
  /** Moon orbital trajectory points for dashed arc rendering. */
  orbitPath: Vec2[];
  /** Exact polygon points for upper/lower penumbra region. */
  penumbraPolygon: Vec2[];
  /** Exact polygon points for umbra cone (ending at apex or stage edge). */
  umbraPolygon: Vec2[];
  /** Antumbra polygon when umbra apex falls short of Earth in annular solar eclipse. */
  antumbraPolygon: Vec2[] | null;
  /** Umbra cone tip coordinates. */
  umbraApex: Vec2;
  /** Exact tangent and occluded solar light rays. */
  rays: RaySegment[];
  /** Position of the Moon's shadow highlight on Earth (for solar mode stage overlay). */
  earthShadowCenter: Vec2 | null;
  /** Alignment score 0..100 (100 = perfectly aligned). */
  alignmentScore: number;
  /** Peak eclipse classification at current tilt & distance. */
  eventKind: string;
  eventSubtitle: string;
  /** Current contact phase name. */
  phase: string;
  /** Current simulated clock string HH:MM. */
  time: string;
  /** Dynamic educational insight matching current physical state. */
  insightTitle: string;
  insightBody: string;
  /** Shader uniforms for 3D Earth and Moon globes. */
  earthEclipse: EarthShaderEclipseState;
  moonEclipse: MoonShaderEclipseState;
  /** Live Earth-observer sky viewport state. */
  observer: ObserverViewState;
  /** Clickable timeline contact points. */
  milestones: ContactMilestone[];
  /** Label anchor coordinates carefully placed to avoid overlaps. */
  labels: {
    sun: Vec2;
    earth: Vec2;
    moon: Vec2;
    umbra: { anchor: Vec2; label: Vec2 };
    penumbra: { anchor: Vec2; label: Vec2 };
    antumbra?: { anchor: Vec2; label: Vec2 };
  };
}

export const STAGE_WIDTH = 1200;
export const STAGE_HEIGHT = 680;
const CENTER_Y = 348;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Exact external common tangents between two circles (c1 larger than c2). */
function computeExternalTangents(c1: CircleBody, c2: CircleBody) {
  const dx = c2.x - c1.x;
  const dy = c2.y - c1.y;
  const d = Math.hypot(dx, dy);
  const baseAngle = Math.atan2(dy, dx);
  const cosAlpha = clamp((c1.r - c2.r) / Math.max(d, 1e-4), -0.999, 0.999);
  const alpha = Math.acos(cosAlpha);

  // Upper tangent normal angle = baseAngle - alpha, lower = baseAngle + alpha
  const upperNormal = baseAngle - alpha;
  const lowerNormal = baseAngle + alpha;

  const p1Upper: Vec2 = { x: c1.x + c1.r * Math.cos(upperNormal), y: c1.y + c1.r * Math.sin(upperNormal) };
  const p2Upper: Vec2 = { x: c2.x + c2.r * Math.cos(upperNormal), y: c2.y + c2.r * Math.sin(upperNormal) };
  const p1Lower: Vec2 = { x: c1.x + c1.r * Math.cos(lowerNormal), y: c1.y + c1.r * Math.sin(lowerNormal) };
  const p2Lower: Vec2 = { x: c2.x + c2.r * Math.cos(lowerNormal), y: c2.y + c2.r * Math.sin(lowerNormal) };

  // Apex where external tangents intersect
  const apexRatio = c1.r / Math.max(c1.r - c2.r, 1e-4);
  const apex: Vec2 = {
    x: c1.x + dx * apexRatio,
    y: c1.y + dy * apexRatio,
  };

  return { p1Upper, p2Upper, p1Lower, p2Lower, apex };
}

/** Exact internal (cross) common tangents between two non-overlapping circles. */
function computeInternalTangents(c1: CircleBody, c2: CircleBody) {
  const dx = c2.x - c1.x;
  const dy = c2.y - c1.y;
  const d = Math.hypot(dx, dy);
  const baseAngle = Math.atan2(dy, dx);
  const cosBeta = clamp((c1.r + c2.r) / Math.max(d, 1e-4), -0.999, 0.999);
  const beta = Math.acos(cosBeta);

  // Ray 1: from Sun's lower-right limb up across to Occluder's upper-left limb -> diverges upward
  const sunLowerAngle = baseAngle + beta;
  const occUpperAngle = baseAngle + beta - Math.PI;
  const sLower: Vec2 = { x: c1.x + c1.r * Math.cos(sunLowerAngle), y: c1.y + c1.r * Math.sin(sunLowerAngle) };
  const oUpper: Vec2 = { x: c2.x + c2.r * Math.cos(occUpperAngle), y: c2.y + c2.r * Math.sin(occUpperAngle) };

  // Ray 2: from Sun's upper-right limb down across to Occluder's lower-left limb -> diverges downward
  const sunUpperAngle = baseAngle - beta;
  const occLowerAngle = baseAngle - beta + Math.PI;
  const sUpper: Vec2 = { x: c1.x + c1.r * Math.cos(sunUpperAngle), y: c1.y + c1.r * Math.sin(sunUpperAngle) };
  const oLower: Vec2 = { x: c2.x + c2.r * Math.cos(occLowerAngle), y: c2.y + c2.r * Math.sin(occLowerAngle) };

  return { sLower, oUpper, sUpper, oLower };
}

/** Project a ray (p1 -> p2) forward to a target x coordinate. */
function projectRayToX(p1: Vec2, p2: Vec2, targetX: number): Vec2 {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  if (Math.abs(dx) < 1e-5) return { x: targetX, y: p2.y };
  const t = (targetX - p1.x) / dx;
  return { x: targetX, y: p1.y + dy * t };
}

/** Intersect a ray starting at p0 with direction (dx, dy) against a circle, returning nearest positive t. */
function intersectRayCircle(p0: Vec2, dir: Vec2, c: CircleBody): number | null {
  const fx = p0.x - c.x;
  const fy = p0.y - c.y;
  const a = dir.x * dir.x + dir.y * dir.y;
  const b = 2 * (fx * dir.x + fy * dir.y);
  const cc = fx * fx + fy * fy - c.r * c.r;
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const t1 = (-b - sqrtD) / (2 * a);
  if (t1 > 1e-3) return t1;
  const t2 = (-b + sqrtD) / (2 * a);
  return t2 > 1e-3 ? t2 : null;
}

/** Overlap area fraction of two circles (fraction of circle with radius rTarget covered by rOcc). */
function circleOverlapFraction(rTarget: number, rOcc: number, dist: number): number {
  if (dist >= rTarget + rOcc) return 0;
  if (dist <= Math.abs(rTarget - rOcc)) {
    const rMin = Math.min(rTarget, rOcc);
    return (rMin * rMin) / (rTarget * rTarget);
  }
  const r1 = rTarget;
  const r2 = rOcc;
  const part1 = r1 * r1 * Math.acos(clamp((dist * dist + r1 * r1 - r2 * r2) / (2 * dist * r1), -1, 1));
  const part2 = r2 * r2 * Math.acos(clamp((dist * dist + r2 * r2 - r1 * r1) / (2 * dist * r2), -1, 1));
  const part3 = 0.5 * Math.sqrt(Math.max(0, (-dist + r1 + r2) * (dist + r1 - r2) * (dist - r1 + r2) * (dist + r1 + r2)));
  return clamp((part1 + part2 - part3) / (Math.PI * r1 * r1), 0, 1);
}

/** Distance from point P to line segment A->B along normal, returning signed y offset and x projection. */
function shadowCrossSectionAtX(
  sun: CircleBody,
  occ: CircleBody,
  targetX: number,
): { centerY: number; umbraR: number; penumbraR: number; isAntumbra: boolean } {
  const dx = occ.x - sun.x;
  const dy = occ.y - sun.y;
  const t = (targetX - sun.x) / Math.max(dx, 1e-4);
  const centerY = sun.y + dy * t;

  const apexDist = (dx * occ.r) / Math.max(sun.r - occ.r, 1e-4);
  const apexX = occ.x + apexDist;
  const umbraSignedR = occ.r * ((apexX - targetX) / Math.max(apexDist, 1e-4));

  const crossDist = (dx * occ.r) / (sun.r + occ.r);
  const crossX = occ.x - crossDist;
  const penumbraR = occ.r * ((targetX - crossX) / Math.max(crossDist, 1e-4));

  return {
    centerY,
    umbraR: Math.abs(umbraSignedR),
    penumbraR: Math.max(0, penumbraR),
    isAntumbra: umbraSignedR < 0,
  };
}

export function computeEclipseGeometry(params: {
  mode: EclipseMode;
  progress: number;
  tilt: number;
  /** 0 = perigee (total solar eclipse), 1 = apogee (annular solar eclipse). Only affects solar mode. */
  lunarDistance: number;
}): EclipseGeometry {
  const { mode, progress, tilt, lunarDistance } = params;
  const u = (progress - 50) / 50; // -1 .. +1, 0 at mid-eclipse

  // Sun is a massive, commanding star on the left (diameter 248px in 1200x680 virtual space)
  const sun: CircleBody = { x: 136, y: CENTER_Y, r: 124 };

  // Alignment score: 0° tilt = 100%, ±8° tilt = 0%
  const alignmentScore = Math.round(clamp((1 - Math.abs(tilt) / 8) * 100, 0, 100));

  let earth: CircleBody;
  let moon: CircleBody;
  const orbitPath: Vec2[] = [];

  if (mode === "solar") {
    // Earth sits on the right; Moon orbits between Sun and Earth
    earth = { x: 985, y: CENTER_Y, r: 58 };

    // Lunar distance shifts Moon slightly toward Sun at apogee so umbra apex stops short of Earth (Annular!)
    // Perigee (0): xM = 795, rM = 24 -> apex at ~953 (past Earth's front surface at 927 -> Total Solar Eclipse!)
    // Apogee  (1): xM = 735, rM = 21 -> apex at ~857 (70px before Earth's front surface -> Annular Solar Eclipse!)
    const baseMoonX = 795 - lunarDistance * 60;
    const moonR = 24 - lunarDistance * 3;

    // Tilt shifts the orbital crossing vertically off the ecliptic plane (light from Sun stays true!)
    const tiltOffsetY = tilt * 11.5;
    // As time progresses (-1..+1), Moon sweeps along a curved orbital arc across the Sun-Earth line
    const orbitSwingY = 128;
    const moonY = CENTER_Y + tiltOffsetY + u * orbitSwingY;
    const moonX = baseMoonX - u * u * 24;
    moon = { x: moonX, y: moonY, r: moonR };

    for (let i = -24; i <= 24; i++) {
      const s = i / 24;
      orbitPath.push({
        x: baseMoonX - s * s * 24,
        y: CENTER_Y + tiltOffsetY + s * orbitSwingY * 1.18,
      });
    }
  } else {
    // Lunar eclipse: Earth sits in the middle; Earth's umbra apex converges at ~1085
    // At Moon x = 855, Earth's umbra radius is ~30 (> Moon r = 20), engulfing the Moon completely!
    earth = { x: 595, y: CENTER_Y, r: 64 };
    const baseMoonX = 855;
    const moonR = 20;

    // Tilt shifts Moon's crossing vertically relative to Earth's umbra axis
    const tiltOffsetY = tilt * 14.5;
    const orbitSwingY = 165;
    const moonY = CENTER_Y + tiltOffsetY + u * orbitSwingY;
    const moonX = baseMoonX - u * u * 30;
    moon = { x: moonX, y: moonY, r: moonR };

    for (let i = -24; i <= 24; i++) {
      const s = i / 24;
      orbitPath.push({
        x: baseMoonX - s * s * 30,
        y: CENTER_Y + tiltOffsetY + s * orbitSwingY * 1.14,
      });
    }
  }

  const occluder = mode === "solar" ? moon : earth;
  const target = mode === "solar" ? earth : moon;

  // Exact tangent optics between Sun and Occluder
  const ext = computeExternalTangents(sun, occluder);
  const int = computeInternalTangents(sun, occluder);

  // How far to project shadow cones horizontally
  const shadowEndX = mode === "solar" ? earth.x + 8 : STAGE_WIDTH + 40;

  // Umbra cone ends at apex if apex is before shadowEndX, otherwise clipped at shadowEndX
  const apexBeforeEnd = ext.apex.x < shadowEndX && ext.apex.x > occluder.x;
  const umbraPolygon: Vec2[] = apexBeforeEnd
    ? [ext.p2Upper, ext.apex, ext.p2Lower]
    : [
        ext.p2Upper,
        projectRayToX(ext.p1Upper, ext.p2Upper, shadowEndX),
        projectRayToX(ext.p1Lower, ext.p2Lower, shadowEndX),
        ext.p2Lower,
      ];

  // Antumbra polygon when umbra apex falls short of Earth in solar mode (Ring of Fire!)
  let antumbraPolygon: Vec2[] | null = null;
  if (mode === "solar" && ext.apex.x < earth.x - earth.r + 2) {
    const antiUpperEnd = projectRayToX(ext.p1Lower, ext.apex, shadowEndX);
    const antiLowerEnd = projectRayToX(ext.p1Upper, ext.apex, shadowEndX);
    antumbraPolygon = [ext.apex, antiUpperEnd, antiLowerEnd];
  }

  // Penumbra cone from occluder tangents projected to shadowEndX
  const penUpperEnd = projectRayToX(int.sLower, int.oUpper, shadowEndX);
  const penLowerEnd = projectRayToX(int.sUpper, int.oLower, shadowEndX);
  const penumbraPolygon: Vec2[] = [int.oUpper, penUpperEnd, penLowerEnd, int.oLower];

  // Build exact optical rays (tangent boundaries + physically occluded intermediate beams)
  const rays: RaySegment[] = [];

  // 1. Two external common tangents (define the umbra cone)
  const extUpperTarget = apexBeforeEnd ? ext.apex : projectRayToX(ext.p1Upper, ext.p2Upper, shadowEndX);
  const extLowerTarget = apexBeforeEnd ? ext.apex : projectRayToX(ext.p1Lower, ext.p2Lower, shadowEndX);
  rays.push(
    { x1: ext.p1Upper.x, y1: ext.p1Upper.y, x2: extUpperTarget.x, y2: extUpperTarget.y, kind: "outer-tangent" },
    { x1: ext.p1Lower.x, y1: ext.p1Lower.y, x2: extLowerTarget.x, y2: extLowerTarget.y, kind: "outer-tangent" },
  );

  // If annular, extend external tangents past apex as antumbra boundary rays
  if (antumbraPolygon) {
    rays.push(
      { x1: ext.apex.x, y1: ext.apex.y, x2: antumbraPolygon[1].x, y2: antumbraPolygon[1].y, kind: "antumbra" },
      { x1: ext.apex.x, y1: ext.apex.y, x2: antumbraPolygon[2].x, y2: antumbraPolygon[2].y, kind: "antumbra" },
    );
  }

  // 2. Two internal cross-tangents (define the penumbra cone)
  rays.push(
    { x1: int.sLower.x, y1: int.sLower.y, x2: penUpperEnd.x, y2: penUpperEnd.y, kind: "inner-tangent" },
    { x1: int.sUpper.x, y1: int.sUpper.y, x2: penLowerEnd.x, y2: penLowerEnd.y, kind: "inner-tangent" },
  );

  // 3. Intermediate solar beams that genuinely STOP when blocked by Moon or Earth!
  const beamFractions = [-0.72, -0.36, 0, 0.36, 0.72];
  for (const f of beamFractions) {
    const angle = Math.asin(clamp(f, -0.95, 0.95));
    const start: Vec2 = {
      x: sun.x + sun.r * Math.cos(angle),
      y: sun.y + sun.r * Math.sin(angle),
    };
    // Subtle fan direction toward the Earth-Moon system
    const dir: Vec2 = { x: 1, y: f * 0.045 };
    const tOcc = intersectRayCircle(start, dir, occluder);
    const tTar = intersectRayCircle(start, dir, target);
    const tStage = (STAGE_WIDTH + 20 - start.x) / dir.x;

    let bestT = tStage;
    let occluded = false;
    if (tOcc !== null && tOcc < bestT) {
      bestT = tOcc;
      occluded = true;
    }
    if (tTar !== null && tTar < bestT) {
      bestT = tTar;
      occluded = true;
    }
    rays.push({
      x1: start.x,
      y1: start.y,
      x2: start.x + dir.x * bestT,
      y2: start.y + dir.y * bestT,
      kind: "solar-beam",
      occluded,
    });
  }

  // Evaluate eclipse physics at the receiving body
  let earthEclipse: EarthShaderEclipseState = {
    active: false,
    shadowX: 0,
    shadowY: 0,
    umbraRadius: 0,
    penumbraRadius: 0,
    intensity: 0,
    isAnnular: false,
  };
  let moonEclipse: MoonShaderEclipseState = {
    active: false,
    shadowOffsetX: 10,
    shadowOffsetY: 0,
    umbraRadius: 1,
    penumbraRadius: 2,
    umbraCoverage: 0,
    penumbraCoverage: 0,
  };
  let observer: ObserverViewState;
  let earthShadowCenter: Vec2 | null = null;
  let eventKind: string;
  let eventSubtitle: string;
  let phase: string;
  let insightTitle: string;
  let insightBody: string;
  let milestones: ContactMilestone[];

  if (mode === "solar") {
    const frontX = earth.x - earth.r * 0.85;
    const section = shadowCrossSectionAtX(sun, moon, frontX);
    const dyShadow = section.centerY - earth.y;

    // Does the Moon's shadow hit Earth's disc?
    const hitPenumbra = Math.abs(dyShadow) < earth.r + section.penumbraR;
    const hitCentral = Math.abs(dyShadow) < earth.r * 0.92;

    if (hitPenumbra) {
      earthShadowCenter = { x: frontX + 12, y: clamp(section.centerY, earth.y - earth.r, earth.y + earth.r) };
      earthEclipse = {
        active: true,
        shadowX: -0.32,
        shadowY: clamp(-dyShadow / earth.r, -1.6, 1.6),
        umbraRadius: clamp(section.umbraR / earth.r, 0.08, 0.42),
        penumbraRadius: clamp(section.penumbraR / earth.r, 0.35, 1.25),
        intensity: clamp(1 - Math.max(0, Math.abs(dyShadow) - earth.r * 0.5) / (section.penumbraR + earth.r * 0.6), 0, 1),
        isAnnular: section.isAntumbra,
      };
    }

    // Observer view on Earth's sub-solar centerline:
    // Apparent Moon/Sun radius ratio: ~1.045 at perigee (total), ~0.925 at apogee (annular)
    const occluderRatio = 1.045 - lunarDistance * 0.125;
    // Map Moon's vertical offset & time progress into apparent angular separation (in solar radii)
    const offsetX = u * 2.55;
    const offsetY = (tilt / 8) * 2.45;
    const sep = Math.hypot(offsetX, offsetY);
    const maxTouch = 1 + occluderRatio;
    const magnitude = clamp((maxTouch - sep) / 2, 0, occluderRatio);
    const obscuration = circleOverlapFraction(1, occluderRatio, sep);

    const isAnnularNow = occluderRatio < 1.0 && sep < 1 - occluderRatio;
    const isTotalNow = occluderRatio >= 1.0 && sep <= occluderRatio - 1 + 0.02;
    const totality =
      occluderRatio >= 1.0
        ? clamp(1 - Math.max(0, sep - (occluderRatio - 1)) / 0.14, 0, 1)
        : 0;

    // Diamond ring flashes right around 2nd & 3rd contact in total eclipse
    const contactDist = Math.abs(sep - Math.max(0.02, occluderRatio - 1));
    const diamondRing =
      occluderRatio >= 1.0 && sep < 0.28
        ? clamp(1 - contactDist / 0.095, 0, 1) * (1 - totality * 0.65)
        : 0;
    const diamondAngle = Math.atan2(-offsetY, -offsetX);

    observer = {
      mode: "solar",
      offsetX,
      offsetY,
      occluderRatio,
      penumbraRatio: 0,
      totality,
      diamondRing,
      diamondAngle,
      isAnnular: isAnnularNow,
      magnitude,
      obscuration,
    };

    // Determine peak eclipse type (at progress = 50, i.e., offsetX = 0)
    const peakSep = Math.abs(offsetY);
    const peakTotal = occluderRatio >= 1.0 && peakSep <= occluderRatio - 1 + 0.03;
    const peakAnnular = occluderRatio < 1.0 && peakSep <= 1 - occluderRatio + 0.03;
    const peakPartial = peakSep < maxTouch;

    if (peakTotal) {
      eventKind = "日全食";
      eventSubtitle = hitCentral ? "本影扫过地球 · 全食带可见日冕" : "高对齐度 · 本影抵达地表";
    } else if (peakAnnular) {
      eventKind = "日环食";
      eventSubtitle = "月球位于远地点 · 伪本影投向地球";
    } else if (peakPartial) {
      eventKind = "日偏食";
      eventSubtitle = "本影偏离地球 · 仅半影掠过地表";
    } else {
      eventKind = "无日食";
      eventSubtitle = "轨道倾角过大 · 月影完全错过地球";
    }

    // Current contact phase from real geometry
    if (!peakPartial || sep >= maxTouch) {
      phase = u < 0 ? "食始之前" : "食终之后";
      if (!peakPartial) phase = "未发生日食";
    } else if (isTotalNow) {
      phase = Math.abs(u) < 0.06 ? "食甚" : u < 0 ? "食既" : "生光";
    } else if (isAnnularNow) {
      phase = Math.abs(u) < 0.06 ? "食甚（环食）" : u < 0 ? "环食始" : "环食终";
    } else if (sep < 0.25 && (peakTotal || peakAnnular)) {
      phase = u < 0 ? "临近食既" : "生光之后";
    } else {
      phase = u < 0 ? "初亏 · 偏食" : "复圆中 · 偏食";
    }

    // Contextual science card
    if (!peakPartial) {
      insightTitle = "为何不是每月都有日食？";
      insightBody = `当前白道倾角 ${Math.abs(tilt).toFixed(1)}°，新月运行在太阳${tilt > 0 ? "下方" : "上方"}，月影从地球旁掠过。真实月球轨道倾角约 5.1°。`;
    } else if (peakAnnular) {
      insightTitle = "为何会出现「日环食」？";
      insightBody = "月球轨道是椭圆形的。当月球位于远地点时，视直径略小于太阳，本影锥在抵达地球前就已收束，伪本影区的观测者会看到炽热的金环。";
    } else if (peakPartial && !peakTotal) {
      insightTitle = "什么是「日偏食」？";
      insightBody = "太阳、月球与地球未完全共线，月球的本影未能落到地表，只有半影区掠过地球，观测者只能看到太阳被遮住一部分。";
    } else {
      insightTitle = "为何地球上能看到完美的日全食？";
      insightBody = "太阳直径约是月球的 400 倍，而日地距离也恰好约是月地距离的 400 倍，使两者在天空中视直径几乎相等，本影落点处可见璀璨日冕。";
    }

    milestones = [
      { label: "初亏", progress: 18 },
      { label: occluderRatio < 1 ? "环食始" : "食既", progress: 44 },
      { label: "食甚", progress: 50, major: true },
      { label: occluderRatio < 1 ? "环食终" : "生光", progress: 56 },
      { label: "复圆", progress: 82 },
    ];
  } else {
    // Lunar eclipse: evaluate Earth's shadow cross-section at the Moon's x position
    // For observer view, express Earth's shadow moving horizontally & vertically relative to Moon
    // Scale to realistic lunar eclipse sky geometry (Earth umbra ~2.55x Moon radius)
    const skyUmbraRatio = 2.55;
    const skyPenumbraRatio = 4.65;
    const skyOffsetX = -u * 5.2;
    const skyOffsetY = -(tilt / 8) * 4.4;
    const skySep = Math.hypot(skyOffsetX, skyOffsetY);

    const skyUmbraCov = circleOverlapFraction(1, skyUmbraRatio, skySep);
    const skyPenCov = circleOverlapFraction(1, skyPenumbraRatio, skySep);
    const magnitude = clamp((1 + skyUmbraRatio - skySep) / 2, 0, skyUmbraRatio);
    const totality = clamp(skyUmbraCov >= 0.99 ? 1 : Math.max(0, (skyUmbraCov - 0.85) / 0.15), 0, 1);

    moonEclipse = {
      active: skyPenCov > 0.01,
      shadowOffsetX: skyOffsetX,
      shadowOffsetY: skyOffsetY,
      umbraRadius: skyUmbraRatio,
      penumbraRadius: skyPenumbraRatio,
      umbraCoverage: skyUmbraCov,
      penumbraCoverage: skyPenCov,
    };

    observer = {
      mode: "lunar",
      offsetX: skyOffsetX,
      offsetY: skyOffsetY,
      occluderRatio: skyUmbraRatio,
      penumbraRatio: skyPenumbraRatio,
      totality,
      diamondRing: 0,
      diamondAngle: 0,
      isAnnular: false,
      magnitude,
      obscuration: skyUmbraCov,
    };

    // Peak lunar classification at progress = 50
    const peakSep = Math.abs(skyOffsetY);
    const peakTotal = peakSep <= skyUmbraRatio - 1 + 0.05;
    const peakPartial = peakSep < skyUmbraRatio + 1;
    const peakPenumbral = peakSep < skyPenumbraRatio + 1;

    if (peakTotal) {
      eventKind = "月全食 · 血月";
      eventSubtitle = "月球完全浸入地球本影 · 大气折射红光";
    } else if (peakPartial) {
      eventKind = "月偏食";
      eventSubtitle = "月球部分进入地球本影，呈现缺口";
    } else if (peakPenumbral) {
      eventKind = "半影月食";
      eventSubtitle = "月球仅经过半影区，月面轻微变暗";
    } else {
      eventKind = "无月食";
      eventSubtitle = "轨道倾角过大 · 满月错过地球影锥";
    }

    if (!peakPenumbral || skySep >= skyPenumbraRatio + 1) {
      phase = !peakPenumbral ? "未发生月食" : u < 0 ? "半影食前" : "半影食终";
    } else if (skySep >= skyUmbraRatio + 1) {
      phase = u < 0 ? "半影食始" : "半影食终";
    } else if (skySep <= skyUmbraRatio - 1 + 0.04) {
      phase = Math.abs(u) < 0.08 ? "食甚（血月）" : u < 0 ? "食既" : "生光";
    } else {
      phase = u < 0 ? "初亏 · 偏食" : "复圆中 · 偏食";
    }

    if (!peakPenumbral) {
      insightTitle = "为何不是每次满月都有月食？";
      insightBody = `当前白道倾角 ${Math.abs(tilt).toFixed(1)}°，满月从地球影锥${tilt > 0 ? "下方" : "上方"}掠过，只有当满月靠近黄白交点时才会发生月食。`;
    } else if (peakTotal) {
      insightTitle = "为何月全食时月亮会变成铜红色？";
      insightBody = "地球大气层像一块巨型棱镜，瑞利散射滤去短波蓝光，将长波红橙光折射进本影区并投射到月面，形成神秘的「红月亮」。";
    } else if (peakPartial) {
      insightTitle = "如何从月偏食看出地球是球体？";
      insightBody = "无论从哪个角度观察，地球投在月面上的本影边缘始终是一段圆弧——这也是古希腊天文学家亚里士多德证明大地为球形的重要证据。";
    } else {
      insightTitle = "什么是「半影月食」？";
      insightBody = "月球仅穿过地球的半影区，此时地球只遮挡了一部分太阳光，月面仍受部分阳光直射，因此仅显得轻微泛灰暗淡。";
    }

    milestones = [
      { label: "半影食始", progress: 12 },
      { label: "初亏", progress: 29 },
      { label: "食甚", progress: 50, major: true },
      { label: "复圆", progress: 71 },
      { label: "半影食终", progress: 88 },
    ];
  }

  // Simulated clock
  const startMin = mode === "solar" ? 9 * 60 + 15 : 20 * 60 + 2;
  const durationMin = mode === "solar" ? 188 : 236;
  const totalMin = startMin + Math.round((durationMin * progress) / 100);
  const time = `${String(Math.floor(totalMin / 60) % 24).padStart(2, "0")}:${String(totalMin % 60).padStart(2, "0")}`;

  // Smart non-overlapping label placements
  const umbraMidX =
    mode === "solar"
      ? (moon.x + Math.min(ext.apex.x, earth.x - earth.r)) * 0.48
      : (earth.x + moon.x) * 0.5;
  const umbraMidY =
    sun.y + ((occluder.y - sun.y) * (umbraMidX - sun.x)) / Math.max(occluder.x - sun.x, 1);

  const penMidX = mode === "solar" ? moon.x + (earth.x - earth.r - moon.x) * 0.42 : earth.x + (moon.x - earth.x) * 0.46;
  const penUpperAtMid = projectRayToX(int.sLower, int.oUpper, penMidX);

  const labels: EclipseGeometry["labels"] = {
    sun: { x: sun.x, y: sun.y + sun.r + 36 },
    earth: { x: earth.x, y: earth.y + earth.r + 34 },
    moon: {
      x: moon.x,
      y: moon.y > CENTER_Y + 45 ? moon.y - moon.r - 44 : moon.y + moon.r + 32,
    },
    penumbra: {
      anchor: { x: penMidX, y: penUpperAtMid.y + 10 },
      label: { x: penMidX - 24, y: Math.max(122, penUpperAtMid.y - 46) },
    },
    umbra: {
      anchor: { x: umbraMidX, y: umbraMidY },
      label: {
        x: mode === "solar" ? umbraMidX + 8 : umbraMidX,
        y: Math.min(STAGE_HEIGHT - 88, umbraMidY + (mode === "solar" ? 104 : 108)),
      },
    },
    ...(antumbraPolygon
      ? {
          antumbra: {
            anchor: {
              x: (ext.apex.x + earth.x - earth.r) * 0.5,
              y: ext.apex.y,
            },
            label: {
              x: (ext.apex.x + earth.x - earth.r) * 0.5,
              y: Math.max(120, ext.apex.y - 105),
            },
          },
        }
      : {}),
  };

  return {
    viewWidth: STAGE_WIDTH,
    viewHeight: STAGE_HEIGHT,
    sun,
    earth,
    moon,
    occluder,
    target,
    orbitPath,
    penumbraPolygon,
    umbraPolygon,
    antumbraPolygon,
    umbraApex: ext.apex,
    rays,
    earthShadowCenter,
    alignmentScore,
    eventKind,
    eventSubtitle,
    phase,
    time,
    insightTitle,
    insightBody,
    earthEclipse,
    moonEclipse,
    observer,
    milestones,
    labels,
  };
}
