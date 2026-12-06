import { defineConfig } from "vite";

// three.js WebGPU and the renderer's init use top-level await.
export default defineConfig({
  build: { target: "esnext" },
  worker: { format: "es" },
  optimizeDeps: { esbuildOptions: { target: "esnext" } },
});
