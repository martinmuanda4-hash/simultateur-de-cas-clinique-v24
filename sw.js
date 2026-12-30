/* MEDIC'S service worker: offline cache (network first) + quiz reminders. */
importScripts("quiz-engine.js", "quiz-notifications.js");

const CACHE_NAME = "medics-v66";
const PRECACHE = [
  "./", "index.html", "styles.css", "theme-neon.css", "theme-menthe.css", "app.js", "urgences.js", "saison.js", "doses.js", "data/urgences.json", "data/doses.json",
  "ia-client.js", "onboarding.js", "quiz-engine.js", "quiz-store.js", "quiz-notifications.js", "quiz-ui.js", "fiches-ui.js", "data/fiches.json",
  "data/interface.json", "data/cas-index.json", "data/cas-zero-medecine-interne.json", "data/cas-cc001-detresse-respiratoire.json", "data/cas-cc002-hemiplegie-dysarthrie.json", "data/quiz.json",
  "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "theme-init.js", "mentions.html", "legal.css", "icons/apple-touch-icon.png", "icons/icon-512.png",
  "fiches/pharmacologie/antihypertenseurs/fiche-1.webp", "fiches/pharmacologie/antihypertenseurs/fiche-2.webp", "fiches/pharmacologie/antihypertenseurs/fiche-3.webp", "fiches/pharmacologie/antihypertenseurs/fiche-4.webp", "fiches/pharmacologie/antihypertenseurs/fiche-5.webp", "fiches/pharmacologie/antihypertenseurs/fiche-6.webp", "fiches/pharmacologie/antihypertenseurs/fiche-7.webp"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

/* Network first, so a new deployment is seen at once; the cache is the offline fallback. */
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.indexOf("/api/") >= 0) return; // the AI function is never cached
  event.respondWith(
    fetch(request, { cache: "no-cache" })
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true }).then((cached) => cached || caches.match("index.html")))
  );
});

/* Quiz reminders, in the background where the browser allows it. */
self.addEventListener("periodicsync", (event) => {
  if (event.tag === QuizNotifications.SYNC_TAG) {
    event.waitUntil(QuizNotifications.check(self.registration, new Date()));
  }
});

/* A notification opens the quiz, straight on its question. */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = data.url || "./index.html?quiz=1";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const open = clients.find((client) => client.url.startsWith(self.registration.scope));
      if (open) {
        open.postMessage({ type: "medics-open-quiz", id: data.id });
        return open.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
