import { defineConfig } from "vite";
import { resolve } from "node:path";

// In development, serve the files of api/ the way Vercel does in production, so `npm run dev` runs everything.
function devApi() {
  return {
    name: "odyssee-dev-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const m = req.url.match(/^\/api\/([a-z0-9-]+)(?:\?|$)/);
        if (!m) return next();
        try {
          const mod = await server.ssrLoadModule(resolve(__dirname, `api/${m[1]}.js`));
          await mod.default(req, res);
        } catch (e) {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: String(e.message || e) }));
        }
      });
    },
  };
}

// three.js WebGPU and the renderer's init use top-level await.
export default defineConfig({
  plugins: [devApi()],
  build: {
    target: "esnext",
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        vote: resolve(__dirname, "vote.html"),
      },
    },
  },
  optimizeDeps: { esbuildOptions: { target: "esnext" } },
});
