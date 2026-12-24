// Contrôles des doses : structure, un seul sens clinique par règle, bandes de poids, calculs au poids.
const { DosesCore: C } = require("../doses.js");
const data = require("../data/doses.json");
const catalogue = require("../data/interface.json").traitement.medicaments.map((m) => m.id);
const urg = require("../data/urgences.json");
let ok = 0, ko = 0;
const check = (name, cond) => { if (cond) ok++; else { ko++; console.log("ECHEC", name); } };
const profiles = { adulte: C.profile({ patient: { identite: "Homme, 40 ans", sexe: "M" } }), enfant: C.profile({ patient: { identite: "Enfant, 6 ans" } }) };
Object.entries(data.medicaments).forEach(([id, entry]) => {
  ["adulte", "enfant"].forEach((cat) => {
    if (!entry[cat]) return;
    const rule = C.ruleFor(data, id, profiles[cat]);
    const options = C.buildOptions(rule, profiles[cat]);
    check(id + "/" + cat + " >=3 options", options.length >= 3);
    check(id + "/" + cat + " au moins une dose correcte", options.some((o) => o.verdict === "bon"));
    check(id + "/" + cat + " au moins un sous ou sur-dosage", options.some((o) => o.verdict !== "bon"));
    check(id + "/" + cat + " dose de référence écrite", !!rule.attendu);
    check(id + "/" + cat + " libellés uniques", new Set(options.map((o) => o.label)).size === options.length);
  });
});
catalogue.forEach((id) => { if (!["oxygene", "insuline"].includes(id)) check("catalogue " + id + " a une règle adulte", !!(data.medicaments[id] && data.medicaments[id].adulte)); });
urg.problemes.forEach((p) => p.gestes.forEach((g) => { if (g.dose) check("urgence " + g.id + " -> règle " + g.dose, !!data.medicaments[g.dose]); }));
// calculs
check("âge en mois", Math.abs(C.parseAge("Nourrisson, 8 mois") - 8 / 12) < 1e-9);
check("âge en ans", C.parseAge("Homme, 63 ans") === 63);
check("poids enfant 6 ans = 20", profiles.enfant.poids === 20);
check("enfant < 15 ans", C.profile({ patient: { identite: "Fille, 14 ans" } }).cat === "enfant");
check("adulte 15 ans", C.profile({ patient: { identite: "Garçon, 15 ans" } }).cat === "adulte");
check("pas de règle pour un nouveau-né", C.ruleFor(data, "paracetamol", C.profile({ patient: { identite: "Nouveau-né, 5 jours" } })) === null);
const pc = C.buildOptions(C.ruleFor(data, "paracetamol", profiles.enfant), profiles.enfant);
check("paracétamol 15 mg/kg à 20 kg = 300 mg", /300 mg/.test(pc.find((o) => o.verdict === "bon").label));
// bandes de poids (artéméther-luméfantrine)
[[8, "1 comprimé par prise"], [20, "2 comprimés par prise"], [30, "3 comprimés par prise"], [40, "4 comprimés par prise"]].forEach(([kg, label]) => {
  const prof = { age: 8, cat: "enfant", poids: kg };
  const bons = C.buildOptions(C.ruleFor(data, "artemether", prof), prof).filter((o) => o.verdict === "bon");
  check("AL " + kg + " kg -> " + label, bons.length === 1 && bons[0].label === label);
});
// points
check("points bon justifié = +2", C.points(data, "bon", true) === 2);
check("points bon non justifié = 0", C.points(data, "bon", false) === 0);
check("points dangereux = -5", C.points(data, "dangereux", false) === -5);
console.log(ko ? ko + " échec(s)" : ok + " contrôles réussis");
process.exit(ko ? 1 : 0);
