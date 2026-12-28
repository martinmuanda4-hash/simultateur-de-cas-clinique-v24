#!/usr/bin/env node
"use strict";
/* Met en forme la liste copiée depuis Réglages > « Améliorer l'anamnèse » pour le tri hebdomadaire.
     node tools/traiter-phrases.js liste.txt
   Regroupe par cas puis par type : clarifie (l'élève a choisi la bonne réponse : meilleur indice de synonyme),
   ia (l'IA a reconnu la question), hesitation, rien (non comprise), signale (réponse à côté). */
const fs = require("fs");
const file = process.argv[2];
if (!file) { console.error("Usage : node tools/traiter-phrases.js liste.txt"); process.exit(1); }
const raw = fs.readFileSync(file, "utf8");
const start = raw.indexOf("[");
let list;
try { list = JSON.parse(raw.slice(start)); } catch (error) { console.error("Liste illisible : copie-la en entier."); process.exit(1); }
const labels = { clarifie: "Choix de l'élève après hésitation (à transformer en synonyme)", ia: "Reconnues par l'IA (à transformer en synonyme)", hesitation: "Hésitation sans choix", rien: "Non comprises", signale: "Signalées comme réponse à côté" };
const order = Object.keys(labels);
const byCas = {};
list.forEach((x) => { (byCas[x.cas || "?"] = byCas[x.cas || "?"] || []).push(x); });
Object.entries(byCas).forEach(([cas, entries]) => {
  console.log("\n== " + cas + " (" + entries.length + ")");
  order.forEach((type) => {
    const items = entries.filter((x) => x.type === type).sort((a, b) => (b.fois || 1) - (a.fois || 1));
    if (!items.length) return;
    console.log("  " + labels[type]);
    items.forEach((x) => console.log("   - " + x.question + (x.reponses && x.reponses.length ? "  -> " + x.reponses.join(", ") : "") + (x.fois > 1 ? "  (x" + x.fois + ")" : "")));
  });
});
