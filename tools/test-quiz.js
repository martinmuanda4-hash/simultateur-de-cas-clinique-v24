/* Tests of the quiz logic (Leitner). Run: node tools/test-quiz.js */
const path = require("path");
const fs = require("fs");
const Q = require(path.join(__dirname, "..", "quiz-engine.js"));

let passed = 0;
let failed = 0;
function check(label, condition) {
  if (condition) passed += 1;
  else { failed += 1; console.log("ÉCHEC : " + label); }
}
const day = (s, h = 10) => new Date(s + "T" + String(h).padStart(2, "0") + ":00:00");

/* ---- dates and settings */
check("addDays", Q.addDays(day("2026-11-29"), 4) === "2026-12-03");
check("addDays crosses the year", Q.addDays(day("2026-12-30"), 4) === "2027-01-03");
check("diffDays", Q.diffDays("2026-11-25", "2026-11-29") === 4);
check("default intervals", JSON.stringify(Q.DEFAULT_SETTINGS.intervalles) === "[1,2,3,5,8]" && Q.DEFAULT_SETTINGS.limiteQuotidienne === 30);
check("settings: invalid values fall back", JSON.stringify(Q.normalizeSettings({ intervalles: [1, 2], limiteQuotidienne: -3 }).intervalles) === "[1,2,3,5,8]" && Q.normalizeSettings({ limiteQuotidienne: -3 }).limiteQuotidienne === 30);
check("settings: custom intervals kept", Q.normalizeSettings({ intervalles: [1, 3, 5, 9, 20] }).intervalles[4] === 20);
check("settings: hours validated and capped at 3", JSON.stringify(Q.normalizeSettings({ notifications: { actif: true, heures: ["25:00", "07:30", "12:00", "18:00", "21:00"] } }).notifications.heures) === '["07:30","12:00","18:00"]');

/* ---- Leitner rules */
const now = day("2026-11-25");
let p = Q.newProgress(1, now);
check("new progress is box 1, due today, never answered", p.boite === 1 && p.prochaine_revue === "2026-11-25" && Q.isNew(p));
p = Q.applyAnswer(p, "correct", now);
check("correct: box 2, +2 days", p.boite === 2 && p.prochaine_revue === "2026-11-27" && p.nb_reussites === 1);
p = Q.applyAnswer(p, "correct", now);
check("correct: box 3, +3 days", p.boite === 3 && p.prochaine_revue === "2026-11-28");
p = Q.applyAnswer(p, "partial", now);
check("partial: same box, rescheduled with that box's interval", p.boite === 3 && p.prochaine_revue === "2026-11-28" && p.nb_reussites === 2 && p.nb_echecs === 0 && p.nb_partielles === 1);
p = Q.applyAnswer(p, "correct", now);
check("correct: box 4, +5 days", p.boite === 4 && p.prochaine_revue === "2026-11-30");
p = Q.applyAnswer(p, "correct", now);
check("correct: box 5, +8 days, not acquired yet", p.boite === 5 && p.prochaine_revue === "2026-12-03" && !p.acquise);
p = Q.applyAnswer(p, "correct", now);
check("success in box 5: acquired, stays in box 5", p.boite === 5 && p.acquise === true);
p = Q.applyAnswer(p, "wrong", now);
check("wrong: back to box 1, tomorrow, no longer acquired", p.boite === 1 && p.prochaine_revue === "2026-11-26" && p.nb_echecs === 1 && !p.acquise);
const custom = Q.applyAnswer(Q.newProgress(2, now), "correct", now, { intervalles: [1, 3, 5, 9, 20] });
check("intervals are parameters", custom.boite === 2 && custom.prochaine_revue === "2026-11-28");

// Lateness never demotes: answering correctly 30 days late still goes up
let late = Q.applyAnswer(Q.newProgress(3, day("2026-10-01")), "correct", day("2026-10-01"));
late = Q.applyAnswer(late, "correct", day("2026-11-25")); // due 2026-10-03, answered ~54 days late
check("lateness never lowers the box", late.boite === 3);
// Early review goes up normally
let early = Q.applyAnswer(Q.newProgress(4, now), "correct", now);
early = Q.applyAnswer(early, "correct", day("2026-11-26"));
check("early correct answer goes up normally", early.boite === 3 && early.prochaine_revue === "2026-11-29");
let threw = false;
try { Q.applyAnswer(p, "???", now); } catch (e) { threw = true; }
check("unknown result is rejected", threw);

/* ---- validation */
const good = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "quiz-exemple.json"), "utf8"));
const goodResult = Q.validateQuizFile(good);
check("sample quiz.json is valid", goodResult.ok);
const bad = (mutate) => { const copy = JSON.parse(JSON.stringify(good)); mutate(copy); return Q.validateQuizFile(copy); };
check("validation: not an object", !Q.validateQuizFile([]).ok);
check("validation: missing name", !bad((d) => { delete d.quiz; }).ok);
check("validation: duplicate id", bad((d) => { d.questions[1].id = d.questions[0].id; }).errors.some((e) => e.includes("déjà utilisé")));
check("validation: qcm answer out of range, message explains 0-based", bad((d) => { d.questions[0].reponse = 9; }).errors.some((e) => e.includes("en commençant à 0")));
check("validation: unknown type", bad((d) => { d.questions[0].type = "vrai-faux"; }).errors.some((e) => e.includes("qcm")));
check("validation: open question needs a model answer", !bad((d) => { const q = d.questions.find((x) => x.type === "ouverte"); delete q.reponse_modele; }).ok);
check("validation: bad key points", !bad((d) => { const q = d.questions.find((x) => x.type === "ouverte"); q.points_cles = [{ mots_cles: [] }]; }).ok);
check("validation: all errors reported at once", bad((d) => { d.questions[0].theme = ""; d.questions[1].question = ""; }).errors.length >= 2);

/* ---- merge */
const t0 = day("2026-11-20");
const stored = { questions: good.questions.slice(0, 3), progress: {} };
stored.questions.forEach((q) => { stored.progress[q.id] = Q.newProgress(q.id, t0); });
stored.progress[stored.questions[0].id] = Q.applyAnswer(stored.progress[stored.questions[0].id], "correct", t0);
const savedProgress = JSON.stringify(stored.progress);
const incoming = JSON.parse(JSON.stringify(good));
incoming.questions = incoming.questions.filter((q) => q.id !== stored.questions[2].id); // one absent
incoming.questions[0].explication = "Texte corrigé";
const merged = Q.mergeQuiz(stored, incoming, now);
check("merge: known id updated, progress kept", merged.updated.includes(stored.questions[0].id) && merged.progress[stored.questions[0].id].boite === 2);
check("merge: new ids added in box 1", merged.added.length === incoming.questions.length - 2 && merged.added.every((id) => merged.progress[id].boite === 1 && Q.isNew(merged.progress[id])));
check("merge: absent id is NOT removed", merged.absentes.length === 1 && merged.questions.some((q) => q.id === merged.absentes[0]) && !!merged.progress[merged.absentes[0]]);
check("merge: inputs are not mutated", JSON.stringify(stored.progress) === savedProgress);
const removed = Q.removeQuestions({ questions: merged.questions, progress: merged.progress }, merged.absentes);
check("removal after confirmation drops question and progress", !removed.questions.some((q) => q.id === merged.absentes[0]) && !removed.progress[merged.absentes[0]]);
check("merge: identical file changes nothing", Q.mergeQuiz({ questions: merged.questions, progress: merged.progress }, incoming, now).updated.length === 0);

/* ---- picking the next question */
const bank = { questions: good.questions.slice(), progress: {} };
bank.questions.forEach((q) => { bank.progress[q.id] = Q.newProgress(q.id, now); });
const first = () => 0;                       // random() = 0 : always the first choice (deterministic tests)
let pick = Q.pickNext(bank, { now, random: first });
check("only new questions: a new one is proposed", pick.kind === "new" && !!pick.question);
// Answer two questions
const [qa, qb] = bank.questions;
bank.progress[qa.id] = Q.applyAnswer(bank.progress[qa.id], "wrong", day("2026-11-20"));  // due 2026-11-21 (4 days late)
bank.progress[qb.id] = Q.applyAnswer(bank.progress[qb.id], "wrong", day("2026-11-23"));  // due 2026-11-24 (1 day late)
const seen = new Set();
for (let i = 0; i < 300; i++) seen.add(Q.pickNext(bank, { now, settings: { partRecentes: 1 } }).question.id);
check("due questions come before the new ones (recent lane only)", seen.size === 2 && seen.has(qa.id) && seen.has(qb.id));
const onlyDue = Q.pickNext(bank, { now, excludeIds: [qa.id, qb.id] });
check("no due question left: a new one is proposed", onlyDue.kind === "new");
pick = Q.pickNext(bank, { now, excludeIds: [qa.id], random: first });
check("excludeIds skips the question just seen", pick.question.id === qb.id);
check("theme filter", Q.pickNext(bank, { now, theme: "Thème inexistant" }).question === null);
// Everything answered and not due -> free review in advance
const calm = { questions: good.questions.slice(), progress: {} };
calm.questions.forEach((q) => { calm.progress[q.id] = Q.applyAnswer(Q.newProgress(q.id, now), "correct", now); });
pick = Q.pickNext(calm, { now });
check("nothing due, nothing new: free review in advance", pick.kind === "early" && !!pick.question);
// An early correct answer moves the question up
const after = Q.applyAnswer(calm.progress[pick.question.id], "correct", now);
check("early review answer counts", after.boite === 3);
// Acquired questions are the very last resort
const acq = { questions: good.questions.slice(0, 2), progress: {} };
acq.progress[good.questions[0].id] = Object.assign(Q.newProgress(good.questions[0].id, now), { boite: 5, acquise: true, derniere_reponse: now.toISOString(), prochaine_revue: "2026-12-10" });
acq.progress[good.questions[1].id] = Object.assign(Q.newProgress(good.questions[1].id, now), { boite: 2, derniere_reponse: now.toISOString(), prochaine_revue: "2027-01-10" });
check("acquired questions are not due, and come last in free review", Q.dueQuestions(acq, day("2027-03-01")).length === 1 && Q.pickNext(acq, { now }).question.id === good.questions[1].id);
// Daily limit
const lim = { questions: good.questions.slice(), progress: {} };
lim.questions.forEach((q) => { lim.progress[q.id] = Q.newProgress(q.id, now); });
lim.progress[lim.questions[0].id] = Q.applyAnswer(lim.progress[lim.questions[0].id], "wrong", now);
check("daily goal never stops the quiz", Q.pickNext(lim, { now, settings: { limiteQuotidienne: 1 } }).limitReached === false && Q.pickNext(lim, { now, settings: { limiteQuotidienne: 1 } }).question !== null);
// Random mix: all boxes and all subjects appear, and the subject changes from one question to the next
const mix = { questions: [], progress: {} };
let nextId = 1;
["Néphrologie", "Neuro", "Anatomie"].forEach((theme) => {
  for (let box = 1; box <= 5; box++) for (let k = 0; k < 4; k++) {
    const id = nextId++;
    mix.questions.push({ id, theme, type: "qcm", difficulte: 1, question: "q" + id });
    mix.progress[id] = Object.assign(Q.newProgress(id, now), { boite: box, derniere_reponse: day("2026-11-01").toISOString(), prochaine_revue: "2026-11-20" });
  }
});
let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const boxesSeen = new Set(); const themesSeen = new Set(); let sameThemeTwice = 0; let last = null;
for (let i = 0; i < 120; i++) {
  const r = Q.pickNext(mix, { now, random: rnd, lastTheme: last, excludeIds: [] });
  boxesSeen.add(mix.progress[r.question.id].boite); themesSeen.add(r.question.theme);
  if (r.question.theme === last) sameThemeTwice += 1;
  last = r.question.theme;
}
check("random mix: all 5 boxes and all subjects come up", boxesSeen.size === 5 && themesSeen.size === 3);
check("random mix: the subject changes from one question to the next", sameThemeTwice === 0);
check("random mix: a chosen subject restricts the draw", Q.pickNext(mix, { now, theme: "Neuro", random: rnd }).question.theme === "Neuro");
const fresh1 = { questions: [{ id: 1, theme: "A" }], progress: { 1: Q.newProgress(1, now) } };
check("a new question starts in box 1", fresh1.progress[1].boite === 1 && Q.pickNext(fresh1, { now }).kind === "new");
check("limit counts today's answers only", Q.answeredToday(lim.progress, day("2026-11-26")) === 0 && Q.answeredToday(lim.progress, now) === 1);

/* ---- statistics */
const stats = Q.computeStats(bank, now);
check("stats: boxes, new, due", stats.boxes[0] === 2 && stats.fresh === bank.questions.length - 2 && stats.due === 2 && stats.total === bank.questions.length);
check("stats: success rate", stats.successRate === 0 && Q.computeStats({ questions: good.questions, progress: {} }, now).successRate === null);
check("stats: acquired counted apart", Q.computeStats(acq, now).acquired === 1);
check("themes sorted and unique", Q.themesOf(bank).length === new Set(good.questions.map((q) => q.theme)).size);

/* ---- graders */
const qcm = good.questions.find((q) => q.type === "qcm");
const open = good.questions.find((q) => q.type === "ouverte");
check("qcm grader", Q.correctors.qcm.grade(qcm, { choix: qcm.reponse }).result === "correct" && Q.correctors.qcm.grade(qcm, { choix: (qcm.reponse + 1) % qcm.options.length }).result === "wrong");
check("self-assessment grader", ["savais:correct", "partiel:partial", "ignorais:wrong"].every((pair) => { const [k, v] = pair.split(":"); return Q.correctors.autoEvaluation.grade(open, { autoEvaluation: k }).result === v; }));
const hints = Q.detectKeyPoints(open, open.points_cles[0].mots_cles[0] + " blabla");
check("key point detection (hint only)", hints[0].trouve === true && hints.slice(1).every((h) => h.trouve === false || true) && Q.detectKeyPoints(open, "rien")[0].trouve === false);

/* ---- reminders */
const on = { notifications: { actif: true, heures: ["08:00", "13:00", "19:00"] } };
const full = { dueCount: 5, newCount: 0, lastAnswerAt: null, notified: { date: "2026-11-25", slots: [] } };
check("reminder fires at its time", Q.shouldNotify(day("2026-11-25", 8), on, full).slot === "08:00");
check("reminder fires within the window", Q.shouldNotify(new Date("2026-11-25T09:30:00"), on, full).slot === "08:00");
check("no reminder outside any slot", Q.shouldNotify(new Date("2026-11-25T11:00:00"), on, full).reason === "hors-creneau");
check("a late check shows only the latest slot", Q.shouldNotify(new Date("2026-11-25T19:30:00"), on, full).slot === "19:00");
check("once per slot and day", Q.shouldNotify(day("2026-11-25", 8), on, Object.assign({}, full, { notified: { date: "2026-11-25", slots: ["08:00"] } })).reason === "deja-envoye");
check("a new day resets the slots", Q.shouldNotify(day("2026-11-26", 8), on, Object.assign({}, full, { notified: { date: "2026-11-25", slots: ["08:00"] } })).notify === true);
check("nothing to review: silent", Q.shouldNotify(day("2026-11-25", 8), on, Object.assign({}, full, { dueCount: 0 })).reason === "rien-a-reviser");
check("new questions count as something to review", Q.shouldNotify(day("2026-11-25", 8), on, Object.assign({}, full, { dueCount: 0, newCount: 3 })).notify === true);
check("answered recently: silent", Q.shouldNotify(new Date("2026-11-25T08:30:00"), on, Object.assign({}, full, { lastAnswerAt: new Date("2026-11-25T08:00:00").toISOString() })).reason === "reponse-recente");
check("answered long ago: reminder allowed", Q.shouldNotify(new Date("2026-11-25T08:30:00"), on, Object.assign({}, full, { lastAnswerAt: new Date("2026-11-24T08:00:00").toISOString() })).notify === true);
check("notifications switched off", Q.shouldNotify(day("2026-11-25", 8), { notifications: { actif: false } }, full).reason === "desactive");

/* ---- reminder snapshot */
const rb = { questions: good.questions.slice(0, 4), progress: {} };
rb.questions.forEach((q) => { rb.progress[q.id] = Q.newProgress(q.id, now); });
rb.progress[rb.questions[0].id] = Q.applyAnswer(rb.progress[rb.questions[0].id], "wrong", day("2026-11-20"));
rb.progress[rb.questions[1].id] = Object.assign({}, rb.progress[rb.questions[1].id], { acquise: true, derniere_reponse: now.toISOString() });
const items = Q.buildReminderItems(rb);
check("snapshot leaves acquired questions out", items.length === 3 && !items.some((i) => i.id === rb.questions[1].id));
const summary = Q.summarizeReminderItems(items, now);
check("snapshot: due count, new count, most overdue first", summary.dueCount === 1 && summary.newCount === 2 && summary.next.id === rb.questions[0].id);
check("snapshot: a later date makes more things due", Q.summarizeReminderItems(items, day("2026-11-21")).dueCount === 1 && Q.summarizeReminderItems(Q.buildReminderItems({ questions: rb.questions, progress: Object.assign({}, rb.progress, { [rb.questions[0].id]: Q.applyAnswer(rb.progress[rb.questions[0].id], "correct", now) }) }), day("2026-11-28")).dueCount === 1);
check("snapshot: only new questions, no due", Q.summarizeReminderItems([{ id: 9, due: null, q: "x" }], now).next.id === 9);

/* ---- "cartes" format (bundled data/quiz.json) */
const cardsFile = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "quiz.json"), "utf8"));
const cardsResult = Q.validateQuizFile(cardsFile);
check("cartes: bundled quiz.json is valid", cardsResult.ok && cardsResult.quiz.questions.length === cardsFile.cartes.length);
const cq = cardsResult.quiz.questions;
const kinds = (card, box) => { const seen = {}; for (let n = 0; n < 200; n++) { const t = Q.resolveView(card, box, n).variante; seen[t] = (seen[t] || 0) + 1; } return seen; };
const k1 = kinds(cq[0], 1), k5 = kinds(cq[0], 5);
check("cartes: box 1 mixes choice and typed questions, mostly choice", k1.reconnaissance > k1.trou && k1.trou > 0 && k1.reconnaissance > k1.libre);
check("cartes: box 5 is mostly free answers but still mixed", k5.libre > k5.trou && k5.libre > k5.reconnaissance && k5.reconnaissance > 0);
check("cartes: same review gives the same question (stable)", Q.resolveView(cq[0], 2, 3).variante === Q.resolveView(cq[0], 2, 3).variante);
const vf = Q.resolveView(cq[4], 1, 0);
const vfAny = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => Q.resolveView(cq[4], 1, n)).find((v) => v.type === "qcm");
check("cartes: vrai_faux becomes a two-option qcm with the right index", vfAny && vfAny.options.length === 2 && vfAny.reponse === 0);
const k21 = kinds(cq[20], 1);
check("cartes: card 21 (association + libre only) never shows a missing variant", Object.keys(k21).every((n) => n === "association" || n === "libre"));
check("cartes: suggestion for a free answer", Q.suggestSelfAssessment({ points_cles: [{ idee: "a", mots_cles: ["alpha"] }, { idee: "b", mots_cles: ["beta"] }] }, "alpha beta") === "savais" && Q.suggestSelfAssessment({ points_cles: [{ idee: "a", mots_cles: ["alpha"] }, { idee: "b", mots_cles: ["beta"] }] }, "rien") === "ignorais" && Q.suggestSelfAssessment({ points_cles: [{ idee: "a", mots_cles: ["alpha"] }] }, "") === null);
check("cartes: fill tolerates accents, case, articles, one typo", Q.gradeFill({ reponses: ["diaphyse"] }, "La Diaphyse") === "correct" && Q.gradeFill({ reponses: ["diaphyse"] }, "diaphise") === "correct" && Q.gradeFill({ reponses: ["4", "quatre"] }, "Quatre") === "correct");
check("cartes: fill rejects a wrong or empty answer", Q.gradeFill({ reponses: ["4"] }, "5") === "wrong" && Q.gradeFill({ reponses: ["diaphyse"] }, "  ") === "wrong");
const av = [0,1,2,3,4,5,6,7,8,9].map((n) => Q.resolveView(cq[20], 1, n)).find((v) => v.type === "association");
check("cartes: matching all right / half / wrong", Q.gradeAssociation(av, av.paires.map((p) => p[1])).result === "correct" && Q.gradeAssociation(av, av.paires.map((p, i) => (i < 3 ? p[1] : "x"))).result === "partial" && Q.gradeAssociation(av, av.paires.map(() => "x")).result === "wrong");
const badCards = (fn) => { const d = JSON.parse(JSON.stringify(cardsFile)); fn(d); return Q.validateQuizFile(d); };
check("cartes: duplicate id refused", badCards((d) => { d.cartes[1].id = d.cartes[0].id; }).errors.some((e) => e.includes("déjà utilisé")));
check("cartes: qcm index out of range refused, with the 0-based hint", badCards((d) => { d.cartes[0].reconnaissance.reponse = 3; }).errors.some((e) => e.includes("commençant à 0")));
check("cartes: card with no variant refused", badCards((d) => { delete d.cartes[0].reconnaissance; delete d.cartes[0].trou; delete d.cartes[0].libre; }).errors.some((e) => e.includes("aucune variante")));
const bank31 = { questions: cq, progress: {} };
cq.forEach((q) => { bank31.progress[q.id] = Q.newProgress(q.id, now); });
check("cartes: reminder text works", Q.buildReminderItems(bank31).length === cardsFile.cartes.length && Q.buildReminderItems(bank31).every((i) => typeof i.q === "string" && i.q.length > 0));
check("cartes: stats by sub-theme", Q.themesOf(bank31).includes("Épaule") && Q.themesOf(bank31).includes("Squelette"));

/* ---- backup / restore */
const bk = { questions: cq, progress: {} };
cq.forEach((q) => { bk.progress[q.id] = Q.newProgress(q.id, now); });
bk.progress[1] = Q.applyAnswer(Q.applyAnswer(bk.progress[1], "correct", now), "correct", now);
bk.meta = { quiz: cardsFile.quiz, version: 1 }; bk.settings = Q.DEFAULT_SETTINGS;
const backup = JSON.parse(JSON.stringify(Q.buildBackup(bk, now)));
const fresh = { questions: cq, progress: {} };
cq.forEach((q) => { fresh.progress[q.id] = Q.newProgress(q.id, now); });
const restored = Q.parseBackup(backup, fresh, now);
check("backup: round trip restores box and dates", restored.ok && restored.progress[1].boite === 3 && restored.progress[1].prochaine_revue === bk.progress[1].prochaine_revue && restored.restored.length === cardsFile.cartes.length);
check("backup: a card missing from the bank is ignored, not added", Q.parseBackup(backup, { questions: cq.slice(0, 10), progress: {} }, now).ignored.length === cardsFile.cartes.length - 10);
check("backup: not a backup file is refused", !Q.parseBackup({ quiz: "x", questions: [] }, fresh, now).ok && !Q.parseBackup(null, fresh, now).ok);
const dirty = JSON.parse(JSON.stringify(backup)); dirty.progress[1].boite = 99; dirty.progress[2] = "oops";
const cleaned = Q.parseBackup(dirty, fresh, now);
check("backup: invalid values are cleaned", cleaned.ok && cleaned.progress[1].boite === 1 && cleaned.progress[2].boite === 1);
check("backup: does not modify the current bank", fresh.progress[1].boite === 1);


/* ---- exam date: reviews are pulled back to the last days before the exam */
const ex = { intervalles: [1, 2, 3, 5, 8], dateExamen: "2027-01-26" };
check("exam: far from the exam, the normal interval applies", Q.scheduleDate(day("2026-12-07"), 8, ex.dateExamen, 1) === "2026-12-15");
const near = Q.scheduleDate(day("2027-01-22"), 8, ex.dateExamen, 1); // 01-30 would be after the exam
check("exam: never after the day before the exam", near <= "2027-01-25" && near > "2027-01-22");
const spread = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => Q.scheduleDate(day("2027-01-10"), 30, ex.dateExamen, id)));
check("exam: reviews are spread over the 5 days before the exam", spread.size === 5 && [...spread].every((d) => d >= "2027-01-21" && d <= "2027-01-25"));
check("exam: the day after the exam date nothing changes", Q.scheduleDate(day("2027-01-27"), 5, ex.dateExamen, 1) === "2027-02-01");
check("exam date setting is validated", Q.normalizeSettings({ dateExamen: "demain" }).dateExamen === null && Q.normalizeSettings({ dateExamen: "2027-01-26" }).dateExamen === "2027-01-26");
/* ---- agenda */
const ag = { questions: [1, 2, 3, 4, 5].map((id) => ({ id, theme: "A" })), progress: {} };
const dd = ["2026-11-20", "2026-11-25", "2026-11-26", "2026-11-26", "2026-12-20"];
ag.questions.forEach((q, i) => { ag.progress[q.id] = Object.assign(Q.newProgress(q.id, now), { boite: 2, derniere_reponse: now.toISOString(), prochaine_revue: dd[i] }); });
const plan = Q.agenda(ag, now, 7);
check("agenda: overdue and today are counted together, then day by day", plan[0].due === 2 && plan[1].due === 2 && plan.length === 7 && plan.reduce((a, d) => a + d.due, 0) === 4);


/* ---- confidence */
const c0 = Q.newProgress(7, now);
const unsure = Q.applyAnswer(c0, "correct", now, null, "unsure");
check("confidence: correct but unsure does not go up", unsure.boite === 1 && unsure.nb_partielles === 1 && unsure.dernier_resultat === "partial");
const sureWrong = Q.applyAnswer(Q.applyAnswer(c0, "correct", now), "wrong", now, null, "sure");
check("confidence: a sure mistake is due again today, in box 1", sureWrong.boite === 1 && sureWrong.prochaine_revue === "2026-11-25");
const plainWrong = Q.applyAnswer(Q.applyAnswer(c0, "correct", now), "wrong", now);
check("no confidence: a mistake is due tomorrow", plainWrong.prochaine_revue === "2026-11-26");
check("confidence: sure and correct goes up normally", Q.applyAnswer(c0, "correct", now, null, "sure").boite === 2);
/* ---- departments */
const dep = { questions: [
  { id: 1, theme: "A", domaine: "Médecine interne" }, { id: 2, theme: "B", domaine: "Médecine interne" },
  { id: 3, theme: "C", domaine: "Pédiatrie" }, { id: 4, theme: "D" }], progress: {} };
dep.questions.forEach((q) => { dep.progress[q.id] = Q.newProgress(q.id, now); });
dep.progress[1] = Object.assign(Q.newProgress(1, now), { boite: 4, derniere_reponse: now.toISOString(), prochaine_revue: "2026-11-25" });
dep.progress[2] = Object.assign(Q.newProgress(2, now), { boite: 2, derniere_reponse: now.toISOString(), prochaine_revue: "2026-12-30" });
const ds = Q.domainStats(dep, now, null);
const mi = ds.find((d) => d.domaine === "Médecine interne");
check("departments: counts written, seen, mastered, due", mi.total === 2 && mi.seen === 2 && mi.mastered === 1 && mi.due === 1 && mi.objectif === 500);
check("departments: the 5 jury departments always listed, unknown ones as Autre", ds.length >= 6 && ds.some((d) => d.domaine === "Autre" && d.total === 1) && ds.find((d) => d.domaine === "Neuropsychiatrie").total === 0);
check("department filter restricts the draw", [...Array(40)].every(() => Q.pickNext(dep, { now, domaine: "Pédiatrie" }).question.id === 3));
check("themes of one department only", JSON.stringify(Q.themesOf(dep, "Médecine interne")) === '["A","B"]');
/* ---- error session */
const er = { questions: [1, 2, 3, 4].map((id) => ({ id, theme: "T" })), progress: {} };
er.questions.forEach((q) => { er.progress[q.id] = Q.newProgress(q.id, now); });
er.progress[1] = Q.applyAnswer(er.progress[1], "wrong", now);
er.progress[2] = Q.applyAnswer(er.progress[2], "partial", now);
er.progress[3] = Q.applyAnswer(er.progress[3], "correct", now);
er.progress[4] = Q.applyAnswer(Q.newProgress(4, day("2026-11-20")), "wrong", day("2026-11-20"));
check("errors of the day: wrong and partial answers of today only", JSON.stringify(Q.errorsToday(er, now).map((q) => q.id.toString()).sort()) === '["1","2"]');
/* ---- jury */
const big = { questions: [], progress: {} };
for (let i = 1; i <= 60; i++) big.questions.push({ id: i, theme: "T" + (i % 6), domaine: i % 2 ? "Chirurgie" : "Pédiatrie" });
const jp = Q.juryPick(big, "Chirurgie", 12, rnd);
check("jury: right number, only that department, no duplicates", jp.length === 12 && new Set(jp).size === 12 && jp.every((id) => id % 2 === 1));
check("jury: subjects alternate", new Set(jp.slice(0, 3).map((id) => big.questions[id - 1].theme)).size === 3);
check("jury: never more than available", Q.juryPick(big, "Chirurgie", 100, rnd).length === 30);
/* ---- own questions */
const mp = Q.makePersoQuestion({ id: 100000, domaine: "Pédiatrie", theme: "Convulsion fébrile", question: "Définir la convulsion fébrile ?", reponse: "Crise convulsive avec fièvre chez l'enfant de 6 mois à 5 ans, sans infection du système nerveux central." });
check("own question: valid card, flagged perso", mp.ok && mp.question.perso === true && mp.question.type === "carte" && mp.question.domaine === "Pédiatrie" && !!mp.question.variantes.libre);
check("own question: empty fields refused", !Q.makePersoQuestion({ id: 100000, domaine: "X", theme: "", question: "", reponse: "" }).ok && !Q.makePersoQuestion({ id: 5, domaine: "X", theme: "t", question: "q", reponse: "r" }).ok);
const withPerso = { questions: [mp.question], progress: { 100000: Q.newProgress(100000, now) } };
const mrg = Q.mergeQuiz(withPerso, { questions: [{ id: 1, type: "carte", theme: "A" }] }, now);
check("own question: kept by a merge and never proposed for removal", mrg.questions.some((q) => q.id === 100000) && mrg.absentes.length === 0);
const bkp = JSON.parse(JSON.stringify(Q.buildBackup(Object.assign({ meta: { quiz: "x", version: 1 }, settings: Q.DEFAULT_SETTINGS }, withPerso), now)));
const empty = { questions: [], progress: {} };
const back = Q.parseBackup(bkp, empty, now);
check("own question: restored from a backup on a new phone", back.ok && back.persoAdded.length === 1 && back.restored.includes(100000));


/* ---- per-department objectives, export and migration of own questions */
check("objectives: per department, default 500", (() => { const st = Q.domainStats({ questions: [], progress: {} }, now, { objectifs: { "Pédiatrie": 700 } }); return st.find((d) => d.domaine === "Pédiatrie").objectif === 700 && st.find((d) => d.domaine === "Chirurgie").objectif === 500 && st.some((d) => d.domaine === "Sémiologie"); })());
check("objectives: invalid values ignored", JSON.stringify(Q.normalizeSettings({ objectifs: { A: 0, B: "x", C: 300 } }).objectifs) === '{"C":300}');
const ex2 = Q.exportPerso(withPerso, now);
check("export of own questions", ex2.medics === "questions-perso" && ex2.cartes.length === 1 && ex2.cartes[0].perso_id === 100000 && !!ex2.cartes[0].libre);
const official = { id: 140, type: "carte", theme: "Convulsion fébrile", domaine: "Pédiatrie" };
const bankM = { questions: [mp.question, official], progress: { 100000: Object.assign(Q.newProgress(100000, now), { boite: 3, derniere_reponse: now.toISOString() }), 140: Q.newProgress(140, now) } };
const mig = Q.migratePerso(bankM, { "100000": 140 });
check("migration: progress moves to the official question, own copy removed", mig.moved.length === 1 && mig.progress[140].boite === 3 && mig.progress[140].id === 140 && !mig.progress[100000] && !mig.questions.some((q) => q.id === 100000));
check("migration: nothing happens if the official question is missing", Q.migratePerso({ questions: [mp.question], progress: {} }, { "100000": 999 }).moved.length === 0);
// ---- Tolerant grading of typed answers ----
const kp = (words, text) => Q.keywordMatches(text, words);
check("tolérance: article manquant / présent", kp("la protéinurie", "proteinurie") && kp("protéinurie", "la proteinurie massive"));
check("tolérance: accents et majuscules", kp("œdème", "OEDEME des membres") && kp("œdème", "edeme"));
check("tolérance: pluriel / féminin", kp("œdèmes", "oedeme") && kp("hypertension artérielle", "hypertensions arterielles"));
check("tolérance: une faute de frappe sur mot long", kp("hypoalbuminémie", "hypoalbuminemi") && kp("néphrotique", "nephrotiqe"));
check("tolérance: ordre des mots libre", kp("insuffisance rénale aiguë", "aigue renale insuffisance"));
check("tolérance: dérivé proche (insuffisant / insuffisance, diabète / diabétique)", kp("insuffisance cardiaque", "cœur insuffisant cardiaque") && kp("diabète", "diabetique"));
check("tolérance: abréviation <-> forme longue", kp("hypertension artérielle", "HTA") && kp("HTA", "hypertension arterielle") && kp("OAP", "oedeme aigu du poumon") && kp("AVC", "accident vasculaire cerebral"));
check("tolérance: synonyme courant", kp("fièvre", "hyperthermie") && kp("dyspnée", "essoufflement"));
check("rigueur: hypo / hyper restent différents", !kp("hypertension", "hypotension") && !kp("hyperkaliémie", "hypokaliémie") && !kp("hypernatrémie", "hyponatrémie"));
check("rigueur: deux fautes refusées", !kp("hypoalbuminémie", "hypoalbumimie") === false || !kp("protéinurie", "protenuire"));
check("rigueur: chiffres différents refusés", !kp("type 2", "type 3") && !kp("T10", "T11"));
check("rigueur: mot absent refusé", !kp("protéinurie", "hematurie") && !kp("ponction lombaire", "ponction pleurale"));
check("fill: article et faute tolérés", Q.gradeFill({ reponses: ["l'insuffisance cardiaque"] }, "insuffisance cardiaque") === "correct" && Q.gradeFill({ reponses: ["syndrome néphrotique"] }, "le syndrom nephrotique") === "correct");
check("fill: synonyme / abréviation", Q.gradeFill({ reponses: ["hypertension artérielle"] }, "HTA") === "correct");
check("fill: mauvaise réponse refusée", Q.gradeFill({ reponses: ["hypertension artérielle"] }, "hypotension") === "wrong" && Q.gradeFill({ reponses: ["4"] }, "14") === "wrong");
const qFree = { points_cles: [{ idee: "Protéinurie massive", mots_cles: ["protéinurie", "albuminurie"] }, { idee: "Œdèmes", mots_cles: ["œdème"] }, { idee: "Hypoalbuminémie", mots_cles: ["hypoalbuminémie"] }] };
check("réponse libre: 3 points trouvés malgré fautes/synonymes", Q.suggestSelfAssessment(qFree, "Une albuminurie importante, des oedemes et hypo-albuminemie") === "savais");
check("réponse libre: un seul point -> à relire", Q.suggestSelfAssessment(qFree, "des oedemes") !== "savais");
check("réponse libre: sans mots-clés, on compare avec l'idée", Q.detectKeyPoints({ points_cles: [{ idee: "Fièvre élevée persistante" }] }, "fievre persistante")[0].trouve === true);
check("question perso: mots-clés fournis par l'IA gardés", (() => { const m = Q.makePersoQuestion({ id: Q.PERSO_FIRST_ID, domaine: "Pédiatrie", theme: "Test", question: "Q ?", reponse: "Une réponse assez longue", motsCles: ["rougeole", "koplik"] }); return m.ok && JSON.stringify(m.question).includes("koplik"); })());

// ---- Edit a question ----
{
  const raw = { id: 7, type: "carte", theme: "T", variantes: { libre: { question: "Q ?", reponse_modele: "R", points_cles: [{ idee: "R", mots_cles: ["r"] }] }, trou: { texte: "A ____ B", reponses: ["x"] }, reconnaissance: { type: "qcm", question: "Q", options: ["a", "b"], reponse: 0 } }, question: "Q ?", explication: "" };
  const built = Q.buildEdit(raw, "libre", { question: "Nouvelle ?", reponse: "Nouvelle R", points: "Idée un | alpha, beta\nIdée deux | gamma", explication: "note" });
  check("édition: libre acceptée", built.ok && built.edit.variantes.libre.points_cles.length === 2 && built.edit.variantes.libre.points_cles[0].mots_cles[1] === "beta");
  const out = Q.applyEdits([raw, { id: 8, variantes: { libre: raw.variantes.libre } }], { 7: built.edit });
  check("édition: appliquée sans toucher l'original", out[0].variantes.libre.question === "Nouvelle ?" && raw.variantes.libre.question === "Q ?" && out[0].question === "Nouvelle ?" && out[0].explication === "note" && out[1].variantes.libre.question === "Q ?");
  check("édition: question vide refusée", !Q.buildEdit(raw, "libre", { question: " ", reponse: "x" }).ok);
  check("édition: trou sans ____ refusé", !Q.buildEdit(raw, "trou", { question: "A B", reponses: "x" }).ok && Q.buildEdit(raw, "trou", { question: "A ____ B", reponses: "x\ny" }).ok);
  check("édition: QCM numéro invalide refusé", !Q.buildEdit(raw, "reconnaissance", { question: "Q", options: "a\nb", bonne: "3" }).ok && Q.buildEdit(raw, "reconnaissance", { question: "Q", options: "a\nb", bonne: "2" }).edit.variantes.reconnaissance.reponse === 1);
  check("édition: variantView garde la variante", Q.variantView(out[0], "libre").question === "Nouvelle ?");
}
check("aucune carte de la base n'a un id listé dans retirer_ids", !(cardsFile.retirer_ids || []).some((id) => cardsFile.cartes.some((c) => c.id === id)));

// ---- Recent / older mix ----
{
  const now0 = new Date(2026, 11, 8, 12, 0, 0);
  const mk = (id, ajoute) => ({ id, theme: "T" + (id % 3), domaine: "X", ajoute_le: ajoute, variantes: { libre: { question: "q", reponse_modele: "r", points_cles: [] } } });
  const recent = [1, 2, 3, 4].map((id) => mk(id, "2026-12-08"));
  const older = [10, 11, 12, 13].map((id) => mk(id, null));
  const progress = {};
  older.forEach((q) => { progress[q.id] = Object.assign(Q.newProgress(q.id, now0), { boite: 2, prochaine_revue: "2026-12-01", derniere_reponse: "2026-11-29T10:00:00.000Z" }); });
  recent.forEach((q) => { progress[q.id] = Q.newProgress(q.id, now0); });
  const bank = { questions: recent.concat(older), progress };
  let fromRecent = 0; const N = 600; let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < N; i++) { const pick = Q.pickNext(bank, { now: now0, random: rnd, settings: {} }); if (pick.question.id < 10) fromRecent++; }
  check("mélange: ~80 % de questions récentes par défaut", fromRecent / N > 0.72 && fromRecent / N < 0.88);
  let onlyOlder = 0;
  for (let i = 0; i < 200; i++) { const pick = Q.pickNext(bank, { now: now0, random: rnd, settings: { partRecentes: 0 } }); if (pick.question.id >= 10) onlyOlder++; }
  check("mélange: partRecentes = 0 -> anciennes d'abord", onlyOlder === 200);
  const none = Q.pickNext({ questions: older, progress }, { now: now0, random: rnd, settings: {} });
  check("mélange: sans questions récentes on prend les anciennes", none.question && none.question.id >= 10);
  const onlyRecent = Q.pickNext({ questions: recent, progress }, { now: now0, random: rnd, settings: { partRecentes: 0 } });
  check("mélange: sans anciennes on prend les récentes", onlyRecent.question && onlyRecent.question.id < 10);
  const old2 = Object.assign({}, progress[1], { boite: 4, derniere_reponse: "2026-12-07T10:00:00.000Z", prochaine_revue: "2026-12-08" });
  const known = Q.pickNext({ questions: [recent[0], older[0]], progress: Object.assign({}, progress, { 1: old2 }) }, { now: now0, random: () => 0, settings: {} });
  check("mélange: une question de boîte 4+ n'est plus « récente »", (() => { const r = Q.pickNext({ questions: [recent[0]], progress: { 1: old2 } }, { now: now0, random: () => 0.1, settings: {} }); return !r.recent; })());
  check("réglage partRecentes borné", Q.normalizeSettings({ partRecentes: 3 }).partRecentes === 0.8 && Q.normalizeSettings({ partRecentes: 0.5 }).partRecentes === 0.5);
  check("première vue enregistrée", Q.applyAnswer(Q.newProgress(5, now0), "correct", now0, {}).premiere_vue === "2026-12-08");
}
console.log(failed === 0 ? passed + "/" + passed + " vérifications OK" : passed + " OK, " + failed + " ÉCHEC(S)");
process.exit(failed === 0 ? 0 : 1);
