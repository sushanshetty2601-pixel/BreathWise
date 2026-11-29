import "dotenv/config";
import dns from "node:dns";
import express from "express";
import fs from "fs";
import path from "path";
import { createApp } from "./src/server/app.ts";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // ignore
}
// TLS certificate validation must never be disabled in code.
// If a development corporate proxy requires a custom CA certificate,
// use: NODE_EXTRA_CA_CERTS=/path/to/ca-bundle.pem tsx server.ts
// NODE_ENV should be set in the deployment environment (Render, Railway, etc.)
// or via a cross-platform launcher script. Never override TLS here.

const PORT = Number(process.env.PORT || 3000);

async function startServer(): Promise<void> {
  const app = createApp();

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build artifacts not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, () => {
    console.log(`BreatheWise server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start BreatheWise server:", err);
  process.exit(1);
});

