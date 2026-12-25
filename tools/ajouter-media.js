#!/usr/bin/env node
/* Ajoute une image ou un son à un examen (radio, scanner, ECG…) ou à une manœuvre (auscultation…) d'un cas.
   Usage :
     node tools/ajouter-media.js <id-du-cas> <examen|manoeuvre> <cle> <fichier> "<légende>" ["<texte alternatif>"]
   Exemples :
     node tools/ajouter-media.js cas-cc001-detresse-respiratoire examen rx_thorax ~/radio.jpg "Radiographie du thorax de face" "Opacités bilatérales"
     node tools/ajouter-media.js cas-cc001-detresse-respiratoire manoeuvre ausc_pulmonaire ~/crepitants.m4a "Crépitants des bases"
   - Les images sont réduites (1400 px) et converties en WebP ; les sons sont convertis en MP3 mono, 45 s au plus.
   - Le fichier va dans medias/, et le chemin est ajouté au cas (et à la liste hors ligne de sw.js (PRECACHE)).
   - Anonymisez avant : aucun nom, date de naissance ni visage sur les images. Vérifiez la licence. */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const root = path.join(__dirname, "..");
const [cas, kind, key, file, legende, alt] = process.argv.slice(2);
if (!cas || !["examen", "manoeuvre"].includes(kind) || !key || !file || !legende) {
  console.error("Usage : node tools/ajouter-media.js <id-du-cas> <examen|manoeuvre> <cle> <fichier> \"<légende>\" [\"<alt>\"]");
  process.exit(1);
}
const casPath = path.join(root, "data", cas + ".json");
const data = JSON.parse(fs.readFileSync(casPath, "utf8"));
const isAudio = /\.(mp3|m4a|wav|ogg|aac|caf|aiff?)$/i.test(file);
const slug = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
fs.mkdirSync(path.join(root, "medias"), { recursive: true });
const name = slug(cas.replace(/^cas-/, "")) + "-" + slug(key) + "-" + (fs.readdirSync(path.join(root, "medias")).length + 1) + (isAudio ? ".mp3" : ".webp");
const out = path.join(root, "medias", name);
if (isAudio) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-t", "45", "-ac", "1", "-b:a", "64k", out]);
else execFileSync("convert", [file + "[0]", "-auto-orient", "-strip", "-resize", "1400x1400>", "-quality", "80", out]);

let target = null;
if (kind === "examen") {
  const step = data.etapes.etape3_paraclinique;
  target = (step.examensValides || {})[key] || (step.examensAcceptables || []).find((e) => e.nom === key || slug(e.nom).includes(slug(key)));
} else {
  target = (data.etapes.etape2_examen_physique.manoeuvres || []).find((m) => m.id === key);
}
if (!target) { fs.unlinkSync(out); console.error("Introuvable dans le cas : " + key); process.exit(1); }
const item = { type: isAudio ? "audio" : "image", src: "medias/" + name, legende };
if (!isAudio) item.alt = alt || legende;
target.media = (target.media || []).concat([item]);
fs.writeFileSync(casPath, JSON.stringify(data, null, 2) + "\n");

const swPath = path.join(root, "sw.js");
let sw = fs.readFileSync(swPath, "utf8");
if (!sw.includes(item.src)) {
  sw = sw.replace(/(const PRECACHE = \[)/, '$1\n  "' + item.src + '",');
  fs.writeFileSync(swPath, sw);
}
console.log("Ajouté : " + item.src + " (" + Math.round(fs.statSync(out).size / 1024) + " Ko) -> " + kind + " " + key);
