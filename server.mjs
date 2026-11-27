import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readAppSource } from "./scripts/app-source.mjs";

const port = Number(process.env.PORT || 4173);
const html = ["./index.html", "text/html; charset=utf-8"];
const assets = new Map([
  ["/", html],
  ["/index.html", html],
  ["/src/app.js", ["./src/app.js", "text/javascript; charset=utf-8"]],
  ["/src/styles.css", ["./src/styles.css", "text/css; charset=utf-8"]],
  ["/src/barcode.css", ["./src/barcode.css", "text/css; charset=utf-8"]]
]);

const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end("Method not allowed");
    return;
  }

  const asset = assets.get(req.url?.split("?")[0]);
  if (!asset) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  try {
    const [path, contentType] = asset;
    const body = path === "./src/app.js"
      ? Buffer.from(await readAppSource())
      : await readFile(new URL(path, import.meta.url));
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": body.length
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(500);
    res.end("Application asset unavailable");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Goldland is running at http://127.0.0.1:${server.address().port}`);
});
