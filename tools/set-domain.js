#!/usr/bin/env node
/* Change l'adresse publique utilisée dans les aperçus de partage (Open Graph) : node tools/set-domain.js https://mon-domaine.com */
const fs = require("fs");
const next = (process.argv[2] || "").replace(/\/+$/, "");
if (!/^https:\/\/[a-z0-9.-]+$/i.test(next)) { console.log("Usage : node tools/set-domain.js https://votre-domaine"); process.exit(1); }
let html = fs.readFileSync("index.html", "utf8");
html = html.replace(/https:\/\/[a-z0-9.-]+(?=\/(?:icons\/og-image\.jpg|"))/gi, (m) => m); // garde-fou
html = html.replace(/(<!-- SITE-URL -->[\s\S]*?<!-- \/SITE-URL -->)/, (block) => block.replace(/https:\/\/[a-z0-9.-]+/gi, next));
fs.writeFileSync("index.html", html);
console.log("Adresse mise à jour : " + next);
