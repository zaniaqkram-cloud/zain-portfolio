import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export interface VelarisProps {
  className?: string;
  speed?: number;
  intensity?: number;
  interactive?: boolean;
}

const VERTEX_SHADER = `
  attribute vec2 aPosition;
  varying vec2 vUv;

  void main() {
    vUv = aPosition * 0.5 + 0.5;
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

// Locked palette RGB constants (no gold, yellow, green, or blue hues):
// - Void / Black: #000000, #0a0a0a
// - Primary red:  #47040b (red-900), #5c060e (red-800), #a80a19 (red-500)
// - Secondary orange: #a54417 (orange-700), #e86021 (orange-500)
// - Neutral grey highlight: #ebebeb (grey-50)
const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform float uIntensity;

  const vec3 COL_BLACK     = vec3(0.0, 0.0, 0.0);
  const vec3 COL_BG        = vec3(0.0392, 0.0392, 0.0392);
  const vec3 COL_RED_900   = vec3(0.2784, 0.0157, 0.0431);
  const vec3 COL_RED_800   = vec3(0.3608, 0.0235, 0.0549);
  const vec3 COL_RED_500   = vec3(0.6588, 0.0392, 0.0980);
  const vec3 COL_ORANGE_700 = vec3(0.6471, 0.2667, 0.0902);
  const vec3 COL_ORANGE_500 = vec3(0.9098, 0.3765, 0.1294);
  const vec3 COL_GREY_50   = vec3(0.9216, 0.9216, 0.9216);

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

    vec3 col = mix(COL_BLACK, COL_BG, 0.45);
    col = mix(col, COL_RED_900, smoothstep(0.18, 0.65, flow));
    col = mix(col, COL_RED_800, smoothstep(0.38, 0.78, q.x));
    col = mix(col, COL_RED_500, ribbon * 0.78 * uIntensity);

    // Subtle secondary orange highlights along silk crests
    float emberMask = ridge * smoothstep(0.42, 0.92, r.x) * uIntensity;
    col = mix(col, COL_ORANGE_700, clamp(emberMask * 0.55, 0.0, 0.55));
    col += COL_ORANGE_500 * pow(emberMask, 2.2) * 0.24;

    // Faint neutral highlight along peak folds
    col += COL_GREY_50 * pow(ridge, 5.0) * 0.045 * uIntensity;

    // Radial vignette to keep edges anchored in #000000
    float dist = length((uv - 0.5) * vec2(1.15, 1.05));
    float vignette = smoothstep(0.95, 0.18, dist);
    col = mix(COL_BLACK, col, vignette);

    // Subtle film grain
    float grain = (hash(gl_FragCoord.xy + fract(uTime * 17.0)) - 0.5) * 0.02;
    col = clamp(col + grain, 0.0, 1.0);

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
  className,
  speed = 1,
  intensity = 1,
  interactive = true,
}: VelarisProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) return;

    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vertexShader || !fragmentShader) {
      if (vertexShader) gl.deleteShader(vertexShader);
      if (fragmentShader) gl.deleteShader(fragmentShader);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      return;
    }

    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      return;
    }

    const buffer = gl.createBuffer();
    if (!buffer) {
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      return;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const aPosition = gl.getAttribLocation(program, "aPosition");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uResolution = gl.getUniformLocation(program, "uResolution");
    const uPointer = gl.getUniformLocation(program, "uPointer");
    const uIntensity = gl.getUniformLocation(program, "uIntensity");

    gl.useProgram(program);
    gl.enableVertexAttribArray(aPosition);
    gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

    let width = 1;
    let height = 1;
    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width * dpr));
      height = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let targetX = 0.5;
    let targetY = 0.5;
    let currentX = 0.5;
    let currentY = 0.5;

    const handlePointerMove = (e: PointerEvent) => {
      if (!interactive) return;
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      targetX = Math.min(1, Math.max(0, e.clientX / vw));
      targetY = Math.min(1, Math.max(0, 1 - e.clientY / vh));
    };

    if (interactive) {
      window.addEventListener("pointermove", handlePointerMove, { passive: true });
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startTime = performance.now();
    let rafId = 0;

    const render = (now: number) => {
      const elapsed = reducedMotion ? 0 : ((now - startTime) / 1000) * speed;
      currentX += (targetX - currentX) * 0.05;
      currentY += (targetY - currentY) * 0.05;

      gl.useProgram(program);
      if (uTime) gl.uniform1f(uTime, elapsed);
      if (uResolution) gl.uniform2f(uResolution, width, height);
      if (uPointer) gl.uniform2f(uPointer, currentX, currentY);
      if (uIntensity) gl.uniform1f(uIntensity, intensity);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      if (interactive) {
        window.removeEventListener("pointermove", handlePointerMove);
      }
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
    };
  }, [speed, intensity, interactive]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none relative h-screen min-h-[100dvh] w-full overflow-hidden bg-black",
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none block h-full w-full"
      />
    </div>
  );
}

export default Velaris;
