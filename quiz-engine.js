/*
 * MEDIC'S – Quiz engine (Leitner spaced repetition).
 *
 * Pure logic: no DOM, no storage, no clock of its own (the caller passes `now`).
 * Works in the browser (global `QuizEngine`) and in Node (module.exports) so that
 * it can be tested without any interface.
 *
 * Vocabulary
 *   question  : item of quiz.json (id, theme, type, ...)
 *   progress  : { id, boite, prochaine_revue, nb_reussites, nb_echecs, ... } (one per question)
 *   result    : "correct" | "partial" | "wrong"
 *   dates     : "YYYY-MM-DD" in the device's local time
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.QuizEngine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const BOX_COUNT = 5;

  /** Every tunable value lives here (and can be overridden by the user's settings). */
  const DEFAULT_SETTINGS = {
    intervalles: [1, 2, 3, 5, 8], // days, boxes 1 to 5 (short: preparing an exam within weeks)
    dateExamen: null,              // "YYYY-MM-DD": reviews never slip past the days before the exam
    limiteQuotidienne: 30,
    partRecentes: 0.8,             // share of questions drawn among the recent ones (new material), the rest among older ones
    recentesJours: 7,              // a question is "recent" for this many days after it was added
    objectifParDomaine: 500,       // default target of questions per department
    objectifs: {},                 // { "Pédiatrie": 600, ... } target of a given department
    silenceApresReponseMin: 120, // no notification right after an answer
    fenetreRappelMin: 180, // a reminder may fire up to 3 h after its time
    notifications: { actif: true, heures: ["08:00", "13:00", "19:00"] }
  };

  /* ------------------------------------------------------------------ */
  /* Dates                                                               */
  /* ------------------------------------------------------------------ */

  function pad(n) { return String(n).padStart(2, "0"); }

  /** Local date "YYYY-MM-DD" of a Date. */
  function toDateString(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  /** Date string `days` days after `now` (calendar days, local time). */
  function addDays(now, days) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    date.setDate(date.getDate() + days);
    return toDateString(date);
  }

  /** Whole days between two date strings (b - a). */
  function diffDays(a, b) {
    const [ya, ma, da] = a.split("-").map(Number);
    const [yb, mb, db] = b.split("-").map(Number);
    return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
  }

  /* ------------------------------------------------------------------ */
  /* Settings                                                            */
  /* ------------------------------------------------------------------ */

  function isTime(value) {
    return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  /** Merges stored settings over the defaults and repairs anything invalid. */
  function normalizeSettings(raw) {
    const base = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    const input = raw && typeof raw === "object" ? raw : {};
    if (Array.isArray(input.intervalles) && input.intervalles.length === BOX_COUNT &&
        input.intervalles.every((n) => Number.isInteger(n) && n >= 1 && n <= 365)) {
      base.intervalles = input.intervalles.slice();
    }
    if (typeof input.dateExamen === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.dateExamen)) base.dateExamen = input.dateExamen;
    if (input.objectifs && typeof input.objectifs === "object") {
      Object.keys(input.objectifs).forEach((name) => {
        const n = input.objectifs[name];
        if (typeof name === "string" && name.trim() && Number.isInteger(n) && n >= 1 && n <= 5000) base.objectifs[name] = n;
      });
    }
    if (Number.isInteger(input.objectifParDomaine) && input.objectifParDomaine >= 1 && input.objectifParDomaine <= 5000) base.objectifParDomaine = input.objectifParDomaine;
    if (Number.isInteger(input.limiteQuotidienne) && input.limiteQuotidienne >= 1 && input.limiteQuotidienne <= 500) {
      base.limiteQuotidienne = input.limiteQuotidienne;
    }
    if (typeof input.partRecentes === "number" && input.partRecentes >= 0 && input.partRecentes <= 1) base.partRecentes = Math.round(input.partRecentes * 100) / 100;
    if (Number.isInteger(input.recentesJours) && input.recentesJours >= 1 && input.recentesJours <= 60) base.recentesJours = input.recentesJours;
    if (Number.isInteger(input.silenceApresReponseMin) && input.silenceApresReponseMin >= 0) {
      base.silenceApresReponseMin = input.silenceApresReponseMin;
    }
    if (Number.isInteger(input.fenetreRappelMin) && input.fenetreRappelMin >= 10) {
      base.fenetreRappelMin = input.fenetreRappelMin;
    }
    const notif = input.notifications;
    if (notif && typeof notif === "object") {
      if (typeof notif.actif === "boolean") base.notifications.actif = notif.actif;
      if (Array.isArray(notif.heures)) {
        const hours = Array.from(new Set(notif.heures.filter(isTime))).sort().slice(0, 3);
        if (hours.length >= 1) base.notifications.heures = hours;
      }
    }
    return base;
  }

  /* ------------------------------------------------------------------ */
  /* Quiz file validation                                                */
  /* ------------------------------------------------------------------ */

  const isText = (value) => typeof value === "string" && value.trim() !== "";

  /* ------------------------------------------------------------------ */
  /* "Cartes" format: one idea per card, up to 4 variants of rising      */
  /* difficulty (reconnaissance, association, trou, libre). The variant  */
  /* shown depends on the Leitner box (formats_par_boite).               */
  /* ------------------------------------------------------------------ */

  const VARIANT_ORDER = ["reconnaissance", "association", "trou", "libre"];
  const DEFAULT_FORMATS = { 1: "reconnaissance", 2: "trou", 3: "trou", 4: "libre", 5: "libre" };

  function validateCards(data) {
    const errors = [];
    if (!isText(data.quiz)) errors.push("Le nom du quiz (« quiz ») est manquant.");
    if (typeof data.version !== "number" || !isFinite(data.version)) errors.push("La « version » doit être un nombre.");
    if (data.cartes.length === 0) errors.push("La liste « cartes » est vide.");
    const formats = Object.assign({}, DEFAULT_FORMATS, data.formats_par_boite || {});
    Object.keys(formats).forEach((box) => {
      if (VARIANT_ORDER.indexOf(formats[box]) < 0) errors.push("formats_par_boite : « " + formats[box] + " » n'est pas une variante connue (reconnaissance, association, trou, libre).");
    });
    const seen = new Set();
    const questions = [];
    data.cartes.forEach((c, index) => {
      const where = "Carte n° " + (index + 1) + (c && c.id !== undefined ? " (id " + c.id + ")" : "");
      const fail = (message) => errors.push(where + " : " + message);
      if (!c || typeof c !== "object") { fail("ce n'est pas un objet."); return; }
      if (!Number.isInteger(c.id) || c.id < 0) fail("l'« id » doit être un nombre entier.");
      else if (seen.has(c.id)) fail("cet « id » est déjà utilisé par une autre carte.");
      else seen.add(c.id);
      if (!isText(c.sous_theme) && !isText(data.theme)) fail("le « sous_theme » (ou un « theme » général) est manquant.");
      if (!Number.isInteger(c.difficulte) || c.difficulte < 1 || c.difficulte > 3) fail("la « difficulte » doit valoir 1, 2 ou 3.");
      const variantes = {};
      const r = c.reconnaissance;
      if (r !== undefined) {
        if (r && r.type === "qcm") {
          if (!isText(r.question) || !Array.isArray(r.options) || r.options.length < 2 || !r.options.every(isText)) fail("reconnaissance : « question » et au moins deux « options » sont attendues.");
          else if (!Number.isInteger(r.reponse) || r.reponse < 0 || r.reponse >= r.options.length) fail("reconnaissance : « reponse » doit être le numéro de la bonne option, en commençant à 0 (0 à " + (r.options.length - 1) + ").");
          else variantes.reconnaissance = r;
        } else if (r && r.type === "vrai_faux") {
          if (!isText(r.affirmation) || typeof r.reponse !== "boolean") fail("reconnaissance vrai_faux : « affirmation » et « reponse » (true ou false) sont attendues.");
          else variantes.reconnaissance = r;
        } else fail("reconnaissance : le « type » doit être « qcm » ou « vrai_faux ».");
      }
      if (c.trou !== undefined) {
        const t = c.trou;
        if (!t || !isText(t.texte) || !Array.isArray(t.reponses) || t.reponses.length === 0 || !t.reponses.every(isText)) fail("trou : « texte » et une liste « reponses » non vide sont attendus.");
        else variantes.trou = t;
      }
      if (c.libre !== undefined) {
        const l = c.libre;
        if (!l || !isText(l.question) || !isText(l.reponse_modele)) fail("libre : « question » et « reponse_modele » sont attendues.");
        else if (l.points_cles !== undefined && (!Array.isArray(l.points_cles) || !l.points_cles.every((pt) => pt && isText(pt.idee) && (pt.mots_cles === undefined || (Array.isArray(pt.mots_cles) && pt.mots_cles.every(isText)))))) fail("libre : « points_cles » doit être une liste de { idee, mots_cles }.");
        else variantes.libre = l;
      }
      if (c.association !== undefined) {
        const a = c.association;
        if (!a || !isText(a.consigne) || !Array.isArray(a.paires) || a.paires.length < 2 || !a.paires.every((pair) => Array.isArray(pair) && pair.length === 2 && pair.every(isText))) fail("association : « consigne » et au moins 2 « paires » [élément, rôle] sont attendues.");
        else variantes.association = a;
      }
      if (Object.keys(variantes).length === 0) fail("aucune variante utilisable (reconnaissance, association, trou ou libre).");
      const first = variantes.libre ? variantes.libre.question : variantes.reconnaissance
        ? (variantes.reconnaissance.question || variantes.reconnaissance.affirmation)
        : variantes.association ? variantes.association.consigne : variantes.trou ? variantes.trou.texte : "";
      questions.push({
        id: c.id, type: "carte", theme: isText(c.sous_theme) ? c.sous_theme : data.theme, domaine: isText(c.domaine) ? c.domaine : (data.theme || null),
        difficulte: c.difficulte, source: c.source || null, lies: Array.isArray(c.lies) ? c.lies : [],
        a_verifier: c.a_verifier === true, explication: typeof c.explication === "string" ? c.explication : "",
        ajoute_le: typeof c.ajoute_le === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.ajoute_le) ? c.ajoute_le : null,
        question: first, formats, variantes
      });
    });
    if (errors.length) return { ok: false, errors, quiz: null };
    return { ok: true, errors: [], quiz: { quiz: data.quiz, version: data.version, questions } };
  }

  /**
   * Chance (in %) of each kind of question per Leitner box. Recognition (qcm, vrai/faux,
   * association) dominates in box 1, typing (trou, then free answer) takes over as the card
   * is learned. A kind a card does not have is skipped. formats_par_boite from the file
   * doubles the chance of the variant it names.
   */
  const MIX = {
    1: { reconnaissance: 55, trou: 35, libre: 10 },
    2: { reconnaissance: 30, trou: 45, libre: 25 },
    3: { reconnaissance: 15, trou: 40, libre: 45 },
    4: { reconnaissance: 10, trou: 30, libre: 60 },
    5: { reconnaissance: 5, trou: 25, libre: 70 }
  };

  /** Stable pseudo-random number in [0, 1) from small integers (same input, same output). */
  function pseudoRandom(a, b, c) {
    let h = (a * 374761393 + b * 668265263 + c * 2147483647) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /**
   * The concrete question to show for a stored one. A normal question is returned as it is.
   * For a card, one of its variants is drawn according to the box (MIX), so a student sees
   * a mix of choice questions and typed answers. `attempts` makes the draw change from one
   * review to the next while staying stable for a given review.
   */
  function resolveView(q, box, attempts) {
    if (!q || q.type !== "carte") return q;
    const have = VARIANT_ORDER.filter((name) => q.variantes[name]);
    const family = (name) => (name === "association" ? "reconnaissance" : name);
    const wanted = (q.formats && q.formats[String(box)]) || DEFAULT_FORMATS[box] || "libre";
    const mix = MIX[box] || MIX[5];
    const weights = have.map((name) => (mix[family(name)] || 1) * (name === wanted ? 2 : 1));
    const total = weights.reduce((x, y) => x + y, 0);
    let roll = pseudoRandom(q.id, box, attempts || 0) * total;
    let name = have[have.length - 1];
    for (let i = 0; i < have.length; i++) {
      if (roll < weights[i]) { name = have[i]; break; }
      roll -= weights[i];
    }
    return variantView(q, name);
  }

  /** The question as shown for one given variant of the card. */
  function variantView(q, name) {
    const base = { id: q.id, theme: q.theme, difficulte: q.difficulte, explication: q.explication, a_verifier: q.a_verifier, variante: name };
    const v = q.variantes[name];
    if (name === "reconnaissance") {
      if (v.type === "vrai_faux") return Object.assign(base, { type: "qcm", question: "Vrai ou faux : " + v.affirmation, options: ["Vrai", "Faux"], reponse: v.reponse ? 0 : 1 });
      return Object.assign(base, { type: "qcm", question: v.question, options: v.options, reponse: v.reponse });
    }
    if (name === "trou") return Object.assign(base, { type: "trou", question: v.texte, reponses: v.reponses });
    if (name === "association") return Object.assign(base, { type: "association", question: v.consigne, paires: v.paires });
    return Object.assign(base, { type: "ouverte", question: v.question, reponse_modele: v.reponse_modele, points_cles: v.points_cles || [] });
  }


  /* ---- Corrections made by the user on a card (kept apart, re-applied after every update of the base) ---- */
  const lines = (value) => String(value || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  /** Fields typed in the edit form -> { ok, edit:{variantes:{name:{...}}, explication} } or { ok:false, errors }. */
  function buildEdit(raw, variantName, fields) {
    const text = (v) => String(v || "").trim();
    const errors = [];
    const v = raw.variantes[variantName];
    const out = {};
    if (!v) return { ok: false, errors: ["Cette question ne peut pas être modifiée ici."] };
    if (variantName === "libre") {
      if (!text(fields.question)) errors.push("La question est vide.");
      if (!text(fields.reponse)) errors.push("La réponse est vide.");
      const points = lines(fields.points).map((line) => {
        const [idee, mots] = line.split("|");
        return { idee: text(idee), mots_cles: text(mots).split(",").map(text).filter(Boolean) };
      }).filter((pt) => pt.idee);
      Object.assign(out, { question: text(fields.question), reponse_modele: text(fields.reponse), points_cles: points });
    } else if (variantName === "trou") {
      const answers = lines(fields.reponses);
      if (!text(fields.question)) errors.push("Le texte est vide.");
      else if (text(fields.question).indexOf("____") < 0) errors.push("Le texte doit contenir ____ à l'endroit du trou.");
      if (!answers.length) errors.push("Indiquez au moins une réponse acceptée.");
      Object.assign(out, { texte: text(fields.question), reponses: answers });
    } else if (variantName === "reconnaissance" && v.type === "vrai_faux") {
      if (!text(fields.question)) errors.push("L'affirmation est vide.");
      Object.assign(out, { affirmation: text(fields.question), reponse: fields.vrai === true || fields.vrai === "vrai" });
    } else if (variantName === "reconnaissance") {
      const options = lines(fields.options);
      const right = Number(fields.bonne) - 1;
      if (!text(fields.question)) errors.push("La question est vide.");
      if (options.length < 2) errors.push("Au moins deux propositions sont nécessaires (une par ligne).");
      else if (!Number.isInteger(right) || right < 0 || right >= options.length) errors.push("Le numéro de la bonne proposition doit être entre 1 et " + options.length + ".");
      Object.assign(out, { question: text(fields.question), options, reponse: right });
    } else return { ok: false, errors: ["Ce type de question n'est pas modifiable ici."] };
    if (errors.length) return { ok: false, errors };
    const edit = { variantes: {} };
    edit.variantes[variantName] = out;
    if (fields.explication !== undefined) edit.explication = text(fields.explication);
    return { ok: true, edit };
  }

  /** Questions with the user's corrections applied (originals untouched). */
  function applyEdits(questions, edits) {
    if (!edits || typeof edits !== "object") return questions;
    return questions.map((q) => {
      const e = edits[q.id];
      if (!e || !q.variantes) return q;
      const copy = JSON.parse(JSON.stringify(q));
      Object.keys(e.variantes || {}).forEach((name) => { if (copy.variantes[name]) Object.assign(copy.variantes[name], e.variantes[name]); });
      if (typeof e.explication === "string") copy.explication = e.explication;
      const v = copy.variantes;
      copy.question = v.libre ? v.libre.question : v.reconnaissance ? (v.reconnaissance.question || v.reconnaissance.affirmation) : v.association ? v.association.consigne : v.trou ? v.trou.texte : copy.question;
      copy.corrigee = true;
      return copy;
    });
  }

  function distance(a, b) {
    const row = [];
    for (let j = 0; j <= b.length; j++) row[j] = j;
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const keep = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = keep;
      }
    }
    return row[b.length];
  }

  /** Suggested self-assessment for a free answer from its key points: "savais" | "partiel" | "ignorais". */
  function suggestSelfAssessment(question, text) {
    const points = detectKeyPoints(question, text);
    if (!points.length || !String(text || "").trim()) return null;
    const found = points.filter((p) => p.trouve).length;
    return found === points.length ? "savais" : found * 2 >= points.length ? "partiel" : "ignorais";
  }

  /** Fill-in-the-blank: accents, case, articles, plurals, word order, synonyms and one typo (5+ letters) tolerated. */
  function gradeFill(view, typed) {
    const given = normalizeText(typed);
    if (!given) return "wrong";
    const ok = view.reponses.some((answer) => {
      const wanted = normalizeText(answer);
      if (!wanted) return false;
      if (given === wanted) return true;
      return keywordMatches(typed, answer, 1);
    });
    return ok ? "correct" : "wrong";
  }

  /** Matching: all right = correct, at least half = partial, else wrong. `chosen[i]` = right-hand text picked for pair i. */
  function gradeAssociation(view, chosen) {
    const total = view.paires.length;
    const good = view.paires.filter((pair, i) => chosen[i] === pair[1]).length;
    return { good, total, result: good === total ? "correct" : good * 2 >= total ? "partial" : "wrong" };
  }

  /**
   * Checks a parsed quiz.json. Returns { ok, errors[], quiz }.
   * Messages are in French because they are shown to the user as they are.
   */
  function validateQuizFile(data) {
    const errors = [];
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, errors: ["Le fichier doit contenir un objet JSON avec « quiz », « version » et « questions » (ou « cartes »)."], quiz: null };
    }
    if (Array.isArray(data.cartes) && !Array.isArray(data.questions)) return validateCards(data);
    if (!isText(data.quiz)) errors.push("Le nom du quiz (« quiz ») est manquant.");
    if (typeof data.version !== "number" || !isFinite(data.version)) errors.push("La « version » doit être un nombre.");
    if (!Array.isArray(data.questions)) {
      errors.push("« questions » doit être une liste.");
      return { ok: false, errors, quiz: null };
    }
    if (data.questions.length === 0) errors.push("La liste « questions » est vide.");

    const seen = new Set();
    data.questions.forEach((q, index) => {
      const where = "Question n° " + (index + 1) + (q && q.id !== undefined ? " (id " + q.id + ")" : "");
      const fail = (message) => errors.push(where + " : " + message);
      if (!q || typeof q !== "object") { fail("ce n'est pas un objet."); return; }
      if (!Number.isInteger(q.id) || q.id < 0) fail("l'« id » doit être un nombre entier.");
      else if (seen.has(q.id)) fail("cet « id » est déjà utilisé par une autre question.");
      else seen.add(q.id);
      if (!isText(q.theme)) fail("le « theme » est manquant.");
      if (!Number.isInteger(q.difficulte) || q.difficulte < 1 || q.difficulte > 3) fail("la « difficulte » doit valoir 1, 2 ou 3.");
      if (!isText(q.question)) fail("le texte de la « question » est manquant.");
      if (q.type === "qcm") {
        if (!Array.isArray(q.options) || q.options.length < 2 || !q.options.every(isText)) {
          fail("« options » doit contenir au moins deux propositions non vides.");
        } else if (!Number.isInteger(q.reponse) || q.reponse < 0 || q.reponse >= q.options.length) {
          fail("« reponse » doit être le numéro de la bonne option, en commençant à 0 (0 à " + (q.options.length - 1) + ").");
        }
      } else if (q.type === "ouverte") {
        if (!isText(q.reponse_modele)) fail("la « reponse_modele » est manquante.");
        if (q.points_cles !== undefined) {
          if (!Array.isArray(q.points_cles)) fail("« points_cles » doit être une liste.");
          else q.points_cles.forEach((point, n) => {
            if (!point || !isText(point.idee)) fail("point clé " + (n + 1) + " : « idee » manquante.");
            else if (point.mots_cles !== undefined && (!Array.isArray(point.mots_cles) || !point.mots_cles.every(isText))) {
              fail("point clé " + (n + 1) + " : « mots_cles » doit être une liste de mots.");
            }
          });
        }
      } else {
        fail("le « type » doit être « qcm » ou « ouverte ».");
      }
      if (q.explication !== undefined && typeof q.explication !== "string") fail("l'« explication » doit être un texte.");
    });

    if (errors.length) return { ok: false, errors, quiz: null };
    return { ok: true, errors: [], quiz: data };
  }

  /* ------------------------------------------------------------------ */
  /* Progress                                                            */
  /* ------------------------------------------------------------------ */

  /** A question added to the bank starts in box 1, due today, never answered. */
  function newProgress(id, now) {
    return {
      id, boite: 1, prochaine_revue: toDateString(now),
      nb_reussites: 0, nb_echecs: 0, nb_partielles: 0, acquise: false, derniere_reponse: null
    };
  }

  const isNew = (progress) => !progress || !progress.derniere_reponse;

  /**
   * Next review date. With an exam date, a review is never pushed past the last days before the exam:
   * it is pulled back to one of the 5 days before it (spread by question id, so one day is not flooded).
   */
  function scheduleDate(now, interval, examDate, id) {
    const due = addDays(now, interval);
    if (!examDate) return due;
    const today = toDateString(now);
    if (diffDays(today, examDate) <= 1) return due;
    const [y, m, d] = examDate.split("-").map(Number);
    const cap = addDays(new Date(y, m - 1, d), -1 - (Math.abs(Number(id) || 0) % 5));
    return due > cap && cap > today ? cap : due;
  }

  /** Reviews planned in the coming days: [{ date, due }], the first entry also holds the overdue ones. */
  function agenda(bank, now, days, theme, domaine) {
    const today = toDateString(now);
    const out = [];
    for (let i = 0; i < days; i++) out.push({ date: addDays(now, i), due: 0 });
    bank.questions.forEach((q) => {
      const p = bank.progress[q.id];
      if (!inScope(q, theme, domaine) || !p || isNew(p) || p.acquise) return;
      const gap = diffDays(today, p.prochaine_revue);
      const slot = gap <= 0 ? 0 : gap;
      if (slot < days) out[slot].due += 1;
    });
    return out;
  }

  /**
   * Applies one answer. Rules:
   *   correct -> up one box; success in box 5 makes the question "acquise" (stays in box 5)
   *   wrong   -> back to box 1
   *   partial -> same box
   * Being late NEVER moves a question down: nothing here depends on how overdue it was.
   * A review done early is handled exactly like a normal one.
   */
  /**
   * Applies an answer. `confidence` (optional, "sure" | "unsure") is what the student felt before answering:
   *   correct but unsure -> counted as partial (stays in its box: not mastered yet);
   *   wrong but sure     -> back to box 1 and due again today (a confident error is the one that sticks).
   */
  function applyAnswer(progress, result, now, settings, confidence) {
    const config = normalizeSettings(settings);
    const next = Object.assign(newProgress(progress.id, now), progress);
    let effective = result;
    if (confidence === "unsure" && result === "correct") effective = "partial";
    if (effective === "correct") {
      if (next.boite >= BOX_COUNT) next.acquise = true;
      else next.boite += 1;
      next.nb_reussites += 1;
    } else if (effective === "wrong") {
      next.boite = 1;
      next.acquise = false;
      next.nb_echecs += 1;
    } else if (effective === "partial") {
      next.nb_partielles += 1;
    } else {
      throw new Error("Résultat inconnu : " + result);
    }
    next.prochaine_revue = scheduleDate(now, config.intervalles[next.boite - 1], config.dateExamen, next.id);
    if (effective === "wrong" && confidence === "sure") next.prochaine_revue = toDateString(now);
    if (!next.premiere_vue) next.premiere_vue = toDateString(now);
    next.derniere_reponse = now.toISOString();
    next.dernier_resultat = effective;
    return next;
  }

  /* ------------------------------------------------------------------ */
  /* Merging an imported quiz file                                       */
  /* ------------------------------------------------------------------ */

  /**
   * Merges an incoming (validated) quiz into the stored bank.
   *   known id   -> question replaced, progress kept
   *   new id     -> question added, progress created in box 1
   *   absent id  -> nothing removed here; listed in `absentes` so the UI can ask
   * Inputs are not mutated.
   */
  function mergeQuiz(stored, incoming, now) {
    const byId = new Map(stored.questions.map((q) => [q.id, q]));
    const progress = Object.assign({}, stored.progress);
    const added = [];
    const updated = [];
    const unchanged = [];
    const incomingIds = new Set();
    incoming.questions.forEach((q) => {
      incomingIds.add(q.id);
      if (byId.has(q.id)) {
        (JSON.stringify(byId.get(q.id)) === JSON.stringify(q) ? unchanged : updated).push(q.id);
      } else {
        added.push(q.id);
      }
      byId.set(q.id, q);
      if (!progress[q.id]) progress[q.id] = newProgress(q.id, now);
    });
    const absentes = stored.questions.filter((q) => !incomingIds.has(q.id) && !q.perso).map((q) => q.id);
    // File order first (it is the teaching order), absent questions keep their place at the end.
    const questions = incoming.questions.concat(stored.questions.filter((q) => !incomingIds.has(q.id)));
    return { questions, progress, added, updated, unchanged, absentes };
  }

  /** Backup of the student's progress (no questions, those come from quiz.json). */
  function buildBackup(bank, now) {
    return {
      medics: "sauvegarde-quiz", format: 1, exportedAt: (now || new Date()).toISOString(),
      quiz: bank.meta ? { quiz: bank.meta.quiz, version: bank.meta.version } : null,
      settings: bank.settings, progress: bank.progress,
      perso: bank.questions.filter((q) => q.perso),
      corrections: bank.edits || {}
    };
  }

  /**
   * Reads a backup. Returns { ok, errors[], restored (ids kept), ignored (ids not in the bank),
   * progress (current progress with the backup applied), settings }. Nothing is mutated.
   */
  function parseBackup(data, bank, now) {
    if (!data || typeof data !== "object" || data.medics !== "sauvegarde-quiz" || !data.progress || typeof data.progress !== "object") {
      return { ok: false, errors: ["Ce fichier n'est pas une sauvegarde MEDIC'S (il doit venir du bouton « Exporter ma progression »)."] };
    }
    const known = new Set(bank.questions.map((q) => q.id));
    // Questions the student wrote on the phone travel with the backup.
    const persoAdded = [];
    (Array.isArray(data.perso) ? data.perso : []).forEach((q) => {
      if (q && q.perso === true && Number.isInteger(q.id) && q.id >= PERSO_FIRST_ID && !known.has(q.id) && isText(q.theme) && isText(q.question) && q.variantes && typeof q.variantes === "object") {
        persoAdded.push(q); known.add(q.id);
      }
    });
    const progress = Object.assign({}, bank.progress);
    const restored = [];
    const ignored = [];
    Object.keys(data.progress).forEach((key) => {
      const id = Number(key);
      const entry = data.progress[key];
      if (!Number.isInteger(id) || !entry || typeof entry !== "object") return;
      if (!known.has(id)) { ignored.push(id); return; }
      const box = Number.isInteger(entry.boite) && entry.boite >= 1 && entry.boite <= BOX_COUNT ? entry.boite : 1;
      const clean = Object.assign(newProgress(id, now || new Date()), {
        boite: box,
        prochaine_revue: typeof entry.prochaine_revue === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.prochaine_revue) ? entry.prochaine_revue : toDateString(now || new Date()),
        nb_reussites: Number(entry.nb_reussites) || 0, nb_echecs: Number(entry.nb_echecs) || 0, nb_partielles: Number(entry.nb_partielles) || 0,
        acquise: entry.acquise === true, derniere_reponse: typeof entry.derniere_reponse === "string" ? entry.derniere_reponse : null,
        dernier_resultat: ["correct", "partial", "wrong"].includes(entry.dernier_resultat) ? entry.dernier_resultat : null
      });
      progress[id] = clean;
      restored.push(id);
    });
    return { ok: true, errors: [], restored, ignored, persoAdded, progress, settings: normalizeSettings(data.settings), exportedAt: data.exportedAt || null, quiz: data.quiz || null };
  }

  /** Removes questions (and their progress) after the user confirmed. */
  function removeQuestions(bank, ids) {
    const drop = new Set(ids);
    const progress = Object.assign({}, bank.progress);
    ids.forEach((id) => { delete progress[id]; });
    return { questions: bank.questions.filter((q) => !drop.has(q.id)), progress };
  }

  /* ------------------------------------------------------------------ */
  /* Choosing the next question                                          */
  /* ------------------------------------------------------------------ */

  // Questions imported without a department: some themes obviously belong to a big subject.
  const THEME_DOMAIN = { "Squelette": "Anatomie", "Épaule": "Anatomie", "Articulations": "Anatomie", "Membre inférieur": "Anatomie", "Membre supérieur": "Anatomie" };
  const domainOf = (question) => question.domaine || THEME_DOMAIN[question.theme] || "Autre";

  function inScope(question, theme, domaine) {
    return (!theme || question.theme === theme) && (!domaine || domainOf(question) === domaine);
  }

  /** How many answers were given today (derniere_reponse is the last one per question). */
  function answeredToday(progressMap, now) {
    const today = toDateString(now);
    return Object.values(progressMap).filter((p) => p.derniere_reponse && toDateString(new Date(p.derniere_reponse)) === today).length;
  }

  /** Is this question due? (answered before, not acquired, date reached). */
  function isDue(progress, today) {
    return !!progress && !isNew(progress) && !progress.acquise && progress.prochaine_revue <= today;
  }

  function dueQuestions(bank, now, theme, domaine) {
    const today = toDateString(now);
    return bank.questions
      .filter((q) => inScope(q, theme, domaine) && isDue(bank.progress[q.id], today))
      .sort((a, b) => {
        const pa = bank.progress[a.id];
        const pb = bank.progress[b.id];
        return pa.prochaine_revue.localeCompare(pb.prochaine_revue) || pa.boite - pb.boite || a.id - b.id;
      });
  }

  function newQuestions(bank, theme, domaine) {
    return bank.questions.filter((q) => inScope(q, theme, domaine) && isNew(bank.progress[q.id]));
  }

  /** Random element of a list (`random` returns a number in [0, 1)). */
  function sample(list, random) {
    return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  }

  /**
   * Picks the next question at random, to switch quickly between boxes and subjects.
   * Due questions come first; when none is due, the new ones (a new question counts as box 1). Draw: a box at random among
   * those present, then a subject at random inside that box (not the subject just seen when another
   * one is available), then a question at random. With a subject chosen by the student, the same
   * draw is made inside that subject. If nothing is due or new, a free review in advance is drawn
   * the same way (acquired questions last).
   * Returns { question, kind: "due" | "new" | "early" | null, limitReached: false }.
   * The daily number is a goal, never a stop: `limitReached` is always false.
   * Options: theme, excludeIds, lastTheme (subject just seen), random (for tests), now.
   */
  function pickNext(bank, options) {
    const opts = Object.assign({ now: new Date(), theme: null, domaine: null, excludeIds: [], lastTheme: null, random: Math.random, settings: null }, options);
    const exclude = new Set(opts.excludeIds);
    const today = toDateString(opts.now);

    function draw(pool) {
      if (!pool.length) return null;
      const boxes = Array.from(new Set(pool.map((item) => item.box))).sort((x, y) => x - y);
      const box = sample(boxes, opts.random);
      const inBox = pool.filter((item) => item.box === box);
      let themes = Array.from(new Set(inBox.map((item) => item.question.theme))).sort((x, y) => x.localeCompare(y, "fr"));
      if (themes.length > 1 && opts.lastTheme) themes = themes.filter((t) => t !== opts.lastTheme);
      const theme = sample(themes, opts.random);
      return sample(inBox.filter((item) => item.question.theme === theme).sort((x, y) => x.question.id - y.question.id), opts.random);
    }

    const config = normalizeSettings(opts.settings);
    const recentLimit = config.recentesJours;
    // "Recent" = added lately, or first answered lately, and not yet well known (box 1-3, not acquired).
    const isRecent = (q, progress) => {
      if (progress && (progress.acquise || progress.boite > 3)) return false;
      const dates = [q.ajoute_le, progress && progress.premiere_vue].filter(Boolean);
      return dates.some((day) => diffDays(day, today) >= 0 && diffDays(day, today) < recentLimit);
    };

    const recentPool = [], olderPool = [];
    bank.questions.forEach((q) => {
      if (!inScope(q, opts.theme, opts.domaine) || exclude.has(q.id)) return;
      const progress = bank.progress[q.id];
      let item = null;
      if (isNew(progress)) item = { question: q, kind: "new", box: 1 };
      else if (isDue(progress, today)) item = { question: q, kind: "due", box: progress.boite };
      if (!item) return;
      (isRecent(q, progress) ? recentPool : olderPool).push(item);
    });
    // Mix: part of the draws (default 80 %) come from recent material, the rest from older questions.
    // Inside a lane, due questions come before brand-new ones. If a lane is empty, the other one is used.
    const lane = (items) => { const dueOnly = items.filter((item) => item.kind === "due"); return dueOnly.length ? dueOnly : items; };
    const wantRecent = opts.random() < config.partRecentes;
    const order = wantRecent ? [recentPool, olderPool] : [olderPool, recentPool];
    const firstLane = order.find((items) => items.length);
    const chosen = firstLane ? draw(lane(firstLane)) : null;
    if (chosen) return { question: chosen.question, kind: chosen.kind, recent: firstLane === recentPool, limitReached: false };

    const early = [];
    bank.questions.forEach((q) => {
      const progress = bank.progress[q.id];
      if (!inScope(q, opts.theme, opts.domaine) || exclude.has(q.id) || !progress || isNew(progress)) return;
      early.push({ question: q, kind: "early", box: progress.boite, acquise: !!progress.acquise });
    });
    const notAcquired = early.filter((item) => !item.acquise);
    const free = draw(notAcquired.length ? notAcquired : early);
    if (free) return { question: free.question, kind: "early", limitReached: false };
    return { question: null, kind: null, limitReached: false };
  }

  /* ------------------------------------------------------------------ */
  /* Departments, error session, jury mode, own questions                */
  /* ------------------------------------------------------------------ */

  const PERSO_FIRST_ID = 100000;
  const EXTRA_SUBJECTS = ["Anatomie", "Physiologie"]; // shown in the subject list even when empty
  const JURY_DEPARTMENTS = ["Neuropsychiatrie", "Pédiatrie", "Gynéco-obstétrique", "Chirurgie", "Médecine interne", "Sémiologie", "Pharmacologie"];
  const DEFAULT_OBJECTIFS = { "Pharmacologie": 100, "Anatomie": 100, "Physiologie": 100 }; // branche d'appoint : cible plus modeste que les jurys

  /** Per department: questions written, seen at least once, mastered (box 4-5 or acquired), due today. */
  function domainStats(bank, now, settings) {
    const config = normalizeSettings(settings);
    const today = toDateString(now);
    const map = new Map();
    JURY_DEPARTMENTS.concat(EXTRA_SUBJECTS).forEach((name) => map.set(name, { domaine: name, total: 0, seen: 0, mastered: 0, due: 0, objectif: config.objectifs[name] || DEFAULT_OBJECTIFS[name] || config.objectifParDomaine }));
    bank.questions.forEach((q) => {
      const name = domainOf(q);
      if (!map.has(name)) map.set(name, { domaine: name, total: 0, seen: 0, mastered: 0, due: 0, objectif: config.objectifs[name] || DEFAULT_OBJECTIFS[name] || config.objectifParDomaine });
      const entry = map.get(name);
      const p = bank.progress[q.id];
      entry.total += 1;
      if (p && !isNew(p)) {
        entry.seen += 1;
        if (p.acquise || p.boite >= 4) entry.mastered += 1;
        if (isDue(p, today)) entry.due += 1;
      }
    });
    return Array.from(map.values());
  }

  /** Questions missed or hesitated on today (last result wrong or partial), most recent first. */
  function errorsToday(bank, now) {
    const today = toDateString(now);
    return bank.questions.filter((q) => {
      const p = bank.progress[q.id];
      if (!p || !p.derniere_reponse || toDateString(new Date(p.derniere_reponse)) !== today) return false;
      if (p.dernier_resultat) return p.dernier_resultat === "wrong" || p.dernier_resultat === "partial";
      return p.boite === 1 && p.nb_echecs > 0;
    }).sort((a, b) => bank.progress[b.id].derniere_reponse.localeCompare(bank.progress[a.id].derniere_reponse));
  }

  /** Mock oral: `count` ids from a department (or everything), shuffled, subjects alternating. */
  function juryPick(bank, domaine, count, random) {
    const rnd = random || Math.random;
    const groups = new Map();
    bank.questions.filter((q) => !domaine || domainOf(q) === domaine).forEach((q) => {
      if (!groups.has(q.theme)) groups.set(q.theme, []);
      groups.get(q.theme).push(q.id);
    });
    const shuffle = (list) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
    const queues = shuffle(Array.from(groups.values()).map((ids) => shuffle(ids.slice())));
    const picked = [];
    while (picked.length < count && queues.some((queue) => queue.length)) {
      shuffle(queues).forEach((queue) => { if (queue.length && picked.length < count) picked.push(queue.shift()); });
    }
    return picked;
  }

  /** Builds a question written by the student (same shape as a card of quiz.json, flagged `perso`). */
  function makePersoQuestion(input) {
    const text = (value) => String(value || "").trim();
    const errors = [];
    if (!text(input.question)) errors.push("La question est vide.");
    if (!text(input.reponse)) errors.push("La réponse est vide.");
    if (!text(input.theme)) errors.push("Le thème est vide.");
    if (!text(input.domaine)) errors.push("Le département est vide.");
    if (!Number.isInteger(input.id) || input.id < PERSO_FIRST_ID) errors.push("Identifiant invalide.");
    if (errors.length) return { ok: false, errors };
    const given = Array.isArray(input.motsCles) ? input.motsCles.map((w) => text(w)).filter((w) => normalizeText(w) && w.length <= 60) : [];
    const keywords = given.length ? Array.from(new Set(given)).slice(0, 6)
      : Array.from(new Set(normalizeText(input.reponse).split(" ").filter((w) => w.length >= 6 && !STOP_WORDS.has(w)))).slice(0, 4);
    const card = {
      id: input.id, domaine: text(input.domaine), sous_theme: text(input.theme), difficulte: 2, source: "Mes questions",
      explication: text(input.explication), ajoute_le: toDateString(input.now || new Date()),
      libre: { question: text(input.question), reponse_modele: text(input.reponse),
        points_cles: keywords.length ? [{ idee: text(input.reponse).slice(0, 120), mots_cles: keywords }] : [] }
    };
    const check = validateQuizFile({ quiz: "perso", version: 1, theme: text(input.domaine), cartes: [card] });
    if (!check.ok) return { ok: false, errors: check.errors };
    return { ok: true, question: Object.assign(check.quiz.questions[0], { perso: true }) };
  }

  /** Questions written on the phone, as cards ready to be merged into the base file (see tools/importer-questions-perso.py). */
  function exportPerso(bank, now) {
    return {
      medics: "questions-perso", format: 1, exportedAt: (now || new Date()).toISOString(),
      cartes: bank.questions.filter((q) => q.perso && q.variantes && q.variantes.libre).map((q) => ({
        perso_id: q.id, domaine: domainOf(q), sous_theme: q.theme, difficulte: q.difficulte || 2, source: "Mes questions",
        explication: q.explication || "", ajoute_le: q.ajoute_le || undefined, libre: q.variantes.libre
      }))
    };
  }

  /**
   * After the author merged written-on-the-phone questions into quiz.json: { "100000": 140 } moves the
   * progress of the own question 100000 to the official question 140 and removes the own copy.
   */
  function migratePerso(bank, map) {
    const questions = bank.questions.slice();
    const progress = Object.assign({}, bank.progress);
    const moved = [];
    Object.keys(map || {}).forEach((key) => {
      const oldId = Number(key);
      const newId = Number(map[key]);
      const index = questions.findIndex((q) => q.id === oldId && q.perso);
      if (index < 0 || !questions.some((q) => q.id === newId)) return;
      const before = progress[oldId];
      if (before && !isNew(before) && isNew(progress[newId])) progress[newId] = Object.assign({}, before, { id: newId });
      questions.splice(index, 1);
      delete progress[oldId];
      moved.push(oldId);
    });
    return { questions, progress, moved };
  }

  /* ------------------------------------------------------------------ */
  /* Statistics                                                          */
  /* ------------------------------------------------------------------ */

  function themesOf(bank, domaine) {
    return Array.from(new Set(bank.questions.filter((q) => !domaine || domainOf(q) === domaine).map((q) => q.theme))).sort((a, b) => a.localeCompare(b, "fr"));
  }

  function computeStats(bank, now, theme, domaine) {
    const scope = bank.questions.filter((q) => inScope(q, theme, domaine));
    const boxes = [0, 0, 0, 0, 0];
    let acquired = 0;
    let fresh = 0;
    let successes = 0;
    let failures = 0;
    let partials = 0;
    scope.forEach((q) => {
      const p = bank.progress[q.id];
      if (!p) return;
      successes += p.nb_reussites;
      failures += p.nb_echecs;
      partials += p.nb_partielles || 0;
      if (p.acquise) acquired += 1;
      else if (isNew(p)) fresh += 1;
      else boxes[p.boite - 1] += 1;
    });
    const attempts = successes + failures + partials;
    return {
      total: scope.length,
      boxes,
      acquired,
      fresh,
      due: dueQuestions(bank, now, theme, domaine).length,
      successes, failures, partials,
      successRate: attempts ? Math.round((100 * successes) / attempts) : null
    };
  }

  /* ------------------------------------------------------------------ */
  /* Grading (replaceable)                                               */
  /* ------------------------------------------------------------------ */

  /**
   * A corrector turns what the student did into a result.
   *   grade(question, answer) -> { result, detail }
   * The UI only talks to this interface: a keyword or AI corrector can be registered
   * later (QuizEngine.correctors.mots_cles, .ia, ...) without touching the screens.
   */
  const correctors = {
    /** QCM: exact index. */
    qcm: {
      id: "qcm",
      grade(question, answer) {
        return { result: answer.choix === question.reponse ? "correct" : "wrong", detail: null };
      }
    },
    /** Open question: the student judges himself after reading the model answer. */
    autoEvaluation: {
      id: "auto-evaluation",
      needsSelfJudgement: true,
      grade(question, answer) {
        const map = { savais: "correct", partiel: "partial", ignorais: "wrong" };
        const result = map[answer.autoEvaluation];
        if (!result) throw new Error("Auto-évaluation manquante.");
        return { result, detail: null };
      }
    }
  };

  function normalizeText(text) {
    return String(text || "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }

  /* ---- Tolerant matching of typed answers (keywords, fill-in-the-blank) ----
   * Accents/case/punctuation ignored, articles and small words dropped, plurals and feminine forms
   * folded, one typo tolerated on words of 5+ letters, word order free, and a short list of medical
   * synonyms/abbreviations. Never two typos (hypo-/hyper- must stay different), numbers must match exactly. */
  const STOP_WORDS = new Set(("le la les l un une des de du d et ou a au aux en dans sur sous pour par avec sans est sont etre ete ce cet cette ces se sa son ses leur leurs qui que qu quoi on il elle ils elles y s c n m t j se ne pas plus").split(" "));
  // Groups of equivalent expressions (already without accents). Any member matches any other.
  const SYNONYM_GROUPS = [
    ["hta", "hypertension arterielle", "hypertension"],
    ["oap", "oedeme aigu du poumon", "oedeme pulmonaire aigu"],
    ["avc", "accident vasculaire cerebral", "attaque cerebrale"],
    ["ait", "accident ischemique transitoire"],
    ["irc", "insuffisance renale chronique"],
    ["ira", "insuffisance renale aigue"],
    ["ic", "insuffisance cardiaque"],
    ["ecg", "electrocardiogramme", "electrocardiographie"],
    ["tdm", "scanner", "tomodensitometrie", "tomodensitometrique", "ct scan"],
    ["irm", "imagerie par resonance magnetique", "imagerie a resonance magnetique"],
    ["pl", "ponction lombaire"],
    ["nfs", "numeration formule sanguine", "hemogramme", "numeration sanguine"],
    ["crp", "proteine c reactive"],
    ["vs", "vitesse de sedimentation"],
    ["ras", "rien a signaler"],
    ["tb", "tuberculose"],
    ["vih", "hiv"],
    ["sida", "syndrome d immunodeficience acquise"],
    ["dt2", "diabete de type 2", "diabete type 2", "diabete non insulinodependant"],
    ["dt1", "diabete de type 1", "diabete type 1", "diabete insulinodependant"],
    ["ep", "embolie pulmonaire"],
    ["tvp", "thrombose veineuse profonde", "phlebite"],
    ["idm", "infarctus du myocarde", "infarctus myocardique"],
    ["sca", "syndrome coronarien aigu"],
    ["bpco", "bronchopneumopathie chronique obstructive"],
    ["rgo", "reflux gastro oesophagien"],
    ["hbp", "hypertrophie benigne de la prostate", "adenome de la prostate"],
    ["iu", "infection urinaire"],
    ["sn", "syndrome nephrotique"],
    ["gn", "glomerulonephrite"],
    ["fievre", "hyperthermie", "temperature elevee"],
    ["cephalee", "mal de tete", "maux de tete"],
    ["dyspnee", "essoufflement", "difficulte respiratoire", "gene respiratoire"],
    ["oedeme", "gonflement"],
    ["pa", "pression arterielle", "tension arterielle", "ta"],
    ["fc", "frequence cardiaque", "pouls"],
    ["fr", "frequence respiratoire"],
    ["sao2", "saturation en oxygene", "saturation", "spo2"],
    ["hemorragie", "saignement"],
    ["antibiotique", "antibiotherapie", "atb"],
    ["anti inflammatoire", "ains", "aine"]
  ];
  const SYNONYM_INDEX = (() => {
    const map = new Map();
    SYNONYM_GROUPS.forEach((group, g) => group.forEach((member) => { if (!map.has(member)) map.set(member, []); map.get(member).push(g); }));
    return map;
  })();

  function stemWord(word) {
    let w = word;
    if (w.length > 3 && /(s|x)$/.test(w)) w = w.slice(0, -1);
    if (w.length > 4 && /e$/.test(w)) w = w.slice(0, -1);
    return w;
  }

  /** Significant words of a text: normalized, stop words removed, stemmed. */
  function significantWords(text) {
    const words = normalizeText(text).split(" ").filter(Boolean);
    const kept = words.filter((w) => !STOP_WORDS.has(w));
    return (kept.length ? kept : words).map((w) => stemWord(w.replace(/oe/g, "e")));
  }

  function wordsMatch(wanted, given) {
    if (wanted === given) return true;
    if (/[0-9]/.test(wanted) || /[0-9]/.test(given)) return false;
    const shorter = Math.min(wanted.length, given.length);
    if (shorter >= 5 && (wanted.startsWith(given) || given.startsWith(wanted))) return true; // albumin / albuminurie, diabete / diabetique
    if (shorter >= 7) {
      let common = 0;
      while (common < shorter && wanted[common] === given[common]) common += 1;
      if (common >= 6 && common >= 0.8 * shorter) return true; // insuffisance / insuffisant
    }
    return wanted.length >= 5 && given.length >= 5 && Math.abs(wanted.length - given.length) <= 1 && distance(wanted, given) <= 1;
  }

  /** Does the student's text contain this phrase (all its significant words, any order, typos tolerated)? */
  function phraseInWords(givenWords, phrase, ratio) {
    const wanted = significantWords(phrase);
    if (!wanted.length) return false;
    const need = ratio ? Math.ceil(wanted.length * ratio) : wanted.length <= 2 ? wanted.length : Math.ceil(wanted.length * 0.7);
    const found = wanted.filter((w) => givenWords.some((g) => wordsMatch(w, g))).length;
    return found >= need;
  }

  function variantsOf(phrase) {
    const key = normalizeText(phrase);
    const list = [phrase];
    (SYNONYM_INDEX.get(key) || []).forEach((g) => SYNONYM_GROUPS[g].forEach((member) => { if (!list.includes(member)) list.push(member); }));
    return list;
  }

  /** True if `text` expresses `keyword` (or one of its known synonyms / abbreviations). */
  function keywordMatches(text, keyword, ratio) {
    const given = significantWords(text);
    if (!given.length) return false;
    // « hypo-albuminémie » typed with a hyphen or a space: also try two neighbouring words glued together.
    const base = given.length;
    for (let i = 0; i + 1 < base; i++) given.push(given[i] + given[i + 1]);
    return variantsOf(keyword).some((variant) => phraseInWords(given, variant, ratio));
  }

  /**
   * Optional helper (not the default grader): which key points of an open question
   * appear in the student's text. The UI may show it as a hint next to the self-assessment.
   */
  function detectKeyPoints(question, text) {
    return (question.points_cles || []).map((point) => {
      const words = (point.mots_cles || []).filter((w) => normalizeText(w));
      // No keyword given: compare with the idea itself (60 % of its significant words is enough).
      const found = words.length
        ? words.some((word) => keywordMatches(text, word))
        : keywordMatches(text, point.idee || "", 0.6);
      return { idee: point.idee, trouve: Boolean(found) };
    });
  }

  /* ------------------------------------------------------------------ */
  /* Reminders                                                           */
  /* ------------------------------------------------------------------ */

  const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

  /**
   * Decides whether a reminder should be shown now.
   * snapshot = { dueCount, newCount, lastAnswerAt (ISO | null), notified: { date, slots: ["08:00"] } }
   * A reminder fires for a slot when now is inside [slot, slot + window), once per slot and per day,
   * only if something is waiting, and not right after an answer.
   */
  function shouldNotify(now, settings, snapshot) {
    const config = normalizeSettings(settings);
    if (!config.notifications.actif) return { notify: false, reason: "desactive" };
    if (!snapshot || snapshot.dueCount + snapshot.newCount <= 0) return { notify: false, reason: "rien-a-reviser" };
    if (snapshot.lastAnswerAt) {
      const sinceMin = (now.getTime() - new Date(snapshot.lastAnswerAt).getTime()) / 60000;
      if (sinceMin >= 0 && sinceMin < config.silenceApresReponseMin) return { notify: false, reason: "reponse-recente" };
    }
    const today = toDateString(now);
    const done = snapshot.notified && snapshot.notified.date === today ? snapshot.notified.slots : [];
    const minutes = now.getHours() * 60 + now.getMinutes();
    // Latest slot first, so a late check shows one reminder and skips the older ones.
    const slot = config.notifications.heures.slice().sort().reverse().find((time) => {
      const start = minutesOf(time);
      return minutes >= start && minutes < start + config.fenetreRappelMin;
    });
    if (!slot) return { notify: false, reason: "hors-creneau" };
    if (done.includes(slot)) return { notify: false, reason: "deja-envoye" };
    return { notify: true, slot, reason: "ok" };
  }

  /**
   * Compact picture of the bank that a background worker can store and read without the
   * whole bank: for each active question, its next due date (null = never answered) and its text.
   */
  function buildReminderItems(bank) {
    return bank.questions
      .filter((q) => bank.progress[q.id] && !bank.progress[q.id].acquise)
      .map((q) => {
        const p = bank.progress[q.id];
        const text = q.question.length > 140 ? q.question.slice(0, 137) + "…" : q.question;
        return { id: q.id, due: isNew(p) ? null : p.prochaine_revue, q: text };
      });
  }

  /** What is waiting at `now`, and which question a reminder should show. */
  function summarizeReminderItems(items, now) {
    const today = toDateString(now);
    const due = items.filter((item) => item.due !== null && item.due <= today)
      .sort((a, b) => a.due.localeCompare(b.due) || a.id - b.id);
    const fresh = items.filter((item) => item.due === null);
    return { dueCount: due.length, newCount: fresh.length, next: due[0] || fresh[0] || null };
  }

  return {
    BOX_COUNT, DEFAULT_SETTINGS, correctors,
    toDateString, addDays, diffDays,
    normalizeSettings, validateQuizFile, resolveView, variantView, buildEdit, applyEdits, suggestSelfAssessment, MIX, gradeFill, gradeAssociation, VARIANT_ORDER,
    newProgress, applyAnswer, isNew, isDue,
    mergeQuiz, removeQuestions, buildBackup, parseBackup,
    answeredToday, agenda, scheduleDate, domainStats, errorsToday, juryPick, makePersoQuestion, exportPerso, migratePerso, PERSO_FIRST_ID, JURY_DEPARTMENTS, EXTRA_SUBJECTS, domainOf, dueQuestions, newQuestions, pickNext,
    themesOf, computeStats, detectKeyPoints, keywordMatches, normalizeText, shouldNotify, buildReminderItems, summarizeReminderItems
  };
});
