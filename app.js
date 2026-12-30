"use strict";

/*
 * MEDIC'S – clinical case simulator engine.
 * All logic and state is in English. All text shown to the student comes
 * from French JSON files:
 *   - data/interface.json  : texts shared by every case (buttons, messages)
 *   - data/cas-*.json      : one file per clinical case (see GUIDE-NOUVEAU-CAS.md)
 */

const INDEX_URL = "data/cas-index.json";
const INTERFACE_URL = "data/interface.json";
const STORAGE_PREFIX = "cas-zero-best-score:";
const MAX_SCORE = 100;
const APP_VERSION = "v66";
const ANAMNESIS_KEY_COST = 2;   // per essential question never asked
const ANAMNESIS_KEY_CAP = 12;
const ANAMNESIS_COMM_COST = 1;
const ANAMNESIS_OTHER_CAP = 5;  // per communication step skipped (greeting, introduction, empathy, summary)
const DEFAULT_HINT_PENALTY = 2;
const DEFAULT_DIAGNOSIS_ATTEMPTS = 3;
const FUZZY_MIN_LENGTH = 6;
const TYPING_BASE_MS = 450;
const TYPING_MS_PER_CHAR = 7;
const TYPING_MAX_MS = 1600;
const LOAD_ERROR_FALLBACK = "Impossible de charger le cas clinique. Ouvrez l'application depuis un serveur web (Vercel ou npx serve).";

const STEP_KEYS = [
  "etape1_anamnese",
  "etape2_examen_physique",
  "etape4_diagnostic",
  "etape5_traitement",
  "etape6_debriefing"
];

function createRun() {
  return {
    events: [],            // score changes: { step, label, delta }
    anamnesis: null,       // history-taking session (items, questions, communication)
    exam: null,            // physical exam session (maneuvers performed)
    workup: null,          // paraclinical session (exams requested, blocked, useless)
    missedDiagnoses: [],   // diagnoses revealed instead of found
    diagnosisDetail: {},   // expected diagnosis name -> {typed:[…], precise:bool}
    diagnoses: [],         // lines written by the student: "text (status)"
    treatments: [],        // treatment answers written by the student
    urgences: null,        // emergency kit: timer, problems seen, gestures, journal
    doses: [],             // dose choices (treatment step and emergency kit)
    iaDebrief: null        // cached AI analysis
  };
}

const state = {
  index: null,    // list of available cases
  entry: null,    // index entry of the open case
  caseData: null, // clinical case JSON
  ui: null,       // interface JSON used now (adapted to the open case)
  uiBase: null,   // shared interface JSON as loaded
  score: 0,
  stepIndex: -1,
  bestScore: 0,
  run: createRun()
};

/* ------------------------------------------------------------------ */
/* Progress saving (resume a case) and learning mode                   */
/* ------------------------------------------------------------------ */

const SAVE_KEY = "medics:case-save:v1";
const LEARN_KEY = "medics:learn";
const SAVE_MAX_AGE_MS = 2 * 60 * 60 * 1000;

function storeGet(key) {
  try { return localStorage.getItem(key); } catch (error) { return null; }
}
function storeSet(key, value) {
  try { localStorage.setItem(key, value); } catch (error) { /* private mode */ }
}
function storeRemove(key) {
  try { localStorage.removeItem(key); } catch (error) { /* private mode */ }
}

function learningOn() { return storeGet(LEARN_KEY) === "1"; }
function setLearning(on) { storeSet(LEARN_KEY, on ? "1" : "0"); }

/** The parts of a run that can be stored (plain data only). */
function serializeRun() {
  const run = state.run;
  const copy = {
    events: run.events,
    missedDiagnoses: run.missedDiagnoses,
    diagnoses: run.diagnoses,
    diagnosisDetail: run.diagnosisDetail,
    treatments: run.treatments,
    anamnesis: null,
    exam: run.exam,
    workup: run.workup,
    urgences: run.urgences,
    doses: run.doses
  };
  if (run.anamnesis) {
    const a = run.anamnesis;
    copy.anamnesis = {
      items: a.items,
      questions: a.questions,
      communication: a.communication,
      greeted: a.greeted,
      variant: a.variant,
      log: a.log,
      lastId: a.context && a.context.last ? a.context.last.id : null
    };
  }
  return JSON.parse(JSON.stringify(copy));
}

function restoreRun(data) {
  const run = createRun();
  run.events = data.events || [];
  run.missedDiagnoses = data.missedDiagnoses || [];
  run.diagnoses = data.diagnoses || [];
  run.diagnosisDetail = data.diagnosisDetail || {};
  run.treatments = data.treatments || [];
  run.exam = data.exam || null;
  run.workup = data.workup || null;
  run.urgences = data.urgences || null;
  run.doses = data.doses || [];
  if (data.anamnesis) {
    const a = data.anamnesis;
    const byId = {};
    a.items.forEach((item) => { byId[item.id] = item; });
    run.anamnesis = {
      items: a.items,
      questions: a.questions || [],
      communication: a.communication,
      greeted: a.greeted,
      variant: a.variant || 0,
      byId,
      context: { last: a.lastId ? byId[a.lastId] || null : null },
      log: a.log || []
    };
  }
  return run;
}

/** Monitor values (what treatments and worsening did), so a resumed case keeps the patient's state. */
function serializeVitals() {
  const out = {};
  Object.keys(monitor.vitals || {}).forEach((key) => { out[key] = monitor.vitals[key].base.slice(); });
  return out;
}

/** Calls a method of the emergency kit module when it is loaded. */
function urgencesCall(method) {
  if (typeof Urgences !== "undefined" && Urgences && typeof Urgences[method] === "function") Urgences[method]();
}

/** Saves the case at the start of a step, so it can be resumed from there. */
function saveProgress() {
  if (!state.caseData || !state.entry || state.stepIndex < 1 || state.stepIndex >= STEP_KEYS.length - 1) return;
  try {
    storeSet(SAVE_KEY, JSON.stringify({
      v: 1,
      id: state.entry.id,
      titre: state.entry.titre,
      stepIndex: state.stepIndex,
      score: state.score,
      savedAt: Date.now(),
      vitals: serializeVitals(),
      run: serializeRun()
    }));
  } catch (error) { /* too large or blocked: skip */ }
}

function readSave() {
  const raw = storeGet(SAVE_KEY);
  if (!raw) return null;
  try {
    const save = JSON.parse(raw);
    if (!save || save.v !== 1 || !save.run || typeof save.stepIndex !== "number") return null;
    if (!state.index || !state.index.cas.some((entry) => entry.id === save.id)) return null;
    // A case left for more than 2 hours is no longer offered (it would only crowd the screen).
    if (!save.savedAt || Date.now() - save.savedAt > SAVE_MAX_AGE_MS) { clearSave(); return null; }
    return save;
  } catch (error) { return null; }
}

function clearSave() { storeRemove(SAVE_KEY); }

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function $(selector) {
  return document.querySelector(selector);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Replace {name} placeholders in a French template. */
function formatText(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (match, key) => (
    values && values[key] !== undefined ? values[key] : match
  ));
}

/** Lowercase, strip accents/punctuation so "Céphalées" matches "cepha". */
function normalize(text) {
  return String(text)
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function editDistance(a, b) {
  const previous = [];
  for (let j = 0; j <= b.length; j += 1) previous[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + cost);
      diagonal = above;
    }
  }
  return previous[b.length];
}

/**
 * Position of a keyword inside normalized text, or -1.
 * - Short keywords (<= 3 chars, e.g. "pl", "ge") must match a whole word,
 *   so "pl" does not match "plasmodium". A leading "=" forces a whole-word
 *   match for longer keywords too ("=ains" does not match "certains").
 * - Longer single-word keywords tolerate small typos (1 letter, or 2 when
 *   the keyword has 10+ letters).
 */
function findKeyword(normalizedText, keyword) {
  const wholeWord = String(keyword).charAt(0) === "=";
  const key = normalize(wholeWord ? String(keyword).slice(1) : keyword);
  if (!key) return -1;
  if (wholeWord || key.length <= 3) {
    const match = new RegExp("(^| )" + key + "( |$)").exec(normalizedText);
    return match ? match.index + match[1].length : -1;
  }
  const exact = normalizedText.indexOf(key);
  if (exact !== -1) return exact;
  if (key.length >= FUZZY_MIN_LENGTH && key.indexOf(" ") === -1) {
    const maxDistance = key.length >= 10 ? 2 : 1;
    let offset = 0;
    const tokens = normalizedText.split(" ");
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (Math.abs(token.length - key.length) <= maxDistance && editDistance(token, key) <= maxDistance) {
        return offset;
      }
      offset += token.length + 1;
    }
  }
  return -1;
}

function hasKeyword(text, keywords) {
  const normalized = normalize(text);
  return keywords.some((keyword) => findKeyword(normalized, keyword) !== -1);
}

/** True if a negation ("pas de", "sans", "éviter"...) comes right before the keyword. */
function isNegated(normalizedText, index) {
  const before = normalizedText.slice(Math.max(0, index - 30), index);
  return /(^| )(pas|sans|eviter|jamais|non|interdit|contre indique)( |$)/.test(before);
}

/** Fatal keyword present and not negated. */
function containsFatalKeyword(text, keywords) {
  const normalized = normalize(text);
  return keywords.some((keyword) => {
    const index = findKeyword(normalized, keyword);
    return index !== -1 && !isNegated(normalized, index);
  });
}

function getRule(name, fallback) {
  const rules = state.caseData.regles || {};
  return rules[name] !== undefined ? rules[name] : fallback;
}

/* ------------------------------------------------------------------ */
/* Anamnesis engine (pure functions, no DOM: easy to test)            */
/* ------------------------------------------------------------------ */

const MAX_ANSWERS_PER_QUESTION = 3;
const OPEN_QUESTION_REVEAL_COUNT = 2;

/**
 * Build the history-taking items of a case:
 * - standard questions (data/interface.json), answered by the case or, when the
 *   case says nothing, by a normal default answer;
 * - questions specific to the case (defined in the case file).
 * Items are sorted by rubric, then sub-rubric.
 */
function buildAnamnesisItems(step, config) {
  const standard = config.questionsStandard || {};
  const provided = {};
  (step.elements || []).forEach((element) => { provided[element.id] = element; });
  const items = [];

  function addItem(id, base, element, isStandard) {
    const answer = element.reponse !== undefined ? element.reponse : base.defaut;
    if (!answer) return; // no answer defined: the question does not exist in this case
    items.push({
      id,
      rubrique: element.rubrique || base.rubrique,
      sousRubrique: element.sousRubrique !== undefined ? element.sousRubrique : (base.sousRubrique || null),
      libelle: element.libelle || base.libelle || id,
      questionExemple: element.questionExemple || base.questionExemple || "",
      pourquoi: element.pourquoi || base.pourquoi || "",
      keywords: (base.motsCles || []).concat(element.motsCles || []),
      exclusions: (base.exclusions || []).concat(element.exclusions || []),
      patterns: (base.patterns || []).concat(element.patterns || []),
      phrases: (base.phrases || []).concat(element.phrases || []),
      reponse: answer,
      fromDefault: element.reponse === undefined,
      note: element.note || base.noteDefaut || answer,
      pertinence: element.pertinence || (isStandard ? "systematique" : "utile"),
      inclut: element.inclut || [],
      avecReponse: element.avecReponse || [],
      aValider: Boolean(element.aValider),
      standard: isStandard,
      revealed: false,
      question: null
    });
  }

  Object.keys(standard).forEach((id) => addItem(id, standard[id], provided[id] || {}, true));
  (step.elements || []).forEach((element) => {
    if (!standard[element.id]) addItem(element.id, {}, element, false);
  });

  const rubriques = config.rubriques || [];
  function rank(item) {
    const r = rubriques.findIndex((rubrique) => rubrique.id === item.rubrique);
    const subs = r >= 0 ? (rubriques[r].sousRubriques || []) : [];
    const s = subs.findIndex((sub) => sub.id === item.sousRubrique);
    return (r < 0 ? 99 : r) * 100 + (s < 0 ? 0 : s);
  }
  items.forEach((item, index) => { item.position = index; });
  items.sort((a, b) => (rank(a) - rank(b)) || (a.position - b.position));
  return items;
}

/**
 * Items whose keywords appear in the student's question.
 * An item is skipped when one of its "exclusions" also appears (e.g. a question
 * about family history must not trigger the personal history answer).
 */
function matchAnamnesisItems(items, text) {
  const normalized = normalize(text);
  const found = (keyword) => findKeyword(normalized, keyword) !== -1;
  return items.filter((item) => item.keywords.some(found) && !(item.exclusions || []).some(found));
}

/* ---- Understanding of free questions, v2 ----------------------------------------------------
 * Each item gets a score: keywords (2 points each, 3 hits max), question patterns (3 points each,
 * regular expressions on the normalized text) and similarity with example phrases (up to 4 points).
 * The best items answer; a weak match asks "did you mean...?"; no match gives a useful hint.
 * Everything is pure (no DOM) so it is tested by tools/test-anamnese-phrases.js. */

const ANSWER_MIN_SCORE = 2;     // below: not an answer
const CLARIFY_MIN_SCORE = 0.9;  // between this and ANSWER_MIN_SCORE: "did you mean?"
const ANSWER_RATIO = 0.4;       // other items answer too when they reach 40 % of the best score
const STOPWORDS = new Set(("le la les l un une des de du d et ou a au aux en y est elle il ils elles on que qu qui quoi se s sa son ses " +
  "ce c cela ca t m ne n pas plus avez vous vos votre ete etre avoir fait faire dit dire pour par sur dans avec sans si mais donc comme " +
  "tres bien alors quelque chose docteur patiente patient madame monsieur mademoiselle j ai as ont eu fais font va vont tout toute oui non " +
  "est ce que qu est ce").split(" "));

/** Replace familiar or local wordings by the words the keywords know ("d'un coup" -> "brutalement"). */
function applySynonyms(normalized, synonyms) {
  let text = " " + normalized + " ";
  (synonyms || []).forEach((pair) => {
    const from = normalize(pair[0]);
    if (from) text = text.split(" " + from + " ").join(" " + normalize(pair[1]) + " ");
  });
  return text.trim();
}

function contentTokens(normalized) {
  return normalized.split(" ").filter((word) => word.length > 1 && !STOPWORDS.has(word))
    .map((word) => (word.length > 5 ? word.slice(0, 5) : word));
}

function phraseSimilarity(tokens, phrase) {
  const other = contentTokens(normalize(phrase));
  if (tokens.length === 0 || other.length === 0) return 0;
  const set = new Set(other);
  const common = tokens.filter((token) => set.has(token)).length;
  return (2 * common) / (tokens.length + other.length);
}

function scoreAnamnesisItem(item, normalized, tokens) {
  const found = (keyword) => findKeyword(normalized, keyword) !== -1;
  if ((item.exclusions || []).some(found)) return 0;
  let score = 0;
  const hits = item.keywords.filter(found).length;
  score += Math.min(hits, 3) * 2;
  let patternHits = 0;
  (item.patterns || []).forEach((pattern) => {
    try { if (new RegExp(pattern).test(normalized)) patternHits += 1; } catch (error) { /* bad pattern: ignored */ }
  });
  score += Math.min(patternHits, 2) * 3;
  let best = 0;
  [item.questionExemple].concat(item.phrases || []).forEach((phrase) => {
    if (phrase) best = Math.max(best, phraseSimilarity(tokens, phrase));
  });
  if (best >= 0.25) score += best * 4;
  return score;
}

/**
 * What the student's question means.
 * Returns { kind: "answer" | "clarify" | "none", items: [...], candidates: [...] }.
 * - answer: items answer (best score, plus the items that reach 40 % of it);
 * - clarify: nothing certain, but one to three weak candidates to propose;
 * - none: nothing close.
 * `context.last` (last item revealed) breaks ties in favour of the same rubric.
 */
function understandQuestion(items, text, config, context) {
  const normalized = applySynonyms(normalize(text), config && config.synonymes);
  const tokens = contentTokens(normalized);
  const last = context && context.last;
  const scored = items.map((item) => {
    let score = scoreAnamnesisItem(item, normalized, tokens);
    if (score > 0 && last && item !== last && item.rubrique === last.rubrique) score += 0.2;
    return { item, score };
  }).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score);

  const top = scored.length ? scored[0].score : 0;
  if (top >= ANSWER_MIN_SCORE) {
    const chosen = scored.filter((entry) => entry.score >= ANSWER_MIN_SCORE && entry.score >= top * ANSWER_RATIO);
    return { kind: "answer", items: chosen.map((entry) => entry.item), candidates: [] };
  }
  const weak = scored.filter((entry) => entry.score >= CLARIFY_MIN_SCORE).slice(0, 3).map((entry) => entry.item);
  if (weak.length > 0) return { kind: "clarify", items: [], candidates: weak };
  return { kind: "none", items: [], candidates: [] };
}

/** Which communication behaviours (greeting, introduction, empathy, summary) the message shows. */
function detectCommunication(text, config) {
  const lists = (config.communication && config.communication.motsCles) || {};
  const result = {};
  Object.keys(lists).forEach((name) => { result[name] = hasKeyword(text, lists[name]); });
  return result;
}

/** Dynamic hint: points at a rubric the student has not explored yet. */
function buildAnamnesisHint(items, config, step) {
  const rubriques = config.rubriques || [];
  const titleOf = (id) => {
    const found = rubriques.find((rubrique) => rubrique.id === id);
    return found ? found.titre : id;
  };
  const keyItems = items.filter((item) => item.pertinence === "cle");
  const untouched = rubriques.find((rubrique) => {
    const inRubric = keyItems.filter((item) => item.rubrique === rubrique.id);
    return inRubric.length > 0 && inRubric.every((item) => !item.revealed);
  });
  if (untouched) {
    return formatText(config.indice.rubrique, { rubrique: untouched.titre }) + (step.aide ? " " + step.aide : "");
  }
  const missing = keyItems.find((item) => !item.revealed);
  if (missing) return formatText(config.indice.element, { rubrique: titleOf(missing.rubrique) });
  return config.indice.complet;
}

/**
 * Physical exam maneuvers of a case: the shared catalogue (normal result by
 * default) merged with what the case overrides or adds. Nothing is shown
 * until the student performs the maneuver.
 */
function buildExamItems(step, config) {
  const overrides = {};
  (step.manoeuvres || []).forEach((entry) => { overrides[entry.id] = entry; });
  const items = [];
  const known = new Set();

  (config.regions || []).forEach((region) => {
    (region.manoeuvres || []).forEach((base) => {
      known.add(base.id);
      const own = overrides[base.id] || {};
      items.push({
        id: base.id,
        region: region.id,
        zone: own.zone || base.zone || "general",
        libelle: own.libelle || base.libelle,
        technique: own.technique || base.technique,
        resultat: own.resultat || base.defaut,
        media: own.media || base.media || null,
        fromDefault: !own.resultat,
        pertinence: own.pertinence || "systematique",
        pourquoi: own.pourquoi || "",
        aValider: !!own.aValider,
        done: false
      });
    });
  });

  // Maneuvers that exist only in this case (region must exist in the catalogue)
  (step.manoeuvres || []).forEach((entry) => {
    if (known.has(entry.id) || !entry.region || !entry.libelle || !entry.resultat) return;
    items.push({
      id: entry.id,
      region: entry.region,
      zone: entry.zone || "general",
      libelle: entry.libelle,
      technique: entry.technique || "",
      resultat: entry.resultat,
      media: entry.media || null,
      fromDefault: false,
      pertinence: entry.pertinence || "utile",
      pourquoi: entry.pourquoi || "",
      aValider: !!entry.aValider,
      done: false
    });
  });
  return items;
}

/** The tool (inspect, palp, perc, ausc, neuro) a maneuver is performed with. */
function examToolOf(item, config) {
  const tool = (config.outils || []).find((candidate) => candidate.techniques.includes(item.technique));
  return tool ? tool.id : "neuro";
}

/** Maneuvers revealed when the student applies a tool on a body zone. */
function examItemsFor(items, zoneId, toolId, config) {
  return items.filter((item) => item.zone === zoneId && examToolOf(item, config) === toolId);
}

/** Which work-up exams of the case a free text (or a catalogue name) refers to. */
function matchWorkup(step, text) {
  // An exam may list "exclusions": words that cancel the match (e.g. "thorac" for a brain scan).
  const matches = (exam) => hasKeyword(text, exam.motsCles) && !(exam.exclusions && hasKeyword(text, exam.exclusions));
  const priority = Object.keys(step.examensValides).filter((key) => matches(step.examensValides[key]));
  const acceptable = (step.examensAcceptables || []).filter(matches).map((exam) => exam.nom);
  return { priority, acceptable };
}

/** True when at least one key maneuver was performed. */
function hasDoneKeyManeuver(items) {
  return items.some((item) => item.pertinence === "cle" && item.done);
}

/**
 * Sorts the diagnoses written by the student: retained (expected), evoked (plausible
 * differential with an explanation) or rejected. No penalty here.
 */
function evaluateDiagnosisLines(lines, step) {
  const seen = new Set();
  const results = [];
  lines.forEach((raw) => {
    const text = String(raw || "").trim();
    const key = normalize(text);
    if (!text || seen.has(key)) return;
    seen.add(key);
    const expected = step.diagnosticsAttendus.find((diagnosis) => hasKeyword(text, diagnosis.motsCles || [diagnosis.nom]));
    if (expected) { results.push({ text, status: "retained", diagnosis: expected }); return; }
    const evoked = (step.diagnosticsEvoques || []).find((diagnosis) => hasKeyword(text, diagnosis.motsCles || [diagnosis.nom]));
    if (evoked) { results.push({ text, status: "evoked", diagnosis: evoked }); return; }
    results.push({ text, status: "rejected", diagnosis: null });
  });
  return results;
}

/* ------------------------------------------------------------------ */
/* Score                                                            */
/* ------------------------------------------------------------------ */

/** Apply a score change (negative = penalty) and record it for the debriefing. */
function changeScore(delta, label) {
  // Points lost stay lost: a good action is acknowledged ("✓") but never refills the score.
  if (delta > 0) {
    if (label) state.run.events.push({ step: state.stepIndex, label, delta: 0, good: true });
    showToast(0);
    return;
  }
  const previous = state.score;
  state.score = Math.max(0, Math.min(MAX_SCORE, previous + delta));
  const applied = state.score - previous;
  if (label && delta !== 0) {
    state.run.events.push({ step: state.stepIndex, label, delta });
  }
  renderScore();
  if (applied !== 0) showToast(applied);
}

function renderScore() {
  $("#scoreValue").textContent = String(state.score);
  const box = $("#score");
  box.classList.remove("low", "critical");
  if (state.score < 40) box.classList.add("critical");
  else if (state.score < 70) box.classList.add("low");
  box.classList.remove("bump");
  void box.offsetWidth; // restart animation
  box.classList.add("bump");
}

function showToast(applied) {
  const toast = el("div", "toast " + (applied >= 0 ? "plus" : "minus"),
    applied === 0 ? "✓" : (applied > 0 ? "+" : "") + applied);
  $("#toastLayer").append(toast);
  setTimeout(() => toast.remove(), 1700);
}

/* ------------------------------------------------------------------ */
/* Top bar                                                            */
/* ------------------------------------------------------------------ */

function buildTracker() {
  const tracker = $("#tracker");
  tracker.innerHTML = "";
  state.ui.etapesCourtes.forEach((name, index) => {
    const item = el("li");
    item.append(el("span", "dot", String(index + 1)), el("span", "name", name));
    item.addEventListener("click", () => reviewStep(index));
    item.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); reviewStep(index); }
    });
    tracker.append(item);
  });
  $("#scoreLabel").textContent = state.ui.labelScore;
}

/** A finished step in the progress bar can be looked at again (without replaying it). */
function reviewStep(index) {
  if (index >= state.stepIndex) return;
  if (index === 0) openInterview();
  else openDossier();
}

function renderTracker() {
  const items = $("#tracker").children;
  Array.from(items).forEach((item, index) => {
    const done = index < state.stepIndex;
    item.classList.toggle("done", done);
    item.classList.toggle("current", index === state.stepIndex);
    item.classList.toggle("clickable", done);
    if (done) {
      item.setAttribute("role", "button");
      item.setAttribute("tabindex", "0");
      item.setAttribute("aria-label", (state.ui.reviewLabel || "Revoir : ") + (state.ui.etapesCourtes[index] || ""));
    } else {
      item.removeAttribute("role");
      item.removeAttribute("tabindex");
      item.removeAttribute("aria-label");
    }
    if (index === state.stepIndex) item.setAttribute("aria-current", "step"); else item.removeAttribute("aria-current");
  });
  const progress = Math.max(0, state.stepIndex) / (STEP_KEYS.length - 1);
  $("#progressFill").style.width = Math.round(progress * 100) + "%";
  const currentName = $("#currentName");
  if (currentName) currentName.textContent = state.ui.etapesCourtes[state.stepIndex] || "";
}

/* ------------------------------------------------------------------ */
/* Vital signs monitor (always visible: ECG trace + live values)      */
/* ------------------------------------------------------------------ */

const MONITOR_REFRESH_MS = 2000;
const ECG_SWEEP_SPEED = 90;   // pixels per second
const ECG_ERASE_GAP = 14;     // pixels erased ahead of the moving trace
const ALARM_DURATION_MS = 3500;
const MAX_SPO2 = 100;
const ECG_COLOR = "#22c55e";

// Maximum drift (+/-) around the case values, one entry per parsed number.
const VITAL_DRIFT = {
  frequenceCardiaque: [3],
  tension: [4, 3],
  saturation: [1],
  frequenceRespiratoire: [1],
  temperature: [0.3],
  glycemieCapillaire: [0] // capillary glucose is a spot measurement: it stays fixed
};

const VITAL_STEP = { temperature: 0.1 };

const VITAL_COLORS = {
  frequenceCardiaque: "#22c55e",
  tension: "#f87171",
  saturation: "#38bdf8",
  frequenceRespiratoire: "#facc15",
  temperature: "#fb923c",
  glycemieCapillaire: "#c084fc"
};

/** Case vitals completed with normal default values, in monitor order. */
function getVitals() {
  const defaults = state.ui.constantesParDefaut || {};
  const given = state.caseData.etapes.etape2_examen_physique.constantes || {};
  const merged = Object.assign({}, defaults, given);
  const ordered = {};
  state.ui.moniteur.ordre.forEach((key) => {
    if (merged[key] !== undefined) ordered[key] = merged[key];
  });
  Object.keys(merged).forEach((key) => {
    if (ordered[key] === undefined) ordered[key] = merged[key];
  });
  return ordered;
}

const monitor = {
  built: false,
  running: false,
  vitals: {},   // key -> { base: number[], current: number[] }
  fields: {},   // key -> value element
  canvas: null,
  ctx: null,
  width: 0,
  height: 0,
  x: 0,
  prevY: 0,
  beatPhase: 0,
  lastFrame: 0,
  refreshTimer: null,
  alarmTimer: null
};

function parseVitalNumbers(text) {
  const found = String(text).match(/\d+(?:[.,]\d+)?/g) || [];
  return found.map((value) => parseFloat(value.replace(",", ".")));
}

function formatVital(key, value) {
  return key === "temperature" ? value.toFixed(1).replace(".", ",") : String(value);
}

function buildMonitor() {
  const config = state.ui.moniteur;
  const constants = getVitals();
  const root = $("#monitor");
  root.innerHTML = "";
  root.setAttribute("aria-label", config.titre);

  const inner = el("div", "monitor-inner");
  const ecgBox = el("div", "monitor-ecg");
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  ecgBox.append(canvas);

  const values = el("div", "monitor-values");
  monitor.vitals = {};
  monitor.fields = {};
  config.ordre.forEach((key) => {
    if (constants[key] === undefined) return;
    const numbers = parseVitalNumbers(constants[key]);
    if (numbers.length === 0) return;
    monitor.vitals[key] = { base: numbers, current: numbers.slice() };

    const cell = el("div", "monitor-cell");
    cell.style.setProperty("--vital-color", VITAL_COLORS[key] || "#e5e7eb");
    const value = el("span", "monitor-value");
    cell.append(
      el("span", "monitor-label", config.libelles[key] || key),
      value,
      el("span", "monitor-unit", config.unites[key] || "")
    );
    monitor.fields[key] = value;
    values.append(cell);
  });

  inner.append(ecgBox, values);
  root.append(inner);
  monitor.canvas = canvas;
  monitor.ctx = canvas.getContext("2d");
  monitor.built = true;
  renderMonitorValues();
  if (!monitor.resizeBound) {
    window.addEventListener("resize", resizeEcg);
    monitor.resizeBound = true;
  }
}

function renderMonitorValues() {
  Object.keys(monitor.vitals).forEach((key) => {
    monitor.fields[key].textContent = monitor.vitals[key].current
      .map((value) => formatVital(key, value))
      .join("/");
  });
}

/** Small random walk around the case values so the monitor feels alive. */
function refreshVitals() {
  Object.keys(monitor.vitals).forEach((key) => {
    const vital = monitor.vitals[key];
    const drift = VITAL_DRIFT[key] || [0];
    const stepSize = VITAL_STEP[key] || 1;
    vital.current = vital.current.map((value, index) => {
      const limit = drift[index] || 0;
      if (!limit) return value;
      const delta = (Math.floor(Math.random() * 3) - 1) * stepSize;
      let next = Math.max(vital.base[index] - limit, Math.min(vital.base[index] + limit, value + delta));
      next = Math.round(next * 10) / 10;
      if (key === "saturation") next = Math.min(next, MAX_SPO2);
      return next;
    });
  });
  renderMonitorValues();
}

/** Moves a monitor value gradually (a drug effect). Returns false when the vital is not on the monitor or would not move. */
function shiftVital(effect) {
  const vital = monitor.vitals[effect.constante];
  if (!vital) return false;
  const factor = [1, 0.7];
  const targets = vital.base.map((value, index) => {
    const delta = effect.delta * (factor[index] === undefined ? 1 : factor[index]);
    let next = value + delta;
    if (delta < 0 && effect.min !== undefined) next = Math.max(next, index === 0 ? effect.min : effect.min * 0.65);
    if (delta > 0 && effect.max !== undefined) next = Math.min(next, index === 0 ? effect.max : effect.max * 0.65);
    if (delta < 0) next = Math.min(next, value);
    if (delta > 0) next = Math.max(next, value);
    return effect.constante === "temperature" ? Math.round(next * 10) / 10 : Math.round(next);
  });
  if (targets.every((target, index) => target === vital.base[index])) return false;
  const steps = 12;
  let done = 0;
  const from = vital.base.slice();
  const timer = setInterval(() => {
    done += 1;
    const ratio = done / steps;
    vital.base = from.map((value, index) => {
      const v = value + (targets[index] - value) * ratio;
      return effect.constante === "temperature" ? Math.round(v * 10) / 10 : Math.round(v);
    });
    vital.current = vital.base.slice();
    renderMonitorValues();
    const field = monitor.fields[effect.constante];
    if (field) { field.classList.remove("effect"); void field.offsetWidth; field.classList.add("effect"); }
    if (done >= steps) clearInterval(timer);
  }, 500);
  return true;
}

function resizeEcg() {
  const canvas = monitor.canvas;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  monitor.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  monitor.width = rect.width;
  monitor.height = rect.height;
  monitor.x = 0;
  monitor.prevY = rect.height * 0.72;
}

function gaussian(x, center, width) {
  const delta = x - center;
  return Math.exp(-(delta * delta) / (2 * width * width));
}

/** Synthetic P-QRS-T shape for a beat phase between 0 and 1 (R peak = 1). */
function ecgSample(phase) {
  return 0.12 * gaussian(phase, 0.16, 0.025)
    - 0.15 * gaussian(phase, 0.285, 0.009)
    + 1.0 * gaussian(phase, 0.31, 0.011)
    - 0.28 * gaussian(phase, 0.34, 0.011)
    + 0.3 * gaussian(phase, 0.58, 0.05);
}

function pulseHeartRate() {
  const field = monitor.fields.frequenceCardiaque;
  if (!field) return;
  field.classList.remove("beat");
  void field.offsetWidth; // restart animation
  field.classList.add("beat");
}

function drawEcg(dt) {
  const ctx = monitor.ctx;
  const width = monitor.width;
  const height = monitor.height;
  const heartRate = monitor.vitals.frequenceCardiaque ? monitor.vitals.frequenceCardiaque.current[0] : 80;
  const beatPeriod = 60 / heartRate;
  const steps = Math.max(1, Math.round(dt * ECG_SWEEP_SPEED));
  const phaseStep = (dt / steps) / beatPeriod;
  const baseline = height * 0.72;
  const amplitude = height * 0.62;

  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.strokeStyle = ECG_COLOR;

  for (let i = 0; i < steps; i += 1) {
    monitor.beatPhase += phaseStep;
    if (monitor.beatPhase >= 1) {
      monitor.beatPhase -= 1;
      pulseHeartRate();
    }
    const y = baseline - ecgSample(monitor.beatPhase) * amplitude;
    const nextX = monitor.x + 1;
    if (nextX >= width) {
      monitor.x = 0;
      monitor.prevY = y;
      ctx.clearRect(0, 0, ECG_ERASE_GAP, height);
      continue;
    }
    ctx.clearRect(nextX, 0, ECG_ERASE_GAP, height);
    ctx.beginPath();
    ctx.moveTo(monitor.x, monitor.prevY);
    ctx.lineTo(nextX, y);
    ctx.stroke();
    monitor.x = nextX;
    monitor.prevY = y;
  }
}

function ecgFrame(now) {
  if (!monitor.running) return;
  const dt = Math.min(Math.max((now - monitor.lastFrame) / 1000, 0), 0.1);
  monitor.lastFrame = now;
  if (monitor.ctx && monitor.width > 0 && dt > 0) drawEcg(dt);
  requestAnimationFrame(ecgFrame);
}

function startMonitor() {
  if (!monitor.built || monitor.running) return;
  $("#monitor").hidden = false;
  resizeEcg();
  monitor.running = true;
  monitor.lastFrame = performance.now();
  monitor.refreshTimer = setInterval(refreshVitals, MONITOR_REFRESH_MS);
  requestAnimationFrame(ecgFrame);
}

function stopMonitor() {
  monitor.running = false;
  clearInterval(monitor.refreshTimer);
  monitor.refreshTimer = null;
  monitor.built = false;
}

function flashMonitorAlarm() {
  const root = $("#monitor");
  root.classList.add("alarm");
  clearTimeout(monitor.alarmTimer);
  monitor.alarmTimer = setTimeout(() => root.classList.remove("alarm"), ALARM_DURATION_MS);
}

/* ------------------------------------------------------------------ */
/* Step shell (card + chat + form + buttons)                          */
/* ------------------------------------------------------------------ */

/** Voice dictation (Web Speech API): absent on browsers without it, so no button there. */
/* Voice mode (free, built into the browser): the family answers aloud, and a dictated question is sent by itself. */
const VOICE_KEY = "medics:voice";
function voiceOn() { return storeGet(VOICE_KEY) === "1"; }
function speakText(text) {
  if (!voiceOn() || !window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") return;
  try {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "fr-FR";
    const voice = (window.speechSynthesis.getVoices() || []).find((v) => /^fr/i.test(v.lang));
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  } catch (error) { /* voice unavailable */ }
}
function stopSpeaking() {
  try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (error) { /* ignore */ }
}
function createVoiceButton() {
  const labels = state.ui.voix;
  if (!labels || !window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") return null;
  const button = el("button", "mic-btn voice-btn");
  button.type = "button";
  button.append(iconSvg("M11 5L6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14", 20));
  const refresh = () => {
    const on = voiceOn();
    button.classList.toggle("voice-on", on);
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", on ? labels.couper : labels.activer);
    button.title = on ? labels.couper : labels.activer;
  };
  button.addEventListener("click", () => {
    storeSet(VOICE_KEY, voiceOn() ? "0" : "1");
    if (!voiceOn()) stopSpeaking();
    refresh();
  });
  refresh();
  return button;
}

function createDictationButton(input, labels, onFinal) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition || !labels) return null;
  const button = el("button", "mic-btn");
  button.type = "button";
  button.setAttribute("aria-label", labels.ecouter);
  button.title = labels.ecouter;
  button.append(iconSvg("M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3", 20));
  let recognition = null;
  const stop = () => {
    if (recognition) recognition.stop();
    recognition = null;
    button.classList.remove("listening");
    button.setAttribute("aria-label", labels.ecouter);
  };
  button.addEventListener("click", () => {
    if (recognition) { stop(); return; }
    recognition = new Recognition();
    recognition.lang = "fr-FR";
    recognition.interimResults = true;
    recognition.continuous = false;
    const before = input.value ? input.value + " " : "";
    recognition.onresult = (event) => {
      let text = "";
      for (let n = 0; n < event.results.length; n++) text += event.results[n][0].transcript;
      input.value = before + text;
    };
    recognition.onend = () => {
      const heard = input.value.trim() !== before.trim();
      stop();
      if (heard && onFinal) onFinal();
    };
    recognition.onerror = stop;
    button.classList.add("listening");
    button.setAttribute("aria-label", labels.arreter);
    try { recognition.start(); } catch (error) { stop(); }
  });
  return button;
}

/* ------------------------------------------------------------------ */
/* Results with values (lab table) and media (images, sounds)          */
/* ------------------------------------------------------------------ */

function patientSex() {
  const patient = (state.caseData && state.caseData.introduction && state.caseData.introduction.patient) || {};
  return patient.sexe === "M" ? "M" : "F";
}

function pickBySex(value) {
  if (value && typeof value === "object") return value[patientSex()] !== undefined ? value[patientSex()] : value.F;
  return value;
}

/** "120–160", "< 5", "> 0,40" -> { min, max } (null when open or unreadable). */
function parseReference(ref) {
  const text = String(ref || "").replace(/,/g, ".");
  let match = /^\s*<\s*(-?[\d.]+)/.exec(text);
  if (match) return { min: null, max: parseFloat(match[1]) };
  match = /^\s*>\s*(-?[\d.]+)/.exec(text);
  if (match) return { min: parseFloat(match[1]), max: null };
  match = /(-?[\d.]+)\s*[–-]\s*(-?[\d.]+)/.exec(text);
  if (match) return { min: parseFloat(match[1]), max: parseFloat(match[2]) };
  return { min: null, max: null };
}

/** ↑ / ↓ when a numeric value is outside its reference, "" otherwise. */
function valueFlag(value, ref) {
  const number = parseFloat(String(value).replace(/,/g, "."));
  if (Number.isNaN(number)) return "";
  const range = parseReference(ref);
  if (range.max !== null && number > range.max) return "↑";
  if (range.min !== null && number < range.min) return "↓";
  return "";
}

/** A table: parameter | result | usual values. Values and references may depend on the patient's sex. */
function labTable(values, labels) {
  const wrapper = el("div", "lab-wrap");
  const table = el("table", "lab-table");
  const head = el("tr");
  [labels.parametre, labels.resultat, labels.reference].forEach((name) => head.append(el("th", null, name)));
  const thead = el("thead");
  thead.append(head);
  table.append(thead);
  const body = el("tbody");
  values.forEach((entry) => {
    const value = pickBySex(entry.valeur);
    const ref = pickBySex(entry.ref);
    const flag = valueFlag(value, ref);
    const row = el("tr", flag ? "lab-abnormal" : "");
    const result = el("td", "lab-value", String(value) + (entry.unite ? " " + entry.unite : "") + (flag ? " " + flag : ""));
    row.append(el("td", "lab-name", entry.nom), result, el("td", "lab-ref", ref ? String(ref) : "—"));
    body.append(row);
  });
  table.append(body);
  wrapper.append(table, el("p", "lab-source", labels.source));
  return wrapper;
}

/** Images and sounds attached to a result: [{ type: "image"|"audio", src, legende, alt }]. */
function mediaNode(media) {
  const box = el("div", "media-box");
  (media || []).forEach((item) => {
    if (!item || !item.src) return;
    const figure = el("figure", "media-item");
    if (item.type === "audio") {
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.preload = "none";
      audio.src = item.src;
      figure.append(audio);
    } else {
      const img = document.createElement("img");
      img.src = item.src;
      img.alt = item.alt || item.legende || "";
      img.loading = "lazy";
      img.addEventListener("click", () => img.classList.toggle("zoom"));
      figure.append(img);
    }
    if (item.legende) figure.append(el("figcaption", null, item.legende));
    box.append(figure);
  });
  return box;
}

/* ------------------------------------------------------------------ */
/* Patient file (dossier): everything found so far, on one clean page  */
/* ------------------------------------------------------------------ */

const DOSSIER_ICON = "M9 3h6l1 2h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3zM12 9v6M9 12h6";

/**
 * "Histoire de la maladie" written from what the student really asked: the short notes of the items
 * revealed, in the order of a clinical observation (motif, history, antecedents, complements).
 * Pure function, tested in tools/test-engine.js.
 */
function buildHistorySummary(items, config) {
  const labels = (config.resume && config.resume.blocs) || {};
  const blocks = [
    ["motif", ["symptome_dominant"]],
    ["hma", ["histoire_maladie"]],
    ["atcd", ["antecedents"]],
    ["complements", ["complements"]]
  ];
  const rubricOrder = (config.rubriques || []).map((rubric) => rubric.id);
  const result = [];
  blocks.forEach(([key, rubrics]) => {
    const notes = items
      .filter((item) => item.revealed && rubrics.includes(item.rubrique))
      .map((item) => String(item.note || item.reponse || "").trim())
      .filter(Boolean);
    if (notes.length === 0) return;
    const sentences = notes.map((note) => note.replace(/[.\s]+$/, ""))
      .map((note) => note.charAt(0).toUpperCase() + note.slice(1));
    result.push({ id: key, titre: labels[key] || key, texte: sentences.join(". ") + ".", count: notes.length });
  });
  void rubricOrder;
  return result;
}

/** Collects what the student has found so far (pure data, no DOM). */
function collectDossier() {
  const ui = state.ui;
  const intro = state.caseData.introduction || {};
  const run = state.run || {};
  const data = { patient: intro.patient || {}, intro, anamnesis: [], history: [], symptoms: [], exam: [], workup: [] };

  const session = run.anamnesis;
  if (session) {
    const rubrics = ui.anamnese.rubriques || [];
    rubrics.forEach((rubric) => {
      const rows = session.items.filter((item) => item.rubrique === rubric.id && item.revealed);
      if (rows.length) data.anamnesis.push({ titre: rubric.titre, rows: rows.map((item) => ({ label: item.libelle, text: item.reponse })) });
    });
    data.history = buildHistorySummary(session.items, ui.anamnese);
    data.symptoms = session.items.filter((item) => item.revealed && item.pertinence === "cle").map((item) => item.note || item.reponse);
  }
  if (run.exam) {
    ui.examenPhysique.regions.forEach((region) => {
      const rows = run.exam.items.filter((item) => item.done && item.region === region.id);
      if (rows.length) data.exam.push({ titre: region.libelle, rows: rows.map((item) => ({ label: item.libelle, text: item.resultat })) });
    });
  }
  const workup = run.workup;
  if (workup) {
    workup.priority.filter((entry) => entry.found).forEach((entry) => data.workup.push({ label: entry.libelle, text: entry.resultat, kind: "ok", valeurs: entry.valeurs, media: entry.media }));
    workup.acceptable.forEach((entry) => data.workup.push({ label: entry.nom, text: entry.resultat, kind: "ok", valeurs: entry.valeurs, media: entry.media }));
    workup.useless.forEach((entry) => data.workup.push({ label: entry.nom, text: entry.resultat || "", kind: "useless", valeurs: entry.valeurs }));
  }
  return data;
}

function dossierRow(label, text, extraClass) {
  const row = el("div", "dos-row" + (extraClass ? " " + extraClass : ""));
  row.append(el("span", "dos-label", label), el("span", "dos-value", text));
  return row;
}

function dossierSection(number, title, count) {
  const section = el("section", "dos-section");
  const head = el("h3", "dos-section-head");
  head.append(el("span", "dos-num", number + "."), el("span", "dos-title", title));
  if (count !== undefined) head.append(el("span", "dos-count", String(count)));
  section.append(head);
  return section;
}

function closeDossier() {
  const open = document.querySelector(".dossier-overlay");
  if (open) open.remove();
  if (document.body) document.body.classList.remove("no-scroll");
}

function openDossier() {
  if (!state.caseData || !state.run) return;
  closeDossier();
  const ui = state.ui;
  const labels = ui.dossier;
  const data = collectDossier();
  const patient = data.patient;

  const overlay = el("div", "dossier-overlay");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", labels.titre);
  overlay.addEventListener("click", (event) => { if (event.target === overlay) closeDossier(); });
  const paper = el("div", "dossier-paper");

  const head = el("header", "dos-head");
  const badge = el("span", "dos-badge");
  badge.append(iconSvg(DOSSIER_ICON, 26));
  const titles = el("div", "dos-titles");
  titles.append(el("span", "dos-kicker", labels.titre), el("h2", "dos-name", patient.identite || labels.patientDefaut));
  head.append(badge, titles);
  paper.append(head);

  const meta = el("div", "dos-meta");
  [[labels.meta.lieu, data.intro.lieu], [labels.meta.motif, data.intro.motifConsultation], [labels.meta.score, state.score + "/" + MAX_SCORE]].forEach(([label, value]) => {
    if (!value) return;
    const cell = el("div", "dos-meta-cell");
    cell.append(el("span", "dos-label", label), el("span", "dos-meta-value", String(value)));
    meta.append(cell);
  });
  paper.append(meta);

  // I. Identity and context
  const identity = dossierSection("I", labels.sections.identite);
  if (patient.identite) identity.append(dossierRow(labels.libelles.identite, patient.identite));
  if (patient.provenance) identity.append(dossierRow(labels.libelles.provenance, patient.provenance));
  if (patient.antecedents) identity.append(dossierRow(labels.libelles.antecedents, patient.antecedents));
  if (data.intro.contexte) identity.append(dossierRow(labels.libelles.contexte, data.intro.contexte));
  paper.append(identity);

  // II. Dominant symptoms
  const symptoms = dossierSection("II", labels.sections.symptomes);
  if (data.intro.motifConsultation) symptoms.append(dossierRow(labels.libelles.motif, data.intro.motifConsultation, "strong"));
  data.symptoms.forEach((text) => symptoms.append(el("p", "dos-bullet", text)));
  if (data.symptoms.length === 0) symptoms.append(el("p", "dos-empty", labels.vide.symptomes));
  paper.append(symptoms);

  // III. History of the illness, written from what the student asked (the dialogue itself is in the interview panel)
  const anamnesis = dossierSection("III", labels.sections.anamnese, data.history.reduce((n, block) => n + block.count, 0));
  data.history.forEach((block) => anamnesis.append(dossierRow(block.titre, block.texte)));
  if (data.history.length === 0) anamnesis.append(el("p", "dos-empty", labels.vide.anamnese));
  if (state.run && state.run.anamnesis) {
    const again = el("button", "link-btn", ui.entretien.bouton);
    again.type = "button";
    again.addEventListener("click", () => { closeDossier(); openInterview(); });
    anamnesis.append(again);
  }
  paper.append(anamnesis);

  // IV. Physical exam (vitals + findings)
  const exam = dossierSection("IV", labels.sections.examen, data.exam.reduce((n, group) => n + group.rows.length, 0));
  const vitals = el("div", "dos-vitals");
  Object.entries(getVitals()).forEach(([key, value]) => {
    const cell = el("div", "dos-vital");
    cell.append(el("span", "dos-label", ui.libellesConstantes[key] || key), el("span", "dos-vital-value", String(value)));
    vitals.append(cell);
  });
  exam.append(vitals);
  data.exam.forEach((group) => {
    exam.append(el("h4", "dos-sub", group.titre));
    group.rows.forEach((row) => exam.append(dossierRow(row.label, row.text)));
  });
  if (data.exam.length === 0) exam.append(el("p", "dos-empty", labels.vide.examen));
  paper.append(exam);

  // V. Work-up
  const workup = dossierSection("V", labels.sections.bilan, data.workup.length);
  data.workup.forEach((row) => {
    const line = dossierRow(row.label, row.text || labels.libelles.inutile, row.kind === "useless" ? "muted" : "");
    if (row.valeurs && row.valeurs.length) line.append(labTable(row.valeurs, ui.bilan.tableau));
    if (row.media && row.media.length) line.append(mediaNode(row.media));
    workup.append(line);
  });
  if (data.workup.length === 0) workup.append(el("p", "dos-empty", labels.vide.bilan));
  paper.append(workup);

  // VI. Emergency care the patient received (emergency kit)
  const care = (typeof Urgences !== "undefined" && Urgences && Urgences.dossierEntries) ? Urgences.dossierEntries() : [];
  if (care.length) {
    const section = dossierSection("VI", (labels.sections.urgences) || "Soins d'urgence reçus", care.length);
    care.forEach((item) => section.append(dossierRow(item.t, item.nom + (item.dose ? " : " + item.dose : ""), item.tone === "bad" ? "muted" : "")));
    paper.append(section);
  }

  const close = el("button", "btn dos-close", labels.fermer);
  close.type = "button";
  close.addEventListener("click", closeDossier);
  paper.append(close);
  overlay.append(paper);
  document.body.append(overlay);
  document.body.classList.add("no-scroll");
  close.focus({ preventScroll: true });
}

/* ------------------------------------------------------------------ */
/* Interview panel: reread the dialogue and ask another question       */
/* ------------------------------------------------------------------ */

const INTERVIEW_ICON = "M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.6A8 8 0 1 1 21 12zM8.5 11h7M8.5 14h4";

function makeBubble(kind, text, title) {
  const bubble = el("div", "msg msg-" + kind);
  if (title) bubble.append(el("span", "msg-title", title));
  bubble.append(document.createTextNode(text));
  return bubble;
}

function closeInterview() {
  const open = document.querySelector(".interview-overlay");
  if (open) {
    if (open._interview) open._interview.detach();
    open.remove();
  }
  if (document.body) document.body.classList.remove("no-scroll");
}

function refreshInterviewButton() {
  const button = $("#interviewButton");
  if (!button) return;
  button.hidden = !(state.run && state.run.anamnesis && state.stepIndex > 0);
}

/** The two edge tabs (patient file on the left, interview on the right). */
function refreshSideTabs() {
  refreshInterviewButton();
  const dossier = $("#dossierButton");
  if (dossier) dossier.hidden = !(state.run && state.stepIndex >= 0);
}

function openInterview() {
  const session = state.run && state.run.anamnesis;
  if (!session || !state.caseData) return;
  closeInterview();
  closeDossier();
  const ui = state.ui;
  const labels = ui.entretien;
  const step = state.caseData.etapes.etape1_anamnese;

  const overlay = el("div", "dossier-overlay interview-overlay");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", labels.titre);
  const paper = el("div", "dossier-paper interview-paper");
  const head = el("header", "interview-head");
  head.append(el("h2", "interview-title", labels.titre));
  const close = el("button", "btn interview-close", labels.fermer);
  close.type = "button";
  close.addEventListener("click", closeInterview);
  head.append(close);
  paper.append(head, el("p", "interview-help", labels.consigne));

  const chat = el("div", "chat interview-chat");
  session.log.forEach((entry) => chat.append(makeBubble(entry.kind, entry.text, entry.title)));
  paper.append(chat);

  const form = el("form", "form interview-form");
  form.setAttribute("autocomplete", "off");
  const input = el("input", "input");
  input.type = "text";
  input.placeholder = labels.placeholder;
  input.setAttribute("aria-label", labels.placeholder);
  const send = el("button", "btn btn-blue", ui.boutonEnvoyer);
  send.type = "submit";
  const sendNow = () => { if (voiceOn() && input.value.trim()) form.dispatchEvent(new Event("submit", { cancelable: true })); };
  const mic = createDictationButton(input, ui.dictee, sendNow);
  const voice = createVoiceButton();
  form.append(input);
  if (mic) form.append(mic);
  if (voice) form.append(voice);
  form.append(send);
  paper.append(form);

  const shell = {
    chat, input,
    onSubmit: null,
    addMessage(kind, text, title) {
      const bubble = makeBubble(kind, text, title);
      if (kind === "sim") speakText(text);
      chat.append(bubble);
      bubble.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return bubble;
    },
    addBlock(node) { chat.append(node); return node; }
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value || !shell.onSubmit) return;
    input.value = "";
    shell.onSubmit(value);
  });
  overlay._interview = attachInterview(shell, session, step, { onChange: () => {} });
  overlay.addEventListener("click", (event) => { if (event.target === overlay) closeInterview(); });
  overlay.append(paper);
  document.body.append(overlay);
  document.body.classList.add("no-scroll");
  chat.scrollTop = chat.scrollHeight;
  input.focus({ preventScroll: true });
}

/** A short note that folds away: open the first time, then a one-line arrow (scrolling counts as "seen"). */
const NOTES_SEEN_KEY = "medics:notes:seen";
function notesSeen() {
  try { return JSON.parse(localStorage.getItem(NOTES_SEEN_KEY) || "{}") || {}; } catch (error) { return {}; }
}
function markNoteSeen(key) {
  try {
    const seen = notesSeen();
    seen[key] = 1;
    localStorage.setItem(NOTES_SEEN_KEY, JSON.stringify(seen));
  } catch (error) { /* storage unavailable: the note simply opens each time */ }
}
function foldNote(texts, key, className) {
  const list = (Array.isArray(texts) ? texts : [texts]).filter(Boolean);
  const box = el("div", "fold-note" + (className ? " " + className : ""));
  if (list.length === 0) { box.hidden = true; return box; }
  const label = (state.ui && state.ui.consigneLabel) || "Consigne";
  const toggle = el("button", "fold-toggle");
  toggle.type = "button";
  const body = el("div", "fold-body");
  list.forEach((text) => body.append(el("p", null, text)));
  let open = !notesSeen()[key];
  function paint() {
    box.classList.toggle("open", open);
    body.hidden = !open;
    toggle.innerHTML = "";
    toggle.append(el("span", "fold-i", "i"), el("span", "fold-label", label), el("span", "fold-arrow", open ? "▴" : "▾"));
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }
  function fold() {
    if (!open) return;
    open = false;
    markNoteSeen(key);
    paint();
  }
  toggle.addEventListener("click", () => {
    open = !open;
    if (!open) markNoteSeen(key);
    paint();
  });
  if (open) {
    const onScroll = () => {
      if (!document.body.contains(box)) { window.removeEventListener("scroll", onScroll); return; }
      if (window.scrollY > 60) { window.removeEventListener("scroll", onScroll); fold(); }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
  }
  paint();
  box.append(toggle, body);
  return box;
}

function createShell(step, options) {
  const ui = state.ui;
  const stage = $("#stage");
  stage.innerHTML = "";

  const card = el("section", "card step-card enter");
  const head = el("div", "step-head");
  head.append(
    el("span", "step-chip", (state.stepIndex + 1) + "/" + STEP_KEYS.length),
    el("h1", "step-title", step.titre)
  );
  card.append(head);
  if (options.instruction) card.append(foldNote(options.instruction, "step:" + STEP_KEYS[state.stepIndex]));
  if (options.extra) card.append(options.extra);

  const chat = el("div", "chat");
  chat.setAttribute("role", "log");
  chat.setAttribute("aria-live", "polite");
  card.append(chat);

  const shell = {
    card,
    chat,
    correction: null,
    onSubmit: null,
    onNext: null,
    helpUsed: false,
    nextButton: null,
    actions: null
  };

  shell.addMessage = (kind, text, title) => {
    const bubble = el("div", "msg msg-" + kind);
    if (title) bubble.append(el("span", "msg-title", title));
    bubble.append(document.createTextNode(text));
    chat.append(bubble);
    bubble.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (kind === "sim" && state.stepIndex === 0) speakText(text);
    if (kind === "danger") {
      card.classList.remove("shake");
      void card.offsetWidth;
      card.classList.add("shake");
    }
    return bubble;
  };

  shell.addBlock = (node) => {
    chat.append(node);
    return node;
  };

  // Learning mode: what was expected, shown when the student leaves the step.
  if (state.stepIndex === 0) shell.correction = (box) => renderAnamnesisDebrief(box);
  else if (state.stepIndex === 1) shell.correction = (box) => { renderExamDebrief(box); renderWorkupDebrief(box); };
  state.shell = shell;

  /** A result bubble: text, plus an optional table of values and optional images or sounds. */
  shell.addResult = (title, text, values, media) => {
    const bubble = shell.addMessage("sim", text, title);
    if (values && values.length) bubble.append(labTable(values, state.ui.bilan.tableau));
    if (media && media.length) bubble.append(mediaNode(media));
    return bubble;
  };

  if (options.withForm !== false) {
    const form = el("form", "form");
    form.setAttribute("autocomplete", "off");
    const input = el("input", "input");
    input.type = "text";
    input.placeholder = options.placeholder || "";
    input.setAttribute("aria-label", options.placeholder || "");
    const send = el("button", "btn btn-blue", ui.boutonEnvoyer);
    send.type = "submit";
    const sendNow = () => { if (voiceOn() && input.value.trim()) form.dispatchEvent(new Event("submit", { cancelable: true })); };
    const mic = createDictationButton(input, ui.dictee, state.stepIndex === 0 ? sendNow : null);
    const voice = state.stepIndex === 0 ? createVoiceButton() : null;
    form.append(input);
    if (mic) form.append(mic);
    if (voice) form.append(voice);
    form.append(send);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = input.value.trim();
      if (!value || !shell.onSubmit) return;
      input.value = "";
      shell.onSubmit(value);
    });
    card.append(form);
    shell.input = input;
  }

  const actions = el("div", "actions");
  shell.actions = actions;

  if (step.aide) {
    const learning = learningOn();
    const penalty = learning ? 0 : getRule("penaliteAide", DEFAULT_HINT_PENALTY);
    const help = el("button", "btn btn-ghost", ui.boutonAide);
    help.type = "button";
    help.append(el("span", "penalty", learning ? "0" : "-" + penalty));
    help.addEventListener("click", () => {
      if (learning) {
        shell.addMessage("hint", options.hint ? options.hint() : step.aide, ui.libellesMessages.indice);
        return;
      }
      if (shell.helpUsed) return;
      shell.helpUsed = true;
      changeScore(-penalty, ui.journal.aide);
      shell.addMessage("hint", options.hint ? options.hint() : step.aide, ui.libellesMessages.indice);
      shell.addMessage("warn", formatText(ui.messages.aideUtilisee, { points: penalty }));
      help.disabled = true;
    });
    actions.append(help);
  }

  const next = el("button", "btn btn-primary", ui.boutonContinuer);
  next.type = "button";
  next.hidden = true;
  next.addEventListener("click", () => {
    if (!shell.onNext || shell.onNext() !== false) goToStep(state.stepIndex + 1);
  });
  actions.append(next);
  shell.nextButton = next;
  shell.showNext = () => { next.hidden = false; };

  card.append(actions);
  stage.append(card);
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (shell.input) shell.input.focus({ preventScroll: true });
  return shell;
}

function createBlock(title, text, className) {
  const block = el("div", "block" + (className ? " " + className : ""));
  block.append(el("h3", null, title));
  if (text !== undefined) block.append(el("p", null, text));
  return block;
}

/* ------------------------------------------------------------------ */
/* Step 1 – history taking                                            */
/* ------------------------------------------------------------------ */

function prefersReducedMotion() {
  return typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Diagnostic mode: add ?diag=1 to the address (or set localStorage medics:diag=1) to see who answered, algorithm or AI. */
function diagnosticOn() {
  try { return /[?&]diag=1/.test(location.search) || localStorage.getItem("medics:diag") === "1"; } catch (error) { return false; }
}

/** Asks the AI (free provider, server side) which known question the student meant. Null when unavailable. */
async function askAnamnesisAI(text, items, context) {
  try {
    if (!window.MedicsIA || !window.MedicsIA.anamnese || !(await window.MedicsIA.enabled("anamnese"))) return null;
    const options = items.map((item) => ({ id: item.id, q: item.libelle }));
    const reply = await window.MedicsIA.anamnese({ question: text, options, derniere: context && context.last ? context.last.id : null });
    if (!reply || !reply.id) return null;
    return items.find((item) => item.id === reply.id) || null;
  } catch (error) {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Questions the algorithm did not fully understand (kept on this device, exportable)  */
/* ------------------------------------------------------------------ */
const QUESTION_LOG_KEY = "medics:anamnese:file";
const QUESTION_LOG_MAX = 300;

function readQuestionLog() {
  try { const list = JSON.parse(localStorage.getItem(QUESTION_LOG_KEY) || "[]"); return Array.isArray(list) ? list : []; } catch (error) { return []; }
}
/** kind: rien (not understood) · hesitation (asked "did you mean") · clarifie (student picked a proposal) · ia (AI recognised it) · signale (reported). */
function captureQuestion(kind, text, ids) {
  try {
    const clean = String(text || "").trim().slice(0, 200);
    if (!clean) return;
    const cas = state.caseData && state.caseData.id;
    const key = normalize(clean);
    const list = readQuestionLog();
    const found = list.find((entry) => entry.k === key && entry.cas === cas && entry.type === kind && String(entry.ids || "") === String(ids || []));
    if (found) { found.n = (found.n || 1) + 1; found.d = new Date().toISOString(); }
    else list.push({ d: new Date().toISOString(), cas, q: clean, k: key, type: kind, ids: ids || [], n: 1 });
    localStorage.setItem(QUESTION_LOG_KEY, JSON.stringify(list.slice(-QUESTION_LOG_MAX)));
  } catch (error) { /* private mode: nothing to save */ }
}
/* Phrases taught by the student on this device ("what I meant"): applied immediately, exported with the list. */
const LEARNED_KEY = "medics:anamnese:appris";
function readLearned() {
  try { const data = JSON.parse(localStorage.getItem(LEARNED_KEY) || "{}"); return data && typeof data === "object" ? data : {}; } catch (error) { return {}; }
}
function learnedItemId(text) {
  const cas = state.caseData && state.caseData.id;
  const list = readLearned()[cas] || {};
  return list[normalize(text)] || null;
}
function learnPhrase(text, itemId) {
  try {
    const cas = state.caseData && state.caseData.id;
    const data = readLearned();
    data[cas] = data[cas] || {};
    const keys = Object.keys(data[cas]);
    if (keys.length >= 200) delete data[cas][keys[0]];
    data[cas][normalize(text)] = itemId;
    localStorage.setItem(LEARNED_KEY, JSON.stringify(data));
  } catch (error) { /* nothing to save */ }
}
/** Items ranked by shared words with the student's sentence (for the "what did you mean" proposals). */
function suggestItems(items, text, limit) {
  const words = normalize(text).split(/\s+/).filter((word) => word.length > 3);
  const scored = items.map((item) => {
    const hay = normalize([item.libelle, item.questionExemple].concat(item.keywords || []).join(" "));
    let score = 0;
    words.forEach((word) => { if (hay.includes(word)) score += 1; });
    return { item, score };
  }).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((entry) => entry.item);
}
function questionLogText() {
  const list = readQuestionLog().map((entry) => ({ cas: entry.cas, type: entry.type, question: entry.q, reponses: entry.ids, fois: entry.n, date: String(entry.d).slice(0, 10) }));
  return "MEDICS - phrases de l'anamnese a traiter (" + list.length + ")\n" + JSON.stringify(list, null, 1);
}

/**
 * The conversation with the family, shared by the history-taking step and by the "interview" panel
 * that can be reopened later from the top bar. `shell` provides chat, input, addMessage, addBlock.
 */
function attachInterview(shell, session, step, hooks) {
  const ui = state.ui;
  const config = ui.anamnese;
  const items = session.items;
  const byId = session.byId;
  const context = session.context;
  let alive = true;
  const nextVariant = (list) => {
    const choice = list[session.variant % list.length];
    session.variant += 1;
    return choice;
  };
  const say = (kind, text, title) => {
    if (kind === "student") stopSpeaking();
    session.log.push({ kind, text, title: title || null });
    return shell.addMessage(kind, text, title);
  };

  /** The family "types" for a moment, then answers. */
  function respond(texts, extra) {
    const typing = el("div", "msg msg-sim msg-typing");
    typing.setAttribute("aria-label", config.ecrit);
    typing.append(el("span", "dot"), el("span", "dot"), el("span", "dot"));
    shell.chat.append(typing);
    typing.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (shell.input) shell.input.disabled = true;
    const length = texts.join(" ").length;
    const delay = prefersReducedMotion() ? 0 : Math.min(TYPING_MAX_MS, TYPING_BASE_MS + length * TYPING_MS_PER_CHAR);
    setTimeout(() => {
      typing.remove();
      if (!alive) return;
      texts.forEach((text) => say("sim", text, ui.libellesMessages.famille));
      if (extra) { shell.addBlock(extra); extra.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
      hooks.onChange();
      if (shell.input) {
        shell.input.disabled = false;
        shell.input.focus({ preventScroll: true });
      }
    }, delay);
  }

  function reveal(item, question) {
    item.revealed = true;
    item.question = question;
  }


  function waitingDots() {
    const typing = el("div", "msg msg-sim msg-typing");
    typing.setAttribute("aria-label", config.ecrit);
    typing.append(el("span", "dot"), el("span", "dot"), el("span", "dot"));
    shell.chat.append(typing);
    typing.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (shell.input) shell.input.disabled = true;
    return () => typing.remove();
  }

  /** The answer of the family for the chosen items (and the other replies that go with it). */
  function answerWith(chosen, text, replies, extra) {
    let fresh = chosen.filter((item) => !item.revealed);
    const alreadyKnown = chosen.filter((item) => item.revealed);
    let overflow = false;
    const extraAnswers = [];
    if (fresh.length > MAX_ANSWERS_PER_QUESTION) {
      fresh = fresh.slice(0, MAX_ANSWERS_PER_QUESTION);
      overflow = true;
    }
    fresh.forEach((item) => {
      reveal(item, text);
      item.inclut.forEach((id) => {
        if (byId[id] && !byId[id].revealed) reveal(byId[id], text);
      });
      // "Any medicine taken?" : every drug the family knows about comes out, each with its own answer.
      item.avecReponse.forEach((id) => {
        if (byId[id] && !byId[id].revealed) { reveal(byId[id], text); extraAnswers.push(byId[id].reponse); }
      });
    });
    if (fresh.length > 0) context.last = fresh[fresh.length - 1];
    session.questions.push({ text, ids: fresh.map((item) => item.id) });
    if (fresh.length > 0) replies.push(fresh.map((item) => item.reponse).concat(extraAnswers).join(" "));
    else if (alreadyKnown.length > 0) replies.push(nextVariant(config.reponses.dejaDit));
    if (overflow) replies.push(nextVariant(config.reponses.tropDeQuestions));
    respond(replies, extra);
  }

  /** "Did you mean...?" : the family is unsure and offers what it understood. */
  function clarify(candidates, text, replies) {
    const box = el("div", "msg msg-sim clarify");
    box.append(el("span", "clarify-title", config.clarif.titre));
    const row = el("div", "clarify-row");
    candidates.forEach((item) => {
      const button = el("button", "clarify-btn", item.libelle);
      button.type = "button";
      button.addEventListener("click", () => {
        box.remove();
        captureQuestion("clarifie", text, [item.id]);
        answerWith([item], text, [], null);
      });
      row.append(button);
    });
    const other = el("button", "clarify-btn clarify-other", config.clarif.aucun);
    other.type = "button";
    other.addEventListener("click", () => {
      box.replaceWith(teachBlock(text));
    });
    row.append(other);
    box.append(row);
    session.questions.push({ text, ids: [] });
    replies.push(nextVariant(config.reponses.clarification));
    respond(replies, box);
  }

  /** Help the family understand: proposals + search + free "what I meant" text. Learns the phrase on this device. */
  function teachBlock(text) {
    const t = config.apprendre;
    const box = el("div", "msg msg-sim clarify teach");
    box.append(el("span", "clarify-title", t.titre));
    const row = el("div", "clarify-row");
    const choose = (item) => {
      box.remove();
      captureQuestion("clarifie", text, [item.id]);
      learnPhrase(text, item.id);
      shell.addMessage("hint", t.merci, t.merciTitre);
      answerWith([item], text, [], null);
    };
    suggestItems(items, text, 3).forEach((item) => {
      const button = el("button", "clarify-btn", item.libelle);
      button.type = "button";
      button.addEventListener("click", () => choose(item));
      row.append(button);
    });
    box.append(row);
    const search = el("input", "teach-search");
    search.type = "search";
    search.placeholder = t.recherche;
    const results = el("div", "clarify-row");
    search.addEventListener("input", () => {
      results.textContent = "";
      const q = normalize(search.value);
      if (q.length < 3) return;
      items.filter((item) => normalize(item.libelle + " " + item.rubrique).includes(q)).slice(0, 6).forEach((item) => {
        const button = el("button", "clarify-btn", item.libelle);
        button.type = "button";
        button.addEventListener("click", () => choose(item));
        results.append(button);
      });
    });
    box.append(search, results);
    const free = el("input", "teach-search");
    free.type = "text";
    free.placeholder = t.libre;
    const send = el("button", "clarify-btn clarify-other", t.envoyer);
    send.type = "button";
    send.addEventListener("click", () => {
      const meaning = free.value.trim();
      if (!meaning) return;
      captureQuestion("sens", text + " => " + meaning, []);
      box.remove();
      shell.addMessage("hint", t.recu, t.merciTitre);
    });
    box.append(free, send);
    return box;
  }

  /** The "not understood" reply is useful: it says what kind of question works and offers ideas. */
  function notUnderstood(text, replies, alreadyAsked) {
    session.questions.push({ text, ids: [] });
    replies.push(nextVariant(alreadyAsked ? config.reponses.dejaDit : config.reponses.nonCompris));
    const hint = el("div", "msg msg-hint not-understood");
    hint.append(document.createTextNode(config.reponses.nonComprisAide + " "));
    const more = el("button", "link-btn", config.idees.bouton);
    more.type = "button";
    more.addEventListener("click", () => { if (hooks.showIdeas) hooks.showIdeas(); });
    hint.append(more);
    const wrap = el("div", "teach-wrap");
    wrap.append(hint, teachBlock(text));
    respond(replies, wrap);
  }

  function logReport(text, answeredIds) { captureQuestion("signale", text, answeredIds); }

  /** A small link under an answer: "this answer does not match my question". */
  function reportLink(text, answeredIds) {
    const line = el("div", "report-line");
    const link = el("button", "link-btn", config.signalement.lien);
    link.type = "button";
    link.addEventListener("click", () => {
      logReport(text, answeredIds);
      line.textContent = config.signalement.merci;
    });
    line.append(link);
    return line;
  }

  shell.onSubmit = async (text) => {
    say("student", text);

    const detected = detectCommunication(text, config);
    Object.keys(detected).forEach((name) => {
      if (detected[name]) session.communication[name] = true;
    });

    const replies = [];
    if ((detected.salutation || detected.presentation) && !session.greeted) {
      session.greeted = true;
      replies.push(nextVariant(config.reponses.salutation));
    }

    // Age or name of the patient: answered from the case introduction.
    if (config.identite && hasKeyword(text, config.identite.motsCles)) {
      const identity = (state.caseData.introduction && state.caseData.introduction.patient && state.caseData.introduction.patient.identite) || "";
      const age = /(\d+)\s*ans/.exec(identity);
      session.questions.push({ text, ids: [] });
      replies.push(age ? "Elle a " + age[1] + " ans, docteur." : formatText(config.identite.reponse, { identite: identity }));
      respond(replies);
      return;
    }

    let result = understandQuestion(items, text, config, context);
    const learnedId = learnedItemId(text);
    if (learnedId && byId[learnedId]) result = { kind: "answer", items: [byId[learnedId]], candidates: [] };
    const isOpenQuestion = hasKeyword(text, config.questionsOuvertes || []);

    // A vague open question ("racontez-moi") makes the family tell the story.
    if (result.kind !== "answer" && isOpenQuestion) {
      const story = (step.recitSpontane || []).map((id) => byId[id]).filter((item) => item && !item.revealed).slice(0, OPEN_QUESTION_REVEAL_COUNT);
      if (story.length > 0) result = { kind: "answer", items: story, candidates: [] };
      else { notUnderstood(text, replies, true); return; }
    }

    // Nothing certain: the AI (when plugged in) may recognise the question; otherwise we ask or explain.
    let source = result.kind === "answer" ? "algorithme" : result.kind === "clarify" ? "algorithme (hésitation)" : "algorithme (rien trouvé)";
    if (result.kind !== "answer" && window.MedicsIA) {
      const stopWaiting = waitingDots();
      const picked = await askAnamnesisAI(text, items, context);
      stopWaiting();
      if (picked) { result = { kind: "answer", items: [picked], candidates: [] }; source = "IA (a reconnu la question)"; }
      else if (window.MedicsIA.lastError) source += " ; l'IA a échoué : " + window.MedicsIA.lastError;
      else source += " ; l'IA n'a pas su choisir";
    }
    if (diagnosticOn()) shell.addMessage("hint", "Réponse trouvée par : " + source, "Diagnostic");
    if (result.kind === "answer" && /^IA/.test(source)) captureQuestion("ia", text, result.items.map((item) => item.id));
    else if (result.kind === "clarify") captureQuestion("hesitation", text, result.candidates.map((item) => item.id));
    else if (result.kind !== "answer") captureQuestion("rien", text, []);

    if (result.kind === "answer") {
      answerWith(result.items, text, replies, reportLink(text, result.items.map((item) => item.id)));
    } else if (result.kind === "clarify") {
      clarify(result.candidates, text, replies);
    } else {
      notUnderstood(text, replies, false);
    }
  };

  return { detach() { alive = false; } };
}

function renderAnamnesis(step) {
  const ui = state.ui;
  const config = ui.anamnese;
  const items = buildAnamnesisItems(step, config);
  const byId = {};
  items.forEach((item) => { byId[item.id] = item; });

  const session = {
    items,
    questions: [],
    communication: { salutation: false, presentation: false, empathie: false, synthese: false },
    greeted: false,
    variant: 0,
    byId,
    context: { last: null },
    log: []
  };
  state.run.anamnesis = session;
  let active = true;
  let confirmBlock = null;

  // Notebook: notes taken during the interview, grouped by rubric
  const notebook = el("details", "notebook");
  const notebookCount = el("span", "notebook-count");
  const notebookSummary = el("summary", "notebook-summary");
  notebookSummary.append(el("span", "notebook-title", config.carnet.titre), notebookCount);
  const notebookBody = el("div", "notebook-body");
  notebook.append(notebookSummary, notebookBody);

  function renderNotebook() {
    const taken = items.filter((item) => item.revealed);
    notebookCount.textContent = formatText(config.carnet.compteur, { n: taken.length });
    notebookBody.innerHTML = "";
    if (taken.length === 0) {
      notebookBody.append(el("p", "notebook-empty", config.carnet.vide));
      return;
    }
    config.rubriques.forEach((rubrique) => {
      const notes = taken.filter((item) => item.rubrique === rubrique.id);
      const section = el("div", "notebook-section");
      section.append(el("h4", null, rubrique.titre));
      if (notes.length === 0) {
        section.append(el("p", "notebook-empty", "—"));
      } else {
        const list = el("ul");
        notes.forEach((item) => list.append(el("li", null, item.note)));
        section.append(list);
      }
      notebookBody.append(section);
    });
  }
  renderNotebook();

  const shell = createShell(step, {
    instruction: ui.consignes.etape1_anamnese,
    placeholder: ui.placeholders.etape1_anamnese,
    extra: notebook,
    hint: () => buildAnamnesisHint(items, config, step)
  });

  shell.addMessage("scene", step.presentationInitiale);
  session.log.push({ kind: "scene", text: step.presentationInitiale, title: null });
  if (step.accueil) {
    shell.addMessage("sim", step.accueil, ui.libellesMessages.famille);
    session.log.push({ kind: "sim", text: step.accueil, title: ui.libellesMessages.famille });
  }

  const interview = attachInterview(shell, session, step, { onChange: renderNotebook, showIdeas: () => { ideas.open = true; ideas.scrollIntoView({ block: "nearest", behavior: "smooth" }); } });

  // Ideas of questions (beginner help): standard questions not asked yet, as examples to adapt.
  const ideas = el("details", "ideas");
  ideas.append(el("summary", "ideas-summary", config.idees.bouton));
  const ideasBody = el("div", "ideas-body");
  ideas.append(ideasBody);
  function renderIdeas() {
    ideasBody.innerHTML = "";
    ideasBody.append(el("p", "ideas-help", config.idees.consigne));
    const pool = items.filter((item) => item.standard && !item.revealed && item.questionExemple);
    const seen = new Set();
    const picks = [];
    pool.forEach((item) => {
      if (picks.length >= 5 || seen.has(item.rubrique)) return;
      seen.add(item.rubrique);
      picks.push(item);
    });
    if (picks.length === 0) { ideasBody.append(el("p", "ideas-help", config.idees.vide)); return; }
    picks.forEach((item) => {
      const chip = el("button", "idea-chip", item.questionExemple);
      chip.type = "button";
      chip.addEventListener("click", () => {
        if (shell.input) { shell.input.value = item.questionExemple; shell.input.focus(); }
      });
      ideasBody.append(chip);
    });
  }
  renderIdeas();
  ideas.addEventListener("toggle", () => { if (ideas.open) renderIdeas(); });
  shell.card.insertBefore(ideas, shell.card.querySelector(".chat"));

  // The student decides when the history is complete (remarks come at the debriefing).
  shell.nextButton.textContent = config.boutonTerminer;
  shell.showNext();
  shell.onNext = () => {
    if (confirmBlock) return false;
    confirmBlock = el("div", "msg msg-warn confirm-block");
    confirmBlock.append(el("span", "confirm-text", config.confirmation.texte));
    const buttons = el("div", "confirm-actions");
    const yes = el("button", "btn btn-primary", config.confirmation.oui);
    yes.type = "button";
    yes.addEventListener("click", () => {
      active = false;
      interview.detach();
      goToStep(state.stepIndex + 1);
    });
    const no = el("button", "btn btn-ghost", config.confirmation.non);
    no.type = "button";
    no.addEventListener("click", () => {
      confirmBlock.remove();
      confirmBlock = null;
      if (shell.input) shell.input.focus();
    });
    buttons.append(yes, no);
    confirmBlock.append(buttons);
    shell.addBlock(confirmBlock);
    confirmBlock.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return false;
  };
}

/* ------------------------------------------------------------------ */
/* Step 2 – physical exam                                             */
/* ------------------------------------------------------------------ */

/** Builds the physical exam (body map, tools, notebook) inside `host`. */
function setupPhysicalExam(step, shell, host, onChange, onFind) {
  const ui = state.ui;
  const config = ui.examenPhysique;

  const items = buildExamItems(step, config);
  state.run.exam = { items };

  // Body map: tool first, then a zone
  let activeTool = config.outils[0].id;
  let activeZone = null;
  const box = el("div", "exam-box");

  const mapWrap = el("div", "body-wrap");
  const map = el("div", "body-map");
  mapWrap.append(map);
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 200 300");
  svg.setAttribute("class", "body-svg");
  svg.setAttribute("aria-hidden", "true");
  [["circle", { cx: 100, cy: 30, r: 26 }], ["rect", { x: 90, y: 54, width: 20, height: 14 }],
    ["rect", { x: 48, y: 64, width: 104, height: 134, rx: 28 }], ["rect", { x: 6, y: 70, width: 34, height: 128, rx: 17 }],
    ["rect", { x: 160, y: 70, width: 34, height: 128, rx: 17 }], ["rect", { x: 56, y: 198, width: 40, height: 100, rx: 18 }],
    ["rect", { x: 104, y: 198, width: 40, height: 100, rx: 18 }]].forEach(([tag, attrs]) => {
    const shape = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach((name) => shape.setAttribute(name, String(attrs[name])));
    svg.append(shape);
  });
  map.append(svg);

  const zoneButtons = [];
  function addZoneButton(zone, spot, container) {
    const button = el("button", "zone-btn");
    button.type = "button";
    button.setAttribute("aria-label", spot.nom || zone.nom);
    if (spot.w) {
      button.style.left = spot.l + "px";
      button.style.top = spot.t + "px";
      button.style.width = spot.w + "px";
      button.style.height = spot.h + "px";
    }
    button.addEventListener("click", () => selectZone(zone.id));
    zoneButtons.push({ zoneId: zone.id, button });
    container.append(button);
  }
  config.zones.forEach((zone) => zone.boites.forEach((spot) => addZoneButton(zone, spot, map)));
  const station = el("div", "exam-station");
  const mapCol = el("div", "station-map");
  mapCol.append(mapWrap);

  let generalRow = null;
  const generalZone = config.zones.find((zone) => zone.boites.length === 0);
  if (generalZone) {
    const wide = el("div", "zone-general-row");
    addZoneButton(generalZone, { nom: config.zoneGenerale }, wide);
    wide.querySelector("button").textContent = config.zoneGenerale;
    wide.querySelector("button").className = "zone-btn zone-general";
    generalRow = wide;
  }
  if (generalRow) mapCol.append(generalRow);

  const result = el("div", "exam-result");
  result.setAttribute("aria-live", "polite");
  const resultTitle = el("span", "exam-result-title", config.resultatTitre);
  const resultBody = el("div", "exam-result-body", config.resultatVide);
  result.append(resultTitle, resultBody);

  const tools = el("div", "tool-row");
  const toolButtons = [];
  config.outils.forEach((tool) => {
    const button = el("button", "tool-btn");
    button.type = "button";
    button.append(iconSvg(tool.icone, 22), el("span", "tool-name", tool.nom));
    button.addEventListener("click", () => selectTool(tool.id));
    toolButtons.push({ id: tool.id, button });
    tools.append(button);
  });
  station.append(mapCol, tools);
  box.append(station, result);
  host.append(box);

  // Notebook of what has been found so far
  const book = el("details", "notebook exam-book");
  book.setAttribute("open", "");
  const bookSummary = el("summary", "notebook-summary");
  const bookCount = el("span", "notebook-count", "0");
  bookSummary.append(el("span", "notebook-title", config.carnetTitre), bookCount);
  const bookBody = el("div", "notebook-body");
  book.append(bookSummary, bookBody); // kept in memory only: the feed of the page replaces the visible notebook

  function renderBook() {
    bookBody.innerHTML = "";
    const done = items.filter((item) => item.done);
    bookCount.textContent = String(done.length);
    if (done.length === 0) {
      bookBody.append(el("p", "notebook-empty", config.carnetVide));
      return;
    }
    config.regions.forEach((region) => {
      const rows = done.filter((item) => item.region === region.id);
      if (rows.length === 0) return;
      const section = el("div", "notebook-section");
      section.append(el("h4", null, region.libelle));
      const list = el("ul");
      rows.forEach((item) => {
        const li = el("li");
        li.append(el("strong", null, item.libelle + " : "), document.createTextNode(item.resultat));
        list.append(li);
      });
      section.append(list);
      bookBody.append(section);
    });
  }

  function refreshButtons() {
    zoneButtons.forEach((entry) => entry.button.classList.toggle("active", entry.zoneId === activeZone));
    toolButtons.forEach((entry) => entry.button.classList.toggle("active", entry.id === activeTool));
  }

  function applyExam() {
    refreshButtons();
    if (activeZone === null) return;
    const zone = config.zones.find((candidate) => candidate.id === activeZone);
    const tool = config.outils.find((candidate) => candidate.id === activeTool);
    resultTitle.textContent = zone.nom + " · " + tool.nom;
    resultBody.innerHTML = "";
    const found = examItemsFor(items, activeZone, activeTool, config);
    if (found.length === 0) {
      resultBody.textContent = config.rienOutil;
      return;
    }
    found.forEach((item) => {
      const row = el("p", "exam-line");
      row.append(el("strong", null, item.libelle + " : "), document.createTextNode(item.resultat));
      resultBody.append(row);
      if (item.media && item.media.length) resultBody.append(mediaNode(item.media));
      if (!item.done) { item.done = true; onFind(item); }
    });
    renderBook();
    onChange();
  }

  function selectTool(toolId) { activeTool = toolId; applyExam(); }
  function selectZone(zoneId) { activeZone = zoneId; applyExam(); }

  renderBook();
  refreshButtons();

  // Leaving without any key maneuver costs points, then reveals them.
  function leave() {
    if (hasDoneKeyManeuver(items) || state.run.exam.penalized) return true;
    const malus = step.malusSiOubli || 0;
    state.run.exam.penalized = true;
    changeScore(-malus, config.journalOubli);
    items.filter((item) => item.pertinence === "cle").forEach((item) => {
      if (!item.done) shell.addMessage("hint", item.resultat, item.libelle);
      item.done = true;
      item.revealedByMalus = true;
    });
    renderBook();
    onChange();
    shell.addMessage("danger", formatText(config.messageAucuneCle, { points: malus }));
    return false; // stay one more moment so the student reads the results
  }

  return { leave };
}

/* ------------------------------------------------------------------ */
/* Step 3 – paraclinical work-up                                      */
/* ------------------------------------------------------------------ */

/** Builds the work-up request form and its logic inside `host`. */
function setupWorkup(step, shell, host, onChange) {
  const ui = state.ui;
  const config = ui.bilan;
  const panel = el("div", "bilan-panel");
  host.append(panel);

  const priorityExams = Object.keys(step.examensValides).map((key) =>
    Object.assign({ key }, step.examensValides[key]));
  const acceptableExams = step.examensAcceptables || [];
  const foundKeys = new Set();
  const doneAcceptable = new Set();
  const penalizedInputs = new Set();
  const penalizedPrerequisites = new Set();
  let completeAnnounced = false;

  const record = {
    priority: priorityExams.map((exam) => ({
      key: exam.key, libelle: exam.libelle, resultat: exam.resultat, pourquoi: exam.pourquoi || "", found: false
    })),
    acceptable: [],
    useless: [],
    blocked: []
  };
  state.run.workup = record;

  /** An exam with a prerequisite needs at least one exam of the required group first. */
  function prerequisiteMet(exam) {
    if (!exam.prerequis) return true;
    return priorityExams.some((other) =>
      other.groupeAlternatif === exam.prerequis.groupe && foundKeys.has(other.key));
  }

  /** Complete = every standalone exam found + one exam of each alternative group. */
  function isComplete() {
    const groups = {};
    for (let i = 0; i < priorityExams.length; i += 1) {
      const exam = priorityExams[i];
      if (exam.groupeAlternatif) {
        groups[exam.groupeAlternatif] = groups[exam.groupeAlternatif] || foundKeys.has(exam.key);
      } else if (!foundKeys.has(exam.key)) {
        return false;
      }
    }
    return Object.keys(groups).every((group) => groups[group]);
  }

  /** Handles one request (typed text, or one catalogue entry with its normal result). */
  function processRequest(text, entry) {
    let matchedAny = false;

    // Exams with a prerequisite are handled last, so "scanner puis PL" in one request works.
    const ordered = priorityExams.filter((exam) => !exam.prerequis)
      .concat(priorityExams.filter((exam) => exam.prerequis));

    ordered.forEach((exam) => {
      if (!hasKeyword(text, exam.motsCles)) return;
      matchedAny = true;
      if (foundKeys.has(exam.key)) {
        shell.addMessage("warn", ui.messages.examenDejaFait);
        return;
      }
      if (!prerequisiteMet(exam)) {
        let message = exam.prerequis.message;
        if (!penalizedPrerequisites.has(exam.key)) {
          penalizedPrerequisites.add(exam.key);
          changeScore(-exam.prerequis.malus, exam.prerequis.libelleJournal);
          message += " " + formatText(ui.messages.prerequisPenalite, { points: exam.prerequis.malus });
          record.blocked.push({ libelle: exam.libelle, message: exam.prerequis.message, malus: exam.prerequis.malus });
        }
        shell.addMessage("danger", message);
        return;
      }
      foundKeys.add(exam.key);
      const found = record.priority.find((entry) => entry.key === exam.key);
      found.found = true;
      found.valeurs = exam.valeurs || null;
      found.media = exam.media || null;
      shell.addResult(exam.libelle || ui.libellesMessages.resultat, exam.resultat, exam.valeurs, exam.media);
    });

    acceptableExams.forEach((exam) => {
      if (!hasKeyword(text, exam.motsCles)) return;
      matchedAny = true;
      if (doneAcceptable.has(exam.nom)) {
        shell.addMessage("warn", ui.messages.examenDejaFait);
        return;
      }
      doneAcceptable.add(exam.nom);
      const catalog = config.categories.flatMap((category) => category.examens);
      const catalogEntry = entry || catalog.find((e) => e.nom === exam.nom);
      // A group exam ("Bilan sanguin standard") shows the normal values of the catalogue exams it covers.
      const covered = entry ? [entry] : (exam.catalogue || []).map((id) => catalog.find((e) => e.id === id)).filter(Boolean);
      const shownValues = exam.valeurs || (!exam.resultat && covered.length ? [].concat(...covered.map((e) => e.valeurs || [])) : null);
      const shownResult = exam.resultat || (covered.length ? covered.map((e) => e.normal).filter(Boolean).join(" ") : "") || (catalogEntry && catalogEntry.normal) || ui.messages.examenNormal;
      record.acceptable.push({ nom: exam.nom, resultat: shownResult, valeurs: shownValues, media: exam.media || null, malus: exam.malus || 0 });
      shell.addResult(exam.nom, shownResult, shownValues, exam.media);
      if (exam.malus > 0) changeScore(-exam.malus, ui.journal.examenInutile + " : " + exam.nom);
    });

    if (!matchedAny) {
      const normalized = normalize(text);
      if (normalized.length >= 2 && !penalizedInputs.has(normalized)) {
        penalizedInputs.add(normalized);
        record.useless.push({ nom: text, resultat: (entry && entry.normal) || "", valeurs: (entry && entry.valeurs) || null, malus: step.malusExamenInutile });
        changeScore(-step.malusExamenInutile, ui.journal.examenInutile + " : " + text);
        // A catalogue exam that is not useful here still returns a normal result.
        if (entry && entry.normal) shell.addResult(entry.nom, entry.normal, entry.valeurs, entry.media);
        shell.addMessage("danger", formatText(ui.messages.examenInutile, { points: step.malusExamenInutile }));
      } else {
        shell.addMessage("warn", ui.messages.examenNonReconnu);
      }
    }
  }

  function checkComplete() {
    onChange("sent");
    if (isComplete() && !completeAnnounced) {
      completeAnnounced = true;
      if (learningOn()) shell.addMessage("good", ui.messages.bilanComplet);
      shell.showNext();
    }
  }

  shell.onSubmit = (text) => {
    shell.addMessage("student", text);
    processRequest(text);
    checkComplete();
  };

  // Request form: pick exams by category, then send the whole request.
  const selected = [];          // names, in the order they were ticked
  const sent = new Set();
  let activeCategory = config.categories[0].id;

  const hint = el("p", "bilan-hint", config.consigne);
  const tabs = el("div", "bilan-tabs");
  const list = el("div", "bilan-list");
  const basket = el("div", "bilan-basket");
  const basketText = el("span", "bilan-basket-text", config.aucuneSelection);
  const sendButton = el("button", "btn btn-blue bilan-send");
  sendButton.type = "button";
  basket.append(basketText, sendButton);
  // Search across all categories (long catalogue: gas analysis, radiography, ECG...).
  const search = el("input", "input bilan-search");
  search.type = "search";
  search.placeholder = config.rechercher || "";
  search.setAttribute("aria-label", config.rechercher || "");
  let query = "";
  search.addEventListener("input", () => { query = search.value; renderPanel(); });
  panel.append(hint, search, tabs, list, basket);

  function renderPanel() {
    tabs.innerHTML = "";
    list.innerHTML = "";
    config.categories.forEach((category) => {
      const count = category.examens.filter((exam) => selected.includes(exam.nom)).length;
      const tab = el("button", "bilan-tab" + (category.id === activeCategory ? " active" : ""));
      tab.type = "button";
      tab.append(document.createTextNode(category.nom));
      if (count > 0) tab.append(el("span", "bilan-tab-count", String(count)));
      tab.addEventListener("click", () => { activeCategory = category.id; renderPanel(); });
      tabs.append(tab);
    });
    const needle = normalize(query);
    const category = config.categories.find((entry) => entry.id === activeCategory);
    const shown = needle
      ? config.categories.flatMap((cat) => cat.examens.map((exam) => ({ exam, cat }))).filter((x) => normalize(x.exam.nom).includes(needle))
      : category.examens.map((exam) => ({ exam, cat: category }));
    if (needle && !shown.length) list.append(el("p", "bilan-hint", config.aucunExamen || ""));
    tabs.hidden = !!needle;
    shown.forEach(({ exam, cat }) => {
      const isSent = sent.has(exam.nom);
      const isOn = selected.includes(exam.nom);
      const chip = el("button", "bilan-chip" + (isOn ? " on" : "") + (isSent ? " sent" : ""));
      chip.type = "button";
      chip.setAttribute("aria-pressed", isOn ? "true" : "false");
      chip.append(el("span", "bilan-box", isSent || isOn ? "✓" : ""), el("span", "bilan-name", exam.nom));
      if (needle) chip.append(el("small", "bilan-cat", cat.nom));
      if (isSent) {
        chip.disabled = true;
        chip.append(el("span", "bilan-sent", config.demande));
      } else {
        chip.addEventListener("click", () => {
          const at = selected.indexOf(exam.nom);
          if (at >= 0) selected.splice(at, 1); else selected.push(exam.nom);
          renderPanel();
        });
      }
      list.append(chip);
    });
    basketText.textContent = selected.length ? selected.join(", ") : config.aucuneSelection;
    sendButton.textContent = formatText(config.boutonDemander, { n: selected.length });
    sendButton.disabled = selected.length === 0;
  }

  sendButton.addEventListener("click", () => {
    if (selected.length === 0) return;
    const names = selected.slice();
    const entryOf = (name) => config.categories.flatMap((category) => category.examens).find((exam) => exam.nom === name);
    shell.addMessage("student", config.prefixeDemande + names.join(", "));
    // Exams that need a precaution first (e.g. lumbar puncture) are processed last.
    const needsPrerequisite = (name) => matchWorkup(step, name).priority.some((key) => step.examensValides[key].prerequis);
    names.filter((name) => !needsPrerequisite(name)).concat(names.filter(needsPrerequisite)).forEach((name) => {
      sent.add(name);
      processRequest(name, entryOf(name));
    });
    selected.length = 0;
    renderPanel();
    checkComplete();
  });
  renderPanel();
  return { isComplete, requestedCount: () => sent.size };
}

/* ------------------------------------------------------------------ */
/* Step 2 – examination page: clinical exam + work-up in one place     */
/* ------------------------------------------------------------------ */

function renderExamination(step) {
  const ui = state.ui;
  const step3 = state.caseData.etapes.etape3_paraclinique;
  const labels = ui.examenPage;
  let activeTab = "clinique";

  const wrapper = el("div", "exam-page");
  const shell = createShell(step, {
    instruction: [ui.consignes.etape2_examen_physique, ui.examenPhysique.consigneCarte],
    placeholder: ui.placeholders.etape3_paraclinique,
    extra: wrapper,
    hint: () => (activeTab === "clinique" ? step.aide : step3.aide)
  });

  // Findings live in the patient file only. The chat area keeps notices (warnings, hints);
  // requests and results of the work-up stay inside the work-up panel where they are asked.
  const notices = shell.chat;
  notices.classList.add("exam-notices");
  const bilanResults = el("div", "chat exam-results");
  const rawAdd = shell.addMessage;
  shell.addMessage = (kind, text, title) => {
    if (kind !== "sim" && kind !== "student") return rawAdd(kind, text, title);
    const bubble = el("div", "msg msg-" + kind);
    if (title) bubble.append(el("span", "msg-title", title));
    bubble.append(document.createTextNode(text));
    bilanResults.append(bubble);
    if (bubble.scrollIntoView) bubble.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return bubble;
  };

  // Tabs: the clinical exam (body map + tools stay in view) and the work-up.
  const tabs = el("div", "exam-tabs");
  const tabClinique = el("button", "exam-tab");
  const tabBilan = el("button", "exam-tab");
  [tabClinique, tabBilan].forEach((tab) => { tab.type = "button"; tabs.append(tab); });
  const panelClinique = el("div", "exam-panel");
  const panelBilan = el("div", "exam-panel");
  const dock = el("div", "exam-dock");
  dock.append(shell.actions);
  wrapper.append(tabs, panelClinique, panelBilan, notices, dock);

  const form = shell.card.querySelector(".form");
  let physical = null;
  let workup = null;

  function refresh() {
    [[tabClinique, labels.ongletClinique, "clinique"], [tabBilan, labels.ongletBilan, "bilan"]].forEach(([tab, name, id]) => {
      tab.textContent = name;
      tab.classList.toggle("active", activeTab === id);
      tab.setAttribute("aria-pressed", activeTab === id ? "true" : "false");
    });
    panelClinique.hidden = activeTab !== "clinique";
    panelBilan.hidden = activeTab !== "bilan";
    refreshSideTabs();
  }
  tabClinique.addEventListener("click", () => { activeTab = "clinique"; refresh(); });
  tabBilan.addEventListener("click", () => { activeTab = "bilan"; refresh(); });

  physical = setupPhysicalExam(step, shell, panelClinique, refresh, () => {});
  workup = setupWorkup(step3, shell, panelBilan, refresh);
  panelBilan.append(bilanResults);
  if (form) panelBilan.append(form); // the typed request lives with the request form
  refresh();

  // Leaving: the physical exam rule applies (no key maneuver = penalty, shown once).
  let warnedMissing = false;
  shell.showNext();
  shell.nextButton.textContent = labels.boutonContinuer;
  shell.onNext = () => {
    if (!physical.leave()) {
      activeTab = "clinique";
      refresh();
      return false;
    }
    // Leaving without the priority work-up is allowed after one warning.
    if (!workup.isComplete() && !warnedMissing) {
      warnedMissing = true;
      shell.addMessage("warn", labels.bilanIncomplet);
      refresh();
      return false;
    }
    closeDossier();
    return true;
  };
}

/* ------------------------------------------------------------------ */
/* Step 4 – diagnosis                                                 */
/* ------------------------------------------------------------------ */

function renderDiagnosis(step) {
  const ui = state.ui;
  const labels = ui.diagnostic;
  const panel = el("div", "dx-panel");
  const shell = createShell(step, {
    instruction: [step.question, labels.consigne],
    withForm: false,
    extra: panel
  });
  // The structured list replaces the typed form, so the "next" button is the only way out.
  const expected = step.diagnosticsAttendus;
  const foundDiagnoses = new Set();
  let validations = 0;
  let answerRevealed = false;

  shell.correction = (box) => {
    box.append(el("h3", "learn-sub", labels.correctionTitre || "Diagnostics attendus"));
    const ul = el("ul", "points");
    expected.forEach((diagnosis) => {
      const found = foundDiagnoses.has(diagnosis.nom);
      ul.append(el("li", "point", (found ? "✓ " : "✗ ") + diagnosis.nom));
    });
    box.append(ul);
    const evoked = step.diagnosticsEvoques || [];
    if (evoked.length) {
      box.append(el("h3", "learn-sub", labels.correctionEcartes || "À discuter et écarter"));
      const ul2 = el("ul", "points");
      evoked.forEach((d) => ul2.append(el("li", "point", d.nom + (d.commentaire ? " : " + d.commentaire : ""))));
      box.append(ul2);
    }
  };

  const list = el("div", "dx-list");
  panel.append(list);
  const inputs = [];

  function addLine(focus) {
    const row = el("div", "dx-line");
    row.append(el("span", "dx-dash", "–"));
    const input = el("input", "input dx-input");
    input.type = "text";
    input.placeholder = labels.placeholder;
    input.setAttribute("aria-label", labels.placeholder + " " + (inputs.length + 1));
    input.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); validate(); } });
    row.append(input);
    if (inputs.length > 0) {
      const remove = el("button", "dx-remove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", labels.retirer);
      remove.addEventListener("click", () => {
        inputs.splice(inputs.indexOf(input), 1);
        row.remove();
      });
      row.append(remove);
    }
    inputs.push(input);
    list.append(row);
    if (focus) input.focus({ preventScroll: true });
  }
  addLine(false);

  const add = el("button", "btn btn-ghost dx-add", "+ " + labels.ajouter);
  add.type = "button";
  add.addEventListener("click", () => { if (inputs.length < 6) addLine(true); });
  const validateButton = el("button", "btn btn-blue dx-validate", labels.valider);
  validateButton.type = "button";
  panel.append(add, validateButton);
  panel.append(el("p", "dx-hint dx-tip", labels.dossierRappel));

  const expectedNames = () => expected.map((diagnosis) => diagnosis.nom).join(", ");

  function revealAnswer() {
    answerRevealed = true;
    shell.addMessage("sim", ui.messages.diagnosticsReponse + " " + expectedNames());
    let totalLost = 0;
    expected.forEach((diagnosis) => {
      if (foundDiagnoses.has(diagnosis.nom)) return;
      totalLost += diagnosis.points;
      state.run.missedDiagnoses.push(diagnosis.nom);
      changeScore(-diagnosis.points, ui.journal.diagnosticManque + " : " + diagnosis.nom);
    });
    if (totalLost > 0) shell.addMessage("warn", formatText(ui.messages.diagnosticsPenalite, { points: totalLost }));
  }

  function validate() {
    const lines = inputs.map((input) => input.value);
    const results = evaluateDiagnosisLines(lines, step);
    if (results.length === 0) {
      shell.addMessage("warn", labels.aucune);
      return;
    }
    validations += 1;
    const quiet = !learningOn(); // normal mode: no right/wrong during the step, everything comes at the debrief
    results.forEach((result) => {
      state.run.diagnoses.push(result.text + " (" + result.status + ")");
      shell.addMessage("student", "– " + result.text);
      if (result.status === "retained") {
        foundDiagnoses.add(result.diagnosis.nom);
        const detail = state.run.diagnosisDetail[result.diagnosis.nom] || (state.run.diagnosisDetail[result.diagnosis.nom] = { typed: [], precise: false });
        detail.typed.push(result.text);
        const grading = result.diagnosis.gradation;
        if (grading && hasKeyword(result.text, grading.motsCles || [])) detail.precise = true;
      }
      if (quiet) return;
      if (result.status === "retained") {
        shell.addMessage("good", ui.messages.diagnosticTrouve + " " + result.diagnosis.nom, labels.retenu);
      } else if (result.status === "evoked") {
        shell.addMessage("hint", result.diagnosis.commentaire, labels.evoque + " : " + result.diagnosis.nom);
      } else {
        shell.addMessage("warn", labels.nonRetenuTexte, labels.nonRetenu + " : " + result.text);
      }
    });
    inputs.forEach((input) => { input.value = ""; });
    if (quiet) {
      shell.addMessage("hint", labels.enregistre, labels.enregistreTitre);
    } else {
      const missing = expected.length - foundDiagnoses.size;
      if (missing === 0) shell.addMessage("good", labels.tous);
      else shell.addMessage("warn", formatText(labels.reste, { n: missing }) + " " + labels.resteFin);
    }
    shell.showNext();
  }
  validateButton.addEventListener("click", validate);

  // Leaving with diagnoses still missing: the answer is shown once and counted.
  shell.onNext = () => {
    if (foundDiagnoses.size === expected.length || answerRevealed) return true;
    if (!learningOn()) {
      // Normal mode: missing diagnoses are counted silently and explained at the debrief.
      answerRevealed = true;
      expected.forEach((diagnosis) => {
        if (foundDiagnoses.has(diagnosis.nom)) return;
        state.run.missedDiagnoses.push(diagnosis.nom);
        changeScore(-diagnosis.points, ui.journal.diagnosticManque + " : " + diagnosis.nom);
      });
      return true;
    }
    revealAnswer();
    return false;
  };
}

/* ------------------------------------------------------------------ */
/* Step 5 – treatment                                                 */
/* ------------------------------------------------------------------ */

function renderTreatment(step) {
  const ui = state.ui;
  const cfg = ui.traitement;
  const panel = el("div", "tx-panel");
  const shell = createShell(step, {
    instruction: ui.consignes.etape5_traitement,
    placeholder: cfg.autrePlaceholder,
    extra: panel
  });

  const groups = step.groupesTraitement;
  const coveredGroups = new Set();
  const fatal = step.erreursFatales || { motsCles: [], punition: 0, message: "" };
  const penalizedFatalInputs = new Set();
  const expectedGoals = step.objectifsAttendus || ["cause"];
  shell.correction = (box) => {
    box.append(el("h3", "learn-sub", cfg.correctionTitre || "Traitement attendu"));
    const ul = el("ul", "points");
    groups.forEach((group) => ul.append(el("li", "point", (coveredGroups.has(group.libelle) ? "✓ " : "✗ ") + group.libelle)));
    box.append(ul);
  };
  const prescribed = new Map();   // drug id -> drug
  const chosenGoals = new Set();
  // Remarks on the prescription are held back until the debrief (they would bias the student's reasoning),
  // except in learning mode where immediate feedback is the point.
  const remark = (kind, text, title) => { if (learningOn()) shell.addMessage(kind, text, title); };
  const syncBilan = () => {
    state.run.treatmentReview = {
      groups: groups.map((group) => ({ libelle: group.libelle, covered: coveredGroups.has(group.libelle) })),
      chosen: Array.from(chosenGoals),
      expected: expectedGoals.slice(),
      covered: Array.from(coveredGoals()),
      drugs: Array.from(prescribed.values()).map((drug) => drug.nom)
    };
  };
  let activeClass = "";
  let query = "";

  const sex = patientSex() === "F" ? "F" : "M";
  const reactionText = (text) => text
    .replace("{Pat}", cfg.patient[sex])
    .replace("(e)", sex === "F" ? "e" : "");

  // --- Objectives
  const goalsBox = el("details", "tx-goals");
  goalsBox.append(el("summary", null, cfg.objectifsTitre));
  goalsBox.append(el("p", "tx-help", cfg.objectifsAide));
  const goalRow = el("div", "tx-chips");
  const goalButtons = new Map();
  cfg.objectifs.forEach((goal) => {
    const button = el("button", "tx-chip tx-goal");
    button.type = "button";
    button.append(el("strong", null, goal.libelle), el("small", null, goal.aide));
    button.addEventListener("click", () => {
      if (chosenGoals.has(goal.id)) chosenGoals.delete(goal.id); else chosenGoals.add(goal.id);
      paintGoals();
      syncBilan();
    });
    goalButtons.set(goal.id, button);
    goalRow.append(button);
  });
  const checkGoals = el("button", "btn btn-ghost tx-check", cfg.faireLePoint);
  checkGoals.type = "button";
  goalsBox.append(goalRow);
  if (learningOn()) goalsBox.append(checkGoals);

  const coveredGoals = () => {
    const covered = new Set();
    prescribed.forEach((drug) => drug.objectifs.forEach((id) => covered.add(id)));
    return covered;
  };
  function paintGoals() {
    const covered = coveredGoals();
    goalButtons.forEach((button, id) => {
      button.classList.toggle("on", chosenGoals.has(id));
      button.classList.toggle("covered", covered.has(id));
      button.setAttribute("aria-pressed", chosenGoals.has(id) ? "true" : "false");
    });
  }
  checkGoals.addEventListener("click", () => {
    const covered = coveredGoals();
    const label = (id) => (cfg.objectifs.find((goal) => goal.id === id) || {}).libelle || id;
    let problems = 0;
    chosenGoals.forEach((id) => {
      if (!covered.has(id)) { problems += 1; shell.addMessage("warn", cfg.objectifSansTraitement + " " + label(id)); }
    });
    expectedGoals.forEach((id) => {
      if (!chosenGoals.has(id)) { problems += 1; shell.addMessage("hint", cfg.objectifOublie + " " + label(id)); }
    });
    if (problems === 0) shell.addMessage("good", cfg.tousObjectifsOk);
  });

  // --- Search + classes + list
  const search = el("input", "input tx-search");
  search.type = "search";
  search.placeholder = cfg.rechercher;
  search.setAttribute("aria-label", cfg.rechercher);
  const classRow = el("div", "tx-classes");
  const classButtons = [];
  [{ id: "", nom: cfg.toutes }].concat(cfg.classes).forEach((cl) => {
    const button = el("button", "tx-class", cl.nom);
    button.type = "button";
    button.addEventListener("click", () => { activeClass = cl.id; paintList(); });
    classButtons.push({ id: cl.id, button });
    classRow.append(button);
  });
  const list = el("div", "tx-list");
  const rx = el("div", "tx-rx");
  const doseHost = el("div", "dose-host");
  const doseLabels = new Map();   // drug id -> chosen dose label

  function paintList() {
    classButtons.forEach((entry) => entry.button.classList.toggle("active", entry.id === activeClass));
    list.innerHTML = "";
    const needle = normalize(query);
    const shown = cfg.medicaments.filter((drug) => {
      if (activeClass && drug.classe !== activeClass) return false;
      return !needle || normalize(drug.nom + " " + drug.motsCles.join(" ")).includes(needle);
    });
    if (shown.length === 0) list.append(el("p", "tx-help", cfg.aucunResultat));
    shown.forEach((drug) => {
      const button = el("button", "tx-drug" + (prescribed.has(drug.id) ? " done" : ""));
      button.type = "button";
      const cl = cfg.classes.find((entry) => entry.id === drug.classe);
      button.append(el("strong", null, drug.nom), el("small", null, cl ? cl.nom : ""));
      if (prescribed.has(drug.id)) button.append(el("span", "tx-tick", "✓"));
      button.addEventListener("click", () => prescribe(drug));
      list.append(button);
    });
  }
  function paintRx() {
    rx.innerHTML = "";
    rx.append(el("h3", null, cfg.prescription));
    if (prescribed.size === 0) { rx.append(el("p", "tx-help", cfg.prescriptionVide)); return; }
    const row = el("div", "tx-chips");
    prescribed.forEach((drug) => row.append(el("span", "tx-pill", drug.nom + (doseLabels.has(drug.id) ? " · " + doseLabels.get(drug.id) : ""))));
    rx.append(row);
  }
  search.addEventListener("input", () => { query = search.value; paintList(); });
  panel.append(goalsBox, search, classRow, list, rx, doseHost);

  // --- Scoring (shared by drugs and free text)
  function evaluate(text, fromCatalogue) {
    // Fatal error always takes priority over correct items in the same answer.
    if (containsFatalKeyword(text, fatal.motsCles)) {
      const normalized = normalize(text);
      if (!penalizedFatalInputs.has(normalized)) {
        penalizedFatalInputs.add(normalized);
        changeScore(-fatal.punition, ui.journal.erreurFatale);
        flashMonitorAlarm();
      }
      shell.addMessage("danger", fatal.message, formatText(ui.messages.erreurFataleTitre, { points: fatal.punition }));
      return;
    }
    let matchedAny = false;
    groups.forEach((group) => {
      if (!hasKeyword(text, group.motsCles)) return;
      matchedAny = true;
      if (!coveredGroups.has(group.libelle)) {
        coveredGroups.add(group.libelle);
        remark("good", ui.messages.traitementTrouve + " " + group.libelle);
      }
    });
    if (coveredGroups.size === groups.length) {
      remark("good", ui.messages.traitementComplet);
    } else if (matchedAny) {
      remark("warn", ui.messages.traitementPartiel);
    } else if (!fromCatalogue) {
      remark("warn", ui.messages.traitementNonReconnu);
    }
    syncBilan();
  }

  function prescribe(drug) {
    if (prescribed.has(drug.id)) {
      shell.addMessage("warn", cfg.dejaPrescrit + " " + drug.nom);
      return;
    }
    const override = (step.effetsMedicaments || {})[drug.id] || {};
    prescribed.set(drug.id, override.objectifs ? Object.assign({}, drug, { objectifs: override.objectifs }) : drug);
    state.run.treatments.push(drug.nom);
    shell.addMessage("student", "+ " + drug.nom);
    // The patient reacts: a message in the dialogue and, when it applies, a visible change on the monitor.
    const reaction = override.reaction !== undefined ? override.reaction : drug.reaction;
    const effets = override.effets !== undefined ? override.effets : drug.effets;
    if (reaction) shell.addMessage("sim", reactionText(reaction), cfg.effetTitre);
    effets.forEach(shiftVital);
    evaluate(drug.nom + " " + drug.motsCles.join(" "), true);
    if (typeof Doses !== "undefined" && Doses) {
      const justified = drug.objectifs.some((id) => expectedGoals.includes(id)) || groups.some((group) => hasKeyword(drug.nom + " " + drug.motsCles.join(" "), group.motsCles));
      Doses.load().then(() => {
        const card = Doses.ask({ ctx: "traitement", id: drug.id, nom: drug.nom, justified, host: doseHost, onDone: (chosen) => { if (chosen) doseLabels.set(drug.id, chosen.label); paintRx(); } });
        if (card) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    }
    paintList();
    paintRx();
    paintGoals();
    syncBilan();
    shell.showNext();
  }

  paintList();
  paintRx();
  paintGoals();
  syncBilan();

  // "Other treatment": free text for anything not in the catalogue.
  shell.onSubmit = (text) => {
    state.run.treatments.push(text);
    shell.addMessage("student", text);
    evaluate(text);
    // Never block the student: the debrief tells what was missing.
    shell.showNext();
  };
}

/* ------------------------------------------------------------------ */
/* Step 6 – debriefing                                                */
/* ------------------------------------------------------------------ */

function bestScoreKey() {
  return STORAGE_PREFIX + state.caseData.id;
}

function saveBestScore() {
  try {
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      localStorage.setItem(bestScoreKey(), String(state.bestScore));
    }
  } catch (error) {
    /* storage unavailable: ignore */
  }
}

function loadBestScore() {
  try {
    const stored = parseInt(localStorage.getItem(bestScoreKey()), 10);
    state.bestScore = Number.isFinite(stored) ? stored : 0;
  } catch (error) {
    state.bestScore = 0;
  }
}

/** One question of the history in the debriefing (asked or missed). */
function buildAnamnesisRow(item, labels, config) {
  const row = el("li", "qa-item " + (item.revealed ? "ok" : "ko") + (item.pertinence === "cle" ? " is-key" : ""));
  const head = el("div", "qa-head");
  head.append(
    el("span", "qa-mark", item.revealed ? "✓" : "✗"),
    el("strong", "qa-label", item.libelle)
  );
  if (item.pertinence === "cle") head.append(el("span", "qa-badge", config.pertinences.cle));
  row.append(head);

  if (item.revealed) {
    row.append(el("div", "qa-question", labels.questionPosee + " : « " + item.question + " »"));
    row.append(el("div", "qa-answer", labels.note + " : " + item.note));
    if (item.pertinence === "cle" && item.pourquoi) {
      row.append(el("div", "qa-why", labels.pourquoi + " : " + item.pourquoi));
    }
  } else {
    if (item.questionExemple) {
      row.append(el("div", "qa-example", labels.questionAPoser + " : « " + item.questionExemple + " »"));
    }
    if (item.pourquoi) row.append(el("div", "qa-why", labels.pourquoi + " : " + item.pourquoi));
  }
  return row;
}

/** A collapsed debriefing card: title, one-line result and a bar; details open on click. */
function createFoldCard(title, resultText, percent, hasMissing) {
  const root = el("details", "fold-card");
  const summary = el("summary", "fold-summary");
  const top = el("div", "fold-top");
  top.append(el("span", "fold-title", title), el("span", "fold-result" + (hasMissing ? " has-missing" : ""), resultText));
  const bar = el("div", "qa-bar");
  const fill = el("div", "qa-bar-fill");
  fill.style.width = Math.max(0, Math.min(100, percent)) + "%";
  bar.append(fill);
  summary.append(top, bar);
  const body = el("div", "fold-body");
  root.append(summary, body);
  return { root, body };
}

function renderAnamnesisDebrief(parent) {
  const session = state.run.anamnesis;
  if (!session) return;
  const config = state.ui.anamnese;
  const labels = config.debrief;
  const items = session.items;

  const keyItems = items.filter((item) => item.pertinence === "cle");
  const keyDone = keyItems.filter((item) => item.revealed).length;
  const totalDone = items.filter((item) => item.revealed).length;
  const percent = keyItems.length ? Math.round((100 * keyDone) / keyItems.length) : 100;
  const fold = createFoldCard(labels.titre, formatText(labels.resumeCles, { a: keyDone, b: keyItems.length }), percent, keyDone < keyItems.length);
  parent.append(fold.root);
  const card = fold.body;

  card.append(
    el("p", "qa-intro", labels.intro),
    el("div", "qa-summary-sub", formatText(labels.resumeTotal, { a: totalDone, b: items.length }))
  );
  const modelSummary = state.caseData && state.caseData.etapes.etape1_anamnese.resumeHistoire;
  if (modelSummary && labels.modele) {
    const model = el("div", "qa-model");
    model.append(el("strong", null, labels.modele), el("p", null, modelSummary));
    card.append(model);
  }
  if (session.questions.length === 0) card.append(el("div", "msg msg-warn", labels.aucuneQuestion));

  config.rubriques.forEach((rubrique) => {
    const inRubric = items.filter((item) => item.rubrique === rubrique.id);
    if (inRubric.length === 0) return;
    const done = inRubric.filter((item) => item.revealed).length;
    const missedKey = inRubric.some((item) => item.pertinence === "cle" && !item.revealed);

    const details = el("details", "qa-rubric");
    const summaryLine = el("summary", "qa-rubric-summary");
    summaryLine.append(
      el("span", "qa-rubric-title", rubrique.titre),
      el("span", "qa-count" + (missedKey ? " has-missing" : ""), done + "/" + inRubric.length)
    );
    details.append(summaryLine);

    const groups = (rubrique.sousRubriques || []).map((sub) => ({ id: sub.id, titre: sub.titre }));
    groups.push({ id: null, titre: null });
    groups.forEach((group) => {
      const rows = inRubric.filter((item) =>
        group.id === null ? !(rubrique.sousRubriques || []).some((sub) => sub.id === item.sousRubrique)
                          : item.sousRubrique === group.id);
      if (rows.length === 0) return;
      if (group.titre) details.append(el("h4", "qa-sub", group.titre));
      const list = el("ul", "qa-list");
      rows.forEach((item) => list.append(buildAnamnesisRow(item, labels, config)));
      details.append(list);
    });
    card.append(details);
  });

  // Communication: feedback only, never scored
  const comm = config.communication;
  card.append(el("h3", "qa-sub qa-comm-title", comm.titre));
  const commList = el("ul", "qa-list");
  ["salutation", "presentation", "empathie", "synthese"].forEach((name) => {
    const feedback = comm.retours[name];
    const done = session.communication[name];
    const row = el("li", "qa-item " + (done ? "ok" : "ko"));
    const head = el("div", "qa-head");
    head.append(el("span", "qa-mark", done ? "✓" : "✗"), el("strong", "qa-label", feedback.libelle));
    row.append(head, el("div", "qa-answer", done ? feedback.ok : feedback.ko));
    commList.append(row);
  });
  card.append(commList);
}

function renderExamDebrief(parent) {
  const session = state.run.exam;
  if (!session) return;
  const config = state.ui.examenPhysique;
  const labels = config.debrief;
  const items = session.items;
  const performed = (item) => item.done && !item.revealedByMalus;

  const keyItems = items.filter((item) => item.pertinence === "cle");
  const keyDone = keyItems.filter(performed).length;
  const done = items.filter(performed).length;
  const percent = keyItems.length ? Math.round((100 * keyDone) / keyItems.length) : 100;
  const fold = createFoldCard(labels.titre, formatText(labels.resumeCles, { a: keyDone, b: keyItems.length }), percent, keyDone < keyItems.length);
  parent.append(fold.root);
  const card = fold.body;

  card.append(el("p", "qa-intro", labels.intro), el("div", "qa-summary-sub", formatText(labels.resumeTotal, { a: done })));
  if (done === 0) card.append(el("div", "msg msg-warn", labels.aucune));

  config.regions.forEach((region) => {
    const inRegion = items.filter((item) => item.region === region.id);
    if (inRegion.length === 0) return;
    const doneCount = inRegion.filter(performed).length;
    const worth = inRegion.filter((item) => item.pertinence !== "systematique");
    const missedKey = worth.some((item) => item.pertinence === "cle" && !performed(item));

    const details = el("details", "qa-rubric");
    const summaryLine = el("summary", "qa-rubric-summary");
    summaryLine.append(
      el("span", "qa-rubric-title", region.libelle),
      el("span", "qa-count" + (missedKey ? " has-missing" : ""), doneCount + "/" + inRegion.length)
    );
    details.append(summaryLine);

    // Show the maneuvers that matter (key or useful) plus anything the student did.
    const list = el("ul", "qa-list");
    inRegion.filter((item) => performed(item) || item.pertinence !== "systematique").forEach((item) => {
      const ok = performed(item);
      const row = el("li", "qa-item " + (ok ? "ok" : "ko") + (item.pertinence === "cle" ? " is-key" : ""));
      const head = el("div", "qa-head");
      head.append(el("span", "qa-mark", ok ? "✓" : "✗"), el("strong", "qa-label", item.libelle));
      if (item.pertinence === "cle") head.append(el("span", "qa-badge", config.pertinences.cle));
      row.append(head);
      if (ok || item.pertinence === "cle") row.append(el("div", "qa-answer", labels.resultat + " : " + item.resultat));
      if (item.pourquoi && (item.pertinence !== "systematique")) {
        row.append(el("div", "qa-why", labels.pourquoi + " : " + item.pourquoi));
      }
      list.append(row);
    });
    if (list.children.length > 0) details.append(list);
    card.append(details);
  });
}

/** Treatment review: what the prescription covered, with the nuance that medicine is never "always" or "never". */
function renderTreatmentDebrief(parent) {
  const review = state.run.treatmentReview;
  if (!review) return;
  const cfg = state.ui.traitement;
  const text = cfg.bilan;
  const box = el("div", "debrief-section tx-debrief");
  box.append(el("h2", "section-title", text.titre));
  box.append(el("p", "tx-help", text.note));
  const label = (id) => (cfg.objectifs.find((goal) => goal.id === id) || {}).libelle || id;
  const nuance = (id) => (cfg.objectifs.find((goal) => goal.id === id) || {}).nuance || "";
  const list = el("ul", "points");
  review.groups.forEach((group) => list.append(el("li", "point " + (group.covered ? "ok" : "ko"), (group.covered ? "✓ " : "✗ ") + group.libelle + (group.covered ? "" : " — " + text.groupeManque))));
  box.append(list);
  const goals = el("ul", "points");
  review.chosen.forEach((id) => {
    const ok = review.covered.includes(id);
    const item = el("li", "point " + (ok ? "ok" : "ko"), (ok ? "✓ " : "• ") + text.objectifVise + " " + label(id) + (ok ? "" : " — " + text.objectifSans));
    goals.append(item);
    if (!ok && nuance(id)) goals.append(el("li", "point urgence-why", nuance(id)));
  });
  review.expected.filter((id) => !review.chosen.includes(id)).forEach((id) => goals.append(el("li", "point ko", "• " + text.objectifOublie + " " + label(id))));
  if (goals.children.length) box.append(goals);
  parent.append(box);
}

function renderWorkupDebrief(parent) {
  const record = state.run.workup;
  if (!record) return;
  const labels = state.ui.bilan.debrief;
  const found = record.priority.filter((entry) => entry.found).length;
  const percent = record.priority.length ? Math.round((100 * found) / record.priority.length) : 100;
  const fold = createFoldCard(labels.titre, formatText(labels.resumePrio, { a: found, b: record.priority.length }), percent, found < record.priority.length);
  parent.append(fold.root);
  const card = fold.body;
  card.append(el("p", "qa-intro", labels.intro));

  function section(title, rows, withMissing) {
    if (rows.length === 0) return;
    const details = el("details", "qa-rubric");
    const summaryLine = el("summary", "qa-rubric-summary");
    summaryLine.append(el("span", "qa-rubric-title", title), el("span", "qa-count" + (withMissing ? " has-missing" : ""), String(rows.length)));
    details.append(summaryLine);
    const list = el("ul", "qa-list");
    rows.forEach((row) => list.append(row));
    details.append(list);
    card.append(details);
  }
  function row(ok, label, lines) {
    const item = el("li", "qa-item " + (ok ? "ok" : "ko"));
    const head = el("div", "qa-head");
    head.append(el("span", "qa-mark", ok ? "✓" : "✗"), el("strong", "qa-label", label));
    item.append(head);
    lines.filter(Boolean).forEach((line) => item.append(el("div", line.cls, line.text)));
    return item;
  }

  const priorityRows = record.priority.map((entry) => row(entry.found, entry.libelle, [
    { cls: "qa-answer", text: labels.resultat + " : " + entry.resultat },
    entry.pourquoi ? { cls: "qa-why", text: labels.pourquoi + " : " + entry.pourquoi } : null
  ]));
  section(labels.prioritaires, priorityRows, found < record.priority.length);
  section(labels.acceptables, record.acceptable.map((entry) => row(true, entry.nom, [])), false);
  section(labels.bloques, record.blocked.map((entry) => row(false, entry.libelle, [
    { cls: "qa-why", text: entry.message + " (" + formatText(labels.malus, { points: entry.malus }) + ")" }
  ])), true);
  section(labels.inutiles, record.useless.map((entry) => row(false, entry.nom, [
    { cls: "qa-why", text: formatText(labels.malus, { points: entry.malus }) }
  ])), true);
  if (record.priority.every((entry) => !entry.found) && record.acceptable.length + record.useless.length + record.blocked.length === 0) {
    card.append(el("div", "msg msg-warn", labels.aucun));
  }
}

/** What the AI needs to comment on the student's run (labels only, no free personal data). */
function buildDebriefPayload(step) {
  const run = state.run || {};
  const items = (run.anamnesis && run.anamnesis.items) || [];
  const exam = (run.exam && run.exam.items) || [];
  const workup = run.workup || { priority: [], useless: [] };
  const key = (list, done) => list.filter((item) => item.pertinence === "cle" && done(item)).map((item) => item.libelle);
  const intro = state.caseData.introduction || {};
  return {
    cas: state.caseData.titre || intro.titre || "",
    score: Math.round(state.score), score_max: MAX_SCORE,
    penalites: run.events.filter((event) => event.delta < 0).map((event) => event.label + " (" + event.delta + ")"),
    anamnese_cles_demandees: key(items, (item) => item.revealed),
    anamnese_cles_manquees: key(items, (item) => !item.revealed),
    examen_cles_realises: key(exam, (item) => item.done),
    examen_cles_manques: key(exam, (item) => !item.done),
    bilan_prioritaire_trouve: workup.priority.filter((entry) => entry.found).map((entry) => entry.libelle),
    bilan_prioritaire_manque: workup.priority.filter((entry) => !entry.found).map((entry) => entry.libelle),
    examens_inutiles: workup.useless.map((entry) => entry.nom),
    diagnostics_ecrits: run.diagnoses,
    diagnostics_manques: run.missedDiagnoses,
    traitement_ecrit: run.treatments,
    points_cles: step.pointsCles,
    diagnostics_attendus: (((state.caseData.etapes || {}).etape4_diagnostic || {}).diagnosticsAttendus || []).map((entry) => entry.nom)
  };
}

/** "Analyse de l'IA" block of the debriefing: only shown when the server function is configured. */
function renderAiDebrief(parent, step) {
  const text = state.ui.ia;
  if (!window.MedicsIA) return;
  const box = el("section", "ia-box");
  box.hidden = true;
  parent.append(box);
  window.MedicsIA.enabled().then((on) => {
    if (!on || !box.isConnected) return;
    box.hidden = false;
    box.append(el("h2", "section-title", text.debriefTitre), el("p", "ia-note", text.debriefNote));
    const result = el("div", "ia-result");
    const show = (data) => {
      result.innerHTML = "";
      if (data.resume) result.append(el("p", "ia-summary", data.resume));
      const list = (title, rows, build) => {
        if (!Array.isArray(rows) || !rows.length) return;
        result.append(el("h3", "ia-sub", title));
        const ul = el("ul", "ia-list");
        rows.forEach((row) => ul.append(build(row)));
        result.append(ul);
      };
      list(text.forces, data.forces, (row) => el("li", "ia-good", String(row)));
      list(text.ameliorations, data.ameliorations, (row) => {
        const li = el("li", "ia-todo");
        li.append(el("strong", null, String(row.point || "")));
        if (row.pourquoi) li.append(el("span", null, " " + row.pourquoi));
        if (row.conseil) li.append(el("em", "ia-advice", row.conseil));
        return li;
      });
      list(text.aReviser, data.a_reviser, (row) => el("li", null, String(row)));
      if (data.message) result.append(el("p", "ia-message", data.message));
      result.append(el("p", "ia-note", text.avertissement));
    };
    const ask = el("button", "btn btn-blue ia-ask", text.demander);
    ask.type = "button";
    const run = () => {
      ask.disabled = true;
      result.innerHTML = "";
      result.append(el("p", "ia-note", text.enCours));
      window.MedicsIA.debrief(buildDebriefPayload(step)).then((data) => {
        ask.disabled = false;
        if (!data) { result.innerHTML = ""; result.append(el("p", "msg msg-warn", text.echec)); ask.textContent = text.reessayer; return; }
        state.run.iaDebrief = data;
        ask.hidden = true;
        show(data);
      });
    };
    ask.addEventListener("click", run);
    box.append(ask, result);
    if (state.run.iaDebrief) { ask.hidden = true; show(state.run.iaDebrief); }
  });
}

/** Points lost per axis (history, exam, diagnosis, treatment) and the axis to work on first. */
function renderAxisScores(parent) {
  const ui = state.ui;
  const text = ui.libellesDebrief.axes;
  if (!text) return;
  const lost = [0, 0, 0, 0];
  state.run.events.forEach((event) => {
    if (event.delta < 0 && event.step >= 0 && event.step < lost.length) lost[event.step] += -event.delta;
  });
  const total = lost.reduce((a, b) => a + b, 0);
  const box = el("div", "axis-box");
  box.append(el("h2", "section-title", text.titre));
  const names = ui.etapesCourtes;
  const worst = total > 0 ? lost.indexOf(Math.max.apply(null, lost)) : -1;
  lost.forEach((value, index) => {
    const row = el("div", "axis-row" + (index === worst ? " axis-worst" : ""));
    row.append(el("span", "axis-name", names[index] || ""));
    const bar = el("span", "axis-bar");
    const fill = el("span", "axis-fill");
    fill.style.width = (total > 0 ? Math.round((value / total) * 100) : 0) + "%";
    bar.append(fill);
    row.append(bar, el("span", "axis-val", value > 0 ? "−" + value : "✓"));
    box.append(row);
  });
  box.append(el("p", "axis-note", total === 0 ? text.parfait : formatText(text.faible, { axe: names[worst] || "" })));
  parent.append(box);
}

/** Debrief: the exact form of each diagnosis (e.g. meningitis -> meningo-encephalitis) and the signs that justify it. */
function renderDiagnosisDebrief(parent) {
  const labels = state.ui.diagnostic.debrief;
  const step = (state.caseData.etapes || {}).etape4_diagnostic || {};
  const graded = (step.diagnosticsAttendus || []).filter((diagnosis) => diagnosis.gradation);
  if (!labels) return;
  const written = state.run.diagnoses || [];
  const evoked = (step.diagnosticsEvoques || []).filter((diagnosis) => written.some((line) => /\(evoked\)$/.test(line) && hasKeyword(line, diagnosis.motsCles || [diagnosis.nom])));
  if (graded.length === 0 && evoked.length === 0) return;
  parent.append(el("h2", "section-title", labels.titre));
  evoked.forEach((diagnosis) => {
    const box = el("div", "msg msg-hint dx-grade");
    box.append(el("span", "msg-title", labels.ecarte + " : " + diagnosis.nom), el("p", null, diagnosis.commentaire || ""));
    parent.append(box);
  });
  graded.forEach((diagnosis) => {
    const grading = diagnosis.gradation;
    const detail = (state.run.diagnosisDetail || {})[diagnosis.nom];
    const box = el("div", "msg msg-hint dx-grade");
    box.append(el("span", "msg-title", grading.precis));
    if (detail && detail.precise) box.append(el("p", null, labels.complet));
    else if (detail) box.append(el("p", null, formatText(labels.plusPrecis, { dit: detail.typed[0] || "", precis: grading.precis })));
    else box.append(el("p", null, formatText(labels.manque, { precis: grading.precis })));
    if (grading.justification) box.append(el("p", null, grading.justification));
    if ((grading.signes || []).length > 0) {
      box.append(el("span", "learn-sub", labels.signes));
      const ul = el("ul", "points");
      grading.signes.forEach((sign) => ul.append(el("li", "point", sign)));
      box.append(ul);
    }
    if (grading.aValider) box.append(el("p", "dx-hint", labels.aValider));
    parent.append(box);
  });
}

function renderDebrief(step) {
  const ui = state.ui;
  saveBestScore();

  const stage = $("#stage");
  stage.innerHTML = "";
  const card = el("section", "card step-card enter");
  const head = el("div", "step-head");
  head.append(
    el("span", "step-chip", STEP_KEYS.length + "/" + STEP_KEYS.length),
    el("h1", "step-title", step.titre)
  );
  card.append(head);

  const mention = ui.mentions.find((entry) => state.score >= entry.min);
  const final = el("div", "final-score");
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.max(0, Math.min(1, state.score / MAX_SCORE));
  const ring = document.createElementNS(SVG_NS, "svg");
  ring.setAttribute("viewBox", "0 0 130 130");
  ring.setAttribute("class", "score-ring");
  ring.setAttribute("aria-hidden", "true");
  const track = document.createElementNS(SVG_NS, "circle");
  const arc = document.createElementNS(SVG_NS, "circle");
  [track, arc].forEach((circle) => {
    circle.setAttribute("cx", "65"); circle.setAttribute("cy", "65"); circle.setAttribute("r", String(radius));
    circle.setAttribute("fill", "none"); circle.setAttribute("stroke-width", "11");
  });
  track.setAttribute("class", "ring-track");
  arc.setAttribute("class", "ring-arc");
  arc.setAttribute("stroke-linecap", "round");
  arc.setAttribute("transform", "rotate(-90 65 65)");
  arc.setAttribute("stroke-dasharray", String(circumference));
  arc.setAttribute("stroke-dashoffset", String(circumference));
  ring.append(track, arc);
  const ringWrap = el("div", "score-ring-wrap");
  const big = el("div", "big", "0/" + MAX_SCORE);
  ringWrap.append(ring, big);
  final.append(el("div", "label", ui.labelScoreFinal), ringWrap, el("div", "mention", mention ? mention.texte : ""));
  // The ring fills and the number counts up (instantly when motion is reduced).
  const target = Math.round(state.score);
  const animate = !prefersReducedMotion() && typeof requestAnimationFrame === "function";
  const setScore = (value, fraction) => {
    big.textContent = value + "/" + MAX_SCORE;
    arc.setAttribute("stroke-dashoffset", String(circumference * (1 - fraction)));
  };
  setScore(target, ratio);
  if (animate) {
    arc.setAttribute("stroke-dashoffset", String(circumference));
    big.textContent = "0/" + MAX_SCORE;
    const started = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - started) / 1100);
      const eased = 1 - Math.pow(1 - progress, 3);
      setScore(Math.round(target * eased), ratio * eased);
      if (progress < 1 && big.isConnected !== false) requestAnimationFrame(tick);
      else setScore(target, ratio);
    };
    requestAnimationFrame(tick);
  }
  card.append(final);

  // Score breakdown, step by step
  card.append(el("h2", "section-title", ui.libellesDebrief.detailScore));
  if (state.run.events.length === 0) {
    card.append(el("div", "msg msg-good", ui.libellesDebrief.aucunePenalite));
  } else {
    const log = el("ul", "score-log");
    state.run.events.forEach((event) => {
      const row = el("li", "log-row");
      row.append(
        el("span", "log-step", ui.etapesCourtes[event.step] || ""),
        el("span", "log-label", event.label),
        el("span", "log-delta " + (event.delta < 0 ? "minus" : "plus"), event.good ? "✓" : (event.delta > 0 ? "+" : "") + event.delta)
      );
      log.append(row);
    });
    card.append(log);
  }

  renderAxisScores(card);

  card.append(el("h2", "section-title", ui.libellesDebrief.vosEtapes));
  renderAnamnesisDebrief(card);
  renderExamDebrief(card);
  renderWorkupDebrief(card);
  renderTreatmentDebrief(card);
  renderDiagnosisDebrief(card);
  if (typeof Urgences !== "undefined" && Urgences) Urgences.renderDebrief(card);
  if (typeof Doses !== "undefined" && Doses) Doses.renderDebrief(card);

  card.append(el("h2", "section-title", ui.libellesDebrief.pointsCles));
  const list = el("ul", "points");
  step.pointsCles.forEach((point, index) => {
    const item = el("li", "point");
    item.style.animationDelay = (index * 0.15) + "s";
    const separator = point.indexOf(":");
    if (separator > 0) {
      item.append(el("strong", null, point.slice(0, separator + 1)), document.createTextNode(point.slice(separator + 1)));
    } else {
      item.textContent = point;
    }
    list.append(item);
  });
  card.append(list);
  renderAiDebrief(card, step);

  const actions = el("div", "actions");
  const replay = el("button", "btn btn-primary", ui.boutonRejouer);
  replay.type = "button";
  replay.addEventListener("click", startCase);
  const menu = el("button", "btn btn-ghost", ui.accueil.retourMenu);
  menu.type = "button";
  menu.addEventListener("click", showHome);
  actions.append(replay, menu);
  card.append(actions);

  stage.append(card);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ------------------------------------------------------------------ */
/* Theme (light / dark)                                               */
/* ------------------------------------------------------------------ */

const THEME_KEY = "cas-zero:theme";
const THEME_ICONS = {
  // icon shown = the theme you will switch to
  dark: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  light: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
};
const MENU_ICON = "M4 6h16M4 12h16M4 18h16";
const SVG_NS = "http://www.w3.org/2000/svg";
const themeButtons = [];

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function iconSvg(pathData, size) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", String(size || 22));
  svg.setAttribute("height", String(size || 22));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", pathData);
  svg.append(path);
  return svg;
}

function refreshThemeButtons() {
  const theme = currentTheme();
  const label = theme === "dark" ? state.ui.accueil.themeVersClair : state.ui.accueil.themeVersSombre;
  themeButtons.forEach((button) => {
    button.innerHTML = "";
    button.append(iconSvg(THEME_ICONS[theme === "dark" ? "light" : "dark"], 20));
    button.setAttribute("aria-label", label);
    button.title = label;
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", currentStyle() === "neon" ? "#05060f" : currentStyle() === "menthe" ? "#0B1640" : theme === "dark" ? "#070b14" : "#10b981");
}

function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try { localStorage.setItem(THEME_KEY, next); } catch (error) { /* private mode */ }
  refreshThemeButtons();
}

const STYLE_KEY = "medics:style";
const GEAR_ICON = "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z";

function currentStyle() {
  const style = document.documentElement.getAttribute("data-style");
  return style === "neon" || style === "menthe" ? style : "classique";
}

function setStyle(name) {
  if (name === "neon" || name === "menthe") document.documentElement.setAttribute("data-style", name);
  else document.documentElement.removeAttribute("data-style");
  try { localStorage.setItem(STYLE_KEY, name); } catch (error) { /* private mode */ }
  refreshThemeButtons();
}

function showSettings() {
  stopMonitor();
  $("#topbar").hidden = true;
  $("#monitor").hidden = true;
  const text = state.ui.reglages;
  const stage = $("#stage");
  stage.innerHTML = "";
  const page = el("section", "settings-page home enter");
  const back = el("button", "btn btn-ghost back-btn", "← " + text.retour);
  back.type = "button";
  back.addEventListener("click", showHome);
  page.append(back, el("h1", "", text.titre), el("h2", "home-section", text.apparence));
  const grid = el("div", "style-choices");
  const buttons = [];
  ["classique", "neon", "menthe"].forEach((name) => {
    const button = el("button", "style-choice");
    button.type = "button";
    const preview = el("div", "style-preview " + (name === "neon" ? "p-neon" : name === "menthe" ? "p-menthe" : "p-classic"));
    preview.append(el("i"), el("i"));
    button.append(preview, el("span", "style-name", text.styles[name].nom), el("span", "style-sub", text.styles[name].sous));
    button.addEventListener("click", () => { setStyle(name); buttons.forEach((b) => b.refresh()); });
    button.refresh = () => button.setAttribute("aria-pressed", String(currentStyle() === name));
    button.refresh();
    buttons.push(button);
    grid.append(button);
  });
  page.append(grid, el("p", "settings-note", text.note));

  const learnText = text.apprentissage;
  page.append(el("h2", "home-section", learnText.titre));
  const learn = el("button", "toggle-row");
  learn.type = "button";
  learn.setAttribute("role", "switch");
  const learnState = el("span", "toggle-state");
  learn.append(el("span", "toggle-text", learnText.nom), learnState);
  const refreshLearn = () => {
    const on = learningOn();
    learn.setAttribute("aria-checked", String(on));
    learnState.textContent = on ? learnText.actif : learnText.inactif;
    learn.classList.toggle("on", on);
  };
  learn.addEventListener("click", () => { setLearning(!learningOn()); refreshLearn(); });
  refreshLearn();
  const learnNote = el("p", "settings-note", learnText.sous);
  page.append(learn, learnNote);
  if (typeof Urgences !== "undefined" && Urgences) {
    Urgences.load().then((data) => {
      if (!data || !page.isConnected) return;
      const aggrav = data.textes.reglage;
      const row = el("button", "toggle-row");
      row.type = "button";
      row.setAttribute("role", "switch");
      const stateLabel = el("span", "toggle-state");
      row.append(el("span", "toggle-text", aggrav.nom), stateLabel);
      const refresh = () => {
        const on = Urgences.aggravationOn();
        row.setAttribute("aria-checked", String(on));
        stateLabel.textContent = on ? learnText.actif : learnText.inactif;
        row.classList.toggle("on", on);
      };
      row.addEventListener("click", () => { Urgences.setAggravation(storeGet("medics:aggrav") === "0"); refresh(); });
      refresh();
      const expertText = data.textes.niveau;
      const expertRow = el("button", "toggle-row");
      expertRow.type = "button";
      expertRow.setAttribute("role", "switch");
      const expertState = el("span", "toggle-state");
      expertRow.append(el("span", "toggle-text", expertText.nom), expertState);
      const refreshExpert = () => {
        const on = Urgences.expertOn();
        expertRow.setAttribute("aria-checked", String(on));
        expertState.textContent = on ? learnText.actif : learnText.inactif;
        expertRow.classList.toggle("on", on);
      };
      expertRow.addEventListener("click", () => { Urgences.setExpert(storeGet("medics:urgexpert") === "0"); refreshExpert(); });
      refreshExpert();
      learnNote.after(el("h2", "home-section", aggrav.titre), row, el("p", "settings-note", aggrav.sous), expertRow, el("p", "settings-note", expertText.sous));
    });
  }
  {
    const q = text.questions || {};
    const box = el("div", "settings-block");
    const count = el("p", "settings-note");
    const refresh = () => { const n = readQuestionLog().length; count.textContent = (q.compte || "{n} phrase(s) à traiter.").replace("{n}", String(n)); };
    const copy = el("button", "btn", q.copier || "Copier la liste");
    copy.type = "button";
    copy.addEventListener("click", async () => {
      const payload = questionLogText();
      try { await navigator.clipboard.writeText(payload); showToastMessage(q.copie || "Liste copiée."); }
      catch (error) {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([payload], { type: "text/plain" }));
        link.download = "medics-phrases-anamnese.txt";
        link.click();
        showToastMessage(q.telecharge || "Fichier téléchargé.");
      }
    });
    const clear = el("button", "link-btn", q.vider || "Vider la liste");
    clear.type = "button";
    clear.addEventListener("click", () => { try { localStorage.removeItem(QUESTION_LOG_KEY); } catch (error) { /* ignore */ } refresh(); showToastMessage(q.vide || "Liste vidée."); });
    refresh();
    box.append(el("h2", "home-section", q.titre || "Améliorer l'anamnèse"), el("p", "settings-note", q.aide || ""), count, copy, clear);
    page.append(box);
  }
  {
    const box = el("div", "settings-block");
    const note = el("p", "settings-note", "Version de l'application : " + APP_VERSION);
    const update = el("button", "btn", "Forcer la mise à jour");
    update.type = "button";
    update.addEventListener("click", async () => {
      try {
        if (navigator.serviceWorker) (await navigator.serviceWorker.getRegistrations()).forEach((registration) => registration.unregister());
        if (window.caches) (await caches.keys()).forEach((key) => caches.delete(key));
      } catch (error) { /* reload anyway */ }
      window.location.reload();
    });
    box.append(el("h2", "home-section", "Mise à jour"), note, update, el("p", "settings-note", "Vos parties et votre progression sont conservées."));
    page.append(box);
  }
  if (window.Saison && Saison.available()) {
    const noel = el("button", "toggle-row");
    noel.type = "button";
    noel.setAttribute("role", "switch");
    const noelState = el("span", "toggle-state");
    noel.append(el("span", "toggle-text", "Décor de Noël"), noelState);
    const refreshNoel = () => {
      const on = Saison.actif();
      noel.setAttribute("aria-checked", String(on));
      noelState.textContent = on ? learnText.actif : learnText.inactif;
      noel.classList.toggle("on", on);
    };
    noel.addEventListener("click", () => { Saison.set(!Saison.actif()); refreshNoel(); });
    refreshNoel();
    page.append(el("h2", "home-section", "Fêtes de fin d'année"), noel, el("p", "settings-note", "Décor temporaire : il disparaît tout seul après le 2 janvier."));
  }
  const legalLink = el("a", "link-btn legal-link", text.legal.lien);
  legalLink.href = "mentions.html";
  page.append(legalLink);
  stage.append(page);
  window.scrollTo({ top: 0 });
}

function registerThemeButton(button) {
  if (!themeButtons.includes(button)) themeButtons.push(button);
  button.type = "button";
  button.addEventListener("click", toggleTheme);
  refreshThemeButtons();
}

/* ------------------------------------------------------------------ */
/* Home menu: services, express modes, case of the day                */
/* ------------------------------------------------------------------ */

function casesOfService(serviceId) {
  return state.index.cas.filter((entry) => entry.service === serviceId);
}

function serviceCountLabel(serviceId) {
  const count = casesOfService(serviceId).length;
  const text = state.ui.accueil;
  if (count === 0) return text.bientot;
  return count === 1 ? text.unCas : formatText(text.nCas, { n: count });
}

/** A card to resume the saved case (null when there is none). */
function buildResumeCard(onChange) {
  const save = readSave();
  if (!save) return null;
  const text = state.ui.accueil.reprise;
  const card = el("div", "resume-card");
  card.append(
    el("span", "resume-title", text.titre),
    el("span", "resume-sub", formatText(text.sous, { titre: save.titre, etape: save.stepIndex + 1 }))
  );
  const row = el("div", "resume-actions");
  const go = el("button", "btn btn-primary", text.bouton);
  go.type = "button";
  go.addEventListener("click", () => resumeCase(save));
  const drop = el("button", "btn btn-ghost", text.oublier);
  drop.type = "button";
  drop.addEventListener("click", () => {
    if (typeof window.confirm === "function" && !window.confirm(text.confirmOublier)) return;
    clearSave();
    onChange();
  });
  row.append(go, drop);
  card.append(row);
  return card;
}

function showHome() {
  stopMonitor();
  urgencesCall("stop");
  state.stepIndex = -1;
  state.shell = null;
  state.caseData = null;
  state.ui = state.uiBase || state.ui;
  $("#topbar").hidden = true;
  $("#monitor").hidden = true;
  const text = state.ui.accueil;
  const stage = $("#stage");
  stage.innerHTML = "";

  const page = el("section", "home enter");

  const head = el("div", "home-head");
  const hello = el("div", "home-hello");
  const brand = el("div", "brand");
  const mark = document.createElementNS(SVG_NS, "svg");
  mark.setAttribute("viewBox", "0 0 96 96");
  mark.setAttribute("width", "28");
  mark.setAttribute("height", "28");
  mark.setAttribute("aria-hidden", "true");
  const markBg = document.createElementNS(SVG_NS, "rect");
  [["width", "96"], ["height", "96"], ["rx", "24"], ["fill", "#059669"]].forEach(([k, v]) => markBg.setAttribute(k, v));
  const markPath = document.createElementNS(SVG_NS, "path");
  [["d", "M20 68V30L36 54L48 22L60 54L76 30V68"], ["fill", "none"], ["stroke", "#fff"], ["stroke-width", "8"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"]].forEach(([k, v]) => markPath.setAttribute(k, v));
  mark.append(markBg, markPath);
  brand.append(mark, el("span", "brand-name", state.ui.nomApp));
  hello.append(brand, el("span", "home-salut", text.salutation), el("h1", "home-title", text.accroche));
  const tools = el("div", "home-tools");
  const themeButton = el("button", "theme-toggle");
  registerThemeButton(themeButton);
  const gear = el("button", "theme-toggle settings-gear");
  gear.type = "button";
  gear.append(iconSvg(GEAR_ICON, 20));
  gear.setAttribute("aria-label", state.ui.reglages.bouton);
  gear.title = state.ui.reglages.bouton;
  gear.addEventListener("click", showSettings);
  tools.append(themeButton, gear);
  head.append(hello, tools);
  page.append(head);

  const duo = text.duo;
  const featured = state.index.cas.find((entry) => entry.aLaUne) || state.index.cas[0];
  const info = window.QuizUI ? QuizUI.summary() : { empty: true, due: 0, fresh: 0 };

  const resume = buildResumeCard(showHome);
  if (resume) page.append(resume);

  // Two paths: clinical cases / revision
  const pair = el("div", "home-duo");
  const casCard = el("button", "duo-card duo-cas");
  casCard.type = "button";
  const casIcon = el("span", "duo-icon");
  casIcon.append(iconSvg(NAV_ICONS.cas, 30));
  casCard.append(casIcon, el("span", "duo-title", duo.cas.titre), el("span", "duo-sub", duo.cas.sous), el("span", "duo-pill", duo.cas.pastille));
  casCard.addEventListener("click", showCases);
  const revCard = el("button", "duo-card duo-rev");
  revCard.type = "button";
  const revIcon = el("span", "duo-icon");
  revIcon.append(iconSvg(window.QuizUI ? QuizUI.ICON_QUIZ : NAV_ICONS.revision, 30));
  const pillText = info.empty ? duo.revision.pastilleVide
    : info.due > 0 ? formatText(duo.revision.pastilleDue, { n: info.due })
    : info.fresh > 0 ? formatText(duo.revision.pastilleNeuves, { n: info.fresh }) : duo.revision.pastilleRien;
  revCard.append(revIcon, el("span", "duo-title", duo.revision.titre), el("span", "duo-sub", duo.revision.sous), el("span", "duo-pill", pillText));
  revCard.addEventListener("click", () => { if (window.QuizUI) QuizUI.open(); });
  pair.append(casCard, revCard);
  page.append(pair);

  // Express modes (coming soon)
  page.append(el("h2", "home-section", text.titreExpress));
  const express = el("div", "express-grid");
  text.express.forEach((mode) => {
    const tile = el("button", "tile tile-express");
    tile.type = "button";
    const icon = el("span", "tile-icon");
    icon.append(iconSvg(mode.icone, 22));
    tile.append(icon, el("span", "tile-name", mode.nom), el("span", "tile-sub", mode.sous));
    tile.addEventListener("click", () => showToastMessage(text.messageBientot));
    express.append(tile);
  });
  page.append(express);

  const browse = el("button", "browse-row");
  browse.type = "button";
  const arrow = el("span", "browse-arrow", "›");
  arrow.setAttribute("aria-hidden", "true");
  browse.append(el("span", "", text.parcourir), arrow);
  browse.addEventListener("click", showCases);
  page.append(browse);
  if (window.Onboarding && text.aide) {
    const help = el("button", "link-btn help-link", text.aide);
    help.type = "button";
    help.addEventListener("click", () => window.Onboarding.show(state.ui, { force: true }));
    page.append(help);
  }
  const legal = el("a", "link-btn legal-link", state.ui.reglages.legal.lien);
  legal.href = "mentions.html";
  page.append(legal);
  appendBottomNav(page, "accueil");

  stage.append(page);
  window.scrollTo({ top: 0 });
}

const NAV_ICONS = {
  accueil: "M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  cas: "M6 3H5a1 1 0 0 0-1 1v5a5 5 0 0 0 10 0V4a1 1 0 0 0-1-1h-1M9 14v1a5 5 0 0 0 10 0v-2M19 11a2 2 0 1 1 0 4",
  revision: "M8 7h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM9 4h8a2 2 0 0 1 2 2M9.5 14l2 2 3.5-4",
  progres: "M4 20V10M10 20V4M16 20v-7M22 20H2"
};

/** Bottom navigation of the home and of the "Cas cliniques" page (44 px touch targets). */
function appendBottomNav(page, active) {
  const labels = state.ui.accueil.nav;
  const nav = el("nav", "bottom-nav");
  nav.setAttribute("aria-label", "Navigation");
  [
    ["accueil", showHome],
    ["cas", showCases],
    ["revision", () => { if (window.QuizUI) QuizUI.open(); }],
    ["progres", () => { if (window.QuizUI) QuizUI.openStats(); }]
  ].forEach(([key, action]) => {
    const item = el("button", "bottom-nav-item" + (key === active ? " on" : ""));
    item.type = "button";
    item.append(iconSvg(NAV_ICONS[key], 22), el("span", "", labels[key]));
    if (key === active) item.setAttribute("aria-current", "page");
    item.addEventListener("click", action);
    nav.append(item);
  });
  page.append(nav);
  page.classList.add("has-nav");
}

/** "Cas cliniques" page: case of the day + specialties (moved off the home screen). */
function showCases() {
  stopMonitor();
  $("#topbar").hidden = true;
  $("#monitor").hidden = true;
  const text = state.ui.accueil;
  const stage = $("#stage");
  stage.innerHTML = "";
  const page = el("section", "home enter");
  const back = el("button", "btn btn-ghost back-btn", "← " + text.retourMenu);
  back.type = "button";
  back.addEventListener("click", showHome);
  page.append(back, el("h1", "home-title", text.pageCas.titre));
  const resumeCases = buildResumeCard(showCases);
  if (resumeCases) page.append(resumeCases);

  const featured = state.index.cas.find((entry) => entry.aLaUne) || state.index.cas[0];
  if (featured) {
    const hero = el("div", "hero");
    hero.append(
      el("span", "hero-kicker", text.pageCas.casDuJourMeta + (featured.duree ? " · " + featured.duree : "")),
      el("h2", "hero-title", featured.titre),
      el("span", "hero-meta", serviceName(featured.service))
    );
    const play = el("button", "btn hero-btn", text.jouer);
    play.type = "button";
    play.addEventListener("click", () => openCase(featured));
    hero.append(play);
    page.append(hero);
  }

  page.append(el("h2", "home-section", text.pageCas.specialites));
  const grid = el("div", "service-grid");
  text.services.forEach((service) => {
    const open = service.action === "fiches" || casesOfService(service.id).length > 0;
    const tile = el(open ? "button" : "div", "tile tile-service tone-" + service.couleur + (open ? "" : " is-soon") + (service.action ? " tile-wide" : ""));
    if (open) tile.type = "button";
    const icon = el("span", "tile-icon");
    icon.append(iconSvg(service.icone, 24));
    const label = el("span", "tile-label");
    label.append(el("span", "tile-name", service.nom), el("span", "tile-sub", service.sous || serviceCountLabel(service.id)));
    tile.append(icon, label);
    if (open) tile.addEventListener("click", () => (service.action === "fiches" ? FichesUI.open(service.id) : showService(service.id)));
    grid.append(tile);
  });
  page.append(grid);
  appendBottomNav(page, "cas");
  stage.append(page);
  window.scrollTo({ top: 0 });
}

function serviceName(serviceId) {
  const service = state.ui.accueil.services.find((item) => item.id === serviceId);
  return service ? service.nom : "";
}

function showToastMessage(message) {
  const layer = $("#toastLayer");
  const toast = el("div", "toast toast-info", message);
  layer.append(toast);
  setTimeout(() => toast.remove(), 1800);
}

function showService(serviceId) {
  const text = state.ui.accueil;
  const stage = $("#stage");
  stage.innerHTML = "";
  const page = el("section", "home enter");

  const back = el("button", "btn btn-ghost back-btn", "← " + text.retourMenu);
  back.type = "button";
  back.addEventListener("click", showCases);
  page.append(back, el("h1", "home-title", serviceName(serviceId)), el("h2", "home-section", text.titreCasService));

  const cases = casesOfService(serviceId);
  if (cases.length === 0) page.append(el("p", "home-empty", text.serviceVide));
  cases.forEach((entry) => {
    const card = el("div", "case-card");
    card.append(el("h3", "case-title", entry.titre));
    if (entry.resume) card.append(el("p", "case-summary", entry.resume));
    const chips = el("div", "meta-chips");
    if (entry.difficulte) chips.append(el("span", "meta-chip", state.ui.libellesMeta.difficulte + " : " + entry.difficulte));
    if (entry.duree) chips.append(el("span", "meta-chip", state.ui.libellesMeta.dureeEstimee + " : " + entry.duree));
    if (entry.statut) chips.append(el("span", "meta-chip meta-draft", state.ui.libellesMeta.brouillon));
    card.append(chips);
    const play = el("button", "btn btn-primary btn-block", text.jouerCas);
    play.type = "button";
    play.addEventListener("click", () => openCase(entry));
    card.append(play);
    page.append(card);
  });
  stage.append(page);
  window.scrollTo({ top: 0 });
}

/** Loads one case and shows its overview. */
async function openCase(entry, options) {
  try {
    state.caseData = await loadJson(entry.fichier);
    state.entry = entry;
    state.ui = interfaceForCase(state.uiBase || state.ui, state.caseData);
  } catch (error) {
    showToastMessage(state.ui.erreurChargement || LOAD_ERROR_FALLBACK);
    return;
  }
  stopMonitor();
  loadBestScore();
  buildTracker();
  buildMonitor();
  if (!(options && options.skipIntro)) renderIntro();
}

function leaveToMenu() {
  const midCase = state.caseData && state.stepIndex >= 0 && state.stepIndex < STEP_KEYS.length - 1;
  if (midCase && typeof window.confirm === "function" && !window.confirm(state.ui.accueil.quitterConfirmation)) return;
  showHome();
}

/* ------------------------------------------------------------------ */
/* Navigation                                                         */
/* ------------------------------------------------------------------ */

const STEP_RENDERERS = [
  renderAnamnesis,
  renderExamination,
  renderDiagnosis,
  renderTreatment,
  renderDebrief
];

/** Learning mode: before leaving a step, show what was expected (once). */
function showLearningCorrection(shell) {
  shell.card.querySelectorAll(".confirm-block").forEach((node) => node.remove());
  const box = el("div", "msg msg-hint learn-block");
  box.append(el("span", "msg-title", state.ui.apprentissage.titre));
  box.append(el("p", "learn-note", state.ui.apprentissage.note));
  shell.correction(box);
  shell.addBlock(box);
  shell.onNext = null;
  shell.showNext();
  shell.nextButton.textContent = state.ui.boutonContinuer;
  box.scrollIntoView({ block: "start", behavior: "smooth" });
}

/** Leaving the history: essential questions and communication steps that were skipped cost points. */
function penalizeAnamnesis() {
  const session = state.run && state.run.anamnesis;
  if (!session || session.penalized || learningOn()) return;
  session.penalized = true;
  const config = state.ui.anamnese;
  const keyMissed = session.items.filter((item) => item.pertinence === "cle" && !item.revealed).length;
  const keyCost = Math.min(ANAMNESIS_KEY_CAP, keyMissed * ANAMNESIS_KEY_COST);
  if (keyCost > 0) changeScore(-keyCost, formatText(config.malus.cles, { n: keyMissed }));
  const countMissed = (level) => session.items.filter((item) => item.pertinence === level && !item.revealed).length;
  const usefulMissed = countMissed("utile");
  const routineMissed = countMissed("systematique");
  const otherCost = Math.min(ANAMNESIS_OTHER_CAP, usefulMissed) + Math.min(ANAMNESIS_OTHER_CAP, routineMissed);
  if (otherCost > 0) changeScore(-otherCost, formatText(config.malus.autres, { n: usefulMissed + routineMissed }));
  const missedComm = Object.keys(session.communication).filter((name) => !session.communication[name]).length;
  if (missedComm > 0) changeScore(-missedComm * ANAMNESIS_COMM_COST, formatText(config.malus.communication, { n: missedComm }));
}

function goToStep(index) {
  if (state.stepIndex === 0 && index > 0) penalizeAnamnesis();
  const current = state.shell;
  if (learningOn() && current && current.correction && state.stepIndex >= 0 && state.stepIndex < STEP_KEYS.length - 1
      && index > state.stepIndex && state.learnShown !== state.stepIndex) {
    state.learnShown = state.stepIndex;
    showLearningCorrection(current);
    return;
  }
  state.shell = null;
  stopSpeaking();
  state.stepIndex = Math.min(index, STEP_KEYS.length - 1);
  if (state.stepIndex >= STEP_KEYS.length - 1) clearSave();
  else saveProgress();
  renderTracker();
  const step = state.caseData.etapes[STEP_KEYS[state.stepIndex]];
  closeInterview();
  STEP_RENDERERS[state.stepIndex](step);
  refreshSideTabs();
  urgencesCall(state.stepIndex >= STEP_KEYS.length - 1 ? "stop" : "refreshButton");
}

function startCase() {
  const dossierButton = $("#dossierButton");
  if (dossierButton) dossierButton.hidden = false;
  state.score = state.caseData.scoreInitial;
  state.run = createRun();
  state.learnShown = -1;
  $("#topbar").hidden = false;
  renderScore();
  goToStep(0);
}

/** Resumes a saved case at the start of the step where it was left. */
async function resumeCase(save) {
  const entry = state.index.cas.find((item) => item.id === save.id);
  if (!entry) return;
  await openCase(entry, { skipIntro: true });
  if (!state.caseData) return;
  const dossierButton = $("#dossierButton");
  if (dossierButton) dossierButton.hidden = false;
  state.stepIndex = -1;
  state.shell = null;
  state.score = save.score;
  state.run = restoreRun(save.run);
  Object.keys(save.vitals || {}).forEach((key) => {
    if (!monitor.vitals[key]) return;
    monitor.vitals[key].base = save.vitals[key].slice();
    monitor.vitals[key].current = save.vitals[key].slice();
  });
  startMonitor();
  state.learnShown = -1;
  $("#topbar").hidden = false;
  renderScore();
  goToStep(save.stepIndex);
  urgencesCall("start");
}

function renderIntro() {
  const ui = state.ui;
  const data = state.caseData;
  const intro = data.introduction;
  const tabDossier = $("#dossierButton");
  if (tabDossier) tabDossier.hidden = true;
  const tabInterview = $("#interviewButton");
  if (tabInterview) tabInterview.hidden = true;

  // The top bar (progress, score, monitor) is visible from the very first screen.
  state.score = data.scoreInitial;
  state.stepIndex = -1;
  $("#topbar").hidden = false;
  renderTracker();
  renderScore();
  startMonitor();
  urgencesCall("start");

  const stage = $("#stage");
  stage.innerHTML = "";
  const card = el("section", "card intro-card enter");
  card.append(
    el("div", "badge", data.specialite),
    el("h1", "intro-title", data.titre),
    el("p", "intro-sub", ui.nomApp + " · " + ui.sousTitre)
  );

  if (data.metadonnees) {
    const chips = el("div", "meta-chips");
    ["difficulte", "dureeEstimee"].forEach((key) => {
      if (data.metadonnees[key]) {
        chips.append(el("span", "meta-chip", ui.libellesMeta[key] + " : " + data.metadonnees[key]));
      }
    });
    card.append(chips);
  }

  const overview = el("div", "overview");
  overview.append(el("h2", null, intro.titre), foldNote(intro.description, "intro", "overview-fold"));

  const grid = el("div", "overview-grid");
  function addRow(label, valueNode) {
    const value = el("div", "overview-value");
    value.append(valueNode);
    grid.append(el("div", "overview-label", label), value);
  }
  addRow(intro.libelles.lieu, document.createTextNode(intro.lieu));
  addRow(intro.libelles.contexte, document.createTextNode(intro.contexte));
  addRow(intro.libelles.motifConsultation, document.createTextNode(intro.motifConsultation));

  overview.append(grid);
  card.append(overview);

  const start = el("button", "btn btn-primary btn-block", ui.boutonCommencer);
  start.type = "button";
  start.addEventListener("click", startCase);
  card.append(start);

  if (state.bestScore > 0) {
    card.append(el("div", "best", ui.labelMeilleurScore + " : " + state.bestScore + "/" + MAX_SCORE));
  }
  stage.append(card);
}

/* ------------------------------------------------------------------ */
/* Boot                                                               */
/* ------------------------------------------------------------------ */


/* ------------------------------------------------------------------ */
/* Adapting the shared interface texts to one case                    */
/* ------------------------------------------------------------------ */

// Interface blocks that speak about the patient (the quiz, AI and menu texts are left untouched).
const PATIENT_TEXT_BLOCKS = ["anamnese", "examenPhysique", "examenPage", "dossier", "consignes", "messages", "conversation", "communication", "moniteur", "journal"];

/** Turns the feminine patient wording of the shared texts into masculine wording. */
function masculinize(text) {
  if (/famille sait/.test(text)) return text;
  return text
    .replace(/\bde la patiente\b/g, "du patient").replace(/\bDe la patiente\b/g, "Du patient")
    .replace(/\bà la patiente\b/g, "au patient")
    .replace(/\bla patiente\b/g, "le patient").replace(/\bLa patiente\b/g, "Le patient")
    .replace(/\bpatiente\b/g, "patient").replace(/\bPatiente\b/g, "Patient")
    .replace(/\bd['’ ]elle\b/g, "de lui").replace(/\bD['’]elle\b/g, "De lui")
    .replace(/\belle\b/g, "il").replace(/\bElle\b/g, "Il")
    .replace(/\best il partie\b/g, "est il parti")
    .replace(/\b(opér|hospitalis|tomb|suiv)ée\b/g, "$1é").replace(/\bsuivie\b/g, "suivi");
}

function mapStrings(value, fn) {
  if (typeof value === "string") return fn(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, fn));
  if (value && typeof value === "object") {
    const copy = {};
    Object.keys(value).forEach((key) => { copy[key] = mapStrings(value[key], fn); });
    return copy;
  }
  return value;
}

function mergeDeep(target, source) {
  Object.keys(source || {}).forEach((key) => {
    if (source[key] && typeof source[key] === "object" && !Array.isArray(source[key]) && target[key] && typeof target[key] === "object") {
      mergeDeep(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  });
  return target;
}

/**
 * The shared interface JSON is written for a female patient and for the first case.
 * A case may declare `introduction.patient.sexe: "M"` (masculine wording) and an
 * `interface` block that overrides some shared texts (messages, examination hints).
 */
function interfaceForCase(baseUi, caseData) {
  const patient = (caseData && caseData.introduction && caseData.introduction.patient) || {};
  const male = patient.sexe === "M";
  const overrides = caseData && caseData.interface;
  if (!male && !overrides) return baseUi;
  const ui = Object.assign({}, baseUi);
  if (male) PATIENT_TEXT_BLOCKS.forEach((key) => { if (ui[key]) ui[key] = mapStrings(ui[key], masculinize); });
  if (overrides) {
    PATIENT_TEXT_BLOCKS.concat(Object.keys(overrides)).forEach((key) => {
      if (overrides[key] && ui[key]) ui[key] = mergeDeep(JSON.parse(JSON.stringify(ui[key])), overrides[key]);
    });
  }
  return ui;
}

async function loadJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + " : HTTP " + response.status);
  return response.json();
}

async function init() {
  try {
    const [ui, index] = await Promise.all([loadJson(INTERFACE_URL), loadJson(INDEX_URL)]);
    state.ui = ui;
    state.uiBase = ui;
    state.index = index;
  } catch (error) {
    const message = state.ui && state.ui.erreurChargement ? state.ui.erreurChargement : LOAD_ERROR_FALLBACK;
    $("#stage").append(el("section", "card error-card", message));
    return;
  }
  const splash = document.getElementById("splash");
  if (splash) splash.addEventListener("click", () => splash.classList.add("skip"));
  document.title = state.ui.nomApp + " – " + state.ui.sousTitre;
  registerThemeButton($("#themeToggle"));
  const menuButton = $("#menuButton");
  menuButton.append(iconSvg(MENU_ICON, 20));
  menuButton.setAttribute("aria-label", state.ui.accueil.retourMenu);
  menuButton.title = state.ui.accueil.retourMenu;
  menuButton.addEventListener("click", leaveToMenu);
  const dossierButton = $("#dossierButton");
  if (dossierButton) {
    dossierButton.append(iconSvg(DOSSIER_ICON, 18), el("span", "side-label", state.ui.dossier.onglet || "Dossier"));
    dossierButton.setAttribute("aria-label", state.ui.dossier.bouton);
    dossierButton.title = state.ui.dossier.bouton;
    dossierButton.addEventListener("click", openDossier);
  }
  const interviewButton = $("#interviewButton");
  if (interviewButton) {
    interviewButton.append(iconSvg(INTERVIEW_ICON, 18), el("span", "side-label", state.ui.entretien.onglet || "Entretien"));
    interviewButton.setAttribute("aria-label", state.ui.entretien.bouton);
    interviewButton.title = state.ui.entretien.bouton;
    interviewButton.addEventListener("click", openInterview);
  }
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") { closeDossier(); closeInterview(); } });

  // A direct link (?cas=id) opens the case; otherwise show the home menu.
  const params = new URLSearchParams(window.location.search);
  const requestedId = params.get("cas");
  const entry = state.index.cas.find((item) => item.id === requestedId);
  if (window.QuizUI && navigator.serviceWorker) {
    // A tap on a quiz reminder while the app is already open.
    navigator.serviceWorker.addEventListener("message", (event) => {
      if (event.data && event.data.type === "medics-open-quiz") QuizUI.open({ questionId: event.data.id });
    });
  }
  if (params.get("quiz") && window.QuizUI) {
    const questionId = params.get("q");
    await QuizUI.open(questionId === null ? undefined : { questionId: Number(questionId) });
  } else if (entry) {
    await openCase(entry);
  } else {
    showHome();
    if (window.Onboarding) window.Onboarding.show(state.ui, {});
  }
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
  // A new version took over while the app was open: reload once so the new code and data are used.
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      try { if (sessionStorage.getItem("medics:reloaded") === "1") return; sessionStorage.setItem("medics:reloaded", "1"); } catch (error) { /* ignore */ }
      window.location.reload();
    });
  }
}

(function trackTopbarHeight() {
  const bar = document.getElementById("topbar");
  if (!bar || !window.ResizeObserver) return;
  new ResizeObserver(() => document.documentElement.style.setProperty("--topbar-h", bar.offsetHeight + "px")).observe(bar);
})();

init();
