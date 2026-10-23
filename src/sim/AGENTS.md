# AGENTS.md — Simulation Core (`src/sim/`)

## Local Physics Invariants
- **Stability Gate**: Every time step must obey CFL ($\Delta t < \Delta x / v_{\max}$) and plasma frequency ($\omega_p \Delta t \le 0.2$).
- **Yee FDTD Grid**: Maxwell equations evolve $E_x, E_y, B_z$ on a staggered Yee grid with slowed light speed ($c = 10$).
- **Interface Permittivity**: Inter-cell permittivity uses harmonic mean across dielectric/conductor faces.
- **Charge Conservation**: Current deposition strictly follows Esirkepov discrete continuity.
- **Holes**: Holes are empty covalent bond slots in the lattice, NEVER autonomous particles.
- **Boundaries**: Outer grid boundaries enforce first-order Mur ABC with perimeter magnetic damping sponge.
