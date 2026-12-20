#!/usr/bin/env node
/* Cherche des clés ou secrets dans les fichiers suivis par git. À lancer avant chaque envoi : node tools/check-secrets.js */
const { execSync } = require("child_process");
const fs = require("fs");
const PATTERNS = [
  [/gsk_[A-Za-z0-9]{20,}/, "clé Groq"], [/AIza[0-9A-Za-z_-]{30,}/, "clé Google"], [/sk-ant-[A-Za-z0-9_-]{20,}/, "clé Anthropic"],
  [/sk-[A-Za-z0-9]{32,}/, "clé de type OpenAI"], [/ghp_[A-Za-z0-9]{30,}/, "jeton GitHub"], [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "clé privée"],
  [/(api[_-]?key|secret|token)["']?\s*[:=]\s*["'][A-Za-z0-9_\-]{24,}["']/i, "secret écrit en dur"]
];
const files = execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean);
let bad = 0;
files.forEach((file) => {
  if (!fs.existsSync(file) || /\.(png|jpg|jpeg|mp4|webm|woff2?|pdf)$/i.test(file)) return;
  fs.readFileSync(file, "utf8").split("\n").forEach((line, i) => {
    PATTERNS.forEach(([re, name]) => { if (re.test(line)) { bad += 1; console.log("⚠ " + file + ":" + (i + 1) + " " + name); } });
  });
});
console.log(bad ? bad + " alerte(s) : retirez ces secrets et changez les clés concernées." : "Aucun secret détecté.");
process.exit(bad ? 1 : 0);
