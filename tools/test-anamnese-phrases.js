#!/usr/bin/env node
"use strict";
/*
 * Banc de test de l'anamnèse : des phrases d'étudiants écrites comme dans la vraie vie.
 *   node tools/test-anamnese-phrases.js
 * Chaque ligne : [phrase, [ids acceptés (au moins un doit répondre)], { non: [ids interdits] }].
 * Quand une phrase d'étudiant est mal comprise dans l'application, on l'ajoute ici avec la bonne
 * réponse, on corrige les données (patterns / phrases / motsCles), et le test empêche de régresser.
 * Ce banc cible le cas en ligne « cas-zero-medecine-interne ».
 */
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const src = read("app.js");
const helpers = src.split("/* Score")[0];
const api = new Function(helpers + ";return {normalize, buildAnamnesisItems, understandQuestion};")();
const ui = JSON.parse(read("data/interface.json"));
const cas = JSON.parse(read("data/cas-zero-medecine-interne.json"));
const items = api.buildAnamnesisItems(cas.etapes.etape1_anamnese, ui.anamnese);

const T = [
  ["Depuis combien de temps elle est comme ça ?", ["apparition", "duree"]],
  ["Quand est-ce que tout a commencé ?", ["apparition"]],
  ["C'est arrivé comment, progressivement ou d'un coup ?", ["apparition"], { non: ["traumatisme"] }],
  ["Ça a commencé tout d'un coup ?", ["apparition"], { non: ["traumatisme"] }],
  ["Elle a fait de la fièvre ?", ["fievre", "symptomes_associes"]],
  ["Est-ce qu'elle a la température ?", ["fievre"]],
  ["Elle chauffe ?", ["fievre"]],
  ["Elle a vomi ?", ["vomissements"]],
  ["Elle se plaint de quoi exactement ?", ["motif"]],
  ["Pourquoi vous l'avez amenée ?", ["motif"]],
  ["Elle a mal où ?", ["localisation"]],
  ["Où est-ce qu'elle a mal ?", ["localisation"]],
  ["Elle a mal à la tête ?", ["localisation"]],
  ["A quel endroit elle a mal ?", ["localisation"]],
  ["Comment est la douleur, ça serre, ça pulse ?", ["caractere"]],
  ["Qu'est-ce qui la soulage ?", ["facteurs"]],
  ["Elle a pris quelque chose pour calmer ?", ["automedication", "facteurs"], { non: ["midazolam"] }],
  ["Elle prend des médicaments ?", ["medicaments_habituels", "automedication"]],
  ["Elle est suivie pour une maladie ?", ["atcd_medicaux"]],
  ["A-t-elle déjà fait ça avant ?", ["atcd_medicaux"]],
  ["Elle est allergique à quelque chose ?", ["allergies"]],
  ["Elle a des allergies ?", ["allergies"]],
  ["Elle est enceinte ?", ["grossesse"]],
  ["Quand étaient ses dernières règles ?", ["grossesse"]],
  ["Quelqu'un dans la famille a une maladie similaire ?", ["atcd_familiaux"]],
  ["Dans la famille y a-t-il des maladies héréditaires ?", ["atcd_familiaux"]],
  ["Elle a voyagé récemment ?", ["voyage"]],
  ["Elle revient d'où ?", ["voyage"]],
  ["Elle dort sous moustiquaire ?", ["prevention_palu"]],
  ["Elle a fait un test du paludisme ?", ["prevention_palu"]],
  ["Elle fume ou elle boit ?", ["mode_vie"]],
  ["Elle travaille dans quoi ?", ["mode_vie"], { non: ["gravite"] }],
  ["Elle mange bien ?", ["mode_vie"]],
  ["Elle a été opérée ?", ["atcd_chirurgicaux"]],
  ["Elle a déjà été admise à l'hôpital ?", ["atcd_hospitalisations"]],
  ["Elle est tombée ou elle a reçu un coup ?", ["traumatisme"]],
  ["Elle tousse ?", ["revue_respiratoire"]],
  ["Elle a la diarrhée ?", ["revue_digestive"]],
  ["Est-ce qu'elle urine normalement ?", ["revue_urinaire"]],
  ["Elle a des boutons sur la peau ?", ["revue_cutanee"]],
  ["Elle est vaccinée ?", ["vaccination"]],
  ["Y a-t-il des gens malades autour d'elle ?", ["contage"]],
  ["Ça empire ?", ["duree", "gravite"]],
  ["Est-ce que ça la réveille la nuit ?", ["chronologie"]],
  ["Ça irradie ailleurs ?", ["irradiation"]],
  ["Elle est confuse ?", ["trouble_conscience"], { non: ["agitation"] }],
  ["Elle répond quand on l'appelle ?", ["trouble_conscience"]],
  ["Elle a perdu connaissance ?", ["trouble_conscience"]],
  ["Elle a eu des convulsions ?", ["convulsions"]],
  ["Elle a le cou raide ?", ["symptomes_associes"]],
  ["Elle a de la fièvre depuis quand ?", ["fievre", "apparition"]],
  ["Bonjour madame, qu'est-ce qui vous amène ?", ["motif"]],
  ["Elle a une nuque raide ?", ["symptomes_associes"]],
  ["Elle était agitée ?", ["agitation"]],
  ["On lui a donné quelque chose avant de venir ?", ["midazolam"]],
  ["Elle a eu une piqûre ?", ["midazolam"]],
  ["Elle a pris du paracétamol ?", ["automedication"]],
  ["Elle a de la fièvre et elle a vomi ?", ["fievre", "vomissements"]],
  ["Vous avez des frères ou sœurs malades ?", ["atcd_familiaux", "contage"]],
  ["Est-ce qu'elle dort ?", ["gravite"]]
];
const NO_ANSWER = [
  "Elle a une morsure ?", "azerty uiop", "Quelle est la capitale de la France ?", "ok", "hmm"
];

let pass = 0, fail = 0;
const fails = [];
T.forEach(([text, accepted, opts]) => {
  const result = api.understandQuestion(items, text, ui.anamnese, null);
  const ids = result.items.map((item) => item.id);
  const okAccepted = result.kind === "answer" && accepted.some((id) => ids.includes(id));
  const okForbidden = !((opts && opts.non) || []).some((id) => ids.includes(id));
  const tooMany = ids.length > 3;
  if (okAccepted && okForbidden && !tooMany) pass += 1;
  else { fail += 1; fails.push(`${text}  | attendu: ${accepted.join("/")}  | reçu: ${result.kind} ${ids.join(",") || "(" + result.candidates.map((c) => c.id).join(",") + ")"}`); }
});
NO_ANSWER.forEach((text) => {
  const result = api.understandQuestion(items, text, ui.anamnese, null);
  if (result.kind !== "answer") pass += 1;
  else { fail += 1; fails.push(`${text}  | attendu: aucune réponse | reçu: ${result.items.map((i) => i.id).join(",")}`); }
});
// Chaque question du cas est retrouvée par sa propre question type (non régression)
items.forEach((item) => {
  const result = api.understandQuestion(items, item.questionExemple, ui.anamnese, null);
  const ok = result.kind === "answer" && result.items.some((i) => i.id === item.id);
  if (ok) pass += 1; else { fail += 1; fails.push(`question type de « ${item.id} » non retrouvée : ${item.questionExemple} -> ${result.kind} ${result.items.map((i) => i.id).join(",")}`); }
});

// Histoire de la maladie écrite à partir des questions posées
const hmaSrc = src.slice(src.indexOf("function buildHistorySummary"), src.indexOf("/** Collects what the student has found so far"));
const buildHistorySummary = new Function(hmaSrc + ";return buildHistorySummary;")();
const check = (name, ok) => { if (ok) pass += 1; else { fail += 1; fails.push("HMA : " + name); } };
const empty = buildHistorySummary(items, ui.anamnese);
check("aucune question -> aucun bloc", empty.length === 0);
["Depuis quand ça dure ?", "Elle a de la fièvre ?", "Elle a pris des médicaments ?", "Elle est allergique ?"].forEach((q) => {
  api.understandQuestion(items, q, ui.anamnese, null).items.forEach((item) => { item.revealed = true; });
});
const hma = buildHistorySummary(items, ui.anamnese);
const hmaText = hma.map((b) => b.titre + " : " + b.texte).join("\n");
check("bloc histoire de la maladie présent", hma.some((b) => b.id === "hma" && /Céphalées depuis 5 jours/.test(b.texte)));
check("bloc antécédents présent (allergies)", hma.some((b) => b.id === "atcd" && /allergie/i.test(b.texte)));
check("phrases terminées par un point", hma.every((b) => /\.$/.test(b.texte)));
check("ordre : histoire avant antécédents", hma.findIndex((b) => b.id === "hma") < hma.findIndex((b) => b.id === "atcd"));
if (process.env.SHOW_HMA) console.log(hmaText);
// Valeurs normales du bilan : chaque valeur « normale » doit être dans sa propre fourchette (les deux sexes)
const labSrc = src.slice(src.indexOf("/** \"120–160\""), src.indexOf("/** A table: parameter | result"));
const lab = new Function(labSrc + ";return {parseReference, valueFlag};")();
check("parseReference intervalle", JSON.stringify(lab.parseReference("120–160")) === JSON.stringify({ min: 120, max: 160 }));
check("parseReference virgule", JSON.stringify(lab.parseReference("4,0–10,0")) === JSON.stringify({ min: 4, max: 10 }));
check("parseReference < et >", lab.parseReference("< 5").max === 5 && lab.parseReference("> 0,40").min === 0.4);
check("valueFlag haut/bas/normal", lab.valueFlag("170", "120–160") === "↑" && lab.valueFlag("100", "120–160") === "↓" && lab.valueFlag("140", "120–160") === "");
let labCount = 0;
ui.bilan.categories.forEach((cat) => cat.examens.forEach((exam) => (exam.valeurs || []).forEach((v) => {
  ["F", "M"].forEach((sex) => {
    const value = v.valeur && typeof v.valeur === "object" ? v.valeur[sex] : v.valeur;
    const ref = v.ref && typeof v.ref === "object" ? v.ref[sex] : v.ref;
    labCount += 1;
    check(`valeur normale dans sa fourchette : ${exam.id} / ${v.nom} (${sex})`, ref && lab.parseReference(ref) && lab.valueFlag(value, ref) === "" && (lab.parseReference(ref).min !== null || lab.parseReference(ref).max !== null));
  });
})));
check("des valeurs chiffrées existent pour le bilan", labCount >= 40);
// Cohérence de l'examen clinique : ids uniques, technique connue, zone connue
const examIds = new Set();
const techniques = new Set(ui.examenPhysique.outils.flatMap((o) => o.techniques));
const zones = new Set(ui.examenPhysique.zones.map((z) => z.id));
ui.examenPhysique.regions.forEach((r) => r.manoeuvres.forEach((m) => {
  check("manœuvre " + m.id + " : id unique", !examIds.has(m.id)); examIds.add(m.id);
  check("manœuvre " + m.id + " : technique et zone connues, résultat non vide", techniques.has(m.technique) && zones.has(m.zone) && m.defaut && m.libelle);
}));
cas.etapes.etape2_examen_physique.manoeuvres.forEach((m) => check("cas : manœuvre « " + m.id + " » existe dans le catalogue", examIds.has(m.id) || (m.region && m.libelle)));
if (process.env.SHOW_HMA) console.log(hmaText);
console.log(fails.map((f) => " ✗ " + f).join("\n"));
console.log(`\nAnamnèse : ${pass} réussis, ${fail} échecs`);
process.exit(fail ? 1 : 0);
