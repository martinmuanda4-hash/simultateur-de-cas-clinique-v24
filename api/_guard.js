/*
 * MEDIC'S – garde commune des fonctions serveur (le préfixe « _ » les garde hors des routes publiques).
 *  - exige que l'appel vienne du site lui-même (en-tête Origin = notre domaine) : un appel « nu » (curl) est refusé ;
 *  - plafond quotidien global d'appels (IA_DAILY_CAP, défaut 1500) pour que la clé ne soit jamais vidée ;
 *  - un compteur en mémoire : il repart à zéro quand le serveur redémarre, c'est un garde-fou, pas une comptabilité.
 */
"use strict";

const days = new Map();

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  let host = "";
  try { host = new URL(origin).host; } catch (error) { return false; }
  return host === req.headers.host;
}

function dailyCapReached(name) {
  const cap = parseInt(process.env.IA_DAILY_CAP || "1500", 10) || 1500;
  const today = new Date().toISOString().slice(0, 10);
  const key = name + ":" + today;
  for (const stored of days.keys()) if (!stored.endsWith(today)) days.delete(stored);
  const count = (days.get(key) || 0) + 1;
  days.set(key, count);
  return count > cap;
}

module.exports = { sameOrigin, dailyCapReached };
