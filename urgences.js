/* Emergency kit: urgent gestures available at any time, with live effects on the monitor,
   gradual worsening of an untreated patient, scoring and a debriefing section.
   The pure rules (UrgencesCore) are testable in Node; the screen part needs app.js. */
"use strict";

const UrgencesCore = (() => {
  const TICK_GRACE = 45;        // seconds an urgency may last before the patient worsens
  const PROTECTION = 90;        // seconds without worsening after an indicated gesture

  /** Does the monitor value satisfy the trigger of a vital-type problem? */
  function triggerMet(problem, vitals) {
    const t = problem.declencheur;
    if (!t) return false;
    const vital = vitals[t.constante];
    if (vital === undefined || vital === null) return false;
    return t.operateur === "<" ? vital < t.seuil : vital >= t.seuil;
  }

  /** Is a problem active, given the monitor vitals, what the case declares and what was done? */
  function isActive(problem, vitals, declared, ps) {
    if (problem.type === "vital") return triggerMet(problem, vitals);
    const flag = declared && declared[problem.cle];
    if (!flag) return false;
    if (problem.cle === "douleur") return (ps && ps.eva !== undefined ? ps.eva : 0) > 3;
    return !(ps && ps.resolu);
  }

  /** Net effects of a gesture, after what the same group already did. */
  function netEffects(geste, ps) {
    const prev = (ps.groupes && ps.groupes[geste.groupe]) || { niveau: 0, effets: {} };
    if (geste.niveau <= prev.niveau && geste.effets.length > 0) return { effets: [], dejaFait: true, prev };
    if (geste.niveau <= prev.niveau) return { effets: [], dejaFait: true, prev };
    const net = [];
    geste.effets.forEach((effet) => {
      const before = prev.effets[effet.constante] || 0;
      const delta = Math.round((effet.delta - before) * 100) / 100;
      if (delta !== 0 && Math.sign(delta) === Math.sign(effet.delta)) {
        net.push(Object.assign({}, effet, { delta }));
      }
    });
    return { effets: net, dejaFait: false, prev };
  }

  function rememberGesture(geste, ps) {
    ps.groupes = ps.groupes || {};
    const effets = {};
    geste.effets.forEach((effet) => { effets[effet.constante] = effet.delta; });
    ps.groupes[geste.groupe] = { niveau: geste.niveau, effets };
  }

  /** Points for the first indicated gesture, according to the delay since the urgency started. */
  function delayPoints(problem, seconds) {
    if (seconds <= problem.delaiBon) return 2;
    if (seconds > problem.delaiTardif) return -3;
    return 0;
  }

  /** Should the patient worsen at this tick? */
  function shouldWorsen(problem, ps, t, enabled) {
    if (!enabled || !problem.aggravation || !ps.actif) return false;
    if (t < ps.depuis + TICK_GRACE) return false;
    if (t < (ps.protegeJusqua || 0)) return false;
    return t - (ps.dernier || 0) >= problem.aggravation.periode;
  }

  return { TICK_GRACE, PROTECTION, triggerMet, isActive, netEffects, rememberGesture, delayPoints, shouldWorsen };
})();

if (typeof module !== "undefined" && module.exports) module.exports = UrgencesCore;

const Urgences = (() => {
  if (typeof document === "undefined") return null;
  const Core = UrgencesCore;
  const AGGRAV_KEY = "medics:aggrav";
  const EXPERT_KEY = "medics:urgexpert";
  const U = { data: null, timer: null, loading: null, lastRender: 0 };

  function aggravationOn() {
    if (typeof learningOn === "function" && learningOn()) return false;
    return storeGet(AGGRAV_KEY) !== "0";
  }
  function setAggravation(on) { storeSet(AGGRAV_KEY, on ? "1" : "0"); }
  /** Expert mode: mixed list with traps and unrelated drugs, no hints. Always off in learning mode. */
  function expertOn() { return !learningOn() && storeGet(EXPERT_KEY) !== "0"; }
  function setExpert(on) { storeSet(EXPERT_KEY, on ? "1" : "0"); }

  function load() {
    if (U.data) return Promise.resolve(U.data);
    if (!U.loading) {
      U.loading = loadJson("data/urgences.json").then((d) => { U.data = d; return d; }).catch(() => { U.loading = null; return null; });
    }
    return U.loading;
  }

  const T = () => U.data.textes;
  const problems = () => U.data.problemes;
  const caseUrgences = () => (state.caseData && state.caseData.urgences) || {};

  function run() {
    if (!state.run) return null;
    if (!state.run.urgences) state.run.urgences = { t: 0, problemes: {}, journal: [] };
    return state.run.urgences;
  }
  function pstate(id) {
    const r = run();
    if (!r.problemes[id]) r.problemes[id] = { actif: false, depuis: 0, vu: false, groupes: {}, gestes: {} };
    return r.problemes[id];
  }

  /** Current monitor values as plain numbers (first component for blood pressure). */
  function vitalsNow() {
    const out = {};
    Object.keys(monitor.vitals || {}).forEach((key) => { out[key] = monitor.vitals[key].base[0]; });
    return out;
  }

  function ignored(id) { return (caseUrgences().ignorer || []).includes(id); }

  /* ----- evaluation each second ----- */
  function evaluate() {
    const r = run();
    if (!r || !U.data) return;
    const vitals = vitalsNow();
    const declared = caseUrgences();
    let fresh = null;
    problems().forEach((problem) => {
      if (ignored(problem.id)) return;
      const ps = pstate(problem.id);
      if (problem.type === "declare" && declared[problem.cle] && !ps.init) {
        ps.init = true;
        if (problem.cle === "douleur") {
          const d = declared.douleur;
          ps.eva = (d && typeof d === "object" && d.eva) || problem.valeurInitiale;
        }
      }
      const was = ps.actif;
      const now = Core.isActive(problem, vitals, declared, ps);
      if (now && !was) {
        ps.actif = true; ps.depuis = r.t; ps.dernier = r.t; ps.resolu = false;
        if (!ps.vu) { ps.vu = true; fresh = fresh || problem; }
        else fresh = fresh || problem;
      } else if (!now && was) {
        ps.actif = false;
        ps.resolu = true;
        ps.finiA = r.t;
        if (ps.indique) {
          addJournal(r, problem, null, "stabilise");
          bonus(+2, fmt(T().journal.stabilise, { titre: problem.titre }));
          toast(fmt(T().stabilise, { titre: problem.titre }));
          calmSignal();
          setTimeout(() => familySays(problem, "stable"), 900);
        }
      }
      if (ps.actif && Core.shouldWorsen(problem, ps, r.t, aggravationOn())) worsen(problem, ps, r);
    });
    if (fresh) alertFor(fresh);
    refreshButton();
  }

  function worsen(problem, ps, r) {
    ps.dernier = r.t;
    if (!ps.pireDit) { ps.pireDit = true; familySays(problem, "pire"); }
    let atFloor = false;
    problem.aggravation.effets.forEach((effet) => {
      const vital = monitor.vitals[effet.constante];
      if (!vital) return;
      if (effet.min !== undefined && vital.base[0] <= effet.min) atFloor = atFloor || effet.constante !== "frequenceCardiaque";
      shiftVital(Object.assign({}, effet));
    });
    if (atFloor && !ps.danger) {
      ps.danger = true;
      addJournal(r, problem, null, "danger");
      bonus(-5, fmt(T().journal.danger, { titre: problem.titre }));
      toast(fmt(T().danger, { titre: problem.titre }));
      flashMonitorAlarm();
    }
  }

  /** Soft green signal when an urgency is under control: the tab and the monitor glow for a few seconds. */
  function calmSignal() {
    halo(1);
    U.calmUntil = Date.now() + 4000;
    const monitorBox = document.getElementById("monitor");
    if (monitorBox) {
      monitorBox.classList.remove("calm");
      void monitorBox.offsetWidth;
      monitorBox.classList.add("calm");
      setTimeout(() => monitorBox.classList.remove("calm"), 3200);
    }
    setTimeout(refreshButton, 4100);
  }

  /** What the patient received during the emergency kit (for the patient file): [{ t, nom, dose, tone }]. */
  function dossierEntries() {
    const r = state.run && state.run.urgences;
    if (!r || !r.journal || !U.data) return [];
    const all = {};
    problems().forEach((p) => p.gestes.concat(p.pieges || []).forEach((g) => { all[g.id] = g; }));
    const doses = (state.run.doses || []).filter((d) => d.ctx === "urgence");
    const given = ["geste", "piege", "contre", "sans", "etranger"];
    return r.journal.filter((entry) => given.includes(entry.type) && entry.geste && all[entry.geste]).map((entry) => {
      const dose = doses.find((d) => d.key === "urgence:" + entry.geste);
      const m = Math.floor(entry.t / 60), s = entry.t % 60;
      return { t: "T+" + m + ":" + String(s).padStart(2, "0"), nom: all[entry.geste].nom, dose: dose && dose.choix ? dose.choix : "", tone: entry.type === "geste" ? "ok" : "bad" };
    });
  }

  /** Soft fluorescent-green frame around the whole screen (level 1 = stabilised, 0.5 = improving). */
  function halo(level) {
    if (learningOn() && level < 1) return;
    document.querySelectorAll(".calm-halo").forEach((n) => n.remove());
    const node = document.createElement("div");
    node.className = "calm-halo" + (level < 1 ? " soft" : "");
    node.setAttribute("aria-hidden", "true");
    document.body.append(node);
    setTimeout(() => node.remove(), level < 1 ? 2200 : 3000);
  }

  /** The family says how the patient is doing: a floating bubble, also kept in the interview history. */
  function familySays(problem, kind) {
    const lines = problem && problem.famille && problem.famille[kind];
    if (!lines || !lines.length) return;
    const ps = pstate(problem.id);
    ps.fam = ps.fam || {};
    const text = lines[(ps.fam[kind] = (ps.fam[kind] || 0) + 1) % lines.length];
    const title = (state.ui && state.ui.libellesMessages && state.ui.libellesMessages.famille) || "Famille";
    if (state.run && state.run.anamnesis && Array.isArray(state.run.anamnesis.log)) {
      state.run.anamnesis.log.push({ kind: "sim", text, title });
    }
    let layer = document.getElementById("familyLayer");
    if (!layer) { layer = el("div", "family-layer"); layer.id = "familyLayer"; layer.setAttribute("role", "status"); layer.setAttribute("aria-live", "polite"); document.body.append(layer); }
    const bubble = el("div", "family-bubble" + (kind === "pire" ? " bad" : ""));
    bubble.append(el("span", "msg-title", title), document.createTextNode(text));
    layer.append(bubble);
    setTimeout(() => bubble.remove(), 5200);
    if (typeof speakText === "function") { try { speakText(text); } catch (error) { /* voice is optional */ } }
  }

  function alertFor(problem) {
    flashMonitorAlarm();
    toast(fmt(T().alerte, { titre: problem.titre }));
    const button = document.getElementById("urgenceButton");
    if (button) button.classList.add("alert");
  }

  function bonus(delta, label) {
    if (learningOn()) return;
    changeScore(delta, label);
  }

  function toast(message) { showToastMessage(message); }
  function fmt(text, values) { return formatText(text, values); }
  function addJournal(r, problem, geste, type, extra) {
    r.journal.push(Object.assign({ t: r.t, probleme: problem.id, geste: geste ? geste.id : null, type }, extra || {}));
  }

  /* ----- applying a gesture ----- */
  function applyGesture(problem, geste) {
    const r = run();
    const ps = pstate(problem.id);
    const over = (caseUrgences().gestes || {})[geste.id] || {};
    const texts = T();
    const learning = learningOn();
    let message = "";
    let tone = "ok";

    if (geste.piege || geste.etranger) {
      const key = geste.piege ? "piege" : "etranger";
      if (!ps.gestes[geste.id]) {
        ps.gestes[geste.id] = key;
        addJournal(r, problem, geste, key);
        bonus(geste.piege ? -3 : -2, fmt(texts.journal[key], { geste: geste.nom }));
        if (geste.piege) (geste.effets || []).forEach((effet) => { if (ps.actif || effet.constante) shiftVital(Object.assign({}, effet)); });
      } else return { tone: "warn", message: texts.dejaFait, pourquoi: null };
      return { tone: geste.piege ? "danger" : "warn", message: (geste.piege ? texts.piege + " " + geste.reaction : texts.etranger), pourquoi: learning || geste.piege ? geste.pourquoi : null };
    }
    if (over.interdit) {
      if (!ps.gestes[geste.id]) {
        ps.gestes[geste.id] = "dangereux";
        addJournal(r, problem, geste, "contre");
        bonus(-10, fmt(texts.journal.contre, { geste: geste.nom }));
      }
      return { tone: "danger", message: texts.contreIndication + " " + over.interdit, pourquoi: null };
    }
    if (!ps.actif) {
      if (!ps.gestes[geste.id]) {
        ps.gestes[geste.id] = "sans";
        addJournal(r, problem, geste, "sans");
        bonus(-2, fmt(texts.journal.sansIndication, { geste: geste.nom }));
      }
      return { tone: "warn", message: texts.sansIndication, pourquoi: learning ? geste.pourquoi : null };
    }

    const net = Core.netEffects(geste, ps);
    if (net.dejaFait) return { tone: "warn", message: texts.dejaFait, pourquoi: null };

    net.effets.forEach((effet) => {
      if (effet.constante === "eva") { ps.eva = Math.max(0, (ps.eva || 0) + effet.delta); return; }
      const adjusted = Object.assign({}, effet);
      if (over.plafond && over.plafond[effet.constante] !== undefined) adjusted.max = over.plafond[effet.constante];
      shiftVital(adjusted);
    });
    Core.rememberGesture(geste, ps);
    ps.gestes[geste.id] = "indique";
    ps.protegeJusqua = r.t + Core.PROTECTION;
    if ((problem.resoluPar || []).includes(geste.id)) { ps.resolu = true; ps.finiA = r.t; }
    addJournal(r, problem, geste, "geste");
    if (!ps.indique) {
      ps.indique = true;
      ps.delai = Math.round(r.t - ps.depuis);
      const points = Core.delayPoints(problem, r.t - ps.depuis);
      if (points > 0) { addJournal(r, problem, null, "rapide"); bonus(points, fmt(texts.journal.rapide, { titre: problem.titre })); }
      if (points < 0) { addJournal(r, problem, null, "tardive"); bonus(points, fmt(texts.journal.tardive, { titre: problem.titre })); }
    }
    if (!(problem.resoluPar || []).includes(geste.id)) { halo(0.5); setTimeout(() => familySays(problem, "mieux"), 1800); }
    message = geste.reaction;
    if (over.note) message += " " + over.note;
    return { tone, message, pourquoi: geste.pourquoi, dose: geste.dose || null };
  }

  /* ----- side tab and drawer ----- */
  function ensureButton() {
    let button = document.getElementById("urgenceButton");
    if (button) return button;
    button = document.createElement("button");
    button.type = "button";
    button.id = "urgenceButton";
    button.className = "side-tab side-right side-urgence";
    button.hidden = true;
    const label = document.createElement("span");
    label.className = "side-label";
    label.textContent = T().bouton;
    const badge = document.createElement("span");
    badge.className = "side-badge";
    badge.id = "urgenceBadge";
    button.append(badge, label);
    button.setAttribute("aria-label", T().titre);
    button.addEventListener("click", openDrawer);
    const host = document.getElementById("sideTabs");
    if (host) host.append(button);
    return button;
  }

  function activeProblems() {
    return problems().filter((p) => !ignored(p.id) && pstate(p.id).actif);
  }

  function refreshButton() {
    if (!U.data) return;
    const button = ensureButton();
    const show = !!(state.run && state.stepIndex >= 0 && state.stepIndex <= 3);
    button.hidden = !show;
    const count = show ? activeProblems().length : 0;
    const badge = document.getElementById("urgenceBadge");
    const calm = show && count === 0 && Date.now() < (U.calmUntil || 0);
    if (badge) {
      badge.textContent = count ? String(count) : (calm ? "✓" : "");
      badge.hidden = !(count || calm);
      badge.classList.toggle("ok", calm);
    }
    button.classList.toggle("calm", calm);
    button.classList.toggle("alert", count > 0 && !document.querySelector(".urgence-overlay"));
  }

  /** A dose question left unanswered is recorded as "not specified" (never blocking). */
  function settlePending(host) {
    const skip = host && host.querySelector(".dose-card:not(.done) .dose-skip");
    if (skip) skip.click();
  }

  function closeDrawer() {
    settlePending(document.querySelector(".urgence-reaction"));
    const open = document.querySelector(".urgence-overlay");
    if (open) { if (open._live) clearInterval(open._live); open.remove(); }
    if (document.body) document.body.classList.remove("no-scroll");
    refreshButton();
  }

  function stateLine(problem) {
    const ps = pstate(problem.id);
    const t = problem.declencheur;
    let value = "";
    if (problem.type === "vital") {
      const v = monitor.vitals[t.constante];
      value = v ? (t.constante === "temperature" ? v.base[0].toFixed(1).replace(".", ",") : String(Math.round(v.base[0]))) : "";
    } else if (problem.cle === "douleur") value = String(ps.eva !== undefined ? ps.eva : problem.valeurInitiale);
    return fmt(problem.libelleEtat, { v: value });
  }

  function openDrawer() {
    if (!U.data || !state.run) return;
    closeDrawer();
    if (typeof closeInterview === "function") closeInterview();
    if (typeof closeDossier === "function") closeDossier();
    const texts = T();
    const overlay = el("div", "dossier-overlay interview-overlay urgence-overlay");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", texts.titre);
    const paper = el("div", "dossier-paper interview-paper urgence-paper");
    const head = el("header", "interview-head");
    head.append(el("h2", "interview-title", texts.titre));
    const close = el("button", "btn interview-close", texts.fermer);
    close.type = "button";
    close.addEventListener("click", closeDrawer);
    head.append(close);
    paper.append(head);

    const live = el("div", "urgence-live");
    live.setAttribute("aria-live", "off");
    paper.append(live);
    const reaction = el("div", "urgence-reaction");
    reaction.setAttribute("role", "status");
    reaction.setAttribute("aria-live", "polite");
    paper.append(reaction);
    const body = el("div", "urgence-body");
    paper.append(body);
    overlay.append(paper);
    overlay.addEventListener("click", (event) => { if (event.target === overlay) closeDrawer(); });
    document.body.append(overlay);
    document.body.classList.add("no-scroll");

    const renderLive = () => {
      live.innerHTML = "";
      Object.keys(monitor.vitals).forEach((key) => {
        const cell = el("span", "urgence-vital");
        cell.style.setProperty("--vital-color", VITAL_COLORS[key] || "#e5e7eb");
        const labelText = (state.ui.moniteur.libelles[key] || key);
        cell.append(el("small", null, labelText), el("b", null, monitor.vitals[key].current.map((v) => formatVital(key, v)).join("/")));
        live.append(cell);
      });
    };
    const renderBody = () => {
      body.innerHTML = "";
      const openIds = new Set(Array.from(body.querySelectorAll("details[open]")).map((d) => d.dataset.id));
      const active = activeProblems();
      const others = problems().filter((p) => !ignored(p.id) && !pstate(p.id).actif);
      if (!active.length) body.append(el("p", "urgence-none", texts.aucune));
      else body.append(el("h3", "urgence-sub", texts.actives));
      active.forEach((p) => body.append(problemCard(p, true, reaction, renderBody)));
      const rest = el("details", "urgence-rest");
      rest.append(el("summary", "urgence-rest-summary", texts.autres + " (" + others.length + ")"));
      others.forEach((p) => rest.append(problemCard(p, false, reaction, renderBody)));
      if (!active.length) rest.open = true;
      body.append(rest);
    };
    renderLive();
    renderBody();
    let signature = activeProblems().map((p) => p.id).join(",");
    overlay._live = setInterval(() => {
      renderLive();
      const now = activeProblems().map((p) => p.id).join(",");
      if (now !== signature) { signature = now; renderBody(); }
    }, 1000);
    refreshButton();
  }

  /** Items offered for a problem. Guided: its own gestures. Expert: mixed with traps and unrelated drugs, no hints. */
  function itemsFor(problem) {
    if (!expertOn()) return problem.gestes;
    const ps = pstate(problem.id);
    if (!ps.pool) {
      const own = problem.gestes.concat(problem.pieges || []);
      const names = new Set(own.map((g) => g.nom));
      const drugGroups = ["antipyretique", "analgesique", "benzodiazepine", "glucose", "antifibrinolytique", "adrenaline", "bronchodilatateur", "remplissage"];
      const foreign = [];
      problems().forEach((p) => {
        if (p.id === problem.id) return;
        p.gestes.forEach((g) => { if (drugGroups.includes(g.groupe) && !names.has(g.nom)) foreign.push(Object.assign({}, g, { etranger: true, groupe: "etr_" + g.id, effets: [] })); });
      });
      foreign.sort(() => Math.random() - 0.5);
      const seen = new Set();
      const picked = foreign.filter((g) => (seen.has(g.nom) ? false : seen.add(g.nom))).slice(0, 3);
      ps.pool = own.concat(picked).sort(() => Math.random() - 0.5).map((g) => (g.etranger ? { etr: true, pid: g.id.split("|")[0], gid: g.id } : { id: g.id }));
      ps.poolObjects = null;
    }
    const byId = {};
    problem.gestes.concat(problem.pieges || []).forEach((g) => { byId[g.id] = g; });
    const foreignById = {};
    problems().forEach((p) => { if (p.id !== problem.id) p.gestes.forEach((g) => { foreignById[g.id] = Object.assign({}, g, { etranger: true, groupe: "etr_" + g.id, effets: [] }); }); });
    return ps.pool.map((item) => (item.etr ? foreignById[item.gid] : byId[item.id])).filter(Boolean);
  }

  function problemCard(problem, active, reaction, rerender) {
    const texts = T();
    const ps = pstate(problem.id);
    const card = el("section", "urgence-card" + (active ? " active" : ""));
    const head = el("div", "urgence-card-head");
    head.append(el("span", "urgence-icon", problem.icone), el("strong", null, problem.titre));
    const chip = el("span", "urgence-chip" + (active ? " on" : ""), active ? texts.actif : (ps.resolu ? texts.resolu : texts.surveille));
    head.append(chip);
    card.append(head);
    if (active) card.append(el("p", "urgence-state", stateLine(problem)));
    const list = el("div", "urgence-gestes");
    const expert = expertOn();
    itemsFor(problem).forEach((geste) => {
      const used = ps.gestes[geste.id];
      const button = el("button", "urgence-geste" + (used === "indique" ? " done" : "") + (used && used !== "indique" ? " bad" : ""));
      button.type = "button";
      button.append(el("strong", null, geste.nom));
      if (!expert) button.append(el("small", null, geste.detail));
      button.addEventListener("click", () => {
        const result = applyGesture(problem, geste);
        settlePending(reaction);
        reaction.className = "urgence-reaction " + result.tone;
        reaction.innerHTML = "";
        reaction.append(el("strong", null, geste.nom));
        reaction.append(el("p", null, result.message));
        if (result.pourquoi) reaction.append(el("p", "urgence-why", texts.pourquoi + result.pourquoi));
        if (result.dose && typeof Doses !== "undefined" && Doses) {
          Doses.load().then(() => Doses.ask({ ctx: "urgence", id: result.dose, key: geste.id, nom: geste.nom, justified: true, host: reaction }));
        }
        reaction.scrollIntoView({ block: "nearest" });
        evaluate();
        rerender();
      });
      list.append(button);
    });
    card.append(list);
    return card;
  }

  /* ----- debriefing ----- */
  function renderDebrief(parent) {
    if (!U.data || !state.run || !state.run.urgences) return;
    const r = state.run.urgences;
    const texts = T().debrief;
    const seen = problems().filter((p) => r.problemes[p.id] && (r.problemes[p.id].vu || Object.keys(r.problemes[p.id].gestes).length));
    if (!seen.length) return;
    const box = el("div", "debrief-section urgence-debrief");
    box.append(el("h2", "section-title", texts.titre));
    seen.forEach((p) => {
      const ps = r.problemes[p.id];
      const item = el("div", "urgence-debrief-item");
      item.append(el("strong", null, p.titre));
      const ids = Object.keys(ps.gestes);
      const all = {};
      problems().forEach((q) => q.gestes.concat(q.pieges || []).forEach((g) => { all[g.id] = g; }));
      const lines = el("ul", "points");
      if (!ids.length) lines.append(el("li", "point", texts.aucunGeste));
      ids.forEach((id) => {
        const geste = all[id];
        const kind = ps.gestes[id];
        const tag = kind === "indique" ? texts.indique : (kind === "sans" ? texts.horsIndication : (kind === "piege" ? texts.piege : (kind === "etranger" ? texts.etranger : texts.dangereux)));
        lines.append(el("li", "point", (kind === "indique" ? "✓ " : "✗ ") + (geste ? geste.nom : id) + " (" + tag + ")"));
        if (kind === "piege" && geste) lines.append(el("li", "point urgence-why", texts.piegeTitre + " " + geste.pourquoi));
      });
      item.append(lines);
      if (p.protocole && p.protocole.length) {
        const todo = el("div", "urgence-protocole");
        todo.append(el("h4", "urgence-sub", texts.protocole));
        const steps = el("ol", "points");
        p.protocole.forEach((line) => steps.append(el("li", "point", line)));
        todo.append(steps);
        item.append(todo);
      }
      const foot = [];
      if (ps.delai !== undefined) foot.push(fmt(texts.delai, { s: ps.delai }));
      foot.push(ps.actif ? texts.nonResolu : (ps.resolu ? texts.stabilisee : ""));
      item.append(el("p", "urgence-debrief-foot", foot.filter(Boolean).join(" · ")));
      box.append(item);
    });
    box.append(el("p", "urgence-debrief-note", texts.note));
    parent.append(box);
  }

  /* ----- life cycle ----- */
  function tick() {
    if (!state.run || state.stepIndex < 0 || state.stepIndex > 3 || document.hidden) { refreshButton(); return; }
    if (!monitor.vitals || !Object.keys(monitor.vitals).length) return;
    run().t += 1;
    evaluate();
  }

  function start() {
    load().then((data) => {
      if (!data) return;
      ensureButton();
      if (state.run) run();
      if (!U.timer) U.timer = setInterval(tick, 1000);
      refreshButton();
    });
  }

  function stop() {
    clearInterval(U.timer);
    U.timer = null;
    closeDrawer();
    const button = document.getElementById("urgenceButton");
    if (button) button.hidden = true;
  }

  return { dossierEntries, start, stop, refreshButton, renderDebrief, aggravationOn, setAggravation, expertOn, setExpert, halo, openDrawer, tick, load, _core: Core };
})();
