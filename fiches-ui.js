/* Fiches de révision (pharmacologie, etc.) : liste des classes, visionneuse d'images, lien vers les questions.
 * Réutilise les aides de app.js (el, $, iconSvg, state, showHome) et QuizUI / QuizStore pour les questions. */
const FichesUI = (() => {
  "use strict";

  const FALLBACK = {
    retour: "Menu", titre: "Fiches de révision", fichesN: "{n} fiches", questionsN: "{n} questions", voir: "Voir les fiches",
    entrainer: "S'entraîner", precedent: "Précédent", suivant: "Suivant", fiche: "Fiche {i}/{n}", retourClasse: "Retour aux fiches",
    reviser: "Réviser les questions de cette classe", vide: "Les fiches arrivent bientôt.", note: "Fiches rédigées pour la révision : à valider avec ton cours."
  };
  let data = null;

  const T = () => Object.assign({}, FALLBACK, (window.state && state.ui && state.ui.fiches) || {});
  const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (m, k) => (values[k] !== undefined ? values[k] : m));

  async function load() {
    if (data) return data;
    try {
      const response = await fetch("data/fiches.json", { cache: "no-cache" });
      data = response.ok ? await response.json() : { branches: [] };
    } catch (error) {
      data = { branches: [] };
    }
    return data;
  }

  /** Questions of a department/theme: from the local bank, else (first launch) from the bundled file. */
  async function questionCount(domaine, theme) {
    const match = (q) => (q.domaine || "Autre") === domaine && (!theme || (q.theme || q.sous_theme) === theme);
    try {
      const local = QuizStore.load().questions.filter(match).length;
      if (local > 0) return local;
    } catch (error) { /* fall through */ }
    try {
      const response = await fetch("data/quiz.json");
      const raw = response.ok ? await response.json() : null;
      return raw && Array.isArray(raw.cartes) ? raw.cartes.filter(match).length : 0;
    } catch (error) {
      return 0;
    }
  }

  function page() {
    $("#topbar").hidden = true;
    $("#monitor").hidden = true;
    if (typeof stopMonitor === "function") stopMonitor();
    const stage = $("#stage");
    stage.innerHTML = "";
    const node = el("section", "home fiches-page enter");
    stage.append(node);
    window.scrollTo({ top: 0 });
    return node;
  }

  function btn(label, className, onClick) {
    const node = el("button", "btn " + className, label);
    node.type = "button";
    node.addEventListener("click", onClick);
    return node;
  }

  async function open(branchId) {
    const text = T();
    const all = await load();
    const branch = all.branches.find((b) => b.id === branchId) || all.branches[0];
    const root = page();
    root.append(btn("← " + text.retour, "btn-ghost back-btn", () => window.showHome()));
    if (!branch) { root.append(el("p", "home-empty", text.vide)); return; }
    root.append(el("h1", "home-title", branch.nom), el("h2", "home-section", text.titre));
    for (const cls of branch.classes) {
      const nQuestions = await questionCount(branch.domaine, cls.theme);
      const card = el("div", "case-card fiches-class");
      card.append(el("h3", "case-title", cls.nom));
      const chips = el("div", "meta-chips");
      chips.append(el("span", "meta-chip", fill(text.fichesN, { n: cls.fiches.length })),
        el("span", "meta-chip", fill(text.questionsN, { n: nQuestions })));
      card.append(chips);
      card.append(btn(text.voir, "btn-primary btn-block", () => viewer(branch, cls, 0)));
      card.append(btn(text.entrainer, "btn-ghost btn-block", () => train(branch, cls)));
      root.append(card);
    }
    root.append(el("p", "quiz-note", text.note));
  }

  function train(branch, cls) {
    if (window.QuizUI && QuizUI.openDomain) QuizUI.openDomain(branch.domaine, cls.theme);
  }

  function viewer(branch, cls, index) {
    const text = T();
    const total = cls.fiches.length;
    const root = page();
    root.append(btn("← " + text.retourClasse, "btn-ghost back-btn", () => open(branch.id)));
    root.append(el("h1", "home-title fiche-title", cls.fiches[index].titre));
    const frame = el("div", "fiche-frame");
    const img = el("img", "fiche-img");
    img.src = cls.fiches[index].image;
    img.alt = cls.fiches[index].titre;
    img.decoding = "async";
    frame.append(img);
    root.append(frame);
    const nav = el("div", "fiche-nav");
    const prev = btn("‹ " + text.precedent, "btn-ghost", () => viewer(branch, cls, index - 1));
    const next = btn(text.suivant + " ›", "btn-primary", () => viewer(branch, cls, index + 1));
    prev.disabled = index === 0;
    next.disabled = index === total - 1;
    nav.append(prev, el("span", "fiche-count", fill(text.fiche, { i: index + 1, n: total })), next);
    root.append(nav);
    const dots = el("div", "fiche-dots");
    cls.fiches.forEach((f, i) => {
      const dot = el("button", "fiche-dot" + (i === index ? " on" : ""));
      dot.type = "button";
      dot.setAttribute("aria-label", fill(text.fiche, { i: i + 1, n: total }));
      dot.addEventListener("click", () => viewer(branch, cls, i));
      dots.append(dot);
    });
    root.append(dots);
    root.append(btn(text.reviser, "btn-ghost btn-block", () => train(branch, cls)));
    // preload the next sheet, swipe left / right
    if (index < total - 1) { const pre = new Image(); pre.src = cls.fiches[index + 1].image; }
    let startX = null;
    frame.addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; }, { passive: true });
    frame.addEventListener("touchend", (e) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (dx < -50 && index < total - 1) viewer(branch, cls, index + 1);
      else if (dx > 50 && index > 0) viewer(branch, cls, index - 1);
    }, { passive: true });
  }

  return { open };
})();
