import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

type RGB = [number, number, number];

const DEFAULT_BG = "#000000";
const DEFAULT_COLORS: readonly [string, string, string, string] = [
  "#a80a19", // red-500
  "#5c060e", // red-800
  "#e86021", // orange-500
  "#47040b", // red-900
];

const FALLBACK_BG_RGB: RGB = [0, 0, 0];
const FALLBACK_COLORS_RGB: readonly [RGB, RGB, RGB, RGB] = [
  [0.6588, 0.0392, 0.098],
  [0.3608, 0.0235, 0.0549],
  [0.9098, 0.3765, 0.1294],
  [0.2784, 0.0157, 0.0431],
];

function hexToRgb01(hex: string, fallback: RGB): RGB {
  const clean = hex.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  const num = parseInt(full, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

export interface VelarisProps {
  bg?: string;
  colors?: string[];
  speed?: number;
  grain?: number;
  intensity?: number;
  interactive?: boolean;
  height?: string;
  className?: string;
  children?: ReactNode;
}

const VERTEX_SHADER = `
  attribute vec2 aPosition;
  varying vec2 vUv;

  void main() {
    vUv = aPosition * 0.5 + 0.5;
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform float uIntensity;
  uniform float uGrain;
  uniform vec3 uBg;
  uniform vec3 uColor0;
  uniform vec3 uColor1;
  uniform vec3 uColor2;
  uniform vec3 uColor3;

  const vec3 COL_GREY_50 = vec3(0.9216, 0.9216, 0.9216);

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      value += amp * noise(p);
      p = rot * p * 2.02 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

    vec2 pointerShift = (uPointer - 0.5) * vec2(aspect, 1.0) * 0.16;
    p += pointerShift;

    float t = uTime * 0.18;

    vec2 q = vec2(
      fbm(p * 1.35 + vec2(t * 0.7, -t * 0.4)),
      fbm(p * 1.35 + vec2(-t * 0.5, t * 0.6) + vec2(5.2, 1.3))
    );

    vec2 r = vec2(
      fbm(p * 1.65 + 2.1 * q + vec2(1.7, 9.2) + t * 0.45),
      fbm(p * 1.65 + 2.1 * q + vec2(8.3, 2.8) - t * 0.35)
    );

    float flow = fbm(p * 1.45 + 1.85 * r);
    float ridge = pow(clamp(1.0 - abs(flow * 2.0 - 1.0), 0.0, 1.0), 2.4);
    float ribbon = smoothstep(0.28, 0.86, flow);

    vec3 col = mix(uBg, uColor3, smoothstep(0.16, 0.64, flow));
    col = mix(col, uColor1, smoothstep(0.36, 0.78, q.x));
    col = mix(col, uColor0, ribbon * 0.82 * uIntensity);

    // Restrained secondary orange highlights along silk crests
    float emberMask = ridge * smoothstep(0.42, 0.92, r.x) * uIntensity;
    col = mix(col, uColor2, clamp(emberMask * 0.42, 0.0, 0.42));
    col += uColor2 * pow(emberMask, 2.2) * 0.22;

    // Subtle neutral grey micro-sheen along peak folds
    col += COL_GREY_50 * pow(ridge, 5.0) * 0.045 * uIntensity;

    // Radial vignette anchored in background color
    float dist = length((uv - 0.5) * vec2(1.15, 1.05));
    float vignette = smoothstep(0.95, 0.18, dist);
    col = mix(uBg, col, vignette);

    // Subtle film grain
    float grainNoise = (hash(gl_FragCoord.xy + fract(uTime * 17.0)) - 0.5) * uGrain;
    col = clamp(col + grainNoise, 0.0, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function Velaris({
  bg = DEFAULT_BG,
  colors = [...DEFAULT_COLORS],
  speed = 1,
  grain = 0.02,
  intensity = 1,
  interactive = true,
  height,
  className,
  children,
}: VelarisProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const configRef = useRef({
    bgRgb: FALLBACK_BG_RGB,
    colorRgbs: FALLBACK_COLORS_RGB as [RGB, RGB, RGB, RGB],
    speed,
    grain,
    intensity,
    interactive,
  });

  configRef.current = {
    bgRgb: hexToRgb01(bg, FALLBACK_BG_RGB),
    colorRgbs: [
      hexToRgb01(colors[0] ?? DEFAULT_COLORS[0], FALLBACK_COLORS_RGB[0]),
      hexToRgb01(colors[1] ?? DEFAULT_COLORS[1], FALLBACK_COLORS_RGB[1]),
      hexToRgb01(colors[2] ?? DEFAULT_COLORS[2], FALLBACK_COLORS_RGB[2]),
      hexToRgb01(colors[3] ?? DEFAULT_COLORS[3], FALLBACK_COLORS_RGB[3]),
    ],
    speed,
    grain,
    intensity,
    interactive,
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let gl: WebGLRenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let vertexShader: WebGLShader | null = null;
    let fragmentShader: WebGLShader | null = null;
    let buffer: WebGLBuffer | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uResolution: WebGLUniformLocation | null = null;
    let uPointer: WebGLUniformLocation | null = null;
    let uIntensity: WebGLUniformLocation | null = null;
    let uGrain: WebGLUniformLocation | null = null;
    let uBg: WebGLUniformLocation | null = null;
    let uColor0: WebGLUniformLocation | null = null;
    let uColor1: WebGLUniformLocation | null = null;
    let uColor2: WebGLUniformLocation | null = null;
    let uColor3: WebGLUniformLocation | null = null;

    let width = 1;
    let heightPx = 1;
    let rafId = 0;
    let contextLost = false;

    const cleanupGl = () => {
      if (!gl) return;
      if (buffer) gl.deleteBuffer(buffer);
      if (program) gl.deleteProgram(program);
      if (vertexShader) gl.deleteShader(vertexShader);
      if (fragmentShader) gl.deleteShader(fragmentShader);
      buffer = null;
      program = null;
      vertexShader = null;
      fragmentShader = null;
    };

    const resize = () => {
      if (!gl) return;
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width * dpr));
      heightPx = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== heightPx) {
        canvas.width = width;
        canvas.height = heightPx;
      }
      gl.viewport(0, 0, width, heightPx);
    };

    const initGl = (): boolean => {
      gl = canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance",
      });
      if (!gl) return false;

      vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      if (!vertexShader || !fragmentShader) {
        cleanupGl();
        return false;
      }

      program = gl.createProgram();
      if (!program) {
        cleanupGl();
        return false;
      }

      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);
      gl.linkProgram(program);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        cleanupGl();
        return false;
      }

      const aPosition = gl.getAttribLocation(program, "aPosition");
      if (aPosition < 0) {
        cleanupGl();
        return false;
      }

      buffer = gl.createBuffer();
      if (!buffer) {
        cleanupGl();
        return false;
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      );

      uTime = gl.getUniformLocation(program, "uTime");
      uResolution = gl.getUniformLocation(program, "uResolution");
      uPointer = gl.getUniformLocation(program, "uPointer");
      uIntensity = gl.getUniformLocation(program, "uIntensity");
      uGrain = gl.getUniformLocation(program, "uGrain");
      uBg = gl.getUniformLocation(program, "uBg");
      uColor0 = gl.getUniformLocation(program, "uColor0");
      uColor1 = gl.getUniformLocation(program, "uColor1");
      uColor2 = gl.getUniformLocation(program, "uColor2");
      uColor3 = gl.getUniformLocation(program, "uColor3");

      gl.useProgram(program);
      gl.enableVertexAttribArray(aPosition);
      gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

      resize();
      return true;
    };

    if (!initGl()) return;

    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let targetX = 0.5;
    let targetY = 0.5;
    let currentX = 0.5;
    let currentY = 0.5;

    const handlePointerMove = (e: PointerEvent) => {
      if (!configRef.current.interactive) return;
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      targetX = Math.min(1, Math.max(0, e.clientX / vw));
      targetY = Math.min(1, Math.max(0, 1 - e.clientY / vh));
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lastNow = performance.now();
    let elapsed = 0;

    const render = (now: number) => {
      if (contextLost || !gl || !program) return;

      const dt = Math.min((now - lastNow) / 1000, 0.1);
      lastNow = now;
      if (!reducedMotion) {
        elapsed = (elapsed + dt * configRef.current.speed) % 10000;
      }

      if (configRef.current.interactive) {
        currentX += (targetX - currentX) * 0.05;
        currentY += (targetY - currentY) * 0.05;
      }

      const { bgRgb, colorRgbs } = configRef.current;

      gl.useProgram(program);
      if (uTime) gl.uniform1f(uTime, elapsed);
      if (uResolution) gl.uniform2f(uResolution, width, heightPx);
      if (uPointer) gl.uniform2f(uPointer, currentX, currentY);
      if (uIntensity) gl.uniform1f(uIntensity, configRef.current.intensity);
      if (uGrain) gl.uniform1f(uGrain, configRef.current.grain);
      if (uBg) gl.uniform3f(uBg, bgRgb[0], bgRgb[1], bgRgb[2]);
      if (uColor0) gl.uniform3f(uColor0, colorRgbs[0][0], colorRgbs[0][1], colorRgbs[0][2]);
      if (uColor1) gl.uniform3f(uColor1, colorRgbs[1][0], colorRgbs[1][1], colorRgbs[1][2]);
      if (uColor2) gl.uniform3f(uColor2, colorRgbs[2][0], colorRgbs[2][1], colorRgbs[2][2]);
      if (uColor3) gl.uniform3f(uColor3, colorRgbs[3][0], colorRgbs[3][1], colorRgbs[3][2]);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      window.cancelAnimationFrame(rafId);
    };

    const handleContextRestored = () => {
      contextLost = false;
      lastNow = performance.now();
      if (initGl()) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    canvas.addEventListener("webglcontextlost", handleContextLost);
    canvas.addEventListener("webglcontextrestored", handleContextRestored);

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("webglcontextrestored", handleContextRestored);
      cleanupGl();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden={children ? undefined : true}
      style={{
        backgroundColor: bg,
        ...(height ? { height, minHeight: height } : {}),
      }}
      className={cn(
        "pointer-events-none relative h-screen min-h-[100dvh] w-full overflow-hidden bg-black",
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none block h-full w-full"
      />
      {children}
    </div>
  );
}

export default Velaris;
