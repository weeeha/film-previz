import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const splat = path.resolve("scenes/set-01-500k.spz");
const collider = path.resolve("scenes/set-01-collider.glb");
const truthFile = path.resolve("scenes/set-01-truth.json");

type V = {
  setRunning(on: boolean): void;
  content: { scale: { x: number }; position: { y: number } };
  scene: { getObjectByName(n: string): { layers: { mask: number }; position: { y: number }; geometry: { boundingBox: { min: { y: number }; max: { y: number } } | null; computeBoundingBox(): void } } | undefined };
  localToClient(p: [number, number, number]): { x: number; y: number };
};
const viewerCall = <T>(page: Page, fn: (v: V) => T) =>
  page.evaluate(`(${fn.toString()})(window.__viewer)`) as Promise<T>;

/** Door points in content-local raw units. Metric (x, y, z) maps to (x, y - 1.2, z) / 2.5 (see set-01-truth.json). */
const toLocal = (m: [number, number, number]): [number, number, number] => [m[0] / 2.5, (m[1] - 1.2) / 2.5, m[2] / 2.5];

async function open(page: Page, withCollider: boolean): Promise<void> {
  await page.goto("/#/");
  await page.setInputFiles("#splat-file", splat);
  if (withCollider) await page.setInputFiles("#collider-file", collider);
  await expect(page.locator("#scene-status")).toHaveAttribute("data-splats", /^\d+$/, { timeout: 90_000 });
  if (withCollider) await expect(page.locator("#scene-status")).toHaveAttribute("data-collider-triangles", /^\d+$/, { timeout: 30_000 });
  await page.waitForTimeout(1500); // let Spark finish its first sort
  // Chromium on SwiftShader draws 500k splats at about 1 fps: stop the loop (setRunning) so clicks and checks are not starved.
  await viewerCall(page, (v) => v.setRunning(false));
  await page.locator("#scale-panel").scrollIntoViewIfNeeded();
}

/**
 * Clicks the screen point of a content-local point, on a whole pixel (WebKit truncates a fractional mouse point), and
 * returns the collider hit at that pixel, read before the click. A pixel of the 190 px preview spans about 3 cm of the
 * room, so the factor is checked against what the clicks hit as well as against the aimed points.
 */
const clickLocal = async (page: Page, p: [number, number, number]): Promise<[number, number, number] | null> => {
  // Clicking a panel button scrolls the page; bring the canvas back so the point is inside the window.
  const r = await page.evaluate((p) => {
    const v = (window as unknown as { __viewer: V & { renderer: { domElement: HTMLElement }; pickCollider(x: number, y: number): { x: number; y: number; z: number } | null } }).__viewer;
    v.renderer.domElement.scrollIntoView({ block: "start" });
    const c = v.localToClient(p);
    const x = Math.round(c.x), y = Math.round(c.y);
    const h = v.pickCollider(x, y);
    return { x, y, hit: h ? [h.x, h.y, h.z] as [number, number, number] : null };
  }, p);
  expect(r.y).toBeGreaterThan(0);
  expect(r.y).toBeLessThan(720);
  await page.mouse.click(r.x, r.y);
  return r.hit;
};
const rawDistance = (a: [number, number, number] | null, b: [number, number, number] | null) => Math.hypot(a![0] - b![0], a![1] - b![1], a![2] - b![2]);

test("scale_two_point_marking_then_measure_and_restore", async ({ page }) => {
  test.skip(!fs.existsSync(splat) || !fs.existsSync(collider) || !fs.existsSync(truthFile), "scenes/ is empty: run npm run make-set");
  test.setTimeout(240_000);
  const truth = JSON.parse(fs.readFileSync(truthFile, "utf8")) as { door: { centreX: number; heightMetric: number; max: { metric: number[] } } };
  const faceZ = truth.door.max.metric[2]!; // the door face, 0.05 m in front of the wall
  // Aim at the floor in front of the door and a little inside the door face, 0.05 m under its top edge.
  // The distance between these two hits is sqrt(1.95^2 + 0.05^2) = 1.9506 m, not 2.00 m, so the factor
  // comes out 2.5 * 2.00 / 1.9506 = 2.563 and not 2.5. Typing 2.00 anyway is what a user does with a rough mark.
  const base: [number, number, number] = [truth.door.centreX, 0, faceZ + 0.05];
  const top: [number, number, number] = [truth.door.centreX, truth.door.heightMetric - 0.05, faceZ];
  const expectedFactor = 2.5 * 2.0 / Math.hypot(1.95, 0.05);

  await open(page, true);
  await page.click("#scale-mark");
  const hitBase = await clickLocal(page, toLocal(base));
  const hitTop = await clickLocal(page, toLocal(top));
  await expect(page.locator("#scale-raw")).toContainText("units");
  await page.fill("#scale-known", "2.00");
  await page.click("#scale-apply");

  await expect(page.locator("#scale-badge")).toContainText(/manual/i);
  const factorText = await page.locator("#scale-factor").innerText();
  const factor = Number(factorText.split(" ")[0]);
  // Exact against what the two clicks hit; within about one pixel of the aimed points.
  expect(Math.abs(factor - 2.0 / rawDistance(hitBase, hitTop))).toBeLessThan(0.002);
  expect(factor).toBeGreaterThan(expectedFactor - 0.05);
  expect(factor).toBeLessThan(expectedFactor + 0.05);

  // Floor is y = 0: the floor point (metric y 0) sits at world y 0.
  const floorY = await viewerCall(page, (v) => v.content.scale.x * ((0 - 1.2) / 2.5) + v.content.position.y);
  expect(Math.abs(floorY)).toBeLessThan(0.01);

  // The reference figure stands on the floor, 1.75 m tall, on the helper layer.
  const fig = await viewerCall(page, (v) => {
    const f = v.scene.getObjectByName("reference-figure")!;
    f.geometry.computeBoundingBox();
    const b = f.geometry.boundingBox!;
    return { height: b.max.y - b.min.y, baseY: f.position.y + b.min.y, mask: f.layers.mask };
  });
  expect(fig.height).toBeCloseTo(1.75, 2);
  expect(Math.abs(fig.baseY)).toBeLessThan(0.001);
  expect(fig.mask).toBe(2); // helper layer only

  // The check line, and the measure tool with two new real clicks at the same two points.
  const check = Number(await page.locator("#scale-check").getAttribute("data-m"));
  expect(Math.abs(check - 2.0)).toBeLessThan(0.02);
  const mBase = await clickLocal(page, toLocal(base));
  const mTop = await clickLocal(page, toLocal(top));
  await expect(page.locator("#scale-measure")).toHaveAttribute("data-m", /^\d/);
  const measured = Number(await page.locator("#scale-measure").getAttribute("data-m"));
  console.log("scale factor", factor, "expected", expectedFactor, "measure tool", measured);
  expect(Math.abs(measured - factor * rawDistance(mBase, mTop))).toBeLessThan(0.005);
  expect(Math.abs(measured - 2.0)).toBeLessThan(0.05);

  // Reload, open the same file again, the scale is restored.
  await page.reload();
  await open(page, false);
  await expect(page.locator("#scale-badge")).toContainText(/manual/i);
  const factor2 = Number((await page.locator("#scale-factor").innerText()).split(" ")[0]);
  expect(factor2).toBeCloseTo(factor, 3);
  expect(await viewerCall(page, (v) => v.content.scale.x)).toBeCloseTo(factor, 3);
  expect(await viewerCall(page, (v) => v.scene.getObjectByName("reference-figure") !== undefined)).toBe(true);
});

// Since phase 6 a scene file is enough: without a collider the marks land on the splats (atlas-sets.spec.ts).
test("scale_marking_needs_a_scene_and_says_so", async ({ page }) => {
  await page.goto("/#/");
  await expect(page.locator("#scale-mark")).toBeDisabled();
  await expect(page.locator("#scale-msg")).toHaveText("Open a scene file to mark a known distance.");
  await expect(page.locator("#scale-badge")).toContainText("Not confirmed");
});
