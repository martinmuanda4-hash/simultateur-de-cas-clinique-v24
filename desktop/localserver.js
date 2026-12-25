/* Serveur local de MEDIC'S pour l'application ordinateur : sert l'application depuis le disque (aucun Internet requis),
   relaie /api/* vers le site en ligne quand il y a du réseau, et se met à jour tout seul depuis le site quand c'est possible. */
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".woff2": "font/woff2"
};

/** "medics-v60" -> 60 (0 if unreadable). */
function versionOf(dir) {
  try {
    const sw = fs.readFileSync(path.join(dir, "sw.js"), "utf8");
    const m = /CACHE_NAME\s*=\s*"medics-v(\d+)"/.exec(sw);
    return m ? parseInt(m[1], 10) : 0;
  } catch (error) { return 0; }
}
/** Files listed in the service worker's PRECACHE array. */
function precacheList(swText) {
  const block = /const PRECACHE = \[([\s\S]*?)\];/.exec(swText);
  if (!block) return [];
  return Array.from(block[1].matchAll(/"([^"]+)"/g)).map((m) => m[1]).filter((p) => p !== "./").concat(["sw.js"]);
}
/** Directory to serve: the downloaded update when it is newer than the installed copy. */
function activeDir(bundled, overlay) {
  return versionOf(overlay) > versionOf(bundled) ? overlay : bundled;
}

function safeJoin(root, urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]).replace(/^\/+/, "") || "index.html";
  const full = path.normalize(path.join(root, clean));
  return full.startsWith(path.normalize(root + path.sep)) || full === path.normalize(root) ? full : null;
}

function startServer({ bundledDir, overlayDir, site, port }) {
  const server = http.createServer((req, res) => {
    if (req.url.startsWith("/api/")) return proxyApi(req, res, site);
    const root = activeDir(bundledDir, overlayDir);
    let file = safeJoin(root, req.url);
    if (!file) { res.writeHead(403); return res.end(); }
    fs.stat(file, (err, stat) => {
      if (!err && stat.isDirectory()) file = path.join(file, "index.html");
      fs.readFile(file, (readErr, data) => {
        if (readErr) { res.writeHead(404); return res.end("Introuvable"); }
        res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" });
        res.end(data);
      });
    });
  });
  return new Promise((resolve) => {
    const listen = (p) => {
      server.once("error", () => { if (p !== 0) listen(0); });
      server.listen(p, "127.0.0.1", () => resolve({ server, port: server.address().port }));
    };
    listen(port || 0);
  });
}

/** The AI functions live on the website: relayed when online, otherwise a clear "offline" answer (the app has its own fallback). */
function proxyApi(req, res, site) {
  const offline = () => { res.writeHead(503, { "Content-Type": "application/json" }); res.end(JSON.stringify({ error: "hors-ligne" })); };
  if (!site) return offline();
  let target;
  try { target = new URL(req.url, site); } catch (error) { return offline(); }
  const client = target.protocol === "http:" ? http : https;
  const headers = { "content-type": req.headers["content-type"] || "application/json" };
  const upstream = client.request(target, { method: req.method, headers, timeout: 20000 }, (answer) => {
    res.writeHead(answer.statusCode || 502, { "Content-Type": answer.headers["content-type"] || "application/json" });
    answer.pipe(res);
  });
  upstream.on("error", offline);
  upstream.on("timeout", () => { upstream.destroy(); });
  req.pipe(upstream);
}

function get(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("http:") ? http : https;
    const request = client.get(url, { timeout: 15000, headers: { "Cache-Control": "no-cache" } }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(url + " -> " + res.statusCode)); }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve(Buffer.concat(chunks)));
    });
    request.on("error", reject);
    request.on("timeout", () => request.destroy(new Error("délai dépassé")));
  });
}

/** Downloads the whole app from the website into overlayDir when its version is newer. Returns true when updated. */
async function syncFromRemote({ site, bundledDir, overlayDir }) {
  if (!site) return false;
  const base = site.replace(/\/$/, "") + "/";
  const swBuffer = await get(base + "sw.js");
  const swText = swBuffer.toString("utf8");
  const m = /CACHE_NAME\s*=\s*"medics-v(\d+)"/.exec(swText);
  const remote = m ? parseInt(m[1], 10) : 0;
  const local = Math.max(versionOf(bundledDir), versionOf(overlayDir));
  if (!remote || remote <= local) return false;
  const staging = overlayDir + ".tmp";
  fs.rmSync(staging, { recursive: true, force: true });
  const files = precacheList(swText).concat(["index.html"]);
  for (const rel of Array.from(new Set(files))) {
    const target = safeJoin(staging, rel);
    if (!target) continue;
    const data = rel === "sw.js" ? swBuffer : await get(base + rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
  }
  fs.rmSync(overlayDir, { recursive: true, force: true });
  fs.renameSync(staging, overlayDir);
  return true;
}

module.exports = { startServer, syncFromRemote, versionOf, precacheList, activeDir, safeJoin };
