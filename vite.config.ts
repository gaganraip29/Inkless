/// <reference types="vitest" />
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Writes the list of files needed to open the app into dist/sw.js, plus a build id that names the
 * cache. Only the entry chunk, its static imports and their CSS are precached; lazily loaded chunks
 * (the optional Claude SDK) are cached on first use instead, to keep the install small on a basic phone.
 */
function precacheManifest(): Plugin {
  let files: string[] = [];
  let outDir = "dist";
  return {
    name: "mera-hisaab-precache",
    apply: "build",
    configResolved(c) {
      outDir = c.build.outDir;
    },
    generateBundle(_opts, bundle) {
      const needed = new Set<string>();
      const visit = (name: string) => {
        const chunk = bundle[name];
        if (!chunk || needed.has(name)) return;
        needed.add(name);
        if (chunk.type === "chunk") {
          chunk.imports.forEach(visit);
          chunk.viteMetadata?.importedCss.forEach((c) => needed.add(c));
          chunk.viteMetadata?.importedAssets.forEach((a) => needed.add(a));
        }
      };
      for (const [name, c] of Object.entries(bundle)) if (c.type === "chunk" && c.isEntry) visit(name);
      files = [...needed].sort(); // relative to the app folder (works at / and at /Inkless/)
    },
    closeBundle() {
      const sw = resolve(outDir, "sw.js");
      if (!existsSync(sw)) return;
      const raw = readFileSync(sw, "utf8");
      const id = createHash("sha256").update(files.join("|")).update(raw).digest("hex").slice(0, 10);
      const src = raw
        .replace("__BUILD_ID__", id)
        .replace("self.__PRECACHE__ || []", JSON.stringify(files));
      writeFileSync(sw, src);
    },
  };
}

// SARVAM_API_KEY from .env reaches the app ONLY under `npm run dev` on this computer, so the team key
// can be tried without typing it into Settings. `vite build` (website, APK) and tests always get "",
// because anything defined here is baked into the bundle.
export default defineConfig(({ command, mode }) => ({
  define: {
    __DEV_SARVAM_KEY__: JSON.stringify(command === "serve" && mode === "development" ? loadEnv(mode, process.cwd(), "").SARVAM_API_KEY ?? "" : ""),
  },
  base: "./", // relative paths: the same build runs in Docker (/) and on GitHub Pages (/Inkless/)
  plugins: [react(), precacheManifest()],
  server: { port: 5173 },
  build: {
    target: "es2020",
    sourcemap: false,
    chunkSizeWarningLimit: 800,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
}));
