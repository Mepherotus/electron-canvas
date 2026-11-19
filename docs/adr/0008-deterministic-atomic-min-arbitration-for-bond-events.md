# ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin
- **Status:** Accepted (parity rationale retired under ADR-0021)
- **Source Modules:** `src/webgpu/stages/bonds.ts`

## Context
In parallel GPU compute passes, multiple free electron threads can simultaneously identify the same vacant bond slot as their optimal capture target. If arbitration relies on non-deterministic atomic exchanges (e.g. `atomicExchange`), the winning thread depends on hardware execution order, thread scheduling, and workgroup dispatch order, destroying cross-run determinism and breaking parity with the CPU reference engine.

## Decision
Arbitrate vacant slot claims deterministically using `atomicMin(&claims[slot], electronIndex)`. All candidate threads write their 0-indexed electron identifier into the slot's claim word using `atomicMin`. In a subsequent validation pass, each electron checks whether `claims[slot] == electronIndex`. Only the candidate with the lowest index successfully binds; all other candidates retain their free status and retry on subsequent steps, exactly matching the sequential loop ordering of the CPU engine.

## Rejected Alternatives (Do Not Repeat)
- First-come-first-served via `atomicExchange`: Rejected because warp/wavefront dispatch scheduling causes non-deterministic simulation divergence between consecutive runs on identical hardware.
- Random winner arbitration on GPU: Rejected because it prevents exact bit-level regression testing and breaks parity verification against the CPU reference engine.

## Consequences & Invariants
- Claim buffers must be cleared with sentinel value `0xFFFFFFFFu` (`NO_CLAIM`) before every arbitration pass.
- Deterministic arbitration guarantees bit-identical GPU simulation states across repeated runs with the same initial conditions and random seeds on identical GPU hardware.

## Amendment (October 2026)
- Damped-regime capture additionally claims the lattice partner nucleus (`claims[2 * spotCount + partner]`) that receives the momentum-free binding-energy pair kick, and damped-regime hops claim both host nuclei that receive the released-potential pair kick. A thread commits only if it wins every claim it made, so no nucleus is written by two threads in the same pass.

## Amendment (November 2026) — Documentation audit
- Damped-regime capture no longer claims only `claims[2 * spotCount + partner]`. `latticeSinkPairs` claims every nucleus of the breathing-mode pairs it kicks (up to 4 via `claimNucleus`) and falls back to the `(host, capturePartner)` pair at interfaces (see the ADR-0005 amendment). The rule is unchanged: a thread commits only if it wins every claim it made.

## Amendment (November 2026) — CPU solver retirement
The rejected alternative of random winner arbitration cited parity verification against the CPU reference engine. That reason lapses under [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md), but `atomicMin` arbitration stays: deterministic claims keep same-seed GPU runs reproducible, which same-seed oracles and determinism checks rely on.

## Amendment (November 2026) — Conservative transition passes and reserve claims (`PHYS-2A`)
- **Pass order and retained claims.** The `BondStage` encodes `resetClaims -> freeingChoose -> freeingApply -> captureChoose -> captureApply -> resetClaims -> hopChoose -> hopApply`. `resetClaims` is deliberately omitted between `freeingApply` and `captureChoose`, so `freeing`'s `atomicMin` claims on its host nucleus and its `3x3` Fermi/core neighborhood persist across capture arbitration; an overlapping same-step capture defers by one step (until `deposit` refreshes `rho[nRho .. 2 * nRho)`). A `freeing` claim carries a high `FREEING_FLAG` bit so `wonNucleus` masks it while `captureChoose` can detect a same-step freeing and skip the conflicting candidate; `bondChoice = -2` marks just-freed electrons so `captureChoose` skips their same-step re-capture.
- **Reserve claims.** Freeing reserves the host nucleus and `3x3` neighborhood (`claimFreeingNucleus` / `claimFreeingNeighborhood3x3`), capture reserves the target slot plus host/sink (or kick-partner) nuclei and its `3x3` neighborhood, and hopping reserves the target slot plus host and sink/partner nuclei. A thread commits only if it wins every claim it made, keeping same-seed GPU runs bit-identical.
- **Exactness.** The released energy is deposited only through momentum-free `pairKickNuclei` equal-and-opposite kicks, so deterministic lowest-index arbitration preserves the invariant that no nucleus velocity is written by two threads in the same pass while total energy and relativistic momentum are conserved.
