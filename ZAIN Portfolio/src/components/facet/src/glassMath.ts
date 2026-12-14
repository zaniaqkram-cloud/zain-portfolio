/**
 * Pure geometry, layout, cut-pattern, spring physics, easing, and homography math
 * for the Facet "Designed in glass" WebGL hero.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface LayoutMetrics {
  viewportW: number;
  viewportH: number;
  isPhone: boolean;
  isPortrait: boolean;
  blockWidth: number;
  blockHeight: number;
  scaleS: number;
  navHeight: number;
  navGap: number;
  panelWidth: number;
  panelHeight: number;
  /** Center Y in Three.js world coordinates (+Y up, 0 = viewport center) */
  navCenterY: number;
  /** Center Y in Three.js world coordinates (+Y up, 0 = viewport center) */
  panelCenterY: number;
  /** Camera Z distance so 1 world unit == 1 CSS px at z = 0 */
  cameraZ: number;
  /** Back sliver scale k = viewportW / 1918 */
  sliverK: number;
}

export interface CutPointDef {
  id: string;
  u: number;
  v: number;
  ampX: number;
  ampY: number;
  periodX: number;
  periodY: number;
  phaseX: number;
  phaseY: number;
  /** Fixed axis lock for boundary points */
  lockU?: boolean;
  lockV?: boolean;
}

export interface CellPolygon {
  id: 'A' | 'B' | 'C' | 'D' | 'E';
  /** Polygon vertices in panel-local 2D world coordinates (+X right, +Y up), centered at (0,0) of panel */
  points: Vec2[];
  /** Polygon centroid in panel-local 2D world coordinates */
  centroid: Vec2;
  /** Inset polygon vertices relative to centroid, CCW */
  insetPoints: Vec2[];
}

export interface SpringState {
  value: number;
  velocity: number;
}

const DEG2RAD = Math.PI / 180;

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInCubic(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * t;
}

export function easeOutBack(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * Computes camera Z so that at z = 0, 1 world unit equals 1 CSS pixel.
 */
export function computeCameraZ(viewportH: number, fovDeg = 30): number {
  const halfFovRad = (fovDeg * 0.5) * DEG2RAD;
  return viewportH / (2 * Math.tan(halfFovRad));
}

/**
 * Computes responsive block, nav slab, and shard panel metrics.
 */
export const GLASS_LAYOUT_MARGIN = {
  phoneMinPx: 8,
  desktopXRatio: 0.0275,
  desktopYRatio: 0.0425,
} as const;

export function computeLayout(viewportW: number, viewportH: number): LayoutMetrics {
  const safeW = Math.max(viewportW, 320);
  const safeH = Math.max(viewportH, 320);
  const isPhone = safeW < 640;
  const isPortrait = safeH > safeW;

  const sideMargin = isPhone
    ? GLASS_LAYOUT_MARGIN.phoneMinPx
    : safeW * GLASS_LAYOUT_MARGIN.desktopXRatio;
  const vertMargin = isPhone
    ? GLASS_LAYOUT_MARGIN.phoneMinPx
    : safeH * GLASS_LAYOUT_MARGIN.desktopYRatio;

  const blockWidth = Math.max(240, safeW - sideMargin * 2);
  const blockHeight = Math.max(240, safeH - vertMargin * 2);
  const scaleS = blockWidth / 1730;

  const navHeight = blockHeight * 0.108;
  const navGap = 14;
  const panelWidth = blockWidth;
  const panelHeight = Math.max(120, blockHeight - navHeight - navGap);

  // Block is centered vertically around y = 0 (+Y up):
  // top edge is +blockHeight / 2, bottom edge is -blockHeight / 2
  const navCenterY = blockHeight * 0.5 - navHeight * 0.5;
  const panelCenterY = -blockHeight * 0.5 + panelHeight * 0.5;

  return {
    viewportW: safeW,
    viewportH: safeH,
    isPhone,
    isPortrait,
    blockWidth,
    blockHeight,
    scaleS,
    navHeight,
    navGap,
    panelWidth,
    panelHeight,
    navCenterY,
    panelCenterY,
    cameraZ: computeCameraZ(safeH, 30),
    sliverK: safeW / 1918,
  };
}

/**
 * Base normalized cut points (u right, v down) with drift parameters (10-20 s periods).
 */
export const BASE_CUT_POINTS: Record<string, CutPointDef> = {
  TL: { id: 'TL', u: 0, v: 0, ampX: 0, ampY: 0, periodX: 1, periodY: 1, phaseX: 0, phaseY: 0, lockU: true, lockV: true },
  TR: { id: 'TR', u: 1, v: 0, ampX: 0, ampY: 0, periodX: 1, periodY: 1, phaseX: 0, phaseY: 0, lockU: true, lockV: true },
  BL: { id: 'BL', u: 0, v: 1, ampX: 0, ampY: 0, periodX: 1, periodY: 1, phaseX: 0, phaseY: 0, lockU: true, lockV: true },
  BR: { id: 'BR', u: 1, v: 1, ampX: 0, ampY: 0, periodX: 1, periodY: 1, phaseX: 0, phaseY: 0, lockU: true, lockV: true },
  tAB: { id: 'tAB', u: 0.22, v: 0, ampX: 0.03, ampY: 0, periodX: 11.4, periodY: 1, phaseX: 0.4, phaseY: 0, lockV: true },
  tBC: { id: 'tBC', u: 0.515, v: 0, ampX: 0.03, ampY: 0, periodX: 14.8, periodY: 1, phaseX: 1.9, phaseY: 0, lockV: true },
  tCE: { id: 'tCE', u: 0.84, v: 0, ampX: 0.03, ampY: 0, periodX: 17.2, periodY: 1, phaseX: 3.5, phaseY: 0, lockV: true },
  bAD: { id: 'bAD', u: 0.34, v: 1, ampX: 0.03, ampY: 0, periodX: 13.1, periodY: 1, phaseX: 2.7, phaseY: 0, lockV: true },
  bDE: { id: 'bDE', u: 0.865, v: 1, ampX: 0.03, ampY: 0, periodX: 18.6, periodY: 1, phaseX: 5.1, phaseY: 0, lockV: true },
  J0: { id: 'J0', u: 0.385, v: 0.72, ampX: 0.03, ampY: 0.05, periodX: 12.6, periodY: 15.8, phaseX: 0.9, phaseY: 2.2 },
  J1: { id: 'J1', u: 0.48, v: 0.62, ampX: 0.03, ampY: 0.05, periodX: 16.4, periodY: 11.9, phaseX: 4.1, phaseY: 0.7 },
  J2: { id: 'J2', u: 0.716, v: 0.49, ampX: 0.03, ampY: 0.05, periodX: 19.3, periodY: 14.2, phaseX: 2.4, phaseY: 4.8 },
};

/**
 * Evaluates live cut points in panel-normalized coordinates (u right, v down).
 * Applies slow sinusoidal drift, cursor push (radius 0.6, max 0.05), and portrait transpose.
 */
export function evaluateCutPoints(
  timeSec: number,
  pointerNorm: Vec2 | null,
  pointerStrength: number,
  isPortrait: boolean,
  enableDrift = true
): Record<string, Vec2> {
  const result: Record<string, Vec2> = {};

  // First evaluate in landscape normalized space (so drift & topological clamps stay consistent),
  // converting pointer to landscape space if portrait-transposed.
  const ptrLandscape: Vec2 | null = pointerNorm
    ? isPortrait
      ? { x: pointerNorm.y, y: pointerNorm.x }
      : { x: pointerNorm.x, y: pointerNorm.y }
    : null;

  for (const key of Object.keys(BASE_CUT_POINTS)) {
    const def = BASE_CUT_POINTS[key];
    let u = def.u;
    let v = def.v;

    if (enableDrift && !(def.lockU && def.lockV)) {
      if (!def.lockU && def.ampX > 0) {
        u += Math.sin((timeSec * Math.PI * 2) / def.periodX + def.phaseX) * def.ampX;
      }
      if (!def.lockV && def.ampY > 0) {
        v += Math.sin((timeSec * Math.PI * 2) / def.periodY + def.phaseY) * def.ampY;
      }
    }

    if (ptrLandscape && pointerStrength > 0.001 && !(def.lockU && def.lockV)) {
      const dx = u - ptrLandscape.x;
      const dy = v - ptrLandscape.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.6 && dist > 1e-5) {
        const falloff = 1 - dist / 0.6;
        const push = 0.05 * falloff * falloff * pointerStrength;
        if (!def.lockU) u += (dx / dist) * push;
        if (!def.lockV) v += (dy / dist) * push;
      }
    }

    // Clamp interior & edge points to preserve topological ordering
    if (!def.lockU) u = clamp(u, 0.08, 0.92);
    if (!def.lockV) v = clamp(v, 0.14, 0.86);

    result[key] = isPortrait ? { x: v, y: u } : { x: u, y: v };
  }

  // Enforce non-crossing ordering along top and bottom edges
  if (isPortrait) {
    result.tAB.y = clamp(result.tAB.y, 0.1, 0.36);
    result.tBC.y = clamp(result.tBC.y, result.tAB.y + 0.12, 0.72);
    result.tCE.y = clamp(result.tCE.y, result.tBC.y + 0.12, 0.92);
    result.bAD.y = clamp(result.bAD.y, 0.14, 0.65);
    result.bDE.y = clamp(result.bDE.y, result.bAD.y + 0.18, 0.93);
  } else {
    result.tAB.x = clamp(result.tAB.x, 0.1, 0.36);
    result.tBC.x = clamp(result.tBC.x, result.tAB.x + 0.12, 0.72);
    result.tCE.x = clamp(result.tCE.x, result.tBC.x + 0.12, 0.92);
    result.bAD.x = clamp(result.bAD.x, 0.14, 0.65);
    result.bDE.x = clamp(result.bDE.x, result.bAD.x + 0.18, 0.93);
  }

  return result;
}

/**
 * Signed area of a 2D polygon (positive => CCW in +Y up coordinates).
 */
export function polygonSignedArea(pts: Vec2[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area * 0.5;
}

/**
 * Ensures CCW winding in +Y up coordinates.
 */
export function ensureCCW(pts: Vec2[]): Vec2[] {
  return polygonSignedArea(pts) < 0 ? [...pts].reverse() : [...pts];
}

/**
 * Area-weighted centroid of a simple polygon.
 */
export function polygonCentroid(pts: Vec2[]): Vec2 {
  const area = polygonSignedArea(pts);
  if (Math.abs(area) < 1e-6) {
    let sx = 0;
    let sy = 0;
    for (const p of pts) {
      sx += p.x;
      sy += p.y;
    }
    return { x: sx / pts.length, y: sy / pts.length };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const cross = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  return { x: cx / (6 * area), y: cy / (6 * area) };
}

/**
 * Insets a CCW polygon inward by `insetDist` (e.g. half the cut gap).
 */
export function insetPolygonCCW(pts: Vec2[], insetDist: number): Vec2[] {
  const ccw = ensureCCW(pts);
  const n = ccw.length;
  const out: Vec2[] = [];

  for (let i = 0; i < n; i++) {
    const pPrev = ccw[(i - 1 + n) % n];
    const pCurr = ccw[i];
    const pNext = ccw[(i + 1) % n];

    const e1x = pCurr.x - pPrev.x;
    const e1y = pCurr.y - pPrev.y;
    const l1 = Math.hypot(e1x, e1y) || 1;
    // Inward normal for CCW edge in +Y up: (-dy, dx)
    const n1x = -e1y / l1;
    const n1y = e1x / l1;

    const e2x = pNext.x - pCurr.x;
    const e2y = pNext.y - pCurr.y;
    const l2 = Math.hypot(e2x, e2y) || 1;
    const n2x = -e2y / l2;
    const n2y = e2x / l2;

    // Offset lines:
    // L1: (pCurr + n1 * d) + t * e1
    // L2: (pCurr + n2 * d) + s * e2
    const a1x = pCurr.x + n1x * insetDist;
    const a1y = pCurr.y + n1y * insetDist;
    const a2x = pCurr.x + n2x * insetDist;
    const a2y = pCurr.y + n2y * insetDist;

    const denom = e1x * e2y - e1y * e2x;
    if (Math.abs(denom) < 1e-6) {
      out.push({ x: a1x, y: a1y });
    } else {
      const dx = a2x - a1x;
      const dy = a2y - a1y;
      const t = (dx * e2y - dy * e2x) / denom;
      out.push({
        x: a1x + t * e1x,
        y: a1y + t * e1y,
      });
    }
  }

  return out;
}

/**
 * Builds the 5 glass cell polygons in panel-local coordinates (+X right, +Y up).
 */
export function buildCellPolygons(
  panelWidth: number,
  panelHeight: number,
  halfGap: number,
  timeSec: number,
  pointerNorm: Vec2 | null,
  pointerStrength: number,
  isPortrait: boolean,
  enableDrift = true
): CellPolygon[] {
  const pts = evaluateCutPoints(timeSec, pointerNorm, pointerStrength, isPortrait, enableDrift);

  const toLocal = (uv: Vec2): Vec2 => ({
    x: (uv.x - 0.5) * panelWidth,
    y: (0.5 - uv.y) * panelHeight,
  });

  const defs: Array<{ id: CellPolygon['id']; keys: string[] }> = [
    { id: 'A', keys: ['TL', 'tAB', 'J0', 'bAD', 'BL'] },
    { id: 'B', keys: ['tAB', 'tBC', 'J1', 'J0'] },
    { id: 'C', keys: ['tBC', 'tCE', 'J2', 'J1'] },
    { id: 'D', keys: ['J0', 'J1', 'J2', 'bDE', 'bAD'] },
    { id: 'E', keys: ['tCE', 'TR', 'BR', 'bDE', 'J2'] },
  ];

  return defs.map(({ id, keys }) => {
    const raw = ensureCCW(keys.map((k) => toLocal(pts[k])));
    const centroid = polygonCentroid(raw);
    const insetWorld = insetPolygonCCW(raw, halfGap);
    const insetPoints = insetWorld.map((p) => ({
      x: p.x - centroid.x,
      y: p.y - centroid.y,
    }));
    return {
      id,
      points: raw,
      centroid,
      insetPoints,
    };
  });
}

/**
 * Steps a damped second-order spring (k = 170, c = 19 by default).
 */
export function stepSpring(
  state: SpringState,
  target: number,
  dt: number,
  stiffness = 170,
  damping = 19
): SpringState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.25);
  const steps = Math.max(1, Math.ceil(clampedDt / 0.015));
  const h = clampedDt / steps;
  let v = state.value;
  let vel = state.velocity;
  for (let i = 0; i < steps; i++) {
    const accel = stiffness * (target - v) - damping * vel;
    vel += accel * h;
    v += vel * h;
  }
  return { value: v, velocity: vel };
}

/**
 * Computes a CSS matrix3d(...) transform string mapping a rectangle (0,0)-(W,H)
 * to 4 arbitrary projected viewport coordinates [TL, TR, BR, BL] in CSS px.
 */
export function computeHomographyMatrix3d(
  width: number,
  height: number,
  dst: [Vec2, Vec2, Vec2, Vec2]
): string {
  const coeffs = solveHomographyCoeffs(width, height, dst);
  const [a, b, c, d, e, f, g, h] = coeffs;
  // Column-major 4x4 for CSS matrix3d
  const vals = [a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1];
  return `matrix3d(${vals.map((n) => (Math.abs(n) < 1e-12 ? 0 : Number(n.toFixed(8)))).join(',')})`;
}

/**
 * Solves 8x8 linear system for 2D projective homography mapping:
 * (0,0) -> dst[0], (W,0) -> dst[1], (W,H) -> dst[2], (0,H) -> dst[3].
 * Returns [a, b, c, d, e, f, g, h] where:
 * x' = (a*x + b*y + c) / (g*x + h*y + 1)
 * y' = (d*x + e*y + f) / (g*x + h*y + 1)
 */
export function solveHomographyCoeffs(
  width: number,
  height: number,
  dst: [Vec2, Vec2, Vec2, Vec2]
): [number, number, number, number, number, number, number, number] {
  const src: [Vec2, Vec2, Vec2, Vec2] = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ];

  // Build 8x9 augmented matrix
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy, dx]);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy, dy]);
  }

  // Gaussian elimination with partial pivoting
  for (let col = 0; col < 8; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(A[col][col]);
    for (let r = col + 1; r < 8; r++) {
      const val = Math.abs(A[r][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmp;
    }

    const pivot = A[col][col];
    if (Math.abs(pivot) < 1e-12) continue;

    for (let c = col; c < 9; c++) {
      A[col][c] /= pivot;
    }
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      if (Math.abs(factor) < 1e-15) continue;
      for (let c = col; c < 9; c++) {
        A[r][c] -= factor * A[col][c];
      }
    }
  }

  return [
    A[0][8],
    A[1][8],
    A[2][8],
    A[3][8],
    A[4][8],
    A[5][8],
    A[6][8],
    A[7][8],
  ];
}

/**
 * Applies solved homography coefficients to a 2D point (useful for testing).
 */
export function applyHomography(
  coeffs: [number, number, number, number, number, number, number, number],
  x: number,
  y: number
): Vec2 {
  const [a, b, c, d, e, f, g, h] = coeffs;
  const w = g * x + h * y + 1;
  return {
    x: (a * x + b * y + c) / w,
    y: (d * x + e * y + f) / w,
  };
}
