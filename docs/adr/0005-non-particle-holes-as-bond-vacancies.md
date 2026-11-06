# ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles
- **Status:** Accepted (CPU counterpart retired under ADR-0021)
- **Source Modules:** `src/sim/bonds.ts`, `src/sim/bondDynamics.ts`, `src/webgpu/stages/bonds.ts`

## Context
In classical textbook graphics, semiconductor holes are frequently depicted as autonomous positive mobile particles. Implementing holes as distinct particles in a microscopic PIC simulation breaks valence-band physics, prevents authentic modeling of bond saturation and donor/acceptor lattice pinning, and misrepresents the mechanism of PN junction depletion and barrier formation.

## Decision
Model holes strictly as empty valence orbital slots (`slotOccupant[slot] == -1`) on host semiconductor atoms. Positive charge belongs to the immobile donor/host nucleus, and hole mobility emerges exclusively when adjacent valence electrons hop into empty slots (`applyHopping`) via continuous harmonic attraction. Hopping electrons glide smoothly between adjacent sites without instantaneous teleportation, generating authentic net positive vacancy drift in the opposite direction.

## Rejected Alternatives (Do Not Repeat)
- Autonomous positive hole particles: Rejected because it violates solid-state physics, distorts depletion zone space-charge fields, and introduces artificial mobile positive charges into Yee Maxwell FDTD.
- Instantaneous electron position snapping during hopping: Rejected because discrete position jumps bypass the Boris pusher and excite spurious high-frequency field oscillations.

## Consequences & Invariants
- No code in the repository may instantiate or simulate positive mobile carrier particles.
- In the renderer, holes must be visualized as vacant bond orbital rings at `slotAnchor(slot).pos`, never as particle sprites.

## Amendment (October 2026) — Energy- and momentum-conserving capture and hopping
- **Capture** (damped / 1-valence regime, `applyCapture` and WGSL `captureApply`): the electron's momentum change is still absorbed by the host nucleus, but the released binding energy `dErec = Ef - k d^2 / 2 + m |v_rel|^2 / 2` is no longer added by rescaling the host nucleus velocity along its current direction (that injected momentum along the existing motion, a positive feedback that made semiconductor nuclei run away from their sites). It is deposited as a momentum-free equal-and-opposite pair kick between the host and a lattice neighbour (`capturePartner`: neighbouring site ordered by the electron's offset from the anchor), i.e. into an optical-phonon mode. If the host has no neighbouring nucleus there is no channel that conserves both energy and momentum and the electron stays free.
- **Hopping** (damped regime, `applyHopping` and WGSL `hopChoose`/`hopApply`): a bound electron is reassigned to an adjacent vacant slot only when its bond potential to the new anchor does not exceed the current one (`k' d_new^2 / 2 <= k d_curr^2 / 2`). The previous rule hopped electrons sitting next to their own anchor into a slot ~1 site away, creating up to `Ef` of potential energy from nothing; the electron was then released and re-captured every step (an electron "stuck" in place while the host lattice heated until nuclei left their cells). The released potential energy is deposited as a pair kick between the two host nuclei. Electron coordinates are still never modified (continuous gliding is preserved).

## Amendment (November 2026) — Documentation audit
- The capture amendment above names a single `capturePartner`. The code now deposits the released binding energy through `latticeSinkPairs` (`src/sim/bondDynamics.ts`, `src/webgpu/stages/bonds.ts`): it prefers the breathing mode of up to two opposite-neighbour pairs (left/right and down/up, claiming up to 4 nuclei) and falls back to the `(host, capturePartner)` pair only at interfaces. The conservation argument is unchanged: every kick is an equal-and-opposite pair, so no net momentum is injected.

## Amendment (November 2026) — CPU solver retirement
`src/sim/bondDynamics.ts` is frozen and retired under [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md). The rule that holes are empty bond slots, never particles, is unchanged and binds `src/webgpu/stages/bonds.ts`. Initial bond layout stays in the TypeScript setup layer.
