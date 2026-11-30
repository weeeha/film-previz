import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { makeShot } from "../helpers/model";

// Phase 6: sets stored in y-up axes (Atlas, from its docs), the Made with control, and marking on the splats.
// The y-up files hold the same synthetic room as set-01: in the right frame both give the same content-local
// points, (x, y - 1.2, z) / 2.5, so the aim helpers below are the ones scale.spec.ts uses.
const yupSplat = path.resolve("scenes/set-01-yup-500k.spz");
const yupCollider = path.resolve("scenes/set-01-yup-collider.glb");
const truthFile = path.resolve("scenes/set-01-truth.json");
const haveFiles = () => fs.existsSync(yupSplat) && fs.existsSync(yupCollider) && fs.existsSync(truthFile);

type V = { setRunning(on: boolean): void };
const viewerCall = <T>(page: Page, fn: (v: V) => T) => page.evaluate(`(${fn.toString()})(window.__viewer)`) as Promise<T>;
const toLocal = (m: [number, number, number]): [number, number, number] => [m[0] / 2.5, (m[1] - 1.2) / 2.5, m[2] / 2.5];

type Truth = { door: { centreX: number; heightMetric: number; max: { metric: number[] } } };
const truth = (): Truth => JSON.parse(fs.readFileSync(truthFile, "utf8")) as Truth;
const aims = () => {
  const t = truth();
  const faceZ = t.door.max.metric[2]!;
  return {
    base: [t.door.centreX, 0, faceZ + 0.05] as [number, number, number],
    top: [t.door.centreX, t.door.heightMetric - 0.05, faceZ] as [number, number, number],
  };
};
/**
 * A floor point in front of the walk camera, metric (0, 0, -2). The room is close to mirror-symmetric in z, so a
 * point on a wall can land near the opposite wall of a flipped room. A floor point cannot: flipped, the floor is
 * above the camera and the ray goes on to the ceiling, 0.6 raw units away.
 */
const FLOOR_AIM: [number, number, number] = [0, 0, -2];
/** The factor scale.spec.ts expects for these two aims with 2.00 m typed. */
const EXPECTED_FACTOR = 2.5 * 2.0 / Math.hypot(1.95, 0.05);

async function open(page: Page, files: { splat: string; collider?: string }): Promise<void> {
  await page.goto("/#/");
  await page.setInputFiles("#splat-file", files.splat);
  if (files.collider) await page.setInputFiles("#collider-file", files.collider);
  await expect(page.locator("#scene-status")).toHaveAttribute("data-splats", /^\d+$/, { timeout: 90_000 });
  if (files.collider) await expect(page.locator("#scene-status")).toHaveAttribute("data-collider-triangles", /^\d+$/, { timeout: 30_000 });
  await page.waitForTimeout(1500); // let Spark finish its first sort
  await viewerCall(page, (v) => v.setRunning(false));
  await page.locator("#scale-panel").scrollIntoViewIfNeeded();
}

/**
 * Clicks the screen point of a content-local point on a whole pixel (WebKit truncates a fractional mouse point) and
 * returns what pickSurface finds at that pixel, read before the click. A pixel of the 190 px preview spans about
 * 3 cm of the room, so factors are checked against what the clicks hit as well as against the aimed points.
 */
const clickLocal = async (page: Page, p: [number, number, number]): Promise<[number, number, number] | null> => {
  const r = await page.evaluate((p) => {
    const v = (window as unknown as { __viewer: { renderer: { domElement: HTMLElement }; localToClient(p: number[]): { x: number; y: number }; pickSurface(x: number, y: number): { point: { x: number; y: number; z: number } } | null } }).__viewer;
    v.renderer.domElement.scrollIntoView({ block: "start" });
    const c = v.localToClient(p);
    const x = Math.round(c.x), y = Math.round(c.y);
    const h = v.pickSurface(x, y);
    return { x, y, hit: h ? [h.point.x, h.point.y, h.point.z] as [number, number, number] : null };
  }, p);
  expect(r.y).toBeGreaterThan(0);
  expect(r.y).toBeLessThan(720);
  await page.mouse.click(r.x, r.y);
  return r.hit;
};

/** Distance in raw units between a content-local point and the collider hit through its screen point, or null on a miss. */
const pickAt = (page: Page, p: [number, number, number]) => page.evaluate((p) => {
  const v = (window as unknown as { __viewer: { localToClient(p: number[]): { x: number; y: number }; pickCollider(x: number, y: number): { x: number; y: number; z: number } | null } }).__viewer;
  const c = v.localToClient(p);
  const h = v.pickCollider(c.x, c.y);
  return h ? Math.hypot(h.x - p[0]!, h.y - p[1]!, h.z - p[2]!) : null;
}, p);

/** Marks the door base and top and applies the scale. Returns 2 / (raw distance between what the clicks hit). */
async function markDoor(page: Page, known: string): Promise<number> {
  const a = aims();
  await page.click("#scale-mark");
  const hb = await clickLocal(page, toLocal(a.base));
  const ht = await clickLocal(page, toLocal(a.top));
  await expect(page.locator("#scale-raw")).toContainText("units");
  await page.fill("#scale-known", known);
  await page.click("#scale-apply");
  await expect(page.locator("#scale-msg")).toContainText("Scale is applied");
  return Number(known) / Math.hypot(hb![0] - ht![0], hb![1] - ht![1], hb![2] - ht![2]);
}

const factorShown = async (page: Page) => Number((await page.locator("#scale-factor").innerText()).split(" ")[0]);

test.beforeEach(() => { test.skip(!haveFiles(), "scenes/ has no y-up set: run npm run make-set"); });

test("atlas_set_opens_upright_with_atlas_axes", async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, { splat: yupSplat, collider: yupCollider });
  await page.selectOption("#made-with", "atlas");
  for (const aim of [aims().top, FLOOR_AIM]) {
    const d = await pickAt(page, toLocal(aim));
    expect(d).not.toBeNull();
    expect(d!).toBeLessThan(0.02);
  }
});

test("atlas_set_read_as_marble_is_upside_down", async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, { splat: yupSplat, collider: yupCollider });
  await expect(page.locator("#made-with")).toHaveValue("marble"); // the default for a new file
  const d = await pickAt(page, toLocal(FLOOR_AIM));
  expect(d === null || d > 0.1).toBe(true);
});

test("collider_loaded_after_the_change_shares_the_frame", async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, { splat: yupSplat });
  await page.selectOption("#made-with", "atlas");
  await page.setInputFiles("#collider-file", yupCollider);
  await expect(page.locator("#scene-status")).toHaveAttribute("data-collider-triangles", /^\d+$/, { timeout: 30_000 });
  const d = await pickAt(page, toLocal(aims().top));
  expect(d).not.toBeNull();
  expect(d!).toBeLessThan(0.02);
});

test("made_with_is_locked_once_the_scale_is_confirmed", async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, { splat: yupSplat, collider: yupCollider });
  await page.selectOption("#made-with", "atlas");
  await expect(page.locator("#made-with-hint")).toHaveText("If the room looks upside down, change this.");
  const fromHits = await markDoor(page, "2.00");
  expect(Math.abs((await factorShown(page)) - fromHits)).toBeLessThan(0.002);
  expect(Math.abs((await factorShown(page)) - EXPECTED_FACTOR)).toBeLessThan(0.05);
  await expect(page.locator("#made-with")).toBeDisabled();
  await expect(page.locator("#made-with-hint")).toHaveText("Fixed once the scale is confirmed or a shot is saved.");
  await page.reload();
  await page.setInputFiles("#splat-file", yupSplat); // the matched record restores the Atlas axes and the lock
  await expect(page.locator("#scene-status")).toHaveAttribute("data-splats", /^\d+$/, { timeout: 90_000 });
  await expect(page.locator("#made-with")).toHaveValue("atlas");
  await expect(page.locator("#made-with")).toBeDisabled();
});

test("made_with_is_locked_once_a_shot_is_saved", async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, { splat: yupSplat, collider: yupCollider });
  await expect(page.locator("#made-with")).toBeEnabled();
  await page.evaluate(async (shot) => {
    const w = window as unknown as { __session: { scene(): { id: string } | null; refresh(): Promise<void>; store(): Promise<{ saveShot(s: unknown): Promise<void> }> } };
    const id = w.__session.scene()!.id;
    await (await w.__session.store()).saveShot({ ...(shot as object), sceneId: id });
    await w.__session.refresh();
  }, makeShot("placeholder", 1, { scaleConfirmed: false }));
  await page.goto("/#/shots");
  await page.goto("/#/");
  await expect(page.locator("#made-with")).toBeDisabled();
  await expect(page.locator("#made-with-hint")).toHaveText("Fixed once the scale is confirmed or a shot is saved.");
});

// ----- P6-5: marking on the splats when there is no collider -----

/** pickedOn of the stored scene record, read from the store: the session copy can be older than a scale confirmed after loading. */
const savedPickedOn = (page: Page) => page.evaluate(async () => {
  const s = (window as unknown as { __session: { scene(): { id: string } | null; store(): Promise<{ getScene(id: string): Promise<{ scale: { reference: { pickedOn?: string } | null } } | null> }> } }).__session;
  const id = s.scene()?.id;
  return id ? ((await (await s.store()).getScene(id))?.scale.reference?.pickedOn ?? null) : null;
});

test("scale_marked_on_the_splats_without_a_collider", async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, { splat: yupSplat });
  await page.selectOption("#made-with", "atlas");
  await expect(page.locator("#scale-mark")).toBeEnabled();
  await expect(page.locator("#scale-msg")).toHaveText("Marking on the splats. Points land 1 to 5 cm in front of surfaces, so mark a long distance such as a door.");
  const fromHits = await markDoor(page, "2.00");
  const factor = await factorShown(page);
  expect(Math.abs(factor - fromHits)).toBeLessThan(0.002);
  expect(Math.abs(factor - EXPECTED_FACTOR)).toBeLessThan(0.1);
  await expect.poll(() => savedPickedOn(page)).toBe("splat");
  // For notes/phase-6-results.md: the factor and the cost of one splat pick through the middle of the view.
  const ms = await page.evaluate(() => {
    const v = (window as unknown as { __viewer: { renderer: { domElement: HTMLElement }; pickSurface(x: number, y: number): unknown } }).__viewer;
    const r = v.renderer.domElement.getBoundingClientRect();
    const t = performance.now();
    v.pickSurface(r.left + r.width / 2, r.top + r.height / 2);
    return performance.now() - t;
  });
  console.log(`MEASURED ${test.info().project.name}: factor ${factor.toFixed(3)} against ${EXPECTED_FACTOR.toFixed(3)} on the collider, one splat pick ${ms.toFixed(0)} ms`);
});

test("splat_miss_says_so_and_keeps_the_first_mark", async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, { splat: yupSplat });
  await page.selectOption("#made-with", "atlas");
  await page.click("#scale-mark");
  await clickLocal(page, toLocal(aims().base));
  // The room is closed, so a real miss cannot be aimed: the next pick misses through a stub.
  await page.evaluate(() => {
    const v = (window as unknown as { __viewer: { pickSurface: (...a: unknown[]) => unknown } }).__viewer;
    const real = v.pickSurface.bind(v);
    let once = true;
    v.pickSurface = (...a: unknown[]) => (once ? ((once = false), null) : real(...a));
  });
  // A plain click here: clickLocal reads pickSurface itself, which would spend the stubbed miss.
  const c = await page.evaluate((p) => (window as unknown as { __viewer: { localToClient(p: number[]): { x: number; y: number } } }).__viewer.localToClient(p), toLocal(aims().top));
  await page.mouse.click(Math.round(c.x), Math.round(c.y));
  await expect(page.locator("#scale-msg")).toHaveText("No surface under that click. Click where the set is dense, such as a wall or the floor.");
  await clickLocal(page, toLocal(aims().top));
  await expect(page.locator("#scale-raw")).toContainText("units"); // two marks: the miss did not count
});

test("picked_on_follows_the_surface_used", async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, { splat: yupSplat });
  await page.selectOption("#made-with", "atlas");
  await page.setInputFiles("#collider-file", yupCollider);
  await expect(page.locator("#scene-status")).toHaveAttribute("data-collider-triangles", /^\d+$/, { timeout: 30_000 });
  await expect(page.locator("#scale-msg")).not.toContainText("Marking on the splats");
  const fromHits = await markDoor(page, "2.00");
  expect(Math.abs((await factorShown(page)) - fromHits)).toBeLessThan(0.002);
  expect(Math.abs((await factorShown(page)) - EXPECTED_FACTOR)).toBeLessThan(0.05);
  await expect.poll(() => savedPickedOn(page)).toBe("collider");
});

// ----- review fixes -----

const viewerFrame = (page: Page) => page.evaluate(() => (window as unknown as { __viewer: { importFrame: string } }).__viewer.importFrame);
const yupPly = path.resolve("scenes/set-01-yup-500k.ply");
const opencvSplat = path.resolve("scenes/set-01-500k.spz");

test("mismatch_reads_the_file_in_the_saved_scenes_axes", async ({ page }) => {
  test.setTimeout(360_000);
  // Scene B: the y-up file, read as Atlas.
  await open(page, { splat: yupSplat });
  await page.selectOption("#made-with", "atlas");
  await expect.poll(() => viewerFrame(page)).toBe("y-up");
  // Scene C: an OpenCV file, a new record on the default axes.
  await page.setInputFiles("#splat-file", opencvSplat);
  await expect(page.locator("#file-name")).toHaveText("set-01-500k.spz", { timeout: 90_000 });
  await expect.poll(() => viewerFrame(page)).toBe("opencv");
  // Choose file again for B with a different file (the same room as PLY): a hash mismatch with B.
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose file again for set-01-yup-500k" }).click();
  await (await chooser).setFiles(yupPly);
  await expect(page.locator("#mismatch")).toBeVisible({ timeout: 120_000 });
  expect(await viewerFrame(page)).toBe("y-up"); // B's axes, not C's
});

test("failed_save_puts_the_axes_back", async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, { splat: yupSplat });
  await page.evaluate(async () => {
    const st = await (window as unknown as { __session: { store(): Promise<{ saveScene: (s: unknown) => Promise<void> }> } }).__session.store();
    const real = st.saveScene.bind(st);
    let once = true;
    st.saveScene = (s: unknown) => (once ? ((once = false), Promise.reject(new Error("disk full"))) : real(s));
  });
  await page.selectOption("#made-with", "atlas");
  await expect(page.locator("#details-msg")).toContainText("Could not save");
  expect(await viewerFrame(page)).toBe("opencv");
  await expect(page.locator("#made-with")).toHaveValue("marble");
});
