"use strict";
/*
 * MEDIC'S – présentation en 3 écrans, affichée une seule fois à la première ouverture
 * (et rouvrable depuis l'accueil : « Comment ça marche ? »). Les textes viennent de
 * data/interface.json (bloc "onboarding"). Les illustrations sont dessinées en HTML/CSS.
 */
(function (root) {
  const KEY = "medics:onboarding:v1";

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function seen() {
    try { return localStorage.getItem(KEY) === "1"; } catch (error) { return true; }
  }
  function remember() {
    try { localStorage.setItem(KEY, "1"); } catch (error) { /* private mode */ }
  }

  function bubble(kind, text) { return el("div", "onb-bubble onb-" + kind, text); }

  const VISUALS = {
    accueil(v) {
      const box = el("div", "onb-phone onb-home");
      const logo = el("div", "onb-logo");
      logo.innerHTML = '<svg viewBox="0 0 96 96" width="64" height="64" aria-hidden="true"><defs><linearGradient id="onbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#10b981"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs><rect width="96" height="96" rx="24" fill="url(#onbg)"/><path d="M20 68V30L36 54L48 22L60 54L76 30V68" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      const list = el("div", "onb-pillars");
      v.piliers.forEach((pair) => {
        const row = el("div", "onb-pillar");
        row.append(el("b", "", pair[0]), el("span", "", pair[1]));
        list.append(row);
      });
      box.append(logo, el("div", "onb-slogan", v.slogan), list);
      return box;
    },
    carte(v) {
      const box = el("div", "onb-phone");
      const grid = el("div", "onb-map");
      v.departements.forEach((name) => grid.append(el("span", "onb-tile", name)));
      v.autres.forEach((name) => grid.append(el("span", "onb-tile alt", name)));
      const boxes = el("div", "onb-boxes");
      v.boites.forEach((n, index) => {
        const col = el("div", "onb-box");
        const bar = el("span", "onb-bar");
        bar.style.height = (10 + n * 4) + "px";
        col.append(bar, el("small", "", String(index + 1)));
        boxes.append(col);
      });
      box.append(grid, boxes, el("div", "onb-legend", v.legende));
      return box;
    },
    cas(v) {
      const box = el("div", "onb-phone");
      const head = el("div", "onb-phone-head");
      head.append(el("span", "onb-avatar", "♀"), el("span", "onb-phone-title", v.patient), el("span", "onb-chip", v.service));
      const chat = el("div", "onb-chat");
      chat.append(bubble("sim", v.q1), bubble("me", v.q2), bubble("sim", v.q3));
      const steps = el("div", "onb-steps");
      v.etapes.forEach((name, index) => {
        const step = el("span", "onb-step" + (index === 0 ? " on" : ""));
        step.append(el("i", "", String(index + 1)), el("b", "", name));
        steps.append(step);
      });
      box.append(head, chat, steps);
      return box;
    },
    parler(v) {
      const box = el("div", "onb-phone");
      const chat = el("div", "onb-chat");
      chat.append(bubble("me", v.question), bubble("sim", v.hesite));
      const choices = el("div", "onb-choices");
      v.choix.forEach((label, index) => choices.append(el("span", "onb-choice" + (index === v.choix.length - 1 ? " other" : ""), label)));
      const bar = el("div", "onb-input");
      const mic = el("span", "onb-mic");
      mic.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
      bar.append(el("span", "onb-input-text", v.saisie), mic, el("span", "onb-send", v.envoyer));
      const idea = el("div", "onb-idea", v.idees);
      box.append(chat, choices, idea, bar);
      return box;
    },
    apprentissage(v) {
      const box = el("div", "onb-phone");
      const row = el("div", "onb-toggle");
      row.append(el("b", "", v.reglage), el("span", "onb-switch"));
      const hint = bubble("sim", v.indice);
      const fix = el("div", "onb-idea", v.correction);
      box.append(row, hint, fix, el("div", "onb-legend", v.legende));
      return box;
    },
    revision(v) {
      const box = el("div", "onb-phone");
      const card = el("div", "onb-qcard");
      card.append(el("span", "onb-chip violet", v.badge), el("p", "onb-qtext", v.question), el("div", "onb-reveal", v.reveler));
      const boxes = el("div", "onb-boxes");
      v.boites.forEach((n, index) => {
        const col = el("div", "onb-box");
        const bar = el("span", "onb-bar");
        bar.style.height = (14 + n * 5) + "px";
        col.append(el("em", "", String(n)), bar, el("small", "", "Boîte " + (index + 1)));
        boxes.append(col);
      });
      box.append(card, boxes, el("div", "onb-streak", v.serie));
      return box;
    }
  };

  function show(ui, options) {
    const text = ui && ui.onboarding;
    if (!text || !text.pages) { if (options && options.onDone) options.onDone(); return; }
    const forced = options && options.force;
    if (!forced && seen()) { if (options && options.onDone) options.onDone(); return; }

    const overlay = el("div", "onb");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", text.titreAria || "Présentation");
    const top = el("div", "onb-top");
    const skip = el("button", "onb-skip", text.passer);
    skip.type = "button";
    top.append(el("span", "onb-brand", ui.nomApp || "MEDIC'S"), skip);
    const viewport = el("div", "onb-viewport");
    const track = el("div", "onb-track");
    text.pages.forEach((page) => {
      const slide = el("section", "onb-slide");
      const art = el("div", "onb-art");
      art.append(VISUALS[page.visuel](page.donnees));
      slide.append(art, el("h2", "onb-title", page.titre), el("p", "onb-text", page.texte));
      track.append(slide);
    });
    viewport.append(track);
    const dots = el("div", "onb-dots");
    text.pages.forEach(() => dots.append(el("span", "onb-dot")));
    const next = el("button", "onb-next", text.suivant);
    next.type = "button";
    overlay.append(top, viewport, dots, next);
    document.body.append(overlay);

    let index = 0;
    function render() {
      track.style.transform = "translateX(" + (-100 * index) + "%)";
      Array.from(dots.children).forEach((dot, i) => dot.classList.toggle("on", i === index));
      next.textContent = index === text.pages.length - 1 ? text.commencer : text.suivant;
      Array.from(track.children).forEach((slide, i) => slide.setAttribute("aria-hidden", i === index ? "false" : "true"));
    }
    function close() {
      remember();
      overlay.classList.add("out");
      setTimeout(() => overlay.remove(), 260);
      if (options && options.onDone) options.onDone();
    }
    function go(delta) {
      const target = index + delta;
      if (target < 0) return;
      if (target >= text.pages.length) { close(); return; }
      index = target;
      render();
    }
    next.addEventListener("click", () => go(1));
    skip.addEventListener("click", close);
    let startX = null;
    viewport.addEventListener("touchstart", (event) => { startX = event.touches[0].clientX; }, { passive: true });
    viewport.addEventListener("touchend", (event) => {
      if (startX === null) return;
      const dx = event.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
    });
    overlay.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
      if (event.key === "Escape") close();
    });
    render();
    next.focus({ preventScroll: true });
  }

  root.Onboarding = { show, seen };
})(typeof self !== "undefined" ? self : this);
