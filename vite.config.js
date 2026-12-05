import { defineConfig } from "vite";

// three.js WebGPU and the renderer's init use top-level await.
export default defineConfig({
  build: { target: "esnext" },
  optimizeDeps: { esbuildOptions: { target: "esnext" } },
});
