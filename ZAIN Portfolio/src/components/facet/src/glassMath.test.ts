import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyHomography,
  buildCellPolygons,
  computeCameraZ,
  computeLayout,
  easeInCubic,
  easeOutBack,
  insetPolygonCCW,
  polygonSignedArea,
  solveHomographyCoeffs,
  stepSpring,
} from './glassMath';

test('computeLayout produces expected desktop proportions and camera distance', () => {
  const m = computeLayout(1440, 960);
  assert.equal(m.isPhone, false);
  assert.equal(m.isPortrait, false);
  // Side margins 2.75% each => 94.5% width
  assert.ok(Math.abs(m.blockWidth - 1440 * 0.945) < 1e-6);
  // Top/bottom margins 4.25% each => 91.5% height
  assert.ok(Math.abs(m.blockHeight - 960 * 0.915) < 1e-6);
  assert.ok(Math.abs(m.scaleS - m.blockWidth / 1730) < 1e-6);
  assert.equal(m.navGap, 14);
  assert.ok(Math.abs(m.navHeight - m.blockHeight * 0.108) < 1e-6);
  assert.ok(Math.abs(m.navHeight + m.navGap + m.panelHeight - m.blockHeight) < 1e-6);

  // At z = 0, visible vertical span at fov 30° must equal viewportH
  const camZ = computeCameraZ(960, 30);
  const visibleHeight = 2 * camZ * Math.tan((15 * Math.PI) / 180);
  assert.ok(Math.abs(visibleHeight - 960) < 1e-6);
});

test('computeLayout uses 8px margins on phone and flags portrait orientation', () => {
  const m = computeLayout(390, 844);
  assert.equal(m.isPhone, true);
  assert.equal(m.isPortrait, true);
  assert.equal(m.blockWidth, 390 - 16);
  assert.equal(m.blockHeight, 844 - 16);
});

test('buildCellPolygons tiles panel area cleanly with CCW non-overlapping cells', () => {
  const W = 1280;
  const H = 680;
  const cells = buildCellPolygons(W, H, 5.5, 0, null, 0, false, false);
  assert.equal(cells.length, 5);
  assert.deepEqual(
    cells.map((c) => c.id),
    ['A', 'B', 'C', 'D', 'E']
  );

  // Total area of raw cells equals W * H
  const totalArea = cells.reduce((sum, c) => sum + polygonSignedArea(c.points), 0);
  assert.ok(Math.abs(totalArea - W * H) < 1e-3, `Expected ${W * H}, got ${totalArea}`);

  // All inset polygons remain CCW with positive area smaller than raw
  for (const c of cells) {
    const rawArea = polygonSignedArea(c.points);
    const insetArea = polygonSignedArea(c.insetPoints);
    assert.ok(insetArea > 0 && insetArea < rawArea);
  }
});

test('buildCellPolygons transposes hero cell A to the top in portrait mode', () => {
  const cells = buildCellPolygons(358, 700, 2, 0, null, 0, true, false);
  const hero = cells[0];
  const cellE = cells[4];
  assert.equal(hero.id, 'A');
  assert.equal(cellE.id, 'E');
  // In +Y up coordinates, hero centroid should be above cell E centroid
  assert.ok(hero.centroid.y > cellE.centroid.y);
});

test('insetPolygonCCW shrinks a square by exact margin on all sides', () => {
  const square = [
    { x: -100, y: -100 },
    { x: 100, y: -100 },
    { x: 100, y: 100 },
    { x: -100, y: 100 },
  ];
  const inset = insetPolygonCCW(square, 10);
  for (const p of inset) {
    assert.ok(Math.abs(Math.abs(p.x) - 90) < 1e-6);
    assert.ok(Math.abs(Math.abs(p.y) - 90) < 1e-6);
  }
});

test('solveHomographyCoeffs maps all four corners accurately', () => {
  const W = 1280;
  const H = 700;
  const dst: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }] = [
    { x: 112, y: 84 },
    { x: 1356, y: 102 },
    { x: 1320, y: 810 },
    { x: 96, y: 785 },
  ];
  const coeffs = solveHomographyCoeffs(W, H, dst);
  const srcCorners = [
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: H },
    { x: 0, y: H },
  ];
  for (let i = 0; i < 4; i++) {
    const mapped = applyHomography(coeffs, srcCorners[i].x, srcCorners[i].y);
    assert.ok(Math.abs(mapped.x - dst[i].x) < 1e-5);
    assert.ok(Math.abs(mapped.y - dst[i].y) < 1e-5);
  }
});

test('stepSpring converges smoothly toward target without divergence', () => {
  let state = { value: 0, velocity: 0 };
  for (let i = 0; i < 120; i++) {
    state = stepSpring(state, 50, 1 / 60, 170, 19);
  }
  assert.ok(Math.abs(state.value - 50) < 0.05);
  assert.ok(Math.abs(state.velocity) < 0.1);
});

test('shatter and reassemble easings hit exact endpoints and easeOutBack overshoots', () => {
  assert.equal(easeInCubic(0), 0);
  assert.equal(easeInCubic(1), 1);
  assert.equal(easeOutBack(0), 0);
  assert.ok(Math.abs(easeOutBack(1) - 1) < 1e-9);
  assert.ok(easeOutBack(0.65) > 1);
});
