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

const clickLocal = async (page: Page, p: [number, number, number]) => {
  const c = await page.evaluate((p) => {
    const v = (window as unknown as { __viewer: { renderer: { domElement: HTMLElement }; localToClient(p: number[]): { x: number; y: number } } }).__viewer;
    v.renderer.domElement.scrollIntoView({ block: "start" });
    return v.localToClient(p);
  }, p);
  expect(c.y).toBeGreaterThan(0);
  expect(c.y).toBeLessThan(720);
  await page.mouse.click(Math.round(c.x), Math.round(c.y)); // whole pixels: WebKit truncates a fractional mouse point
};

/** Distance in raw units between a content-local point and the collider hit through its screen point, or null on a miss. */
const pickAt = (page: Page, p: [number, number, number]) => page.evaluate((p) => {
  const v = (window as unknown as { __viewer: { localToClient(p: number[]): { x: number; y: number }; pickCollider(x: number, y: number): { x: number; y: number; z: number } | null } }).__viewer;
  const c = v.localToClient(p);
  const h = v.pickCollider(c.x, c.y);
  return h ? Math.hypot(h.x - p[0]!, h.y - p[1]!, h.z - p[2]!) : null;
}, p);

async function markDoor(page: Page, known: string): Promise<void> {
  const a = aims();
  await page.click("#scale-mark");
  await clickLocal(page, toLocal(a.base));
  await clickLocal(page, toLocal(a.top));
  await expect(page.locator("#scale-raw")).toContainText("units");
  await page.fill("#scale-known", known);
  await page.click("#scale-apply");
  await expect(page.locator("#scale-msg")).toContainText("Scale is applied");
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
  await markDoor(page, "2.00");
  expect(Math.abs((await factorShown(page)) - EXPECTED_FACTOR)).toBeLessThan(0.02);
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
