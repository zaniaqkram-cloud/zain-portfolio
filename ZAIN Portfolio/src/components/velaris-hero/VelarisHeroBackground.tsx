import { useEffect, useRef } from "react";

type RGB = [number, number, number];

/**
 * Portable, palette-locked port of the `velaris-hero` simplex-noise shader.
 *
 * Differences from `velaris-hero/src/components/ui/velaris.tsx`:
 * - defaults use only the locked palette (no green/orange demo colors)
 * - no pointer tracking at all: the surface never reacts to the cursor
 * - `pointer-events-none` is baked in so clicks and scroll pass through
 * - no children slot, text, badges or buttons — purely a background
 */
const DEFAULT_BG = "#770712";
const DEFAULT_COLORS = ["#a80a19", "#EB7009", "#e86021", "#A5071C"];

const FALLBACK_BG: RGB = [0.4667, 0.0275, 0.0706]; // red-700 #770712
const FALLBACK_COLORS: readonly RGB[] = [
  [0.6588, 0.0392, 0.098], // red-500 #a80a19
  [0.9216, 0.4392, 0.0353], // bright orange #EB7009
  [0.9098, 0.3765, 0.1294], // orange-500 #e86021
  [0.6471, 0.0275, 0.1098], // deep red #A5071C
];

function hexToRgb(hex: string, fallback: RGB): RGB {
  const normalized = hex.trim().replace(/^#/, "");
  const full =
    normalized.length === 3
      ? normalized
          .split("")
          .map((channel) => channel + channel)
          .join("")
      : normalized;

  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;

  return [
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255,
  ];
}

const VERTEX_SHADER = `
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;
varying vec2 vUv;

uniform vec2  u_resolution;
uniform float u_time;
uniform float u_grain;
uniform vec3  u_colors[4];
uniform vec3  u_bg;

vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
           -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
    + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy),
    dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

void main() {
  vec2 uv = vUv;
  float ratio = u_resolution.x / u_resolution.y;
  vec2 p = uv - 0.5;
  p.x *= ratio;

  float t = u_time * 0.1;

  float n1 = snoise(p * 0.4 + vec2(t * 0.2, -t * 0.3));
  float n2 = snoise(p * 0.55 + vec2(-t * 0.15, t * 0.25) + n1 * 0.25);
  float n3 = snoise(p * 0.75 + vec2(t * 0.1, -t * 0.2) + n2 * 0.2);

  // Seed from the warm backdrop and a deep red instead of pure black, so the
  // field never collapses into dark smoke where the noise is low.
  vec3 col = mix(u_bg, u_colors[3], 0.3);

  float dist = length(p) * 1.5;
  float vignette = 1.0 - smoothstep(0.38, 1.5, dist);

  col = mix(col, u_colors[0], smoothstep(-0.25, 0.45, n1) * 0.85);
  col = mix(col, u_colors[1], smoothstep(-0.15, 0.55, n2) * 0.7);
  col = mix(col, u_colors[2], smoothstep(-0.35, 0.35, n3) * 0.6);
  col = mix(col, u_colors[3], smoothstep(-0.05, 0.65, n1 * n2) * 0.5);

  // Restrained centre glow for depth; keeps the headline readable.
  float glow = smoothstep(0.8, 0.0, dist) * 0.22;
  col += u_colors[1] * glow;

  // Soft falloff: previously col * 0.2 crushed the edges to near-black.
  col = mix(col * 0.62, col, vignette);

  // Red floor so every region keeps a visible crimson base.
  col = max(col, u_colors[3] * 0.42);

  float grain = fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453 + u_time);
  col += (grain - 0.5) * u_grain * 0.1;

  gl_FragColor = vec4(col, 1.0);
}
`;

export interface VelarisHeroBackgroundProps {
  bg?: string;
  colors?: string[];
  speed?: number;
  grain?: number;
  className?: string;
}

export default function VelarisHeroBackground({
  bg = DEFAULT_BG,
  colors = DEFAULT_COLORS,
  speed = 2,
  grain = 0.3,
  className,
}: VelarisHeroBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const colorsKey = colors.join(",");

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });
    if (!gl) {
      console.warn("VelarisHeroBackground: WebGL is unavailable.");
      return;
    }

    let vertexShader: WebGLShader | null = null;
    let fragmentShader: WebGLShader | null = null;
    let program: WebGLProgram | null = null;
    let buffer: WebGLBuffer | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;
    let raf = 0;
    let isVisible = true;
    let isPageVisible = !document.hidden;

    const releaseGl = () => {
      if (buffer) gl.deleteBuffer(buffer);
      if (program) gl.deleteProgram(program);
      if (vertexShader) gl.deleteShader(vertexShader);
      if (fragmentShader) gl.deleteShader(fragmentShader);
      buffer = null;
      program = null;
      vertexShader = null;
      fragmentShader = null;
    };

    let timeLocation: WebGLUniformLocation | null = null;
    let grainLocation: WebGLUniformLocation | null = null;
    let resolutionLocation: WebGLUniformLocation | null = null;
    let colorsLocation: WebGLUniformLocation | null = null;
    let bgLocation: WebGLUniformLocation | null = null;
    let rgbColors = new Float32Array(12);
    let background: RGB = FALLBACK_BG;

    try {
      vertexShader = gl.createShader(gl.VERTEX_SHADER);
      if (!vertexShader) throw new Error("Unable to create vertex shader.");
      gl.shaderSource(vertexShader, VERTEX_SHADER);
      gl.compileShader(vertexShader);
      if (!gl.getShaderParameter(vertexShader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(vertexShader) ?? "Vertex shader error");
      }

      fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
      if (!fragmentShader) throw new Error("Unable to create fragment shader.");
      gl.shaderSource(fragmentShader, FRAGMENT_SHADER);
      gl.compileShader(fragmentShader);
      if (!gl.getShaderParameter(fragmentShader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(fragmentShader) ?? "Fragment shader error");
      }

      program = gl.createProgram();
      if (!program) throw new Error("Unable to create WebGL program.");

      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) ?? "Unable to link WebGL program.");
      }

      gl.useProgram(program);

      buffer = gl.createBuffer();
      if (!buffer) throw new Error("Unable to create WebGL buffer.");

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW,
      );

      const position = gl.getAttribLocation(program, "position");
      if (position < 0) throw new Error("Missing `position` attribute.");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

      resolutionLocation = gl.getUniformLocation(program, "u_resolution");
      timeLocation = gl.getUniformLocation(program, "u_time");
      grainLocation = gl.getUniformLocation(program, "u_grain");
      colorsLocation = gl.getUniformLocation(program, "u_colors[0]");
      bgLocation = gl.getUniformLocation(program, "u_bg");

      const palette = colorsKey.split(",");
      rgbColors = new Float32Array(
        Array.from({ length: 4 }, (_, index) =>
          hexToRgb(palette[index] ?? DEFAULT_COLORS[index], FALLBACK_COLORS[index]),
        ).flat(),
      );
      background = hexToRgb(bg, FALLBACK_BG);
    } catch (error) {
      console.error("VelarisHeroBackground: WebGL setup failed:", error);
      releaseGl();
      return;
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.floor(container.clientWidth * dpr));
      const height = Math.max(1, Math.floor(container.clientHeight * dpr));

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
    };

    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();

    const render = (time: number) => {
      if (!isVisible || !isPageVisible) return;

      gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
      gl.uniform1f(timeLocation, time * 0.001 * speed);
      gl.uniform1f(grainLocation, grain);
      gl.uniform3f(bgLocation, background[0], background[1], background[2]);
      gl.uniform3fv(colorsLocation, rgbColors);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      raf = requestAnimationFrame(render);
    };

    const startAnimation = () => {
      cancelAnimationFrame(raf);
      if (!isVisible || !isPageVisible) return;
      raf = requestAnimationFrame(render);
    };

    intersectionObserver = new IntersectionObserver(([entry]) => {
      isVisible = entry.isIntersecting;
      startAnimation();
    });
    intersectionObserver.observe(container);

    const handleVisibilityChange = () => {
      isPageVisible = !document.hidden;
      startAnimation();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      releaseGl();
    };
  }, [bg, colorsKey, speed, grain]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden bg-black ${className ?? ""}`}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none block h-full w-full"
      />
    </div>
  );
}
