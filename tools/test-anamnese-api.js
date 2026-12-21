#!/usr/bin/env node
"use strict";
/* Tests de api/anamnese.js sans réseau (Groq et Gemini sont simulés) : node tools/test-anamnese-api.js */
const results = [];
const check = (name, ok) => results.push([name, !!ok]);
function mkRes() {
  const r = { code: 200, body: null, headers: {} };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = (c) => { r.code = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
}
async function call(handler, req) { const res = mkRes(); await handler(Object.assign({ headers: { host: "site.test", origin: "https://site.test" }, method: "POST" }, req), res); return res; }
const OPTIONS = [{ id: "motif", q: "Motif" }, { id: "allergies", q: "Allergies" }, { id: "voyage", q: "Voyage" }];
const BODY = (q) => ({ question: q || "Elle a mal d'où ?", options: OPTIONS, derniere: null });
let calls = [];
function fakeFetch(plan) {
  return async (url, init) => {
    calls.push({ url, init });
    const step = plan(url, init);
    if (step.fail) return { ok: false, status: step.fail, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => step.json };
  };
}
const groqOk = (id) => ({ json: { choices: [{ message: { content: JSON.stringify({ id }) } }] } });
const geminiOk = (id) => ({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify({ id }) }] } }] } });

(async () => {
  for (const k of ["GROQ_API_KEY", "GEMINI_API_KEY", "IA_PROVIDER"]) delete process.env[k];
  let handler = require("../api/anamnese.js");
  let r = await call(handler, { method: "GET" });
  check("sans clé : GET -> enabled false", r.body.enabled === false);
  r = await call(handler, { body: BODY() });
  check("sans clé : POST -> 503", r.code === 503);

  process.env.GROQ_API_KEY = "gsk_test";
  r = await call(handler, { method: "GET" });
  check("clé Groq : enabled true, provider groq", r.body.enabled === true && r.body.provider === "groq");

  global.fetch = fakeFetch(() => groqOk("voyage"));
  r = await call(handler, { body: BODY("Elle revient d'où ?") });
  check("Groq : renvoie l'id reconnu", r.code === 200 && r.body.id === "voyage");
  const sent = JSON.parse(calls[0].init.body);
  check("Groq : clé dans l'en-tête, pas dans l'URL", calls[0].init.headers.authorization === "Bearer gsk_test" && !calls[0].url.includes("gsk_test"));
  check("Groq : température 0 et modèle actuel, assez de jetons", sent.temperature === 0 && sent.model === "openai/gpt-oss-20b" && sent.max_tokens >= 200);
  check("Groq : la question est dans une balise de données", sent.messages[1].content.includes("<question>Elle revient d'où ?</question>"));

  calls = [];
  r = await call(handler, { body: BODY("Elle revient d'où ?") });
  check("cache : la même question ne rappelle pas l'IA", calls.length === 0 && r.body.cached === true);

  global.fetch = fakeFetch(() => groqOk("rm -rf /"));
  r = await call(handler, { body: BODY("une autre question") });
  check("id inventé par l'IA -> null (jamais accepté)", r.code === 200 && r.body.id === null);

  global.fetch = fakeFetch(() => ({ json: { choices: [{ message: { content: "n'importe quoi" } }] } }));
  r = await call(handler, { body: BODY("question trois") });
  check("réponse illisible -> 502", r.code === 502);

  process.env.GEMINI_API_KEY = "gem_test";
  global.fetch = fakeFetch((url) => (url.includes("groq") ? { fail: 429 } : geminiOk("allergies")));
  r = await call(handler, { body: BODY("question quatre") });
  check("Groq en panne -> Gemini prend le relais", r.code === 200 && r.body.id === "allergies" && r.body.provider === "gemini");
  check("Gemini : clé dans l'en-tête", calls[calls.length - 1].init.headers["x-goog-api-key"] === "gem_test" && !calls[calls.length - 1].url.includes("gem_test"));

  global.fetch = fakeFetch(() => ({ fail: 500 }));
  r = await call(handler, { body: BODY("question cinq") });
  check("tous les fournisseurs en panne -> 502", r.code === 502);

  r = await call(handler, { body: { question: "", options: OPTIONS } });
  check("question vide -> 400", r.code === 400);
  r = await call(handler, { body: { question: "x", options: [] } });
  check("pas d'options -> 400", r.code === 400);
  r = await call(handler, { headers: { host: "site.test", origin: "https://autre.site" }, body: BODY("question six") });
  check("autre origine -> 403", r.code === 403);
  let limited = 0;
  for (let i = 0; i < 25; i += 1) { const x = await call(handler, { headers: { host: "site.test", origin: "https://site.test", "x-forwarded-for": "9.9.9.9" }, body: BODY("q" + i) }); if (x.code === 429) limited += 1; }
  check("limite par minute -> 429", limited > 0);

  const failed = results.filter((x) => !x[1]);
  results.forEach(([n, ok]) => console.log((ok ? " ✓ " : " ✗ ") + n));
  console.log(`\n${results.length - failed.length}/${results.length} contrôles réussis`);
  process.exit(failed.length ? 1 : 0);
})();
