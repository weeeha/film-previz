# Feature tour in Chrome and Safari, 2026-11-29

Until this pass the app had run only in Playwright's Chromium and WebKit builds; desktop Safari was listed as postponed in `docs/decisions-2026-11-21.md`. This note records the first run of every feature in a real Google Chrome and a real Safari on this Mac.

## How it was run

Safari's WebDriver needs "Allow remote automation" turned on in Safari's Developer settings, which was off and was left alone. Instead the app has a dev-only tour: with `npm run dev` running and `npm run make-set` done, open `http://localhost:5185/?tour=1` in any browser. `src/dev/tour.ts` drives the real interface with DOM events (file inputs filled through `DataTransfer`, pointer events on the canvas at projected scene points, button clicks, field input), shows a result panel on the page and posts the result to the dev server, which writes `out/tour-<browser>.json` and the exported first frame, end frame and floor plan beside it (all git-ignored). Add `&set=2m` for the 2M splat file. The tour removes its own shots at the end and any "Tour ..." shots a broken run left behind, and it drops `?tour` from the address so a reload does not start it again. A production build does not contain it (`npm run build`, then grep `dist/` for `runTour`: no match, while the same grep finds the new sensor presets).

Each browser was opened with `open -a "<browser>" "http://localhost:5185/?tour=1#/"`. Machine: Mac Studio M2 Max. Load average 12 to 26 during the runs.

## Result

| Step | Chrome 158, 500k | Chrome 158, 2M | Safari 26.6.2, 500k | Safari 26.6.2, 2M |
|---|---|---|---|---|
| Scenes: open the splat file and the collider | pass, 499,204 splats | pass, 1,999,628 splats | pass | pass |
| Scenes: mark the door (1.95 m between the picks), apply | pass, factor 2.4990, measure tool 1.950 m | pass, same | pass, same | pass, same |
| Stage: 35 mm, KOMODO 6K readout, eye preset, save | pass, 54.43 / 32.27 degrees; 42.23 / 24.51 on KOMODO 6K; 1.60 m | pass | pass | pass |
| Stage: add a stand-in, save | pass | pass | pass | pass |
| Stage: push-in, 1 s preview, save with end frame | pass, preview 1.0 s at 61 fps | pass, 62 fps | pass, 61 fps | pass, 62 fps |
| Shots: rename in the table | pass | pass | pass | pass |
| Export: zip with 3 frames, end frame, floor plan, shots.json, shot-list.md | pass, 0.81 MB | pass, 1.11 MB | pass, 1.10 MB | pass, 1.46 MB |
| Shots: delete, Undo, delete the tour's shots | pass | pass | pass | pass |

8 of 8 steps in all four runs. The Chrome runs re-opened a scene whose scale an earlier run had saved, so marking and applying over a restored scale was covered. Whether Safari's local data already held a scale for this file is not known.

Looked at by eye: the stand-in frame and the push-in end frame from each browser (F sign not mirrored, door on the right, chair on the left, a lit grey stand-in in the middle, the end frame 1 m closer), and the floor plan from each browser (walls, door gap on the front wall, chair outline, "Person A (shots 2, 3)", camera wedge, front arrow, 1 m bar). The two browsers' plans match.

## Found on the way

- **Overlapping cameras hide their numbers on the floor plan.** The tour saves its three shots from one spot, and the plan shows only the circle "3"; 1 and 2 are drawn under it. Two shots from the same position are normal (a static and a move from one set-up), so the plan should say "1, 2, 3" or offset the circles. Not fixed here: it changes the drawing the owner has not reviewed yet.
- **The move preview needs animation frames.** The Claude Browser pane gave 13 animation frames in 6 seconds, and the preview crawls at that rate. A first Chrome run timed out waiting for the preview to end; the likely cause is the same throttling of a window behind others, not confirmed. The tour now measures the frame rate first and says "preview not judged" when it is under 20 a second. Saving a move does not depend on it.
- The first tour runs also showed that editing `src/dev/tour.ts` reloads every open `?tour=1` tab and starts the tour again in each, which left two stray shots in Chrome's local data. Fixed by dropping `?tour` from the address at the start and by removing "Tour ..." shots before a run.

## Not covered by the tour

Hover states, dark mode, the small-screen message, keyboard-only use (the e2e covers Tab reach in WebKit), drag on the canvas (stand-in drag, look around), the reference photo compare, the action axis, markers, the hash mismatch state and the Quest session. The phase 4 states walk (P4-6 step 1) is still open.
