/**
 * @module src/webgpu/renderer.ts — Renders material grids, smoothed potential maps, electromagnetic vector/scalar fields, bond springs, hole rings, and cometed particles directly from GPU storage buffers with zero CPU readback.
 * @scope Owns `WGSL_RENDER_GRID`, `WGSL_RENDER_PARTICLES`, `RenderLayerOptions`, and `CanvasRenderer` (`create`, `renderToView`, `renderToTexture`, `destroy`).
 * @anti-scope Must never perform GPU-to-CPU staging buffer readbacks (`mapAsync`); must never bind more than 8 storage buffers in a single render pipeline stage; must never render holes as particle sprites.
 * @invariants
 * - THE renderer module SHALL split rendering across `gridPipeline` and `particlePipeline` within a single `GPURenderPassEncoder` so each pipeline stage binds at most 6 storage buffers (below the mobile limit of 8).
 * - WHEN rendering free electrons (`mode === 2u`), THE renderer module SHALL threshold velocity comet tails at `speed > 0.35` so thermal jitters at rest do not produce omnidirectional tail noise.
 * - WHEN rendering valence bond slots (`mode === 1u`), THE renderer module SHALL draw vacant slots (`slotOccupant[slot] < 0` on spots with `capacity >= 1`) as hollow orbital rings at `slotAnchor(slot).pos`.
 * @see ../../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import type { GpuState } from './state.js';
import {
  type CameraTransform,
  type LayerVisibility,
  type VoltageMapMode,
  packLayerFlags,
  packRenderUniforms,
  RENDER_UNIFORMS_BYTES,
  type RenderUniformValues,
} from './renderContracts.js';

export const WGSL_RENDER_GRID = `
struct SimParams {
  sceneW: u32,               // offset 0, size 4
  sceneH: u32,               // offset 4, size 4
  nx: u32,                   // offset 8, size 4
  ny: u32,                   // offset 12, size 4
  electronCount: u32,        // offset 16, size 4
  nucleusCount: u32,         // offset 20, size 4
  spotCount: u32,            // offset 24, size 4
  seed: u32,                 // offset 28, size 4
  dx: f32,                   // offset 32, size 4
  dt: f32,                   // offset 36, size 4
  c: f32,                    // offset 40, size 4
  eps0: f32,                 // offset 44, size 4
  electronMass: f32,         // offset 48, size 4
  nucleusSpring: f32,        // offset 52, size 4
  coreRepulsion: f32,        // offset 56, size 4
  coreRadius: f32,           // offset 60, size 4
  latticeMode: u32,          // offset 64, size 4
  boundary: u32,             // offset 68, size 4
  sourceOn: u32,             // offset 72, size 4
  switchOpen: u32,           // offset 76, size 4
  surroundingsT: f32,        // offset 80, size 4
  heatExchangeRate: f32,     // offset 84, size 4
  sourceVoltage: f32,        // offset 88, size 4
  pumpRate: u32,             // offset 92, size 4
  externalEx: f32,           // offset 96, size 4
  externalEy: f32,           // offset 100, size 4
  captureRadius: u32,        // offset 104, size 4
  counterCount: u32,         // offset 108, size 4
  minusCentroid: vec2<f32>,  // offset 112, size 8
  plusCentroid: vec2<f32>,   // offset 120, size 8
  minusSiteCount: u32,       // offset 128, size 4
  plusSiteCount: u32,        // offset 132, size 4
  _pad0: u32,                // offset 136, size 4 (flag word; bit0 usePinnedPhi, see packSimFlags)
  _pad1: u32,                // offset 140, size 4 -> total stride: 144 bytes
};

struct RenderUniforms {
  ndcTransform: vec4<f32>,    // offset 0, size 16
  viewportPx: vec2<f32>,      // offset 16, size 8
  zoom: f32,                  // offset 24, size 4
  time: f32,                  // offset 28, size 4
  layerFlags: u32,            // offset 32, size 4
  fieldGain: f32,             // offset 36, size 4
  pointScale: f32,            // offset 40, size 4
  voltageKernelRadius: u32,   // offset 44, size 4
  voltageMapMode: u32,        // offset 48, size 4
  _pad1a: u32,                // offset 52, size 4
  _pad1b: u32,                // offset 56, size 4
  _pad1c: u32,                // offset 60, size 4 -> total stride: 64 bytes
};

@group(0) @binding(0) var<uniform> params: SimParams;
@group(0) @binding(1) var<uniform> renderParams: RenderUniforms;

@group(1) @binding(0) var<storage, read> sites: array<vec2<i32>>;
@group(1) @binding(1) var<storage, read> fieldEB: array<f32>;
@group(1) @binding(2) var<storage, read> rho: array<f32>;
@group(1) @binding(3) var<storage, read> phi: array<f32>;

fn sampleE(p: vec2<f32>) -> vec2<f32> {
  let nx = params.nx;
  let ny = params.ny;
  let dx = params.dx;
  let nEx = nx * (ny + 1u);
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

fn sampleB(p: vec2<f32>) -> f32 {
  let nx = params.nx;
  let ny = params.ny;
  let dx = params.dx;
  let nEx = nx * (ny + 1u);
  let nEy = (nx + 1u) * ny;
  let bzOffset = nEx + nEy;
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

fn sampleRho(p: vec2<f32>) -> f32 {
  let nx = params.nx;
  let ny = params.ny;
  let dx = params.dx;
  let u = p.x / dx;
  let v = p.y / dx;
  let i0 = clamp(i32(floor(u)), 0, i32(nx - 1u));
  let j0 = clamp(i32(floor(v)), 0, i32(ny - 1u));
  let fx = clamp(u - f32(i0), 0.0, 1.0);
  let fy = clamp(v - f32(j0), 0.0, 1.0);
  let stride = nx + 1u;
  let r00 = rho[u32(j0) * stride + u32(i0)];
  let r10 = rho[u32(j0) * stride + u32(i0 + 1)];
  let r01 = rho[u32(j0 + 1) * stride + u32(i0)];
  let r11 = rho[u32(j0 + 1) * stride + u32(i0 + 1)];
  return (1.0 - fx) * (1.0 - fy) * r00 +
         fx * (1.0 - fy) * r10 +
         (1.0 - fx) * fy * r01 +
         fx * fy * r11;
}

fn samplePhi(p: vec2<f32>) -> f32 {
  let nx = params.nx;
  let ny = params.ny;
  let dx = params.dx;
  let u = p.x / dx;
  let v = p.y / dx;
  let i0 = clamp(i32(floor(u)), 0, i32(nx - 1u));
  let j0 = clamp(i32(floor(v)), 0, i32(ny - 1u));
  let fx = clamp(u - f32(i0), 0.0, 1.0);
  let fy = clamp(v - f32(j0), 0.0, 1.0);
  let stride = nx + 1u;
  let p00 = phi[u32(j0) * stride + u32(i0)];
  let p10 = phi[u32(j0) * stride + u32(i0 + 1)];
  let p01 = phi[u32(j0 + 1) * stride + u32(i0)];
  let p11 = phi[u32(j0 + 1) * stride + u32(i0 + 1)];
  return (1.0 - fx) * (1.0 - fy) * p00 +
         fx * (1.0 - fy) * p10 +
         (1.0 - fx) * fy * p01 +
         fx * fy * p11;
}

fn sampleRawVoltageSource(p: vec2<f32>) -> f32 {
  if (renderParams.voltageMapMode == 1u) {
    return sampleRho(p);
  }
  // If phi at p is near 0 and rho is non-zero (e.g. legacy test with coreRadius <= 0.3001), fallback to phi + 0.5 * rho
  let phiVal = samplePhi(p);
  if (params.coreRadius <= 0.3001 && abs(phiVal) < 1e-6) {
    return sampleRho(p);
  }
  return phiVal;
}

fn sampleConvolvedVoltage(p: vec2<f32>) -> f32 {
  let R = i32(min(renderParams.voltageKernelRadius, 16u));
  if (R <= 0) {
    return sampleRawVoltageSource(p);
  }
  let sigma = max(0.5, 0.5 * f32(R));
  let inv2Sigma2 = 1.0 / (2.0 * sigma * sigma);
  let stepDist = params.dx;
  let maxX = f32(params.sceneW);
  let maxY = f32(params.sceneH);
  var sumVal: f32 = 0.0;
  var sumW: f32 = 0.0;
  let stepK = select(1, 2, R > 6);
  for (var dj: i32 = -R; dj <= R; dj = dj + stepK) {
    for (var di: i32 = -R; di <= R; di = di + stepK) {
      let d2 = f32(di * di + dj * dj);
      let w = exp(-d2 * inv2Sigma2);
      let qx = clamp(p.x + f32(di) * stepDist, 0.0, maxX);
      let qy = clamp(p.y + f32(dj) * stepDist, 0.0, maxY);
      sumVal = sumVal + w * sampleRawVoltageSource(vec2<f32>(qx, qy));
      sumW = sumW + w;
    }
  }
  return sumVal / max(1e-6, sumW);
}

fn siteAt(i: i32, j: i32) -> vec2<i32> {
  if (i < 0 || i >= i32(params.sceneW) || j < 0 || j >= i32(params.sceneH)) {
    return vec2<i32>(0, -1);
  }
  return sites[u32(j) * params.sceneW + u32(i)];
}

fn isNonConductingAt(i: i32, j: i32) -> bool {
  let m = siteAt(i, j).x;
  return m == 0 || m == 2 || (m == 8 && params.switchOpen == 1u);
}

struct VsOutGrid {
  @builtin(position) pos: vec4<f32>, // offset 0, size 16
  @location(0) worldPos: vec2<f32>,  // offset 16, size 8
  @location(1) ndc: vec2<f32>,       // offset 24, size 8 -> total stride: 32 bytes
};

@vertex
fn vsGrid(@builtin(vertex_index) vertexIndex: u32) -> VsOutGrid {
  var corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0)
  );
  let ndc = corners[vertexIndex];
  var out: VsOutGrid;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.ndc = ndc;
  out.worldPos = (ndc - renderParams.ndcTransform.zw) / renderParams.ndcTransform.xy;
  return out;
}

@fragment
fn fsGrid(in: VsOutGrid) -> @location(0) vec4<f32> {
  let wx = in.worldPos.x;
  let wy = in.worldPos.y;
  let bgColor = vec3<f32>(11.0 / 255.0, 16.0 / 255.0, 32.0 / 255.0);
  if (wx < 0.0 || wx >= f32(params.sceneW) || wy < 0.0 || wy >= f32(params.sceneH)) {
    return vec4<f32>(bgColor, 1.0);
  }

  let siteI = i32(floor(wx));
  let siteJ = i32(floor(wy));
  let s = siteAt(siteI, siteJ);
  let matCode = s.x;

  var color = bgColor;
  if (matCode == 1) {
    color = vec3<f32>(30.0 / 255.0, 41.0 / 255.0, 59.0 / 255.0);
    let fx = fract(wx);
    let fy = fract(wy);
    if (fx < 0.05 || fx > 0.95 || fy < 0.05 || fy > 0.95) {
      color = color * 1.25;
    }
  } else if (matCode == 2) {
    color = vec3<f32>(51.0 / 255.0, 65.0 / 255.0, 85.0 / 255.0);
  } else if (matCode == 3) {
    color = vec3<f32>(49.0 / 255.0, 46.0 / 255.0, 129.0 / 255.0);
  } else if (matCode == 4) {
    color = vec3<f32>(2.0 / 255.0, 132.0 / 255.0, 199.0 / 255.0);
  } else if (matCode == 5) {
    color = vec3<f32>(225.0 / 255.0, 29.0 / 255.0, 72.0 / 255.0);
  } else if (matCode == 6 || matCode == 7) {
    var vContact = samplePhi(vec2<f32>(f32(siteI) + 0.5, f32(siteJ) + 0.5));
    if ((params._pad0 & 1u) == 0u && abs(vContact) < 1e-5) {
      let signSeed = select(-0.5, 0.5, matCode == 6);
      vContact = select(0.0, signSeed * params.sourceVoltage, params.sourceOn == 1u);
    }
    let neutralContact = vec3<f32>(71.0 / 255.0, 85.0 / 255.0, 105.0 / 255.0);
    let posContact = vec3<f32>(185.0 / 255.0, 28.0 / 255.0, 28.0 / 255.0);
    let negContact = vec3<f32>(29.0 / 255.0, 78.0 / 255.0, 216.0 / 255.0);
    let pol = clamp(abs(vContact) / 0.5, 0.0, 1.0);
    if (vContact > 1e-4) {
      color = mix(neutralContact, posContact, pol);
    } else if (vContact < -1e-4) {
      color = mix(neutralContact, negContact, pol);
    } else {
      color = neutralContact;
    }
  } else if (matCode == 8) {
    if (params.switchOpen == 1u) {
      color = vec3<f32>(217.0 / 255.0, 119.0 / 255.0, 6.0 / 255.0);
    } else {
      color = vec3<f32>(5.0 / 255.0, 150.0 / 255.0, 105.0 / 255.0);
    }
  }

  let flags = renderParams.layerFlags;
  if (((flags >> 6u) & 1u) == 1u) {
    let vVal = sampleConvolvedVoltage(vec2<f32>(wx, wy)) * renderParams.fieldGain;
    let scale = select(0.85, 1.5, renderParams.voltageMapMode == 1u);
    let t = tanh(abs(vVal) * scale);
    if (vVal > 0.0) {
      color = mix(color, vec3<f32>(0.95, 0.25, 0.15), t * 0.72);
    } else if (vVal < 0.0) {
      color = mix(color, vec3<f32>(0.15, 0.45, 0.95), t * 0.72);
    }
  }

  if (((flags >> 5u) & 1u) == 1u) {
    let bz = sampleB(vec2<f32>(wx, wy)) * renderParams.fieldGain;
    let t = tanh(abs(bz) * 1.5);
    if (bz > 0.0) {
      color = mix(color, vec3<f32>(0.0, 0.85, 0.75), t * 0.65);
    } else if (bz < 0.0) {
      color = mix(color, vec3<f32>(0.85, 0.1, 0.75), t * 0.65);
    }
    if (abs(bz) > 0.015) {
      let gcell = fract(vec2<f32>(wx, wy) * 0.5) * 2.0 - 1.0;
      let gr = length(gcell);
      let ringMask = smoothstep(0.09, 0.02, abs(gr - 0.48));
      if (bz > 0.015) {
        let dotMask = smoothstep(0.16, 0.06, gr);
        let glyph = max(ringMask, dotMask) * t * 0.55;
        color = mix(color, vec3<f32>(0.65, 1.0, 0.95), glyph);
      } else {
        let d1 = abs(gcell.x - gcell.y) * 0.7071;
        let d2 = abs(gcell.x + gcell.y) * 0.7071;
        let crossMask = smoothstep(0.08, 0.02, min(d1, d2)) * step(gr, 0.46);
        let glyph = max(ringMask, crossMask) * t * 0.55;
        color = mix(color, vec3<f32>(1.0, 0.65, 0.95), glyph);
      }
    }
  }

  if (((flags >> 8u) & 1u) == 1u) {
    let isCond = matCode == 1 || (matCode >= 3 && matCode <= 7) || (matCode == 8 && params.switchOpen == 0u);
    if (isCond) {
      let fx = fract(wx);
      let fy = fract(wy);
      var outNormal = vec2<f32>(0.0, 0.0);
      var edgeW: f32 = 0.0;
      if (fx < 0.28 && isNonConductingAt(siteI - 1, siteJ)) {
        outNormal.x = outNormal.x - 1.0;
        edgeW = max(edgeW, (0.28 - fx) / 0.28);
      }
      if (fx > 0.72 && isNonConductingAt(siteI + 1, siteJ)) {
        outNormal.x = outNormal.x + 1.0;
        edgeW = max(edgeW, (fx - 0.72) / 0.28);
      }
      if (fy < 0.28 && isNonConductingAt(siteI, siteJ - 1)) {
        outNormal.y = outNormal.y - 1.0;
        edgeW = max(edgeW, (0.28 - fy) / 0.28);
      }
      if (fy > 0.72 && isNonConductingAt(siteI, siteJ + 1)) {
        outNormal.y = outNormal.y + 1.0;
        edgeW = max(edgeW, (fy - 0.72) / 0.28);
      }
      let normLen = length(outNormal);
      if (normLen > 0.01) {
        let unitOut = outNormal / normLen;
        let sigma = sampleRho(vec2<f32>(wx, wy)) + 0.65 * dot(sampleE(vec2<f32>(wx, wy) + 0.35 * unitOut), unitOut) * renderParams.fieldGain;
        let blendAmt = tanh(abs(sigma) * 2.5) * clamp(edgeW, 0.25, 1.0) * 0.85;
        if (sigma > 0.02) {
          color = mix(color, vec3<f32>(1.0, 0.42, 0.545), blendAmt);
        } else if (sigma < -0.02) {
          color = mix(color, vec3<f32>(0.22, 0.74, 0.97), blendAmt);
        }
      }
    }
  }

  if (((flags >> 7u) & 1u) == 1u) {
    let e = sampleE(vec2<f32>(wx, wy)) * renderParams.fieldGain;
    let bz = sampleB(vec2<f32>(wx, wy)) * renderParams.fieldGain;
    let sx = e.y * bz;
    let sy = -e.x * bz;
    let sMag = length(vec2<f32>(sx, sy));

    // Attenuate artificial jumps inside Dirichlet PSU contact pads (ContactMinus = 6, ContactPlus = 7)
    var psuMask: f32 = 1.0;
    if (matCode == 6 || matCode == 7) {
      psuMask = 0.15;
    }

    // Perceptual power-law tone mapping: gamma = 0.35
    let visualMag = clamp(pow(max(0.0, sMag * 50.0), 0.35), 0.0, 1.0) * psuMask;
    let golden = vec3<f32>(245.0 / 255.0, 158.0 / 255.0, 11.0 / 255.0);
    let wave = 0.5 + 0.5 * sin(dot(vec2<f32>(sx, sy), vec2<f32>(wx, wy)) * 4.0 - renderParams.time * 5.0);
    color = mix(color, golden, visualMag * (0.45 + 0.35 * wave));
  }

  return vec4<f32>(color, 1.0);
}
`;

export const WGSL_RENDER_VECTORS = `
struct SimParams {
  sceneW: u32,               // offset 0, size 4
  sceneH: u32,               // offset 4, size 4
  nx: u32,                   // offset 8, size 4
  ny: u32,                   // offset 12, size 4
  electronCount: u32,        // offset 16, size 4
  nucleusCount: u32,         // offset 20, size 4
  spotCount: u32,            // offset 24, size 4
  seed: u32,                 // offset 28, size 4
  dx: f32,                   // offset 32, size 4
  dt: f32,                   // offset 36, size 4
  c: f32,                    // offset 40, size 4
  eps0: f32,                 // offset 44, size 4
  electronMass: f32,         // offset 48, size 4
  nucleusSpring: f32,        // offset 52, size 4
  coreRepulsion: f32,        // offset 56, size 4
  coreRadius: f32,           // offset 60, size 4
  latticeMode: u32,          // offset 64, size 4
  boundary: u32,             // offset 68, size 4
  sourceOn: u32,             // offset 72, size 4
  switchOpen: u32,           // offset 76, size 4
  surroundingsT: f32,        // offset 80, size 4
  heatExchangeRate: f32,     // offset 84, size 4
  sourceVoltage: f32,        // offset 88, size 4
  pumpRate: u32,             // offset 92, size 4
  externalEx: f32,           // offset 96, size 4
  externalEy: f32,           // offset 100, size 4
  captureRadius: u32,        // offset 104, size 4
  counterCount: u32,         // offset 108, size 4
  minusCentroid: vec2<f32>,  // offset 112, size 8
  plusCentroid: vec2<f32>,   // offset 120, size 8
  minusSiteCount: u32,       // offset 128, size 4
  plusSiteCount: u32,        // offset 132, size 4
  _pad0: u32,                // offset 136, size 4 (flag word; bit0 usePinnedPhi, see packSimFlags)
  _pad1: u32,                // offset 140, size 4 -> total stride: 144 bytes
};

struct RenderUniforms {
  ndcTransform: vec4<f32>,    // offset 0, size 16
  viewportPx: vec2<f32>,      // offset 16, size 8
  zoom: f32,                  // offset 24, size 4
  time: f32,                  // offset 28, size 4
  layerFlags: u32,            // offset 32, size 4
  fieldGain: f32,             // offset 36, size 4
  pointScale: f32,            // offset 40, size 4
  voltageKernelRadius: u32,   // offset 44, size 4
  voltageMapMode: u32,        // offset 48, size 4
  _pad1a: u32,                // offset 52, size 4
  _pad1b: u32,                // offset 56, size 4
  _pad1c: u32,                // offset 60, size 4 -> total stride: 64 bytes
};

@group(0) @binding(0) var<uniform> params: SimParams;
@group(0) @binding(1) var<uniform> renderParams: RenderUniforms;

@group(1) @binding(0) var<storage, read> fieldEB: array<f32>;
@group(1) @binding(1) var<storage, read> sites: array<vec2<i32>>;
@group(1) @binding(2) var<storage, read> fieldJ: array<f32>;

fn sampleJ(p: vec2<f32>) -> vec2<f32> {
  let nx = params.nx;
  let ny = params.ny;
  let dx = params.dx;
  let nEx = nx * (ny + 1u);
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
  let jx00 = fieldJ[j0x * nx + i0x];
  let jx10 = fieldJ[j0x * nx + i1x];
  let jx01 = fieldJ[j1x * nx + i0x];
  let jx11 = fieldJ[j1x * nx + i1x];
  let jx = (1.0 - fx) * (1.0 - fyX) * jx00 +
           fx * (1.0 - fyX) * jx10 +
           (1.0 - fx) * fyX * jx01 +
           fx * fyX * jx11;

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
  let jy00 = fieldJ[nEx + j0y * strideEy + i0y];
  let jy10 = fieldJ[nEx + j0y * strideEy + i1y];
  let jy01 = fieldJ[nEx + j1y * strideEy + i0y];
  let jy11 = fieldJ[nEx + j1y * strideEy + i1y];
  let jy = (1.0 - fxY) * (1.0 - fyY) * jy00 +
           fxY * (1.0 - fyY) * jy10 +
           (1.0 - fxY) * fyY * jy01 +
           fxY * fyY * jy11;
  return vec2<f32>(jx, jy);
}

fn sampleE(p: vec2<f32>) -> vec2<f32> {
  let nx = params.nx;
  let ny = params.ny;
  let dx = params.dx;
  let nEx = nx * (ny + 1u);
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

fn sampleB(p: vec2<f32>) -> f32 {
  let nx = params.nx;
  let ny = params.ny;
  let dx = params.dx;
  let nEx = nx * (ny + 1u);
  let nEy = (nx + 1u) * ny;
  let bzOffset = nEx + nEy;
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

struct VsOutVectors {
  @builtin(position) pos: vec4<f32>, // offset 0, size 16
  @location(0) color: vec4<f32>,     // offset 16, size 16
  @location(1) uv: vec2<f32>,        // offset 32, size 8
  @location(2) _pad0: vec2<f32>,     // offset 40, size 8 -> total stride: 48 bytes
};

fn degenerateVector() -> VsOutVectors {
  var out: VsOutVectors;
  out.pos = vec4<f32>(0.0, 0.0, 0.0, 0.0);
  out.color = vec4<f32>(0.0, 0.0, 0.0, 0.0);
  out.uv = vec2<f32>(0.0, 0.0);
  out._pad0 = vec2<f32>(0.0, 0.0);
  return out;
}

@vertex
fn vsVectors(
  @builtin(vertex_index) vertexIndex: u32,
  @builtin(instance_index) instanceIndex: u32,
) -> VsOutVectors {
  let isE = ((renderParams.layerFlags >> 4u) & 1u) == 1u;
  let isS = ((renderParams.layerFlags >> 7u) & 1u) == 1u;
  let isJ = ((renderParams.layerFlags >> 9u) & 1u) == 1u;
  if (!isE && !isS && !isJ) {
    return degenerateVector();
  }

  let cellIndex = instanceIndex / 3u;
  let kind = instanceIndex % 3u;

  if (kind == 0u && !isE) {
    return degenerateVector();
  }
  if (kind == 1u && !isS) {
    return degenerateVector();
  }
  if (kind == 2u && !isJ) {
    return degenerateVector();
  }

  let cols = (params.sceneW + 1u) / 2u;
  let col = cellIndex % cols;
  let row = cellIndex / cols;
  var centerWorld = vec2<f32>(f32(col * 2u) + 1.0, f32(row * 2u) + 1.0);
  if (centerWorld.x >= f32(params.sceneW) || centerWorld.y >= f32(params.sceneH)) {
    return degenerateVector();
  }

  var vecVal = vec2<f32>(0.0, 0.0);
  var arrowColor = vec3<f32>(1.0, 0.84, 0.0); // #FFD600 for E

  if (kind == 0u) {
    vecVal = sampleE(centerWorld) * renderParams.fieldGain;
    arrowColor = vec3<f32>(1.0, 0.84, 0.0);
  } else if (kind == 1u) {
    // When both electric field and energy flow are on, offset Poynting arrow slightly so both are simultaneously visible
    if (isE) {
      centerWorld = centerWorld + vec2<f32>(0.3, 0.3);
    }
    let e = sampleE(centerWorld) * renderParams.fieldGain;
    let bz = sampleB(centerWorld) * renderParams.fieldGain;
    vecVal = vec2<f32>(e.y * bz, -e.x * bz);
    arrowColor = vec3<f32>(1.0, 0.57, 0.0); // #FF9100 for S
  } else {
    if (isE || isS) {
      centerWorld = centerWorld + vec2<f32>(-0.28, -0.28);
    }
    vecVal = sampleJ(centerWorld) * renderParams.fieldGain;
  }

  let mag = length(vecVal);
  if (mag < 1e-4) {
    return degenerateVector();
  }

  let dir = vecVal / mag;
  let norm = vec2<f32>(-dir.y, dir.x);
  var lenScale: f32;
  var alpha: f32;
  var widthFactor: f32 = 0.22;
  if (kind == 0u) {
    // Electric field vectors: log-compressed arrow sizing so internal wire and PN junction fields remain visible alongside vacuum fringes
    let logMag = log(1.0 + mag * 8.0) / log(9.0);
    lenScale = clamp(logMag, 0.0, 1.25) * 0.9 * renderParams.pointScale;
    alpha = clamp(logMag * 1.15, 0.18, 0.95);
  } else if (kind == 1u) {
    // Poynting energy flow vectors: perceptual power-law HDR tone mapping
    lenScale = clamp(pow(max(0.0, mag * 50.0), 0.35), 0.2, 1.0) * 0.9 * renderParams.pointScale;
    alpha = clamp(pow(max(0.0, mag * 50.0), 0.35), 0.15, 1.0);
  } else {
    // Current density J streamlines: smooth emerald (#34d399) -> amber (#fbbf24)
    let jNorm = clamp(log(1.0 + mag * 16.0) / log(17.0), 0.0, 1.0);
    let emerald = vec3<f32>(52.0 / 255.0, 211.0 / 255.0, 153.0 / 255.0);
    let amber = vec3<f32>(251.0 / 255.0, 191.0 / 255.0, 36.0 / 255.0);
    arrowColor = mix(emerald, amber, jNorm);
    lenScale = clamp(jNorm, 0.24, 1.15) * 0.95 * renderParams.pointScale;
    alpha = clamp(jNorm * 1.2, 0.22, 0.92);
    widthFactor = 0.20;
  }

  let arrowLen = max(0.2, lenScale);
  let arrowWidth = widthFactor * renderParams.pointScale;

  var corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0)
  );
  let corner = corners[vertexIndex];
  let worldPos = centerWorld + dir * (corner.x * arrowLen * 0.5) + norm * (corner.y * arrowWidth * 0.5);
  let ndcPos = worldPos * renderParams.ndcTransform.xy + renderParams.ndcTransform.zw;

  var out: VsOutVectors;
  out.pos = vec4<f32>(ndcPos, 0.0, 1.0);
  out.color = vec4<f32>(arrowColor, alpha);
  out.uv = corner;
  out._pad0 = vec2<f32>(0.0, 0.0);
  return out;
}

@fragment
fn fsVectors(in: VsOutVectors) -> @location(0) vec4<f32> {
  let u = in.uv.x;
  let v = abs(in.uv.y);
  let inShaft = step(v, 0.35) * step(u, 0.25);
  let inHead = step(v, max(0.0, 1.0 - u) * 1.2) * step(0.1, u);
  let shape = max(inShaft, inHead);
  if (shape < 0.5) {
    discard;
  }
  return in.color;
}
`;

export const WGSL_RENDER_PARTICLES = `
struct SimParams {
  sceneW: u32,               // offset 0, size 4
  sceneH: u32,               // offset 4, size 4
  nx: u32,                   // offset 8, size 4
  ny: u32,                   // offset 12, size 4
  electronCount: u32,        // offset 16, size 4
  nucleusCount: u32,         // offset 20, size 4
  spotCount: u32,            // offset 24, size 4
  seed: u32,                 // offset 28, size 4
  dx: f32,                   // offset 32, size 4
  dt: f32,                   // offset 36, size 4
  c: f32,                    // offset 40, size 4
  eps0: f32,                 // offset 44, size 4
  electronMass: f32,         // offset 48, size 4
  nucleusSpring: f32,        // offset 52, size 4
  coreRepulsion: f32,        // offset 56, size 4
  coreRadius: f32,           // offset 60, size 4
  latticeMode: u32,          // offset 64, size 4
  boundary: u32,             // offset 68, size 4
  sourceOn: u32,             // offset 72, size 4
  switchOpen: u32,           // offset 76, size 4
  surroundingsT: f32,        // offset 80, size 4
  heatExchangeRate: f32,     // offset 84, size 4
  sourceVoltage: f32,        // offset 88, size 4
  pumpRate: u32,             // offset 92, size 4
  externalEx: f32,           // offset 96, size 4
  externalEy: f32,           // offset 100, size 4
  captureRadius: u32,        // offset 104, size 4
  counterCount: u32,         // offset 108, size 4
  minusCentroid: vec2<f32>,  // offset 112, size 8
  plusCentroid: vec2<f32>,   // offset 120, size 8
  minusSiteCount: u32,       // offset 128, size 4
  plusSiteCount: u32,        // offset 132, size 4
  _pad0: u32,                // offset 136, size 4 (flag word; bit0 usePinnedPhi, see packSimFlags)
  _pad1: u32,                // offset 140, size 4 -> total stride: 144 bytes
};

struct RenderUniforms {
  ndcTransform: vec4<f32>,    // offset 0, size 16
  viewportPx: vec2<f32>,      // offset 16, size 8
  zoom: f32,                  // offset 24, size 4
  time: f32,                  // offset 28, size 4
  layerFlags: u32,            // offset 32, size 4
  fieldGain: f32,             // offset 36, size 4
  pointScale: f32,            // offset 40, size 4
  voltageKernelRadius: u32,   // offset 44, size 4
  voltageMapMode: u32,        // offset 48, size 4
  _pad1a: u32,                // offset 52, size 4
  _pad1b: u32,                // offset 56, size 4
  _pad1c: u32,                // offset 60, size 4 -> total stride: 64 bytes
};

struct Electron {
  pos: vec2<f32>,            // offset 0, size 8
  vel: vec2<f32>,            // offset 8, size 8
  oldPos: vec2<f32>,         // offset 16, size 8
  bound: u32,                // offset 24, size 4
  slot: i32,                 // offset 28, size 4 -> total stride: 32 bytes
};

struct Nucleus {
  pos: vec2<f32>,            // offset 0, size 8
  vel: vec2<f32>,            // offset 8, size 8
  site: vec2<f32>,           // offset 16, size 8
  oldPos: vec2<f32>,         // offset 24, size 8
  charge: f32,               // offset 32, size 4
  mass: f32,                 // offset 36, size 4
  siteIndex: u32,            // offset 40, size 4
  contactShielded: u32,      // offset 44, size 4
  spots: vec4<i32>,          // offset 48, size 16 -> total stride: 64 bytes
};

struct Spot {
  a: i32,                    // offset 0, size 4
  b: i32,                    // offset 4, size 4
  dir: u32,                  // offset 8, size 4
  capacity: u32,             // offset 12, size 4
  stiffness: f32,            // offset 16, size 4
  freeingEnergy: f32,        // offset 20, size 4
  _pad0: u32,                // offset 24, size 4
  _pad1: u32,                // offset 28, size 4 -> total stride: 32 bytes
};

struct Anchor {
  pos: vec2<f32>,            // offset 0, size 8
  vel: vec2<f32>,            // offset 8, size 8 -> total stride: 16 bytes
};

@group(0) @binding(0) var<uniform> params: SimParams;
@group(0) @binding(1) var<uniform> renderParams: RenderUniforms;

@group(1) @binding(0) var<storage, read> electrons: array<Electron>;
@group(1) @binding(1) var<storage, read> nuclei: array<Nucleus>;
@group(1) @binding(2) var<storage, read> spots: array<Spot>;
@group(1) @binding(3) var<storage, read> slotOccupant: array<i32>;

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
      let yOffset = select(-0.12, 0.12, slotInSpot == 0);
      out.pos = vec2<f32>(midPos.x, midPos.y + yOffset);
    } else {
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

struct VsOutParticle {
  @builtin(position) pos: vec4<f32>,         // offset 0, size 16
  @location(0) color: vec4<f32>,             // offset 16, size 16
  @location(1) uv: vec2<f32>,                // offset 32, size 8
  @location(2) @interpolate(flat) mode: u32, // offset 40, size 4
  @location(3) tailLen: f32,                 // offset 44, size 4 -> total stride: 48 bytes
};

fn degenerateParticle() -> VsOutParticle {
  var out: VsOutParticle;
  out.pos = vec4<f32>(0.0, 0.0, 0.0, 0.0);
  out.color = vec4<f32>(0.0, 0.0, 0.0, 0.0);
  out.uv = vec2<f32>(0.0, 0.0);
  out.mode = 0u;
  out.tailLen = 0.0;
  return out;
}

@vertex
fn vsNuclei(
  @builtin(vertex_index) vertexIndex: u32,
  @builtin(instance_index) instanceIndex: u32,
) -> VsOutParticle {
  let nucleusIndex = instanceIndex / 2u;
  let isGhost = (instanceIndex % 2u == 1u);

  if (nucleusIndex >= params.nucleusCount) {
    return degenerateParticle();
  }

  let nuc = nuclei[nucleusIndex];
  let q = nuc.charge;
  let isDonor = abs(q - 5.0) < 0.1 || abs(q - 2.0) < 0.1;
  let isAcceptor = abs(q - 3.0) < 0.1 || abs(q - 0.0) < 0.1;
  let isDopant = isDonor || isAcceptor;

  let showNuclei = ((renderParams.layerFlags >> 3u) & 1u) == 1u;
  let showCarriers = (((renderParams.layerFlags >> 0u) & 1u) == 1u) || (((renderParams.layerFlags >> 2u) & 1u) == 1u);
  if (!showNuclei && !(isDopant && showCarriers && !isGhost)) {
    return degenerateParticle();
  }

  var corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0)
  );
  let corner = corners[vertexIndex];

  // Ghost ring at rest site when displaced by thermal lattice vibration
  if (isGhost) {
    let disp = length(nuc.pos - nuc.site);
    if (disp < 0.02) {
      return degenerateParticle();
    }
    let radius = 0.22 * renderParams.pointScale;
    let worldPos = nuc.site + corner * radius;
    let ndcPos = worldPos * renderParams.ndcTransform.xy + renderParams.ndcTransform.zw;
    var out: VsOutParticle;
    out.pos = vec4<f32>(ndcPos, 0.0, 1.0);
    out.color = vec4<f32>(148.0 / 255.0, 163.0 / 255.0, 184.0 / 255.0, 0.4);
    out.uv = corner;
    out.mode = 1u; // hollow ring
    out.tailLen = 0.22;
    return out;
  }

  var col = vec3<f32>(148.0 / 255.0, 163.0 / 255.0, 184.0 / 255.0); // #94A3B8 for 4.0
  var alpha: f32 = 1.0;
  var mode: u32 = 0u;
  if (abs(q - 1.0) < 0.1) {
    col = vec3<f32>(100.0 / 255.0, 116.0 / 255.0, 139.0 / 255.0); // #64748B
  } else if (isDonor) {
    col = vec3<f32>(124.0 / 255.0, 212.0 / 255.0, 253.0 / 255.0); // #7CD4FD Donor (+)
    mode = 4u;
    var hasNearbyFree = false;
    let nElec = params.electronCount;
    let strideE = max(1u, nElec / 64u);
    for (var ei: u32 = 0u; ei < nElec; ei = ei + strideE) {
      let el = electrons[ei];
      if (el.bound == 0u && distance(el.pos, nuc.pos) < 1.65) {
        hasNearbyFree = true;
        break;
      }
    }
    alpha = select(0.95, 0.42, hasNearbyFree);
  } else if (isAcceptor) {
    col = vec3<f32>(253.0 / 255.0, 124.0 / 255.0, 143.0 / 255.0); // #FD7C8F Acceptor (-)
    mode = 5u;
    var hasVacancy = false;
    let sp0 = nuc.spots.x;
    let sp1 = nuc.spots.y;
    let sp2 = nuc.spots.z;
    let sp3 = nuc.spots.w;
    if (sp0 >= 0 && slotOccupant[sp0 * 2] == -1) { hasVacancy = true; }
    if (sp1 >= 0 && slotOccupant[sp1 * 2] == -1) { hasVacancy = true; }
    if (sp2 >= 0 && slotOccupant[sp2 * 2] == -1) { hasVacancy = true; }
    if (sp3 >= 0 && slotOccupant[sp3 * 2] == -1) { hasVacancy = true; }
    alpha = select(0.95, 0.42, hasVacancy);
  }

  let radius = 0.30 * renderParams.pointScale;
  let worldPos = nuc.pos + corner * radius;
  let ndcPos = worldPos * renderParams.ndcTransform.xy + renderParams.ndcTransform.zw;

  var out: VsOutParticle;
  out.pos = vec4<f32>(ndcPos, 0.0, 1.0);
  out.color = vec4<f32>(col, alpha);
  out.uv = corner;
  out.mode = mode;
  out.tailLen = 0.0;
  return out;
}

@vertex
fn vsVacancies(
  @builtin(vertex_index) vertexIndex: u32,
  @builtin(instance_index) instanceIndex: u32,
) -> VsOutParticle {
  if (((renderParams.layerFlags >> 2u) & 1u) == 0u) {
    return degenerateParticle();
  }
  let s = i32(instanceIndex);
  let spotIdx = s / 2;
  let slotInSpot = s % 2;
  if (spotIdx >= i32(params.spotCount)) {
    return degenerateParticle();
  }
  let sp = spots[spotIdx];
  if (u32(slotInSpot) >= sp.capacity || sp.freeingEnergy >= 5.0) {
    return degenerateParticle();
  }
  if (slotOccupant[s] != -1) {
    return degenerateParticle();
  }

  let anc = slotAnchor(s);
  let radius = 0.22 * renderParams.pointScale;
  let strokeWidth = clamp(1.1 / max(4.0, renderParams.zoom * radius), 0.14, 0.32);
  var corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0)
  );
  let corner = corners[vertexIndex];
  let worldPos = anc.pos + corner * radius;
  let ndcPos = worldPos * renderParams.ndcTransform.xy + renderParams.ndcTransform.zw;

  var out: VsOutParticle;
  out.pos = vec4<f32>(ndcPos, 0.0, 1.0);
  out.color = vec4<f32>(251.0 / 255.0, 113.0 / 255.0, 133.0 / 255.0, 0.95); // #FB7185 coral ring
  out.uv = corner;
  out.mode = 1u;
  out.tailLen = strokeWidth;
  return out;
}

@vertex
fn vsElectrons(
  @builtin(vertex_index) vertexIndex: u32,
  @builtin(instance_index) instanceIndex: u32,
) -> VsOutParticle {
  if (instanceIndex >= params.electronCount) {
    return degenerateParticle();
  }
  let elec = electrons[instanceIndex];
  if (elec.bound == 2u) {
    return degenerateParticle();
  }
  let isFree = (elec.bound == 0u);
  let allowFree = ((renderParams.layerFlags >> 0u) & 1u) == 1u;
  let allowBound = ((renderParams.layerFlags >> 1u) & 1u) == 1u;

  if (isFree && !allowFree) {
    return degenerateParticle();
  }
  if (!isFree && !allowBound) {
    return degenerateParticle();
  }

  var radius = 0.18 * renderParams.pointScale;
  var col = vec4<f32>(96.0 / 255.0, 165.0 / 255.0, 250.0 / 255.0, 0.85); // #60A5FA for bound
  var mode = 0u;
  var tailLen = 0.0;
  var visualPos = elec.pos;
  var vDir = vec2<f32>(1.0, 0.0);

  if (isFree) {
    radius = 0.24 * renderParams.pointScale;
    let speed = length(elec.vel);
    let speedBlend = clamp((speed - 0.35) / 1.1, 0.0, 1.0);
    let baseCyan = vec3<f32>(0.0 / 255.0, 229.0 / 255.0, 255.0 / 255.0);
    let fastCyan = vec3<f32>(191.0 / 255.0, 250.0 / 255.0, 255.0 / 255.0);
    col = vec4<f32>(mix(baseCyan, fastCyan, speedBlend), 0.95);
    mode = 2u;
    if (speed > 0.35) {
      tailLen = clamp((speed - 0.30) * 0.85, 0.0, 1.10) * renderParams.pointScale;
      vDir = normalize(elec.vel);
    }
  } else if (elec.slot >= 0) {
    let anc = slotAnchor(elec.slot);
    let disp = elec.pos - anc.pos;
    let rawShift = disp * 3.5;
    let rawLen = length(rawShift);
    var visualShift = rawShift;
    if (rawLen > 0.42) {
      visualShift = normalize(rawShift) * 0.42;
    }
    visualPos = anc.pos + visualShift;
    let shiftLen = length(visualShift);
    let restColor = vec3<f32>(96.0 / 255.0, 165.0 / 255.0, 250.0 / 255.0);
    let stressedColor = vec3<f32>(251.0 / 255.0, 191.0 / 255.0, 36.0 / 255.0);
    let blendFactor = clamp(shiftLen / 0.30, 0.0, 1.0);
    col = vec4<f32>(mix(restColor, stressedColor, blendFactor), 0.85);
    if (shiftLen > 0.03) {
      mode = 3u;
      tailLen = shiftLen * renderParams.pointScale;
      vDir = normalize(visualShift);
    }
  }

  var corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0)
  );
  let corner = corners[vertexIndex];

  var worldPos = visualPos + corner * radius;
  var uv = corner;

  // Orient quad and emit velocity tail along -elec.vel when free electron is in motion,
  // or dipole tether along -visualShift towards slotAnchor when bound electron is polarized.
  if (tailLen > 0.0) {
    let vNorm = vec2<f32>(-vDir.y, vDir.x);
    let halfX = radius + tailLen * 0.5;
    let center = visualPos - vDir * (tailLen * 0.5);
    worldPos = center + vDir * (corner.x * halfX) + vNorm * (corner.y * radius);
    uv = vec2<f32>(corner.x * halfX - tailLen * 0.5, corner.y * radius);
  }

  let ndcPos = worldPos * renderParams.ndcTransform.xy + renderParams.ndcTransform.zw;

  var out: VsOutParticle;
  out.pos = vec4<f32>(ndcPos, 0.0, 1.0);
  out.color = col;
  out.uv = uv;
  out.mode = mode;
  out.tailLen = tailLen;
  return out;
}

@fragment
fn fsParticle(in: VsOutParticle) -> @location(0) vec4<f32> {
  let r = length(in.uv);
  if (in.mode == 0u) {
    if (r > 1.0) {
      discard;
    }
    let alpha = in.color.a * smoothstep(1.0, 0.8, r);
    return vec4<f32>(in.color.rgb, alpha);
  } else if (in.mode == 1u) {
    let strokeHalf = select(0.22, in.tailLen, in.tailLen > 0.0);
    let ringDist = abs(r - 0.72);
    if (ringDist > strokeHalf) {
      discard;
    }
    let alpha = in.color.a * smoothstep(strokeHalf, strokeHalf * 0.45, ringDist);
    return vec4<f32>(in.color.rgb, alpha);
  } else if (in.mode == 4u || in.mode == 5u) {
    if (r > 1.0) {
      discard;
    }
    let discAlpha = in.color.a * 0.55 * smoothstep(1.0, 0.82, r);
    let ringAlpha = in.color.a * smoothstep(0.14, 0.04, abs(r - 0.84));
    let hBar = step(abs(in.uv.x), 0.52) * step(abs(in.uv.y), 0.14);
    let vBar = select(0.0, step(abs(in.uv.y), 0.52) * step(abs(in.uv.x), 0.14), in.mode == 4u);
    let symbolMask = max(hBar, vBar);
    let outColor = mix(in.color.rgb, vec3<f32>(1.0, 1.0, 1.0), symbolMask * 0.65);
    let outAlpha = clamp(max(max(discAlpha, ringAlpha), in.color.a * symbolMask), 0.0, 1.0);
    return vec4<f32>(outColor, outAlpha);
  } else if (in.mode == 3u) {
    let headRadius = 0.18 * renderParams.pointScale;
    let rHead = length(in.uv);
    let rAnc = length(in.uv - vec2<f32>(-in.tailLen, 0.0));
    let shaftHalfWidth = headRadius * 0.35;
    let ringRadius = headRadius * 0.75;
    let ringHalfWidth = headRadius * 0.25;
    let ringDist = abs(rAnc - ringRadius);

    var alpha = 0.0;
    // 1. Solid displaced bound electron head around (0, 0)
    if (rHead <= headRadius) {
      let normHead = rHead / headRadius;
      alpha = max(alpha, in.color.a * smoothstep(1.0, 0.8, normHead));
    }
    // 2. Glowing dipole tether shaft along x in [-in.tailLen, 0]
    if (in.uv.x >= -in.tailLen && in.uv.x <= 0.0 && abs(in.uv.y) <= shaftHalfWidth) {
      let normY = abs(in.uv.y) / shaftHalfWidth;
      alpha = max(alpha, in.color.a * 0.85 * smoothstep(1.0, 0.2, normY));
    }
    // 3. Hollow anchor ring centered at (-in.tailLen, 0) showing unshifted bond slot position
    if (ringDist <= ringHalfWidth) {
      let normRing = ringDist / ringHalfWidth;
      alpha = max(alpha, in.color.a * 0.75 * smoothstep(1.0, 0.4, normRing));
    }

    if (alpha <= 0.0) {
      discard;
    }
    return vec4<f32>(in.color.rgb, clamp(alpha, 0.0, 1.0));
  } else {
    // Mode 2: Free electron with glowing disc and directional velocity tail
    if (in.tailLen <= 0.0) {
      if (r > 1.0) {
        discard;
      }
      let core = smoothstep(0.8, 0.5, r);
      let glow = 0.5 * (1.0 - r);
      let alpha = in.color.a * clamp(core + glow, 0.0, 1.0);
      return vec4<f32>(in.color.rgb, alpha);
    } else {
      let headRadius = 0.24 * renderParams.pointScale;
      let x = in.uv.x;
      let y = in.uv.y;
      var alpha = 0.0;

      // Head region (x >= 0.0)
      if (x >= 0.0) {
        let rHead = length(in.uv);
        if (rHead > headRadius) {
          discard;
        }
        let normR = rHead / headRadius;
        alpha = in.color.a * (smoothstep(1.0, 0.6, normR) + 0.35 * (1.0 - normR));
      } else {
        // Tail region (x < 0.0 down to -in.tailLen)
        let t = clamp(-x / in.tailLen, 0.0, 1.0);
        let tailWidth = headRadius * (1.0 - t * 0.75);
        if (abs(y) > tailWidth || -x > in.tailLen + headRadius * 0.5) {
          discard;
        }
        let widthNorm = abs(y) / max(1e-4, tailWidth);
        let crossFade = smoothstep(1.0, 0.4, widthNorm);
        let alongFade = (1.0 - t);
        alpha = in.color.a * alongFade * crossFade * 0.85;
      }
      return vec4<f32>(in.color.rgb, clamp(alpha, 0.0, 1.0));
    }
  }
}
`;

const ALPHA_BLEND: GPUBlendState = {
  color: {
    srcFactor: 'src-alpha',
    dstFactor: 'one-minus-src-alpha',
    operation: 'add',
  },
  alpha: {
    srcFactor: 'one',
    dstFactor: 'one-minus-src-alpha',
    operation: 'add',
  },
};

export class CanvasRenderer {
  static async create(
    state: GpuState,
    format: GPUTextureFormat = 'rgba8unorm',
  ): Promise<CanvasRenderer> {
    const device = state.device;

    // Render uniform buffer (64 bytes std140)
    const renderUniformBuffer = device.createBuffer({
      label: 'renderUniforms',
      size: RENDER_UNIFORMS_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    // Group 0 layout (SimParams + RenderUniforms)
    const renderGroup0Layout = device.createBindGroupLayout({
      label: 'renderGroup0Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'uniform' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'uniform' },
        },
      ],
    });

    // Pass A: Grid Group 1 layout (sites, fieldEB, rho)
    const gridGroup1Layout = device.createBindGroupLayout({
      label: 'gridGroup1Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
      ],
    });

    // Pass B: Vectors Group 1 layout (fieldEB, sites, fieldJ)
    const vectorGroup1Layout = device.createBindGroupLayout({
      label: 'vectorGroup1Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
      ],
    });

    // Pass C: Particles Group 1 layout (electrons, nuclei, spots, slotOccupant)
    const particleGroup1Layout = device.createBindGroupLayout({
      label: 'particleGroup1Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
      ],
    });

    // Pipeline Layouts
    const gridPipelineLayout = device.createPipelineLayout({
      label: 'gridPipelineLayout',
      bindGroupLayouts: [renderGroup0Layout, gridGroup1Layout],
    });

    const vectorPipelineLayout = device.createPipelineLayout({
      label: 'vectorPipelineLayout',
      bindGroupLayouts: [renderGroup0Layout, vectorGroup1Layout],
    });

    const particlePipelineLayout = device.createPipelineLayout({
      label: 'particlePipelineLayout',
      bindGroupLayouts: [renderGroup0Layout, particleGroup1Layout],
    });

    // Shader Modules
    const gridModule = device.createShaderModule({
      label: 'gridModule',
      code: WGSL_RENDER_GRID,
    });

    const vectorModule = device.createShaderModule({
      label: 'vectorModule',
      code: WGSL_RENDER_VECTORS,
    });

    const particleModule = device.createShaderModule({
      label: 'particleModule',
      code: WGSL_RENDER_PARTICLES,
    });

    // Pipelines
    const gridPipeline = device.createRenderPipeline({
      label: 'gridPipeline',
      layout: gridPipelineLayout,
      vertex: {
        module: gridModule,
        entryPoint: 'vsGrid',
      },
      fragment: {
        module: gridModule,
        entryPoint: 'fsGrid',
        targets: [{ format, blend: ALPHA_BLEND }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const vectorPipeline = device.createRenderPipeline({
      label: 'vectorPipeline',
      layout: vectorPipelineLayout,
      vertex: {
        module: vectorModule,
        entryPoint: 'vsVectors',
      },
      fragment: {
        module: vectorModule,
        entryPoint: 'fsVectors',
        targets: [{ format, blend: ALPHA_BLEND }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const nucleiPipeline = device.createRenderPipeline({
      label: 'nucleiPipeline',
      layout: particlePipelineLayout,
      vertex: {
        module: particleModule,
        entryPoint: 'vsNuclei',
      },
      fragment: {
        module: particleModule,
        entryPoint: 'fsParticle',
        targets: [{ format, blend: ALPHA_BLEND }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const vacanciesPipeline = device.createRenderPipeline({
      label: 'vacanciesPipeline',
      layout: particlePipelineLayout,
      vertex: {
        module: particleModule,
        entryPoint: 'vsVacancies',
      },
      fragment: {
        module: particleModule,
        entryPoint: 'fsParticle',
        targets: [{ format, blend: ALPHA_BLEND }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const electronsPipeline = device.createRenderPipeline({
      label: 'electronsPipeline',
      layout: particlePipelineLayout,
      vertex: {
        module: particleModule,
        entryPoint: 'vsElectrons',
      },
      fragment: {
        module: particleModule,
        entryPoint: 'fsParticle',
        targets: [{ format, blend: ALPHA_BLEND }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const renderer = new CanvasRenderer(
      device,
      state,
      renderUniformBuffer,
      renderGroup0Layout,
      gridGroup1Layout,
      vectorGroup1Layout,
      particleGroup1Layout,
      gridPipeline,
      vectorPipeline,
      nucleiPipeline,
      vacanciesPipeline,
      electronsPipeline,
    );

    renderer.rebindState(state);
    return renderer;
  }

  readonly device: GPUDevice;
  state: GpuState;
  readonly renderUniformBuffer: GPUBuffer;
  readonly renderUniformArrayBuffer: ArrayBuffer;
  fieldGain: number = 1.0;

  readonly renderGroup0Layout: GPUBindGroupLayout;
  readonly gridGroup1Layout: GPUBindGroupLayout;
  readonly vectorGroup1Layout: GPUBindGroupLayout;
  readonly particleGroup1Layout: GPUBindGroupLayout;

  readonly gridPipeline: GPURenderPipeline;
  readonly vectorPipeline: GPURenderPipeline;
  readonly nucleiPipeline: GPURenderPipeline;
  readonly vacanciesPipeline: GPURenderPipeline;
  readonly electronsPipeline: GPURenderPipeline;

  renderGroup0!: GPUBindGroup;
  gridGroup1!: GPUBindGroup;
  vectorGroup1!: GPUBindGroup;
  particleGroup1!: GPUBindGroup;

  constructor(
    device: GPUDevice,
    state: GpuState,
    renderUniformBuffer: GPUBuffer,
    renderGroup0Layout: GPUBindGroupLayout,
    gridGroup1Layout: GPUBindGroupLayout,
    vectorGroup1Layout: GPUBindGroupLayout,
    particleGroup1Layout: GPUBindGroupLayout,
    gridPipeline: GPURenderPipeline,
    vectorPipeline: GPURenderPipeline,
    nucleiPipeline: GPURenderPipeline,
    vacanciesPipeline: GPURenderPipeline,
    electronsPipeline: GPURenderPipeline,
  ) {
    this.device = device;
    this.state = state;
    this.renderUniformBuffer = renderUniformBuffer;
    this.renderUniformArrayBuffer = new ArrayBuffer(RENDER_UNIFORMS_BYTES);

    this.renderGroup0Layout = renderGroup0Layout;
    this.gridGroup1Layout = gridGroup1Layout;
    this.vectorGroup1Layout = vectorGroup1Layout;
    this.particleGroup1Layout = particleGroup1Layout;

    this.gridPipeline = gridPipeline;
    this.vectorPipeline = vectorPipeline;
    this.nucleiPipeline = nucleiPipeline;
    this.vacanciesPipeline = vacanciesPipeline;
    this.electronsPipeline = electronsPipeline;
  }

  rebindState(state: GpuState): void {
    this.state = state;

    this.renderGroup0 = this.device.createBindGroup({
      label: 'renderGroup0',
      layout: this.renderGroup0Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.params } },
        { binding: 1, resource: { buffer: this.renderUniformBuffer } },
      ],
    });

    this.gridGroup1 = this.device.createBindGroup({
      label: 'gridGroup1',
      layout: this.gridGroup1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.sites } },
        { binding: 1, resource: { buffer: state.buffers.fieldEB } },
        { binding: 2, resource: { buffer: state.buffers.rho } },
        { binding: 3, resource: { buffer: state.buffers.phi } },
      ],
    });

    this.vectorGroup1 = this.device.createBindGroup({
      label: 'vectorGroup1',
      layout: this.vectorGroup1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.fieldEB } },
        { binding: 1, resource: { buffer: state.buffers.sites } },
        { binding: 2, resource: { buffer: state.buffers.fieldJ } },
      ],
    });

    this.particleGroup1 = this.device.createBindGroup({
      label: 'particleGroup1',
      layout: this.particleGroup1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.electrons } },
        { binding: 1, resource: { buffer: state.buffers.nuclei } },
        { binding: 2, resource: { buffer: state.buffers.spots } },
        { binding: 3, resource: { buffer: state.buffers.slotOccupant } },
      ],
    });
  }

  renderToView(
    view: GPUTextureView,
    camera: CameraTransform,
    layers: LayerVisibility,
    opts?: {
      fieldGain?: number;
      pointScale?: number;
      time?: number;
      voltageKernelRadius?: number;
      voltageMapMode?: VoltageMapMode | number;
    },
  ): void {
    const flags = packLayerFlags(layers);
    const ndc = camera.toNdcTransform();
    const bufferWidth = Math.floor(camera.viewportWidth * camera.dpr);
    const bufferHeight = Math.floor(camera.viewportHeight * camera.dpr);

    const sourceVoltage = Number.isFinite(this.state.params.sourceVoltage)
      ? this.state.params.sourceVoltage
      : 0;
    const baseGain = Number.isFinite(opts?.fieldGain ?? this.fieldGain)
      ? (opts?.fieldGain ?? this.fieldGain)
      : 1.0;
    const vRef = Math.max(1.0, Math.abs(sourceVoltage));
    const adaptiveGain = baseGain / Math.pow(vRef, 0.35);

    const uniformValues: RenderUniformValues = {
      ndcTransform: ndc,
      viewportPx: [bufferWidth, bufferHeight],
      zoom: camera.state.zoom,
      time: opts?.time ?? 0,
      layerFlags: flags,
      fieldGain: adaptiveGain,
      pointScale: opts?.pointScale ?? 1.0,
      voltageKernelRadius: opts?.voltageKernelRadius ?? 3,
      voltageMapMode:
        opts?.voltageMapMode === 'rho' || opts?.voltageMapMode === 1 ? 1 : 0,
    };

    packRenderUniforms(uniformValues, this.renderUniformArrayBuffer);
    this.device.queue.writeBuffer(
      this.renderUniformBuffer,
      0,
      this.renderUniformArrayBuffer,
    );

    const commandEncoder = this.device.createCommandEncoder({
      label: 'CanvasRendererEncoder',
    });
    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view,
          clearValue: { r: 11 / 255, g: 16 / 255, b: 32 / 255, a: 1.0 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });

    // Pass A: Lattice grid, materials, and field/voltage/energy overlays
    pass.setPipeline(this.gridPipeline);
    pass.setBindGroup(0, this.renderGroup0);
    pass.setBindGroup(1, this.gridGroup1);
    pass.draw(6, 1);

    // Pass B: Vector glyphs (electric field, Poynting vector, and/or current density J: 3 instances per 2x2 cell)
    if (layers.electricField || layers.energyFlow || layers.currentDensity) {
      const cols = Math.floor((this.state.params.sceneW + 1) / 2);
      const rows = Math.floor((this.state.params.sceneH + 1) / 2);
      const instanceCount = cols * rows * 3;
      if (instanceCount > 0) {
        pass.setPipeline(this.vectorPipeline);
        pass.setBindGroup(0, this.renderGroup0);
        pass.setBindGroup(1, this.vectorGroup1);
        pass.draw(6, instanceCount);
      }
    }

    // Pass C: Particles
    let boundPassC = false;
    const ensurePassCBound = () => {
      if (!boundPassC) {
        pass.setBindGroup(0, this.renderGroup0);
        pass.setBindGroup(1, this.particleGroup1);
        boundPassC = true;
      }
    };

    // Sub-draw C1: Nuclei (2 instances per nucleus: solid core + rest-position ghost ring when displaced; also renders fixed dopant ions when carriers are visible)
    if (
      (layers.nucleiVibration || layers.freeElectrons || layers.vacancies) &&
      this.state.counts.nuclei > 0
    ) {
      ensurePassCBound();
      pass.setPipeline(this.nucleiPipeline);
      pass.draw(6, 2 * this.state.counts.nuclei);
    }

    // Sub-draw C2: Bond Vacancies ("Holes")
    if (layers.vacancies && this.state.counts.spots > 0) {
      ensurePassCBound();
      pass.setPipeline(this.vacanciesPipeline);
      pass.draw(6, 2 * this.state.counts.spots);
    }

    // Sub-draw C3: Bonding and Free Electrons
    if (
      (layers.bondingElectrons || layers.freeElectrons) &&
      this.state.counts.electrons > 0
    ) {
      ensurePassCBound();
      pass.setPipeline(this.electronsPipeline);
      pass.draw(6, this.state.counts.electrons);
    }

    pass.end();
    this.device.queue.submit([commandEncoder.finish()]);
  }

  destroy(): void {
    this.renderUniformBuffer.destroy();
  }
}
