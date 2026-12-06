import { defineConfig } from "vite";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// In development, serve the files of api/ the way Vercel does in production, so `npm run dev` runs everything.
// Same in `vite preview` (used on the UpCloud machine), so one process serves the app and its API.
function devApi() {
  const mount = (server, load) =>
    server.middlewares.use(async (req, res, next) => {
      const m = req.url.match(/^\/api\/([a-z0-9-]+)(?:\?|$)/);
      if (!m || m[1].startsWith("_")) return next();
      try {
        const mod = await load(resolve(__dirname, `api/${m[1]}.js`));
        await mod.default(req, res);
      } catch (e) {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: String(e.message || e) }));
      }
    });
  return {
    name: "odyssee-dev-api",
    configureServer(server) {
      mount(server, (f) => server.ssrLoadModule(f));
    },
    configurePreviewServer(server) {
      mount(server, (f) => import(pathToFileURL(f).href));
    },
  };
}

// three.js WebGPU and the renderer's init use top-level await.
// MONDE_BASE / MONDE_OUT: build the world to be served under the Odyssée app (/monde/).
export default defineConfig({
  base: process.env.MONDE_BASE || "/",
  plugins: [devApi()],
  worker: { format: "es" },
  build: {
    target: "esnext",
    outDir: process.env.MONDE_OUT || "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        vote: resolve(__dirname, "vote.html"),
        mars: resolve(__dirname, "mars.html"),
      },
    },
  },
  optimizeDeps: { esbuildOptions: { target: "esnext" } },
});
