#!/usr/bin/env node
"use strict";
/* Complétude des cas : dit ce qui manque pour passer de « Jouable » à « Complet » puis « Excellent ».
     node tools/completude-cas.js                  -> tous les cas de data/cas-index.json
     node tools/completude-cas.js data/cas-x.json  -> un cas
   Niveaux : 1 Jouable (le cas tourne et note correctement) · 2 Complet (riche, réaliste, avec pièges) · 3 Excellent (relu par un praticien, avec images/sons). */
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const arg = process.argv[2];
const files = arg ? [arg] : JSON.parse(fs.readFileSync(path.join(ROOT, "data/cas-index.json"), "utf8")).cas.map((c) => c.fichier);
const index = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data/cas-index.json"), "utf8")).cas || []; } catch (e) { return []; } })();

const n = (v) => (Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : 0);
const has = (v) => v !== undefined && v !== null && String(v).trim() !== "" && !/^à (remplir|rechercher)/i.test(String(v));

function rules(c, entry) {
  const e = c.etapes || {};
  const s1 = e.etape1_anamnese || {}, s2 = e.etape2_examen_physique || {}, s3 = e.etape3_paraclinique || {}, s4 = e.etape4_diagnostic || {}, s5 = e.etape5_traitement || {}, s6 = e.etape6_debriefing || {};
  const intro = c.introduction || {}, patient = intro.patient || {};
  const items = s1.elements || [], manoeuvres = s2.manoeuvres || [];
  const count = (list, p) => list.filter((x) => x.pertinence === p).length;
  const json = JSON.stringify(c);
  const valeursLabo = (s3.examensAcceptables || []).filter((x) => x.valeurs && x.valeurs.length).length + Object.values(s3.examensValides || {}).filter((x) => x.valeurs && x.valeurs.length).length;
  return [
    // niveau 1 : jouable
    [1, "Titre, spécialité et identifiant", has(c.id) && has(c.titre) && has(c.specialite)],
    [1, "Introduction : lieu, contexte et motif de consultation", has(intro.lieu) && has(intro.contexte) && has(intro.motifConsultation)],
    [1, "Patient : identité avec âge et sexe (« Homme, 63 ans »)", has(patient.identite) && has(patient.sexe)],
    [1, "Anamnèse : au moins 10 éléments dont 4 questions clés", items.length >= 10 && count(items, "cle") >= 4],
    [1, "Anamnèse : accueil de la famille et résumé de l'histoire", has(s1.accueil) && has(s1.resumeHistoire)],
    [1, "Examen physique : les 6 constantes", n(s2.constantes) >= 6],
    [1, "Examen physique : au moins 5 manœuvres dont 2 clés", manoeuvres.length >= 5 && count(manoeuvres, "cle") >= 2],
    [1, "Examens : au moins 3 examens prioritaires avec résultat", Object.values(s3.examensValides || {}).filter((x) => has(x.resultat)).length >= 3],
    [1, "Diagnostic : au moins 1 diagnostic attendu avec points et mots-clés", (s4.diagnosticsAttendus || []).some((d) => d.points !== undefined && n(d.motsCles) > 0)],
    [1, "Traitement : objectifs et classes de traitement obligatoires", n(s5.objectifsAttendus) >= 2 && n(s5.groupesTraitement) >= 1],
    [1, "Débriefing : au moins 3 points à retenir", n(s6.pointsCles) >= 3],
    [1, "Difficulté, durée et service renseignés dans l'index", !!entry && has(entry.difficulte) && has(entry.duree) && has(entry.service)],
    // niveau 2 : complet
    [2, "Antécédents du patient renseignés", has(patient.antecedents)],
    [2, "Poids si le patient est un enfant (introduction.patient.poidsKg)", !/enfant|nourrisson|\b([0-9]|1[0-4]) ans|mois/i.test(String(patient.identite)) || has(patient.poidsKg)],
    [2, "Anamnèse : récit spontané de la famille", n(s1.recitSpontane) >= 3],
    [2, "Anamnèse : au moins 14 éléments", items.length >= 14],
    [2, "Examen physique : au moins 8 manœuvres", manoeuvres.length >= 8],
    [2, "Examens : au moins 6 examens possibles (prioritaires + acceptables)", n(s3.examensValides) + n(s3.examensAcceptables) >= 6],
    [2, "Examens : au moins 3 résultats avec valeurs chiffrées et normes", valeursLabo >= 3],
    [2, "Examens : un examen à prérequis ou à malus (piège)", /prerequis/.test(json) || (s3.examensAcceptables || []).some((x) => x.malus)],
    [2, "Diagnostic : au moins 2 diagnostics différentiels évoqués (avec commentaire)", (s4.diagnosticsEvoques || []).filter((d) => has(d.commentaire)).length >= 2],
    [2, "Traitement : effets des médicaments sur les constantes", n(s5.effetsMedicaments) >= 2 || n(c.effetsMedicaments) >= 2],
    [2, "Traitement : au moins une erreur fatale", n(s5.erreursFatales) >= 1],
    [2, "Débriefing : au moins 5 points à retenir", n(s6.pointsCles) >= 5],
    [2, "Urgences : clé `urgences` si le patient est instable (constantes anormales)", /"urgences"/.test(json) || !instable(s2.constantes)],
    // niveau 3 : excellent
    [3, "Relu et validé par un praticien (plus aucun « aValider »)", !/"aValider"\s*:\\s*true/.test(json)],
    [3, "Statut du cas : « Validé »", /valid/i.test(String(c.metadonnees && c.metadonnees.statut)) && !/à valider|à corriger/i.test(String(c.metadonnees && c.metadonnees.statut))],
    [3, "Au moins une image ou un son (radio, ECG, auscultation…)", /"media"/.test(json)],
    [3, "Anamnèse : au moins 20 éléments", items.length >= 20],
    [3, "Dossier source anonymisé (aucun nom, aucune date exacte)", !/\b(Dr|Docteur|Pr)\\.? [A-Z][a-z]+ [A-Z]/.test(json)]
  ];
}
function instable(constantes) {
  if (!constantes) return false;
  const num = (v) => parseFloat(String(v && (v.valeur !== undefined ? v.valeur : v)).replace(",", "."));
  const get = (k) => { const v = constantes[k]; if (v && typeof v === "object" && "valeur" in v) return num(v.valeur); if (typeof v === "object" && v) return num(v.base || v.valeur); return num(v); };
  const sat = get("saturation"), temp = get("temperature"), glyc = get("glycemieCapillaire");
  return (sat && sat < 92) || (temp && temp >= 38.5) || (glyc && glyc < 60);
}

let worst = 0;
files.forEach((file) => {
  const full = path.resolve(ROOT, file);
  let c;
  try { c = JSON.parse(fs.readFileSync(full, "utf8")); } catch (error) { console.log("Illisible : " + file); return; }
  const entry = index.find((x) => x.id === c.id);
  const list = rules(c, entry);
  const level = (k) => list.filter((r) => r[0] === k);
  const done = (k) => level(k).filter((r) => r[2]).length;
  let reached = 0;
  if (done(1) === level(1).length) { reached = 1; if (done(2) === level(2).length) { reached = 2; if (done(3) === level(3).length) reached = 3; } }
  const names = ["Incomplet", "Jouable", "Complet", "Excellent"];
  console.log("\n" + (c.titre || file) + " [" + c.id + "] → " + names[reached] + "  (1 : " + done(1) + "/" + level(1).length + " · 2 : " + done(2) + "/" + level(2).length + " · 3 : " + done(3) + "/" + level(3).length + ")");
  list.filter((r) => !r[2]).forEach((r) => console.log("   [niveau " + r[0] + "] manque : " + r[1]));
  worst = Math.max(worst, 0);
});
