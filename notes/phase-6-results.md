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

## Axes (P6-2 to P6-4)

- Unit: `tests/importFrame.test.ts` (both test files land on the same content points in their own frame; a y-up file read as OpenCV puts the door top below its base). Planted fault: `frameTurnX("y-up")` returning a half turn fails "turns only OpenCV files".
- E2E, `tests/e2e/atlas-sets.spec.ts`: a collider pick through the screen point of the door top and of a floor point lands within 0.02 raw units with "Atlas (y up)"; read as Marble, the floor pick lands more than 0.1 away (the flipped room puts the ceiling there). The same planted fault fails `atlas_set_opens_upright_with_atlas_axes`. The lock holds after a confirmed scale (also after a reload) and after a saved shot.
- A first version of the upside-down test aimed at the door top. It failed on correct code: the room is close to mirror-symmetric in z, so the flipped room's front wall sat 0.02 from that point. It now aims at the floor.
- `scale.spec.ts` failed in WebKit only once the select was on the page (factor 2.526 against 2.563). Measured cause: the canvas top became fractional (47.953 px), and WebKit truncates a fractional mouse point, which moved the door-top pick by 1.2 cm. All nine e2e click helpers now click whole pixels.

## Tour with the y-up set (P6-6)

The dev tour (`?tour=1&set=yup`) in Playwright Chromium and Playwright WebKit, load 10 to 23: 8 of 8 steps in each. It opens `set-01-yup-500k.spz`, chooses "Atlas (y up)", loads the y-up collider, marks the door (factor 2.4990, measure tool 1.950 m), saves a static shot, a shot with a stand-in and a push-in, renames one, exports and unzips the result, and deletes its shots. The default tour (`?tour=1`, OpenCV set) also passed 8 of 8 in both engines. Looked at by eye: the y-up stand-in frame (F not mirrored, door on the right, chair on the left, floor at the bottom) and the floor plan, which matches the OpenCV runs.

Not run here: the tour in a real Chrome or Safari window. The phase 5 tour ran there on 2026-11-29 (`notes/browser-tour-2026-11-29.md`); this phase's changes were checked in Playwright's engines only.

## Interface audit (P6-7 step 1)

`unslop` on the Scenes file block in three states (new y-up file before the choice, Atlas chosen, locked), Playwright Chromium and WebKit, light and dark (`out/p6-audit/`, git-ignored).

| Item | Rule | Ruling |
|---|---|---|
| The select stretched to about 455 px for labels of 12 to 27 characters | LAY-10, judgment | Fixed at first with a 260 px cap, then superseded by the move below |
| "Made with" label tight under the collider line | LAY-13 | Fixed at first with a top margin, then superseded by the move below |
| In the file block, the select pushed "Open Stage" to 845 to 851 px at 1440 by 900, past the 800 px first-screen limit of `audit-fixes.spec.ts` item 1 | LAY-10, audit item 1 | Fixed: "Made with" moved to Scene details, before Front direction (the other orientation setting). Open Stage is at 766 px (Chromium) and 783 px (WebKit) again |
| The Atlas note adds a line when Atlas is chosen, and the preview moves down 12 px | LAY-15 | Stands: it follows a value the user chose, not hover or focus, and is true only for that value. The fresh-eyes reviewer read it the same way |
| Rule check: styles.css:261 (facts grid), styles.css:368 (gradient), scenes.ts:461 (animation frame wait) | LAY-4, EFF-2, MOT-7 | Older lines this branch did not touch; out of scope |

Render tier on the empty Scenes page: 0 FAIL at 375 and 1280, light and dark (the 1280 warning was a dev-server load timeout). The fresh-eyes `unslop` reviewer: ship, no Floor findings. It left unchecked: the select at 375 px with a file open, its focus ring, and the contrast of the disabled select.

## Code review fixes

A fresh-context review of the whole branch found two Important faults and one that was raised to Important, each fixed with a test that failed first (the fix taken out, the test failed, the fix put back):

- A file opened as a hash mismatch was drawn in the previous scene's axes, with no control to change them there. The axes are now set from the record the file belongs to before the splat loads. Test: `mismatch_reads_the_file_in_the_saved_scenes_axes`.
- A failed save of "Made with" left the room and the select on the new axes while the record kept the old ones. The axes now go back on failure. Test: `failed_save_puts_the_axes_back`.
- The location sheet said "made with Marble" for any file whose "Made with" was never chosen, including files from other tools. It now names a tool only when one was chosen. Test: `location_sheet_names_the_tool`.

Scale checks in `scale.spec.ts` and `atlas-sets.spec.ts` now compare the factor with what the whole-pixel clicks hit (within 0.002), plus a loose check against the aimed points (within 0.05). A pixel of the 190 px preview spans about 3 cm of the room, so whole-pixel clicks alone moved the factor by up to 0.02.

Older builds: the validator before phase 6 accepts only OpenCV axes. A build from before this branch, served on the same localhost address, can read a y-up scene but cannot save it, and draws it upside down.

## Checks after the move to Scene details

Playwright Chromium and WebKit, light and dark, at 900 by 700 (the narrowest width the app supports; below 900 px a "too small" message replaces it by design):

- No horizontal overflow (0 px in all four runs).
- Tab from the scene name lands on "Made with", which shows a 2 px solid focus outline.
- Disabled select text: 5.28 to 1 in light and 5.66 to 1 in dark against its own background, before Chromium's 0.7 opacity on disabled controls. Disabled controls are outside the contrast requirement; the hint under it carries the reason in full-contrast hint text.
- The three Scenes states were captured again (`out/p6-audit/`) and looked at: the select sits under Scene name, the hint and the Atlas note wrap to two lines in the 360 px aside, and Open Stage stays on the first screen.

## Full run

`npm run typecheck && npm test && npm run test:e2e` after the review fixes, load 5 to 14: typecheck clean, 163 unit tests passed (1 skipped, the film-craft template check without its path), 138 of 140 e2e passed on port 5186. Another session's dev server held 5185, so the run used a copy of the Playwright config on 5186. The 2 failures were `reference.spec.ts` in both engines, whose no-leak check allows only `http://localhost:5185`; rerun on 5185 once it was free, both passed. So 140 of 140.
