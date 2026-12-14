/**
 * Cut-pattern and spring math for the Facet glass shards.
 *
 * Adapted from the standalone Facet project
 * (`src/components/facet/src/glassMath.ts`). Only the pure geometry /
 * physics helpers are kept: no DOM, no Three.js, no printed copy.
 */

export interface Vec2 {
  x: number;
  y: number;
}

/** A cut point in panel-normalized coordinates (u right, v down). */
interface CutPointDef {
  u: number;
  v: number;
  ampX: number;
  ampY: number;
  periodX: number;
  periodY: number;
  phaseX: number;
  phaseY: number;
  /** Fixed axis lock for boundary points. */
  lockU?: boolean;
  lockV?: boolean;
}

export interface CellPolygon {
  id: "A" | "B" | "C" | "D" | "E";
  /** Polygon vertices in panel-local world coordinates (+X right, +Y up). */
  points: Vec2[];
  /** Polygon centroid in panel-local world coordinates. */
  centroid: Vec2;
  /** Inset polygon vertices relative to the centroid, CCW. */
  insetPoints: Vec2[];
}

export interface SpringState {
  value: number;
  velocity: number;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Base normalized cut points with slow drift parameters (10-20 s periods).
 * The five cells tile the panel exactly; interior joints travel, so the cut
 * lines slowly breathe while the glass stays edge to edge.
 */
const BASE_CUT_POINTS: Record<string, CutPointDef> = {
  TL: { u: 0, v: 0, ampX: 0, ampY: 0, periodX: 1, periodY: 1, phaseX: 0, phaseY: 0, lockU: true, lockV: true },
  TR: { u: 1, v: 0, ampX: 0, ampY: 0, periodX: 1, periodY: 1, phaseX: 0, phaseY: 0, lockU: true, lockV: true },
  BL: { u: 0, v: 1, ampX: 0, ampY: 0, periodX: 1, periodY: 1, phaseX: 0, phaseY: 0, lockU: true, lockV: true },
  BR: { u: 1, v: 1, ampX: 0, ampY: 0, periodX: 1, periodY: 1, phaseX: 0, phaseY: 0, lockU: true, lockV: true },
  tAB: { u: 0.22, v: 0, ampX: 0.03, ampY: 0, periodX: 11.4, periodY: 1, phaseX: 0.4, phaseY: 0, lockV: true },
  tBC: { u: 0.515, v: 0, ampX: 0.03, ampY: 0, periodX: 14.8, periodY: 1, phaseX: 1.9, phaseY: 0, lockV: true },
  tCE: { u: 0.84, v: 0, ampX: 0.03, ampY: 0, periodX: 17.2, periodY: 1, phaseX: 3.5, phaseY: 0, lockV: true },
  bAD: { u: 0.34, v: 1, ampX: 0.03, ampY: 0, periodX: 13.1, periodY: 1, phaseX: 2.7, phaseY: 0, lockV: true },
  bDE: { u: 0.865, v: 1, ampX: 0.03, ampY: 0, periodX: 18.6, periodY: 1, phaseX: 5.1, phaseY: 0, lockV: true },
  J0: { u: 0.385, v: 0.72, ampX: 0.03, ampY: 0.05, periodX: 12.6, periodY: 15.8, phaseX: 0.9, phaseY: 2.2 },
  J1: { u: 0.48, v: 0.62, ampX: 0.03, ampY: 0.05, periodX: 16.4, periodY: 11.9, phaseX: 4.1, phaseY: 0.7 },
  J2: { u: 0.716, v: 0.49, ampX: 0.03, ampY: 0.05, periodX: 19.3, periodY: 14.2, phaseX: 2.4, phaseY: 4.8 },
};

/**
 * Evaluates live cut points in panel-normalized coordinates (u right, v down).
 * Applies slow sinusoidal drift, cursor push (radius 0.6, max 0.05) and the
 * portrait transpose so the pattern never turns into thin slivers on phones.
 */
function evaluateCutPoints(
  timeSec: number,
  pointerNorm: Vec2 | null,
  pointerStrength: number,
  isPortrait: boolean,
  enableDrift: boolean,
): Record<string, Vec2> {
  const result: Record<string, Vec2> = {};

  // Evaluate in landscape space first so drift and clamps stay consistent,
  // then transpose on output for portrait viewports.
  const pointerLandscape: Vec2 | null = pointerNorm
    ? isPortrait
      ? { x: pointerNorm.y, y: pointerNorm.x }
      : { x: pointerNorm.x, y: pointerNorm.y }
    : null;

  for (const key of Object.keys(BASE_CUT_POINTS)) {
    const def = BASE_CUT_POINTS[key];
    let u = def.u;
    let v = def.v;
    const locked = Boolean(def.lockU && def.lockV);

    if (enableDrift && !locked) {
      if (!def.lockU && def.ampX > 0) {
        u += Math.sin((timeSec * Math.PI * 2) / def.periodX + def.phaseX) * def.ampX;
      }
      if (!def.lockV && def.ampY > 0) {
        v += Math.sin((timeSec * Math.PI * 2) / def.periodY + def.phaseY) * def.ampY;
      }
    }

    if (pointerLandscape && pointerStrength > 0.001 && !locked) {
      const dx = u - pointerLandscape.x;
      const dy = v - pointerLandscape.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.6 && dist > 1e-5) {
        const falloff = 1 - dist / 0.6;
        const push = 0.05 * falloff * falloff * pointerStrength;
        if (!def.lockU) u += (dx / dist) * push;
        if (!def.lockV) v += (dy / dist) * push;
      }
    }

    // Keep the topology valid: clamp interior points, leave edge points on
    // their own edge.
    if (!def.lockU) u = clamp(u, 0.08, 0.92);
    if (!def.lockV) v = clamp(v, 0.14, 0.86);

    result[key] = isPortrait ? { x: v, y: u } : { x: u, y: v };
  }

  // Enforce non-crossing ordering along the top and bottom edges.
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

/** Signed area; positive means counter-clockwise in +Y up coordinates. */
function polygonSignedArea(points: Vec2[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area * 0.5;
}

function ensureCCW(points: Vec2[]): Vec2[] {
  return polygonSignedArea(points) < 0 ? [...points].reverse() : [...points];
}

/** Area-weighted centroid of a simple polygon. */
function polygonCentroid(points: Vec2[]): Vec2 {
  const area = polygonSignedArea(points);
  if (Math.abs(area) < 1e-6) {
    let sx = 0;
    let sy = 0;
    for (const point of points) {
      sx += point.x;
      sy += point.y;
    }
    return { x: sx / points.length, y: sy / points.length };
  }

  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cross = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  return { x: cx / (6 * area), y: cy / (6 * area) };
}

/** Exact miter inset, so every gap along the cut is the same width. */
function insetPolygonCCW(points: Vec2[], insetDistance: number): Vec2[] {
  const ccw = ensureCCW(points);
  const count = ccw.length;
  const out: Vec2[] = [];

  for (let i = 0; i < count; i++) {
    const previous = ccw[(i - 1 + count) % count];
    const current = ccw[i];
    const next = ccw[(i + 1) % count];

    const e1x = current.x - previous.x;
    const e1y = current.y - previous.y;
    const l1 = Math.hypot(e1x, e1y) || 1;
    const n1x = -e1y / l1;
    const n1y = e1x / l1;

    const e2x = next.x - current.x;
    const e2y = next.y - current.y;
    const l2 = Math.hypot(e2x, e2y) || 1;
    const n2x = -e2y / l2;
    const n2y = e2x / l2;

    const a1x = current.x + n1x * insetDistance;
    const a1y = current.y + n1y * insetDistance;
    const a2x = current.x + n2x * insetDistance;
    const a2y = current.y + n2y * insetDistance;

    const denominator = e1x * e2y - e1y * e2x;
    if (Math.abs(denominator) < 1e-6) {
      out.push({ x: a1x, y: a1y });
    } else {
      const dx = a2x - a1x;
      const dy = a2y - a1y;
      const t = (dx * e2y - dy * e2x) / denominator;
      out.push({ x: a1x + t * e1x, y: a1y + t * e1y });
    }
  }

  return out;
}

/**
 * Builds the five glass cell polygons of the Facet cut pattern in
 * panel-local world coordinates (+X right, +Y up, centred on 0,0).
 */
export function buildCellPolygons(
  panelWidth: number,
  panelHeight: number,
  halfGap: number,
  timeSec: number,
  pointerNorm: Vec2 | null,
  pointerStrength: number,
  isPortrait: boolean,
  enableDrift = true,
): CellPolygon[] {
  const points = evaluateCutPoints(
    timeSec,
    pointerNorm,
    pointerStrength,
    isPortrait,
    enableDrift,
  );

  const toLocal = (uv: Vec2): Vec2 => ({
    x: (uv.x - 0.5) * panelWidth,
    y: (0.5 - uv.y) * panelHeight,
  });

  const definitions: Array<{ id: CellPolygon["id"]; keys: string[] }> = [
    { id: "A", keys: ["TL", "tAB", "J0", "bAD", "BL"] },
    { id: "B", keys: ["tAB", "tBC", "J1", "J0"] },
    { id: "C", keys: ["tBC", "tCE", "J2", "J1"] },
    { id: "D", keys: ["J0", "J1", "J2", "bDE", "bAD"] },
    { id: "E", keys: ["tCE", "TR", "BR", "bDE", "J2"] },
  ];

  return definitions.map(({ id, keys }) => {
    const raw = ensureCCW(keys.map((key) => toLocal(points[key])));
    const centroid = polygonCentroid(raw);
    const insetWorld = insetPolygonCCW(raw, halfGap);
    const insetPoints = insetWorld.map((point) => ({
      x: point.x - centroid.x,
      y: point.y - centroid.y,
    }));

    return { id, points: raw, centroid, insetPoints };
  });
}

/**
 * Steps a damped second-order spring (k = 170, c = 19 by default), which is
 * how the Facet shards lift and tip under the cursor.
 */
export function stepSpring(
  state: SpringState,
  target: number,
  dt: number,
  stiffness = 170,
  damping = 19,
): SpringState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.25);
  const steps = Math.max(1, Math.ceil(clampedDt / 0.015));
  const h = clampedDt / steps;
  let value = state.value;
  let velocity = state.velocity;

  for (let i = 0; i < steps; i++) {
    const acceleration = stiffness * (target - value) - damping * velocity;
    velocity += acceleration * h;
    value += velocity * h;
  }

  return { value, velocity };
}
