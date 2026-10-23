# ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity
- **Status:** Accepted
- **Source Modules:** `src/ui/tooltips.ts`, `src/ui/strings.ts`

## Context
In interactive educational software, students frequently need contextual explanations of abstract physical parameters (e.g. slowed light speed, dielectric polarization tethers, Debye length stability) without breaking observation flow. Instant hover tooltips flicker annoyingly during normal mouse movement across complex controls, while modal popup dialogs halt interactive experimentation.

## Decision
Implement a 1-second stationary hover tooltip system (`TooltipController` in `src/ui/tooltips.ts`). Tooltips appear only after the pointer remains stationary within a 4-pixel radius for a continuous 1000ms delay. Tooltips auto-dismiss when the pointer moves $>4\text{ px}$, leaves the element, or when the user scrolls or interacts. All tooltip copy is maintained in a centralized dictionary (`UI_STRINGS` in `src/ui/strings.ts`) pairing succinct definitions with explicit pedagogical disclosures ("Why is this world different?").

## Rejected Alternatives (Do Not Repeat)
- Instantaneous hover tooltips ($\le 100\text{ ms}$): Rejected because passing the cursor across buttons triggers visual noise and distracts students from observing particle dynamics.
- Standard HTML `title` attributes: Rejected because browser-native tooltips lack styling, cannot render multi-line markdown/equations, and have uncontrollable operating system display delays.

## Consequences & Invariants
- All tooltip text and localized copy must reside in `src/ui/strings.ts`.
- The 1000ms stationary threshold must be preserved to prevent accidental activations during mouse movement.
