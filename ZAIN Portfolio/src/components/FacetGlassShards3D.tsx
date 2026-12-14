import { useEffect, useRef } from "react";
import type { MotionValue } from "framer-motion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/* ============================================================================
 * PALETTE — every hex value in this component lives here. Edit these only.
 * Locked ramp: red 50–900, Orange 50–900, grey 50–900, black / near-black.
 * ========================================================================== */
const PALETTE = {
  red900: "#47040b",
  red800: "#5c060e",
  red700: "#770712",
  red500: "#a80a19",
  deepRed: "#A5071C",
  orange700: "#a54417",
  orange600: "#d3571e",
  orange500: "#e86021",
  brightOrange: "#EB7009",
  grey50: "#ebebeb",
  black: "#000000",
  nearBlack: "#0a0a0a",
} as const;

/** One tint per shard, in cut-pattern order (5 cells). */
const SHARD_TINTS: readonly string[] = [
  PALETTE.red900,
  PALETTE.red800,
  PALETTE.red700,
  PALETTE.deepRed,
  PALETTE.red500,
];

/* Smoky glass: dark crimson panes with a crisp bevel rim. Environment
 * reflections stay low so the warm shader remains visible and saturated. */
const MATERIAL = {
  opacity: 0.42,
  roughness: 0.22,
  metalness: 0.02,
  clearcoat: 0.85,
  clearcoatRoughness: 0.1,
  iridescence: 0.08,
  iridescenceIOR: 1.22,
  iridescenceThickness: [150, 390] as [number, number],
  envMapIntensity: 0.5,
  emissive: PALETTE.red900,
  emissiveIntensity: 0.1,
  glowColor: PALETTE.brightOrange,
} as const;

const LIGHT = {
  key: PALETTE.grey50,
  rim: PALETTE.brightOrange,
  ground: PALETTE.nearBlack,
} as const;

/* ============================================================================
 * Cut pattern + geometry / camera tuning
 * ========================================================================== */

type Pt = [number, number];

/** Normalized seeds for the 5-cell Voronoi cut pattern. */
const SEEDS: readonly Pt[] = [
  [0.34, 0.38],
  [0.74, 0.3],
  [0.5, 0.68],
  [0.16, 0.58],
  [0.8, 0.8],
];

const GAP_PX = 14;
const CORNER_RADIUS_PX = 34;
const BEVEL_SIZE_PX = 5;
const BEVEL_THICKNESS_PX = 9;
const DEPTH_PX = 46;

const CAMERA_FOV = 30;
const CAMERA_Z = 3.4;
const OVERSCAN = 1.18;
const MAX_TILT = 0.06;
const DRIFT_Z_PX = 7;
const DRIFT_ROT = 0.009;

/* ============================================================================
 * Polygon helpers (normalized cut pattern → inset → rounded extrude shape)
 * ========================================================================== */

function signedArea(polygon: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[(i + 1) % polygon.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

/** Keep the half-plane closer to `seed` than to `other` (Voronoi bisector). */
function clipToBisector(polygon: Pt[], seed: Pt, other: Pt): Pt[] {
  const nx = other[0] - seed[0];
  const ny = other[1] - seed[1];
  const offset =
    (other[0] * other[0] +
      other[1] * other[1] -
      seed[0] * seed[0] -
      seed[1] * seed[1]) /
    2;
  const sideOf = (point: Pt) => nx * point[0] + ny * point[1] - offset;

  const result: Pt[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const da = sideOf(a);
    const db = sideOf(b);

    if (da <= 1e-9) result.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return result;
}

/** Five convex cells that tile the unit square. Transposed for portrait. */
function buildCutCells(portrait: boolean): Pt[][] {
  const seeds = SEEDS.map(([x, y]): Pt => (portrait ? [y, x] : [x, y]));

  return seeds.map((seed, index) => {
    let polygon: Pt[] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    seeds.forEach((other, otherIndex) => {
      if (otherIndex !== index) {
        polygon = clipToBisector(polygon, seed, other);
      }
    });
    return polygon;
  });
}

function intersectLines(p1: Pt, d1: Pt, p2: Pt, d2: Pt): Pt {
  const denominator = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(denominator) < 1e-9) return p1;
  const t =
    ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / denominator;
  return [p1[0] + d1[0] * t, p1[1] + d1[1] * t];
}

/** Exact inward miter offset so every gap is a clean constant width. */
function insetPolygon(polygon: Pt[], distance: number): Pt[] {
  const points = signedArea(polygon) >= 0 ? polygon : [...polygon].reverse();
  const count = points.length;

  const lines = points.map((point, index) => {
    const next = points[(index + 1) % count];
    const dx = next[0] - point[0];
    const dy = next[1] - point[1];
    const length = Math.hypot(dx, dy) || 1;
    // For a counter-clockwise polygon, the left normal points inward.
    const nx = -dy / length;
    const ny = dx / length;
    return {
      point: [point[0] + nx * distance, point[1] + ny * distance] as Pt,
      dir: [dx / length, dy / length] as Pt,
    };
  });

  return points.map((_, index) => {
    const previous = lines[(index - 1 + count) % count];
    const current = lines[index];
    return intersectLines(previous.point, previous.dir, current.point, current.dir);
  });
}

/** Rounded-corner `.Shape` from a convex polygon. */
function roundedShape(points: Pt[], radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const count = points.length;
  if (count < 3) return shape;

  const dirs: Pt[] = points.map((point, index) => {
    const next = points[(index + 1) % count];
    const dx = next[0] - point[0];
    const dy = next[1] - point[1];
    const length = Math.hypot(dx, dy) || 1;
    return [dx / length, dy / length];
  });

  const entry: Pt[] = [];
  const exit: Pt[] = [];

  for (let index = 0; index < count; index++) {
    const point = points[index];
    const previousPoint = points[(index - 1 + count) % count];
    const nextPoint = points[(index + 1) % count];
    const previousDir = dirs[(index - 1 + count) % count];
    const nextDir = dirs[index];
    const previousLength = Math.hypot(
      point[0] - previousPoint[0],
      point[1] - previousPoint[1],
    );
    const nextLength = Math.hypot(
      nextPoint[0] - point[0],
      nextPoint[1] - point[1],
    );
    const r = Math.max(
      0,
      Math.min(radius, previousLength * 0.45, nextLength * 0.45),
    );

    entry.push([point[0] - previousDir[0] * r, point[1] - previousDir[1] * r]);
    exit.push([point[0] + nextDir[0] * r, point[1] + nextDir[1] * r]);
  }

  shape.moveTo(entry[0][0], entry[0][1]);
  for (let index = 0; index < count; index++) {
    const point = points[index];
    shape.quadraticCurveTo(point[0], point[1], exit[index][0], exit[index][1]);
    if (index < count - 1) {
      shape.lineTo(entry[index + 1][0], entry[index + 1][1]);
    }
  }
  shape.closePath();
  return shape;
}

function polygonCentroid(polygon: Pt[]): Pt {
  let x = 0;
  let y = 0;
  for (const [px, py] of polygon) {
    x += px;
    y += py;
  }
  return [x / polygon.length, y / polygon.length];
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/* ============================================================================
 * Component
 * ========================================================================== */

export interface FacetGlassShards3DProps {
  scrollProgress: MotionValue<number>;
}

interface ShardEntry {
  mesh: THREE.Mesh;
  material: THREE.MeshPhysicalMaterial;
  strength: { value: number };
  baseZ: number;
  phase: number;
  speed: number;
  driftAmp: number;
  liftAmp: number;
  uv: Pt;
  lift: number;
  hoverScale: number;
}

export default function FacetGlassShards3D({
  scrollProgress,
}: FacetGlassShards3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      // No WebGL: keep the shader backdrop and all hero content untouched.
      return;
    }

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    renderer.setClearColor(PALETTE.black, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "block h-full w-full";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 60);
    camera.position.set(0, 0, CAMERA_Z);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTexture = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    room.dispose();
    scene.environment = envTexture;

    const hemi = new THREE.HemisphereLight(LIGHT.key, LIGHT.ground, 0.28);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(LIGHT.key, 2.4);
    keyLight.position.set(-2.6, 3.4, 3.6);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(LIGHT.rim, 12, 16, 2);
    rimLight.position.set(3.2, -2.2, 2.8);
    scene.add(rimLight);

    const root = new THREE.Group();
    const tiltGroup = new THREE.Group();
    root.add(tiltGroup);
    scene.add(root);

    /* Shared shader uniforms for the optional pointer glow. */
    const glowPointer = { value: new THREE.Vector2(0.5, 0.5) };
    const glowResolution = { value: new THREE.Vector2(1, 1) };
    const glowColor = { value: new THREE.Color(MATERIAL.glowColor) };

    const makeMaterial = (
      tint: string,
    ): { material: THREE.MeshPhysicalMaterial; strength: { value: number } } => {
      const strength = { value: 0 };
      const material = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(tint),
        transparent: true,
        opacity: MATERIAL.opacity,
        roughness: MATERIAL.roughness,
        metalness: MATERIAL.metalness,
        clearcoat: MATERIAL.clearcoat,
        clearcoatRoughness: MATERIAL.clearcoatRoughness,
        iridescence: MATERIAL.iridescence,
        iridescenceIOR: MATERIAL.iridescenceIOR,
        iridescenceThicknessMinimum: MATERIAL.iridescenceThickness[0],
        iridescenceThicknessMaximum: MATERIAL.iridescenceThickness[1],
        envMapIntensity: MATERIAL.envMapIntensity,
        emissive: new THREE.Color(MATERIAL.emissive),
        emissiveIntensity: MATERIAL.emissiveIntensity,
        side: THREE.FrontSide,
        depthWrite: true,
      });

      material.customProgramCacheKey = () => "facet-glass-glow";
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uGlowPointer = glowPointer;
        shader.uniforms.uGlowResolution = glowResolution;
        shader.uniforms.uGlowColor = glowColor;
        shader.uniforms.uGlowStrength = strength;
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
            uniform vec2 uGlowPointer;
            uniform vec2 uGlowResolution;
            uniform vec3 uGlowColor;
            uniform float uGlowStrength;`,
          )
          .replace(
            "#include <emissivemap_fragment>",
            `#include <emissivemap_fragment>
            {
              vec2 glowUv = gl_FragCoord.xy / uGlowResolution;
              float glow = smoothstep(0.42, 0.0, distance(glowUv, uGlowPointer)) * uGlowStrength;
              totalEmissiveRadiance += uGlowColor * glow;
            }`,
          );
      };

      return { material, strength };
    };

    let entries: ShardEntry[] = [];
    let worldHeight = 1;
    let worldWidth = 1;

    const disposeShards = () => {
      for (const entry of entries) {
        tiltGroup.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        entry.material.dispose();
      }
      entries = [];
    };

    const rebuildShards = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;

      disposeShards();

      camera.aspect = width / height;
      camera.updateProjectionMatrix();

      worldHeight =
        2 *
        CAMERA_Z *
        Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2)) *
        OVERSCAN;
      worldWidth = worldHeight * (width / height);
      const worldPerPx = worldHeight / height;

      const portrait = height > width;
      const cells = buildCutCells(portrait);
      // The bevel grows the silhouette outward, so include it to keep the
      // visible gap at exactly GAP_PX once the mesh is built.
      const gap = (GAP_PX / 2 + BEVEL_SIZE_PX) * worldPerPx;
      const radius = CORNER_RADIUS_PX * worldPerPx;
      const bevelSize = BEVEL_SIZE_PX * worldPerPx;
      const bevelThickness = BEVEL_THICKNESS_PX * worldPerPx;
      const depth = DEPTH_PX * worldPerPx;

      cells.forEach((cell, index) => {
        const worldCell = cell.map(
          ([u, v]): Pt => [(u - 0.5) * worldWidth, (0.5 - v) * worldHeight],
        );
        const inset = insetPolygon(worldCell, gap);
        const shape = roundedShape(inset, radius);

        const geometry = new THREE.ExtrudeGeometry(shape, {
          depth,
          bevelEnabled: true,
          bevelThickness,
          bevelSize,
          bevelSegments: 3,
          curveSegments: 7,
          steps: 1,
        });
        geometry.computeBoundingBox();
        const bounds = geometry.boundingBox;
        if (bounds) {
          geometry.translate(0, 0, -(bounds.min.z + bounds.max.z) / 2);
        }

        const tint = SHARD_TINTS[index % SHARD_TINTS.length];
        const { material, strength } = makeMaterial(tint);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.z = (index % 3) * 12 * worldPerPx;

        tiltGroup.add(mesh);
        entries.push({
          mesh,
          material,
          strength,
          baseZ: mesh.position.z,
          phase: index * 1.37,
          speed: 0.22 + index * 0.037,
          driftAmp: DRIFT_Z_PX * worldPerPx,
          liftAmp: 18 * worldPerPx,
          uv: polygonCentroid(cell),
          lift: 0,
          hoverScale: 1,
        });
      });
    };

    const pointer = { x: 0.5, y: 0.5, active: false };
    const tiltState = { x: 0, y: 0, vx: 0, vy: 0 };
    const scroll = { value: 0 };

    const onPointerMove = (event: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      pointer.active = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      if (pointer.active) {
        pointer.x = x;
        pointer.y = y;
      }
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", onPointerLeave);

    const unsubscribe = scrollProgress.on("change", (value) => {
      scroll.value = value;
    });

    const resizeTarget = new THREE.Vector2();
    let resizeTimer = 0;
    let lastWidth = 0;
    let lastHeight = 0;

    const applySize = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;

      const sizeChanged = width !== lastWidth || height !== lastHeight;
      lastWidth = width;
      lastHeight = height;

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.getDrawingBufferSize(resizeTarget);
      glowResolution.value.copy(resizeTarget);

      if (!entries.length) {
        rebuildShards();
        return;
      }
      if (!sizeChanged) return;

      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(rebuildShards, 90);
    };

    const resizeObserver = new ResizeObserver(applySize);
    resizeObserver.observe(container);
    applySize();

    let inView = true;
    const intersectionObserver = new IntersectionObserver(
      (records) => {
        inView = records.some((record) => record.isIntersecting);
      },
      { threshold: 0 },
    );
    intersectionObserver.observe(container);

    let previousTime = performance.now();
    const frame = (now: number) => {
      animationFrame = requestAnimationFrame(frame);
      const dt = Math.min((now - previousTime) / 1000, 1 / 20);
      previousTime = now;
      const time = now / 1000;

      const nx = pointer.active ? pointer.x * 2 - 1 : 0;
      const ny = pointer.active ? 1 - pointer.y * 2 : 0;
      const targetX = -ny * (reduceMotion ? 0 : MAX_TILT);
      const targetY = nx * (reduceMotion ? 0 : MAX_TILT);
      const stiffness = 90;
      const damping = 2 * Math.sqrt(stiffness);
      tiltState.vx +=
        (targetX - tiltState.x) * stiffness * dt - tiltState.vx * damping * dt;
      tiltState.vy +=
        (targetY - tiltState.y) * stiffness * dt - tiltState.vy * damping * dt;
      tiltState.x += tiltState.vx * dt;
      tiltState.y += tiltState.vy * dt;
      tiltGroup.rotation.x = tiltState.x;
      tiltGroup.rotation.y = tiltState.y;

      glowPointer.value.set(pointer.x, 1 - pointer.y);

      for (const entry of entries) {
        const drift = reduceMotion
          ? 0
          : Math.sin(time * entry.speed + entry.phase) * entry.driftAmp;

        const dx = (pointer.x - entry.uv[0]) * camera.aspect;
        const dy = pointer.y - entry.uv[1];
        const proximity = pointer.active
          ? smoothstep(0.9, 0.05, Math.hypot(dx, dy))
          : 0;

        entry.lift += (proximity * entry.liftAmp - entry.lift) * Math.min(1, dt * 6);
        entry.hoverScale +=
          (1 + proximity * 0.015 - entry.hoverScale) * Math.min(1, dt * 6);
        entry.strength.value +=
          (proximity * 0.42 - entry.strength.value) * Math.min(1, dt * 8);

        entry.mesh.position.z = entry.baseZ + drift + entry.lift;
        entry.mesh.scale.setScalar(entry.hoverScale);
        entry.mesh.rotation.z = reduceMotion
          ? 0
          : Math.sin(time * entry.speed * 0.7 + entry.phase * 1.9) * DRIFT_ROT;
      }

      root.position.y = -scroll.value * worldHeight * 0.06;

      if (inView && !document.hidden) {
        renderer.render(scene, camera);
      }
    };

    let animationFrame = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(animationFrame);
      window.clearTimeout(resizeTimer);
      unsubscribe();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", onPointerLeave);
      disposeShards();
      scene.environment = null;
      envTexture.dispose();
      scene.remove(hemi, keyLight, rimLight);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [scrollProgress]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    />
  );
}
