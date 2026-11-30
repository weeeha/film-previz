# Phase 6 results: Atlas sets

Plan: `docs/phase-6-plan.md`. Spec: `docs/phase-6-spec.md`. Branch `phase-6/atlas-sets`, cut from `finish/pr4-previz` (PR 5) on 2026-11-29.

Everything here ran on the synthetic room (`npm run make-set`), on the Mac Studio M2 Max. The y-up claim for Atlas files comes from the Atlas docs and is not checked on a real Atlas file.

## Marking on the splats (P6-5)

`tests/e2e/atlas-sets.spec.ts`, `scale_marked_on_the_splats_without_a_collider`: the y-up 500k file with no collider, "Atlas (y up)", the door marked at the same two aims `scale.spec.ts` uses, 2.00 m typed. Load average 23 to 27 during the run.

| Engine | Factor on the splats | Factor on the collider (expected) | One splat pick through the middle of the view |
|---|---|---|---|
| Playwright Chromium (SwiftShader) | 2.559 | 2.563 | 24 ms |
| Playwright WebKit | 2.559 | 2.563 | 25 ms |

The splat factor is 0.2 percent under the collider one on this clean set. The phase 0 note ("Splat picking") puts hits 2 to 5 cm in front of the surface at 500k; over a 1.95 m door the two biases mostly cancel. A real scan has floaters and soft surfaces, so this is a best case.
