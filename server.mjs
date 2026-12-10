import { createServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { readAppSource } from "./scripts/app-source.mjs";

const port = Number(process.env.PORT || 4173);
const localDemo = process.env.GOLDLAND_LOCAL_DEMO === "1";
const pilotDb = localDemo
  ? fileURLToPath(new URL("./dist/.local-demo/laptop-demo.sqlite", import.meta.url))
  : process.env.GOLDLAND_PILOT_DB;
const localOrigin = `http://localhost:${port}`;
let staffRoutes;
let staffAuth;
let salesRoutes;
let pilotSales;
let masterRoutes;
let masters;
let tls;
if (pilotDb) {
  const origin = new URL(localDemo ? localOrigin : process.env.GOLDLAND_PILOT_ORIGIN);
  if (!localDemo) {
    if (origin.protocol !== "https:" || origin.origin !== process.env.GOLDLAND_PILOT_ORIGIN) {
      throw new Error("GOLDLAND_PILOT_ORIGIN must be an HTTPS origin.");
    }
    const [cert, key] = await Promise.all([
      readFile(process.env.GOLDLAND_TLS_CERT),
      readFile(process.env.GOLDLAND_TLS_KEY)
    ]);
    tls = { cert, key };
  }
  const { openStaffAuth } = await import("./core/staff-auth.mjs");
  const { createStaffAuthRoutes } = await import("./core/staff-auth-http.mjs");
  const { openSalesStore } = await import("./core/sales-store.mjs");
  const { createPilotSalesRoutes } = await import("./core/pilot-sales-http.mjs");
  const { openMasterStore, createMasterRoutes } = await import("./core/master-store.mjs");
  staffAuth = openStaffAuth(pilotDb);
  staffRoutes = createStaffAuthRoutes(staffAuth, origin.origin);
  pilotSales = openSalesStore(pilotDb);
  salesRoutes = createPilotSalesRoutes({ auth: staffAuth, sales: pilotSales, origin: origin.origin });
  masters = openMasterStore(pilotDb);
  masterRoutes = createMasterRoutes({ auth: staffAuth, masters, origin: origin.origin });
}
const html = ["./index.html", "text/html; charset=utf-8"];
const assets = new Map([
  ["/", html],
  ["/index.html", html],
  ["/src/app.js", ["./src/app.js", "text/javascript; charset=utf-8"]],
  ["/src/shared/invoice-calculations.js", ["./src/shared/invoice-calculations.js", "text/javascript; charset=utf-8"]],
  ["/src/shared/invoice-copy.js", ["./src/shared/invoice-copy.js", "text/javascript; charset=utf-8"]],
  ["/src/styles.css", ["./src/styles.css", "text/css; charset=utf-8"]],
  ["/src/barcode.css", ["./src/barcode.css", "text/css; charset=utf-8"]]
]);
const pilotHtml = ["./pilot/index.html", "text/html; charset=utf-8"];
const pilotAssets = new Map([
  ["/", pilotHtml],
  ["/index.html", pilotHtml],
  ["/pilot/tools", pilotHtml],
  ["/pilot/workspace", ["./pilot/workspace.html", "text/html; charset=utf-8"]],
  ["/src/app.js", assets.get("/src/app.js")],
  ["/src/shared/invoice-calculations.js", assets.get("/src/shared/invoice-calculations.js")],
  ["/src/shared/invoice-copy.js", assets.get("/src/shared/invoice-copy.js")],
  ["/src/styles.css", assets.get("/src/styles.css")],
  ["/src/barcode.css", assets.get("/src/barcode.css")],
  ["/pilot/sign-in.js", ["./pilot/sign-in.js", "text/javascript; charset=utf-8"]],
  ["/pilot/sales.js", ["./pilot/sales.js", "text/javascript; charset=utf-8"]],
  ["/pilot/print.js", ["./pilot/print.js", "text/javascript; charset=utf-8"]],
  ["/pilot/stock.js", ["./pilot/stock.js", "text/javascript; charset=utf-8"]],
  ["/pilot/pilot.css", ["./pilot/pilot.css", "text/css; charset=utf-8"]]
]);

async function serve(req, res) {
  if (localDemo && req.headers.host !== new URL(localOrigin).host) {
    res.writeHead(400);
    res.end("Open the local demo using localhost.");
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  const pathname = req.url?.split("?")[0];
  if (staffRoutes) {
    const stylePolicy = pathname === "/pilot/workspace" ? "'self' 'unsafe-inline'" : "'self'";
    res.setHeader("Content-Security-Policy", `default-src 'none'; script-src 'self'; style-src ${stylePolicy}; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
    try {
      if (await staffRoutes(req, res, pathname)) return;
      if (await masterRoutes(req, res, pathname)) return;
      if (await salesRoutes(req, res, pathname)) return;
    } catch (error) {
      console.error("Pilot request failed:", error.code ?? error.name);
      res.writeHead(500);
      res.end("Pilot service unavailable");
      return;
    }
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end("Method not allowed");
    return;
  }

  const asset = (staffRoutes ? pilotAssets : assets).get(pathname);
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
}

const serverOptions = { requestTimeout: 15_000 };
const server = tls
  ? createHttpsServer({ ...serverOptions, ...tls }, serve)
  : createServer(serve);
server.on("close", () => {
  masters?.close();
  pilotSales?.close();
  staffAuth?.close();
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Goldland is running at ${localDemo ? localOrigin : `${tls ? "https" : "http"}://127.0.0.1:${server.address().port}`}`);
});
