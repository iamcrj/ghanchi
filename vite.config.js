import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { authEndpoint } from "./src/auth.js";
import { cwd } from "node:process";

export default defineConfig(({ mode }) => {
  const endpoint = authEndpoint(loadEnv(mode, cwd()).VITE_AUTH_API_URL);
  const auth = endpoint && new URL(endpoint);
  return {
    plugins: [
      react(),
      {
        name: "local-dependency-cache",
        apply: "serve",
        config({ server }) {
          // Concurrent localhost and IPv4 servers must not replace each other's React bundles.
          const host = String(server?.host || "localhost").replace(/[^a-z0-9.-]/gi, "_");
          return { cacheDir: `node_modules/.vite/ghanchi-${host}-${server?.port ?? 5173}` };
        },
      },
    ],
    base: "./",
    server: {
      proxy: auth ? {
        "^/__ghanchi/auth$": {
          target: auth.origin,
          changeOrigin: true,
          rewrite: () => auth.pathname + auth.search,
          configure(proxy) {
            proxy.on("proxyReq", upstream => {
              for (const header of ["cookie", "authorization", "origin", "referer"]) {
                upstream.removeHeader(header);
              }
            });
          },
        },
      } : {},
    },
  };
});
