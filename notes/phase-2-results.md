# Phase 2 results

## Real-input test (spec section 8): not run

Status: not run. There is no result, and the four numbers below are empty on purpose.

Why it was not run: the test needs a real photo from the owner and a Marble world generated from that photo. The owner has not supplied a photo, and generating the world is a paid step that has not been approved. A made-up photo would not test anything, so none was used.

What the owner needs to supply to run it:

1. One real reference photo of a room or street scene with a visible door or other object of known size.
2. The photo's focal length (EXIF 35 mm equivalent) and roughly how high the camera was held.
3. A Marble world generated from that photo (image input), exported as SPZ plus the collider mesh GLB. This is a paid step and needs the owner's go.

Then the steps are: load the world, mark the door height and confirm scale, place the camera at eye height (1.6 m, or the real height if known) on a full frame sensor at 35 mm (a second shot at the photo's own focal length if that is not 35 mm), aim to match the photo, save the shot, open the compare view, and read the guides.

| Measure | Photo | Frame |
|---|---|---|
| Horizon, percent of frame height from the top | not run | not run |
| Door height, percent of frame height | not run | not run |

Pass rule: horizon positions within 5 points of each other and door heights within 15 points. Verdict: not run.

How to read the numbers in the app: Stage, Reference photo section. Add the photo, turn on Look through shot camera, drag the horizon line and the ruler on each image (or type the percents), and read the two "Read as" lines. Each shows horizon percent and ruler height percent. The side-by-side screenshot stays in a local folder and is not committed unless the photo is the owner's to publish.

## Super 35 dimensions (task 10, step 6), checked 2026-11-29

The preset uses 24.89 x 18.66 mm, the Super 35 film gate. Two camera makers' published sensor sizes:

| Source | Size | Note |
|---|---|---|
| ARRI ALEXA 35 recording format data (arri.com) | 27.99 x 19.22 mm | Open Gate, the full sensor |
| RED KOMODO 6K technical specifications (docs.red.com) | 27.03 x 14.26 mm | full sensor |

They disagree with each other and with the gate, so, as the plan says, the "Super 35" preset keeps the gate figure and the two makers' sizes are added as their own presets ("ALEXA 35 Open Gate" and "KOMODO 6K"), before "Custom". A unit test pins the three sizes and one field of view (35 mm on the ALEXA 35 width: 43.59 degrees horizontal). The sizes were read from web search summaries of those pages on 2026-11-29; the PDF and spec pages themselves were not opened. A maker's recording modes (4K 16:9, 3.8K and so on) use smaller areas of the same sensor and are not presets.

Known limit, unchanged: the app fits the frame to the sensor width and derives its height from the aspect, so an aspect taller than the sensor (KOMODO at 16:9 needs 15.20 mm of a 14.26 mm sensor) reports a frame height the sensor does not have. Full frame at 1:1 already did the same before this change.

## Box test (task 11), already measured

The synthetic box test checks the lens math against a box of known size rendered through the app's frame grab. Chromium and WebKit agree.

| Lens | Box height, percent of frame height | Expected |
|---|---|---|
| 50 mm | 13.96 | 13.9 |
| 35 mm | 9.79 | 9.7 |

If the real-input numbers miss, this result is the reference: a passing box test points at how faithfully Marble reconstructs a single photo's perspective, and the camera math is cleared.

## Reference compare (task 14), built and tested on a generated image

The compare view is built and covered by `tests/e2e/reference.spec.ts` (Chromium and WebKit) with a flat test image drawn in the test. That checks the behavior, not the camera accuracy.

- Side by side shows the photo left and the live frame right at the shot's aspect, the photo cropped to fit.
- Overlay shows the photo at 50 percent on the frame. The X key swaps the photo to full opacity and back.
- The horizon line and the ruler (percent of frame height from the top) are on both images and can be dragged or typed.
- A frame grab taken with the overlay and guides on contains none of them.
- The photo is held as an object URL only. No request carries it.
