/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./", // relative paths: works at / (Docker) and at /Inkless/ (GitHub Pages)
  plugins: [react()],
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
});
