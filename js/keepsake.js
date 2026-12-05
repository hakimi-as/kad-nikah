/* Guestbook signatures and voice wishes (design v3). Needs supabase/keepsakes.sql.
   - "Sign the guestbook": the guest signs with a finger; the signature is stored as a PNG
     and shown in gold ink on the velvet guestbook page in the garden.
   - "Leave a voice wish": up to 15 seconds of audio, kept for the couple (only organizers
     can list and play them, in /admin → Wishes).
   Started by boot.js after main.js (window.KN). */
(function () {
  var KN = window.KN, C = window.CONFIG;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  if (!KN) return;
  var sb = window.DB && DB.client;
  var BUCKET = "keepsakes";
  function uid() { return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); }
  function url(path) { return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl; }

  /* ---------- The guestbook page in the garden ---------- */
  var page = $("#gbPage");
  function loadSignatures() {
    if (!sb || !page) return;
    sb.from("keepsakes").select("name,path").eq("kind", "signature").order("created_at", { ascending: false }).limit(24)
      .then(function (res) {
        if (res.error || !res.data) return; // keepsakes.sql not run yet
        if (!res.data.length) return;
        page.innerHTML = "";
        res.data.forEach(function (r) {
          var f = document.createElement("figure");
          var im = document.createElement("img");
          im.src = url(r.path); im.alt = r.name || ""; im.loading = "lazy";
          f.appendChild(im);
          if (r.name) { var c = document.createElement("figcaption"); c.textContent = r.name; f.appendChild(c); }
          page.appendChild(f);
        });
      }, function () {});
  }
  loadSignatures();

  /* ---------- Signing ---------- */
  function setupSign(root) {
    var cv = $(".sign-pad", root), g = cv.getContext("2d"), drawing = false, last = null, inked = false;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    function size() {
      var r = cv.getBoundingClientRect();
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#2b1a0d";
    }
    requestAnimationFrame(size);
    function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; }
    cv.addEventListener("pointerdown", function (e) { drawing = true; last = pos(e); cv.setPointerCapture(e.pointerId); e.preventDefault(); });
    cv.addEventListener("pointermove", function (e) {
      if (!drawing) return;
      var p = pos(e), d = Math.hypot(p.x - last.x, p.y - last.y), v = d / Math.max(1, p.t - last.t);
      g.lineWidth = Math.max(1.4, 4.2 - v * 1.6); // faster strokes are thinner, like a real pen
      g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(p.x, p.y); g.stroke();
      last = p; inked = true;
    });
    ["pointerup", "pointercancel"].forEach(function (t) { cv.addEventListener(t, function () { drawing = false; }); });
    $(".sign-clear", root).addEventListener("click", function () { g.clearRect(0, 0, cv.width, cv.height); inked = false; });
    var form = $("form", root), status = $(".ks-status", root);
    if (KN.guestName) form.name.value = KN.guestName;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!inked) { status.textContent = KN.t("gbNeedSign"); return; }
      if (!sb) { status.textContent = KN.t("saveFailed"); return; }
      var btn = $("button[type=submit]", root); btn.disabled = true; status.textContent = KN.t("sending");
      cv.toBlob(function (blob) {
        var path = "signature/" + uid() + ".png";
        sb.storage.from(BUCKET).upload(path, blob, { contentType: "image/png" })
          .then(function (r) { if (r.error) throw r.error; return sb.from("keepsakes").insert({ kind: "signature", name: form.name.value.trim().slice(0, 80), path: path }); })
          .then(function (r) { if (r.error) throw r.error; status.textContent = KN.t("gbThanks"); loadSignatures(); setTimeout(KN.closeSheet, 1400); })
          .catch(function () { status.textContent = KN.t("saveFailed"); btn.disabled = false; });
      }, "image/png");
    });
  }

  /* ---------- Voice wishes ---------- */
  function setupVoice(root) {
    var rec = null, chunks = [], blob = null, timer = null, left = 15;
    var btn = $(".rec-btn", root), clock = $(".rec-clock", root), play = $(".rec-play", root);
    var form = $("form", root), status = $(".ks-status", root), send = $("button[type=submit]", root);
    if (KN.guestName) form.name.value = KN.guestName;
    function stop() { if (rec && rec.state !== "inactive") rec.stop(); clearInterval(timer); root.classList.remove("recording"); }
    btn.addEventListener("click", function () {
      if (rec && rec.state === "recording") return stop();
      if (!navigator.mediaDevices || !window.MediaRecorder) { status.textContent = KN.t("vwNoMic"); return; }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        chunks = []; blob = null; play.hidden = true; send.disabled = true;
        rec = new MediaRecorder(stream);
        rec.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          stream.getTracks().forEach(function (t) { t.stop(); });
          blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
          play.src = URL.createObjectURL(blob); play.hidden = false; send.disabled = false;
        };
        rec.start();
        root.classList.add("recording");
        left = 15; clock.textContent = "0:15";
        timer = setInterval(function () {
          left--; clock.textContent = "0:" + (left < 10 ? "0" : "") + left;
          if (left <= 0) stop();
        }, 1000);
      }, function () { status.textContent = KN.t("vwNoMic"); });
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!blob || !sb) return;
      send.disabled = true; status.textContent = KN.t("sending");
      var type = (blob.type || "audio/webm").split(";")[0];
      var ext = /mp4|m4a|aac/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : /mpeg/.test(type) ? "mp3" : "webm";
      var path = "voice/" + uid() + "." + ext;
      sb.storage.from(BUCKET).upload(path, blob, { contentType: type })
        .then(function (r) { if (r.error) throw r.error; return sb.from("keepsakes").insert({ kind: "voice", name: form.name.value.trim().slice(0, 80), path: path }); })
        .then(function (r) { if (r.error) throw r.error; status.textContent = KN.t("vwThanks"); setTimeout(KN.closeSheet, 1600); })
        .catch(function () { status.textContent = KN.t("saveFailed"); send.disabled = false; });
    });
  }

  document.addEventListener("kn:sheet", function (e) {
    if (e.detail.name === "sign") setupSign(e.detail.root);
    if (e.detail.name === "voice") setupVoice(e.detail.root);
  });
})();
