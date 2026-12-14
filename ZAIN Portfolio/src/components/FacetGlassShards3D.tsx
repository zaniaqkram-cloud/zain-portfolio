import { useEffect, useRef } from "react";
import type { MotionValue } from "framer-motion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  buildCellPolygons,
  clamp,
  lerp,
  stepSpring,
  type CellPolygon,
  type SpringState,
  type Vec2,
} from "./facetCutPattern";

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

/** One tint per shard, in Facet cut-pattern order (cells A → E). */
const SHARD_TINTS: readonly string[] = [
  PALETTE.red800,
  PALETTE.red700,
  PALETTE.deepRed,
  PALETTE.red500,
  PALETTE.red800,
];

/* Clear, glossy glass: low tint opacity keeps the warm backdrop visible,
 * while clearcoat and transmission give the panes crisp highlights and depth. */
const MATERIAL = {
  opacity: 0.32,
  transmission: 0.78,
  thickness: 0.03,
  ior: 1.46,
  attenuationColor: PALETTE.red500,
  attenuationDistance: 1.8,
  roughness: 0.075,
  metalness: 0.02,
  clearcoat: 0.96,
  clearcoatRoughness: 0.028,
  iridescence: 0.015,
  iridescenceIOR: 1.22,
  iridescenceThickness: [180, 260] as [number, number],
  specularIntensity: 1,
  specularColor: PALETTE.grey50,
  envMapIntensity: 1.12,
  emissive: PALETTE.red800,
  emissiveIntensity: 0.08,
  /** Extra sheen while a shard is under the cursor (stays warm, no rainbow). */
  hoverIridescence: 0.035,
  hoverEnvMapIntensity: 1.38,
  glowColor: PALETTE.brightOrange,
} as const;

const LIGHT = {
  key: PALETTE.grey50,
  rim: PALETTE.brightOrange,
  ground: PALETTE.grey50,
} as const;

/* ============================================================================
 * Cut pattern, geometry and camera tuning (all CSS px, scaled per viewport)
 * ========================================================================== */
const CUT = {
  /** Visible gap between neighbouring shards (upper bound; scales with frame). */
  gapPx: 14,
  /** Corner rounding of every shard (upper bound; scales with frame). */
  cornerRadiusPx: 34,
  /** Bevel that catches the key light along each cut. */
  bevelSizePx: 5,
  bevelThicknessPx: 3,
  /** Slab thickness of the glass. */
  depthPx: 12,
  /** How often the drifting cut lines are re-tessellated. */
  rebuildHz: 22,
} as const;

/* Gap and corner rounding are relative to the glass frame, so the cut looks
 * the same on a phone as on a wide desktop. The values above are the caps. */
const FRAME_DETAIL = {
  gapRatio: 0.017,
  gapMinPx: 6,
  cornerRatio: 0.03,
  cornerMinPx: 10,
} as const;

/* The glass sits inside a margin instead of bleeding to the viewport edges:
 * ~2.75% each side horizontally, ~4.25% vertically, never less than 8 px. */
const FRAME_MARGIN = {
  x: 0.0275,
  y: 0.0425,
  minPx: 8,
} as const;

const CAMERA_FOV = 30;
const CAMERA_Z = 3.4;
/** Set to true to restore pointer/hover whole-slab tilt and shard tip animation. */
const TILT_ENABLED = false;
const MAX_TILT = 0.06;
const DRIFT_Z_PX = 7;
const DRIFT_ROT = 0.009;
const HOVER_LIFT_PX = 44;
const HOVER_TIP = 0.2;
const SPLAY = {
  depthPx: 16,
  tiltX: [-0.018, 0.012, 0.022, -0.012, -0.022],
  tiltY: [-0.022, -0.008, 0.006, 0.018, 0.024],
  twist: [-0.012, 0.009, -0.004, 0.011, -0.008],
} as const;

/* ============================================================================
 * Geometry helpers
 * ========================================================================== */

type Pt = [number, number];

function signedArea(points: Vec2[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

/** Rounded-corner `.Shape` from a convex cell polygon (local, centroid at 0). */
function roundedShape(points: Vec2[], radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const ordered = signedArea(points) >= 0 ? points : [...points].reverse();
  const count = ordered.length;
  if (count < 3) return shape;

  const dirs: Pt[] = ordered.map((point, index) => {
    const next = ordered[(index + 1) % count];
    const dx = next.x - point.x;
    const dy = next.y - point.y;
    const length = Math.hypot(dx, dy) || 1;
    return [dx / length, dy / length];
  });

  const entry: Pt[] = [];
  const exit: Pt[] = [];

  for (let index = 0; index < count; index++) {
    const point = ordered[index];
    const previous = ordered[(index - 1 + count) % count];
    const next = ordered[(index + 1) % count];
    const previousDir = dirs[(index - 1 + count) % count];
    const nextDir = dirs[index];
    const previousLength = Math.hypot(point.x - previous.x, point.y - previous.y);
    const nextLength = Math.hypot(next.x - point.x, next.y - point.y);
    const r = Math.max(0, Math.min(radius, previousLength * 0.45, nextLength * 0.45));

    entry.push([point.x - previousDir[0] * r, point.y - previousDir[1] * r]);
    exit.push([point.x + nextDir[0] * r, point.y + nextDir[1] * r]);
  }

  shape.moveTo(entry[0][0], entry[0][1]);
  for (let index = 0; index < count; index++) {
    const point = ordered[index];
    shape.quadraticCurveTo(point.x, point.y, exit[index][0], exit[index][1]);
    if (index < count - 1) {
      shape.lineTo(entry[index + 1][0], entry[index + 1][1]);
    }
  }
  shape.closePath();
  return shape;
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
  /** Per-shard uniform feeding the additive pointer glow in the shader. */
  strength: { value: number };
  baseZ: number;
  phase: number;
  speed: number;
  driftAmp: number;
  liftAmp: number;
  hoverScale: number;
  liftSpring: SpringState;
  tipXSpring: SpringState;
  tipYSpring: SpringState;
  hoverFactor: number;
  /** Cell centroid in panel-normalized space, for the pointer glow falloff. */
  uv: Vec2;
  halfW: number;
  halfH: number;
  baseTiltX: number;
  baseTiltY: number;
  baseTwist: number;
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
    renderer.toneMappingExposure = 1.18;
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

    const hemi = new THREE.HemisphereLight(LIGHT.key, LIGHT.ground, 0.62);
    scene.add(hemi);

    const ambient = new THREE.AmbientLight(LIGHT.key, 0.24);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(LIGHT.key, 3.1);
    keyLight.position.set(-2.6, 3.4, 3.6);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(LIGHT.rim, 12, 16, 2);
    rimLight.position.set(3.2, -2.2, 2.8);
    scene.add(rimLight);

    const root = new THREE.Group();
    const tiltGroup = new THREE.Group();
    root.add(tiltGroup);
    scene.add(root);

    /* Shared shader uniforms for the pointer glow. */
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
        transmission: MATERIAL.transmission,
        thickness: MATERIAL.thickness,
        ior: MATERIAL.ior,
        attenuationColor: new THREE.Color(MATERIAL.attenuationColor),
        attenuationDistance: MATERIAL.attenuationDistance,
        roughness: MATERIAL.roughness,
        metalness: MATERIAL.metalness,
        clearcoat: MATERIAL.clearcoat,
        clearcoatRoughness: MATERIAL.clearcoatRoughness,
        specularIntensity: MATERIAL.specularIntensity,
        specularColor: new THREE.Color(MATERIAL.specularColor),
        iridescence: MATERIAL.iridescence,
        iridescenceIOR: MATERIAL.iridescenceIOR,
        iridescenceThicknessMinimum: MATERIAL.iridescenceThickness[0],
        iridescenceThicknessMaximum: MATERIAL.iridescenceThickness[1],
        envMapIntensity: MATERIAL.envMapIntensity,
        emissive: new THREE.Color(MATERIAL.emissive),
        emissiveIntensity: MATERIAL.emissiveIntensity,
        side: THREE.DoubleSide,
        depthWrite: false,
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
    let shardMeshes: THREE.Object3D[] = [];
    let cells: CellPolygon[] = [];
    /** Full viewport in world units at z = 0 (1 unit == 1 CSS px). */
    let viewWorldWidth = 1;
    let viewWorldHeight = 1;
    /** Inset glass frame in world units; the shards tile this rectangle. */
    let frameWorldWidth = 1;
    let frameWorldHeight = 1;
    let worldPerPx = 1;
    /** Inset glass frame in CSS px, used to align the cursor with the cuts. */
    const frameCss = { left: 0, top: 0, width: 1, height: 1 };
    /** Detail sizes for the current frame (CSS px). */
    let gapPx: number = CUT.gapPx;
    let cornerRadiusPx: number = CUT.cornerRadiusPx;

    const disposeShards = () => {
      for (const entry of entries) {
        tiltGroup.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        entry.material.dispose();
      }
      entries = [];
      shardMeshes = [];
    };

    /** Builds a bevelled slab for one cell, centred on the cell's centroid. */
    const createShardGeometry = (
      cell: CellPolygon,
    ): { geometry: THREE.ExtrudeGeometry; halfW: number; halfH: number } => {
      const shape = roundedShape(cell.insetPoints, cornerRadiusPx * worldPerPx);
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: CUT.depthPx * worldPerPx,
        bevelEnabled: true,
        bevelThickness: CUT.bevelThicknessPx * worldPerPx,
        bevelSize: CUT.bevelSizePx * worldPerPx,
        bevelSegments: 3,
        curveSegments: 7,
        steps: 1,
      });
      geometry.computeBoundingBox();
      const bounds = geometry.boundingBox;
      if (bounds) {
        geometry.translate(0, 0, -(bounds.min.z + bounds.max.z) / 2);
        // Bounds are cached now so hover picking never has to rebuild them.
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
      }
      return {
        geometry,
        halfW: Math.max(1, ((bounds?.max.x ?? 0) - (bounds?.min.x ?? 0)) * 0.5),
        halfH: Math.max(1, ((bounds?.max.y ?? 0) - (bounds?.min.y ?? 0)) * 0.5),
      };
    };

    /* Live cut pattern state; upgraded every frame from the pointer. */
    const cut = {
      time: 0,
      pointer: null as Vec2 | null,
      strength: 0,
      lastRebuild: -1,
    };

    const buildCells = (): CellPolygon[] =>
      buildCellPolygons(
        frameWorldWidth,
        frameWorldHeight,
        // The bevel grows the silhouette outward, so account for it to keep
        // the visible gap at exactly gapPx.
        (gapPx / 2 + CUT.bevelSizePx) * worldPerPx,
        cut.time,
        cut.pointer,
        cut.strength,
        frameWorldHeight > frameWorldWidth,
        !reduceMotion,
      );

    /** Re-tessellates the drifting cut lines without touching the materials. */
    const refreshCuts = () => {
      if (!entries.length) return;
      cells = buildCells();

      cells.forEach((cell, index) => {
        const entry = entries[index];
        if (!entry) return;
        const { geometry, halfW, halfH } = createShardGeometry(cell);
        entry.mesh.geometry.dispose();
        entry.mesh.geometry = geometry;
        entry.halfW = halfW;
        entry.halfH = halfH;
        entry.uv = {
          x: cell.centroid.x / viewWorldWidth + 0.5,
          y: 0.5 - cell.centroid.y / viewWorldHeight,
        };
        entry.mesh.position.x = cell.centroid.x;
        entry.mesh.position.y = cell.centroid.y;
      });
    };

    const rebuildShards = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;

      disposeShards();

      camera.aspect = width / height;
      camera.updateProjectionMatrix();

      viewWorldHeight =
        2 * CAMERA_Z * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));
      viewWorldWidth = viewWorldHeight * (width / height);
      worldPerPx = viewWorldHeight / height;

      // Inset the shard frame on all four sides; the margins stay empty so the
      // glass never touches (or bleeds past) the viewport edges.
      const insetX = Math.max(FRAME_MARGIN.minPx, width * FRAME_MARGIN.x);
      const insetY = Math.max(FRAME_MARGIN.minPx, height * FRAME_MARGIN.y);

      frameCss.left = insetX;
      frameCss.top = insetY;
      frameCss.width = Math.max(1, width - insetX * 2);
      frameCss.height = Math.max(1, height - insetY * 2);
      frameWorldWidth = frameCss.width * worldPerPx;
      frameWorldHeight = frameCss.height * worldPerPx;

      const detailSpan = Math.min(frameCss.width, frameCss.height);
      gapPx = clamp(detailSpan * FRAME_DETAIL.gapRatio, FRAME_DETAIL.gapMinPx, CUT.gapPx);
      cornerRadiusPx = clamp(
        detailSpan * FRAME_DETAIL.cornerRatio,
        FRAME_DETAIL.cornerMinPx,
        CUT.cornerRadiusPx,
      );

      cells = buildCells();

      cells.forEach((cell, index) => {
        const { geometry, halfW, halfH } = createShardGeometry(cell);
        const tint = SHARD_TINTS[index % SHARD_TINTS.length];
        const { material, strength } = makeMaterial(tint);
        const mesh = new THREE.Mesh(geometry, material);
        const centeredDepthIndex = index - (cells.length - 1) / 2;
        mesh.position.set(
          cell.centroid.x,
          cell.centroid.y,
          centeredDepthIndex * SPLAY.depthPx * worldPerPx,
        );

        tiltGroup.add(mesh);
        shardMeshes.push(mesh);
        entries.push({
          mesh,
          material,
          strength,
          baseZ: mesh.position.z,
          phase: index * 1.37,
          speed: 0.22 + index * 0.037,
          driftAmp: DRIFT_Z_PX * worldPerPx,
          liftAmp: HOVER_LIFT_PX * worldPerPx,
          hoverScale: 1,
          liftSpring: { value: 0, velocity: 0 },
          tipXSpring: { value: 0, velocity: 0 },
          tipYSpring: { value: 0, velocity: 0 },
          hoverFactor: 0,
          uv: {
            x: cell.centroid.x / viewWorldWidth + 0.5,
            y: 0.5 - cell.centroid.y / viewWorldHeight,
          },
          halfW,
          halfH,
          baseTiltX: SPLAY.tiltX[index % SPLAY.tiltX.length],
          baseTiltY: SPLAY.tiltY[index % SPLAY.tiltY.length],
          baseTwist: SPLAY.twist[index % SPLAY.twist.length],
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

    /* Hover picking: the canvas itself stays pointer-events-none, so clicks
     * still reach the hero CTAs while the shards react to the cursor. */
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const hitPoint = new THREE.Vector3();

    let previousTime = performance.now();
    const frame = (now: number) => {
      animationFrame = requestAnimationFrame(frame);
      const dt = Math.min((now - previousTime) / 1000, 1 / 20);
      previousTime = now;
      const time = now / 1000;

      /* Pointer cut-pattern push, eased so the cuts never snap. The cursor is
       * remapped into the inset glass frame so the cuts react where the glass
       * actually is. */
      cut.pointer =
        pointer.active && !reduceMotion
          ? {
              x: (pointer.x * lastWidth - frameCss.left) / frameCss.width,
              y: (pointer.y * lastHeight - frameCss.top) / frameCss.height,
            }
          : null;
      cut.strength = lerp(
        cut.strength,
        cut.pointer ? 1 : 0,
        1 - Math.exp(-dt * 6),
      );

      /* Whole-slab tilt towards the cursor. */
      const nx = pointer.active ? pointer.x * 2 - 1 : 0;
      const ny = pointer.active ? 1 - pointer.y * 2 : 0;
      const targetX =
        TILT_ENABLED && !reduceMotion ? -ny * MAX_TILT : 0;
      const targetY =
        TILT_ENABLED && !reduceMotion ? nx * MAX_TILT : 0;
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
      tiltGroup.updateMatrixWorld(true);

      glowPointer.value.set(pointer.x, 1 - pointer.y);

      /* Drifting cut lines: re-tessellate on a fixed cadence, not per frame. */
      if (
        !reduceMotion &&
        inView &&
        !document.hidden &&
        (cut.lastRebuild < 0 || now - cut.lastRebuild >= 1000 / CUT.rebuildHz)
      ) {
        cut.time = time;
        cut.lastRebuild = now;
        refreshCuts();
      }

      /* Hover a single shard and tip it towards the cursor. */
      let hovered: ShardEntry | null = null;
      let localX = 0;
      let localY = 0;
      if (!reduceMotion && pointer.active && entries.length) {
        pointerNdc.set(pointer.x * 2 - 1, 1 - pointer.y * 2);
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(shardMeshes, false);
        if (hits.length > 0) {
          hovered = entries.find((entry) => entry.mesh === hits[0].object) ?? null;
          if (hovered) {
            hitPoint.copy(hits[0].point);
            hovered.mesh.worldToLocal(hitPoint);
            localX = hitPoint.x;
            localY = hitPoint.y;
          }
        }
      }

      for (const entry of entries) {
        const isHovered = entry === hovered;

        const targetLift = isHovered ? entry.liftAmp : 0;
        const targetTipY =
          TILT_ENABLED && isHovered
            ? clamp(localX / Math.max(1, entry.halfW), -1, 1) * HOVER_TIP
            : 0;
        const targetTipX =
          TILT_ENABLED && isHovered
            ? -clamp(localY / Math.max(1, entry.halfH), -1, 1) * HOVER_TIP
            : 0;

        entry.liftSpring = stepSpring(entry.liftSpring, targetLift, dt);
        entry.tipXSpring = stepSpring(entry.tipXSpring, targetTipX, dt);
        entry.tipYSpring = stepSpring(entry.tipYSpring, targetTipY, dt);

        entry.hoverFactor = lerp(
          entry.hoverFactor,
          isHovered ? 1 : 0,
          1 - Math.exp(-dt * 12),
        );

        entry.material.iridescence = lerp(
          MATERIAL.iridescence,
          MATERIAL.hoverIridescence,
          entry.hoverFactor,
        );
        entry.material.envMapIntensity = lerp(
          MATERIAL.envMapIntensity,
          MATERIAL.hoverEnvMapIntensity,
          entry.hoverFactor,
        );

        const drift = reduceMotion
          ? 0
          : Math.sin(time * entry.speed + entry.phase) * entry.driftAmp;

        const dx = (pointer.x - entry.uv.x) * camera.aspect;
        const dy = pointer.y - entry.uv.y;
        const proximity = pointer.active
          ? smoothstep(0.9, 0.05, Math.hypot(dx, dy))
          : 0;

        entry.hoverScale = lerp(
          entry.hoverScale,
          1 + entry.hoverFactor * 0.012,
          Math.min(1, dt * 6),
        );
        entry.strength.value = lerp(
          entry.strength.value,
          proximity * 0.42,
          Math.min(1, dt * 8),
        );

        entry.mesh.position.z = entry.baseZ + drift + entry.liftSpring.value;
        entry.mesh.scale.setScalar(entry.hoverScale);
        entry.mesh.rotation.set(
          entry.baseTiltX + entry.tipXSpring.value,
          entry.baseTiltY + entry.tipYSpring.value,
          reduceMotion || !TILT_ENABLED
            ? entry.baseTwist
            : entry.baseTwist +
              Math.sin(time * entry.speed * 0.7 + entry.phase * 1.9) * DRIFT_ROT,
        );
      }

      root.position.y = -scroll.value * viewWorldHeight * 0.06;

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
      scene.remove(hemi, ambient, keyLight, rimLight);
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
