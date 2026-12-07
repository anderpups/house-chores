import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function parseDotDevVars(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) return {};
  const out: Record<string, string> = {};
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    out[key] = val;
  }
  return out;
}

function localCloudflareWorkerApiPlugin(): Plugin {
  return {
    name: "local-cloudflare-worker-api",
    configureServer(server) {
      let dbPromise: Promise<D1Database> | null = null;

      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith("/api")) {
          return next();
        }

        try {
          if (!dbPromise) {
            dbPromise = import("./scripts/local-d1").then(({ createLocalD1Database }) =>
              createLocalD1Database(resolve(process.cwd(), ".wrangler/local-d1.sqlite")),
            );
          }

          const [db, workerMod] = await Promise.all([
            dbPromise,
            server.ssrLoadModule("/worker/app.ts"),
          ]);

          const devVars = {
            ...loadEnv("development", process.cwd(), ""),
            ...parseDotDevVars(resolve(process.cwd(), ".dev.vars")),
          };

          const env: Env = {
            DB: db,
            AUTH_USERNAME: devVars.AUTH_USERNAME ?? "household",
            AUTH_PASSWORD: devVars.AUTH_PASSWORD ?? "chores",
            AUTH_SECRET: devVars.AUTH_SECRET ?? "",
          };

          const protocol = "http";
          const host = req.headers.host || "localhost:5173";
          const url = `${protocol}://${host}${req.url}`;

          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (Array.isArray(value)) {
              for (const v of value) headers.append(key, v);
            } else if (typeof value === "string") {
              headers.set(key, value);
            }
          }

          let body: Buffer | undefined;
          if (req.method !== "GET" && req.method !== "HEAD") {
            const chunks: Buffer[] = [];
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            body = Buffer.concat(chunks);
          }

          const request = new Request(url, {
            method: req.method,
            headers,
            body: body && body.length > 0 ? new Uint8Array(body) : undefined,
          });

          const ctx = {
            waitUntil: () => {},
            passThroughOnException: () => {},
            props: {},
          } as unknown as ExecutionContext;

          const response: Response = await workerMod.app.fetch(request, env, ctx);

          res.statusCode = response.status;
          const setCookies = response.headers.getSetCookie?.() ?? [];
          response.headers.forEach((v, k) => {
            if (k.toLowerCase() !== "set-cookie") {
              res.setHeader(k, v);
            }
          });
          if (setCookies.length > 0) {
            res.setHeader("Set-Cookie", setCookies);
          }
          const respBuf = Buffer.from(await response.arrayBuffer());
          res.end(respBuf);
        } catch (err) {
          console.error("Local Worker API middleware error:", err);
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : "Local dev server error",
            }),
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localCloudflareWorkerApiPlugin()],
});
