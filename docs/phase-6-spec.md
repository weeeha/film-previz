# film-previz phase 6 spec: Atlas sets, a set source after Marble

- **Status:** draft for owner review, written 2026-11-29. Documents only; nothing here is built.
- **Builds on:** the app on `build/film-previz` (PR 4) plus `finish/pr4-previz` (PR 5). Every file this spec names exists only on those branches. `main` holds the original [spec.md](spec.md) and [implementation-plan.md](implementation-plan.md).
- **Plan:** [phase-6-plan.md](phase-6-plan.md).

**TL;DR.** World Labs is closing Marble and the Marble API on January 8, 2027, and new Marble accounts can no longer be created. Marble is the only set source the app was designed for. This piece lets the app open sets from Atlas, World Labs' new product, which writes SPZ splats in three.js axes (y up) where Marble used OpenCV axes (y down). It also lets the user mark the scale on the splat itself when there is no collider mesh, and records which tool made the set. The build costs $0 and runs on synthetic test sets. The only paid step is one real Atlas draft run to confirm the axes on a real file, behind the owner's go.

## 1. Problem

### Marble is closing

Read on 2026-11-29 from [Marble discontinuation](https://docs.worldlabs.ai/discontinuation.md) and the [World API pricing page](https://docs.worldlabs.ai/api/pricing.md):

| Date | What changes |
|---|---|
| Now | New Marble accounts can no longer be created. |
| 2026-12-08 | Plan changes and credit purchases end in Marble. API credit purchases and auto-refill end. |
| 2027-01-08 | Marble and the Marble API are discontinued. Worlds can no longer be created, opened or downloaded. Requests to `api.worldlabs.ai` fail. |
| 2027-02-28 | World files stay at their direct links on `cdn.marble.worldlabs.ai` until this date, then all account content is deleted. |

The repo records no Marble account, no spend and no generated world (`notes/phase-0-results.md`: "No Marble world was generated, no export was made, no API call was made"). So for this project Marble is already out of reach unless the owner has an account the repo does not know about.

What this breaks in the app and its docs:

- Spec decision 1, "Marble is the set source", has no future.
- Task 2 (the Marble cost gate) and the real-input test of task 14 cannot run through Marble.
- The spec's one named next step, "a later task may call the Marble API from a script", would target an API that stops working in about six weeks.
- The code assumes Marble. `src/viewer/scene.ts` turns every splat and collider 180 degrees about x (`mesh.rotation.x = Math.PI`, OpenCV axes to three.js). The Scenes copy says "Choose an SPZ or PLY file exported from Marble". The location sheet's scale line says "from the Marble export". Marking the scale and placing markers need a collider mesh.

### What Atlas offers

Read on 2026-11-29 from [docs.atlas.worldlabs.ai](https://docs.atlas.worldlabs.ai/llms.txt). Facts marked as read are quoted or closely paraphrased from those pages.

| Fact | Source |
|---|---|
| `posedImages2Splats` reconstructs Gaussian splats from posed RGBD images. "The result is an SPZ file." | [Posed images to splats](https://docs.atlas.worldlabs.ai/posed-images-to-splats.md) |
| A refined run costs 5,000 credits ($5). A draft (`refine: false`) costs 500 credits ($0.50). Failed runs are free. | same page |
| A draft takes about 30 seconds. A refined run takes about 15 to 21 minutes for 2 to 32 views. | same page |
| "The SPZ file uses the same world as the cameras you submitted." Its example returned 2,000,000 splats. | [Make splats](https://docs.atlas.worldlabs.ai/scene-to-splats.md) |
| Poses are camera-to-world, with camera axes `rub` (right, up, back: "OpenGL, Three.js, Blender camera axes") or `rdf` (OpenCV). "Atlas's RUB world is Y-up." | [Cameras and posed images](https://docs.atlas.worldlabs.ai/cameras-and-posed-images.md) |
| `images2PosedRGBD` estimates the cameras itself, returns `rub` cameras, and "Gravity alignment and confidence selection are automatic." | [Images to posed RGBD](https://docs.atlas.worldlabs.ai/images-to-posed-images.md) |
| Scale comes from the camera positions. A single image or a capture without camera translation gives no baseline to recover depth scale from. | Cameras and posed images, "Scale and depth" |
| `splats2Mesh` returns a GLB. Its region box is given "in Three.js coordinates". It can also fit upright collision boxes, returned as a second GLB. | [splats2Mesh reference](https://docs.atlas.worldlabs.ai/api-reference/splats2-mesh.md) |
| Atlas renders its splats with Spark, the library this app already uses. | [Web (Spark.js)](https://docs.atlas.worldlabs.ai/rendering-with-spark.md) |
| Credits are 1,000 per US dollar and do not expire. Account and project monthly spend limits exist. The rate card "can change". | [Billing](https://docs.atlas.worldlabs.ai/billing.md) |
| Atlas has its own accounts and project API keys. A hosted MCP server at `https://api.atlas.worldlabs.ai/mcp` runs Atlas tasks from Claude after a World Labs sign-in, with no API key. | [Billing](https://docs.atlas.worldlabs.ai/billing.md), [MCP server](https://docs.atlas.worldlabs.ai/mcp.md) |

Not stated on the pages read, so unverified:

- The prices of `atlasTextToImage`, `images2PosedRGBD`, `atlasGenerate` and `splats2Mesh`. Only `posedImages2Splats` is priced there.
- Whether a downloaded Atlas SPZ opens upright in three.js with no turn. The docs say the world is y up and three.js shaped. That is the assumption this piece rests on, and it is checked on a real file in the last task.
- Licence terms for generated scenes.

## 2. What it does for the owner

- An Atlas set opens upright, the same way a Marble set did.
- A set with no collider mesh can still get a scale. This covers Atlas drafts that skip `splats2Mesh`, freely licensed sample splats, and captures of real places such as the ones Location Lab plans.
- Every scene and shot saved before keeps working. Old records stay Marble, OpenCV axes.
- The exported location sheet says which tool made the set and whether the scale was marked on a collider or on the splats.
- The app stops depending on one vendor's axes. Any SPZ or PLY in y-up or y-down axes opens with one choice.

## 3. Scope and non-goals

**Scope**

1. A per-scene axes setting, `importFrame`: `"opencv"` (y down, Marble) or `"y-up"` (Atlas, three.js).
2. A "Made with" control on Scenes that sets the tool and the axes in one choice, with four options.
3. Splat picking as the fallback for scale marks and markers when no collider is loaded (spec decision 2 already names it as the fallback; it was measured in phase 0 and never built).
4. Copy that no longer assumes Marble, and a location sheet line for the tool.
5. A synthetic y-up test set from `npm run make-set`.
6. Spec, README and status updates, and `notes/phase-6-results.md`.

**Non-goals** *(each is a place a builder could drift)*

- No Atlas API call from the app or from any script in this piece. No key, no account, no spend in the build. Atlas runs outside the repo: in Atlas itself, or through the World Labs MCP server in a Claude session, on the owner's account. The browser never talks to World Labs (spec non-goal 1 stands).
- No Marble API importer. It would stop working on 2027-01-08.
- No automatic up-axis detection. The user sees an upside-down room at once, and one choice fixes it.
- No z-up option. Atlas and Marble are covered, and glTF from Blender is y up by the glTF standard.
- No splat picking for stand-in placement or drag. `pickFloor` keeps its plane y = 0 fallback, which is the floor once the scale is applied.
- No change to the floor plan. Without a collider it is drawn without walls and says so, as today.
- No change of axes after the scale is confirmed or a shot is saved. Old records are not migrated.
- No Location Lab integration.

## 4. Design

### 4.1 Data

Two changes to `Scene` in `src/model/types.ts` and spec section 4. Both keep old records valid.

```ts
type ImportFrame = "opencv" | "y-up";
type MadeWith = "marble" | "atlas" | "other";

type Scene = {
  // ...unchanged fields...
  /** Axes of the file. "opencv" (y down, z forward) is turned 180 degrees about x on load; "y-up" is loaded as is. */
  importFrame: ImportFrame;
  /** The tool that made the set. Absent on records saved before phase 6, which read as "marble". */
  madeWith?: MadeWith;
  scale: {
    // ...unchanged fields...
    reference: { label: string; knownLengthM: number; measuredRaw: number; pickedOn?: "collider" | "splat" } | null;
  };
};
```

- `validateScene` in `src/model/schema.ts` accepts both `importFrame` values, accepts `madeWith` absent or one of the three, and accepts `reference.pickedOn` absent or one of the two. Absent `pickedOn` means collider, which is the only way a scale could be marked before.
- A new file keeps the current defaults: `importFrame: "opencv"` and `madeWith` absent (`src/model/store.ts`, `openSceneFile`). This is open question 3. Changing it is one constant once a real Atlas file has been checked.

### 4.2 Axes in the viewer

- New module `src/viewer/importFrame.ts`:
  - `IMPORT_FRAMES: readonly ImportFrame[]`
  - `frameTurnX(frame: ImportFrame): number`, which is `Math.PI` for `"opencv"` and `0` for `"y-up"`
  - `fileToContent(frame: ImportFrame, p: Vec3): Vec3`, the pure point map the turn applies: `(x, -y, -z)` for OpenCV and `(x, y, z)` for y up. Tests and the set generator use it. The viewer uses `frameTurnX`.
- `Viewer` in `src/viewer/scene.ts` gains `setImportFrame(frame)` and a read-only `importFrame`. `loadSplat` and `loadCollider` set `rotation.x = frameTurnX(this.importFrame)` in place of the literal `Math.PI`. `setImportFrame` applies the turn to the meshes already loaded, so the splat and the collider always share one frame.
- The content group's scale and ground shift (`applyScale`) work in content-local coordinates after the turn. They need no change.

### 4.3 "Made with" on Scenes

A select with id `made-with` sits in the file block of Scenes, under the collider line. (As built: it sits in Scene details, before Front direction. Under the collider line it pushed Open Stage off the first screen at 1440 by 900; see `notes/phase-6-results.md`.) Its label is "Made with". It acts at once, without "Save details", because it changes the view.

| Option label | `madeWith` | `importFrame` |
|---|---|---|
| Marble (OpenCV axes, y down) | `marble` | `opencv` |
| Atlas (y up) | `atlas` | `y-up` |
| Other, y up | `other` | `y-up` |
| Other, y down (OpenCV axes) | `other` | `opencv` |

- An old record with no `madeWith` shows "Marble (OpenCV axes, y down)".
- Hint under it: "If the room looks upside down, change this."
- Locked when the scene's scale is confirmed or the scene has a saved shot. The select is disabled and the hint reads "Fixed once the scale is confirmed or a shot is saved." Reason: marks, markers, stand-ins and shot poses are stored in the frame the scale was confirmed in. A turn after that would move them all.
- A change calls `viewer.setImportFrame`, saves the record, and resets the scale panel's marks in progress (no scale is confirmed when the select is enabled, so nothing stored is lost).

### 4.4 Splat picking when there is no collider

- `Viewer.pickSurface(clientX, clientY): { point: THREE.Vector3; on: "collider" | "splat" } | null`. It returns content-local coordinates, like `pickCollider`. It tries the collider first. With no collider it raycasts the splat mesh (`SplatMesh.raycast`, Spark 2.4.0, with `raycastable` true) and takes the nearest hit.
- `Viewer.canPick: boolean`, true when a collider or a splat is loaded.
- The scale panel (`src/ui/scalePanel.ts`) and the markers panel (`src/ui/markers.ts`) call `pickSurface` and `canPick` in place of `pickCollider` and `hasCollider`. The scale record stores `reference.pickedOn`.
- Copy while no collider is loaded, in the scale panel message: "Marking on the splats. Points land 1 to 5 cm in front of surfaces, so mark a long distance such as a door."
- A miss: "No surface under that click. Click where the set is dense, such as a wall or the floor."
- Phase 0 measured this on the synthetic room (`notes/phase-0-results.md`, "Splat picking"): hits land 1 to 3 cm in front of the surface at 2M splats and 2 to 5 cm at 500k, with 1 miss in 153 rays at 500k. One ray costs about 23 ms at 500k and 95 ms at 2M in Chromium on the M2 Max. That is fine for a click and is not used per frame.

### 4.5 Copy

| Where | Now | After |
|---|---|---|
| `src/ui/scenes.ts`, empty state | "Choose an SPZ or PLY file exported from Marble. Add a GLB collider mesh if you have one, so you can mark a known distance. Files stay on this computer." | "Choose an SPZ or PLY splat file, for example from Atlas. Add a GLB collider mesh if you have one: marks on it are more exact. Files stay on this computer." |
| `src/ui/scenes.ts`, file too large | "Export a smaller version from Marble, such as the 2 m or the 500k set, and open that file." | "Export a smaller version, such as a 500k splat file, and open that file." |
| `src/ui/scenes.ts`, collider line | "No collider mesh. Marking a distance and placing markers need one. Files stay on this computer." | "No collider mesh. Marks land on the splats, a few centimetres in front of surfaces. Files stay on this computer." |
| `src/ui/scalePanel.ts`, source option | "Marble scale (none in this file)" | "Scale from the file (none in this file)" |
| `src/export/locationSheet.ts`, source | "generated from a photo" | "generated from a photo, made with Atlas" (tool words: "made with Marble", "made with Atlas", nothing for other) |
| `src/export/locationSheet.ts`, scale | "Scale marked by hand against a known length, door 2 m" | the same, plus ", marked on the splats" when `pickedOn` is `"splat"` |

The header chip "Scale confirmed, Marble" stays as it is: it shows only for `scale.source: "marble"`, which only a Marble scale sets.

### 4.6 Test set

`npm run make-set` (`tests/fixtures/make-sample-set.mjs`) also writes the same room in y-up axes:

- `scenes/set-01-yup-500k.ply` and `.spz`, `scenes/set-01-yup-collider.glb`
- raw = `(x, y - 1.2, z) / 2.5`, so the true scale factor stays 2.5 and the ground offset is the same as set-01
- `scenes/set-01-truth.json` gains `rawYUp` next to `raw` for each named point

All files stay in the git-ignored `scenes/` folder.

### 4.7 Files

| File | Change |
|---|---|
| `src/viewer/importFrame.ts` | new: frames, turn, point map |
| `src/model/types.ts`, `src/model/schema.ts` | `importFrame` union, `madeWith`, `pickedOn` |
| `src/viewer/scene.ts` | `setImportFrame`, `importFrame`, `pickSurface`, `canPick` |
| `src/ui/scenes.ts` | "Made with" select, lock, copy |
| `src/ui/scalePanel.ts`, `src/ui/markers.ts` | splat fallback, copy, `pickedOn` |
| `src/export/locationSheet.ts` | tool words, splat scale words |
| `src/dev/tour.ts` | `?set=yup` opens the y-up set with "Atlas (y up)" |
| `tests/fixtures/make-sample-set.mjs` | y-up files, `rawYUp` |
| `tests/importFrame.test.ts`, `tests/schema` cases in `tests/store.test.ts`, `tests/export.test.ts` | unit tests |
| `tests/e2e/atlas-sets.spec.ts` | e2e for axes, lock and splat picking |
| `draft/index.html` | the "Made with" control, for the draft gate |
| `docs/spec.md`, `README.md`, `notes/phase-6-results.md` | decision 1, section 9 facts, status |

## 5. How it will be tested

- **Unit (Vitest).** `fileToContent` maps the truth door base and top so the top is above the base in both frames, and a planted swap (y-up file read as OpenCV) puts the top below. `frameTurnX` values. The validator accepts an old record (no `madeWith`, `importFrame: "opencv"`), a `"y-up"` record and a `pickedOn: "splat"` reference, and rejects `importFrame: "z-up"` and `madeWith: "blender"`. The location sheet prints the tool words and the splat scale words.
- **E2E (Playwright, Chromium and WebKit).** In the right frame both test sets give the same content-local points, `(x, y - 1.2, z) / 2.5`, so the existing helpers aim the same way. Open `set-01-yup-500k.spz` with its collider and choose "Atlas (y up)": a collider pick through the screen point of the door top lands within 0.02 raw units of it, and marking the door with 2.00 m typed gives the factor `scale.spec.ts` expects, 2.5 x 2.00 / 1.9506 = 2.563, within 0.02. The same set read as Marble puts the room upside down, and the same pick lands more than 0.1 raw units away or misses (the planted fault). Open the y-up set with no collider: the scale panel offers marking on the splats, the same door mark gives 2.563 within 0.1, and the record stores `pickedOn: "splat"`. After the scale is confirmed the "Made with" select is disabled. Every existing e2e spec still passes, since set-01 keeps OpenCV axes and new files keep the OpenCV default.
- **Real browsers.** The in-page tour with `?tour=1&set=yup` in Chrome and Safari, 8 of 8 steps, plus the existing `?tour=1` run.
- **Planted faults.** `frameTurnX("y-up")` returning `Math.PI` must fail the y-up e2e. `pickSurface` ignoring the splat must fail the no-collider e2e. Each is planted once and reverted.
- **Real file [COST].** One Atlas draft run on the owner's account, from the owner's own photo or a text prompt, after the owner's written go. Open the SPZ with "Atlas (y up)". Record whether it is upright, the splat count, the load time, and a door mark on the splats. Not run without the go; reported as not verified until then.

## 6. Risks

| Risk | Effect | Answer |
|---|---|---|
| A downloaded Atlas SPZ is not upright with no turn (the y-up claim comes from docs only) | Every Atlas set opens upside down or on its side | The four options include y down. The real-file check settles it. If a file is on its side, z up is added then |
| Splat picks are biased toward the camera and miss on sparse or noisy splats | A scale a few percent off; Atlas drafts are noisier than the synthetic room | The collider wins when present. `pickedOn` is recorded and printed on the location sheet. The copy says to mark a long distance |
| Raycast cost on large files | A click on a 2M file takes about 0.1 s, more on bigger files | Clicks only, never per frame. Measured again on the real file |
| The schema change drops old records | Saved scenes and their shots vanish | Old-record validator test, and the full e2e suite on records saved by the current build |
| Atlas prices change, or Atlas closes as Marble did | Spend or a second lost source | Nothing in the app is Atlas only. Any SPZ or PLY opens. Monthly spend limit on the Atlas project |
| The owner has Marble worlds the repo does not know about | Lost after 2027-01-08 | Open question 5 |

## 7. Open questions for the owner

1. **Set source after Marble.** Recommended: Atlas, with the app kept open to any SPZ or PLY. Alternative: free sources only (licensed sample splats, the owner's own captures).
2. **Atlas account and first spend.** Recommended: an Atlas account, a project with a $5 monthly spend limit, and one draft reconstruction (500 credits, $0.50, plus the upstream steps, whose prices the docs read did not state). Creating the account and paying stay with the owner.
3. **Default axes for a new file.** Recommended: keep OpenCV (y down) until the real Atlas check passes, then make "Atlas (y up)" the default. Reason: a wrong default turns every new set upside down, and the y-up claim is not yet checked on a real file.
4. **Draft gate for the one new control.** Recommended: skip it, as the phase 4 gate was skipped on 2026-11-21, because the change is one select and three lines of copy. Alternative: approve the drafted control first (task P6-1).
5. **Marble worlds.** Does the owner have a Marble account with worlds? If yes, download them before 2027-01-08. Their file links stay up until 2027-02-28.
6. **Spec decision 1.** Recommended rewrite: "The set is any SPZ or PLY splat file, made outside the app. Atlas is the default tool since Marble closes on 2027-01-08."
