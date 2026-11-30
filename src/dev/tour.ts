// Dev-only feature tour. Open http://localhost:5185/?tour=1 in any browser with `npm run dev` running and
// `npm run make-set` done. It drives the real interface with DOM events, the way a person would click through it,
// so the same check runs in a real Chrome and a real Safari window without WebDriver or browser settings.
//
// It covers the five features of the build: scenes (load, collider, scale), shots (save, edit, delete with undo),
// stand-ins, camera moves (preview, end frame) and the export zip (with the floor plan). Results show in a panel on
// the page and are posted to the dev server, which writes them to out/tour-<browser>.json (git-ignored).
// The shots it saves are deleted again at the end, so the scene's own shots are left as they were.
import { unzipSync, strFromU8 } from "fflate";

type Step = { step: string; ok: boolean; detail: string; ms: number };
/** Files from the export, sent with the report so the renders of each browser can be looked at afterwards. */
const evidence: Record<string, string> = {};
const b64 = (b: Uint8Array): string => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
type W = {
  __viewer: {
    localToClient(p: [number, number, number]): { x: number; y: number };
    renderer: { domElement: HTMLCanvasElement };
    importFrame: "opencv" | "y-up";
  };
  __session: {
    scene(): { id: string } | null;
    shots(): Array<{ id: string; number: number; name: string; endFrame?: unknown; standIns: unknown[]; move: { kind: string } }>;
    store(): Promise<{ deleteShot(sceneId: string, id: string): Promise<void> }>;
    refresh(): Promise<void>;
  };
};
const w = () => window as unknown as W;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel);

async function until<T>(what: string, fn: () => T | null | undefined | false, timeoutMs = 60_000): Promise<T> {
  const t0 = performance.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (performance.now() - t0 > timeoutMs) throw new Error(`timed out waiting for ${what}`);
    await sleep(100);
  }
}

async function route(hash: string, heading: string): Promise<void> {
  location.hash = hash;
  await until(`the ${heading} heading`, () => [...document.querySelectorAll("h1")].some((h) => h.textContent === heading));
}

function click(sel: string): void {
  const e = $(sel);
  if (!e) throw new Error(`${sel} is not on the page`);
  if ((e as HTMLButtonElement).disabled) throw new Error(`${sel} is disabled`);
  e.click();
}

function type(sel: string, value: string, events: Array<"input" | "change" | "blur"> = ["input", "change"]): void {
  const e = $<HTMLInputElement>(sel);
  if (!e) throw new Error(`${sel} is not on the page`);
  e.focus();
  e.value = value;
  for (const ev of events) e.dispatchEvent(new Event(ev, { bubbles: true }));
  e.blur();
}

function select(sel: string, value: string): void {
  const e = $<HTMLSelectElement>(sel);
  if (!e) throw new Error(`${sel} is not on the page`);
  e.value = value;
  e.dispatchEvent(new Event("change", { bubbles: true }));
}

/** Put a file fetched from the dev server's /scenes/ into a file input, as a file picker would. */
async function pick(sel: string, url: string, name: string): Promise<number> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}: run npm run make-set`);
  const file = new File([await res.blob()], name, { type: "application/octet-stream" });
  const input = $<HTMLInputElement>(sel);
  if (!input) throw new Error(`${sel} is not on the page`);
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  return file.size;
}

/** A click on the viewport at a point of the scene, given in content-local raw units. */
function clickScene(p: [number, number, number]): void {
  const v = w().__viewer;
  const c = v.localToClient(p);
  const dom = v.renderer.domElement;
  const opt = { bubbles: true, clientX: c.x, clientY: c.y, pointerId: 1, isPrimary: true, button: 0 };
  dom.dispatchEvent(new PointerEvent("pointerdown", { ...opt, buttons: 1 }));
  dom.dispatchEvent(new PointerEvent("pointerup", { ...opt, buttons: 0 }));
}

/** Metric (x, y, z) to content-local raw units of the synthetic set (see scenes/set-01-truth.json). */
const toLocal = (m: [number, number, number]): [number, number, number] => [m[0] / 2.5, (m[1] - 1.2) / 2.5, m[2] / 2.5];

async function saveShot(): Promise<number> {
  const before = w().__session.shots().length;
  const asNew = $<HTMLButtonElement>("#save-as-new");
  if (asNew && asNew.offsetParent !== null) asNew.click(); else click("#save-shot");
  const msg = await until("the saved line", () => /^Saved shot (\d+),/.exec($("#save-msg")?.textContent ?? ""), 120_000);
  await until("the new shot in the session", () => w().__session.shots().length === before + 1);
  return Number(msg[1]);
}

/** Capture the export zip instead of letting the browser save it, so no download prompt appears. */
function catchDownload(): Promise<{ name: string; bytes: Uint8Array }> {
  return new Promise((resolve, reject) => {
    const orig = HTMLAnchorElement.prototype.click;
    const timer = setTimeout(() => { HTMLAnchorElement.prototype.click = orig; reject(new Error("no download within 120 s")); }, 120_000);
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      if (!this.download.endsWith(".zip")) return orig.call(this);
      HTMLAnchorElement.prototype.click = orig;
      clearTimeout(timer);
      const name = this.download;
      fetch(this.href).then((r) => r.arrayBuffer()).then((b) => resolve({ name, bytes: new Uint8Array(b) }), reject);
    };
  });
}

/** Animation frames in one second. A covered or hidden window gets few or none, and the move preview needs them. */
function framesPerSecond(): Promise<number> {
  return new Promise((resolve) => {
    let n = 0;
    const t0 = performance.now();
    const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); };
    requestAnimationFrame(f);
    setTimeout(() => resolve(n), 1100);
  });
}

const isJpeg = (b: Uint8Array | undefined) => !!b && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isPng = (b: Uint8Array | undefined) => !!b && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

function browserName(): string {
  const ua = navigator.userAgent;
  if (/Edg\//.test(ua)) return "edge";
  if (/Chrome\//.test(ua)) return "chrome";
  if (/Firefox\//.test(ua)) return "firefox";
  if (/Safari\//.test(ua)) return "safari";
  return "other";
}

export async function runTour(): Promise<void> {
  // Run once per visit: drop ?tour from the address so a reload (or a hot update) does not start it again.
  const u = new URL(location.href);
  const big = u.searchParams.get("set") === "2m"; // ?set=2m opens the 2M splat file instead of the 500k one
  const yup = u.searchParams.get("set") === "yup"; // ?set=yup opens the y-up copy of the 500k set and reads it as Atlas
  reportSuffix = yup ? "yup" : "";
  u.searchParams.delete("tour");
  u.searchParams.delete("set");
  history.replaceState(null, "", u.pathname + u.search + u.hash);
  const steps: Step[] = [];
  const panel = document.createElement("pre");
  panel.id = "tour-panel";
  panel.style.cssText = "position:fixed;right:8px;bottom:8px;z-index:9999;max-width:520px;max-height:60vh;overflow:auto;margin:0;padding:8px 10px;font:12px/1.4 ui-monospace,Menlo,monospace;background:#101214ee;color:#e6e8ec;border-radius:4px;white-space:pre-wrap";
  document.body.append(panel);
  const show = (tail = "") => { panel.textContent = `Tour, ${browserName()}\n` + steps.map((s) => `${s.ok ? "PASS" : "FAIL"} ${s.step}: ${s.detail}`).join("\n") + tail; };
  const step = async (name: string, fn: () => Promise<string>): Promise<boolean> => {
    show(`\n...  ${name}`);
    const t0 = performance.now();
    try { steps.push({ step: name, ok: true, detail: await fn(), ms: Math.round(performance.now() - t0) }); }
    catch (e) { steps.push({ step: name, ok: false, detail: e instanceof Error ? e.message : String(e), ms: Math.round(performance.now() - t0) }); }
    show();
    return steps[steps.length - 1]!.ok;
  };
  const truth = await (await fetch("/scenes/set-01-truth.json")).json() as { door: { centreX: number; heightMetric: number; max: { metric: number[] } } };
  const made: string[] = [];

  const splatFile = yup ? "set-01-yup-500k.spz" : big ? "set-01-2m.spz" : "set-01-500k.spz";
  const colliderFile = yup ? "set-01-yup-collider.glb" : "set-01-collider.glb";
  const ok = await step(`scenes: open ${splatFile} and the collider`, async () => {
    await route("#/", "Scenes");
    await until("the viewer", () => "__viewer" in window);
    const bytes = await pick("#splat-file", `/scenes/${splatFile}`, splatFile);
    const splats = await until("the splat count", () => $("#scene-status")?.getAttribute("data-splats"), 120_000);
    let axes = "";
    if (yup) {
      // A new record starts on Marble axes; a record an earlier tour confirmed is locked on Atlas.
      const sel = await until("the Made with control", () => $<HTMLSelectElement>("#made-with"));
      if (!sel.disabled && sel.value !== "atlas") select("#made-with", "atlas");
      await until("Atlas axes", () => w().__viewer.importFrame === "y-up" || null);
      axes = ", read as Atlas (y up)";
    }
    await pick("#collider-file", `/scenes/${colliderFile}`, colliderFile);
    const tris = await until("the collider", () => $("#scene-status")?.getAttribute("data-collider-triangles"), 60_000);
    await until("the scene record", () => w().__session.scene());
    await sleep(1500); // let Spark finish its first sort
    // Shots an earlier, interrupted tour left behind carry names starting "Tour ". Remove them so numbers start clean.
    const scene = w().__session.scene()!;
    const left = w().__session.shots().filter((s) => s.name.startsWith("Tour "));
    if (left.length) {
      const db = await w().__session.store();
      for (const s of left) await db.deleteShot(scene.id, s.id);
      await w().__session.refresh();
    }
    return `${bytes} bytes, ${splats} splats${axes}, ${tris} collider triangles${left.length ? `; removed ${left.length} shots of an earlier tour` : ""}`;
  });
  if (!ok) { await finish(steps, show); return; }

  await step("scenes: mark the door and confirm the scale", async () => {
    const faceZ = truth.door.max.metric[2]!;
    // The floor in front of the door and a point inside the door face 0.05 m under its top: 1.9506 m apart.
    const base: [number, number, number] = [truth.door.centreX, 0, faceZ + 0.05];
    const top: [number, number, number] = [truth.door.centreX, truth.door.heightMetric - 0.05, faceZ];
    await route("#/", "Scenes");
    $("#scale-panel")?.scrollIntoView({ block: "nearest" });
    w().__viewer.renderer.domElement.scrollIntoView({ block: "start" });
    click("#scale-mark");
    clickScene(toLocal(base));
    await sleep(50);
    clickScene(toLocal(top));
    await until("the raw distance", () => /units/.test($("#scale-raw")?.textContent ?? ""), 10_000);
    type("#scale-known", "1.95");
    click("#scale-apply");
    // Apply writes the scale to the store first, then paints; its own line says when it is done.
    await until("the applied line", () => /^Scale is applied/.test($("#scale-msg")?.textContent ?? ""), 10_000);
    const factorText = $("#scale-factor")?.textContent ?? "";
    const badge = await until("the manual badge", () => /manual/i.test($("#scale-badge")?.textContent ?? "") && $("#scale-badge")!.textContent);
    const factor = Number(factorText.split(" ")[0]);
    if (!(Math.abs(factor - 2.5) < 0.03)) throw new Error(`scale factor ${factor}, expected 2.5 within 0.03`);
    // The measure tool between the same two points now reads metres.
    w().__viewer.renderer.domElement.scrollIntoView({ block: "start" });
    clickScene(toLocal(base));
    await sleep(50);
    clickScene(toLocal(top));
    const m = Number(await until("the measure line", () => $("#scale-measure")?.getAttribute("data-m")));
    if (!(Math.abs(m - 1.9506) < 0.02)) throw new Error(`measure tool read ${m.toFixed(3)} m, expected 1.951 within 0.02`);
    return `badge "${badge.trim()}", factor ${factor.toFixed(4)}, measure tool ${m.toFixed(3)} m`;
  });

  await step("stage: 35 mm, eye height, save a static shot", async () => {
    await route("#/stage", "Stage");
    const through = $<HTMLInputElement>("#through");
    if (through && !through.checked) through.click();
    click('label[for="f35"]');
    // The maker presets reach the lens: 35 mm on the KOMODO 6K width, then back to full frame.
    select("#sensor", "komodo-6k");
    const komodo = await until("the KOMODO readout", () => /^35 mm on 27\.03 mm/.test($("#readout")?.textContent ?? "") && $("#readout")!.textContent, 5_000);
    select("#sensor", "full-frame");
    const readout = await until("the lens readout", () => /^35 mm on 36 mm/.test($("#readout")?.textContent ?? "") && $("#readout")!.textContent);
    const eye = $<HTMLInputElement>("#hp-eye");
    if (!eye || eye.disabled) throw new Error("the eye preset is disabled after the scale was confirmed");
    eye.click();
    type("#shot-name", "Tour static");
    const n = await saveShot();
    const rec = w().__session.shots().find((s) => s.number === n)!;
    made.push(rec.id);
    const h = (rec as unknown as { heightAboveGroundM: number }).heightAboveGroundM;
    if (Math.abs(h - 1.6) > 0.01) throw new Error(`eye preset saved height ${h}, expected 1.60`);
    return `${readout}; ${komodo.split(":")[1]?.trim()} on KOMODO 6K; saved shot ${n} at ${h.toFixed(2)} m`;
  });

  await step("stage: add a stand-in and save it with the shot", async () => {
    click("#standin-add");
    type("#shot-name", "Tour stand-in");
    const count = await until("the stand-in count", () => /^1 on this scene/.test($("#standin-count")?.textContent ?? "") && $("#standin-count")!.textContent);
    const n = await saveShot();
    const rec = w().__session.shots().find((s) => s.number === n)!;
    made.push(rec.id);
    if (rec.standIns.length !== 1) throw new Error(`saved shot has ${rec.standIns.length} stand-ins, expected 1`);
    return `"${count}", saved shot ${n} with 1 stand-in`;
  });

  await step("stage: push-in move, preview it, save with an end frame", async () => {
    select("#move-kind", "push-in");
    type("#move-duration", "1");
    type("#shot-name", "Tour move");
    const fps = await framesPerSecond();
    let preview: string;
    if (fps < 20) {
      preview = `preview not judged: ${fps} animation frames a second, the window is covered or hidden`;
    } else {
      const t0 = performance.now();
      click("#move-preview");
      await until("the preview to start", () => $("#move-preview")?.textContent === "Stop", 5_000);
      await until("the preview to end", () => $("#move-preview")?.textContent === "Preview move", 15_000);
      preview = `preview ran ${((performance.now() - t0) / 1000).toFixed(1)} s at ${fps} fps`;
    }
    const readout = ($("#move-readout")?.textContent ?? "").trim();
    const n = await saveShot();
    const rec = w().__session.shots().find((s) => s.number === n)!;
    made.push(rec.id);
    if (rec.move.kind !== "push-in") throw new Error(`saved move is ${rec.move.kind}`);
    if (!rec.endFrame) throw new Error("the push-in shot has no end frame");
    select("#move-kind", "static");
    return `saved shot ${n} with an end frame; ${preview}; "${readout.slice(0, 70)}"`;
  });

  await step("shots: table lists the shots, rename one in place", async () => {
    await route("#/shots", "Shots");
    const rows = await until("the table rows", () => document.querySelectorAll("#shots-table tbody tr").length >= 3 && document.querySelectorAll("#shots-table tbody tr").length);
    const last = made[made.length - 1]!;
    // The name cell is a contenteditable box that saves on blur, as when a person types and tabs away.
    const nameCell = $<HTMLElement>(`tr[data-shot-id="${last}"] .nm-edit`);
    if (!nameCell) throw new Error("no name cell in the row");
    nameCell.focus();
    nameCell.textContent = "Tour push-in";
    // blur() fires no blur event when the window is not the key window, so send the event the cell listens for.
    nameCell.dispatchEvent(new FocusEvent("blur"));
    nameCell.blur();
    await until("the new name in the store", () => w().__session.shots().find((s) => s.id === last)?.name === "Tour push-in", 10_000);
    return `${rows} rows, shot renamed "Tour push-in"`;
  });

  await step("export: zip with frames, end frame, floor plan and shot list", async () => {
    const got = catchDownload();
    click("#export-btn");
    const { name, bytes } = await got;
    const raw = unzipSync(bytes);
    const names = Object.keys(raw);
    // Entries sit in one folder, <scene>-previz/..., so look them up by the path inside it.
    const files: Record<string, Uint8Array> = {};
    for (const [k, v] of Object.entries(raw)) files[k.slice(k.indexOf("/") + 1)] = v;
    const need = ["shots.json", "shot-list.md", "location-sheet.md", "scene-ref.json", "floor-plan.png"];
    const missing = need.filter((f) => !files[f]);
    if (missing.length) throw new Error(`zip lacks ${missing.join(", ")}`);
    const records = JSON.parse(strFromU8(files["shots.json"]!)) as Array<{ id: string }>;
    const ours = records.filter((r) => made.includes(r.id));
    if (ours.length !== made.length) throw new Error(`shots.json has ${ours.length} of the tour's ${made.length} shots`);
    for (const id of made) if (!isJpeg(files[`frames/${id}.jpg`])) throw new Error(`frames/${id}.jpg is missing or not a JPEG`);
    if (!isJpeg(files[`frames/${made[2]}-end.jpg`])) throw new Error(`frames/${made[2]}-end.jpg is missing or not a JPEG`);
    if (!isPng(files["floor-plan.png"])) throw new Error("floor-plan.png is not a PNG");
    evidence["frame-standin.jpg"] = b64(files[`frames/${made[1]}.jpg`]!);
    evidence["frame-pushin-end.jpg"] = b64(files[`frames/${made[2]}-end.jpg`]!);
    evidence["floor-plan.png"] = b64(files["floor-plan.png"]!);
    // shot-list.md has film-craft's 12 columns and no name column, so the rename is checked in shots.json.
    const renamed = (records as Array<{ id: string; name?: string }>).find((r) => r.id === made[2]);
    if (renamed?.name !== "Tour push-in") throw new Error(`shots.json names the push-in shot "${renamed?.name}"`);
    const md = strFromU8(files["shot-list.md"]!);
    const rows = md.split("\n").filter((l) => /^\|\s*\d+\s*\|/.test(l)).length;
    if (rows < made.length) throw new Error(`shot-list.md has ${rows} numbered rows, expected at least ${made.length}`);
    return `${name}, ${bytes.length} bytes, ${names.length} entries in ${names[0]?.split("/")[0]}/, frames and end frame are JPEG, floor plan is PNG`;
  });

  await step("shots: delete with undo, then remove the tour's shots", async () => {
    const first = made[0]!;
    const del = (id: string) => {
      const b = [...document.querySelectorAll<HTMLButtonElement>(`tr[data-shot-id="${id}"] button`)].find((x) => /^Delete shot/.test(x.getAttribute("aria-label") ?? ""));
      if (!b) throw new Error(`no delete button for ${id}`);
      b.click();
    };
    del(first);
    await until("the shot to leave the table", () => !$(`tr[data-shot-id="${first}"]`), 10_000);
    click("#undo-delete");
    await until("the undo to bring it back", () => $(`tr[data-shot-id="${first}"]`), 10_000);
    for (const id of made) {
      await until(`the row of ${id}`, () => $(`tr[data-shot-id="${id}"]`), 10_000);
      del(id);
      await until(`${id} to leave the store`, () => !w().__session.shots().some((s) => s.id === id), 10_000);
    }
    return `undo restored the row; ${made.length} tour shots deleted`;
  });

  await finish(steps, show);
}

/** Added to the browser name in the report, so a ?set=yup run writes its own out/tour-<browser>yup.json. */
let reportSuffix = "";

async function finish(steps: Step[], show: (tail?: string) => void): Promise<void> {
  const failed = steps.filter((s) => !s.ok).length;
  const report = { browser: browserName() + reportSuffix, set: reportSuffix || "default", userAgent: navigator.userAgent, at: new Date().toISOString(), passed: steps.length - failed, failed, steps, evidence };
  show(`\n${failed ? `${failed} FAILED` : "ALL PASSED"} (${steps.length - failed} of ${steps.length})`);
  document.documentElement.dataset.tour = failed ? "failed" : "passed";
  await fetch("/__tour", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(report) }).catch(() => undefined);
}
