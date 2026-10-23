# ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles
- **Status:** Accepted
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
