# ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping
- **Status:** DISPUTED / LIKELY SUPERSEDED. Commit 257a037 removed wall restitution, phonon drag and boundary core force from the engine (elastic walls now). Do NOT treat this ADR or its 'Rejected Alternatives' as current. See docs/KNOWN-INCONSISTENCIES.md.
- **Source Modules:** `src/sim/forces.ts`, `src/sim/engine.ts`, `src/webgpu/stages/push.ts`

## Context
When conduction electrons undergo specular elastic reflections at conductor-dielectric or conductor-vacuum boundaries, coherent particle wavefronts bounce perpendicularly between channel walls. This excites standing plasma waves, numerical grid heating, and unphysical charge pileup along conductor edges.

## Decision
Damp boundary wave resonances through a three-part physical dissipation mechanism:
1. Inelastic wall collisions: set normal wall restitution to `WALL_RESTITUTION = 0.55` and tangential momentum transfer to `WALL_TANGENT_TRANSFER = 0.15`.
2. Optical phonon drag: when relative electron-nucleus speed exceeds `PHONON_KNEE_SPEED = 0.95`, apply a directional drag force transferring super-thermal kinetic energy into nuclear lattice vibrations.
3. Symmetrical boundary core repulsion: apply `BOUNDARY_CORE_SCALE = 0.5` from neighboring non-conducting cells, preventing electrons from sticking to boundary faces.

## Rejected Alternatives (Do Not Repeat)
- Specular elastic particle billiard reflections: Rejected because it forms persistent standing plasma waves and resonant pileup that overwhelms visual drift.
- Artificial global velocity damping: Rejected because global damping reduces DC circuit drift velocity and falsifies Ohm's law.

## Consequences & Invariants
- Normal momentum dissipation at boundaries transfers directly into lattice phonon modes (conserving total system energy).
- Physics logic must remain identical across CPU (`src/sim/forces.ts`) and GPU (`src/webgpu/stages/push.ts`).
