/**
 * @module src/webgpu/wgsl/common.ts — Provides shared WGSL struct definitions, fixed-point atomic scaling constants, and grid/slot helper snippets for compute stages.
 * @scope Owns `WGSL_STRUCTS` (`CHARGE_SCALE`, `FORCE_SCALE`, `DEPOSIT_SNAP`, `SimParams`, `Electron`, `Nucleus`, `Spot`, `StepState`, `ProbeDef`, `ProbeDefs`), `WGSL_GROUP0`, `WGSL_FIXED`, `WGSL_SITES`, `WGSL_FIELD_SAMPLE` (`sampleE`, `sampleForceE`, `sampleB`), and `WGSL_SLOT_ANCHOR`.
 * @anti-scope Must never define WGSL structs without explicit byte offset/size/stride annotations and 16-byte multiple strides; must never import runtime WebGPU or UI modules.
 * @invariants
 * - THE wgsl/common module SHALL maintain exact byte-offset parity between `WGSL_STRUCTS` declarations and the binary packing functions in `src/webgpu/layout.ts`.
 * - THE wgsl/common module SHALL decode the `_pad0` flag word in `WGSL_GROUP0` helpers (`paramUsePinnedPhi`, `paramHasElectrodes`, `paramContactUnsticking`, `paramPumpInteriorReplenish`, `paramDampedWall`, `paramMirrorBoundaryCore`, `paramRibbonTransfer`, `paramDirichletRelaxation`, `paramJunctionBarriers`, `paramWallRestitution`) exactly as `packSimFlags` encodes it.
 * - THE wgsl/common module SHALL scale fixed-point atomic accumulations by `CHARGE_SCALE = 131072.0` ($2^{17}$) for charge/current and `FORCE_SCALE = 65536.0` ($2^{16}$) for nuclear reaction forces.
 * - WHEN `sampleForceE` interpolates the electric field for Lorentz force gathering, THE wgsl/common module SHALL evaluate $(S_0(x)S_1(y) E_x, S_1(x)S_0(y) E_y)$ adjoint to Esirkepov edge current deposition.
 * - WHEN `WGSL_SLOT_ANCHOR` computes a bond slot anchor, THE wgsl/common module SHALL handle both directional inter-nuclear bonds (`dir < 4u`) and on-site host-silicon orbitals (`dir == 4u`).
 * @see ../../../docs/adr/0003-esirkepov-exact-charge-conserving-current-deposition.md
 * @see ../../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../../docs/adr/0007-fixed-point-atomic-accumulation-in-wgsl.md
 * @see ../../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

export const WGSL_STRUCTS = `
const CHARGE_SCALE: f32 = 131072.0;
const FORCE_SCALE: f32 = 65536.0;
const DEPOSIT_SNAP: f32 = 256.0;
const NO_CLAIM: u32 = 0xFFFFFFFFu;

struct SimParams {
  sceneW: u32,               // offset 0, size 4
  sceneH: u32,               // offset 4, size 4
  nx: u32,                   // offset 8, size 4 (field cells in x = round(sceneW / dx))
  ny: u32,                   // offset 12, size 4
  electronCount: u32,        // offset 16, size 4
  nucleusCount: u32,         // offset 20, size 4
  spotCount: u32,            // offset 24, size 4
  seed: u32,                 // offset 28, size 4 (scene.seed >>> 0)
  dx: f32,                   // offset 32, size 4
  dt: f32,                   // offset 36, size 4
  c: f32,                    // offset 40, size 4
  eps0: f32,                 // offset 44, size 4
  electronMass: f32,         // offset 48, size 4
  nucleusSpring: f32,        // offset 52, size 4
  coreRepulsion: f32,        // offset 56, size 4
  coreRadius: f32,           // offset 60, size 4
  latticeMode: u32,          // offset 64, size 4 (0: full, 1: displacementOnly)
  boundary: u32,             // offset 68, size 4 (0: absorbing, 1: conducting)
  sourceOn: u32,             // offset 72, size 4
  switchOpen: u32,           // offset 76, size 4
  surroundingsT: f32,        // offset 80, size 4
  heatExchangeRate: f32,     // offset 84, size 4
  sourceVoltage: f32,        // offset 88, size 4
  pumpRate: u32,             // offset 92, size 4 (max(0, floor(world.pumpRate)))
  externalEx: f32,           // offset 96, size 4
  externalEy: f32,           // offset 100, size 4
  captureRadius: u32,        // offset 104, size 4 (sites, D6)
  counterCount: u32,         // offset 108, size 4 (0..8)
  minusCentroid: vec2<f32>,  // offset 112, size 8
  plusCentroid: vec2<f32>,   // offset 120, size 8
  minusSiteCount: u32,       // offset 128, size 4
  plusSiteCount: u32,        // offset 132, size 4
  _pad0: u32,                // offset 136, size 4 (flag word: bit0 usePinnedPhi; bits1-5 regime overrides vs coreRadius > 0.3001; bit6 + bits8-23 wallRestitution; bit7 pumpReverseRegulation; bit24 hasElectrodes; bit25 contactUnsticking; bit26 pumpInteriorReplenish; see packSimFlags)
  fermiPressure: f32,        // offset 140, size 4 -> total stride: 144 bytes
};

struct CounterLines {
  lines: array<vec4<f32>, 8>, // offset 0, size 128 ((x0, y0, x1, y1) each; stride 16 -> 128 bytes)
};

struct MaterialTable {
  m: array<vec4<f32>, 9>,     // offset 0, size 144 (per MaterialCode: x energyOffset, y bondStiffness, z bindingEnergy, w packedFlagsAndValence -> 144 bytes)
};

struct Electron {
  pos: vec2<f32>,            // offset 0, size 8
  vel: vec2<f32>,            // offset 8, size 8
  oldPos: vec2<f32>,         // offset 16, size 8 (position before this step's push)
  bound: u32,                // offset 24, size 4 (0: free, 1: bound)
  slot: i32,                 // offset 28, size 4 (-1 when free) -> total stride: 32 bytes
};

struct Nucleus {
  pos: vec2<f32>,            // offset 0, size 8
  vel: vec2<f32>,            // offset 8, size 8
  site: vec2<f32>,           // offset 16, size 8 (rest position siteX, siteY)
  oldPos: vec2<f32>,         // offset 24, size 8
  charge: f32,               // offset 32, size 4
  mass: f32,                 // offset 36, size 4
  siteIndex: u32,            // offset 40, size 4
  contactShielded: u32,      // offset 44, size 4 (1: contact-shielded, 0: regular)
  spots: vec4<i32>,          // offset 48, size 16 (spotsOfNucleus[4k..4k+3], -1 none) -> total stride: 64 bytes
};

struct Spot {
  a: i32,                    // offset 0, size 4 (nucleus A)
  b: i32,                    // offset 4, size 4 (nucleus B, -1 dangling)
  dir: u32,                  // offset 8, size 4 (0:+x, 1:+y, 2:-x, 3:-y)
  capacity: u32,             // offset 12, size 4
  stiffness: f32,            // offset 16, size 4
  freeingEnergy: f32,        // offset 20, size 4
  _pad0: u32,                // offset 24, size 4
  _pad1: u32,                // offset 28, size 4 -> total stride: 32 bytes
};

struct StepState {
  step: u32,                 // offset 0, size 4 (completed steps, CPU Engine.stepCount)
  transfers: u32,            // offset 4, size 4 (pump transfers so far)
  lastTransferStep: i32,     // offset 8, size 4 (initial -999)
  hasSmoothed: u32,          // offset 12, size 4
  smoothedVoltage: f32,      // offset 16, size 4
  lastVMeas: f32,            // offset 20, size 4 (last pump voltage measurement)
  _pad0: u32,                // offset 24, size 4
  _pad1: u32,                // offset 28, size 4 -> total stride: 32 bytes
};

struct ProbeDef {
  bounds: vec4<f32>,         // offset 0, size 16 (x0, y0, x1, y1)
  kind: u32,                 // offset 16, size 4 (0: None, 1: Voltmeter, 2: Ammeter, 3: Thermometer)
  counterIdx: u32,           // offset 20, size 4
  samples: u32,              // offset 24, size 4
  _pad1: u32,                // offset 28, size 4 -> total stride: 32 bytes
};

struct ProbeDefs {
  probes: array<ProbeDef, 16>, // offset 0, size 512 -> total stride: 512 bytes
};
`;

export const WGSL_GROUP0 = `
@group(0) @binding(0) var<uniform> params: SimParams;
@group(0) @binding(1) var<uniform> counterLines: CounterLines;
@group(0) @binding(2) var<uniform> materials: MaterialTable;

// Regime / pin flag word decoding (mirrors packSimFlags in layout.ts).
// Regime bits are overrides relative to the legacy default coreRadius > 0.3001.
fn paramDefaultRegime() -> bool {
  return params.coreRadius > 0.3001;
}
fn paramRegimeFlag(bit: u32) -> bool {
  return paramDefaultRegime() != ((params._pad0 & bit) != 0u);
}
fn paramUsePinnedPhi() -> bool {
  return (params._pad0 & 1u) != 0u;
}
fn paramHasElectrodes() -> bool {
  return (params._pad0 & (1u << 24u)) != 0u;
}
fn paramContactUnsticking() -> bool {
  return (params._pad0 & (1u << 25u)) != 0u;
}
fn paramPumpInteriorReplenish() -> bool {
  return (params._pad0 & (1u << 26u)) != 0u;
}
fn paramDampedWall() -> bool {
  return paramRegimeFlag(2u);
}
fn paramMirrorBoundaryCore() -> bool {
  return paramRegimeFlag(4u);
}
fn paramRibbonTransfer() -> bool {
  return paramRegimeFlag(8u);
}
fn paramDirichletRelaxation() -> bool {
  return paramRegimeFlag(16u);
}
fn paramJunctionBarriers() -> bool {
  return paramRegimeFlag(32u);
}
fn paramWallRestitution() -> f32 {
  if ((params._pad0 & 64u) != 0u) {
    return f32((params._pad0 >> 8u) & 0xFFFFu) / 65535.0;
  }
  return select(1.0, 1.0, paramDampedWall());
}
fn matEnergyOffset(mat: u32) -> f32 {
  return materials.m[min(mat, 8u)].x;
}
fn matBondStiffness(mat: u32) -> f32 {
  return materials.m[min(mat, 8u)].y;
}
fn matBindingEnergy(mat: u32) -> f32 {
  return materials.m[min(mat, 8u)].z;
}
fn matPackedFlags(mat: u32) -> u32 {
  return u32(round(materials.m[min(mat, 8u)].w));
}
fn matHasNucleus(mat: u32) -> bool {
  return (matPackedFlags(mat) & 1u) != 0u;
}
fn matBondSlots(mat: u32) -> u32 {
  return (matPackedFlags(mat) >> 1u) & 7u;
}
fn matValenceElectrons(mat: u32) -> u32 {
  return (matPackedFlags(mat) >> 4u) & 7u;
}
`;

export const WGSL_SITES = `
fn siteAt(i: i32, j: i32) -> vec2<i32> {
  if (i < 0 || i >= i32(params.sceneW) || j < 0 || j >= i32(params.sceneH)) {
    return vec2<i32>(0, -1);
  }
  return sites[u32(j) * params.sceneW + u32(i)];
}

fn siteOffset(i: i32, j: i32) -> f32 {
  if (i < 0 || i >= i32(params.sceneW) || j < 0 || j >= i32(params.sceneH)) {
    return 1e30;
  }
  let code = siteAt(i, j).x;
  if (code == 8) {
    return 0.0;
  }
  return matEnergyOffset(u32(max(code, 0)));
}

fn isBondedAt(p: vec2<f32>) -> bool {
  let s = siteAt(i32(floor(p.x)), i32(floor(p.y)));
  let u = u32(max(s.x, 0));
  return matBondSlots(u) > 0u && matBondStiffness(u) > 0.0;
}
`;

export const WGSL_FIELD_SAMPLE = `
fn sampleE(p: vec2<f32>) -> vec2<f32> {
  let nx = params.nx;
  let ny = params.ny;
  let dx = params.dx;
  let nEx = nx * (ny + 1u);

  // Evaluate Ex: staggered at ((i + 0.5) * dx, j * dx)
  let ux = p.x / dx - 0.5;
  let vx = p.y / dx;

  var i0x: u32 = 0u;
  var i1x: u32 = 0u;
  var fx: f32 = 0.0;
  if (nx > 1u) {
    let clamped = clamp(i32(floor(ux)), 0, i32(nx - 2u));
    i0x = u32(clamped);
    i1x = i0x + 1u;
    fx = ux - f32(i0x);
  }

  var j0x: u32 = 0u;
  var j1x: u32 = 0u;
  var fyX: f32 = 0.0;
  if (ny > 0u) {
    let clamped = clamp(i32(floor(vx)), 0, i32(ny - 1u));
    j0x = u32(clamped);
    j1x = j0x + 1u;
    fyX = vx - f32(j0x);
  }

  let ex00 = fieldEB[j0x * nx + i0x];
  let ex10 = fieldEB[j0x * nx + i1x];
  let ex01 = fieldEB[j1x * nx + i0x];
  let ex11 = fieldEB[j1x * nx + i1x];

  let ex = (1.0 - fx) * (1.0 - fyX) * ex00 +
           fx * (1.0 - fyX) * ex10 +
           (1.0 - fx) * fyX * ex01 +
           fx * fyX * ex11;

  // Evaluate Ey: staggered at (i * dx, (j + 0.5) * dx)
  let uy = p.x / dx;
  let vy = p.y / dx - 0.5;

  var i0y: u32 = 0u;
  var i1y: u32 = 0u;
  var fxY: f32 = 0.0;
  if (nx > 0u) {
    let clamped = clamp(i32(floor(uy)), 0, i32(nx - 1u));
    i0y = u32(clamped);
    i1y = i0y + 1u;
    fxY = uy - f32(i0y);
  }

  var j0y: u32 = 0u;
  var j1y: u32 = 0u;
  var fyY: f32 = 0.0;
  if (ny > 1u) {
    let clamped = clamp(i32(floor(vy)), 0, i32(ny - 2u));
    j0y = u32(clamped);
    j1y = j0y + 1u;
    fyY = vy - f32(j0y);
  }

  let strideEy = nx + 1u;
  let ey00 = fieldEB[nEx + j0y * strideEy + i0y];
  let ey10 = fieldEB[nEx + j0y * strideEy + i1y];
  let ey01 = fieldEB[nEx + j1y * strideEy + i0y];
  let ey11 = fieldEB[nEx + j1y * strideEy + i1y];

  let ey = (1.0 - fxY) * (1.0 - fyY) * ey00 +
           fxY * (1.0 - fyY) * ey10 +
           (1.0 - fxY) * fyY * ey01 +
           fxY * fyY * ey11;

  return vec2<f32>(ex, ey);
}

fn sampleForceE(p: vec2<f32>) -> vec2<f32> {
  let nx = params.nx;
  let ny = params.ny;
  let nEx = nx * (ny + 1u);
  let strideEy = nx + 1u;
  let fk = f32(max(2, i32(round(1.0 / params.dx))));

  let ix = u32(clamp(i32(floor(p.x * fk)), 0, i32(nx) - 1));
  let vy = clamp(p.y * fk, 0.0, f32(ny));
  let j0 = min(u32(floor(vy)), max(ny, 1u) - 1u);
  let j1 = min(j0 + 1u, ny);
  let fy = vy - f32(j0);
  let ex = (1.0 - fy) * fieldEB[j0 * nx + ix] + fy * fieldEB[j1 * nx + ix];

  let ux = clamp(p.x * fk, 0.0, f32(nx));
  let i0 = min(u32(floor(ux)), max(nx, 1u) - 1u);
  let i1 = min(i0 + 1u, nx);
  let fx = ux - f32(i0);
  let jy = u32(clamp(i32(floor(p.y * fk)), 0, i32(ny) - 1));
  let ey = (1.0 - fx) * fieldEB[nEx + jy * strideEy + i0] + fx * fieldEB[nEx + jy * strideEy + i1];

  return vec2<f32>(ex, ey);
}

fn sampleB(p: vec2<f32>) -> f32 {
  let nx = params.nx;
  let ny = params.ny;
  let dx = params.dx;
  let nEx = nx * (ny + 1u);
  let nEy = (nx + 1u) * ny;
  let bzOffset = nEx + nEy;

  // Evaluate Bz: staggered at ((i + 0.5) * dx, (j + 0.5) * dx)
  let u = p.x / dx - 0.5;
  let v = p.y / dx - 0.5;

  var i0: u32 = 0u;
  var i1: u32 = 0u;
  var fx: f32 = 0.0;
  if (nx > 1u) {
    let clamped = clamp(i32(floor(u)), 0, i32(nx - 2u));
    i0 = u32(clamped);
    i1 = i0 + 1u;
    fx = u - f32(i0);
  }

  var j0: u32 = 0u;
  var j1: u32 = 0u;
  var fy: f32 = 0.0;
  if (ny > 1u) {
    let clamped = clamp(i32(floor(v)), 0, i32(ny - 2u));
    j0 = u32(clamped);
    j1 = j0 + 1u;
    fy = v - f32(j0);
  }

  let b00 = fieldEB[bzOffset + j0 * nx + i0];
  let b10 = fieldEB[bzOffset + j0 * nx + i1];
  let b01 = fieldEB[bzOffset + j1 * nx + i0];
  let b11 = fieldEB[bzOffset + j1 * nx + i1];

  return (1.0 - fx) * (1.0 - fy) * b00 +
         fx * (1.0 - fy) * b10 +
         (1.0 - fx) * fy * b01 +
         fx * fy * b11;
}
`;

export const WGSL_SLOT_ANCHOR = `
struct Anchor {
  pos: vec2<f32>,            // offset 0, size 8
  vel: vec2<f32>,            // offset 8, size 8 -> total stride: 16 bytes
};

fn slotAnchor(slot: i32) -> Anchor {
  let spotIdx = slot / 2;
  let slotInSpot = slot % 2;
  let sp = spots[spotIdx];
  let nA = sp.a;
  let nB = sp.b;
  let dir = sp.dir;

  var out: Anchor;
  if (nB >= 0) {
    let nucA = nuclei[nA];
    let nucB = nuclei[nB];
    let midPos = 0.5 * (nucA.pos + nucB.pos);
    let midVel = 0.5 * (nucA.vel + nucB.vel);

    if (dir == 0u || dir == 2u) {
      // Horizontal bond: perpendicular along y
      let yOffset = select(-0.12, 0.12, slotInSpot == 0);
      out.pos = vec2<f32>(midPos.x, midPos.y + yOffset);
    } else {
      // Vertical bond: perpendicular along x
      let xOffset = select(0.12, -0.12, slotInSpot == 0);
      out.pos = vec2<f32>(midPos.x + xOffset, midPos.y);
    }
    out.vel = midVel;
  } else {
    let nucA = nuclei[nA];
    var d = vec2<f32>(0.0, 0.0);
    if (dir == 0u) {
      d.x = 1.0;
    } else if (dir == 1u) {
      d.y = 1.0;
    } else if (dir == 2u) {
      d.x = -1.0;
    } else if (dir == 3u) {
      d.y = -1.0;
    }
    let offsetScale = select(0.35, 0.0, dir == 4u);
    out.pos = nucA.pos + offsetScale * d;
    out.vel = nucA.vel;
  }
  return out;
}
`;

export const WGSL_FIXED = `
fn toFixed(v: f32, scale: f32) -> i32 {
  return i32(round(v * scale));
}
`;
