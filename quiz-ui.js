/*
 * MEDIC'S – Quiz screens.
 * Interface only: every rule (boxes, choice of the next question, validation, merge) comes from
 * QuizEngine, every record from QuizStore. It reuses the helpers of app.js (el, $, iconSvg, state).
 * Texts are in data/interface.json under "quiz".
 */
window.QuizUI = (function () {
  "use strict";

  const Engine = window.QuizEngine;
  const Store = window.QuizStore;
  const Notifications = window.QuizNotifications;

  const ICON_QUIZ = "M8 7h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM9 4h8a2 2 0 0 1 2 2M9.5 14l2 2 3.5-4";
  const ICON_PLUS = "M12 5v14M5 12h14";
  const ICON_SCAN = "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10";
  const ICON_ALERT = "M12 8v5M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z";
  const ICON_TARGET = "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z";
  const ICON_CHART = "M4 20V10M10 20V4M16 20v-7M22 20H2";
  const ICON_GEAR = "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z";

  const quiz = {
    bank: null,     // { meta, questions, progress, settings }
    theme: null,    // optional theme filter
    domaine: null,  // optional department filter
    deptOpen: false, // departments list unfolded?
    confidence: null, // "sure" | "unsure" | null, for the question on screen
    mode: null,     // null | "errors" (practice without recording)
    errorQueue: [],
    jury: null,
    session: { answered: 0, correct: 0 },
    lastId: null,
    lastTheme: null,
    loaded: false
  };

  const T = () => state.ui.quiz;
  const now = () => new Date();

  /* ------------------------------------------------------------------ */
  /* Data                                                                */
  /* ------------------------------------------------------------------ */

  function loadBank() {
    quiz.bank = Store.load();
    return quiz.bank;
  }

  function persist() {
    Store.saveProgress(quiz.bank.progress);
    Store.saveSettings(quiz.bank.settings);
    Notifications.syncSnapshot(quiz.bank, quiz.bank.settings).catch(() => {});
  }

  /** Applies an import (already validated) and saves it. Returns the merge report. */
  function applyImport(file, removeAbsent) {
    const bank = quiz.bank || loadBank();
    let report = Engine.mergeQuiz({ questions: bank.questions, progress: bank.progress }, file, now());
    let questions = report.questions;
    let progress = report.progress;
    if (removeAbsent && report.absentes.length) {
      const trimmed = Engine.removeQuestions({ questions, progress }, report.absentes);
      questions = trimmed.questions;
      progress = trimmed.progress;
    }
    Store.saveQuestions({ quiz: file.quiz, version: file.version }, questions);
    Store.saveProgress(progress);
    quiz.bank = Store.load();
    Notifications.syncSnapshot(quiz.bank, quiz.bank.settings).catch(() => {});
    return report;
  }

  /**
   * On first use, and whenever the bundled data/quiz.json has a higher version, merge it in.
   * Nothing is ever deleted automatically.
   */
  const SAMPLE_QUIZ_NAME = "Quiz d'exemple : paludisme, neurologie, urgences";

  async function syncBundledQuiz() {
    try {
      const response = await fetch("data/quiz.json", { cache: "no-cache" });
      if (!response.ok) return null;
      const raw = await response.json();
      const check = Engine.validateQuizFile(raw);
      if (!check.ok) return null;
      // Optional "retirer_ids": cards the author withdrew from the bank (removed once, when the version rises).
      const withdrawn = Array.isArray(raw.retirer_ids) ? raw.retirer_ids.filter((n) => Number.isInteger(n)) : [];
      const migrations = raw.migrations_perso && typeof raw.migrations_perso === "object" ? raw.migrations_perso : null;
      const imposed = raw.reglages_imposes && typeof raw.reglages_imposes === "object" ? raw.reglages_imposes : null;
      const applyBundled = (removeAbsent) => {
        const report = applyImport(check.quiz, removeAbsent);
        if (imposed) { // settings the author wants applied once, when the version rises
          const current = quiz.bank || Store.load();
          current.settings = Engine.normalizeSettings(Object.assign({}, current.settings, imposed));
          Store.saveSettings(current.settings);
          quiz.bank = Store.load();
        }
        if (migrations) { // own questions now part of the base file: keep their progress, drop the own copy
          const current = quiz.bank || Store.load();
          const moved = Engine.migratePerso({ questions: current.questions, progress: current.progress }, migrations);
          if (moved.moved.length) {
            Store.saveQuestions({ quiz: check.quiz.quiz, version: check.quiz.version }, moved.questions);
            Store.saveProgress(moved.progress);
            quiz.bank = Store.load();
          }
        }
        if (withdrawn.length) {
          const current = quiz.bank || Store.load();
          const trimmed = Engine.removeQuestions({ questions: current.questions, progress: current.progress }, withdrawn);
          Store.saveQuestions({ quiz: check.quiz.quiz, version: check.quiz.version }, trimmed.questions);
          Store.saveProgress(trimmed.progress);
          quiz.bank = Store.load();
        }
        return report;
      };
      const bank = quiz.bank || loadBank();
      // The first bundled quiz was only a sample: the real one replaces it (own imports are never touched).
      if (bank.meta && bank.meta.quiz === SAMPLE_QUIZ_NAME && check.quiz.quiz !== SAMPLE_QUIZ_NAME) {
        Store.saveQuestions({ quiz: check.quiz.quiz, version: check.quiz.version }, []);
        Store.saveProgress({});
        quiz.bank = Store.load();
        return applyBundled(false);
      }
      if (bank.meta && bank.meta.version >= check.quiz.version) return null;
      return applyBundled(false);
    } catch (error) {
      return null;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  function page(className) {
    $("#topbar").hidden = true;
    $("#monitor").hidden = true;
    if (typeof stopMonitor === "function") stopMonitor();
    const stage = $("#stage");
    stage.innerHTML = "";
    const node = el("section", "home quiz-page enter" + (className ? " " + className : ""));
    stage.append(node);
    window.scrollTo({ top: 0 });
    return node;
  }

  function button(label, className, onClick) {
    const node = el("button", "btn " + className, label);
    node.type = "button";
    node.addEventListener("click", onClick);
    return node;
  }

  function backButton(label, target) {
    return button("← " + label, "btn-ghost back-btn", target);
  }

  function frDate(isoDate) {
    const [y, m, d] = isoDate.split("-");
    return d + "/" + m + "/" + y;
  }

  function when(isoDate) {
    const days = Engine.diffDays(Engine.toDateString(now()), isoDate);
    if (days <= 0) return T().aujourdhui;
    if (days === 1) return T().demain;
    return T().dansJours.replace("{n}", days) + " (" + frDate(isoDate) + ")";
  }

  function counts() {
    const stats = Engine.computeStats({ questions: quiz.bank.questions, progress: quiz.bank.progress }, now(), quiz.theme, quiz.domaine);
    return { stats, today: Engine.answeredToday(quiz.bank.progress, now()) };
  }

  /* ------------------------------------------------------------------ */
  /* Quiz home                                                           */
  /* ------------------------------------------------------------------ */

  function showQuizHome() {
    quiz.mode = null;
    quiz.jury = null;
    if (!quiz.bank) loadBank();
    const text = T();
    const root = page();
    root.append(backButton(text.retourMenu, backToMenu), el("h1", "home-title", text.titre));

    if (quiz.bank.questions.length === 0) {
      root.append(el("p", "home-empty", text.aucuneQuestion));
      root.append(button(text.importer, "btn-primary btn-block", showSettings));
      return;
    }

    const { stats, today } = counts();
    const hero = el("div", "hero quiz-hero");
    hero.append(el("span", "hero-kicker", text.aReviser));
    const big = el("div", "quiz-hero-count");
    big.append(el("span", "quiz-hero-number", String(stats.due)), el("span", "quiz-hero-unit", stats.due > 1 ? text.questionsDues : text.questionDue));
    hero.append(big);
    hero.append(el("span", "hero-meta", text.nouvelles.replace("{n}", stats.fresh) + " · " + (today >= quiz.bank.settings.limiteQuotidienne ? text.objectifAtteint : text.aujourdhuiCompteur).replace("{n}", today).replace("{max}", quiz.bank.settings.limiteQuotidienne)));
    const play = button(text.uneQuestion, "hero-btn quiz-now", () => nextQuestion(false));
    hero.append(play);
    root.append(hero);
    const nudge = backupReminder(text);
    if (nudge) root.append(nudge);
    if (quiz.session.answered > 0) {
      root.append(el("p", "quiz-session", text.seance.replace("{n}", quiz.session.answered).replace("{ok}", quiz.session.correct)));
    }

    const errorCount = Engine.errorsToday({ questions: quiz.bank.questions, progress: quiz.bank.progress }, now()).length;
    const row = el("div", "quiz-links");
    [
      [text.modeJury, ICON_TARGET, showJurySetup],
      [errorCount ? text.erreursDuJour.replace("{n}", errorCount) : text.erreursAucune, ICON_ALERT, errorCount ? startErrorSession : null],
      [text.scanTitre, ICON_SCAN, showScan],
      [text.ajouterQuestion, ICON_PLUS, showAddQuestion],
      [text.statistiques, ICON_CHART, showStats],
      [text.reglages, ICON_GEAR, showSettings]
    ].forEach(([label, icon, action]) => {
      const tile = el("button", "tile tile-express quiz-link");
      tile.type = "button";
      const holder = el("span", "tile-icon");
      holder.append(iconSvg(icon, 22));
      tile.append(holder, el("span", "tile-name", label));
      if (action) tile.addEventListener("click", action); else tile.disabled = true;
      row.append(tile);
    });
    root.append(row);

    // Countdown to the exam + planned reviews for the coming days
    const examDate = quiz.bank.settings.dateExamen;
    const daysLeft = examDate ? Engine.diffDays(Engine.toDateString(now()), examDate) : null;
    if (daysLeft !== null && daysLeft >= 0) {
      root.append(el("p", "quiz-exam", daysLeft === 0 ? text.examenAujourdhui : (daysLeft === 1 ? text.examenDemain : text.examenDans.replace("{n}", daysLeft))));
    }
    const plan = Engine.agenda({ questions: quiz.bank.questions, progress: quiz.bank.progress }, now(), 7, quiz.theme, quiz.domaine);
    if (plan.some((day) => day.due > 0)) {
      root.append(el("h2", "home-section", text.calendrier));
      const strip = el("div", "quiz-agenda");
      plan.forEach((day, index) => {
        const cell = el("div", "quiz-agenda-day" + (index === 0 ? " today" : "") + (day.due === 0 ? " empty" : ""));
        const [y, m, d] = day.date.split("-").map(Number);
        const label = index === 0 ? text.aujourdhuiCourt : index === 1 ? text.demainCourt : new Date(y, m - 1, d).toLocaleDateString("fr", { weekday: "short" }).replace(".", "");
        cell.append(el("span", "quiz-agenda-label", label), el("strong", "quiz-agenda-n", String(day.due)));
        strip.append(cell);
      });
      root.append(strip, el("p", "quiz-note", text.calendrierNote));
    }

    // Subjects: big subjects, each unfolding into its themes
    const deptStats = Engine.domainStats({ questions: quiz.bank.questions, progress: quiz.bank.progress }, now(), quiz.bank.settings);
    const shown = (d) => d.total > 0 || Engine.JURY_DEPARTMENTS.includes(d.domaine) || Engine.EXTRA_SUBJECTS.includes(d.domaine);
    const order = Engine.JURY_DEPARTMENTS.concat(Engine.EXTRA_SUBJECTS);
    const rank = (name) => { const k = order.indexOf(name); return k < 0 ? (name === "Autre" ? 999 : 500) : k; };
    const subjects = deptStats.filter(shown).sort((a, b) => rank(a.domaine) - rank(b.domaine));
    const totalWritten = subjects.reduce((n, d) => n + d.total, 0);
    const totalTarget = subjects.reduce((n, d) => n + d.objectif, 0);

    const current = quiz.domaine ? quiz.domaine + (quiz.theme ? " › " + quiz.theme : "") : text.toutesMatieres;
    const outer = el("details", "quiz-matieres");
    outer.open = quiz.matieresOpen === true;
    outer.addEventListener("toggle", () => { quiz.matieresOpen = outer.open; });
    const outerSummary = el("summary", "quiz-matieres-summary");
    outerSummary.append(el("span", "quiz-matieres-label", text.matieres), el("strong", "quiz-matieres-current", current));
    const matBody = el("div", "quiz-matieres-body");
    outer.append(outerSummary, matBody);
    const select = (domaine, theme) => { quiz.domaine = domaine; quiz.theme = theme; quiz.deptOpen = domaine; quiz.matieresOpen = false; showQuizHome(); };
    const all = el("button", "quiz-chip quiz-all" + (!quiz.domaine ? " on" : ""), text.toutesMatieres);
    all.type = "button";
    all.setAttribute("aria-pressed", !quiz.domaine ? "true" : "false");
    all.addEventListener("click", () => select(null, null));
    matBody.append(all);

    const list = el("div", "quiz-subjects");
    const emptyList = el("div", "quiz-subjects");
    subjects.forEach((d) => {
      const fold = el("details", "quiz-subject" + (quiz.domaine === d.domaine ? " on" : ""));
      fold.open = quiz.deptOpen === d.domaine || quiz.domaine === d.domaine;
      const summary = el("summary", "quiz-subject-summary");
      const head = el("span", "quiz-dept-head");
      head.append(el("strong", null, d.domaine), el("span", "quiz-dept-count", d.total + "/" + d.objectif));
      const track = el("span", "quiz-bar-track");
      const fill = el("span", "quiz-bar-fill tone-b3");
      fill.style.width = Math.min(100, Math.round((100 * d.total) / d.objectif)) + "%";
      track.append(fill);
      summary.append(head);
      fold.append(summary);
      fold.addEventListener("toggle", () => { if (fold.open) quiz.deptOpen = d.domaine; else if (quiz.deptOpen === d.domaine) quiz.deptOpen = null; });

      const body = el("div", "quiz-subject-body");
      body.append(track, el("span", "quiz-dept-sub", d.total === 0 ? text.matiereVide : text.deptDetail.replace("{vues}", d.seen).replace("{maitrisees}", d.mastered).replace("{dues}", d.due)));
      const counts = new Map();
      quiz.bank.questions.filter((q) => Engine.domainOf(q) === d.domaine).forEach((q) => counts.set(q.theme, (counts.get(q.theme) || 0) + 1));
      const chips = el("div", "quiz-chips");
      const whole = el("button", "quiz-chip" + (quiz.domaine === d.domaine && !quiz.theme ? " on" : ""), text.toutLaMatiere);
      whole.type = "button";
      whole.setAttribute("aria-pressed", quiz.domaine === d.domaine && !quiz.theme ? "true" : "false");
      whole.addEventListener("click", () => select(d.domaine, null));
      chips.append(whole);
      Array.from(counts.keys()).sort((a, b) => String(a).localeCompare(String(b), "fr")).forEach((theme) => {
        const on = quiz.domaine === d.domaine && quiz.theme === theme;
        const chip = el("button", "quiz-chip" + (on ? " on" : ""), theme + " (" + counts.get(theme) + ")");
        chip.type = "button";
        chip.setAttribute("aria-pressed", on ? "true" : "false");
        chip.addEventListener("click", () => select(d.domaine, theme));
        chips.append(chip);
      });
      body.append(chips);
      fold.append(body);
      (d.total === 0 && quiz.domaine !== d.domaine ? emptyList : list).append(fold);
    });
    matBody.append(list);
    if (emptyList.children.length) {
      const soon = el("details", "quiz-subject quiz-soon");
      soon.append(el("summary", "quiz-subject-summary", text.matieresVides.replace("{n}", String(emptyList.children.length))), emptyList);
      matBody.append(soon);
    }
    matBody.append(el("p", "quiz-note", text.deptNote));
    root.append(outer);
  }

  /** Back to the main menu of the app (showHome of app.js). */
  function backToMenu() {
    window.showHome();
  }

  /* ------------------------------------------------------------------ */
  /* Question                                                            */
  /* ------------------------------------------------------------------ */

  function nextQuestion(ignoreLimit, forcedId) {
    if (!quiz.bank) loadBank();
    const text = T();
    if (quiz.mode === "errors") {
      const stored = quiz.errorQueue.length ? quiz.bank.questions.find((q) => q.id === quiz.errorQueue[0]) : null;
      if (stored) { showQuestion(stored, "errors"); return; }
      const done = page();
      done.append(el("h1", "home-title", text.erreursFiniTitre), el("p", "home-empty", text.erreursFini));
      done.append(button(text.terminer, "btn-primary btn-block", finishSession));
      return;
    }
    if (forcedId !== undefined) {
      const forced = quiz.bank.questions.find((q) => q.id === forcedId);
      if (forced) { showQuestion(forced, quiz.bank.progress[forced.id] && Engine.isDue(quiz.bank.progress[forced.id], Engine.toDateString(now())) ? "due" : Engine.isNew(quiz.bank.progress[forced.id]) ? "new" : "early"); return; }
    }
    const pick = Engine.pickNext({ questions: quiz.bank.questions, progress: quiz.bank.progress }, {
      now: now(), theme: quiz.theme, domaine: quiz.domaine, excludeIds: quiz.lastId === null ? [] : [quiz.lastId], lastTheme: quiz.lastTheme, settings: quiz.bank.settings
    });
    if (pick.question) { showQuestion(pick.question, pick.kind); return; }
    // Maybe the only candidate was the one just seen: allow it.
    if (quiz.lastId !== null) {
      const again = Engine.pickNext({ questions: quiz.bank.questions, progress: quiz.bank.progress }, { now: now(), theme: quiz.theme, domaine: quiz.domaine, lastTheme: quiz.lastTheme, settings: quiz.bank.settings });
      if (again.question) { showQuestion(again.question, again.kind); return; }
    }
    const root = page();
    root.append(el("h1", "home-title", text.rienTitre));
    root.append(el("p", "home-empty", text.rienARevoir));
    root.append(button(text.terminer, "btn-ghost btn-block", showQuizHome));
  }

  const KIND_LABELS = { due: "kindDue", new: "kindNew", early: "kindEarly", errors: "kindErreurs" };

  function questionHeader(root, question, kind) {
    const text = T();
    const progress = quiz.bank.progress[question.id];
    const bar = el("div", "quiz-meta");
    bar.append(el("span", "quiz-badge kind-" + kind, text[KIND_LABELS[kind]]));
    bar.append(el("span", "quiz-badge", question.theme));
    bar.append(el("span", "quiz-badge", text.difficulte + " " + question.difficulte + "/3"));
    if (progress && !Engine.isNew(progress)) bar.append(el("span", "quiz-badge", text.boite + " " + progress.boite));
    root.append(bar);
    if (kind === "early") root.append(el("p", "quiz-note", text.noteEnAvance));
    if (kind === "errors") root.append(el("p", "quiz-note", text.noteErreurs));
    root.append(el("h1", "quiz-question", question.question));
    if (kind !== "errors" && !quiz.jury) {
      const row = el("div", "quiz-confidence");
      row.append(el("span", "quiz-confidence-label", text.confiance));
      [["sure", text.confianceSure], ["unsure", text.confianceDoute]].forEach(([value, label]) => {
        const chip = el("button", "quiz-chip" + (quiz.confidence === value ? " on" : ""), label);
        chip.type = "button";
        chip.setAttribute("aria-pressed", quiz.confidence === value ? "true" : "false");
        chip.addEventListener("click", () => {
          quiz.confidence = quiz.confidence === value ? null : value;
          Array.from(row.querySelectorAll(".quiz-chip")).forEach((c, i) => {
            const on = quiz.confidence === ["sure", "unsure"][i];
            c.classList.toggle("on", on); c.setAttribute("aria-pressed", on ? "true" : "false");
          });
        });
        row.append(chip);
      });
      root.append(row);
    }
  }

  function showQuestion(stored, kind) {
    quiz.confidence = null;
    const root = page();
    const progress = quiz.bank.progress[stored.id];
    const attempts = progress ? progress.nb_reussites + progress.nb_echecs + progress.nb_partielles : 0;
    const question = Engine.resolveView(stored, progress ? progress.boite : 1, attempts);
    questionHeader(root, question, kind);
    if (question.type === "qcm") renderQcm(root, question, kind);
    else if (question.type === "trou") renderFill(root, question, kind);
    else if (question.type === "association") renderMatching(root, question, kind);
    else renderOpen(root, question, kind);
    root.append(button(T().terminer, "btn-ghost btn-block quiz-quit", finishSession));
  }

  function renderQcm(root, question, kind) {
    const list = el("div", "quiz-options");
    question.options.forEach((option, index) => {
      const choice = el("button", "quiz-option", option);
      choice.type = "button";
      choice.addEventListener("click", () => {
        const graded = Engine.correctors.qcm.grade(question, { choix: index });
        record(question, graded.result);
        showCorrection(question, kind, graded.result, { choix: index });
      });
      list.append(choice);
    });
    root.append(list);
  }

  /** Fill in the blank: type the missing word(s). */
  function renderFill(root, question, kind) {
    const text = T();
    const input = el("input", "input quiz-fill");
    input.type = "text";
    input.autocomplete = "off";
    input.autocapitalize = "none";
    input.spellcheck = false;
    input.placeholder = text.placeholderTrou;
    input.setAttribute("aria-label", text.placeholderTrou);
    const submit = (typed) => {
      const result = Engine.gradeFill(question, typed);
      record(question, result);
      showCorrection(question, kind, result, { typed });
    };
    const form = el("form", "quiz-fill-form");
    form.addEventListener("submit", (event) => { event.preventDefault(); submit(input.value); });
    const ok = button(text.valider, "btn-primary", () => submit(input.value));
    ok.type = "submit";
    form.append(input, ok);
    root.append(form, button(text.jeNeSaisPas, "btn-ghost btn-block", () => submit("")));
    setTimeout(() => { try { input.focus(); } catch (error) { /* no focus */ } }, 50);
  }

  /** Matching: pick the role of each part, then validate. */
  function renderMatching(root, question, kind) {
    const text = T();
    const rights = question.paires.map((pair) => pair[1]);
    const shuffled = rights.slice().sort((a, b) => (a < b ? -1 : 1));
    const picks = question.paires.map(() => "");
    const list = el("div", "quiz-match");
    question.paires.forEach((pair, i) => {
      const row = el("label", "quiz-match-row");
      row.append(el("span", "quiz-match-left", pair[0]));
      const select = el("select", "input quiz-match-select");
      select.append(el("option", null, text.associerChoisir));
      select.firstChild.value = "";
      shuffled.forEach((right) => { const option = el("option", null, right); option.value = right; select.append(option); });
      select.addEventListener("change", () => { picks[i] = select.value; ok.disabled = picks.some((p) => !p); });
      row.append(select);
      list.append(row);
    });
    const ok = button(text.valider, "btn-primary btn-block", () => {
      const graded = Engine.gradeAssociation(question, picks);
      record(question, graded.result);
      showCorrection(question, kind, graded.result, { picks, good: graded.good, total: graded.total });
    });
    ok.disabled = true;
    root.append(list, ok);
  }

  /** Open question: write (or think), reveal, then judge yourself. */
  function renderOpen(root, question, kind) {
    const text = T();
    const area = el("textarea", "input quiz-answer");
    area.rows = 4;
    area.placeholder = text.placeholderOuverte;
    area.setAttribute("aria-label", text.placeholderOuverte);
    const reveal = button(text.voirReponse, "btn-blue btn-block", () => {
      area.disabled = true;
      reveal.hidden = true;
      renderModelAnswer(root, question, kind, area.value);
    });
    root.append(area, reveal);
  }

  /** AI correction of a typed free answer (only if the server function is configured). */
  function correctWithAi(root, question, written, choices) {
    const text = T();
    window.MedicsIA.enabled().then((on) => {
      if (!on || !root.isConnected) return;
      const box = el("div", "quiz-ai");
      box.append(el("p", "quiz-note", text.iaEnCours));
      root.insertBefore(box, choices.previousSibling || choices);
      window.MedicsIA.gradeFree({
        question: question.question, reponse_modele: question.reponse_modele,
        points_cles: question.points_cles, explication: question.explication, reponse: written
      }).then((data) => {
        box.innerHTML = "";
        if (!data || !["correct", "partiel", "incorrect"].includes(data.verdict)) { box.remove(); return; }
        const map = { correct: ["savais", text.iaCorrect], partiel: ["partiel", text.iaPartiel], incorrect: ["ignorais", text.iaIncorrect] };
        box.append(el("strong", "quiz-ai-verdict v-" + data.verdict, text.iaTitre + " : " + map[data.verdict][1]));
        if (data.commentaire) box.append(el("p", "quiz-ai-comment", String(data.commentaire)));
        if (Array.isArray(data.points_manquants) && data.points_manquants.length) {
          box.append(el("p", "quiz-note", text.iaManquants + " " + data.points_manquants.join(" ; ")));
        }
        box.append(el("p", "quiz-note", text.iaAvertissement));
        const kwNote = root.querySelector(".quiz-kw-note");
        if (kwNote) kwNote.remove();
        Array.from(choices.children).forEach((b) => b.classList.remove("suggested"));
        const index = ["savais", "partiel", "ignorais"].indexOf(map[data.verdict][0]);
        if (choices.children[index]) choices.children[index].classList.add("suggested");
      });
    });
  }

  function renderModelAnswer(root, question, kind, written) {
    const text = T();
    const box = el("div", "quiz-model");
    box.append(el("h2", "quiz-model-title", text.reponseModele), el("p", "quiz-model-text", question.reponse_modele));
    if (question.points_cles && question.points_cles.length) {
      box.append(el("h3", "quiz-model-sub", text.pointsCles));
      const hints = written && written.trim() ? Engine.detectKeyPoints(question, written) : null;
      const list = el("ul", "quiz-points");
      question.points_cles.forEach((point, n) => {
        const item = el("li", "quiz-point" + (hints && hints[n].trouve ? " found" : ""));
        item.append(el("span", "quiz-point-mark", hints ? (hints[n].trouve ? "✓" : "•") : "•"), el("span", null, point.idee));
        list.append(item);
      });
      box.append(list);
      if (hints) box.append(el("p", "quiz-note", text.indiceMotsCles));
    }
    root.append(box);

    // The self-assessment goes through the corrector interface: a keyword or AI corrector
    // can replace Engine.correctors.autoEvaluation later without changing this screen.
    const corrector = Engine.correctors.mots_cles || Engine.correctors.ia || Engine.correctors.autoEvaluation;
    root.append(el("h2", "home-section", text.etesVous));
    const choices = el("div", "quiz-self");
    const suggested = written && written.trim() ? Engine.suggestSelfAssessment(question, written) : null;
    [["savais", text.jeSavais, "good"], ["partiel", text.partiellement, "mid"], ["ignorais", text.jeNeSavaisPas, "bad"]].forEach(([value, label, tone]) => {
      choices.append(button(label, "quiz-self-btn tone-" + tone + (value === suggested ? " suggested" : ""), () => {
        const graded = corrector.grade(question, { autoEvaluation: value, texte: written });
        record(question, graded.result);
        showCorrection(question, kind, graded.result, { written });
      }));
    });
    root.append(choices);
    if (suggested) root.append(el("p", "quiz-note quiz-kw-note", text.suggestionAuto));
    if (written && written.trim() && window.MedicsIA) correctWithAi(root, question, written, choices);
    const quit = root.querySelector(".quiz-quit");
    if (quit) root.append(quit);
  }

  /* ------------------------------------------------------------------ */
  /* Recording an answer, correction screen                              */
  /* ------------------------------------------------------------------ */

  const lastMove = {};

  function record(question, result) {
    if (quiz.mode === "errors") { // practice only: the calendar of reviews is left untouched
      delete lastMove[question.id];
      quiz.errorQueue = quiz.errorQueue.filter((id) => id !== question.id);
      if (result !== "correct") quiz.errorQueue.push(question.id);
      quiz.session.answered += 1;
      if (result === "correct") quiz.session.correct += 1;
      return;
    }
    const before = quiz.bank.progress[question.id] || Engine.newProgress(question.id, now());
    const after = Engine.applyAnswer(before, result, now(), quiz.bank.settings, quiz.confidence);
    quiz.bank.progress[question.id] = after;
    quiz.lastId = question.id;
    quiz.lastTheme = question.theme;
    quiz.session.answered += 1;
    if (result === "correct") quiz.session.correct += 1;
    lastMove[question.id] = { from: before.boite, to: after.boite, acquise: after.acquise && !before.acquise, next: after.prochaine_revue };
    persist();
  }

  function showCorrection(question, kind, result, detail) {
    const text = T();
    const root = page();
    const banner = el("div", "quiz-result tone-" + { correct: "good", partial: "mid", wrong: "bad" }[result]);
    banner.append(el("strong", null, text["resultat_" + result]));
    root.append(banner);
    root.append(el("h1", "quiz-question", question.question));

    if (question.type === "qcm") {
      const list = el("div", "quiz-options done");
      question.options.forEach((option, index) => {
        const row = el("div", "quiz-option" + (index === question.reponse ? " right" : index === detail.choix ? " wrong" : ""));
        row.append(el("span", "quiz-option-mark", index === question.reponse ? "✓" : index === detail.choix ? "✗" : ""), el("span", null, option));
        list.append(row);
      });
      root.append(list);
    } else if (question.type === "trou") {
      const box = el("div", "quiz-model");
      if (detail.typed) box.append(el("h2", "quiz-model-title", text.votreReponse), el("p", "quiz-model-text", detail.typed));
      box.append(el("h2", "quiz-model-title", text.reponseAttendue), el("p", "quiz-model-text", question.reponses[0]));
      root.append(box);
    } else if (question.type === "association") {
      const list = el("div", "quiz-options done");
      question.paires.forEach((pair, i) => {
        const right = detail.picks[i] === pair[1];
        const row = el("div", "quiz-option " + (right ? "right" : "wrong"));
        row.append(el("span", "quiz-option-mark", right ? "✓" : "✗"),
          el("span", null, pair[0] + " → " + pair[1] + (right ? "" : "  (" + text.votreReponse.toLowerCase() + " : " + detail.picks[i] + ")")));
        list.append(row);
      });
      root.append(list, el("p", "quiz-note", text.associationScore.replace("{n}", detail.good).replace("{m}", detail.total)));
    } else {
      const box = el("div", "quiz-model");
      box.append(el("h2", "quiz-model-title", text.reponseModele), el("p", "quiz-model-text", question.reponse_modele));
      root.append(box);
    }

    if (question.a_verifier) root.append(el("p", "quiz-warn", text.aVerifier));
    if (question.explication) {
      const explain = el("div", "quiz-explain");
      explain.append(el("h2", "quiz-model-title", text.explication), el("p", "quiz-model-text", question.explication));
      root.append(explain);
    }

    const move = lastMove[question.id];
    if (quiz.mode === "errors") root.append(el("p", "quiz-note", result === "correct" ? text.erreursReussie : text.erreursRevient));
    if (move) {
      let line;
      if (move.acquise) line = text.deplacementAcquise;
      else if (result === "wrong") line = text.deplacementRetour.replace("{date}", when(move.next));
      else if (result === "partial" || move.to === move.from) line = text.deplacementMeme.replace("{b}", move.to).replace("{date}", when(move.next));
      else line = text.deplacementMonte.replace("{b}", move.to).replace("{date}", when(move.next));
      if (quiz.confidence === "unsure" && result === "correct" && move.to === move.from && !move.acquise) line = text.confianceHesitation + " " + line;
      if (quiz.confidence === "sure" && result === "wrong") line = text.confianceErreurSure;
      root.append(el("p", "quiz-move", line));
    }

    const actions = el("div", "quiz-actions");
    actions.append(button(text.suivante, "btn-primary", () => nextQuestion(false)), button(text.terminer, "btn-ghost", finishSession));
    root.append(actions);
    if (question.type !== "association") {
      root.append(button(text.modifierQuestion, "btn-ghost btn-block quiz-edit-btn", () => showEditQuestion(question, () => showCorrection(refreshView(question), kind, result, detail))));
    }
  }

  /** Rebuilds a shown question from the stored card (after a correction), keeping the same variant. */
  function refreshView(view) {
    const raw = quiz.bank.questions.find((q) => q.id === view.id);
    return raw && raw.variantes[view.variante] ? Engine.variantView(raw, view.variante) : view;
  }

  /* ---------------- Edit a question (typo, wrong answer…) ---------------- */
  function showEditQuestion(view, back) {
    const text = T();
    const raw = quiz.bank.questions.find((q) => q.id === view.id);
    const v = raw && raw.variantes[view.variante];
    if (!v) { back(); return; }
    const root = page();
    root.append(backButton(text.retourQuestion, back), el("h1", "home-title", text.modifierTitre), el("p", "quiz-note", text.modifierExplication));
    const card = el("section", "quiz-card");
    const fields = {};
    const add = (key, label, rows, value, hint) => {
      const wrap = el("label", "quiz-field");
      const input = rows ? el("textarea", "input") : el("input", "input");
      if (rows) input.rows = rows; else input.type = "text";
      input.value = value || "";
      wrap.append(el("span", "quiz-field-label", label), input);
      if (hint) wrap.append(el("span", "quiz-note", hint));
      card.append(wrap); fields[key] = input;
    };
    let kind = view.variante;
    if (kind === "libre") {
      add("question", text.ajoutQuestion, 3, v.question);
      add("reponse", text.ajoutReponse, 5, v.reponse_modele);
      add("points", text.modifierPoints, 5, (v.points_cles || []).map((pt) => pt.idee.replace(/\|/g, "/") + " | " + (pt.mots_cles || []).join(", ")).join("\n"), text.modifierPointsAide);
    } else if (kind === "trou") {
      add("question", text.modifierTexteTrou, 3, v.texte, text.modifierTrouAide);
      add("reponses", text.modifierReponsesAcceptees, 3, v.reponses.join("\n"), text.modifierUneParLigne);
    } else if (v.type === "vrai_faux") {
      add("question", text.modifierAffirmation, 3, v.affirmation);
      const wrap = el("label", "quiz-field"); const sel = el("select", "input");
      [["vrai", text.vrai], ["faux", text.faux]].forEach(([val, label]) => { const o = el("option", null, label); o.value = val; sel.append(o); });
      sel.value = v.reponse ? "vrai" : "faux";
      wrap.append(el("span", "quiz-field-label", text.modifierBonneReponse), sel); card.append(wrap); fields.vraiSel = sel;
    } else {
      add("question", text.ajoutQuestion, 3, v.question);
      add("options", text.modifierPropositions, 5, v.options.join("\n"), text.modifierUneParLigne);
      add("bonne", text.modifierBonneNumero, 0, String(v.reponse + 1));
    }
    add("explication", text.explication, 3, raw.explication);
    const message = el("p", "quiz-warn");
    const save = button(text.modifierEnregistrer, "btn-primary btn-block", () => {
      const input = {};
      Object.keys(fields).forEach((k) => { input[k] = fields[k].value; });
      if (fields.vraiSel) input.vrai = fields.vraiSel.value;
      const built = Engine.buildEdit(raw, kind, input);
      if (!built.ok) { message.textContent = built.errors.join(" "); return; }
      const previous = quiz.bank.edits && quiz.bank.edits[raw.id] ? quiz.bank.edits[raw.id] : { variantes: {} };
      const merged = { variantes: Object.assign({}, previous.variantes, built.edit.variantes), explication: built.edit.explication };
      const edits = Object.assign({}, quiz.bank.edits || {}, { [raw.id]: merged });
      Store.saveEdits(edits);
      quiz.bank = Store.load();
      showToastMessage(text.modifierFait);
      back();
    });
    root.append(card, message, save, button(text.annuler, "btn-ghost btn-block", back));
  }

  function finishSession() {
    quiz.mode = null;
    quiz.errorQueue = [];
    quiz.jury = null;
    showQuizHome();
  }


  /* ------------------------------------------------------------------ */
  /* Error session (practice, the calendar of reviews is not changed)    */
  /* ------------------------------------------------------------------ */

  function startErrorSession() {
    quiz.mode = "errors";
    quiz.errorQueue = Engine.errorsToday({ questions: quiz.bank.questions, progress: quiz.bank.progress }, now()).map((q) => q.id);
    nextQuestion(false);
  }

  /* ------------------------------------------------------------------ */
  /* Jury mode: mock oral, no correction until the end                   */
  /* ------------------------------------------------------------------ */

  function showJurySetup() {
    if (!quiz.bank) loadBank();
    const text = T();
    const root = page();
    root.append(backButton(text.retourQuiz, showQuizHome), el("h1", "home-title", text.modeJury), el("p", "quiz-note", text.juryExplication));
    let domaine = quiz.domaine;
    let count = 20;
    const stats = Engine.domainStats({ questions: quiz.bank.questions, progress: quiz.bank.progress }, now(), quiz.bank.settings).filter((d) => d.total > 0);
    root.append(el("h2", "home-section", text.juryDepartement));
    const deptChips = el("div", "quiz-chips");
    const countChips = el("div", "quiz-chips");
    const startBtn = button(text.juryCommencer, "btn-primary btn-block", () => startJury(domaine, count));
    const refresh = () => {
      Array.from(deptChips.children).forEach((c) => c.classList.toggle("on", c.dataset.value === (domaine || "")));
      Array.from(countChips.children).forEach((c) => c.classList.toggle("on", Number(c.dataset.value) === count));
      const available = quiz.bank.questions.filter((q) => !domaine || Engine.domainOf(q) === domaine).length;
      startBtn.disabled = available === 0;
      note.textContent = available === 0 ? text.juryAucune : text.juryDisponibles.replace("{n}", Math.min(count, available)).replace("{total}", available);
    };
    [[ "", text.tousThemes ]].concat(stats.map((d) => [d.domaine, d.domaine + " (" + d.total + ")"])).forEach(([value, label]) => {
      const chip = el("button", "quiz-chip", label); chip.type = "button"; chip.dataset.value = value;
      chip.addEventListener("click", () => { domaine = value || null; refresh(); });
      deptChips.append(chip);
    });
    root.append(deptChips, el("h2", "home-section", text.juryNombre));
    [10, 20, 30, 50].forEach((n) => {
      const chip = el("button", "quiz-chip", String(n)); chip.type = "button"; chip.dataset.value = String(n);
      chip.addEventListener("click", () => { count = n; refresh(); });
      countChips.append(chip);
    });
    const note = el("p", "quiz-note");
    root.append(countChips, note, startBtn);
    refresh();
  }

  /** A view that can be answered without immediate feedback (never a matching exercise). */
  function juryView(stored) {
    const progress = quiz.bank.progress[stored.id];
    const attempts = progress ? progress.nb_reussites + progress.nb_echecs + progress.nb_partielles : 0;
    for (let k = 0; k < 6; k++) {
      const view = Engine.resolveView(stored, k % 2 ? 4 : 5, attempts + k);
      if (view.type !== "association") return view;
    }
    return Engine.resolveView(stored, 5, attempts);
  }

  function startJury(domaine, count) {
    const ids = Engine.juryPick({ questions: quiz.bank.questions, progress: quiz.bank.progress }, domaine, count);
    if (!ids.length) return;
    quiz.mode = null;
    quiz.jury = {
      domaine, index: 0,
      items: ids.map((id) => ({ view: juryView(quiz.bank.questions.find((q) => q.id === id)), result: null, answer: null, recorded: false }))
    };
    showJuryQuestion();
  }

  function showJuryQuestion() {
    const text = T();
    const jury = quiz.jury;
    if (!jury || jury.index >= jury.items.length) { showJuryResult(); return; }
    const item = jury.items[jury.index];
    const question = item.view;
    const root = page();
    const head = el("div", "quiz-meta");
    head.append(el("span", "quiz-badge", text.juryQuestionN.replace("{i}", jury.index + 1).replace("{n}", jury.items.length)), el("span", "quiz-badge", question.theme));
    root.append(head);
    const track = el("div", "quiz-bar-track");
    const fill = el("div", "quiz-bar-fill tone-b3");
    fill.style.width = Math.round((100 * jury.index) / jury.items.length) + "%";
    track.append(fill);
    root.append(track, el("h1", "quiz-question", question.question));
    const answered = (result, answer) => { item.result = result; item.answer = answer; jury.index += 1; showJuryQuestion(); };
    if (question.type === "qcm") {
      const list = el("div", "quiz-options");
      question.options.forEach((option, index) => {
        const choice = el("button", "quiz-option", option);
        choice.type = "button";
        choice.addEventListener("click", () => answered(Engine.correctors.qcm.grade(question, { choix: index }).result, { choix: index }));
        list.append(choice);
      });
      root.append(list);
    } else if (question.type === "trou") {
      const input = el("input", "input quiz-fill");
      input.type = "text"; input.autocomplete = "off"; input.autocapitalize = "none"; input.spellcheck = false;
      input.placeholder = text.placeholderTrou;
      const go = (typed) => answered(Engine.gradeFill(question, typed), { typed });
      const form = el("form", "quiz-fill-form");
      form.addEventListener("submit", (event) => { event.preventDefault(); go(input.value); });
      const ok = button(text.valider, "btn-primary", () => go(input.value)); ok.type = "submit";
      form.append(input, ok);
      root.append(form, button(text.jeNeSaisPas, "btn-ghost btn-block", () => go("")));
      setTimeout(() => { try { input.focus(); } catch (error) { /* no focus */ } }, 50);
    } else {
      const area = el("textarea", "input quiz-answer");
      area.rows = 5; area.placeholder = text.placeholderOuverte;
      root.append(area, button(text.juryReponduSuite, "btn-primary btn-block", () => answered(null, { written: area.value })));
    }
    root.append(button(text.juryArreter, "btn-ghost btn-block quiz-quit", () => { jury.items = jury.items.slice(0, Math.max(1, jury.index)); jury.index = jury.items.length; showJuryResult(); }));
  }

  function showJuryResult() {
    const text = T();
    const jury = quiz.jury;
    const root = page();
    root.append(el("h1", "home-title", text.juryResultat));
    // Automatically graded answers are recorded once, with the correction shown below.
    jury.items.forEach((item) => {
      if (item.result && !item.recorded) { item.recorded = true; record(item.view, item.result); }
    });
    const summary = el("div", "quiz-summary");
    root.append(summary);
    const list = el("div", "quiz-jury-list");
    root.append(list);
    const render = () => {
      const graded = jury.items.filter((i) => i.result);
      const good = graded.filter((i) => i.result === "correct").length;
      summary.innerHTML = "";
      [[good + "/" + jury.items.length, text.juryScore], [graded.filter((i) => i.result === "partial").length, text.juryPartiels], [jury.items.length - graded.length, text.juryAJuger]].forEach(([value, label]) => {
        const cell = el("div", "quiz-summary-cell");
        cell.append(el("span", "quiz-summary-value", String(value)), el("span", "quiz-summary-label", label));
        summary.append(cell);
      });
      list.innerHTML = "";
      jury.items.forEach((item, n) => {
        const q = item.view;
        const card = el("section", "quiz-card quiz-jury-item" + (item.result ? " tone-" + { correct: "good", partial: "mid", wrong: "bad" }[item.result] : ""));
        card.append(el("h2", "quiz-card-title", (n + 1) + ". " + q.question));
        if (q.type === "qcm") {
          card.append(el("p", "quiz-model-text", text.votreReponse + " : " + (item.answer && item.answer.choix !== undefined ? q.options[item.answer.choix] : "–")));
          card.append(el("p", "quiz-model-text", text.reponseAttendue + " : " + q.options[q.reponse]));
        } else if (q.type === "trou") {
          card.append(el("p", "quiz-model-text", text.votreReponse + " : " + ((item.answer && item.answer.typed) || "–")));
          card.append(el("p", "quiz-model-text", text.reponseAttendue + " : " + q.reponses[0]));
        } else {
          if (item.answer && item.answer.written && item.answer.written.trim()) card.append(el("p", "quiz-model-text", text.votreReponse + " : " + item.answer.written));
          card.append(el("p", "quiz-model-text", text.reponseModele + " : " + q.reponse_modele));
          if (!item.result) {
            const choices = el("div", "quiz-self");
            [["correct", text.jeSavais, "good"], ["partial", text.partiellement, "mid"], ["wrong", text.jeNeSavaisPas, "bad"]].forEach(([value, label, tone]) => {
              choices.append(button(label, "quiz-self-btn tone-" + tone, () => {
                item.result = value; item.recorded = true; record(q, value); render();
              }));
            });
            card.append(el("h3", "quiz-model-sub", text.etesVous), choices);
          }
        }
        if (item.result) card.append(el("strong", "quiz-jury-verdict", text["resultat_" + item.result]));
        if (q.explication) card.append(el("p", "quiz-note", q.explication));
        list.append(card);
      });
    };
    render();
    root.append(button(text.terminer, "btn-primary btn-block", finishSession));
  }

  /* ------------------------------------------------------------------ */
  /* Adding a question from the phone                                    */
  /* ------------------------------------------------------------------ */

  const addForm = { domaine: null, theme: "" };

  function showAddQuestion() {
    if (!quiz.bank) loadBank();
    const text = T();
    const root = page();
    root.append(backButton(text.retourQuiz, showQuizHome), el("h1", "home-title", text.ajouterQuestion), el("p", "quiz-note", text.ajoutExplication));
    const domains = Array.from(new Set(Engine.JURY_DEPARTMENTS.concat(quiz.bank.questions.map(Engine.domainOf))));
    if (!addForm.domaine) addForm.domaine = quiz.domaine || domains[0];
    const card = el("section", "quiz-card");
    const field = (label, node) => { const wrap = el("label", "quiz-field"); wrap.append(el("span", "quiz-field-label", label), node); card.append(wrap); return node; };
    const select = el("select", "input");
    domains.forEach((d) => { const option = el("option", null, d); option.value = d; select.append(option); });
    select.value = addForm.domaine;
    field(text.ajoutDepartement, select);
    const theme = el("input", "input");
    theme.type = "text"; theme.value = addForm.theme; theme.placeholder = text.ajoutThemePlaceholder; theme.setAttribute("list", "quiz-theme-list");
    const datalist = el("datalist"); datalist.id = "quiz-theme-list";
    const fillThemes = () => {
      datalist.innerHTML = "";
      Engine.themesOf(quiz.bank, select.value).forEach((t) => { const option = el("option"); option.value = t; datalist.append(option); });
    };
    fillThemes();
    select.addEventListener("change", () => { addForm.domaine = select.value; fillThemes(); });
    field(text.ajoutTheme, theme); card.append(datalist);
    const question = el("textarea", "input"); question.rows = 3; question.placeholder = text.ajoutQuestionPlaceholder;
    field(text.ajoutQuestion, question);
    const answer = el("textarea", "input"); answer.rows = 4; answer.placeholder = text.ajoutReponsePlaceholder;
    field(text.ajoutReponse, answer);
    const message = el("p", "quiz-note");
    card.append(message);
    card.append(button(text.ajoutEnregistrer, "btn-primary btn-block", () => {
      const persoIds = quiz.bank.questions.filter((q) => q.perso).map((q) => q.id);
      const id = Math.max(Engine.PERSO_FIRST_ID - 1, ...persoIds) + 1;
      const made = Engine.makePersoQuestion({ id, domaine: select.value, theme: theme.value, question: question.value, reponse: answer.value });
      if (!made.ok) { message.textContent = made.errors.join(" "); message.className = "quiz-warn"; return; }
      quiz.bank.questions = quiz.bank.questions.concat([made.question]);
      quiz.bank.progress[id] = Engine.newProgress(id, now());
      Store.saveQuestions(quiz.bank.meta || { quiz: "MEDIC'S", version: 1 }, quiz.bank.questions);
      persist();
      quiz.bank = Store.load();
      addForm.domaine = select.value; addForm.theme = theme.value.trim();
      showToastMessage(text.ajoutFait);
      showAddQuestion();
    }));
    root.append(card);

    const mine = quiz.bank.questions.filter((q) => q.perso).slice(-8).reverse();
    if (quiz.bank.questions.some((q) => q.perso)) {
      const share = el("section", "quiz-card");
      share.append(el("h2", "quiz-card-title", text.ajoutExportTitre), el("p", "quiz-note", text.ajoutExportNote));
      share.append(button(text.ajoutExporter, "btn-blue btn-block", () => {
        downloadJson(Engine.exportPerso(quiz.bank, now()), "medics-mes-questions-" + Engine.toDateString(now()) + ".json");
        showToastMessage(text.exportFait);
      }));
      root.append(share);
    }
    if (mine.length) {
      root.append(el("h2", "home-section", text.ajoutMesQuestions.replace("{n}", quiz.bank.questions.filter((q) => q.perso).length)));
      mine.forEach((q) => {
        const row = el("div", "quiz-mine");
        row.append(el("span", "quiz-mine-text", Engine.domainOf(q) + " · " + q.theme + " : " + q.question));
        row.append(button(text.ajoutSupprimer, "btn-ghost", () => {
          if (typeof window.confirm === "function" && !window.confirm(text.ajoutSupprimerConfirm)) return;
          const trimmed = Engine.removeQuestions({ questions: quiz.bank.questions, progress: quiz.bank.progress }, [q.id]);
          Store.saveQuestions(quiz.bank.meta || { quiz: "MEDIC'S", version: 1 }, trimmed.questions);
          Store.saveProgress(trimmed.progress);
          quiz.bank = Store.load();
          showAddQuestion();
        }));
        root.append(row);
      });
    }
  }


  /* ------------------------------------------------------------------ */
  /* Scan / paste a revision summary -> cards (needs the AI; UI is ready) */
  /* ------------------------------------------------------------------ */

  const scanForm = { domaine: null, theme: "", texte: "", image: null, cards: null };

  function showScan() {
    if (!quiz.bank) loadBank();
    const text = T();
    const root = page();
    root.append(backButton(text.retourQuiz, showQuizHome), el("h1", "home-title", text.scanTitre), el("p", "quiz-note", text.scanExplication));
    const ia = window.MedicsIA;
    const aiState = el("p", "quiz-note scan-state", text.scanVerification);
    root.append(aiState);
    const card = el("section", "quiz-card");
    const field = (label, node) => { const wrap = el("label", "quiz-field"); wrap.append(el("span", "quiz-field-label", label), node); card.append(wrap); return node; };
    const domains = Array.from(new Set(Engine.JURY_DEPARTMENTS.concat(quiz.bank.questions.map(Engine.domainOf))));
    if (!scanForm.domaine) scanForm.domaine = quiz.domaine || domains[0];
    const select = el("select", "input");
    domains.forEach((d) => { const option = el("option", null, d); option.value = d; select.append(option); });
    select.value = scanForm.domaine;
    select.addEventListener("change", () => { scanForm.domaine = select.value; });
    field(text.ajoutDepartement, select);
    const theme = el("input", "input");
    theme.type = "text"; theme.value = scanForm.theme; theme.placeholder = text.ajoutThemePlaceholder;
    theme.addEventListener("input", () => { scanForm.theme = theme.value; });
    field(text.ajoutTheme, theme);

    // Photo / scan of the summary (camera on phones, file picker elsewhere)
    const photoWrap = el("div", "scan-photo");
    const file = el("input"); file.type = "file"; file.accept = "image/*"; file.setAttribute("capture", "environment"); file.hidden = true;
    const preview = el("img", "scan-preview"); preview.alt = text.scanApercuAlt; preview.hidden = !scanForm.image;
    if (scanForm.image) preview.src = scanForm.image;
    const pick = button(scanForm.image ? text.scanChanger : text.scanPhoto, "btn-blue btn-block", () => file.click());
    const clear = button(text.scanRetirerPhoto, "btn-ghost", () => { scanForm.image = null; showScan(); });
    clear.hidden = !scanForm.image;
    file.addEventListener("change", async () => {
      const chosen = file.files && file.files[0];
      if (!chosen) return;
      const data = ia && ia.shrinkImage ? await ia.shrinkImage(chosen, 1400) : null;
      if (!data) { showToastMessage(text.scanPhotoIllisible); return; }
      scanForm.image = data;
      showScan();
    });
    photoWrap.append(pick, clear, preview, file);
    card.append(el("span", "quiz-field-label", text.scanPhotoTitre), photoWrap);

    const area = el("textarea", "input"); area.rows = 8; area.value = scanForm.texte; area.placeholder = text.scanTextePlaceholder;
    area.addEventListener("input", () => { scanForm.texte = area.value; });
    field(text.scanTexte, area);

    const message = el("p", "quiz-note");
    const generate = button(text.scanGenerer, "btn-primary btn-block", async () => {
      if (!scanForm.texte.trim() && !scanForm.image) { message.textContent = text.scanVide; message.className = "quiz-warn"; return; }
      if (!theme.value.trim()) { message.textContent = text.scanThemeManquant; message.className = "quiz-warn"; return; }
      generate.disabled = true; generate.textContent = text.scanEnCours; message.textContent = ""; message.className = "quiz-note";
      const result = ia && ia.generateCards ? await ia.generateCards({ texte: scanForm.texte, image: scanForm.image, domaine: select.value, theme: theme.value.trim(), nombre: 10 }) : null;
      generate.disabled = false; generate.textContent = text.scanGenerer;
      const cards = result && Array.isArray(result.cartes) ? result.cartes.filter((c) => c && String(c.question || "").trim() && String(c.reponse || "").trim()) : [];
      if (!result) { message.textContent = text.scanEchec; message.className = "quiz-warn"; return; }
      if (!cards.length) { message.textContent = text.scanAucune; message.className = "quiz-warn"; return; }
      scanForm.cards = cards.map((c) => ({ question: String(c.question), reponse: String(c.reponse), motsCles: Array.isArray(c.mots_cles) ? c.mots_cles.map(String) : [], keep: true }));
      showScanReview();
    });
    generate.disabled = true;
    card.append(message, generate);
    root.append(card);
    root.append(el("p", "quiz-note", text.scanConfidentialite));
    if (ia && ia.enabled) {
      ia.enabled().then((on) => {
        if (!on) { aiState.textContent = text.scanBientot; aiState.className = "quiz-warn scan-state"; return; }
        aiState.textContent = text.scanPret; aiState.className = "quiz-note scan-state";
        generate.disabled = false;
      });
    } else { aiState.textContent = text.scanBientot; aiState.className = "quiz-warn scan-state"; }
  }

  function showScanReview() {
    const text = T();
    const root = page();
    const cards = scanForm.cards || [];
    root.append(backButton(text.scanRetour, showScan), el("h1", "home-title", text.scanApercuTitre), el("p", "quiz-note", text.scanApercuNote.replace("{domaine}", scanForm.domaine).replace("{theme}", scanForm.theme.trim())));
    cards.forEach((c, i) => {
      const box = el("section", "quiz-card scan-card");
      const head = el("label", "scan-keep");
      const check = el("input"); check.type = "checkbox"; check.checked = c.keep;
      check.addEventListener("change", () => { c.keep = check.checked; update(); });
      head.append(check, el("span", null, text.scanCarte.replace("{n}", i + 1)));
      const q = el("textarea", "input"); q.rows = 2; q.value = c.question; q.addEventListener("input", () => { c.question = q.value; });
      const a = el("textarea", "input"); a.rows = 3; a.value = c.reponse; a.addEventListener("input", () => { c.reponse = a.value; });
      box.append(head, el("span", "quiz-field-label", text.ajoutQuestion), q, el("span", "quiz-field-label", text.ajoutReponse), a);
      root.append(box);
    });
    const add = button("", "btn-primary btn-block", () => {
      let added = 0;
      const persoIds = quiz.bank.questions.filter((q) => q.perso).map((q) => q.id);
      let id = Math.max(Engine.PERSO_FIRST_ID - 1, ...persoIds);
      const fresh = [];
      cards.filter((c) => c.keep).forEach((c) => {
        const made = Engine.makePersoQuestion({ id: id + 1, domaine: scanForm.domaine, theme: scanForm.theme, question: c.question, reponse: c.reponse, motsCles: c.motsCles });
        if (!made.ok) return;
        id += 1; added += 1; fresh.push(made.question);
        quiz.bank.progress[made.question.id] = Engine.newProgress(made.question.id, now());
      });
      if (!added) { showToastMessage(text.scanRienChoisi); return; }
      quiz.bank.questions = quiz.bank.questions.concat(fresh);
      Store.saveQuestions(quiz.bank.meta || { quiz: "MEDIC'S", version: 1 }, quiz.bank.questions);
      persist();
      quiz.bank = Store.load();
      scanForm.cards = null; scanForm.texte = ""; scanForm.image = null;
      showToastMessage(text.scanAjoutees.replace("{n}", added));
      showQuizHome();
    });
    const update = () => { const n = cards.filter((c) => c.keep).length; add.textContent = text.scanAjouter.replace("{n}", n); add.disabled = n === 0; };
    update();
    root.append(add);
  }

  /* ------------------------------------------------------------------ */
  /* Statistics                                                          */
  /* ------------------------------------------------------------------ */

  function showStats() {
    if (!quiz.bank) loadBank();
    const text = T();
    const root = page();
    root.append(backButton(text.retourQuiz, showQuizHome), el("h1", "home-title", text.statistiques));
    const { stats } = counts();
    const summary = el("div", "quiz-summary");
    [[stats.total, text.statTotal], [stats.due, text.statDues], [stats.acquired, text.statAcquises], [stats.successRate === null ? "–" : stats.successRate + " %", text.statTaux]].forEach(([value, label]) => {
      const cell = el("div", "quiz-summary-cell");
      cell.append(el("span", "quiz-summary-value", String(value)), el("span", "quiz-summary-label", label));
      summary.append(cell);
    });
    root.append(summary);

    root.append(el("h2", "home-section", text.repartition));
    const rows = [[text.statNouvelles, stats.fresh, "new"]]
      .concat(stats.boxes.map((count, i) => [text.boite + " " + (i + 1) + " · " + text.tousLes.replace("{n}", quiz.bank.settings.intervalles[i]), count, "b" + (i + 1)]))
      .concat([[text.statAcquises, stats.acquired, "done"]]);
    const max = Math.max(1, ...rows.map((r) => r[1]));
    const chart = el("div", "quiz-bars");
    rows.forEach(([label, count, tone]) => {
      const row = el("div", "quiz-bar-row");
      const track = el("div", "quiz-bar-track");
      const fill = el("div", "quiz-bar-fill tone-" + tone);
      fill.style.width = Math.round((100 * count) / max) + "%";
      track.append(fill);
      row.append(el("span", "quiz-bar-label", label), track, el("span", "quiz-bar-count", String(count)));
      chart.append(row);
    });
    root.append(chart);
    root.append(el("p", "quiz-note", text.noteTaux.replace("{ok}", stats.successes).replace("{partiel}", stats.partials).replace("{ko}", stats.failures)));
  }

  /* ------------------------------------------------------------------ */
  /* Settings and import                                                 */
  /* ------------------------------------------------------------------ */

  function showSettings() {
    if (!quiz.bank) loadBank();
    const text = T();
    const settings = quiz.bank.settings;
    const root = page();
    root.append(backButton(text.retourQuiz, showQuizHome), el("h1", "home-title", text.reglages));

    const save = () => {
      quiz.bank.settings = Engine.normalizeSettings(settings);
      Store.saveSettings(quiz.bank.settings);
      Notifications.syncSnapshot(quiz.bank, quiz.bank.settings).catch(() => {});
      Notifications.schedule(quiz.bank.settings).catch(() => {});
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (error) { /* ignore */ }
    };

    // --- Notifications
    const notif = el("section", "quiz-card");
    notif.append(el("h2", "quiz-card-title", text.rappels));
    const toggleRow = el("label", "quiz-row");
    const toggle = el("input");
    toggle.type = "checkbox";
    toggle.checked = settings.notifications.actif;
    toggleRow.append(toggle, el("span", null, text.activerRappels));
    notif.append(toggleRow);
    const status = el("p", "quiz-note");
    const hoursBox = el("div", "quiz-hours");
    const renderHours = () => {
      hoursBox.innerHTML = "";
      settings.notifications.heures.forEach((hour, index) => {
        const field = el("div", "quiz-hour");
        const input = el("input", "input");
        input.type = "time";
        input.value = hour;
        input.setAttribute("aria-label", text.heure + " " + (index + 1));
        input.addEventListener("change", () => {
          if (!/^\d\d:\d\d$/.test(input.value)) return;
          settings.notifications.heures[index] = input.value;
          settings.notifications.heures = Array.from(new Set(settings.notifications.heures)).sort();
          save();
          renderHours();
        });
        field.append(input);
        if (settings.notifications.heures.length > 1) {
          const remove = el("button", "dx-remove", "×");
          remove.type = "button";
          remove.setAttribute("aria-label", text.retirerHeure);
          remove.addEventListener("click", () => { settings.notifications.heures.splice(index, 1); save(); renderHours(); });
          field.append(remove);
        }
        hoursBox.append(field);
      });
      if (settings.notifications.heures.length < 3) {
        const add = button("+ " + text.ajouterHeure, "btn-ghost", () => {
          const taken = new Set(settings.notifications.heures);
          const candidate = ["08:00", "13:00", "19:00", "10:00", "16:00", "21:00"].find((h) => !taken.has(h)) || "12:00";
          settings.notifications.heures.push(candidate);
          settings.notifications.heures.sort();
          save();
          renderHours();
        });
        hoursBox.append(add);
      }
    };
    const refreshStatus = async () => {
      const permission = await Notifications.permissionState();
      status.textContent = permission === "unsupported" ? text.notifNonSupporte
        : permission === "denied" ? text.notifRefusees
        : permission === "granted" ? text.notifAutorisees : text.notifAutoriser;
    };
    toggle.addEventListener("change", async () => {
      settings.notifications.actif = toggle.checked;
      if (toggle.checked) await Notifications.requestPermission();
      save();
      refreshStatus();
    });
    renderHours();
    notif.append(hoursBox, status);
    const test = button(text.testerRappel, "btn-ghost", async () => {
      const permission = await Notifications.requestPermission();
      refreshStatus();
      const sent = permission === "granted" && await Notifications.sendTest({ questions: quiz.bank.questions, progress: quiz.bank.progress });
      showToastMessage(sent ? text.rappelEnvoye : text.rappelImpossible);
    });
    notif.append(test, el("p", "quiz-note", text.noteRappels));
    root.append(notif);
    refreshStatus();

    // --- Daily limit
    const limit = el("section", "quiz-card");
    limit.append(el("h2", "quiz-card-title", text.limite));
    const limitInput = el("input", "input");
    limitInput.type = "number"; limitInput.min = "1"; limitInput.max = "500";
    limitInput.value = String(settings.limiteQuotidienne);
    limitInput.setAttribute("aria-label", text.limite);
    limitInput.addEventListener("change", () => { settings.limiteQuotidienne = Number(limitInput.value); save(); limitInput.value = String(quiz.bank.settings.limiteQuotidienne); });
    limit.append(limitInput, el("p", "quiz-note", text.noteLimite));
    root.append(limit);

    // --- Recent vs older questions
    const mix = el("section", "quiz-card");
    mix.append(el("h2", "quiz-card-title", text.melangeTitre));
    const mixSelect = el("select", "input");
    [[0.5, "50 / 50"], [0.7, "70 / 30"], [0.8, "80 / 20"], [0.9, "90 / 10"], [0, text.melangeAnciennes]].forEach(([value, label]) => {
      const o = el("option", null, value === 0 ? label : text.melangeOption.replace("{r}", Math.round(value * 100)).replace("{a}", 100 - Math.round(value * 100)));
      o.value = String(value); mixSelect.append(o);
    });
    mixSelect.value = String(settings.partRecentes);
    if (mixSelect.value !== String(settings.partRecentes)) mixSelect.value = "0.8";
    mixSelect.addEventListener("change", () => { settings.partRecentes = Number(mixSelect.value); save(); });
    const daysInput = el("input", "input");
    daysInput.type = "number"; daysInput.min = "1"; daysInput.max = "60"; daysInput.value = String(settings.recentesJours);
    daysInput.setAttribute("aria-label", text.melangeJours);
    daysInput.addEventListener("change", () => { settings.recentesJours = Number(daysInput.value); save(); daysInput.value = String(quiz.bank.settings.recentesJours); });
    mix.append(mixSelect, el("p", "quiz-note", text.melangeNote), el("span", "quiz-field-label", text.melangeJours), daysInput);
    root.append(mix);

    // --- Exam date
    const exam = el("section", "quiz-card");
    exam.append(el("h2", "quiz-card-title", text.dateExamen));
    const examInput = el("input", "input");
    examInput.type = "date";
    examInput.value = settings.dateExamen || "";
    examInput.setAttribute("aria-label", text.dateExamen);
    examInput.addEventListener("change", () => { settings.dateExamen = examInput.value || null; save(); });
    exam.append(examInput, el("p", "quiz-note", text.noteDateExamen));
    root.append(exam);

    // --- Objectives per department
    const goals = el("section", "quiz-card");
    goals.append(el("h2", "quiz-card-title", text.objectifsTitre));
    const goalGrid = el("div", "quiz-goals");
    Engine.domainStats({ questions: quiz.bank.questions, progress: quiz.bank.progress }, now(), settings).forEach((d) => {
      if (d.total === 0 && !Engine.JURY_DEPARTMENTS.includes(d.domaine)) return;
      const cell = el("label", "quiz-goal");
      const input = el("input", "input");
      input.type = "number"; input.min = "1"; input.max = "5000"; input.value = String(d.objectif);
      input.addEventListener("change", () => {
        const next = Object.assign({}, settings.objectifs);
        next[d.domaine] = Number(input.value);
        settings.objectifs = next;
        save();
        settings.objectifs = quiz.bank.settings.objectifs;
        input.value = String(settings.objectifs[d.domaine] || d.objectif);
      });
      cell.append(el("span", null, d.domaine), input);
      goalGrid.append(cell);
    });
    goals.append(goalGrid, el("p", "quiz-note", text.objectifsNote));
    root.append(goals);

    // --- Intervals
    const intervals = el("section", "quiz-card");
    intervals.append(el("h2", "quiz-card-title", text.intervalles));
    const grid = el("div", "quiz-intervals");
    settings.intervalles.forEach((days, index) => {
      const cell = el("label", "quiz-interval");
      const input = el("input", "input");
      input.type = "number"; input.min = "1"; input.max = "365";
      input.value = String(days);
      input.addEventListener("change", () => {
        const next = settings.intervalles.slice();
        next[index] = Number(input.value);
        settings.intervalles = next;
        save();
        settings.intervalles = quiz.bank.settings.intervalles;
        input.value = String(settings.intervalles[index]);
      });
      cell.append(el("span", null, text.boite + " " + (index + 1)), input);
      grid.append(cell);
    });
    intervals.append(grid, el("p", "quiz-note", text.noteIntervalles));
    intervals.append(button(text.parDefaut, "btn-ghost", () => {
      settings.intervalles = Engine.DEFAULT_SETTINGS.intervalles.slice();
      save();
      showSettings();
    }));
    root.append(intervals);

    // --- Import
    root.append(buildImportCard());
    root.append(buildBackupCard());
  }

  /** Export / restore of the student's progress (new phone, cleared browser data). */
  function downloadJson(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  }

  const BACKUP_KEY = "medics:quiz:lastbackup";

  /** Banner on the quiz home when answers exist but no backup was exported for 7 days. */
  function backupReminder(text) {
    const answered = Object.values(quiz.bank.progress).filter((p) => p && p.derniere_reponse).length;
    if (answered < 10) return null;
    let last = null;
    try { last = localStorage.getItem(BACKUP_KEY); } catch (error) { /* ignore */ }
    const age = last ? Engine.diffDays(last, Engine.toDateString(now())) : null;
    if (age !== null && age < 7) return null;
    const box = el("div", "quiz-backup-nudge");
    box.append(el("span", "", age === null ? text.rappelSauvegardeJamais : text.rappelSauvegarde.replace("{n}", age)));
    box.append(button(text.rappelSauvegardeBouton, "btn-ghost", showSettings));
    return box;
  }

  function buildBackupCard() {
    const text = T();
    const card = el("section", "quiz-card");
    card.append(el("h2", "quiz-card-title", text.sauvegardeTitre), el("p", "quiz-note", text.sauvegardeNote));
    const result = el("div", "quiz-import-result");
    card.append(button(text.exporter, "btn-primary btn-block", () => {
      const backup = Engine.buildBackup(quiz.bank, now());
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "medics-progression-" + Engine.toDateString(now()) + ".json";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
      result.innerHTML = "";
      result.append(el("p", "quiz-note", text.exportFait));
      try { localStorage.setItem(BACKUP_KEY, Engine.toDateString(now())); } catch (error) { /* private mode */ }
    }));
    const input = el("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.hidden = true;
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      input.value = "";
      if (!file) return;
      const reader = new FileReader();
      reader.onerror = () => showErrors(result, [text.lectureImpossible]);
      reader.onload = () => {
        let data;
        try { data = JSON.parse(String(reader.result).replace(/^\uFEFF/, "")); } catch (error) { showErrors(result, [text.jsonInvalide]); return; }
        const parsed = Engine.parseBackup(data, quiz.bank, now());
        if (!parsed.ok) { showErrors(result, parsed.errors); return; }
        result.innerHTML = "";
        const box = el("div", "quiz-preview");
        box.append(el("strong", null, text.restaurerPret.replace("{n}", parsed.restored.length)));
        if (parsed.ignored.length) box.append(el("p", "quiz-note", text.restaurerIgnorees.replace("{n}", parsed.ignored.length)));
        box.append(el("p", "quiz-warn", text.restaurerAvertissement));
        const actions = el("div", "quiz-actions");
        actions.append(
          button(text.restaurerConfirmer, "btn-primary", () => {
            quiz.bank.progress = parsed.progress;
            quiz.bank.settings = parsed.settings;
            if (parsed.persoAdded.length) {
              quiz.bank.questions = quiz.bank.questions.concat(parsed.persoAdded);
              Store.saveQuestions(quiz.bank.meta || { quiz: "MEDIC'S", version: 1 }, quiz.bank.questions);
            }
            if (data.corrections && typeof data.corrections === "object" && Object.keys(data.corrections).length) {
              Store.saveEdits(Object.assign({}, quiz.bank.edits || {}, data.corrections));
              const keepProgress = quiz.bank.progress, keepSettings = quiz.bank.settings;
              quiz.bank = Store.load(); quiz.bank.progress = keepProgress; quiz.bank.settings = keepSettings;
            }
            persist();
            Notifications.schedule(quiz.bank.settings).catch(() => {});
            showToastMessage(text.restaurerFait);
            showQuizHome();
          }),
          button(text.annuler, "btn-ghost", () => { result.innerHTML = ""; })
        );
        box.append(actions);
        result.append(box);
      };
      reader.readAsText(file);
    });
    card.append(input, button(text.restaurer, "btn-blue btn-block", () => input.click()), result);
    return card;
  }

  function buildImportCard() {
    const text = T();
    const card = el("section", "quiz-card");
    card.append(el("h2", "quiz-card-title", text.importTitre));
    const meta = quiz.bank.meta;
    card.append(el("p", "quiz-note", meta
      ? text.importActuel.replace("{nom}", meta.quiz).replace("{v}", meta.version).replace("{n}", quiz.bank.questions.length)
      : text.importAucun));
    const result = el("div", "quiz-import-result");
    const input = el("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.hidden = true;
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      input.value = "";
      if (file) readImportFile(file, result);
    });
    card.append(input, button(text.importer, "btn-blue btn-block", () => input.click()), result);
    card.append(el("p", "quiz-note", text.importNote));
    card.append(button(text.remettreAZero, "btn-ghost", () => {
      if (typeof window.confirm === "function" && !window.confirm(text.remettreAZeroConfirm)) return;
      Store.resetProgress(quiz.bank.questions, now());
      quiz.bank = Store.load();
      Notifications.syncSnapshot(quiz.bank, quiz.bank.settings).catch(() => {});
      showToastMessage(text.progressionRemise);
    }));
    return card;
  }

  function showErrors(container, errors) {
    const text = T();
    container.innerHTML = "";
    const box = el("div", "quiz-errors");
    box.append(el("strong", null, text.importErreur));
    const list = el("ul");
    errors.slice(0, 12).forEach((message) => list.append(el("li", null, message)));
    if (errors.length > 12) list.append(el("li", null, text.autresErreurs.replace("{n}", errors.length - 12)));
    box.append(list, el("p", "quiz-note", text.importRien));
    container.append(box);
  }

  function readImportFile(file, container) {
    const text = T();
    container.innerHTML = "";
    const reader = new FileReader();
    reader.onerror = () => showErrors(container, [text.lectureImpossible]);
    reader.onload = () => {
      let data;
      try {
        data = JSON.parse(String(reader.result).replace(/^\uFEFF/, ""));
      } catch (error) {
        showErrors(container, [text.jsonInvalide + " (" + error.message + ")"]);
        return;
      }
      const check = Engine.validateQuizFile(data);
      if (!check.ok) { showErrors(container, check.errors); return; }
      previewImport(check.quiz, container);
    };
    reader.readAsText(file);
  }

  /** Shows what the import will do, then asks (only the absent questions need a decision). */
  function previewImport(file, container) {
    const text = T();
    container.innerHTML = "";
    const bank = quiz.bank;
    const report = Engine.mergeQuiz({ questions: bank.questions, progress: bank.progress }, file, now());
    const box = el("div", "quiz-preview");
    box.append(el("strong", null, text.importPret.replace("{nom}", file.quiz).replace("{v}", file.version)));
    const list = el("ul");
    list.append(el("li", null, text.importAjoutees.replace("{n}", report.added.length)));
    list.append(el("li", null, text.importMisesAJour.replace("{n}", report.updated.length)));
    list.append(el("li", null, text.importInchangees.replace("{n}", report.unchanged.length)));
    box.append(list);
    const actions = el("div", "quiz-actions");
    const done = (removeAbsent) => {
      applyImport(file, removeAbsent);
      showToastMessage(text.importTermine);
      showSettings();
    };
    if (report.absentes.length) {
      box.append(el("p", "quiz-warn", text.importAbsentes.replace("{n}", report.absentes.length)));
      actions.append(
        button(text.importGarder, "btn-primary", () => done(false)),
        button(text.importSupprimer, "btn-ghost", () => {
          if (typeof window.confirm === "function" && !window.confirm(text.importSupprimerConfirm.replace("{n}", report.absentes.length))) return;
          done(true);
        })
      );
    } else {
      actions.append(button(text.importConfirmer, "btn-primary", () => done(false)));
    }
    actions.append(button(text.annuler, "btn-ghost", () => { container.innerHTML = ""; }));
    box.append(actions);
    container.append(box);
  }

  /* ------------------------------------------------------------------ */
  /* Entry points                                                        */
  /* ------------------------------------------------------------------ */

  /** Opens the quiz (home, or straight on a question when coming from a notification). */
  async function open(options) {
    loadBank();
    if (!quiz.loaded) {
      quiz.loaded = true;
      const report = await syncBundledQuiz();
      if (report && report.added.length + report.updated.length > 0 && quiz.bank.questions.length > 0) {
        showToastMessage(T().miseAJourAuto.replace("{a}", report.added.length).replace("{u}", report.updated.length));
      }
    }
    Notifications.schedule(quiz.bank.settings).catch(() => {});
    if (options && options.questionId !== undefined && options.questionId !== null) nextQuestion(true, options.questionId);
    else showQuizHome();
  }

  /** Small summary for the main home tile (synchronous: localStorage only). */
  function summary() {
    const bank = Store.load();
    if (bank.questions.length === 0) return { empty: true, due: 0, fresh: 0 };
    const stats = Engine.computeStats({ questions: bank.questions, progress: bank.progress }, now(), null);
    return { empty: false, due: stats.due, fresh: stats.fresh };
  }

  /** Opens the quiz already filtered on a department (and optionally a theme), e.g. from the revision sheets. */
  async function openDomain(domaine, theme) {
    loadBank();
    quiz.domaine = domaine || null;
    quiz.theme = theme || null;
    return open();
  }

  /** Opens the statistics screen directly (bottom navigation "Progrès"). */
  async function openStats() {
    await open();
    showStats();
  }

  return { open, openDomain, openStats, summary, ICON_QUIZ, _state: quiz };
})();
