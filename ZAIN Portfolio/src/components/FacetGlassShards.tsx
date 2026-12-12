import { Fragment } from "react";
import { motion, useTransform, type MotionValue } from "framer-motion";

/**
 * Facet-inspired beveled glass shard layer.
 *
 * Palette is restricted to the locked red / orange / grey ramp — no lavender,
 * no green, no gold. Geometry is generated once at module scope from a seeded
 * PRNG, so nothing rebuilds per frame: the only animation is a composited
 * translate on the wrapper plus a scroll-linked transform.
 */

const CANVAS_W = 1920;
const CANVAS_H = 1080;
const COLS = 3;
const ROWS = 2;
const SHRINK_MIN = 0.93;
const SHRINK_MAX = 0.972;

type Pt = { x: number; y: number };

interface ShardFace {
  points: string;
  sheen: string;
  top: string;
  mid: string;
  bottom: string;
  topAlpha: number;
  midAlpha: number;
  bottomAlpha: number;
}

/** Red / orange only, anchored on the locked tokens. */
const FILL_SETS = [
  { top: "#EB7009", mid: "#5c060e", bottom: "#000000" },
  { top: "#e86021", mid: "#47040b", bottom: "#0a0a0a" },
  { top: "#a80a19", mid: "#47040b", bottom: "#000000" },
  { top: "#A5071C", mid: "#5c060e", bottom: "#000000" },
] as const;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toPoints(triangle: Pt[]): string {
  return triangle
    .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(" ");
}

function centroidOf(triangle: Pt[]): Pt {
  return {
    x: (triangle[0].x + triangle[1].x + triangle[2].x) / 3,
    y: (triangle[0].y + triangle[1].y + triangle[2].y) / 3,
  };
}

function scaleToward(triangle: Pt[], factor: number): Pt[] {
  const center = centroidOf(triangle);
  return triangle.map((point) => ({
    x: center.x + (point.x - center.x) * factor,
    y: center.y + (point.y - center.y) * factor,
  }));
}

function buildShards(): ShardFace[] {
  const random = mulberry32(0x5eed2026);
  const nodes: Pt[][] = [];

  // Jittered grid of shard corners. Edge nodes sit outside the canvas so the
  // sliced viewBox never reveals a bald strip.
  for (let row = 0; row <= ROWS; row++) {
    const line: Pt[] = [];
    for (let col = 0; col <= COLS; col++) {
      const onEdgeX = col === 0 || col === COLS;
      const onEdgeY = row === 0 || row === ROWS;

      line.push({
        x: onEdgeX
          ? col === 0
            ? -110
            : CANVAS_W + 110
          : (col / COLS) * CANVAS_W + (random() - 0.5) * 190,
        y: onEdgeY
          ? row === 0
            ? -110
            : CANVAS_H + 110
          : (row / ROWS) * CANVAS_H + (random() - 0.5) * 150,
      });
    }
    nodes.push(line);
  }

  const shards: ShardFace[] = [];

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const topLeft = nodes[row][col];
      const topRight = nodes[row][col + 1];
      const bottomLeft = nodes[row + 1][col];
      const bottomRight = nodes[row + 1][col + 1];

      const split =
        random() > 0.5
          ? [
              [topLeft, topRight, bottomRight],
              [topLeft, bottomRight, bottomLeft],
            ]
          : [
              [topLeft, topRight, bottomLeft],
              [topRight, bottomRight, bottomLeft],
            ];

      for (const triangle of split) {
        const shrink = SHRINK_MIN + random() * (SHRINK_MAX - SHRINK_MIN);
        const face = scaleToward(triangle, shrink);
        const fill = FILL_SETS[Math.floor(random() * FILL_SETS.length)];

        shards.push({
          points: toPoints(face),
          sheen: toPoints(scaleToward(face, 0.8)),
          top: fill.top,
          mid: fill.mid,
          bottom: fill.bottom,
          topAlpha: 0.2 + random() * 0.16,
          midAlpha: 0.14 + random() * 0.12,
          bottomAlpha: 0.26 + random() * 0.14,
        });
      }
    }
  }

  return shards;
}

const SHARDS = buildShards();

export interface FacetGlassShardsProps {
  scrollProgress: MotionValue<number>;
}

export default function FacetGlassShards({ scrollProgress }: FacetGlassShardsProps) {
  const drift = useTransform(scrollProgress, [0, 1], [0, -160]);
  const fade = useTransform(scrollProgress, [0.1, 0.9], [1, 0.12]);

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ y: drift, opacity: fade }}
    >
      <div className="h-full w-full animate-shard-drift will-change-transform">
        <svg
          viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <filter
              id="shard-depth"
              x="-20%"
              y="-20%"
              width="140%"
              height="140%"
            >
              <feDropShadow
                dx="0"
                dy="12"
                stdDeviation="16"
                floodColor="#000000"
                floodOpacity="0.5"
              />
            </filter>

            {SHARDS.map((shard, index) => (
              <Fragment key={`def-${index}`}>
                <linearGradient
                  id={`shard-fill-${index}`}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor={shard.top} stopOpacity={shard.topAlpha} />
                  <stop offset="46%" stopColor={shard.mid} stopOpacity={shard.midAlpha} />
                  <stop offset="100%" stopColor={shard.bottom} stopOpacity={shard.bottomAlpha} />
                </linearGradient>

                {/* Bevel: lit top-left edge, shadowed bottom-right edge. */}
                <linearGradient
                  id={`shard-bevel-${index}`}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#ebebeb" stopOpacity="0.6" />
                  <stop offset="38%" stopColor="#ebebeb" stopOpacity="0.08" />
                  <stop offset="62%" stopColor="#000000" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0.6" />
                </linearGradient>

                <linearGradient
                  id={`shard-sheen-${index}`}
                  x1="0%"
                  y1="0%"
                  x2="70%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#ebebeb" stopOpacity="0.1" />
                  <stop offset="100%" stopColor="#ebebeb" stopOpacity="0" />
                </linearGradient>
              </Fragment>
            ))}
          </defs>

          <g filter="url(#shard-depth)">
            {SHARDS.map((shard, index) => (
              <g key={`shard-${index}`}>
                <polygon points={shard.points} fill={`url(#shard-fill-${index})`} />
                <polygon
                  points={shard.points}
                  fill="none"
                  stroke={`url(#shard-bevel-${index})`}
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <polygon
                  points={shard.sheen}
                  fill={`url(#shard-sheen-${index})`}
                  opacity="0.7"
                />
              </g>
            ))}
          </g>
        </svg>
      </div>
    </motion.div>
  );
}
