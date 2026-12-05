/* Loads the invitation details organizers edit in /admin (Supabase `settings`),
   lays them over the defaults in config.js, then starts main.js.
   Falls back to the last copy cached on this phone, then to config.js. */
(function () {
  var C = window.CONFIG;
  var CACHE_KEY = "kadnikah-settings";
  var NOT_EDITABLE = { supabaseUrl: true, supabaseKey: true };
  var started = false;
  // main.js lives next to this file, wherever the page is served from
  var self = document.currentScript && document.currentScript.src;
  var mainSrc = self ? self.replace(/boot\.js(\?.*)?$/, "main.js") : "js/main.js";

  function apply(data) {
    if (!data || typeof data !== "object") return;
    for (var k in data) if (!NOT_EDITABLE[k]) C[k] = data[k];
  }
  function applyCached() {
    try { apply(JSON.parse(localStorage.getItem(CACHE_KEY))); } catch (e) { /* no cache */ }
  }
  function start() {
    if (started) return;
    started = true;
    var s = document.createElement("script");
    s.src = mainSrc;
    // The wow layer (sound, tilt, handwriting…) loads once the invitation itself is running
    s.onload = function () {
      var extras = ["wow.js"];
      if (document.getElementById("v3Gate")) extras.push("v3.js", "booth.js", "keepsake.js"); // design v3: gate + scenes, photo booth
      if (document.documentElement.classList.contains("v4")) extras.push("v4.js", "vendor/page-flip-2.0.7.js", "album.js"); // design v4: the garden drawn in ink, live
      extras.forEach(function (name) {
        var w = document.createElement("script");
        w.src = mainSrc.replace(/main\.js$/, name);
        w.async = false; // run in order
        document.body.appendChild(w);
      });
    };
    document.body.appendChild(s);
  }

  // Keep a copy on the phone so it opens instantly next time (see sw.js)
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register(mainSrc.replace(/js\/main\.js$/, "sw.js")).catch(function () {});
    });
  }

  if (!(window.DB && DB.client)) return start();

  // Don't keep guests waiting on a slow connection
  var timer = setTimeout(function () { applyCached(); start(); }, 2500);

  DB.client.from("settings").select("data").eq("id", 1).maybeSingle().then(function (res) {
    if (started) return;
    clearTimeout(timer);
    if (!res.error && res.data && res.data.data) {
      apply(res.data.data);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(res.data.data)); } catch (e) { /* storage blocked */ }
    } else {
      applyCached();
    }
    start();
  }, function () {
    if (started) return;
    clearTimeout(timer);
    applyCached();
    start();
  });
})();
