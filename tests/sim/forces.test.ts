import { describe, test, expect } from 'vitest';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { createScene, paintRect, MaterialCode, siteMaterial } from '../../src/sim/scene.js';
import { Electrons, Nuclei } from '../../src/sim/particles.js';
import {
  borisPush,
  coreInteraction,
  crossMaterialBoundary,
  WALL_RESTITUTION,
  WALL_TANGENT_TRANSFER,
  PHONON_KNEE_SPEED,
  PHONON_DRAG_RATE,
  BOUNDARY_CORE_SCALE,
  phononDragForce,
  boundaryCoreForce,
  transitionDelta,
  fermiDegeneracyForce,
  MAX_FERMI_FORCE,
} from '../../src/sim/forces.js';
import { FieldGrid } from '../../src/sim/field.js';

describe('Particle storage, Boris pusher, core interaction, and material boundaries', () => {
  // 1. Boris pusher tests
  test('Boris gyration preserves speed and period', () => {
    const v = { x: 1, y: 0 };
    const dt = 0.01;
    const steps = Math.round((2 * Math.PI) / dt);
    for (let n = 0; n < steps; n++) {
      borisPush(v, 0, 0, 1, -1, dt);
    }
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1, 12);
    expect(v.x).toBeCloseTo(1, 2);
    expect(Math.abs(v.y)).toBeLessThan(0.01);
  });

  test('E×B drift', () => {
    // uniform Ex=0.1, Bz=1, q/m=-1: average velocity → (E×B)/B² = (0, -0.1)
    const v = { x: 0, y: 0 };
    let sy = 0;
    const n = 20000;
    for (let k = 0; k < n; k++) {
      borisPush(v, 0.1, 0, 1, -1, 0.01);
      sy += v.y;
    }
    expect(sy / n).toBeCloseTo(-0.1, 2);
  });

  test('Boris pure E acceleration with zero B field', () => {
    const v = { x: 1.0, y: -0.5 };
    const dt = 0.05;
    const qm = -2.0;
    borisPush(v, 2.0, 3.0, 0, qm, dt);
    // dv = qm * E * dt
    expect(v.x).toBeCloseTo(1.0 + qm * 2.0 * dt, 12);
    expect(v.y).toBeCloseTo(-0.5 + qm * 3.0 * dt, 12);
  });

  // 2. Core interaction tests
  test('full core repulsion pushes electron away, Newton 3', () => {
    const nu = new Nuclei(1);
    nu.add(0, 0, 1, 200, 10);
    const f = { x: 0, y: 0 };
    const fn = { x: 0, y: 0 };
    const U = coreInteraction(0.5 + 0.3, 0.5, nu, 0, DEFAULT_WORLD, f, fn);
    const expectedU = 2.0 * Math.exp(-1);
    const expectedF = (2 * 2.0 * 0.3 / 0.09) * Math.exp(-1); // 2U₀r/σ²·e^{−r²/σ²}
    expect(U).toBeCloseTo(expectedU, 12);
    expect(f.x).toBeCloseTo(expectedF, 10);
    expect(f.y).toBeCloseTo(0, 12);
    // Newton 3: force on nucleus is opposite to force on electron
    expect(fn.x).toBeCloseTo(-expectedF, 10);
    expect(fn.y).toBeCloseTo(0, 12);
  });

  test('displacementOnly: nucleus at rest exerts no force', () => {
    const nu = new Nuclei(1);
    nu.add(0, 0, 1, 200, 10);
    const f = { x: 0, y: 0 };
    const fn = { x: 0, y: 0 };
    const U = coreInteraction(
      0.7,
      0.6,
      nu,
      0,
      { ...DEFAULT_WORLD, latticeScattering: 'displacementOnly' },
      f,
      fn,
    );
    expect(f.x).toBe(0);
    expect(f.y).toBe(0);
    expect(U).toBe(0);
    const expectedFnX = -(2 * 2.0 / 0.09) * 0.2 * Math.exp(-0.05 / 0.09);
    const expectedFnY = -(2 * 2.0 / 0.09) * 0.1 * Math.exp(-0.05 / 0.09);
    expect(fn.x).toBeCloseTo(expectedFnX, 10);
    expect(fn.y).toBeCloseTo(expectedFnY, 10);
  });

  test('displacementOnly: displaced nucleus exerts non-zero force with nucleus force from R term only', () => {
    const nu = new Nuclei(1);
    nu.add(0, 0, 1, 200, 10); // site centre is (0.5, 0.5)
    // Displace nucleus slightly from rest position
    nu.x[0] = 0.52;
    nu.y[0] = 0.5;
    const f = { x: 0, y: 0 };
    const fn = { x: 0, y: 0 };
    const U = coreInteraction(
      0.8,
      0.5,
      nu,
      0,
      { ...DEFAULT_WORLD, latticeScattering: 'displacementOnly' },
      f,
      fn,
    );

    // rR = 0.8 - 0.52 = 0.28, rS = 0.8 - 0.5 = 0.3
    const sigma2 = 0.09;
    const U0 = 2.0;
    const UR = U0 * Math.exp(-(0.28 * 0.28) / sigma2);
    const US = U0 * Math.exp(-(0.3 * 0.3) / sigma2);
    expect(U).toBeCloseTo(UR - US, 12);

    const fxR = (2 * U0 / sigma2) * 0.28 * Math.exp(-(0.28 * 0.28) / sigma2);
    const fxS = (2 * U0 / sigma2) * 0.30 * Math.exp(-(0.30 * 0.30) / sigma2);
    expect(f.x).toBeCloseTo(fxR - fxS, 10);
    expect(f.y).toBeCloseTo(0, 12);

    // Nucleus force is strictly negative of R term only!
    expect(fn.x).toBeCloseTo(-fxR, 10);
    expect(fn.y).toBeCloseTo(0, 12);
  });

  // 3. Material boundaries
  test('barrier reflects slow, transmits fast, energy conserved', () => {
    const s = createScene(4, 1, 1);
    paintRect(s, 0, 0, 2, 1, MaterialCode.Metal); // x≥2 vacuum (offset 6)
    const slow = { x: 2.05, y: 0.5, vx: 3, vy: 0.4 };
    crossMaterialBoundary(s, 1.98, 0.5, slow, 1);
    expect(slow.vx).toBe(-3);
    expect(slow.x).toBeLessThan(2);
    expect(slow.y).toBe(0.5);
    expect(slow.vy).toBe(0.4);

    const fast = { x: 2.05, y: 0.5, vx: 4, vy: 0 };
    crossMaterialBoundary(s, 1.95, 0.5, fast, 1);
    expect(fast.vx).toBeCloseTo(2, 12); // sqrt(16 − 12)
    expect(fast.x).toBe(2.05);
    expect(fast.y).toBe(0.5);
    expect(fast.vy).toBe(0);
  });

  test('barrier acceleration when dropping into lower offset (vacuum to metal)', () => {
    const s = createScene(4, 1, 1);
    paintRect(s, 0, 0, 2, 1, MaterialCode.Metal); // [0,2) metal (offset 0), [2,4) vacuum (offset 6)
    // Moving from xOld=2.02 (vacuum, offset 6) to x=1.95 (metal, offset 0) with vx = -2
    // Delta = 0 - 6 = -6. 0.5 * m * vn^2 = 2 > -6, transmits and accelerates!
    // vn' = sign(-2) * sqrt((-2)^2 - 2 * (-6) / 1) = -sqrt(4 + 12) = -4
    const p = { x: 1.95, y: 0.5, vx: -2, vy: 1 };
    crossMaterialBoundary(s, 2.02, 0.5, p, 1);
    expect(p.vx).toBeCloseTo(-4, 12);
    expect(p.x).toBe(1.95);
    expect(p.vy).toBe(1);
  });

  test('domain boundary always reflects regardless of velocity', () => {
    const s = createScene(4, 4, 1);
    paintRect(s, 0, 0, 4, 4, MaterialCode.Metal); // offset 0 everywhere
    // Fast particle moving past left domain boundary (x < 0)
    const pLeft = { x: -0.05, y: 2.0, vx: -100, vy: 0 };
    crossMaterialBoundary(s, 0.05, 2.0, pLeft, 1);
    expect(pLeft.vx).toBe(100);
    expect(pLeft.x).toBeCloseTo(0.05, 12);

    // Fast particle moving past right domain boundary (x >= 4)
    const pRight = { x: 4.08, y: 2.0, vx: 50, vy: 2 };
    crossMaterialBoundary(s, 3.95, 2.0, pRight, 1);
    expect(pRight.vx).toBe(-50);
    expect(pRight.x).toBeCloseTo(3.92, 12);

    // Fast particle moving past bottom domain boundary (y < 0)
    const pBottom = { x: 2.0, y: -0.1, vx: 0, vy: -30 };
    crossMaterialBoundary(s, 2.0, 0.1, pBottom, 1);
    expect(pBottom.vy).toBe(30);
    expect(pBottom.y).toBeCloseTo(0.1, 12);

    // Fast particle moving past top domain boundary (y >= 4)
    const pTop = { x: 2.0, y: 4.05, vx: 0, vy: 20 };
    crossMaterialBoundary(s, 2.0, 3.95, pTop, 1);
    expect(pTop.vy).toBe(-20);
    expect(pTop.y).toBeCloseTo(3.95, 12);
  });

  test('no reflection or deceleration when moving within the same material', () => {
    const s = createScene(4, 4, 1);
    paintRect(s, 0, 0, 4, 4, MaterialCode.Metal);
    const p = { x: 1.5, y: 0.5, vx: 2, vy: 1 };
    crossMaterialBoundary(s, 0.8, 0.5, p, 1);
    // Crossed site boundary from site (0, 0) to site (1, 0), both metal (offset 0)
    expect(p.vx).toBe(2);
    expect(p.vy).toBe(1);
    expect(p.x).toBe(1.5);
    expect(p.y).toBe(0.5);
  });

  test('exact integer boundary reflection clamps particle strictly inside source cell', () => {
    const s = createScene(4, 4, 1);
    paintRect(s, 1, 1, 2, 2, MaterialCode.Metal); // only cell (1,1) is Metal; neighbors are Vacuum
    // Particle steps from (1.95, 1.5) to exact edge x = 2.0
    const p = { x: 2.0, y: 1.5, vx: 2.0, vy: 0 };
    crossMaterialBoundary(s, 1.95, 1.5, p, 1);
    expect(p.vx).toBe(-2.0);
    expect(Math.floor(p.x)).toBe(1);
    expect(p.x).toBeLessThan(2.0);
  });

  test('diagonal outer and inner corner crossings into Vacuum never leak particles out of Metal', () => {
    const s = createScene(6, 6, 1);
    // L-shaped wire: (2,2), (3,2), (2,3) are Metal; (3,3) is Vacuum (inner corner)
    paintRect(s, 2, 2, 4, 3, MaterialCode.Metal);
    paintRect(s, 2, 3, 3, 4, MaterialCode.Metal);

    // Diagonal step into inner corner (3,3) landing on exact edges
    const pInner = { x: 3.0, y: 3.0, vx: 1.5, vy: 1.5 };
    crossMaterialBoundary(s, 2.95, 2.95, pInner, 1);
    expect(siteMaterial(s, Math.floor(pInner.x), Math.floor(pInner.y))).toBe(MaterialCode.Metal);

    // Diagonal step across outer corner (1,1) which is Vacuum
    const pOuter = { x: 1.98, y: 1.98, vx: -1.5, vy: -1.5 };
    crossMaterialBoundary(s, 2.02, 2.02, pOuter, 1);
    expect(siteMaterial(s, Math.floor(pOuter.x), Math.floor(pOuter.y))).toBe(MaterialCode.Metal);
  });

  // 4. Electrons and Nuclei storage tests
  test('Electrons storage initialization and dynamic growth', () => {
    const e = new Electrons(2);
    expect(e.count).toBe(0);
    expect(e.x.length).toBe(2);

    const idx0 = e.add(1.2, 3.4, 0.1, -0.2);
    expect(idx0).toBe(0);
    expect(e.count).toBe(1);
    expect(e.x[0]).toBe(1.2);
    expect(e.y[0]).toBe(3.4);
    expect(e.vx[0]).toBe(0.1);
    expect(e.vy[0]).toBe(-0.2);
    expect(e.bound[0]).toBe(0);
    expect(e.slot[0]).toBe(-1);

    const idx1 = e.add(5.6, 7.8, -0.3, 0.4);
    expect(idx1).toBe(1);
    expect(e.count).toBe(2);

    // Exceed capacity: should automatically resize
    const idx2 = e.add(9.0, 1.1, 0.5, 0.6);
    expect(idx2).toBe(2);
    expect(e.count).toBe(3);
    expect(e.x.length).toBeGreaterThanOrEqual(3);
    expect(e.x[2]).toBe(9.0);
    expect(e.x[0]).toBe(1.2); // preserved
  });

  test('Nuclei storage initialization and rest position at site centre', () => {
    const nu = new Nuclei(2);
    expect(nu.count).toBe(0);

    // Site (2, 3) in scene with width 10
    const idx0 = nu.add(2, 3, 1, 200, 10);
    expect(idx0).toBe(0);
    expect(nu.count).toBe(1);
    expect(nu.siteX[0]).toBe(2.5);
    expect(nu.siteY[0]).toBe(3.5);
    expect(nu.x[0]).toBe(2.5);
    expect(nu.y[0]).toBe(3.5);
    expect(nu.vx[0]).toBe(0);
    expect(nu.vy[0]).toBe(0);
    expect(nu.charge[0]).toBe(1);
    expect(nu.mass[0]).toBe(200);
    expect(nu.site[0]).toBe(3 * 10 + 2); // 32

    // Exceed capacity
    nu.add(0, 0, 4, 200, 10);
    nu.add(1, 1, 4, 200, 10);
    expect(nu.count).toBe(3);
    expect(nu.x.length).toBeGreaterThanOrEqual(3);
    expect(nu.siteX[0]).toBe(2.5); // preserved
    expect(nu.site[2]).toBe(1 * 10 + 1); // 11
  });

  // 5. Damped wall reflection & phonon drag force tests
  test('wave-damping constants match calibrated values', () => {
    expect(WALL_RESTITUTION).toBe(0.55);
    expect(WALL_TANGENT_TRANSFER).toBe(0.15);
    expect(PHONON_KNEE_SPEED).toBe(0.95);
    expect(PHONON_DRAG_RATE).toBe(1.4);
    expect(BOUNDARY_CORE_SCALE).toBe(0.5);
  });

  test('boundaryCoreForce exerts repulsive inward force from neighbor barrier site', () => {
    const outForce = { x: 0, y: 0 };
    const w = { ...DEFAULT_WORLD, coreRepulsion: 0.45, coreRadius: 0.5 };
    // Electron at (5.8, 5.5) next to barrier cell at (6, 5)
    boundaryCoreForce(5.8, 5.5, 6, 5, w, outForce);
    expect(outForce.x).toBeLessThan(0);
    expect(outForce.y).toBe(0);

    // Barrier cell center is (6.5, 5.5). dx = -0.7, dy = 0.
    // U0 = 0.45 * 0.5 = 0.225. invSigma2 = 1 / 0.25 = 4.
    // r2 = 0.49. coef = 2 * 0.225 * 4 * exp(-0.49 * 4) = 1.8 * exp(-1.96).
    const expectedFx = 1.8 * Math.exp(-1.96) * -0.7;
    expect(outForce.x).toBeCloseTo(expectedFx, 10);

    // Inactive if coreRepulsion is 0 or coreRadius is 0
    boundaryCoreForce(5.8, 5.5, 6, 5, { ...w, coreRepulsion: 0 }, outForce);
    expect(outForce.x).toBe(0);
    expect(outForce.y).toBe(0);

    boundaryCoreForce(5.8, 5.5, 6, 5, { ...w, coreRadius: 0 }, outForce);
    expect(outForce.x).toBe(0);
    expect(outForce.y).toBe(0);
  });

  test('crossMaterialBoundary performs elastic specular reflection even when dampedWall = true', () => {
    const s = createScene(4, 1, 1);
    paintRect(s, 0, 0, 2, 1, MaterialCode.Metal); // x >= 2 is Vacuum (offset 6)

    // Undamped (default dampedWall = false)
    const undamped = { x: 2.05, y: 0.5, vx: 3, vy: 0.4 };
    crossMaterialBoundary(s, 1.98, 0.5, undamped, 1, false);
    expect(undamped.vx).toBe(-3);
    expect(undamped.vy).toBe(0.4);

    // Damped flag passed (dampedWall = true): specular elastic reflection (vn -> -vn, zero tangential change)
    const damped = { x: 2.05, y: 0.5, vx: 3, vy: 0.4 };
    crossMaterialBoundary(s, 1.98, 0.5, damped, 1, true);
    expect(damped.vx).toBe(-3);
    expect(damped.vy).toBe(0.4);
  });

  test('phononDragForce returns zero below PHONON_KNEE_SPEED and opposing drag force above knee', () => {
    const out = { x: 0, y: 0 };
    const me = 1.0;

    // Sub-thermal speed: relative speed <= PHONON_KNEE_SPEED (e.g., 0.8)
    phononDragForce(0.8, 0, 0, 0, me, out);
    expect(out.x).toBe(0);
    expect(out.y).toBe(0);

    // Super-thermal speed: relative speed > PHONON_KNEE_SPEED (e.g., 1.55)
    // excess = 1.55 - 0.95 = 0.60
    // fMag = PHONON_DRAG_RATE * me * excess = 1.4 * 1.0 * 0.60 = 0.84
    // outForce = -fMag * (dv / relSpeed) = -0.84 * (1.55 / 1.55) = -0.84
    phononDragForce(1.55, 0, 0, 0, me, out);
    expect(out.x).toBeCloseTo(-0.84, 12);
    expect(out.y).toBeCloseTo(0, 12);

    // 2D diagonal test with moving nucleus
    phononDragForce(2.0, 2.0, 0.5, 0.5, 2.0, out);
    const dvx = 1.5;
    const dvy = 1.5;
    const relSpeed = Math.hypot(dvx, dvy);
    const excess = relSpeed - PHONON_KNEE_SPEED;
    const fMag = PHONON_DRAG_RATE * 2.0 * excess;
    expect(out.x).toBeCloseTo(-fMag * (dvx / relSpeed), 12);
    expect(out.y).toBeCloseTo(-fMag * (dvy / relSpeed), 12);
  });

  test('open switch boundary reflects electrons entering and leaving, returning +6.0 barrier', () => {
    const s = createScene(4, 3, 1);
    paintRect(s, 1, 1, 2, 2, MaterialCode.Metal);
    paintRect(s, 2, 1, 3, 2, MaterialCode.Switch);
    s.switchOpen = true;

    // 1. Electron in Metal attempting to enter open Switch
    const pEnter = { x: 2.1, y: 1.5, vx: 2.0, vy: 0 };
    crossMaterialBoundary(s, 1.9, 1.5, pEnter, 1, true);
    expect(Math.floor(pEnter.x)).toBe(1);
    expect(pEnter.vx).toBeLessThan(0);

    // 2. Electron inside open Switch attempting to leave into Metal
    const pLeave = { x: 1.9, y: 1.5, vx: -2.0, vy: 0 };
    crossMaterialBoundary(s, 2.1, 1.5, pLeave, 1, true);
    expect(Math.floor(pLeave.x)).toBe(2);
    expect(pLeave.vx).toBeGreaterThan(0);

    // 3. When switch is closed, crossing between Metal and Switch has 0 step
    s.switchOpen = false;
    const pClosed = { x: 2.1, y: 1.5, vx: 2.0, vy: 0 };
    crossMaterialBoundary(s, 1.9, 1.5, pClosed, 1, true);
    expect(Math.floor(pClosed.x)).toBe(2);
    expect(pClosed.vx).toBe(2.0);
  });

  test('open switch boundary reflects electrons entering and leaving when dampedWall = false', () => {
    const s = createScene(4, 3, 1);
    paintRect(s, 1, 1, 2, 2, MaterialCode.Metal);
    paintRect(s, 2, 1, 3, 2, MaterialCode.Switch);
    s.switchOpen = true;

    // 1. Electron in Metal attempting to enter open Switch with dampedWall = false
    const pEnter = { x: 2.1, y: 1.5, vx: 2.0, vy: 0 };
    crossMaterialBoundary(s, 1.9, 1.5, pEnter, 1, false);
    expect(Math.floor(pEnter.x)).toBe(1);
    expect(pEnter.vx).toBeLessThan(0);

    // 2. Electron inside open Switch attempting to leave into Metal with dampedWall = false
    const pLeave = { x: 1.9, y: 1.5, vx: -2.0, vy: 0 };
    crossMaterialBoundary(s, 2.1, 1.5, pLeave, 1, false);
    expect(Math.floor(pLeave.x)).toBe(2);
    expect(pLeave.vx).toBeGreaterThan(0);
  });

  test('damped boundary reflection works consistently across repeated reflections', () => {
    const s = createScene(4, 3, 1);
    paintRect(s, 1, 1, 2, 2, MaterialCode.Metal);
    const p = { x: 1.5, y: 1.5, vx: 1.0, vy: 0.5 };
    for (let k = 0; k < 100; k++) {
      p.x = 2.1;
      p.vx = 1.0;
      crossMaterialBoundary(s, 1.9, 1.5, p, 1, true);
      expect(p.x).toBeLessThan(2.0);
      expect(p.vx).toBeLessThan(0);
    }
  });

  test('transitionDelta handles open and closed switch barriers with zero intra-switch barrier', () => {
    const s = createScene(4, 4, 1);
    s.switchOpen = true;

    // Open switch: +6.0 eV barrier at interface in both directions
    expect(transitionDelta(s, MaterialCode.Metal, MaterialCode.Switch)).toBe(6.0);
    expect(transitionDelta(s, MaterialCode.Switch, MaterialCode.Metal)).toBe(6.0);
    // Open switch: 0 eV barrier inside switch (mFrom === mTo)
    expect(transitionDelta(s, MaterialCode.Switch, MaterialCode.Switch)).toBe(0);

    // Closed switch: 0 eV barrier across interface
    s.switchOpen = false;
    expect(transitionDelta(s, MaterialCode.Metal, MaterialCode.Switch)).toBe(0);
    expect(transitionDelta(s, MaterialCode.Switch, MaterialCode.Metal)).toBe(0);
    expect(transitionDelta(s, MaterialCode.Switch, MaterialCode.Switch)).toBe(0);
  });

  test('fermiDegeneracyForce clamps force magnitude to MAX_FERMI_FORCE', () => {
    expect(MAX_FERMI_FORCE).toBe(0.5);
    const grid = new FieldGrid(4, 4, { ...DEFAULT_WORLD, dx: 0.5 }, 'conducting');
    // Inject an extreme artificial charge gradient on grid.rho:
    // node (1, 1) has net negative localRho (-10.0), node (2, 1) has positive ion (+10.0)
    const stride = grid.nx + 1;
    grid.rho[1 * stride + 1] = -10.0;
    grid.rho[1 * stride + 2] = 10.0;
    const out = { x: 0, y: 0 };
    fermiDegeneracyForce(0.55, 0.55, grid, 2.0, out);
    const mag = Math.hypot(out.x, out.y);
    expect(mag).toBeLessThanOrEqual(MAX_FERMI_FORCE + 1e-6);
    expect(mag).toBeCloseTo(MAX_FERMI_FORCE, 5);
  });
});


