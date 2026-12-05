/* Keeps the invitation on the guest's phone after the first visit, so it opens instantly
   (and still works with weak signal at the venue).
   - Pictures, fonts, video, music: from the phone's copy first (they never change in place;
     a new version gets a new file name or ?v=).
   - The page, scripts and styles: from the network first, so updates show straight away;
     the saved copy is only used when there is no connection.
   - Supabase (RSVPs, photos, settings) is never cached here. */
var CACHE = "kadnikah-v11";
var CORE = ["./", "index.html", "css/style.css", "css/stationery.css", "css/wow.css", "css/v3.css",
  "js/config.js", "js/i18n.js", "js/db.js", "js/boot.js", "js/main.js", "js/wow.js", "js/v3.js", "js/v4.js", "js/vendor/page-flip-2.0.7.js", "js/album.js", "css/v4.css",
  "js/vendor/supabase-2.113.0.min.js", "assets/v4/mono-gold.webp",
  "assets/v4/world/gate-frame.webp", "assets/v4/world/leaf-l.webp", "assets/v4/world/leaf-r.webp",
  "assets/v4/world/w0.webp", "assets/v4/world/w1.webp", "assets/v4/world/w2.webp", "assets/v4/world/w3.webp", "assets/v4/world/world-ink.webp", "assets/v4/world/world-time.png", "assets/v4/world/world-tint.webp",
  "assets/v4/world/couple.webp", "assets/v4/world/gate-ink.webp", "assets/v4/world/gate-time.png", "assets/v4/world/gate-tint.webp"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).catch(function () {}));
  self.skipWaiting();
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function isAsset(url) { return /\.(webp|png|jpe?g|mp4|mp3|m4a|woff2?|ttf)$/i.test(url.pathname); }

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  var sameSite = url.origin === location.origin;
  var font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameSite && !font) return;            // Supabase and everything else: untouched
  if (req.headers.get("range")) return;      // let audio/video streaming work normally

  if (font || isAsset(url)) {                // cache first
    e.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) {
        if (res.ok || res.type === "opaque") {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    }));
    return;
  }
  e.respondWith(fetch(req).then(function (res) {   // network first
    if (res.ok) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) { return hit || caches.match("index.html"); });
  }));
});
