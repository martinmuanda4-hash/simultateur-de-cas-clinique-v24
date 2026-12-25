/* Test du serveur local : service des fichiers, sécurité, relais API hors ligne, mise à jour depuis un faux site. */
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const L = require("./localserver.js");
let ok = 0, ko = 0;
const check = (n, c) => { if (c) ok++; else { ko++; console.log("ECHEC", n); } };
const get = (port, p) => new Promise((res) => http.get({ host: "127.0.0.1", port, path: p }, (r) => { const c = []; r.on("data", (d) => c.push(d)); r.on("end", () => res({ status: r.statusCode, body: Buffer.concat(c).toString(), type: r.headers["content-type"] })); }));
(async () => {
  const bundled = path.join(__dirname, "app");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "medics-"));
  const overlay = path.join(tmp, "site");
  // faux site en ligne : copie de l'application avec une version plus récente
  const remoteDir = path.join(tmp, "remote");
  fs.cpSync(bundled, remoteDir, { recursive: true });
  const swp = path.join(remoteDir, "sw.js");
  fs.writeFileSync(swp, fs.readFileSync(swp, "utf8").replace(/medics-v\d+/, "medics-v999"));
  fs.writeFileSync(path.join(remoteDir, "index.html"), fs.readFileSync(path.join(remoteDir, "index.html"), "utf8").replace("<title>", "<title>NOUVEAU "));
  const remote = await L.startServer({ bundledDir: remoteDir, overlayDir: path.join(tmp, "x"), site: null, port: 0 });
  const site = "http://127.0.0.1:" + remote.port;

  const local = await L.startServer({ bundledDir: bundled, overlayDir: overlay, site: null, port: 0 });
  let r = await get(local.port, "/");
  check("index servi", r.status === 200 && /MEDIC/.test(r.body) && /text\/html/.test(r.type));
  check("json servi", (await get(local.port, "/data/interface.json")).status === 200);
  check("fiche webp servie", (await get(local.port, "/fiches/pharmacologie/antihypertenseurs/fiche-1.webp")).type === "image/webp");
  check("traversée de dossier refusée", [403, 404].includes((await get(local.port, "/..%2f..%2fetc/passwd")).status));
  check("api hors ligne = 503", (await get(local.port, "/api/anamnese")).status === 503);
  check("liste PRECACHE lue", L.precacheList(fs.readFileSync(path.join(bundled, "sw.js"), "utf8")).length > 30);
  check("pas de mise à jour sans site", (await L.syncFromRemote({ site: null, bundledDir: bundled, overlayDir: overlay })) === false);
  check("site à jour = rien à faire", (await L.syncFromRemote({ site: "http://127.0.0.1:" + (await L.startServer({ bundledDir: bundled, overlayDir: path.join(tmp, "y"), site: null, port: 0 })).port, bundledDir: bundled, overlayDir: overlay })) === false);
  const updated = await L.syncFromRemote({ site, bundledDir: bundled, overlayDir: overlay });
  check("mise à jour téléchargée", updated === true && L.versionOf(overlay) === 999);
  r = await get(local.port, "/");
  check("la nouvelle version est servie", /NOUVEAU/.test(r.body));
  check("données mises à jour copiées", fs.existsSync(path.join(overlay, "data", "interface.json")));
  check("pas de nouvelle mise à jour ensuite", (await L.syncFromRemote({ site, bundledDir: bundled, overlayDir: overlay })) === false);
  console.log(ko ? ko + " échec(s)" : ok + " contrôles réussis");
  process.exit(ko ? 1 : 0);
})();
