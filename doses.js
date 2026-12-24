/* MEDIC'S – choix des doses (traitement et trousse d'urgence).
   Le choix de la dose est facultatif : on ne bloque jamais l'élève. Le débrief signale sous-dosages et surdosages.
   Données : data/doses.json (à valider par un praticien). Le noyau (DosesCore) est pur et testé sous Node. */
const DosesCore = (function () {
  const FALLBACK_POINTS = { bon: 2, faible: 0, excessif: -2, dangereux: -5 };

  /** "Homme, 63 ans" -> 63 ; "Nourrisson, 8 mois" -> 0.67 ; null when unreadable. */
  function parseAge(text) {
    const s = String(text || "").toLowerCase().replace(/,/g, ".");
    let m = /(\d+(?:\.\d+)?)\s*(ans?|an\b|mois|semaines?|jours?|j\b)/.exec(s);
    if (!m) return null;
    const n = parseFloat(m[1]);
    const unit = m[2];
    if (/^an/.test(unit)) return n;
    if (/^mois/.test(unit)) return n / 12;
    if (/^sem/.test(unit)) return n / 52;
    return n / 365;
  }
  function estimateWeight(age, sex) {
    if (age < 1) return Math.max(3, Math.round(age * 12 / 2 + 4));
    if (age <= 10) return Math.round(2 * age + 8);
    if (age < 15) return Math.round(3 * age + 3);
    return sex === "F" ? 60 : 70;
  }
  /** { age, cat: "enfant"|"adulte", poids, estime } from the case introduction. */
  function profile(intro) {
    const patient = (intro && intro.patient) || {};
    let age = parseAge(patient.identite);
    if (age === null) age = parseAge(intro && intro.contexte);
    if (age === null) age = 35;
    const sex = patient.sexe === "M" || /^homme|^gar|^nourrisson/i.test(patient.identite || "") ? "M" : "F";
    const poids = patient.poidsKg ? Number(patient.poidsKg) : estimateWeight(age, sex);
    return { age, cat: age < 15 ? "enfant" : "adulte", poids, estime: !patient.poidsKg };
  }
  function fmtNumber(value) {
    const r = value < 1 ? Math.round(value * 100) / 100 : value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
    return String(r).replace(".", ",");
  }
  /** Rule for this patient; null when the app has no dosing for this category (no chooser then). */
  function ruleFor(data, id, prof) {
    const entry = data && data.medicaments && data.medicaments[id];
    if (!entry || prof.age < 1 / 12) return null;
    const rule = entry[prof.cat];
    return rule ? Object.assign({ nom: entry.nom, id, usage: entry.usage || "" }, rule) : null;
  }
  /** Options ready to display; weight-banded options turn into under/over doses outside their band. */
  function buildOptions(rule, prof) {
    return rule.options.map((o, i) => {
      let label = o.l;
      let verdict = o.v;
      if (o.kg !== undefined) {
        const total = o.kg * prof.poids;
        label = fmtNumber(o.kg) + " " + o.u + "/kg" + (o.s ? " " + o.s : "") + " (≈ " + fmtNumber(total) + " " + o.u + ")";
      }
      if (o.p && verdict === "bon") {
        if (prof.poids < o.p[0]) verdict = "excessif";
        else if (prof.poids > o.p[1]) verdict = "faible";
      }
      return { index: i, label, verdict };
    });
  }
  function points(data, verdict, justified) {
    const table = (data && data.points) || FALLBACK_POINTS;
    const p = table[verdict] !== undefined ? table[verdict] : 0;
    return p > 0 && !justified ? 0 : p;
  }
  function expectedText(rule, prof) {
    return rule.attendu + (prof.cat === "enfant" ? " (poids estimé " + prof.poids + " kg)" : "");
  }
  return { parseAge, estimateWeight, profile, ruleFor, buildOptions, points, expectedText, fmtNumber };
})();

const Doses = (function () {
  if (typeof document === "undefined") return null;
  let data = null;
  let loading = null;

  function load() {
    if (data) return Promise.resolve(data);
    if (!loading) {
      loading = loadJson("data/doses.json").then((json) => { data = json; return json; }).catch(() => null);
    }
    return loading;
  }
  function log() {
    if (!state.run) return [];
    if (!state.run.doses) state.run.doses = [];
    return state.run.doses;
  }
  function currentProfile() {
    return DosesCore.profile(state.caseData && state.caseData.introduction);
  }
  const LABELS = {
    bon: "Dose correcte",
    faible: "Sous-dosage",
    excessif: "Surdosage",
    dangereux: "Surdosage dangereux",
    nonPrecise: "Dose non précisée"
  };

  /** True when this drug has a dosing rule for the current patient. */
  function has(id) {
    if (!data || !state.caseData || !id) return false;
    return !!DosesCore.ruleFor(data, id, currentProfile());
  }

  /**
   * Shows the dose chooser under `host`. Never blocks: "Je ne précise pas" is always possible.
   * options: { ctx: "traitement"|"urgence", id, nom, justified, host, onDone }
   */
  function ask(options) {
    if (!data || !state.run) return null;
    const prof = currentProfile();
    const rule = DosesCore.ruleFor(data, options.id, prof);
    if (!rule) return null;
    const key = options.ctx + ":" + (options.key || options.id);
    if (log().some((entry) => entry.key === key)) return null;
    const learning = learningOn();
    const card = el("section", "dose-card");
    card.setAttribute("aria-label", "Choix de la dose");
    card.append(el("h4", "dose-title", "Dose : " + options.nom));
    card.append(el("p", "dose-patient", "Patient : " + (prof.cat === "enfant" ? "enfant" : "adulte") + ", environ " + prof.poids + " kg" + (prof.estime ? " (estimé)" : "")));
    const list = el("div", "dose-options");
    const entries = DosesCore.buildOptions(rule, prof).sort(() => Math.random() - 0.5);
    const record = (entry) => {
      const chosen = entry ? entry : null;
      const verdict = chosen ? chosen.verdict : null;
      const pts = chosen ? DosesCore.points(data, verdict, options.justified !== false) : 0;
      log().push({
        key, ctx: options.ctx, id: options.id, nom: options.nom,
        choix: chosen ? chosen.label : null, verdict,
        attendu: DosesCore.expectedText(rule, prof), note: rule.note || "", usage: rule.usage || "", source: rule.source || "", cat: prof.cat, points: pts
      });
      if (chosen && pts !== 0 && !learning) changeScore(pts, (pts > 0 ? "Bonne dose" : LABELS[verdict]) + " (" + options.nom + ")");
      card.innerHTML = "";
      card.classList.add("done", chosen ? "v-" + verdict : "v-none");
      card.append(el("h4", "dose-title", options.nom + (chosen ? " : " + chosen.label : " : " + LABELS.nonPrecise.toLowerCase())));
      if (learning && chosen) {
        card.append(el("p", "dose-verdict", LABELS[verdict] + (verdict === "bon" ? "." : ". Attendu : " + DosesCore.expectedText(rule, prof) + ".")));
        if (rule.usage) card.append(el("p", "dose-note", rule.nom + " : " + rule.usage + "."));
      } else {
        card.append(el("p", "dose-verdict", "Dose notée. Le débrief la commentera."));
      }
      if (options.onDone) options.onDone(chosen);
    };
    entries.forEach((entry) => {
      const button = el("button", "dose-option", entry.label);
      button.type = "button";
      button.addEventListener("click", () => record(entry));
      list.append(button);
    });
    const skip = el("button", "dose-skip", "Je ne précise pas");
    skip.type = "button";
    skip.addEventListener("click", () => record(null));
    card.append(list, skip);
    options.host.append(card);
    return card;
  }

  const SEVERITY = { dangereux: 0, excessif: 1, faible: 2, none: 3 };

  /** Debrief section: one short line per dose, then at most 3 "to remember" messages (worst errors first). */
  function renderDebrief(parent) {
    const entries = state.run && state.run.doses;
    if (!entries || !entries.length) return;
    const box = el("div", "debrief-section dose-debrief");
    box.append(el("h2", "section-title", "Doses"));
    const good = entries.filter((e) => e.verdict === "bon").length;
    box.append(el("p", "dose-summary", good + " dose(s) correcte(s) sur " + entries.length + "."));
    entries.forEach((e) => {
      const verdict = e.verdict || "none";
      const item = el("div", "dose-line v-" + verdict);
      const icon = verdict === "bon" ? "✓ " : (verdict === "excessif" || verdict === "dangereux") ? "🔔 " : verdict === "faible" ? "⚠ " : "• ";
      item.append(el("strong", null, icon + e.nom + " — " + (e.choix || LABELS.nonPrecise)));
      box.append(item);
    });
    const wrong = entries.filter((e) => e.verdict !== "bon").sort((x, y) => SEVERITY[x.verdict || "none"] - SEVERITY[y.verdict || "none"]);
    if (wrong.length) {
      const remember = el("div", "dose-remember");
      remember.append(el("h3", "urgence-sub", "Doses à retenir"));
      wrong.slice(0, 3).forEach((e) => {
        const alarm = e.verdict === "excessif" || e.verdict === "dangereux";
        const who = e.cat === "enfant" ? "Chez l'enfant" : "Chez l'adulte";
        const card = el("p", "dose-card-short" + (alarm ? " alarm" : ""));
        card.append(el("strong", null, (alarm ? "🔔 " : "💊 ") + e.nom), document.createTextNode(" : " + (e.usage ? e.usage + ". " : "") + who + ", " + e.attendu + "."));
        remember.append(card);
      });
      if (wrong.length > 3) remember.append(el("p", "dose-note", "+ " + (wrong.length - 3) + " autre(s) dose(s) à revoir dans la liste ci-dessus."));
      if (wrong.some((e) => e.source === "clinique")) remember.append(el("p", "dose-note", "Référence enfant : document de pédiatrie des Cliniques universitaires de Kinshasa."));
      box.append(remember);
    }
    box.append(el("p", "urgence-debrief-note", "Doses de référence à valider par un praticien avant usage pédagogique."));
    parent.append(box);
  }

  return { load, has, ask, renderDebrief, _core: DosesCore };
})();

if (typeof module !== "undefined" && module.exports) module.exports = { DosesCore };
