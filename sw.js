// Mera Hisaab service worker: app-shell cache so the app opens with no connection.
// Entries are NOT here - they live in IndexedDB on the phone.
//
// At build time (vite.config.ts -> precacheManifest) the two placeholders below are replaced with
// the hashed JS/CSS files that index.html needs and a build id. Installing the worker therefore
// caches EVERYTHING required to open the app - not just index.html - so after one online visit
// the app reopens in airplane mode. (Before v2 only index.html was cached on install; the hashed
// bundle had already been fetched before the worker existed, so an offline reopen showed a blank page.)
const BUILD = "479b0ef5d9";
const ASSETS = ["assets/index-6lzfv2lH.css","assets/index-DKK6w62L.js","assets/inter-latin-ext-wght-normal-DO1Apj_S.woff2","assets/inter-latin-wght-normal-Dx4kXJAl.woff2","assets/noto-sans-devanagari-devanagari-wght-normal-DWI_L5Cu.woff2","assets/noto-sans-kannada-kannada-wght-normal-DuwB-P8d.woff2","assets/noto-sans-tamil-tamil-wght-normal-iihgzMBi.woff2","assets/noto-sans-telugu-telugu-wght-normal-DoLU0sI2.woff2"];
const CACHE = `mera-hisaab-${BUILD}`;
// The app may live at "/" (Docker) or "/Inkless/" (GitHub Pages): every path is relative to the scope.
const SCOPE = new URL(self.registration.scope).pathname;
const SHELL = ["", "index.html", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", ...ASSETS].map((p) => SCOPE + p);
const NAV_TIMEOUT_MS = 3500; // a flaky connection should not keep her waiting: fall back to the cached shell

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("mera-hisaab-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    // Network first for the page (so updates arrive), but never wait long; then the cached shell.
    e.respondWith(
      Promise.race([fetch(req), timeout(NAV_TIMEOUT_MS)])
        .then((r) => {
          if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(SCOPE + "index.html", copy)); }
          return r;
        })
        .catch(() => caches.match(SCOPE + "index.html", { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || caches.match(SCOPE, { ignoreVary: true }))),
    );
    return;
  }
  // Hashed assets and icons: cache first, then network (and keep a copy, e.g. lazily loaded chunks).
  // ignoreVary: module scripts and stylesheets are requested with `crossorigin`, so they carry an Origin
  // header the install-time request did not; a server answering `Vary: Origin` (or Accept-Encoding) would
  // otherwise make every lookup miss and the app would open blank offline. Hashed files never change.
  e.respondWith(
    caches.match(req, { ignoreVary: true, ignoreSearch: url.pathname === SCOPE + "manifest.webmanifest" }).then((hit) =>
      hit || fetch(req).then((r) => {
        if (r.ok && (url.pathname.startsWith(SCOPE + "assets/") || url.pathname.startsWith(SCOPE + "icon"))) {
          const copy = r.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return r;
      }),
    ),
  );
});
