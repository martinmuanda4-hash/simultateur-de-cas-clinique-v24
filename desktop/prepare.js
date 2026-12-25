/* Copie l'application (les fichiers de la liste PRECACHE de sw.js + dossiers de données) dans desktop/app avant la fabrication de l'installateur. */
const fs = require("fs");
const path = require("path");
const { precacheList } = require("./localserver.js");
const root = path.join(__dirname, "..");
const out = path.join(__dirname, "app");
fs.rmSync(out, { recursive: true, force: true });
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const files = new Set(precacheList(sw).concat(["index.html", "sw.js"]));
const copyDir = (rel) => {
  const dir = path.join(root, rel);
  if (!fs.existsSync(dir)) return;
  fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const r = path.join(rel, e.name);
    if (e.isDirectory()) copyDir(r); else files.add(r.split(path.sep).join("/"));
  });
};
["medias", "fiches", "icons"].forEach(copyDir);
let n = 0;
files.forEach((rel) => {
  const from = path.join(root, rel);
  if (!fs.existsSync(from)) { console.warn("absent :", rel); return; }
  const to = path.join(out, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  n++;
});
console.log(n + " fichiers copiés dans desktop/app");
