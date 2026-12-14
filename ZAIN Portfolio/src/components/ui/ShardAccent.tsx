import { useId, type ReactNode } from "react";

/* ============================================================================
 * Section eyebrow glass shard
 *
 * Traced from the Facet "← Back" sliver (src/components/facet): a five-point
 * chip whose high corner sits ~70% along the top edge, with a steep cut down
 * the right side and a long cut back along the bottom. The reference rounds
 * its corners at 10 px and bevels the extrusion at 2.4 px; both are kept here
 * and expressed in the 200 x 60 drawing box.
 *
 * The glass is dark, not tinted red: near-black faces, a cool specular rim on
 * the lit (top-left) cuts and a warm red/orange catch just below it — the way
 * the Facet slab reads under the hero's warm key light.
 *
 * Every colour lives in SHARD, every measurement in SHARD_SHAPE.
 * Locked palette only: red 50–900, orange 50–900, grey 50–900,
 * #000000 / #0a0a0a. No gold, no green, no lavender.
 * ========================================================================== */
const SHARD = {
  /** Face, lit edge falling away to the dark base. */
  faceTop: "#262626",
  faceMid: "#171717",
  faceDeep: "#0a0a0a",
  /** Dark red pooling at the bottom of the glass. */
  warmDeep: "#47040b",
  warmNear: "#5c060e",
  /** Specular rim along the lit cuts. */
  rimLight: "#ebebeb",
  rimMid: "#a3a3a3",
  /** Warm catch where the key light grazes the bevel. */
  rimWarm: "#e86021",
  rimHot: "#EB7009",
  /** Unlit side of the bevel. */
  shadow: "#000000",
  /** Sliding glint and label copy. */
  specular: "#ebebeb",
  label: "#ebebeb",
} as const;

const VIEW = { w: 200, h: 60 } as const;

const SHARD_SHAPE = {
  /** Five-point silhouette in the 200 x 60 box (clockwise). */
  points: [
    [4, 44],
    [26, 18],
    [150, 2],
    [196, 26],
    [170, 56],
  ] as Array<[number, number]>,
  /** Outline rounding (~10 px in the reference). */
  radius: 7,
  /** Extruded bevel width (~2.4 px in the reference). */
  bevel: 2.4,
  /** The warm glass pools a little inside the bevel. */
  poolInset: 5,
} as const;

type Point = readonly [number, number];

const centroidOf = (points: readonly Point[]): Point => [
  points.reduce((sum, p) => sum + p[0], 0) / points.length,
  points.reduce((sum, p) => sum + p[1], 0) / points.length,
];

/**
 * Edge-offsets a convex polygon inwards by `distance`, intersecting the
 * shifted edges so the bevel stays an even width on every side.
 */
function insetPolygon(points: readonly Point[], distance: number): Point[] {
  const [cx, cy] = centroidOf(points);

  const edges = points.map((point, index) => {
    const next = points[(index + 1) % points.length];
    let dx = next[0] - point[0];
    let dy = next[1] - point[1];
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;

    // Pick the normal that points back towards the middle.
    let nx = dy;
    let ny = -dx;
    const mx = (point[0] + next[0]) / 2;
    const my = (point[1] + next[1]) / 2;
    if (nx * (cx - mx) + ny * (cy - my) < 0) {
      nx = -nx;
      ny = -ny;
    }

    return {
      px: point[0] + nx * distance,
      py: point[1] + ny * distance,
      dx,
      dy,
    };
  });

  return points.map((_, index) => {
    const a = edges[(index - 1 + edges.length) % edges.length];
    const b = edges[index];
    const denominator = a.dx * b.dy - a.dy * b.dx;
    const t = ((b.px - a.px) * b.dy - (b.py - a.py) * b.dx) / denominator;
    return [a.px + a.dx * t, a.py + a.dy * t] as const;
  });
}

/** Closed path with rounded corners, drawn with quadratic arcs. */
function roundedPath(points: readonly Point[], radius: number): string {
  const count = points.length;
  let path = "";

  for (let i = 0; i < count; i++) {
    const prev = points[(i - 1 + count) % count];
    const point = points[i];
    const next = points[(i + 1) % count];

    const inX = prev[0] - point[0];
    const inY = prev[1] - point[1];
    const outX = next[0] - point[0];
    const outY = next[1] - point[1];
    const inLength = Math.hypot(inX, inY) || 1;
    const outLength = Math.hypot(outX, outY) || 1;
    const r = Math.min(radius, inLength / 2, outLength / 2);

    const startX = point[0] + (inX / inLength) * r;
    const startY = point[1] + (inY / inLength) * r;
    const endX = point[0] + (outX / outLength) * r;
    const endY = point[1] + (outY / outLength) * r;

    path += `${i === 0 ? "M" : "L"} ${startX.toFixed(2)} ${startY.toFixed(2)} `;
    path += `Q ${point[0].toFixed(2)} ${point[1].toFixed(2)} ${endX.toFixed(2)} ${endY.toFixed(2)} `;
  }

  return `${path}Z`;
}

/* Geometry is constant, so build the three paths once. */
const OUTER_PATH = roundedPath(SHARD_SHAPE.points, SHARD_SHAPE.radius);
const INNER_PATH = roundedPath(
  insetPolygon(SHARD_SHAPE.points, SHARD_SHAPE.bevel),
  SHARD_SHAPE.radius - 1.2,
);
const POOL_PATH = roundedPath(
  insetPolygon(SHARD_SHAPE.points, SHARD_SHAPE.poolInset),
  SHARD_SHAPE.radius - 3,
);

interface ShardAccentProps {
  children: ReactNode;
  /** Extra classes for the label wrapper. */
  className?: string;
}

/**
 * Wraps a section eyebrow in a Facet-style glass shard. Purely decorative:
 * the shard is aria-hidden and pointer-events-none, so links under the label
 * (and text selection) are untouched.
 */
export default function ShardAccent({ children, className = "" }: ShardAccentProps) {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, "");

  return (
    <span className={`relative isolate inline-flex items-center ${className}`}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-5 -inset-y-[13px] select-none"
      >
        <svg
          viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
          preserveAspectRatio="none"
          className="h-full w-full"
          focusable="false"
        >
          <defs>
            {/* Lit bevel: cool specular on the top-left cuts, a warm catch
              * along the left, and the unlit side falling to black. */}
            <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="0.85" y2="1">
              <stop offset="0%" stopColor={SHARD.rimLight} stopOpacity="0.72" />
              <stop offset="18%" stopColor={SHARD.rimLight} stopOpacity="0.34" />
              <stop offset="34%" stopColor={SHARD.rimWarm} stopOpacity="0.3" />
              <stop offset="50%" stopColor={SHARD.rimHot} stopOpacity="0.1" />
              <stop offset="70%" stopColor={SHARD.rimMid} stopOpacity="0.2" />
              <stop offset="100%" stopColor={SHARD.shadow} stopOpacity="0.95" />
            </linearGradient>

            {/* Inner edge of the bevel, catching a little light all round. */}
            <linearGradient id={`${id}-innerRim`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={SHARD.rimLight} stopOpacity="0.32" />
              <stop offset="55%" stopColor={SHARD.rimMid} stopOpacity="0.08" />
              <stop offset="100%" stopColor={SHARD.specular} stopOpacity="0.16" />
            </linearGradient>

            {/* Dark glass face. */}
            <linearGradient id={`${id}-face`} x1="0.15" y1="0" x2="0.6" y2="1">
              <stop offset="0%" stopColor={SHARD.faceTop} />
              <stop offset="42%" stopColor={SHARD.faceMid} />
              <stop offset="100%" stopColor={SHARD.faceDeep} />
            </linearGradient>

            {/* Warm red that pools in the lower half of the slab. */}
            <linearGradient id={`${id}-warm`} x1="0" y1="1" x2="0.55" y2="0.15">
              <stop offset="0%" stopColor={SHARD.warmNear} stopOpacity="0.42" />
              <stop offset="55%" stopColor={SHARD.warmDeep} stopOpacity="0.16" />
              <stop offset="100%" stopColor={SHARD.warmDeep} stopOpacity="0" />
            </linearGradient>

            {/* Flat specular reflection across the face. */}
            <linearGradient id={`${id}-spec`} x1="0" y1="0" x2="1" y2="0.7">
              <stop offset="0%" stopColor={SHARD.specular} stopOpacity="0.16" />
              <stop offset="45%" stopColor={SHARD.specular} stopOpacity="0.02" />
              <stop offset="100%" stopColor={SHARD.specular} stopOpacity="0" />
            </linearGradient>

            {/* Clearcoat highlight near the lit corner. */}
            <radialGradient id={`${id}-blob`} cx="0.5" cy="0.5" r="0.5">
              <stop offset="0%" stopColor={SHARD.specular} stopOpacity="0.22" />
              <stop offset="100%" stopColor={SHARD.specular} stopOpacity="0" />
            </radialGradient>

            {/* Moving glint. */}
            <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={SHARD.specular} stopOpacity="0" />
              <stop offset="50%" stopColor={SHARD.specular} stopOpacity="0.16" />
              <stop offset="100%" stopColor={SHARD.specular} stopOpacity="0" />
            </linearGradient>

            <clipPath id={`${id}-clip`}>
              <path d={INNER_PATH} />
            </clipPath>
          </defs>

          {/* Bevel / rim. */}
          <path d={OUTER_PATH} fill={`url(#${id}-rim)`} />

          {/* Glass face. */}
          <path d={INNER_PATH} fill={`url(#${id}-face)`} />

          <g clipPath={`url(#${id}-clip)`}>
            <path d={POOL_PATH} fill={`url(#${id}-warm)`} />
            <path d={OUTER_PATH} fill={`url(#${id}-spec)`} />
            <ellipse
              cx="52"
              cy="16"
              rx="30"
              ry="12"
              fill={`url(#${id}-blob)`}
              transform="rotate(-8 52 16)"
            />
            <rect
              className="shard-accent__sheen"
              x="0"
              y="0"
              width="34"
              height={VIEW.h}
              fill={`url(#${id}-sheen)`}
            />
          </g>

          {/* Inner bevel highlight. */}
          <path
            d={INNER_PATH}
            fill="none"
            stroke={`url(#${id}-innerRim)`}
            strokeWidth="1"
          />
        </svg>
      </span>

      <span className="relative" style={{ color: SHARD.label }}>
        {children}
      </span>
    </span>
  );
}
