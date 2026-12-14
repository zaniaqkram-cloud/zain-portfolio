import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  drawBackSliverCanvas,
  drawNavCanvas,
  drawPanelCanvas,
  type InteractiveTargetId,
} from './facetContent';
import {
  buildCellPolygons,
  clamp,
  computeHomographyMatrix3d,
  computeLayout,
  easeInCubic,
  easeOutBack,
  lerp,
  stepSpring,
  type LayoutMetrics,
  type SpringState,
  type Vec2,
} from './glassMath';

export type ScenePhase =
  | 'entering'
  | 'idle'
  | 'shattering'
  | 'definitions'
  | 'reassembling';

export interface FacetSceneCallbacks {
  onPhaseChange?: (phase: ScenePhase) => void;
  onDefinitionsOpacity?: (opacity: number) => void;
  onBackSliverScreenBounds?: (bounds: { cx: number; cy: number; w: number; h: number; visible: boolean }) => void;
  onBackClick?: () => void;
}

interface ShardFlightSpec {
  velX: number;
  velY: number;
  velZ: number;
  gravity: number;
  tumbleAxis: THREE.Vector3;
  tumbleAngle: number;
  delay: number;
}

interface PieceRuntime {
  id: 'nav' | 'A' | 'B' | 'C' | 'D' | 'E';
  group: THREE.Group;
  glassMesh: THREE.Mesh;
  decalMesh: THREE.Mesh;
  glassMat: THREE.MeshPhysicalMaterial;
  basePos: THREE.Vector3;
  liftSpring: SpringState;
  tipXSpring: SpringState;
  tipYSpring: SpringState;
  hoverFactor: number;
  halfW: number;
  halfH: number;
  flight: ShardFlightSpec;
}

const DEG2RAD = Math.PI / 180;

// Reusable scratch math objects (zero GC in render loop)
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _intersectPt = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildRoundedShape(points: Vec2[], radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const n = points.length;
  if (n < 3) return shape;

  for (let i = 0; i < n; i++) {
    const pPrev = points[(i - 1 + n) % n];
    const pCurr = points[i];
    const pNext = points[(i + 1) % n];

    const dxIn = pCurr.x - pPrev.x;
    const dyIn = pCurr.y - pPrev.y;
    const lenIn = Math.hypot(dxIn, dyIn) || 1;

    const dxOut = pNext.x - pCurr.x;
    const dyOut = pNext.y - pCurr.y;
    const lenOut = Math.hypot(dxOut, dyOut) || 1;

    const r = Math.min(radius, lenIn * 0.42, lenOut * 0.42);
    const startX = pCurr.x - (dxIn / lenIn) * r;
    const startY = pCurr.y - (dyIn / lenIn) * r;
    const endX = pCurr.x + (dxOut / lenOut) * r;
    const endY = pCurr.y + (dyOut / lenOut) * r;

    if (i === 0) {
      shape.moveTo(startX, startY);
    } else {
      shape.lineTo(startX, startY);
    }
    shape.quadraticCurveTo(pCurr.x, pCurr.y, endX, endY);
  }
  shape.closePath();
  return shape;
}

function createRoundedRectPoints(w: number, h: number): Vec2[] {
  const hw = w * 0.5;
  const hh = h * 0.5;
  return [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ];
}

function makeFlightSpec(index: number, baseX: number, baseY: number, S: number): ShardFlightSpec {
  // Deterministic seeded angles per piece for repeatable shatter & exact reverse reassembly
  const seeds = [
    { ax: 0.12, ay: 0.95, az: 0.25, vx: -80, vy: 210, vz: 520, g: 380, ang: 2.35 },
    { ax: -0.78, ay: 0.42, az: 0.46, vx: -310, vy: -140, vz: 610, g: 460, ang: 2.85 },
    { ax: 0.55, ay: -0.68, az: 0.48, vx: -70, vy: 110, vz: 760, g: 510, ang: 3.35 },
    { ax: 0.34, ay: 0.84, az: -0.42, vx: 210, vy: 180, vz: 480, g: 440, ang: 2.65 },
    { ax: -0.42, ay: -0.76, az: -0.49, vx: 110, vy: -240, vz: 670, g: 520, ang: 3.15 },
    { ax: 0.72, ay: -0.35, az: 0.59, vx: 330, vy: -110, vz: 560, g: 480, ang: 2.95 },
  ];
  const s = seeds[index % seeds.length];
  const radialLen = Math.hypot(baseX, baseY) || 1;
  const rx = (baseX / radialLen) * 180 * S;
  const ry = (baseY / radialLen) * 140 * S;

  return {
    velX: (s.vx * S + rx),
    velY: (s.vy * S + ry),
    velZ: s.vz * S,
    gravity: s.g * S,
    tumbleAxis: new THREE.Vector3(s.ax, s.ay, s.az).normalize(),
    tumbleAngle: s.ang,
    delay: index * 0.03,
  };
}

export class FacetSceneController {
  private container: HTMLElement;
  private navOverlayEl: HTMLElement | null = null;
  private panelOverlayEl: HTMLElement | null = null;
  private callbacks: FacetSceneCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.HemisphereLight;
  private blockGroup: THREE.Group;

  private layout: LayoutMetrics;
  private dpr: number;
  private panelCanvas: HTMLCanvasElement;
  private navCanvas: HTMLCanvasElement;
  private sliverCanvas: HTMLCanvasElement;
  private panelTexture: THREE.CanvasTexture;
  private navTexture: THREE.CanvasTexture;
  private sliverTexture: THREE.CanvasTexture;

  private panelDecalMat: THREE.MeshBasicMaterial;
  private navDecalMat: THREE.MeshBasicMaterial;
  private sliverDecalMat: THREE.MeshBasicMaterial;

  private sharedGlowUniforms = {
    uPointerWorld: { value: new THREE.Vector3(0, 0, 0) },
    uPointerAlpha: { value: 0 },
    uScaleS: { value: 1 },
  };

  private pieces: PieceRuntime[] = [];
  private raycastTargets: THREE.Object3D[] = [];

  // Back sliver in definitions view
  private sliverGroup: THREE.Group;
  private sliverGlassMesh: THREE.Mesh;
  private sliverDecalMesh: THREE.Mesh;
  private sliverGlassMat: THREE.MeshPhysicalMaterial;
  private sliverCenter = new THREE.Vector2();
  private sliverScale = 0.001;
  private sliverTipX = 0;
  private sliverTipY = 0;
  private sliverHovered = false;

  // Interaction & animation state
  private phase: ScenePhase = 'entering';
  private phaseTime = 0;
  private elapsedTime = 0;
  private lastTickTime = 0;
  private lastCutRebuildTime = -1;

  private pointerInside = false;
  private pointerNdc = new THREE.Vector2(0, 0);
  private pointerScreen = new THREE.Vector2(0, 0);
  private pointerNormPanel: Vec2 | null = null;
  private pointerAlpha = 0;
  private pointerStrength = 0;

  private globalTiltX = 0.8 * DEG2RAD;
  private globalTiltY = -1.2 * DEG2RAD;
  private hoveredPieceId: PieceRuntime['id'] | null = null;
  private hoveredDomTarget: InteractiveTargetId = null;

  private frameId = 0;
  private disposed = false;
  private lastDefOpacity = -1;

  private getGlassDetailScale(): number {
    return this.layout.isPhone
      ? Math.max(this.layout.scaleS, 0.45)
      : this.layout.scaleS;
  }

  constructor(
    container: HTMLElement,
    callbacks: FacetSceneCallbacks,
    startSettled = false
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const w = window.innerWidth;
    const h = window.innerHeight;
    this.layout = computeLayout(w, h);
    this.dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const canvasDpr = Math.max(this.dpr, 1.5);

    this.sharedGlowUniforms.uScaleS.value = this.layout.scaleS;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h);
    this.renderer.setClearColor(0x050507, 1);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    // Scene & Camera (1 world unit = 1 CSS px at z = 0)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050507);

    this.camera = new THREE.PerspectiveCamera(30, w / h, 100, 12000);
    this.camera.position.set(0, 0, this.layout.cameraZ);
    this.camera.lookAt(0, 0, 0);

    // Studio Environment (PMREM RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    // Soft white-blue key light from top-left + subtle cool fill
    this.keyLight = new THREE.DirectionalLight(0xe4ecff, 1.45);
    this.keyLight.position.set(-w * 0.55, h * 0.72, this.layout.cameraZ * 0.75);
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.HemisphereLight(0xcddaff, 0x0b0b12, 0.22);
    this.scene.add(this.fillLight);

    // Canvases & Textures for printed glass typography
    this.panelCanvas = document.createElement('canvas');
    this.navCanvas = document.createElement('canvas');
    this.sliverCanvas = document.createElement('canvas');

    drawPanelCanvas(this.panelCanvas, this.layout, canvasDpr, null);
    drawNavCanvas(this.navCanvas, this.layout, canvasDpr, null);
    drawBackSliverCanvas(this.sliverCanvas, w, h, canvasDpr, false);

    this.panelTexture = new THREE.CanvasTexture(this.panelCanvas);
    this.panelTexture.colorSpace = THREE.SRGBColorSpace;
    this.panelTexture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.navTexture = new THREE.CanvasTexture(this.navCanvas);
    this.navTexture.colorSpace = THREE.SRGBColorSpace;
    this.navTexture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.sliverTexture = new THREE.CanvasTexture(this.sliverCanvas);
    this.sliverTexture.colorSpace = THREE.SRGBColorSpace;
    this.sliverTexture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.panelDecalMat = new THREE.MeshBasicMaterial({
      map: this.panelTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.navDecalMat = new THREE.MeshBasicMaterial({
      map: this.navTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.sliverDecalMat = new THREE.MeshBasicMaterial({
      map: this.sliverTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    // Main page block group
    this.blockGroup = new THREE.Group();
    this.blockGroup.rotation.set(this.globalTiltX, this.globalTiltY, 0);
    this.scene.add(this.blockGroup);

    // Build initial 6 pieces (nav + 5 cells)
    this.buildPieces();

    // Build Back Sliver
    this.sliverGroup = new THREE.Group();
    this.sliverGlassMat = this.createGlassMaterial(0.35, false);
    this.sliverGlassMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.sliverGlassMat);
    this.sliverDecalMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.sliverDecalMat);
    this.sliverGroup.add(this.sliverGlassMesh, this.sliverDecalMesh);
    this.sliverGroup.visible = false;
    this.scene.add(this.sliverGroup);
    this.rebuildBackSliverGeometry();

    if (startSettled) {
      this.phase = 'idle';
      this.phaseTime = 1.0;
    } else {
      this.phase = 'entering';
      this.phaseTime = 0;
    }
    this.callbacks.onPhaseChange?.(this.phase);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Wait for Inter font readiness and redraw high-DPI printed canvases
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (this.disposed) return;
        this.redrawAllCanvases();
      });
    }

    this.bindEvents();
    this.lastTickTime = performance.now();
    this.scheduleNextTick();
  }

  public setOverlayElements(navEl: HTMLElement | null, panelEl: HTMLElement | null): void {
    this.navOverlayEl = navEl;
    this.panelOverlayEl = panelEl;
    this.updateOverlayHomography();
  }

  public setHoveredDomTarget(target: InteractiveTargetId): void {
    if (this.hoveredDomTarget === target) return;
    this.hoveredDomTarget = target;
    const canvasDpr = Math.max(this.dpr, 1.5);
    if (
      target === 'open-studio' ||
      target === 'read-paper' ||
      target === null
    ) {
      drawPanelCanvas(this.panelCanvas, this.layout, canvasDpr, target);
      this.panelTexture.needsUpdate = true;
    }
    if (
      target === 'nav-studio' ||
      target === 'nav-materials' ||
      target === 'nav-pricing' ||
      target === 'nav-signin' ||
      target === null
    ) {
      drawNavCanvas(this.navCanvas, this.layout, canvasDpr, target);
      this.navTexture.needsUpdate = true;
    }
  }

  public shatterToDefinitions(): void {
    if (this.phase === 'shattering' || this.phase === 'definitions') return;
    this.phase = 'shattering';
    this.phaseTime = 0;
    this.hoveredPieceId = null;
    this.callbacks.onPhaseChange?.('shattering');
  }

  public reassembleToHero(): void {
    if (this.phase === 'reassembling' || this.phase === 'idle') return;
    this.phase = 'reassembling';
    this.phaseTime = 0;
    this.sliverHovered = false;
    this.redrawBackSliverTexture(false);
    this.callbacks.onPhaseChange?.('reassembling');
  }

  public getPhase(): ScenePhase {
    return this.phase;
  }

  private createGlassMaterial(iridescenceBase: number, withCursorGlow: boolean): THREE.MeshPhysicalMaterial {
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x17171b,
      roughness: 0.36,
      metalness: 0.0,
      clearcoat: 0.7,
      clearcoatRoughness: 0.12,
      specularIntensity: 0.7,
      iridescence: iridescenceBase,
      iridescenceIOR: 1.3,
      iridescenceThicknessRange: [250, 650],
      envMapIntensity: 1.0,
    });

    if (withCursorGlow) {
      mat.customProgramCacheKey = () => 'facet-glass-glow-v1';
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uPointerWorld = this.sharedGlowUniforms.uPointerWorld;
        shader.uniforms.uPointerAlpha = this.sharedGlowUniforms.uPointerAlpha;
        shader.uniforms.uScaleS = this.sharedGlowUniforms.uScaleS;

        shader.vertexShader =
          'varying vec3 vFacetWorldPos;\n' +
          shader.vertexShader.replace(
            '#include <worldpos_vertex>',
            `#include <worldpos_vertex>
             vFacetWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
          );

        shader.fragmentShader =
          `varying vec3 vFacetWorldPos;
           uniform vec3 uPointerWorld;
           uniform float uPointerAlpha;
           uniform float uScaleS;\n` +
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
             float glowDist = length(vFacetWorldPos.xy - uPointerWorld.xy);
             float glowSigma = max(1.0, 300.0 * uScaleS);
             float glowNorm = glowDist / glowSigma;
             float glowAmt = 0.16 * exp(-1.6 * glowNorm * glowNorm) * uPointerAlpha;
             totalEmissiveRadiance += vec3(0.42, 0.37, 0.62) * glowAmt;`
          );
      };
    } else {
      mat.customProgramCacheKey = () => 'facet-glass-sliver-v1';
    }

    return mat;
  }

  private buildPieces(): void {
    // Clear previous if rebuilding
    for (const p of this.pieces) {
      p.glassMesh.geometry.dispose();
      p.decalMesh.geometry.dispose();
      p.glassMat.dispose();
      this.blockGroup.remove(p.group);
    }
    this.pieces = [];
    this.raycastTargets = [];

    const { blockWidth, navHeight, panelWidth, panelHeight, navCenterY, panelCenterY, scaleS: S } =
      this.layout;

    // 1. Nav Slab (index 0)
    const gs = this.getGlassDetailScale();
    const navGroup = new THREE.Group();
    const navMat = this.createGlassMaterial(0.55, true);
    const navGeo = this.createNavExtrudeGeometry();
    const navDecalGeo = this.createNavDecalGeometry();
    const navGlass = new THREE.Mesh(navGeo, navMat);
    const navDecal = new THREE.Mesh(navDecalGeo, this.navDecalMat);
    navDecal.position.z = (13 * 0.5 + 2.6) * gs + 0.4;
    navGlass.userData.pieceId = 'nav';
    navGroup.add(navGlass, navDecal);
    navGroup.position.set(0, navCenterY, 0);
    this.blockGroup.add(navGroup);
    this.raycastTargets.push(navGlass);

    this.pieces.push({
      id: 'nav',
      group: navGroup,
      glassMesh: navGlass,
      decalMesh: navDecal,
      glassMat: navMat,
      basePos: new THREE.Vector3(0, navCenterY, 0),
      liftSpring: { value: 0, velocity: 0 },
      tipXSpring: { value: 0, velocity: 0 },
      tipYSpring: { value: 0, velocity: 0 },
      hoverFactor: 0,
      halfW: blockWidth * 0.5,
      halfH: navHeight * 0.5,
      flight: makeFlightSpec(0, 0, navCenterY, S),
    });

    // 2. Five Glass Cells (A, B, C, D, E)
    const halfGap = 7 * gs;
    const cells = buildCellPolygons(
      panelWidth,
      panelHeight,
      halfGap,
      this.elapsedTime,
      this.pointerNormPanel,
      this.pointerStrength,
      this.layout.isPortrait,
      true
    );

    cells.forEach((cell, i) => {
      const grp = new THREE.Group();
      const mat = this.createGlassMaterial(0.55, true);
      const { extrudeGeo, decalGeo, halfW, halfH } = this.createCellGeometries(cell);
      const glassMesh = new THREE.Mesh(extrudeGeo, mat);
      const decalMesh = new THREE.Mesh(decalGeo, this.panelDecalMat);
      decalMesh.position.z = (13 * 0.5 + 2.6) * gs + 0.4;
      glassMesh.userData.pieceId = cell.id;
      grp.add(glassMesh, decalMesh);

      const wx = cell.centroid.x;
      const wy = panelCenterY + cell.centroid.y;
      grp.position.set(wx, wy, 0);
      this.blockGroup.add(grp);
      this.raycastTargets.push(glassMesh);

      this.pieces.push({
        id: cell.id,
        group: grp,
        glassMesh,
        decalMesh,
        glassMat: mat,
        basePos: new THREE.Vector3(wx, wy, 0),
        liftSpring: { value: 0, velocity: 0 },
        tipXSpring: { value: 0, velocity: 0 },
        tipYSpring: { value: 0, velocity: 0 },
        hoverFactor: 0,
        halfW,
        halfH,
        flight: makeFlightSpec(i + 1, wx, wy, S),
      });
    });
  }

  private createNavExtrudeGeometry(): THREE.ExtrudeGeometry {
    const { blockWidth, navHeight } = this.layout;
    const gs = this.getGlassDetailScale();
    const halfGap = 7 * gs;
    const w = Math.max(40, blockWidth - halfGap * 2);
    const h = Math.max(24, navHeight - halfGap * 2);
    const shape = buildRoundedShape(createRoundedRectPoints(w, h), 20 * gs);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 13 * gs,
      bevelEnabled: true,
      bevelThickness: 2.6 * gs,
      bevelSize: 2.6 * gs,
      bevelSegments: 3,
      curveSegments: 6,
    });
    geo.translate(0, 0, -6.5 * gs);
    return geo;
  }

  private createNavDecalGeometry(): THREE.ShapeGeometry {
    const { blockWidth, navHeight } = this.layout;
    const gs = this.getGlassDetailScale();
    const halfGap = 7 * gs;
    const w = Math.max(40, blockWidth - halfGap * 2);
    const h = Math.max(24, navHeight - halfGap * 2);
    const shape = buildRoundedShape(createRoundedRectPoints(w, h), 20 * gs);
    const geo = new THREE.ShapeGeometry(shape, 6);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      uv.setXY(i, (vx + blockWidth * 0.5) / blockWidth, (vy + navHeight * 0.5) / navHeight);
    }
    uv.needsUpdate = true;
    return geo;
  }

  private createCellGeometries(cell: {
    centroid: Vec2;
    insetPoints: Vec2[];
  }): {
    extrudeGeo: THREE.ExtrudeGeometry;
    decalGeo: THREE.ShapeGeometry;
    halfW: number;
    halfH: number;
  } {
    const { panelWidth, panelHeight } = this.layout;
    const gs = this.getGlassDetailScale();
    const shape = buildRoundedShape(cell.insetPoints, 20 * gs);

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 13 * gs,
      bevelEnabled: true,
      bevelThickness: 2.6 * gs,
      bevelSize: 2.6 * gs,
      bevelSegments: 3,
      curveSegments: 6,
    });
    extrudeGeo.translate(0, 0, -6.5 * gs);

    const decalGeo = new THREE.ShapeGeometry(shape, 6);
    const pos = decalGeo.attributes.position;
    const uv = decalGeo.attributes.uv;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      if (vx < minX) minX = vx;
      if (vx > maxX) maxX = vx;
      if (vy < minY) minY = vy;
      if (vy > maxY) maxY = vy;

      const u = (vx + cell.centroid.x + panelWidth * 0.5) / panelWidth;
      const v = (vy + cell.centroid.y + panelHeight * 0.5) / panelHeight;
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;

    return {
      extrudeGeo,
      decalGeo,
      halfW: Math.max(20, (maxX - minX) * 0.5),
      halfH: Math.max(20, (maxY - minY) * 0.5),
    };
  }

  private rebuildLiveCuts(): void {
    const { panelWidth, panelHeight, panelCenterY } = this.layout;
    const gs = this.getGlassDetailScale();
    const halfGap = 7 * gs;
    const cells = buildCellPolygons(
      panelWidth,
      panelHeight,
      halfGap,
      this.elapsedTime,
      this.pointerNormPanel,
      this.pointerStrength,
      this.layout.isPortrait,
      true
    );

    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const piece = this.pieces[i + 1];
      if (!piece) continue;

      const { extrudeGeo, decalGeo, halfW, halfH } = this.createCellGeometries(cell);
      piece.glassMesh.geometry.dispose();
      piece.glassMesh.geometry = extrudeGeo;
      piece.decalMesh.geometry.dispose();
      piece.decalMesh.geometry = decalGeo;
      piece.halfW = halfW;
      piece.halfH = halfH;
      piece.basePos.set(cell.centroid.x, panelCenterY + cell.centroid.y, 0);
    }
  }

  private rebuildBackSliverGeometry(): void {
    const { viewportW: W, viewportH: H, sliverK: k, isPhone } = this.layout;
    // On desktop: exact prompt fractions (.147,.243) (.252,.169) (.287,.277) (.151,.258)
    // On narrow phones (< 640px): place cleanly at upper-left so "← Back" stays tappable & clear
    const fracPts = isPhone
      ? [
          { x: 0.06, y: 0.11 },
          { x: 0.34, y: 0.06 },
          { x: 0.40, y: 0.15 },
          { x: 0.07, y: 0.14 },
        ]
      : [
          { x: 0.147, y: 0.243 },
          { x: 0.252, y: 0.169 },
          { x: 0.287, y: 0.277 },
          { x: 0.151, y: 0.258 },
        ];

    const worldPts: Vec2[] = fracPts.map((p) => ({
      x: (p.x - 0.5) * W,
      y: (0.5 - p.y) * H,
    }));

    // Compute centroid
    let cx = 0;
    let cy = 0;
    for (const p of worldPts) {
      cx += p.x;
      cy += p.y;
    }
    cx /= worldPts.length;
    cy /= worldPts.length;
    this.sliverCenter.set(cx, cy);

    // Ensure CCW in +Y up
    let signed = 0;
    for (let i = 0; i < worldPts.length; i++) {
      const a = worldPts[i];
      const b = worldPts[(i + 1) % worldPts.length];
      signed += a.x * b.y - b.x * a.y;
    }
    const localPts = (signed < 0 ? [...worldPts].reverse() : worldPts).map((p) => ({
      x: p.x - cx,
      y: p.y - cy,
    }));

    const effK = Math.max(k, isPhone ? 0.45 : k);
    const shape = buildRoundedShape(localPts, 10 * effK);
    const depth = 11 * effK;
    const bevel = 2.4 * effK;

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 6,
    });
    extrudeGeo.translate(0, 0, -depth * 0.5);

    const canvasDpr = Math.max(this.dpr, 1.5);
    const bounds = drawBackSliverCanvas(this.sliverCanvas, W, H, canvasDpr, this.sliverHovered);
    this.sliverTexture.needsUpdate = true;

    const decalGeo = new THREE.ShapeGeometry(shape, 6);
    const pos = decalGeo.attributes.position;
    const uv = decalGeo.attributes.uv;
    const spanX = Math.max(1, bounds.boxMaxX - bounds.boxMinX);
    const spanY = Math.max(1, bounds.boxMaxY - bounds.boxMinY);

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + cx;
      const wy = pos.getY(i) + cy;
      const sx = wx + W * 0.5;
      const sy = H * 0.5 - wy;
      uv.setXY(i, (sx - bounds.boxMinX) / spanX, 1 - (sy - bounds.boxMinY) / spanY);
    }
    uv.needsUpdate = true;

    this.sliverGlassMesh.geometry.dispose();
    this.sliverGlassMesh.geometry = extrudeGeo;
    this.sliverDecalMesh.geometry.dispose();
    this.sliverDecalMesh.geometry = decalGeo;
    this.sliverDecalMesh.position.z = depth * 0.5 + bevel + 0.4;

    this.sliverGroup.position.set(cx, cy, 40 * effK);
  }

  private redrawBackSliverTexture(hovered: boolean): void {
    const canvasDpr = Math.max(this.dpr, 1.5);
    drawBackSliverCanvas(
      this.sliverCanvas,
      this.layout.viewportW,
      this.layout.viewportH,
      canvasDpr,
      hovered
    );
    this.sliverTexture.needsUpdate = true;
  }

  private redrawAllCanvases(): void {
    const canvasDpr = Math.max(this.dpr, 1.5);
    drawPanelCanvas(this.panelCanvas, this.layout, canvasDpr, this.hoveredDomTarget);
    this.panelTexture.needsUpdate = true;
    drawNavCanvas(this.navCanvas, this.layout, canvasDpr, this.hoveredDomTarget);
    this.navTexture.needsUpdate = true;
    this.redrawBackSliverTexture(this.sliverHovered);
  }

  private bindEvents(): void {
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerleave', this.handlePointerLeave);
    window.addEventListener('mouseout', this.handleWindowMouseOut);
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handleCanvasClick);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const w = this.layout.viewportW;
    const h = this.layout.viewportH;
    this.pointerInside = true;
    this.pointerScreen.set(e.clientX, e.clientY);
    this.pointerNdc.set((e.clientX / w) * 2 - 1, -(e.clientY / h) * 2 + 1);

    // Compute normalized panel coordinates for cursor push
    const panelLeft = (w - this.layout.panelWidth) * 0.5;
    const panelTop =
      (h - this.layout.blockHeight) * 0.5 + this.layout.navHeight + this.layout.navGap;
    const u = (e.clientX - panelLeft) / this.layout.panelWidth;
    const v = (e.clientY - panelTop) / this.layout.panelHeight;
    if (u >= -0.25 && u <= 1.25 && v >= -0.25 && v <= 1.25) {
      this.pointerNormPanel = { x: clamp(u, 0, 1), y: clamp(v, 0, 1) };
    } else {
      this.pointerNormPanel = null;
    }
  };

  private handlePointerLeave = (): void => {
    this.pointerInside = false;
    this.pointerNormPanel = null;
    this.hoveredPieceId = null;
  };

  private handleWindowMouseOut = (e: MouseEvent): void => {
    if (!e.relatedTarget) {
      this.pointerInside = false;
      this.pointerNormPanel = null;
      this.hoveredPieceId = null;
    }
  };

  private handleCanvasClick = (e: PointerEvent): void => {
    if (this.phase === 'definitions' || (this.phase === 'shattering' && this.phaseTime > 0.35)) {
      _ndc.set(
        (e.clientX / this.layout.viewportW) * 2 - 1,
        -(e.clientY / this.layout.viewportH) * 2 + 1
      );
      _raycaster.setFromCamera(_ndc, this.camera);
      const hits = _raycaster.intersectObject(this.sliverGlassMesh, false);
      if (hits.length > 0) {
        this.callbacks.onBackClick?.();
      }
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.layout = computeLayout(w, h);
    this.dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    this.sharedGlowUniforms.uScaleS.value = this.layout.scaleS;

    this.camera.aspect = w / h;
    this.camera.position.z = this.layout.cameraZ;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h);
    this.keyLight.position.set(-w * 0.55, h * 0.72, this.layout.cameraZ * 0.75);

    this.buildPieces();
    this.rebuildBackSliverGeometry();

    // Recreate CanvasTextures when canvas dimensions change so WebGL never overflows sub-texture uploads
    const canvasDpr = Math.max(this.dpr, 1.5);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    drawPanelCanvas(this.panelCanvas, this.layout, canvasDpr, this.hoveredDomTarget);
    this.panelTexture.dispose();
    this.panelTexture = new THREE.CanvasTexture(this.panelCanvas);
    this.panelTexture.colorSpace = THREE.SRGBColorSpace;
    this.panelTexture.anisotropy = maxAniso;
    this.panelDecalMat.map = this.panelTexture;
    this.panelDecalMat.needsUpdate = true;

    drawNavCanvas(this.navCanvas, this.layout, canvasDpr, this.hoveredDomTarget);
    this.navTexture.dispose();
    this.navTexture = new THREE.CanvasTexture(this.navCanvas);
    this.navTexture.colorSpace = THREE.SRGBColorSpace;
    this.navTexture.anisotropy = maxAniso;
    this.navDecalMat.map = this.navTexture;
    this.navDecalMat.needsUpdate = true;

    this.sliverTexture.dispose();
    this.sliverTexture = new THREE.CanvasTexture(this.sliverCanvas);
    this.sliverTexture.colorSpace = THREE.SRGBColorSpace;
    this.sliverTexture.anisotropy = maxAniso;
    this.sliverDecalMat.map = this.sliverTexture;
    this.sliverDecalMat.needsUpdate = true;

    this.updateOverlayHomography();
  };

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(() => {
              this.tick();
            }, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
      } else {
        this.frameId = window.setTimeout(() => this.tick(), 80);
      }
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = clamp((now - this.lastTickTime) / 1000, 0.001, 0.25);
    this.lastTickTime = now;
    this.elapsedTime += dt;

    // 1. Update pointer glow alpha & push strength
    const alphaTarget =
      this.pointerInside && (this.phase === 'idle' || this.phase === 'entering' || this.phase === 'reassembling')
        ? 1
        : 0;
    const alphaLerp = 1 - Math.exp(-dt * 8);
    this.pointerAlpha = lerp(this.pointerAlpha, alphaTarget, alphaLerp);
    this.pointerStrength = lerp(
      this.pointerStrength,
      this.pointerInside && this.pointerNormPanel ? 1 : 0,
      1 - Math.exp(-dt * 6)
    );
    this.sharedGlowUniforms.uPointerAlpha.value = this.pointerAlpha;

    // Update world pointer coordinate on the tilted plane
    if (this.pointerInside) {
      _raycaster.setFromCamera(this.pointerNdc, this.camera);
      _v3a.set(0, 0, 1).applyEuler(this.blockGroup.rotation).normalize();
      _plane.setFromNormalAndCoplanarPoint(_v3a, _v3b.set(0, 0, 0));
      if (_raycaster.ray.intersectPlane(_plane, _intersectPt)) {
        this.sharedGlowUniforms.uPointerWorld.value.copy(_intersectPt);
      }
    }

    // 2. Global tilt (0.3s exponential)
    const tiltTargetY = (this.pointerInside ? this.pointerNdc.x * 7 : 0) * DEG2RAD - 1.2 * DEG2RAD;
    const tiltTargetX = (this.pointerInside ? -this.pointerNdc.y * 5.5 : 0) * DEG2RAD + 0.8 * DEG2RAD;
    const tiltAlpha = 1 - Math.exp(-dt / 0.3);
    this.globalTiltX = lerp(this.globalTiltX, tiltTargetX, tiltAlpha);
    this.globalTiltY = lerp(this.globalTiltY, tiltTargetY, tiltAlpha);
    this.blockGroup.rotation.set(this.globalTiltX, this.globalTiltY, 0);
    this.blockGroup.updateMatrixWorld(true);

    // 3. Rebuild live cut pattern at ~45x/s during hero phases
    const heroActive =
      this.phase === 'entering' || this.phase === 'idle' || this.phase === 'reassembling';
    if (heroActive && (this.lastCutRebuildTime < 0 || now - this.lastCutRebuildTime >= 1000 / 45)) {
      this.lastCutRebuildTime = now;
      this.rebuildLiveCuts();
    }

    // 4. Raycast hovered shard (when idle)
    let hitPointLocal: THREE.Vector3 | null = null;
    if (this.phase === 'idle' && this.pointerInside) {
      _raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = _raycaster.intersectObjects(this.raycastTargets, false);
      if (hits.length > 0) {
        const obj = hits[0].object;
        this.hoveredPieceId = obj.userData.pieceId as PieceRuntime['id'];
        hitPointLocal = hits[0].point.clone();
        const piece = this.pieces.find((p) => p.id === this.hoveredPieceId);
        if (piece) {
          piece.group.worldToLocal(hitPointLocal);
        }
      } else {
        this.hoveredPieceId = null;
      }
    } else {
      this.hoveredPieceId = null;
    }

    // 5. Phase progression & definitions fade
    if (this.phase === 'entering') {
      this.phaseTime += dt;
      if (this.phaseTime >= 0.72 + 5 * 0.03 + 0.05) {
        this.phase = 'idle';
        this.callbacks.onPhaseChange?.('idle');
      }
    } else if (this.phase === 'shattering') {
      this.phaseTime += dt;
      const defOpacity = clamp((this.phaseTime - 0.28) / 0.4, 0, 1);
      if (Math.abs(defOpacity - this.lastDefOpacity) > 0.002) {
        this.lastDefOpacity = defOpacity;
        this.callbacks.onDefinitionsOpacity?.(defOpacity);
      }
      if (this.phaseTime >= 0.72 + 5 * 0.03 + 0.05) {
        this.phase = 'definitions';
        this.callbacks.onPhaseChange?.('definitions');
      }
    } else if (this.phase === 'reassembling') {
      this.phaseTime += dt;
      const defOpacity = clamp(1 - this.phaseTime / 0.25, 0, 1);
      if (Math.abs(defOpacity - this.lastDefOpacity) > 0.002) {
        this.lastDefOpacity = defOpacity;
        this.callbacks.onDefinitionsOpacity?.(defOpacity);
      }
      if (this.phaseTime >= 0.72 + 5 * 0.03 + 0.05) {
        this.phase = 'idle';
        this.callbacks.onPhaseChange?.('idle');
      }
    }

    // 6. Animate all 6 pieces (hover spring + shatter/reassemble flight)
    const S = this.layout.scaleS;
    for (const p of this.pieces) {
      const isHovered = p.id === this.hoveredPieceId;
      const targetLift = isHovered ? (p.id === 'nav' ? 32 * S : 50 * S) : 0;

      let targetTipX = 0;
      let targetTipY = 0;
      if (isHovered && hitPointLocal) {
        const nx = clamp(hitPointLocal.x / Math.max(1, p.halfW), -1, 1);
        const ny = clamp(hitPointLocal.y / Math.max(1, p.halfH), -1, 1);
        targetTipY = nx * 0.24;
        targetTipX = -ny * 0.24;
      }

      p.liftSpring = stepSpring(p.liftSpring, targetLift, dt, 170, 19);
      p.tipXSpring = stepSpring(p.tipXSpring, targetTipX, dt, 170, 19);
      p.tipYSpring = stepSpring(p.tipYSpring, targetTipY, dt, 170, 19);

      p.hoverFactor = lerp(p.hoverFactor, isHovered ? 1 : 0, 1 - Math.exp(-dt * 12));
      p.glassMat.iridescence = lerp(0.55, 1.0, p.hoverFactor);
      p.glassMat.envMapIntensity = lerp(1.0, 1.9, p.hoverFactor);

      // Flight progress pFlight (0 = assembled, 1 = flown off)
      let pFlight = 0;
      if (this.phase === 'entering' || this.phase === 'reassembling') {
        const u = clamp((this.phaseTime - p.flight.delay) / 0.72, 0, 1);
        pFlight = 1 - easeOutBack(u);
      } else if (this.phase === 'shattering') {
        const u = clamp((this.phaseTime - p.flight.delay) / 0.72, 0, 1);
        pFlight = easeInCubic(u);
      } else if (this.phase === 'definitions') {
        pFlight = 1;
      }

      const offX = p.flight.velX * pFlight;
      const offY = p.flight.velY * pFlight - p.flight.gravity * pFlight * pFlight;
      const offZ = p.flight.velZ * pFlight;

      p.group.visible = pFlight < 0.995;
      p.group.position.set(
        p.basePos.x + offX,
        p.basePos.y + offY,
        p.basePos.z + p.liftSpring.value + offZ
      );

      if (Math.abs(pFlight) > 1e-4) {
        _quat.setFromAxisAngle(p.flight.tumbleAxis, pFlight * p.flight.tumbleAngle);
        p.group.quaternion.copy(_quat);
      } else {
        p.group.rotation.set(p.tipXSpring.value, p.tipYSpring.value, 0);
      }
    }

    // 7. Animate "← Back" sliver
    const sliverActive = this.phase === 'shattering' || this.phase === 'definitions' || this.phase === 'reassembling';
    if (sliverActive) {
      let targetScale = 0.001;
      if (this.phase === 'shattering') {
        const u = clamp((this.phaseTime - 0.3) / 0.38, 0, 1);
        targetScale = Math.max(0.001, easeOutBack(u));
      } else if (this.phase === 'definitions') {
        targetScale = 1;
      } else if (this.phase === 'reassembling') {
        const u = clamp(this.phaseTime / 0.25, 0, 1);
        targetScale = Math.max(0.001, 1 - easeInCubic(u));
      }

      this.sliverScale = targetScale;
      this.sliverGroup.visible = this.sliverScale > 0.02;
      this.sliverGroup.scale.setScalar(this.sliverScale);

      // Hover raycast on sliver
      let hovered = false;
      let localHoverX = 0;
      let localHoverY = 0;
      if (this.phase === 'definitions' && this.pointerInside) {
        _raycaster.setFromCamera(this.pointerNdc, this.camera);
        const hits = _raycaster.intersectObject(this.sliverGlassMesh, false);
        if (hits.length > 0) {
          hovered = true;
          const pt = hits[0].point.clone();
          this.sliverGroup.worldToLocal(pt);
          localHoverX = clamp(pt.x / 70, -1, 1);
          localHoverY = clamp(pt.y / 40, -1, 1);
        }
      }
      if (hovered !== this.sliverHovered) {
        this.sliverHovered = hovered;
        this.redrawBackSliverTexture(hovered);
        this.renderer.domElement.style.cursor = hovered ? 'pointer' : 'default';
      }

      const wobbleX = Math.sin(this.elapsedTime * Math.PI * 2 * 0.95) * 0.035;
      const wobbleY = Math.cos(this.elapsedTime * Math.PI * 2 * 0.78) * 0.032;
      const tipTargetX = hovered ? -localHoverY * 0.14 : 0;
      const tipTargetY = hovered ? localHoverX * 0.14 : 0;
      const tipAlpha = 1 - Math.exp(-dt * 12);
      this.sliverTipX = lerp(this.sliverTipX, tipTargetX, tipAlpha);
      this.sliverTipY = lerp(this.sliverTipY, tipTargetY, tipAlpha);

      this.sliverGroup.rotation.set(
        0.08 + wobbleX + this.sliverTipX,
        -0.16 + wobbleY + this.sliverTipY,
        0
      );

      // Update accessible Back button overlay bounds
      const sx = this.sliverCenter.x + this.layout.viewportW * 0.5;
      const sy = this.layout.viewportH * 0.5 - this.sliverCenter.y;
      this.callbacks.onBackSliverScreenBounds?.({
        cx: sx,
        cy: sy,
        w: Math.max(96, this.layout.viewportW * 0.12),
        h: Math.max(48, this.layout.viewportH * 0.08),
        visible: this.phase === 'definitions',
      });
    } else {
      this.sliverGroup.visible = false;
      this.renderer.domElement.style.cursor = 'default';
      this.callbacks.onBackSliverScreenBounds?.({
        cx: 0,
        cy: 0,
        w: 0,
        h: 0,
        visible: false,
      });
    }

    // 8. Sync transparent DOM homography overlay
    this.updateOverlayHomography();

    // 9. Render frame
    this.renderer.render(this.scene, this.camera);

    this.scheduleNextTick();
  }

  private projectBlockCorner(x: number, y: number, z: number): Vec2 {
    _v3a.set(x, y, z).applyMatrix4(this.blockGroup.matrixWorld).project(this.camera);
    return {
      x: (_v3a.x * 0.5 + 0.5) * this.layout.viewportW,
      y: (-_v3a.y * 0.5 + 0.5) * this.layout.viewportH,
    };
  }

  private updateOverlayHomography(): void {
    const { blockWidth, navHeight, panelWidth, panelHeight, navCenterY, panelCenterY } =
      this.layout;
    const gs = this.getGlassDetailScale();
    const topZ = (13 * 0.5 + 2.6) * gs + 0.4;

    this.blockGroup.updateMatrixWorld(true);

    if (this.navOverlayEl) {
      const hw = blockWidth * 0.5;
      const hh = navHeight * 0.5;
      const corners: [Vec2, Vec2, Vec2, Vec2] = [
        this.projectBlockCorner(-hw, navCenterY + hh, topZ),
        this.projectBlockCorner(hw, navCenterY + hh, topZ),
        this.projectBlockCorner(hw, navCenterY - hh, topZ),
        this.projectBlockCorner(-hw, navCenterY - hh, topZ),
      ];
      this.navOverlayEl.style.width = `${blockWidth}px`;
      this.navOverlayEl.style.height = `${navHeight}px`;
      this.navOverlayEl.style.transform = computeHomographyMatrix3d(
        blockWidth,
        navHeight,
        corners
      );
    }

    if (this.panelOverlayEl) {
      const hw = panelWidth * 0.5;
      const hh = panelHeight * 0.5;
      const corners: [Vec2, Vec2, Vec2, Vec2] = [
        this.projectBlockCorner(-hw, panelCenterY + hh, topZ),
        this.projectBlockCorner(hw, panelCenterY + hh, topZ),
        this.projectBlockCorner(hw, panelCenterY - hh, topZ),
        this.projectBlockCorner(-hw, panelCenterY - hh, topZ),
      ];
      this.panelOverlayEl.style.width = `${panelWidth}px`;
      this.panelOverlayEl.style.height = `${panelHeight}px`;
      this.panelOverlayEl.style.transform = computeHomographyMatrix3d(
        panelWidth,
        panelHeight,
        corners
      );
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerleave', this.handlePointerLeave);
    window.removeEventListener('mouseout', this.handleWindowMouseOut);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleCanvasClick);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    for (const p of this.pieces) {
      p.glassMesh.geometry.dispose();
      p.decalMesh.geometry.dispose();
      p.glassMat.dispose();
    }
    this.sliverGlassMesh.geometry.dispose();
    this.sliverDecalMesh.geometry.dispose();
    this.sliverGlassMat.dispose();

    this.panelTexture.dispose();
    this.navTexture.dispose();
    this.sliverTexture.dispose();
    this.panelDecalMat.dispose();
    this.navDecalMat.dispose();
    this.sliverDecalMat.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
