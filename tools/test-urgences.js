/* Rules of the emergency kit (pure part) + consistency of data/urgences.json */
const fs = require("fs");
const Core = require("../urgences.js");
const data = JSON.parse(fs.readFileSync(__dirname + "/../data/urgences.json", "utf8"));
let ok = 0, ko = 0;
const check = (name, cond) => { if (cond) ok += 1; else { ko += 1; console.log("ECHEC : " + name); } };

const P = (id) => data.problemes.find((p) => p.id === id);
const VITAL_KEYS = ["frequenceCardiaque", "tension", "saturation", "frequenceRespiratoire", "temperature", "glycemieCapillaire", "eva"];

// data
check("9 problèmes", data.problemes.length === 9);
const ids = new Set();
data.problemes.forEach((p) => {
  check("id unique " + p.id, !ids.has(p.id)); ids.add(p.id);
  check(p.id + " a des gestes", p.gestes.length >= 2);
  check(p.id + " type valide", ["vital", "declare"].includes(p.type));
  if (p.type === "vital") check(p.id + " déclencheur", p.declencheur && VITAL_KEYS.includes(p.declencheur.constante));
  if (p.type === "declare") check(p.id + " clé", !!p.cle);
  check(p.id + " délais", p.delaiBon > 0 && p.delaiTardif > p.delaiBon);
  if (p.aggravation) p.aggravation.effets.forEach((e) => check(p.id + " aggravation constante", VITAL_KEYS.includes(e.constante) && e.delta !== 0));
  const gids = new Set();
  p.gestes.forEach((g) => {
    check("geste unique " + g.id, !gids.has(g.id)); gids.add(g.id);
    check(g.id + " pourquoi+réaction", g.pourquoi && g.reaction && g.nom && g.detail);
    check(g.id + " niveau", g.niveau >= 1 && !!g.groupe);
    g.effets.forEach((e) => check(g.id + " constante", VITAL_KEYS.includes(e.constante)));
  });
  (p.resoluPar || []).forEach((r) => check(p.id + " resoluPar existe", gids.has(r)));
});

// triggers
check("SpO2 66 déclenche", Core.triggerMet(P("desaturation"), { saturation: 66 }));
check("SpO2 96 non", !Core.triggerMet(P("desaturation"), { saturation: 96 }));
check("T 38,5 déclenche (>=)", Core.triggerMet(P("fievre"), { temperature: 38.5 }));
check("T 38,4 non", !Core.triggerMet(P("fievre"), { temperature: 38.4 }));
check("TA 85 déclenche", Core.triggerMet(P("hypotension"), { tension: 85 }));
check("glycémie 45 déclenche", Core.triggerMet(P("hypoglycemie"), { glycemieCapillaire: 45 }));
check("constante absente: pas de déclenchement", !Core.triggerMet(P("fievre"), {}));

// declared problems
check("douleur déclarée active si EVA>3", Core.isActive(P("douleur"), {}, { douleur: true }, { eva: 7 }));
check("douleur non active si EVA<=3", !Core.isActive(P("douleur"), {}, { douleur: true }, { eva: 3 }));
check("douleur non déclarée: inactive", !Core.isActive(P("douleur"), {}, {}, { eva: 7 }));
check("convulsion résolue: inactive", !Core.isActive(P("convulsion"), {}, { convulsion: true }, { resolu: true }));
check("convulsion déclarée: active", Core.isActive(P("convulsion"), {}, { convulsion: true }, {}));

// gradual levels in one group
const des = P("desaturation");
const lun = des.gestes.find((g) => g.id === "o2_lunettes"), mas = des.gestes.find((g) => g.id === "o2_masque"), mhc = des.gestes.find((g) => g.id === "o2_mhc");
const ps = { groupes: {} };
let n = Core.netEffects(lun, ps);
check("lunettes: +6 SpO2", n.effets.find((e) => e.constante === "saturation").delta === 6);
Core.rememberGesture(lun, ps);
n = Core.netEffects(lun, ps);
check("lunettes deux fois: rien de plus", n.dejaFait && n.effets.length === 0);
n = Core.netEffects(mas, ps);
check("masque après lunettes: +5 seulement", n.effets.find((e) => e.constante === "saturation").delta === 5);
Core.rememberGesture(mas, ps);
n = Core.netEffects(lun, ps);
check("lunettes après masque: aucun effet", n.dejaFait);
n = Core.netEffects(mhc, ps);
check("MHC après masque: +7", n.effets.find((e) => e.constante === "saturation").delta === 7);
const ps2 = { groupes: {} };
check("groupes différents s'additionnent", Core.netEffects(des.gestes[0], ps2).effets.length > 0 && Core.netEffects(lun, ps2).effets.length > 0);

// delays
check("délai court: +2", Core.delayPoints(des, 30) === 2);
check("délai moyen: 0", Core.delayPoints(des, 120) === 0);
check("délai long: -3", Core.delayPoints(des, 400) === -3);

// worsening
const prob = P("fievre");
check("pas d'aggravation avant le délai de grâce", !Core.shouldWorsen(prob, { actif: true, depuis: 0, dernier: 0 }, 30, true));
check("aggravation après le délai de grâce", Core.shouldWorsen(prob, { actif: true, depuis: 0, dernier: 0 }, 80, true));
check("pas d'aggravation si désactivée", !Core.shouldWorsen(prob, { actif: true, depuis: 0, dernier: 0 }, 80, false));
check("pas d'aggravation pendant la protection", !Core.shouldWorsen(prob, { actif: true, depuis: 0, dernier: 0, protegeJusqua: 200 }, 100, true));
check("période respectée", !Core.shouldWorsen(prob, { actif: true, depuis: 0, dernier: 70 }, 80, true));
check("problème inactif: pas d'aggravation", !Core.shouldWorsen(prob, { actif: false, depuis: 0, dernier: 0 }, 300, true));

console.log(ok + " contrôles réussis" + (ko ? ", " + ko + " échec(s)" : ""));
process.exit(ko ? 1 : 0);
