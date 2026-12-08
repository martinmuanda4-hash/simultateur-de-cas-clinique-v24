#!/usr/bin/env node
"use strict";
/*
 * Contrôles automatiques des cas de médecine interne générés (data/cas-mi-*.json) :
 *   node tools/test-cas-mi.js
 * Vérifie que chaque question d'anamnèse du cas est retrouvée par sa propre question type,
 * que les examens et diagnostics du cas sont reconnus, que les traitements de la source
 * sont acceptés, que les textes masculins sont bien adaptés et que l'index est cohérent.
 */
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const src = read("app.js");
const index = JSON.parse(read("data/cas-index.json"));
const ui = JSON.parse(read("data/interface.json"));
const helpers = src.split("/* Score")[0];
const adapt = src.slice(src.indexOf("/* Adapting the shared interface texts"), src.indexOf("async function loadJson"));
const api = new Function(helpers + ";" + adapt + "; return {normalize, hasKeyword, containsFatalKeyword, buildAnamnesisItems, matchAnamnesisItems, buildExamItems, matchWorkup, evaluateDiagnosisLines, interfaceForCase, masculinize};")();

const results = [];
const check = (name, ok) => results.push([name, !!ok]);
// Les cas générés sont archivés dans sources-cas/archive-cas-mi/ (retirés de l'appli, à retravailler un par un).
// Les cas encore présents dans l'index sont contrôlés comme avant ; les archives sont contrôlées en plus (contenu).
const entries = index.cas.filter((c) => c.id.startsWith("cas-mi-"));
const archiveDir = path.join(ROOT, "sources-cas", "archive-cas-mi");
const archived = fs.existsSync(archiveDir) ? fs.readdirSync(archiveDir).filter((f) => /^cas-mi-\d+\.json$/.test(f)) : [];
archived.forEach((f) => {
  if (!entries.some((e) => e.fichier === "data/" + f)) {
    entries.push({ id: f.replace(".json", ""), fichier: "sources-cas/archive-cas-mi/" + f, archive: true });
  }
});
check("aucun cas généré actif dans l'index (seul le cas 0 est en ligne)", !index.cas.some((c) => c.id.startsWith("cas-mi-")));
check("ids uniques dans l'index", new Set(index.cas.map((c) => c.id)).size === index.cas.length);
const sw = read("sw.js");

entries.forEach((entry) => {
  const data = JSON.parse(read(entry.fichier));
  const tag = entry.id + " : ";
  const e = data.etapes;
  const male = data.introduction.patient.sexe === "M";
  const caseUi = api.interfaceForCase(ui, data);
  if (!entry.archive) check(tag + "fichier dans le cache hors ligne (sw.js)", sw.includes(entry.fichier));
  check(tag + "masculin cohérent avec l'identité", male === /^Homme/.test(data.introduction.patient.identite));
  // anamnèse
  const items = api.buildAnamnesisItems(e.etape1_anamnese, caseUi.anamnese);
  const lost = items.filter((i) => !api.matchAnamnesisItems(items, i.questionExemple).some((m) => m.id === i.id));
  check(tag + "chaque question retrouve sa réponse (" + lost.map((i) => i.id).join(",") + ")", lost.length === 0);
  const cles = items.filter((i) => i.pertinence === "cle").length;
  check(tag + "au moins 3 questions clés", cles >= 3);
  if (male) {
    check(tag + "aucune réponse par défaut au féminin", items.every((i) => !/\b(elle|patiente)\b/i.test(i.reponse)));
    check(tag + "questions types au masculin", items.every((i) => !/\belle\b/i.test(i.questionExemple)));
  }
  // examen
  const exam = api.buildExamItems(e.etape2_examen_physique, caseUi.examenPhysique);
  check(tag + "au moins une manœuvre clé avec résultat propre", exam.some((m) => m.pertinence === "cle" && !m.fromDefault));
  // bilan
  const bilan = e.etape3_paraclinique;
  const catalog = ui.bilan.categories.flatMap((c) => c.examens.map((x) => x.nom));
  Object.entries(bilan.examensValides).forEach(([key, x]) => {
    const names = catalog.filter((n) => api.matchWorkup(bilan, n).priority.includes(key));
    const free = api.matchWorkup(bilan, x.libelle).priority.includes(key);
    check(tag + "examen « " + key + " » reconnu (texte libre)", free);
    if (!names.length && !["genexpert", "ada", "cpeptide", "fo", "tdmth"].includes(key)) check(tag + "examen « " + key + " » demandable depuis le catalogue", false);
  });
  // diagnostics : chaque diagnostic attendu est reconnu par son propre nom
  e.etape4_diagnostic.diagnosticsAttendus.forEach((d, k) => {
    const r = api.evaluateDiagnosisLines([d.nom], e.etape4_diagnostic);
    check(tag + "diagnostic " + (k + 1) + " reconnu", r[0].status === "retained");
  });
  check(tag + "un diagnostic absurde n'est pas validé", api.evaluateDiagnosisLines(["fracture du fémur"], e.etape4_diagnostic)[0].status === "rejected");
  // traitement : les mots-clés de chaque groupe se reconnaissent eux-mêmes ; l'erreur fatale ne se déclenche pas
  const t = e.etape5_traitement;
  check(tag + "groupes de traitement non vides", t.groupesTraitement.length > 0 && t.groupesTraitement.every((g) => api.hasKeyword(g.motsCles[0], g.motsCles)));
  check(tag + "erreur fatale placeholder inoffensive", !api.containsFatalKeyword("ceftriaxone paracetamol insuline serum", t.erreursFatales.motsCles));
});

// adaptation au masculin
check("masculinize : « la patiente » -> « le patient »", api.masculinize("Examinez la patiente.") === "Examinez le patient.");
check("masculinize : « A-t-elle » -> « A-t-il »", api.masculinize("A-t-elle de la fièvre ?") === "A-t-il de la fièvre ?");
check("masculinize : « d'elle » -> « de lui »", api.masculinize("merci de vous occuper d'elle") === "merci de vous occuper de lui");
check("masculinize : « opérée » -> « opéré »", api.masculinize("Non, elle n'a jamais été opérée.") === "Non, il n'a jamais été opéré.");
check("masculinize : la famille reste féminine", api.masculinize("la famille sait à qui elle parle") === "la famille sait à qui elle parle");
check("interface inchangée pour une patiente sans surcharge", api.interfaceForCase(ui, { introduction: { patient: { sexe: "F" } } }) === ui);

const failed = results.filter((r) => !r[1]);
results.forEach(([name, ok]) => { if (!ok) console.log("ECHEC  " + name); });
console.log((results.length - failed.length) + "/" + results.length + " contrôles réussis");
process.exit(failed.length ? 1 : 0);
