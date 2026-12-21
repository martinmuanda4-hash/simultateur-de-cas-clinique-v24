/*
 * MEDIC'S – client IA. Parle à /api/ia (fonction serveur). Si l'IA n'est pas branchée ou si le
 * réseau est coupé, tout retourne null et l'application fonctionne comme avant (jamais bloquant).
 */
(function (root) {
  "use strict";
  const statuses = {}; // promise of boolean, per service

  function enabled(kind) {
    const url = kind === "anamnese" ? "api/anamnese" : "api/ia";
    if (!statuses[url]) {
      statuses[url] = fetch(url, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { enabled: false }))
        .then((d) => d.enabled === true)
        .catch(() => false);
    }
    return statuses[url];
  }

  // Anamnesis: which known question did the student mean? Null when the free AI is not plugged in.
  async function anamnese(payload) {
    if (!(await enabled("anamnese"))) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const r = await fetch("api/anamnese", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(payload), signal: controller.signal
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) { root.MedicsIA.lastError = (d && (d.detail || d.error)) || ("http " + r.status); return null; }
      root.MedicsIA.lastError = "";
      return d && d.ok ? { id: d.id || null } : null;
    } catch (error) {
      root.MedicsIA.lastError = "réseau ou délai dépassé";
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // Réduit une photo (File) à 1400 px max en JPEG pour l'envoyer légère : renvoie un data URL ou null.
  function shrinkImage(file, maxSide) {
    return new Promise((resolve) => {
      if (!file || typeof FileReader === "undefined") { resolve(null); return; }
      const reader = new FileReader();
      reader.onerror = () => resolve(null);
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(null);
        img.onload = () => {
          const side = maxSide || 1400;
          const ratio = Math.min(1, side / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * ratio));
          canvas.height = Math.max(1, Math.round(img.height * ratio));
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          try { resolve(canvas.toDataURL("image/jpeg", 0.8)); } catch (error) { resolve(null); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function call(mode, payload, timeoutMs) {
    if (!(await enabled())) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 30000);
    try {
      const r = await fetch("api/ia", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, payload }), signal: controller.signal
      });
      if (!r.ok) return null;
      const d = await r.json();
      return d && d.ok ? d.result : null;
    } catch (error) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  root.MedicsIA = {
    enabled, shrinkImage, anamnese,
    gradeFree: (payload) => call("quiz", payload, 25000),
    debrief: (payload) => call("debrief", payload, 40000),
    generateCards: (payload) => call("generate", payload, 60000)
  };
})(typeof self !== "undefined" ? self : this);
