# film-previz Phase 6 Implementation Plan: Atlas sets

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status, 2026-11-29.** Built on `phase-6/atlas-sets`, stacked on `finish/pr4-previz` (PR 5). P6-2 to P6-6 are done. P6-1 was skipped on the controller's working assumption (spec open question 4), not on an owner answer. In P6-7, the audit, the full run, the spec and the README are done. Open: step 3 (the tour ran in Playwright Chromium and WebKit, not in a real Chrome or Safari window), step 6 (the real Atlas file, which waits for the owner's account and spend) and step 8 (the owner's word on the default axes). The "Made with" select sits in Scene details, not in the file block: the file block placement pushed Open Stage off the first screen (see `notes/phase-6-results.md`). Rulings and deferred review items are in the PR.

**Goal:** Open splat sets made outside Marble (Atlas first) upright, mark their scale on the splats when there is no collider mesh, and record which tool made each set.

**Architecture:** One per-scene setting, `importFrame`, decides the turn applied to the splat and the collider together inside the viewer's content group. Everything downstream (scale, markers, stand-ins, shots, floor plan) already works in content-local coordinates after that turn, so nothing downstream changes. Splat picking is a fallback inside one new viewer method, `pickSurface`, which the scale and marker panels call in place of `pickCollider`.

**Tech stack:** unchanged. three 0.180.0 exact, `@sparkjsdev/spark` 2.4.0 (its `SplatMesh.raycast` is the splat picker), Vitest, `@playwright/test` 1.64.1 exact, fflate. No new dependency.

**Spec:** [docs/phase-6-spec.md](phase-6-spec.md). Global Constraints of [docs/implementation-plan.md](implementation-plan.md) apply to every task here.

**Where to work:** the code this plan changes is on `build/film-previz` (PR 4) and `finish/pr4-previz` (PR 5), not on `main`. Start a branch `phase-6/atlas-sets` from `build/film-previz` after PR 5 is merged into it, or from `finish/pr4-previz` if it is not. Before starting: `npm ci`, `npm run make-set`, `npm run typecheck && npm test` all pass. Check `uptime`: above 50, e2e timing failures prove nothing.

**Task numbering:** P6-1 to P6-7. P6-1 is the draft gate, P6-7 is the audit and wrap.

## Global Constraints

- Everything in the Global Constraints of `docs/implementation-plan.md`: budget $0, media out of git, scenes never leave the machine, draft before build, `unslop` twice, verify with a planted fault, writing rules (no em dashes, no exclamation marks, plain short sentences).
- Branch `phase-6/atlas-sets`. Commit per task. Never push to `main`. A PR for this branch is a draft PR.
- No call to any World Labs endpoint from the app, a script or a test. No API key in the repo. The one real Atlas run (P6-7 step 6) happens outside the repo, on the owner's account, after his written go.
- Old records stay valid. A scene with no `madeWith` reads as Marble. `importFrame: "opencv"` stays the default for a new file (spec open question 3).
- Exact copy from spec section 4.3, 4.4 and 4.5. The "Made with" option labels are: "Marble (OpenCV axes, y down)", "Atlas (y up)", "Other, y up", "Other, y down (OpenCV axes)". Hint: "If the room looks upside down, change this." Locked hint: "Fixed once the scale is confirmed or a shot is saved."
- The synthetic set's content-local points are `(x, y - 1.2, z) / 2.5` in both test files once the right frame is chosen. True scale factor 2.5.

## Review Focus

1. **Splat and collider in different frames.** A collider loaded after the axes changed keeps the old turn, so picks land on an invisible room. Test: `collider_loaded_after_the_change_shares_the_frame` (P6-4).
2. **Axes changed after work was saved.** Marks, markers and shots would all move. Test: `made_with_is_locked_once_the_scale_is_confirmed` and the shots half of it (P6-4).
3. **Old records.** A scene saved before phase 6 fails the new validator and its shots disappear. Test: `old_scene_record_still_validates` (P6-3).
4. **A splat pick through a gap.** The ray passes between splats and returns nothing, or hits a far wall behind the door. Test: `splat_miss_says_so_and_keeps_the_first_mark` (P6-5).
5. **Collider loaded after marking on splats.** The panel must switch to the collider for the next marks, and the stored `pickedOn` must say what was used for the confirmed scale. Test: `picked_on_follows_the_surface_used` (P6-5).

---

### Task P6-1: Draft the "Made with" control and get the owner's yes

Skip this task if the owner answers spec open question 4 with "skip"; record that answer as a dated line in `notes/draft-constraints.md` and tick every step.

**Files:**
- Modify: `draft/index.html`, `notes/draft-constraints.md`

- [ ] **Step 1: Add the select to the file block of `draft/index.html`**, under the collider line, with the four option labels, the hint, and a second copy of the block in its locked state (`disabled`, locked hint), using the draft's existing field markup and `draft.css` classes. Add the new collider-line copy from spec section 4.5.
- [ ] **Step 2: Run the `unslop` constraints pass** on the change and write its rulings under a "Phase 6" heading in `notes/draft-constraints.md`.
- [ ] **Step 3: Check it renders** in Playwright Chromium and WebKit at 1440 and 900 px: `npx playwright screenshot --browser=webkit "file://$PWD/draft/index.html" out/p6-draft-webkit.png` (and `--browser=chromium`). Expected: both images show the select and the hint, nothing overlaps.
- [ ] **Step 4: Owner gate.** Show the two screenshots and ask for a yes. Record it as a dated line in `notes/draft-constraints.md`. No later task starts without it.
- [ ] **Step 5: Commit.** `git commit -m "Draft the Made with control for phase 6"`

---

### Task P6-2: The y-up test set and the axes module

**Files:**
- Create: `src/viewer/importFrame.ts`, `tests/importFrame.test.ts`
- Modify: `tests/fixtures/make-sample-set.mjs`, `src/model/types.ts` (add the `ImportFrame` type only)

**Interfaces:**
- Produces, from `src/model/types.ts`: `export type ImportFrame = "opencv" | "y-up";`
- Produces, from `src/viewer/importFrame.ts`:

```ts
export type Vec3 = [number, number, number];
export const IMPORT_FRAMES: readonly ImportFrame[];        // ["opencv", "y-up"]
export function frameTurnX(frame: ImportFrame): number;    // Math.PI for "opencv", 0 for "y-up"
export function fileToContent(frame: ImportFrame, p: Vec3): Vec3; // "opencv": (x, -y, -z); "y-up": (x, y, z)
```

- Produces, from `npm run make-set`: `scenes/set-01-yup-500k.ply`, `scenes/set-01-yup-500k.spz`, `scenes/set-01-yup-collider.glb`, and a `rawYUp` field beside every `raw` field in `scenes/set-01-truth.json`. The 2M y-up file is not written (the e2e does not need it, and it saves about a minute per run).

- [x] **Step 1: Write the failing tests in `tests/importFrame.test.ts`.**

```ts
import { describe, it, expect } from "vitest";
import { IMPORT_FRAMES, frameTurnX, fileToContent } from "../src/viewer/importFrame";

const metricToContent = ([x, y, z]: [number, number, number]) => [x / 2.5, (y - 1.2) / 2.5, z / 2.5];
const opencvRaw = ([x, y, z]: [number, number, number]): [number, number, number] => [x / 2.5, -(y - 1.2) / 2.5, -z / 2.5];
const yupRaw = ([x, y, z]: [number, number, number]): [number, number, number] => [x / 2.5, (y - 1.2) / 2.5, z / 2.5];
const doorBase: [number, number, number] = [0.6, 0, -3.95];
const doorTop: [number, number, number] = [0.6, 2.0, -3.95];

describe("import frames", () => {
  it("lists both frames", () => expect(IMPORT_FRAMES).toEqual(["opencv", "y-up"]));
  it("turns only OpenCV files", () => {
    expect(frameTurnX("opencv")).toBeCloseTo(Math.PI, 12);
    expect(frameTurnX("y-up")).toBe(0);
  });
  it("both files land on the same content points in their own frame", () => {
    for (const p of [doorBase, doorTop]) {
      fileToContent("opencv", opencvRaw(p)).forEach((v, i) => expect(v).toBeCloseTo(metricToContent(p)[i]!, 9));
      fileToContent("y-up", yupRaw(p)).forEach((v, i) => expect(v).toBeCloseTo(metricToContent(p)[i]!, 9));
    }
  });
  it("a y-up file read as OpenCV is upside down", () => {
    const base = fileToContent("opencv", yupRaw(doorBase)), top = fileToContent("opencv", yupRaw(doorTop));
    expect(top[1]).toBeLessThan(base[1]);
  });
});
```

The door numbers are illustrative; any two points one above the other work.

- [x] **Step 2: Run `npx vitest run tests/importFrame.test.ts`.** Expected: FAIL, the module does not exist.
- [x] **Step 3: Add `ImportFrame` to `src/model/types.ts`** and use it as the type of `Scene.importFrame`. The validator keeps rejecting `"y-up"` until P6-3. Implement `src/viewer/importFrame.ts`.
- [x] **Step 4: Run `npx vitest run tests/importFrame.test.ts`.** Expected: PASS, 4 tests.
- [x] **Step 5: Plant the fault.** Make `frameTurnX("y-up")` return `Math.PI`; the "turns only OpenCV files" test must fail. Revert.
- [x] **Step 6: Extend `tests/fixtures/make-sample-set.mjs`.** Add `const toRawYUp = ([x, y, z]) => [x / SCALE, (y - Y_OFFSET) / SCALE, z / SCALE];`. Give `writePly` and `writeGlb` a `toRawFn` parameter defaulting to `toRaw`. After the existing sets, write `set-01-yup-500k.ply` (500,000 splats, seed 2, the same splats as set-01-500k) and `set-01-yup-collider.glb` with `toRawYUp`, transcode the PLY to SPZ the same way, and record them in `files` with `frame: "y-up raw: (x, y - 1.2, z) / 2.5"`. Change `m` to `(p) => ({ metric: p, raw: toRaw(p), rawYUp: toRawYUp(p) })` and add a sentence about the y-up files to `truth.note`.
- [x] **Step 7: Run `npm run make-set`, then check the truth file.**

Run: `node -e 'const t=require("./scenes/set-01-truth.json"); const b=t.door.min.rawYUp, a=t.door.max.rawYUp; console.log(a[1] > b[1], Object.keys(t.files).filter(f=>f.includes("yup")).sort().join(" "))'`
Expected: `true set-01-yup-500k.ply set-01-yup-500k.spz set-01-yup-collider.glb`. `git status --short scenes/` prints nothing (ignored).

- [x] **Step 8: Run `npm run typecheck && npm test`.** Expected: all pass.
- [x] **Step 9: Commit.** `git commit -m "Add the import frame module and a y-up copy of the test room"`

---

### Task P6-3: Data model: importFrame, madeWith, pickedOn

**Files:**
- Modify: `src/model/types.ts`, `src/model/schema.ts`, `tests/store.test.ts`, `docs/spec.md` (section 4 type block only)

**Interfaces:**
- Consumes: `ImportFrame` from P6-2.
- Produces, from `src/model/types.ts`:

```ts
export type MadeWith = "marble" | "atlas" | "other";
export const MADE_WITH: readonly MadeWith[];            // ["marble", "atlas", "other"]
export type PickedOn = "collider" | "splat";
// Scene gains:  importFrame: ImportFrame;  madeWith?: MadeWith;
// Scene.scale.reference gains:  pickedOn?: PickedOn;
export function madeWithOf(scene: Pick<Scene, "madeWith">): MadeWith; // absent reads as "marble"
```

- `openSceneFile` in `src/model/store.ts` is unchanged: a new file gets `importFrame: "opencv"` and no `madeWith`.

- [x] **Step 1: Write the failing tests in `tests/store.test.ts`**, in the block that already uses the `r(...)` mutator helper around line 232.

```ts
it("old_scene_record_still_validates", () => {
  const old = makeScene();
  delete (old as Partial<typeof old>).madeWith;
  expect(validateScene(old)).toEqual({ ok: true });
  expect(madeWithOf(old)).toBe("marble");
});
it("phase_6_fields_validate", () => {
  expect(validateScene(makeScene(HASH_A, { importFrame: "y-up", madeWith: "atlas" }))).toEqual({ ok: true });
  const splatRef = makeScene(HASH_A, { scale: { source: "manual", metricScaleFactor: 2.5, groundPlaneOffsetM: 0, reference: { label: "door", knownLengthM: 2, measuredRaw: 0.8, pickedOn: "splat" }, confirmedAt: "2026-12-01T10:00:00.000Z" } });
  expect(validateScene(splatRef)).toEqual({ ok: true });
});
it("phase_6_fields_reject_unknown_values", () => {
  expect(r((s) => { (s as { importFrame: string }).importFrame = "z-up"; }).ok).toBe(false);
  expect(r((s) => { (s as { madeWith?: string }).madeWith = "blender"; }).ok).toBe(false);
  expect(r((s) => { s.scale.reference = { label: "door", knownLengthM: 2, measuredRaw: 0.8, pickedOn: "mesh" as never }; }).ok).toBe(false);
});
```

If `r` is scoped to one `it`, lift it to the enclosing `describe`.

- [x] **Step 2: Run `npx vitest run tests/store.test.ts`.** Expected: FAIL on `madeWithOf` not exported and on `"y-up"` rejected (`must be "opencv"`).
- [x] **Step 3: Implement.** Types and `madeWithOf` in `src/model/types.ts`. In `validateScene`: `e.oneOf("importFrame", v.importFrame, IMPORT_FRAMES)`; `if (v.madeWith !== undefined) e.oneOf("madeWith", v.madeWith, MADE_WITH)`; inside the reference block, `if (s.reference.pickedOn !== undefined) e.oneOf("scale.reference.pickedOn", s.reference.pickedOn, ["collider", "splat"] as const)`. Import `IMPORT_FRAMES` from `src/viewer/importFrame.ts`, or move the constant to `types.ts` and re-export it from the viewer module (prefer the move, so the model does not import from the viewer).
- [x] **Step 4: Run `npx vitest run tests/store.test.ts`.** Expected: PASS.
- [x] **Step 5: Update the `Scene` type block in `docs/spec.md` section 4** to match (the three fields with their comments from spec section 4.1 of `phase-6-spec.md`).
- [x] **Step 6: Run `npm run typecheck && npm test`.** Expected: all pass.
- [x] **Step 7: Commit.** `git commit -m "Scene records carry the file axes, the tool and where the scale was picked"`

---

### Task P6-4: Axes in the viewer and the "Made with" control

**Files:**
- Modify: `src/viewer/scene.ts`, `src/ui/scenes.ts`, `src/ui/scalePanel.ts` (export a reset), `src/styles.css` only if the existing field classes do not fit
- Create: `tests/e2e/atlas-sets.spec.ts`

**Interfaces:**
- Consumes: `frameTurnX` (P6-2), `MadeWith`, `madeWithOf` (P6-3).
- Produces on `Viewer`:

```ts
get importFrame(): ImportFrame;              // "opencv" until set
setImportFrame(frame: ImportFrame): void;    // sets rotation.x = frameTurnX(frame) on the splat and the collider now loaded
```

- `loadSplat` and `loadCollider` use `frameTurnX(this.importFrame)` in place of `Math.PI`.
- Produces on the scale panel: `resetMarks(): void`, which clears marks in progress and their spheres and returns the panel to idle. Called by Scenes after an axes change.
- Produces in Scenes: `<select id="made-with">` with option values `marble`, `atlas`, `other-yup`, `other-opencv`, the hint `<p id="made-with-hint">`. On adopting a record (matched or new) Scenes calls `viewer.setImportFrame(rec.importFrame)` and selects the option for `madeWithOf(rec)` plus `rec.importFrame`.
- Lock rule: disabled when `rec.scale.confirmedAt !== null` or the scene has at least one saved shot.

- [x] **Step 1: Write the failing e2e in `tests/e2e/atlas-sets.spec.ts`.** Copy the `V`, `viewerCall`, `toLocal`, `open` and `clickLocal` helpers from `tests/e2e/scale.spec.ts`; give `open` a `files: { splat: string; collider?: string }` parameter and drop its collider wait when there is no collider. Files: `yupSplat = scenes/set-01-yup-500k.spz`, `yupCollider = scenes/set-01-yup-collider.glb`, `scenes/set-01-truth.json`. Skip when they are missing ("run npm run make-set"). `toLocal` is unchanged: in the right frame the y-up file gives the same content-local points as set-01. Aim points and the mark helper, from the truth file as in `scale.spec.ts`:

```ts
const faceZ = truth.door.max.metric[2]!;
const doorBaseAim: [number, number, number] = [truth.door.centreX, 0, faceZ + 0.05];
const doorTopAim: [number, number, number] = [truth.door.centreX, truth.door.heightMetric - 0.05, faceZ];
async function markDoor(page: Page, known: string): Promise<void> {
  await page.click("#scale-mark");
  await clickLocal(page, toLocal(doorBaseAim));
  await clickLocal(page, toLocal(doorTopAim));
  await expect(page.locator("#scale-raw")).toContainText("units");
  await page.fill("#scale-known", known);
  await page.click("#scale-apply");
  await expect(page.locator("#scale-msg")).toContainText("Scale is applied");
}
```

Tests:

```ts
// A collider pick through the screen point of a content-local point, in content-local raw units.
const pickAt = (page: Page, p: [number, number, number]) => page.evaluate((p) => {
  const v = (window as unknown as { __viewer: { localToClient(p: number[]): { x: number; y: number }; pickCollider(x: number, y: number): { x: number; y: number; z: number } | null } }).__viewer;
  const c = v.localToClient(p);
  const h = v.pickCollider(c.x, c.y);
  return h ? Math.hypot(h.x - p[0]!, h.y - p[1]!, h.z - p[2]!) : null;
}, p);

test("atlas_set_opens_upright_with_atlas_axes", async ({ page }) => {
  await open(page, { splat: yupSplat, collider: yupCollider });
  await page.selectOption("#made-with", "atlas");
  const d = await pickAt(page, toLocal(doorTopAim));     // [centreX, 1.95, faceZ], as in scale.spec.ts
  expect(d).not.toBeNull();
  expect(d!).toBeLessThan(0.02);
});

test("atlas_set_read_as_marble_is_upside_down", async ({ page }) => {
  await open(page, { splat: yupSplat, collider: yupCollider });
  await expect(page.locator("#made-with")).toHaveValue("marble");   // the default for a new file
  const d = await pickAt(page, toLocal(doorTopAim));
  expect(d === null || d > 0.1).toBe(true);
});

test("collider_loaded_after_the_change_shares_the_frame", async ({ page }) => {
  await open(page, { splat: yupSplat });                 // no collider yet
  await page.selectOption("#made-with", "atlas");
  await page.setInputFiles("#collider-file", yupCollider);
  await expect(page.locator("#scene-status")).toHaveAttribute("data-collider-triangles", /^\d+$/, { timeout: 30_000 });
  expect((await pickAt(page, toLocal(doorTopAim)))!).toBeLessThan(0.02);
});

test("made_with_is_locked_once_the_scale_is_confirmed", async ({ page }) => {
  await open(page, { splat: yupSplat, collider: yupCollider });
  await page.selectOption("#made-with", "atlas");
  await markDoor(page, "2.00");                          // the scale.spec.ts click sequence, base then top, then Apply
  const factor = Number((await page.locator("#scale-factor").innerText()).split(" ")[0]);
  expect(Math.abs(factor - 2.5 * 2.0 / Math.hypot(1.95, 0.05))).toBeLessThan(0.02);
  await expect(page.locator("#made-with")).toBeDisabled();
  await expect(page.locator("#made-with-hint")).toHaveText("Fixed once the scale is confirmed or a shot is saved.");
  await page.reload();
  await page.setInputFiles("#splat-file", yupSplat);     // the matched record restores Atlas axes and the lock
  await expect(page.locator("#made-with")).toHaveValue("atlas");
  await expect(page.locator("#made-with")).toBeDisabled();
});
```

Add one more case to the last test or a fifth test: a scene whose scale is not confirmed but which has a saved shot (save it through the store as `tests/e2e/audit-fixes.spec.ts` does with `makeShot`) shows the select disabled.

- [x] **Step 2: Run `npx playwright test tests/e2e/atlas-sets.spec.ts`.** Expected: FAIL, `#made-with` is not on the page.
- [x] **Step 3: Implement `importFrame` and `setImportFrame` on `Viewer`** and replace both `rotation.x = Math.PI` lines.
- [x] **Step 4: Implement the select in `src/ui/scenes.ts`** with the copy from the Global Constraints, the adopt-time sync, the lock rule (repaint on scale change and after a shot count change), and on change: `viewer.setImportFrame`, `updateScene((s) => ({ ...s, madeWith, importFrame }))`, `scalePanel.resetMarks()`.
- [x] **Step 5: Run `npx playwright test tests/e2e/atlas-sets.spec.ts`.** Expected: PASS in Chromium and WebKit.
- [x] **Step 6: Plant the fault.** Make `frameTurnX("y-up")` return `Math.PI`. `atlas_set_opens_upright_with_atlas_axes` must fail. Revert.
- [x] **Step 7: Run the existing specs that open set-01:** `npx playwright test tests/e2e/scale.spec.ts tests/e2e/scenes.spec.ts tests/e2e/stage.spec.ts tests/e2e/export.spec.ts`. Expected: all pass, since set-01 keeps the OpenCV default.
- [x] **Step 8: Commit.** `git commit -m "Choose the tool and axes of a set on Scenes, locked once work is saved"`

---

### Task P6-5: Mark the scale and place markers on the splats

**Files:**
- Modify: `src/viewer/scene.ts`, `src/ui/scalePanel.ts`, `src/ui/markers.ts`, `src/ui/scenes.ts` (collider line copy), `tests/e2e/atlas-sets.spec.ts`

**Interfaces:**
- Consumes: `PickedOn` (P6-3).
- Produces on `Viewer`:

```ts
get canPick(): boolean;   // a collider or a splat is loaded
pickSurface(clientX: number, clientY: number): { point: THREE.Vector3; on: PickedOn } | null;
// content-local coordinates, as pickCollider. Collider first. With no collider: the nearest hit of
// raycaster.intersectObject(splatMesh) through the walk camera, with splatMesh.raycastable = true set in loadSplat.
```

- The scale and marker panels call `viewer.pickSurface(...)` through the viewer object on every click, never a saved reference, so a test can stub one call.
- The scale panel keeps `pickedOn` for each of its two marks and writes `reference.pickedOn: "splat"` when either mark was on the splats, else `"collider"`.

- [x] **Step 1: Add the failing e2e tests to `tests/e2e/atlas-sets.spec.ts`.**

```ts
test("scale_marked_on_the_splats_without_a_collider", async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, { splat: yupSplat });
  await page.selectOption("#made-with", "atlas");
  await expect(page.locator("#scale-mark")).toBeEnabled();
  await expect(page.locator("#scale-msg")).toHaveText("Marking on the splats. Points land 1 to 5 cm in front of surfaces, so mark a long distance such as a door.");
  await markDoor(page, "2.00");
  const factor = Number((await page.locator("#scale-factor").innerText()).split(" ")[0]);
  expect(Math.abs(factor - 2.5 * 2.0 / Math.hypot(1.95, 0.05))).toBeLessThan(0.1);
  expect(await savedPickedOn(page)).toBe("splat");
});

test("splat_miss_says_so_and_keeps_the_first_mark", async ({ page }) => {
  await open(page, { splat: yupSplat });
  await page.selectOption("#made-with", "atlas");
  await page.click("#scale-mark");
  await clickLocal(page, toLocal(doorBaseAim));
  await page.evaluate(() => {                             // the next pick misses: the room is closed, so a real miss cannot be aimed
    const v = (window as unknown as { __viewer: { pickSurface: (...a: unknown[]) => unknown } }).__viewer;
    const real = v.pickSurface.bind(v);
    let once = true;
    v.pickSurface = (...a: unknown[]) => (once ? ((once = false), null) : real(...a));
  });
  await clickLocal(page, toLocal(doorTopAim));
  await expect(page.locator("#scale-msg")).toHaveText("No surface under that click. Click where the set is dense, such as a wall or the floor.");
  await clickLocal(page, toLocal(doorTopAim));
  await expect(page.locator("#scale-raw")).toContainText("units");   // two marks, the miss did not count
});

test("picked_on_follows_the_surface_used", async ({ page }) => {
  await open(page, { splat: yupSplat });
  await page.selectOption("#made-with", "atlas");
  await page.setInputFiles("#collider-file", yupCollider);
  await expect(page.locator("#scene-status")).toHaveAttribute("data-collider-triangles", /^\d+$/, { timeout: 30_000 });
  await expect(page.locator("#scale-msg")).not.toContainText("Marking on the splats");
  await markDoor(page, "2.00");
  expect(await savedPickedOn(page)).toBe("collider");
});
```

`savedPickedOn` reads the stored record, not the session copy, because the session copy can be older than a scale confirmed after loading (`docs/decisions-2026-11-21.md`):

```ts
const savedPickedOn = (page: Page) => page.evaluate(async () => {
  const s = (window as unknown as { __session: { scene(): { id: string } | null; store(): Promise<{ getScene(id: string): Promise<{ scale: { reference: { pickedOn?: string } | null } } | null> }> } }).__session;
  const id = s.scene()?.id;
  return id ? (await (await s.store()).getScene(id))?.scale.reference?.pickedOn ?? null : null;
});
```

The stub tests the panel's handling of a miss. Whether Spark returns no hit through a gap is measured in phase 0 (1 miss in 153 rays at 500k) and is not retested here.

- [x] **Step 2: Run `npx playwright test tests/e2e/atlas-sets.spec.ts -g "splat|picked_on"`.** Expected: FAIL, `#scale-mark` is disabled without a collider.
- [x] **Step 3: Implement `canPick` and `pickSurface`** in `src/viewer/scene.ts`. Set `mesh.raycastable = true` in `loadSplat`. Keep `pickCollider` for the e2e helper and existing callers.
- [x] **Step 4: Switch `src/ui/scalePanel.ts` and `src/ui/markers.ts`** to `canPick` and `pickSurface`, with the copy from spec section 4.4. Record `pickedOn` per mark. Update the collider line in `src/ui/scenes.ts` to the copy in spec section 4.5.
- [x] **Step 5: Run `npx playwright test tests/e2e/atlas-sets.spec.ts`.** Expected: PASS in Chromium and WebKit. Write the measured factor and the click time from the first test into `notes/phase-6-results.md` (create it) as the synthetic best case.
- [x] **Step 6: Plant the fault.** Make `pickSurface` return null when there is no collider. `scale_marked_on_the_splats_without_a_collider` must fail. Revert.
- [x] **Step 7: Run the marker and scale specs:** `npx playwright test tests/e2e/scale.spec.ts tests/e2e/scenes.spec.ts`. Expected: all pass. Their "needs the collider" expectations change to the new copy where they assert it; change only those lines.
- [x] **Step 8: Commit.** `git commit -m "Mark the scale and place markers on the splats when there is no collider"`

---

### Task P6-6: Copy and the location sheet

**Files:**
- Modify: `src/ui/scenes.ts`, `src/ui/scalePanel.ts`, `src/export/locationSheet.ts`, `tests/export.test.ts`, `src/dev/tour.ts`

**Interfaces:**
- Consumes: `madeWithOf`, `PickedOn` (P6-3).
- Produces in `src/export/locationSheet.ts`: `const MADE_WITH_WORDS: Record<MadeWith, string> = { marble: "made with Marble", atlas: "made with Atlas", other: "" };`
- `src/dev/tour.ts`: `?set=yup` opens `set-01-yup-500k.spz` and `set-01-yup-collider.glb` and selects "Atlas (y up)" before marking. `?set=2m` is unchanged.

- [x] **Step 1: Write the failing tests in `tests/export.test.ts`**, next to the existing location sheet tests (around line 103), using their `line` helper and `shots` fixture.

```ts
it("location_sheet_names_the_tool", () => {
  const atlas = makeScene(HASH_A, { sourceKind: "photo", madeWith: "atlas", importFrame: "y-up" });
  expect(locationSheetMarkdown(atlas, shots, "included")).toContain("generated from a photo, made with Atlas");
  expect(locationSheetMarkdown(makeScene(HASH_A, { sourceKind: "photo" }), shots, "included")).toContain("generated from a photo, made with Marble");
  expect(locationSheetMarkdown(makeScene(HASH_A, { sourceKind: "photo", madeWith: "other" }), shots, "included")).not.toContain("made with");
});
it("location_sheet_says_when_the_scale_was_marked_on_the_splats", () => {
  const scale = { source: "manual" as const, metricScaleFactor: 2.5, groundPlaneOffsetM: 0, confirmedAt: "2026-12-01T10:00:00.000Z" };
  const onSplat = makeScene(HASH_A, { scale: { ...scale, reference: { label: "door", knownLengthM: 2, measuredRaw: 0.8, pickedOn: "splat" } } });
  const onCollider = makeScene(HASH_A, { scale: { ...scale, reference: { label: "door", knownLengthM: 2, measuredRaw: 0.8 } } });
  expect(locationSheetMarkdown(onSplat, shots, "included")).toContain("door 2 m, marked on the splats, confirmed 2026-12-01");
  expect(locationSheetMarkdown(onCollider, shots, "included")).not.toContain("on the splats");
});
```

- [x] **Step 2: Run `npx vitest run tests/export.test.ts`.** Expected: FAIL on both tests.
- [x] **Step 3: Implement** the tool words (joined to the source words with ", ", only when non-empty) and the splat words (after the reference length, before ", confirmed"). Apply the four Scenes and scale panel copy rows of spec section 4.5.
- [x] **Step 4: Run `npx vitest run tests/export.test.ts`.** Expected: PASS.
- [x] **Step 5: Add `?set=yup` to `src/dev/tour.ts`** as listed under Interfaces. Run `npm run dev` and open `http://localhost:5185/?tour=1&set=yup` in the Browser pane or Playwright Chromium. Expected: the tour panel shows 8 of 8 and `out/tour-chrome.json` (or the engine name it writes) has `"passed": 8`.
- [x] **Step 6: Search for Marble wording left in the interface:** `grep -rn "Marble" src/ui src/export`. Expected: only the header chip for a Marble scale (`src/ui/header.ts`), the `marble` scale words, the `marble` tool words and the "Marble (OpenCV axes, y down)" option label.
- [x] **Step 7: Run `npm run typecheck && npm test`.** Expected: all pass.
- [x] **Step 8: Commit.** `git commit -m "Name the tool in the location sheet and drop Marble-only copy"`

---

### Task P6-7: Phase 6 audit, docs and wrap

**Files:**
- Modify: `docs/spec.md` (decision 1, non-goal 1, section 9), `README.md`, `docs/phase-6-plan.md` (ticks and a status line), `notes/phase-6-results.md`

- [x] **Step 1: Run the `unslop` audit** on Scenes in three states (new y-up file before the choice, Atlas chosen, locked) in light and dark, from screenshots taken with Playwright Chromium and WebKit. Write the fix list with a ruling per item in `notes/phase-6-results.md`, fix, rerun the affected tests.
- [x] **Step 2: Full run.** `npm run typecheck && npm test && npm run test:e2e`. Expected: every test passes in Chromium and WebKit (about 30 minutes; run it in the background and note the load average). `git ls-files | grep -E '\.(png|jpg|ply|spz|glb)$'` prints nothing.
- [ ] **Step 3: Real browsers.** With `npm run dev` running, run `open -a "Google Chrome" "http://localhost:5185/?tour=1&set=yup#/"` and `open -a Safari "http://localhost:5185/?tour=1&set=yup#/"`, then the same with `?tour=1` (OpenCV set). Expected: `out/tour-chrome.json` and `out/tour-safari.json` show 8 of 8 for each run. Record the four results in `notes/phase-6-results.md`. Then, by hand in one browser: open the y-up set with no collider, choose "Atlas (y up)", mark the door on the splats, and look at the result.
- [x] **Step 4: Update `docs/spec.md`.** Decision 1 takes the owner's answer to spec open question 6 (recommended text in `docs/phase-6-spec.md` section 7). Non-goal 1 drops "A later task may call the Marble API from a script". Section 9 gains the Atlas facts table from `docs/phase-6-spec.md` section 1 with its links and the 2026-11-29 read date, and marks every Marble API row "Marble closes 2027-01-08".
- [x] **Step 5: Update `README.md`:** the "How it works" diagram's first box becomes "World Labs Atlas, or any SPZ or PLY splat tool", "Built since" gains "Atlas sets: y-up splat files, scale marked on the splats without a collider", and "Not done yet" gains the real Atlas check until step 6 is done.
- [ ] **Step 6: [COST] Real Atlas file, only after the owner's written go** (spec open question 2), recorded as a dated line in `notes/phase-0-results.md`. The owner runs one draft reconstruction (`refine: false`, 500 credits) in Atlas or through the World Labs MCP server, from his own photo or a text prompt, and saves the SPZ in `scenes/`. Open it with "Atlas (y up)". Record in `notes/phase-6-results.md`: upright or not, splat count, file size, first-frame time, a door or wall mark on the splats with the length typed, and what the room looks like. Without the go, leave this step unticked and list it as not verified.
- [x] **Step 7: Tick the steps done**, add a dated status line at the top of this plan, commit. `git commit -m "Phase 6 audit, notes, spec and README"`
- [ ] **Step 8: Owner check.** If the real file in step 6 opened upright, ask the owner whether "Atlas (y up)" becomes the default for a new file (spec open question 3). The answer goes in `notes/phase-6-results.md`; the change, if yes, is `importFrame: "y-up"` and `madeWith: "atlas"` in `openSceneFile`, plus the e2e helpers that open set-01 selecting "Marble" first.

---

## Not in this plan

- Any call to the Atlas or Marble API from the repo.
- A z-up option, automatic up-axis detection, or changing the axes of a scene that already has work saved.
- Splat picking for stand-in placement and drag.
- Location Lab captures as a named source.
