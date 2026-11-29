import { defineConfig, type Plugin } from "vitest/config";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const scenesDir = path.join(here, "scenes");

// Dev only: serve the repo-root scenes/ folder at /scenes/ for by-hand checks with ?src= and ?collider=.
const serveScenes: Plugin = {
  name: "serve-scenes",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use("/scenes", (req, res, next) => {
      const rel = decodeURIComponent((req.url || "/").split("?")[0] ?? "/");
      const file = path.join(scenesDir, rel);
      if (!file.startsWith(scenesDir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
      res.setHeader("Content-Type", "application/octet-stream");
      fs.createReadStream(file).pipe(res);
    });
  },
};

// Dev only: the feature tour (?tour=1, src/dev/tour.ts) posts its result here; it lands in the git-ignored out/.
const tourReport: Plugin = {
  name: "tour-report",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use("/__tour", (req, res) => {
      if (req.method !== "POST") { res.statusCode = 405; res.end(); return; }
      let body = "";
      req.on("data", (c) => { body += c; if (body.length > 16_000_000) req.destroy(); });
      req.on("end", () => {
        try {
          const r = JSON.parse(body) as { browser?: string; evidence?: Record<string, string> };
          const name = String(r.browser ?? "other").replace(/[^a-z]/g, "") || "other";
          const out = path.join(here, "out");
          fs.mkdirSync(out, { recursive: true });
          for (const [file, data] of Object.entries(r.evidence ?? {})) {
            if (/^[a-z0-9-]+\.(jpg|png)$/.test(file)) fs.writeFileSync(path.join(out, `tour-${name}-${file}`), Buffer.from(data, "base64"));
          }
          delete r.evidence;
          fs.writeFileSync(path.join(out, `tour-${name}.json`), JSON.stringify(r, null, 2));
          res.statusCode = 204;
        } catch { res.statusCode = 400; }
        res.end();
      });
    });
  },
};

export default defineConfig({
  server: { port: 5185, strictPort: true },
  preview: { port: 5185, strictPort: true },
  plugins: [serveScenes, tourReport],
  test: { include: ["src/**/*.test.ts", "tests/*.test.ts", "tests/unit/**/*.test.ts", "tests/xr/**/*.test.ts"] },
});
