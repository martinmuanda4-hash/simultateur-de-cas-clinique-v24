/*
 * MEDIC'S – client IA. Parle à /api/ia (fonction serveur). Si l'IA n'est pas branchée ou si le
 * réseau est coupé, tout retourne null et l'application fonctionne comme avant (jamais bloquant).
 */
(function (root) {
  "use strict";
  let status = null; // promise of boolean

  function enabled() {
    if (!status) {
      status = fetch("api/ia", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { enabled: false }))
        .then((d) => d.enabled === true)
        .catch(() => false);
    }
    return status;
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
    enabled,
    gradeFree: (payload) => call("quiz", payload, 25000),
    debrief: (payload) => call("debrief", payload, 40000)
  };
})(typeof self !== "undefined" ? self : this);
