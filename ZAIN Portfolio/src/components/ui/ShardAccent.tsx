import { useId, type ReactNode } from "react";

/* ============================================================================
 * Section eyebrow glass accent
 *
 * A compact, beveled sliver of the Facet glass — the same warm cut glass as
 * the hero, reduced to a single shard that sits behind a section label.
 *
 * Every colour lives here. Locked palette only:
 * red 50–900, orange 50–900, grey 50–900, #000000 / #0a0a0a.
 * No gold, no green, no lavender.
 * ========================================================================== */
const SHARD = {
  /** Top face of the slab. */
  faceTop: "#5c060e",
  /** Lit middle of the face. */
  faceMid: "#a80a19",
  /** Bottom of the face, falling away from the light. */
  faceBottom: "#47040b",
  /** Warm bevel along the lit top/left cuts. */
  bevelLight: "#e86021",
  /** Secondary bevel catch. */
  bevelWarm: "#EB7009",
  /** Bed the slab sits on — the dark side of the bevel. */
  base: "#0a0a0a",
  /** Specular streak and top edge highlight. */
  specular: "#ebebeb",
  /** Soft bloom behind the glass. */
  bloom: "#A5071C",
  /** Eyebrow copy on the glass. */
  label: "#ebebeb",
} as const;

/**
 * Irregular eight-point slab, drawn in a 160 x 48 box and stretched to the
 * label. Keep each point a little inside the box so the bevel isn't clipped.
 */
const SHARD_PATH =
  "M7 12 L24 3 L134 3 L154 13 L151 37 L131 45 L24 45 L6 35 Z";

interface ShardAccentProps {
  children: ReactNode;
  /** Extra classes for the label wrapper. */
  className?: string;
}

/**
 * Wraps a section eyebrow in a beveled glass shard. Purely decorative:
 * the shard is aria-hidden and pointer-events-none, so links under the label
 * (and text selection) are untouched.
 */
export default function ShardAccent({ children, className = "" }: ShardAccentProps) {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, "");

  return (
    <span className={`relative isolate inline-flex items-center ${className}`}>
      {/* Glass sits above the section background and below the label copy. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-2.5 -inset-y-[7px] select-none"
      >
        <svg
          viewBox="0 0 160 48"
          preserveAspectRatio="none"
          className="h-full w-full"
          focusable="false"
        >
          <defs>
            <linearGradient id={`${id}-face`} x1="0" y1="0" x2="0.35" y2="1">
              <stop offset="0%" stopColor={SHARD.faceTop} />
              <stop offset="52%" stopColor={SHARD.faceMid} stopOpacity="0.94" />
              <stop offset="100%" stopColor={SHARD.faceBottom} />
            </linearGradient>

            <linearGradient id={`${id}-bevel`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={SHARD.bevelLight} stopOpacity="0.9" />
              <stop offset="42%" stopColor={SHARD.bevelWarm} stopOpacity="0.4" />
              <stop offset="100%" stopColor={SHARD.base} stopOpacity="0.95" />
            </linearGradient>

            <linearGradient id={`${id}-spec`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={SHARD.specular} stopOpacity="0.26" />
              <stop offset="46%" stopColor={SHARD.specular} stopOpacity="0.05" />
              <stop offset="100%" stopColor={SHARD.specular} stopOpacity="0" />
            </linearGradient>

            <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={SHARD.specular} stopOpacity="0" />
              <stop offset="50%" stopColor={SHARD.specular} stopOpacity="0.22" />
              <stop offset="100%" stopColor={SHARD.specular} stopOpacity="0" />
            </linearGradient>

            <radialGradient id={`${id}-bloom`} cx="0.5" cy="0.5" r="0.55">
              <stop offset="0%" stopColor={SHARD.bloom} stopOpacity="0.42" />
              <stop offset="100%" stopColor={SHARD.bloom} stopOpacity="0" />
            </radialGradient>

            <clipPath id={`${id}-clip`}>
              <path d={SHARD_PATH} />
            </clipPath>
          </defs>

          {/* Warm bloom bleeding out from under the slab. */}
          <ellipse cx="80" cy="25" rx="88" ry="29" fill={`url(#${id}-bloom)`} />

          {/* The slab itself: gradient face plus a directional bevel. */}
          <path
            d={SHARD_PATH}
            fill={`url(#${id}-face)`}
            stroke={`url(#${id}-bevel)`}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Lit top-left cut, the detail that makes it read as glass. */}
          <path
            d="M9.5 12 L25 5.5 L132 5.5"
            fill="none"
            stroke={SHARD.specular}
            strokeOpacity="0.28"
            strokeWidth="1"
            strokeLinecap="round"
          />

          {/* Static diagonal reflection across the face. */}
          <path
            d="M26 41 L64 6 L92 6 L54 41 Z"
            fill={`url(#${id}-spec)`}
          />

          {/* Slow travelling highlight, clipped to the slab silhouette. */}
          <g clipPath={`url(#${id}-clip)`}>
            <rect
              className="shard-accent__sheen"
              x="0"
              y="0"
              width="34"
              height="48"
              fill={`url(#${id}-sheen)`}
            />
          </g>
        </svg>
      </span>

      <span className="relative" style={{ color: SHARD.label }}>
        {children}
      </span>
    </span>
  );
}
