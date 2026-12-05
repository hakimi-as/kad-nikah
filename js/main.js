(function () {
  var C = window.CONFIG;
  var I18N = window.I18N;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var enc = encodeURIComponent;

  /* ---------- Language ---------- */
  var LANG_KEY = "kadnikah-lang";
  function pickLang() {
    var m = /[?&]lang=(en|ms)\b/.exec(location.search);
    if (m) return m[1];
    try {
      var saved = localStorage.getItem(LANG_KEY);
      if (saved === "en" || saved === "ms") return saved;
    } catch (e) { /* storage blocked */ }
    return C.defaultLang === "ms" ? "ms" : "en";
  }
  var lang = pickLang();

  // Config values may be plain strings or { en, ms }
  function tr(v) {
    if (v && typeof v === "object" && !Array.isArray(v)) return v[lang] || v.en || "";
    return v == null ? "" : v;
  }
  function t(key) { return I18N[lang][key] || I18N.en[key] || ""; }
  function fmt(s, vals) { return s.replace(/\{(\w+)\}/g, function (_, k) { return vals[k]; }); }
  var hasDB = !!(window.DB && DB.client);
  // The page scrolls inside #scroller (iOS quirks with the document, see index.html)…
  // except design v3, where the document itself scrolls so the browser's address bar and
  // toolbar can collapse and the garden gets the whole screen. Both look the same to the code.
  var V3 = document.documentElement.classList.contains("v3");
  var scroller = V3 ? docScroller() : document.getElementById("scroller");
  function docScroller() {
    var se = document.scrollingElement || document.documentElement;
    return {
      get scrollTop() { return window.pageYOffset; },
      set scrollTop(y) { window.scrollTo(0, y); },
      get scrollHeight() { return se.scrollHeight; },
      get clientHeight() { return window.innerHeight; },
      getBoundingClientRect: function () { return { top: 0, left: 0 }; },
      addEventListener: function (t, f, o) { window.addEventListener(t, f, o); },
      classList: document.documentElement.classList
    };
  }
  // Key moments are announced as events; js/wow.js reacts (sound, tilt, handwriting…)
  function emit(name, detail) { document.dispatchEvent(new CustomEvent(name, { detail: detail })); }

  var start = new Date(C.start);
  var end = new Date(C.end);
  // Add #preview-finale to the link to rehearse the countdown finale (reaches zero in 6 s)
  if (location.hash === "#preview-finale") {
    start = new Date(Date.now() + 6000);
    end = new Date(Date.now() + 3600e3);
  }
  var title = "Walimatul Urus " + C.groom + " & " + C.bride;
  var place = C.mapsQuery || C.venue + ", " + C.address;

  /* ---------- Links ---------- */
  function toUTC(d) { return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }

  var LINKS = {
    // Organizers can paste exact Google Maps / Waze links in /admin; otherwise search by place
    maps: C.mapsUrl || "https://www.google.com/maps/search/?api=1&query=" + enc(place),
    waze: C.wazeUrl || "https://waze.com/ul?q=" + enc(place) + "&navigate=yes",
    mapEmbed: "https://www.google.com/maps?q=" + enc(place) + "&output=embed",
    gcal: "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      "&text=" + enc(title) +
      "&dates=" + toUTC(start) + "/" + toUTC(end) +
      "&location=" + enc(C.venue + ", " + C.address),
    // A real file (not a data: link) so iPhone/Android open their own Calendar app
    ics: C.calendarFile
  };

  /* ---------- Fill content ---------- */
  function bind(root) {
    $$("[data-c]", root).forEach(function (n) { n.textContent = tr(C[n.dataset.c]); });
    $$("[data-t]", root).forEach(function (n) { n.textContent = t(n.dataset.t); });
    $$("[data-t-ph]", root).forEach(function (n) { n.placeholder = t(n.dataset.tPh); });
    $$("[data-t-aria]", root).forEach(function (n) { n.setAttribute("aria-label", t(n.dataset.tAria)); });
    $$("[data-href]", root).forEach(function (n) { n.href = LINKS[n.dataset.href]; });
    $$("[data-src]", root).forEach(function (n) { if (!n.src) n.src = LINKS[n.dataset.src]; });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function renderItinerary() {
    var tl = $("#itinerary");
    tl.innerHTML = "";
    C.itinerary.forEach(function (item) {
      var li = el("li");
      li.appendChild(el("div", "tl-time", tr(item.time)));
      var body = el("div");
      body.appendChild(el("div", "tl-title", tr(item.title)));
      if (item.note) body.appendChild(el("div", "tl-note", tr(item.note)));
      li.appendChild(body);
      tl.appendChild(li);
    });
  }

  var memories = []; // from Supabase; while empty, config placeholders show
  function renderGallery() {
    var gal = $("#gallery");
    var tilts = [-3, 2.5, -1.5, 3, -2.5];
    gal.innerHTML = "";
    var items = memories.length
      ? memories.map(function (m) {
          return { src: DB.publicUrl(m.thumb_path || m.path), full: DB.publicUrl(m.path), caption: m.caption || "" };
        })
      : C.gallery.map(function (g) { return { src: g.src, full: g.src, caption: tr(g.caption) }; });

    var lbList = [];
    items.forEach(function (g, i) {
      var card = el("figure", "polaroid");
      card.style.setProperty("--r", tilts[i % tilts.length] + "deg");
      var ph = el("div", "ph", g.src ? "" : t("photo") + " " + (i + 1));
      if (g.src) {
        var img = el("img");
        img.src = g.src;
        img.alt = g.caption;
        img.loading = "lazy";
        ph.appendChild(img);
        var idx = lbList.length;
        lbList.push({ thumb: g.src, full: g.full, caption: g.caption });
        card.classList.add("zoomable");
        card.addEventListener("click", function () { openLightbox(lbList, idx); });
      }
      card.appendChild(ph);
      if (g.caption) card.appendChild(el("p", "", g.caption));
      gal.appendChild(card);
    });

    // Position dots: one per photo, the current one stretched into a gold pill
    var dots = $("#galleryDots");
    dots.innerHTML = "";
    if (items.length > 1) items.forEach(function (_, i) { dots.appendChild(el("i", i ? "" : "on")); });
  }
  (function () {
    var gal = $("#gallery"), queued = false;
    gal.addEventListener("scroll", function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        var cards = gal.children, mid = gal.scrollLeft + gal.clientWidth / 2, best = 0, bestD = Infinity;
        for (var i = 0; i < cards.length; i++) {
          var d = Math.abs(cards[i].offsetLeft + cards[i].offsetWidth / 2 - mid);
          if (d < bestD) { bestD = d; best = i; }
        }
        $$("#galleryDots i").forEach(function (dot, i) { dot.classList.toggle("on", i === best); });
      });
    }, { passive: true });
  })();

  function renderAll() {
    document.documentElement.lang = lang;
    document.title = "Walimatul Urus · " + C.groom + " & " + C.bride;
    bind(document);
    renderItinerary();
    renderGallery();
    $$(".lang-toggle button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
    });
    document.documentElement.classList.add("booted"); // lets the opening screen fade in
    emit("kn:lang");
  }

  function setLang(next) {
    if (next === lang) return;
    lang = next;
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* storage blocked */ }
    // Live preview from /admin → Details: the organisers' unsaved draft is laid over the
  // settings and the page re-renders, without saving anything (see admin-details.js)
  window.addEventListener("message", function (e) {
    if (e.origin !== location.origin || !e.data || e.data.type !== "kn-preview") return;
    var d = e.data.data || {};
    for (var k in d) if (k !== "supabaseUrl" && k !== "supabaseKey") C[k] = d[k];
    renderAll();
  });
  renderAll();
    if (hasDB) renderSeeAll();
    if (!revealed && foilReady) paintFoil();
  }
  $$(".lang-toggle button").forEach(function (b) {
    b.addEventListener("click", function () { setLang(b.dataset.lang); });
  });

  renderAll();

  /* ---------- Scratch card ---------- */
  // Design v3 opens with a gate instead (js/v3.js), so the scratch card may be absent
  var card = $("#scratchCard");
  var canvas = $("#scratch");
  var ctx = canvas ? canvas.getContext("2d") : null;
  var cw = 0, ch = 0, dpr = 1, drawing = false, last = null;
  var revealed = false, foilReady = false;
  var REVEAL_AT = .3; // share of the arch that must be scratched

  // Coarse grid over the arch: tracks scratched area cheaply instead of reading pixels
  var CELL = 14, cols = 0, rows = 0, cells = null, cellsTotal = 0, cellsHit = 0;
  function resetGrid() {
    cols = Math.ceil(cw / CELL);
    rows = Math.ceil(ch / CELL);
    cells = new Uint8Array(cols * rows);
    cellsTotal = 0; cellsHit = 0;
    var r = cw / 2;
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var cx = (x + .5) * CELL, cy = (y + .5) * CELL;
        var inside = cy >= r || (cx - r) * (cx - r) + (cy - r) * (cy - r) <= r * r;
        if (inside) cellsTotal++;
        else cells[y * cols + x] = 2; // outside the arch curve: ignore
      }
    }
  }
  function markAt(p) {
    var rad = brush() / 2;
    var x0 = Math.max(0, Math.floor((p.x - rad) / CELL)), x1 = Math.min(cols - 1, Math.floor((p.x + rad) / CELL));
    var y0 = Math.max(0, Math.floor((p.y - rad) / CELL)), y1 = Math.min(rows - 1, Math.floor((p.y + rad) / CELL));
    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        var i = y * cols + x;
        if (cells[i] !== 0) continue;
        var dx = (x + .5) * CELL - p.x, dy = (y + .5) * CELL - p.y;
        if (dx * dx + dy * dy <= rad * rad) { cells[i] = 1; cellsHit++; }
      }
    }
  }

  function paintFoil() {
    var r = card.getBoundingClientRect();
    cw = r.width; ch = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";

    var g = ctx.createLinearGradient(0, 0, cw, ch);
    g.addColorStop(0, "#a8823f");
    g.addColorStop(.3, "#e9d49c");
    g.addColorStop(.5, "#c9a45c");
    g.addColorStop(.72, "#f3e2b3");
    g.addColorStop(1, "#a8823f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);

    // Diamond lattice
    ctx.strokeStyle = "rgba(110, 80, 25, .16)";
    ctx.lineWidth = 1;
    for (var k = -ch; k < cw + ch; k += 22) {
      ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + ch, ch); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k - ch, ch); ctx.stroke();
    }
    // Sparkle
    for (var i = 0; i < (cw * ch) / 50; i++) {
      ctx.fillStyle = "rgba(255,255,255," + (Math.random() * .35).toFixed(2) + ")";
      ctx.fillRect(Math.random() * cw, Math.random() * ch, 1, 1);
    }
    // Monogram + label
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(90, 64, 18, .55)";
    ctx.font = Math.round(cw * .26) + "px 'Great Vibes', cursive";
    ctx.fillText(C.groom.charAt(0) + " & " + C.bride.charAt(0), cw / 2, ch * .46);
    ctx.fillStyle = "rgba(70, 50, 14, .75)";
    ctx.font = "600 11px Montserrat, sans-serif";
    ctx.fillText(t("scratchFoil"), cw / 2, ch * .64);

    canvas.style.background = "none";
    foilReady = true;
    resetGrid();
  }

  function pos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function brush() { return Math.max(52, cw * .22); }

  function scratchLine(a, b) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineWidth = brush();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    // Mark the grid along the stroke
    var dist = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
    var steps = Math.max(1, Math.ceil(dist / (brush() / 4)));
    for (var s = 1; s <= steps; s++) {
      markAt({ x: a.x + (b.x - a.x) * s / steps, y: a.y + (b.y - a.y) * s / steps });
    }
  }
  function scratchDot(p) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(p.x, p.y, brush() / 2, 0, Math.PI * 2);
    ctx.fill();
    markAt(p);
  }

  function check() {
    if (!revealed && cellsTotal && cellsHit / cellsTotal >= REVEAL_AT) reveal();
  }

  if (canvas) {
  canvas.addEventListener("pointerdown", function (e) {
    if (!foilReady) return;
    drawing = true;
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    last = pos(e);
    scratchDot(last);
    check();
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drawing) return;
    var p = pos(e);
    scratchLine(last, p);
    emit("kn:scratch", Math.hypot(p.x - last.x, p.y - last.y));
    last = p;
    check();
  });
  ["pointerup", "pointercancel"].forEach(function (type) {
    canvas.addEventListener(type, function () { drawing = false; check(); });
  });
  }

  function reveal() {
    if (revealed) return;
    revealed = true;
    canvas.classList.add("cleared");
    setTimeout(function () { canvas.remove(); }, 900);
    $("#scratchHint").hidden = true;
    $("#skipBtn").hidden = true;
    $("#openBtn").hidden = false; // tap to go now; otherwise it opens by itself
    confetti();
    emit("kn:reveal");
    if (navigator.vibrate) navigator.vibrate(40);
    setTimeout(openInvitation, 1600);
  }

  var lastWidth = 0;
  function setupFoil() {
    lastWidth = card.getBoundingClientRect().width;
    paintFoil();
  }
  if (card) {
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(setupFoil);
    else if (document.readyState === "complete") setupFoil(); // started late by boot.js
    else window.addEventListener("load", setupFoil);
    window.addEventListener("resize", function () {
      var w = card.getBoundingClientRect().width;
      if (!revealed && Math.abs(w - lastWidth) > 1) setupFoil();
    });
    $("#skipBtn").addEventListener("click", reveal);
  }

  /* ---------- Confetti ---------- */
  function confetti() {
    var box = $("#confetti");
    var colors = ["#c9a45c", "#e8d39f", "#f8f2e4", "#16503f", "#ffffff"];
    for (var i = 0; i < 90; i++) {
      var p = el("i");
      p.style.left = Math.random() * 100 + "%";
      p.style.background = colors[i % colors.length];
      p.style.setProperty("--x", (Math.random() * 160 - 80) + "px");
      p.style.setProperty("--rot", (Math.random() * 900 - 450) + "deg");
      p.style.setProperty("--d", (2.4 + Math.random() * 1.8) + "s");
      p.style.setProperty("--delay", (Math.random() * .5) + "s");
      if (i % 3 === 0) { p.style.width = "7px"; p.style.height = "7px"; p.style.transform = "rotate(45deg)"; }
      box.appendChild(p);
    }
    setTimeout(function () { box.innerHTML = ""; }, 5000);
  }

  /* ---------- Falling petals (gentle, continuous) ---------- */
  (function () {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var layer = el("div", "petals");
    layer.setAttribute("aria-hidden", "true");
    // Fewer, smaller, slower petals, mostly along the edges so they don't drift over text
    for (var i = 0; i < 8; i++) {
      var p = el("i");
      var edge = i % 4 === 3 ? 30 + Math.random() * 40 : (i % 2 ? 82 : 0) + Math.random() * 18;
      p.style.left = edge + "%";
      p.style.setProperty("--s", (7 + Math.random() * 5) + "px");
      p.style.setProperty("--d", (16 + Math.random() * 10) + "s");
      p.style.setProperty("--delay", (-Math.random() * 20) + "s"); // start mid-fall, already spread out
      p.style.setProperty("--dx", (Math.random() * 120 - 60) + "px");
      p.style.setProperty("--rot", (Math.random() * 540 - 270) + "deg");
      layer.appendChild(p);
    }
    document.body.appendChild(layer);
  })();

  /* ---------- Open invitation ---------- */
  var audio = $("#bgm");
  var player = $("#musicPlayer");
  var mpName = $("#mpName");

  // Songs from /admin (C.playlist: [{url, name}]); older single-song setting as fallback
  function songName(url) {
    var file = decodeURIComponent((url.split("/").pop() || "").split("?")[0]);
    return file.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
  }
  var tracks = (C.playlist || []).map(function (s) {
    return typeof s === "string" ? { url: s, name: "" } : s;
  }).filter(function (s) { return s && s.url; });
  if (!tracks.length && C.music) tracks = [{ url: C.music, name: "" }];
  audio.loop = tracks.length === 1;
  $("#mpNext").hidden = tracks.length < 2;

  // Shuffle bag: every song plays once before any repeats, never the same twice in a row
  var bag = [], current = null, failures = 0;
  function nextTrack() {
    if (!bag.length) {
      bag = tracks.slice();
      for (var i = bag.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1)), tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
      }
      if (bag.length > 1 && bag[bag.length - 1] === current) bag.unshift(bag.pop());
    }
    current = bag.pop();
    return current;
  }

  function showSongName() {
    mpName.textContent = current.name || songName(current.url);
    mpName.classList.remove("marquee");
    // No usable width while hidden or collapsed; measured again when the pill opens
    if (player.hidden || player.classList.contains("collapsed")) return;
    // Reading the widths forces layout, so this is accurate straight away
    var overflow = mpName.scrollWidth - mpName.parentNode.clientWidth;
    if (overflow > 2) {
      mpName.style.setProperty("--shift", -overflow + "px");
      mpName.classList.add("marquee");
    }
  }
  // Expanded / collapsed (just the spinning record). Auto-collapses after a while.
  var collapseTimer = null;
  function setCollapsed(c) {
    player.classList.toggle("collapsed", c);
    syncLabel();
    if (!c) setTimeout(showSongName, 470); // re-measure the title once the pill has opened
  }
  function openFor(ms) {
    clearTimeout(collapseTimer);
    if (player.classList.contains("collapsed")) setCollapsed(false);
    collapseTimer = setTimeout(function () { setCollapsed(true); }, ms);
  }

  function startTrack() {
    audio.src = nextTrack().url;
    showSongName();
    if (!player.hidden) openFor(4500); // peek at the new song's title
    var p = audio.play();
    // Rejections are expected (autoplay blocked, or the song changed before it started);
    // genuinely broken files are handled by the "error" listener below
    if (p && p.catch) p.catch(function () {});
  }
  function playMusic() {
    if (!tracks.length) return;
    if (!audio.src) startTrack();
    else audio.play();
  }

  // Keep the pill in sync with the real playback state (also covers lock-screen controls)
  function syncLabel() {
    var label = player.classList.contains("collapsed") ? "showPlayer" : audio.paused ? "playMusic" : "pauseMusic";
    $("#mpToggle").setAttribute("aria-label", t(label));
  }
  function syncPlaying() {
    var playing = !audio.paused;
    if (playing) {
      failures = 0;
      // First appearance: show expanded, measure the name, then tuck away
      if (player.hidden) { player.hidden = false; showSongName(); openFor(5000); }
    }
    player.classList.toggle("playing", playing);
    syncLabel();
  }
  audio.addEventListener("play", syncPlaying);
  audio.addEventListener("pause", syncPlaying);
  audio.addEventListener("ended", function () { if (tracks.length > 1) startTrack(); });
  // A song that can't load: move on to the next (at most once round the list)
  audio.addEventListener("error", function () {
    if (tracks.length > 1 && ++failures < tracks.length) startTrack();
  });

  $("#mpToggle").addEventListener("click", function () {
    // Collapsed: the record just opens the player
    if (player.classList.contains("collapsed")) { openFor(6000); return; }
    if (audio.paused) audio.play(); else audio.pause();
    openFor(6000);
  });
  $("#mpNext").addEventListener("click", function () { failures = 0; startTrack(); openFor(6000); });
  $("#mpCollapse").addEventListener("click", function () {
    clearTimeout(collapseTimer);
    setCollapsed(true);
  });

  /* ---------- Opening envelope (before the scratch card) ---------- */
  function buzz(pattern) {
    // Android only; iOS browsers don't let websites vibrate
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* not allowed */ }
  }
  // Personal link can also say how many seats are reserved: …&seats=2
  var guestSeats = (function () { var m = /[?&]seats=(\d{1,2})/.exec(location.search); return m ? Math.max(1, Math.min(20, +m[1])) : 0; })();
  // Personal link: …/?to=Pak%20Ali shows "Specially for Pak Ali" and prefills the RSVP name
  var guestName = (function () {
    var m = /[?&]to=([^&#]*)/.exec(location.search);
    if (!m) return "";
    try { return decodeURIComponent(m[1].replace(/\+/g, " ")).trim().slice(0, 80); } catch (e) { return ""; }
  })();
  var envelope = $("#envelope");
  if (guestName && $("#envGuest")) { $("#envGuest").textContent = guestName; $("#envTo").hidden = false; }
  if (envelope) $("#sealMono").textContent = C.groom.charAt(0) + "&" + C.bride.charAt(0);
  if (envelope) $("#envSeal").addEventListener("click", function () {
    envelope.classList.add("opening");
    buzz([18, 40, 18]);
    emit("kn:seal"); // first, while still inside the tap: sound + motion permission need it
    playMusic(); // a tap is needed to start audio on phones; the seal is that tap
    // Timing: flowers glide aside (0–0.7s) → flap lifts (0.5–1.3s) → card slides out (1.1–2.1s)
    setTimeout(function () { envelope.classList.add("flap-back"); }, 900); // flap swings behind the card
    setTimeout(function () { envelope.classList.add("gone"); }, 2200);
    setTimeout(function () { envelope.remove(); }, 3100);
  });

  // Runs once: after the scratch reveal (automatically) or the "Open Invitation" button
  var opened = false;
  function openInvitation() {
    if (opened) return;
    opened = true;
    var gate = $("#gate");
    scroller.scrollTop = 0;
    document.body.classList.remove("locked");
    $("#nav").hidden = false;
    playMusic(); // no-op if it's already playing from the seal tap
    if (!player.hidden) openFor(5000); // show the song title once the invitation is visible
    if (gate) {
      gate.classList.add("gone");
      setTimeout(function () { gate.remove(); }, 1100);
    }
    if (isWeddingDay()) setTimeout(confetti, 1200); // the big day!
    emit("kn:open");
  }
  if ($("#openBtn")) $("#openBtn").addEventListener("click", openInvitation);

  // For js/v3.js (design v3 drives its own opening gate and story scenes)
  window.KN = {
    scroller: scroller,
    open: openInvitation,
    playMusic: playMusic,
    emit: emit,
    buzz: buzz,
    guestName: guestName,
    guestSeats: guestSeats,
    showWish: function (i) { wishIdx = i; showWish(i); restartWishTimer(); },
    lang: function () { return lang; },
    tr: tr,
    t: t,
    openSheet: function (name) { openSheet(name); },
    closeSheet: function () { closeSheet(); },
    hasDB: hasDB,
    // wedding-day mode (add #preview-day to the link to rehearse it)
    isWeddingDay: function () { return /preview-day/.test(location.hash) || isWeddingDay(); },
    // after the wedding (add #preview-thanks to the link to rehearse it)
    isOver: function () { return /preview-thanks/.test(location.hash) || new Date() >= end; }
  };

  /* ---------- Countdown ---------- */
  var cd = { d: $("#cdD"), h: $("#cdH"), m: $("#cdM"), s: $("#cdS") };
  function pad(n) { return n < 10 ? "0" + n : String(n); }
  // Calendar day in Malaysia (UTC+8), e.g. "2027-03-13"
  function dayMY(d) { return new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 10); }
  var lastTickWasCounting = false; // true once we've shown a live countdown (for the finale)
  function isWeddingDay() { var now = new Date(); return dayMY(now) === dayMY(start) && now < end; }

  // Countdown that changes with the moment: "7 days to go" → "Tomorrow!" → "Today!" → happening now → thank you
  function tick() {
    var now = new Date(), ms = start - now;
    var box = $("#countdown"), note = $("#cdNote"), today = $("#cdToday");
    if (now >= end) {
      box.classList.remove("today");
      box.classList.add("over");
      note.hidden = true;
      today.hidden = true;
      clearInterval(timer);
      return;
    }
    if (ms <= 0) {
      $("#cdTodaySub").textContent = t("todayNow");
      note.hidden = true;
      if (box.classList.contains("today") || box.classList.contains("finale")) return;
      // Watching it hit zero: the tiles flip away like paper, then the greeting appears.
      // Opening the invitation later the same day: the greeting shows straight away.
      var live = lastTickWasCounting;
      box.classList.add(live ? "finale" : "today");
      setTimeout(function () {
        box.classList.add("today");
        today.hidden = false;
        emit("kn:finale");
      }, live ? 1300 : 0);
      return;
    }
    lastTickWasCounting = true;
    var s = Math.floor(ms / 1000);
    cd.d.textContent = Math.floor(s / 86400);
    cd.h.textContent = pad(Math.floor((s % 86400) / 3600));
    cd.m.textContent = pad(Math.floor((s % 3600) / 60));
    cd.s.textContent = pad(s % 60);

    var tomorrow = new Date(now.getTime() + 86400e3);
    var daysLeft = Math.ceil(ms / 86400e3);
    var msg = dayMY(now) === dayMY(start) ? t("todayBefore")
      : dayMY(tomorrow) === dayMY(start) ? t("tomorrow")
      : daysLeft <= 7 ? fmt(t("daysToGo"), { n: daysLeft })
      : "";
    note.textContent = msg;
    note.hidden = !msg;
  }
  var timer = setInterval(tick, 1000);
  tick();

  // After typing, iOS can leave the document shifted where the keyboard was. The
  // document should never be scrolled here (only #scroller is), so reset it to 0.
  if (!V3) document.addEventListener("focusout", function () {
    setTimeout(function () {
      var a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; // moved to another field
      if (window.pageYOffset !== 0 || window.pageXOffset !== 0) window.scrollTo(0, 0);
    }, 100);
  });

  /* ---------- Floating controls ---------- */
  // Hide bar + music button while scrolling down; language switch only near the top.
  // This also sidesteps the iOS bug where bottom:0 bars float when the browser
  // toolbar collapses: the toolbar only collapses while scrolling down, when the bar is hidden.
  // Hides after ~10px down (before the toolbar has collapsed); shows after ~30px up,
  // and overscroll bounce is ignored, so momentum can't make it flicker.
  var lastY = scroller.scrollTop;
  var travel = 0;
  var tucked = false;
  function setTucked(v) {
    if (v === tucked) return;
    tucked = v;
    document.body.classList.toggle("scrolling-down", v);
  }
  scroller.addEventListener("scroll", function () {
    var max = scroller.scrollHeight - scroller.clientHeight;
    var y = Math.min(Math.max(scroller.scrollTop, 0), max); // ignore overscroll bounce
    var dy = y - lastY;
    lastY = y;
    document.body.classList.toggle("past-top", y > 80);

    if (y <= 0) { travel = 0; setTucked(false); return; }
    if (y > max - 30) return; // end-of-page bounce zone: leave the bar as it is
    if (dy === 0) return;
    if ((dy > 0) !== (travel > 0)) travel = 0; // direction changed: start counting again
    travel += dy;
    if (travel > 10) setTucked(true);
    else if (travel < -30) setTucked(false);
  }, { passive: true });

  /* ---------- Scroll reveal ---------- */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { threshold: .15 });
    $$(".reveal").forEach(function (n) { io.observe(n); });
  } else {
    $$(".reveal").forEach(function (n) { n.classList.add("in"); });
  }

  /* ---------- Bottom sheets ---------- */
  var sheet = $("#sheet");
  var sheetBody = $("#sheetBody");
  var lastFocus = null;

  var setup = {
    rsvp: function (root) {
      var form = $("#rsvpForm", root);
      var pax = $("#paxField", root);
      $$("input[name=hadir]", root).forEach(function (r) {
        r.addEventListener("change", function () { pax.hidden = form.hadir.value !== "yes"; });
      });
      // Guests per RSVP: 1 … the maximum organizers set in /admin
      var maxPax = Math.max(1, Math.min(20, parseInt(C.rsvpMaxPax, 10) || 6));
      if (guestSeats) maxPax = Math.min(maxPax, guestSeats); // personal link: "Reserved for 2"
      for (var n = 1; n <= maxPax; n++) {
        var opt = el("option", "", String(n));
        if (n === Math.min(2, maxPax)) opt.selected = true;
        form.pax.appendChild(opt);
      }

      if (guestName && !form.nama.value) form.nama.value = guestName;

      var submit = $("button[type=submit]", form);
      if (hasDB) submit.dataset.t = "sendRsvp";
      submit.textContent = t(submit.dataset.t);

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var errorEl = $("#rsvpError", root);
        var nama = form.nama.value.trim();
        errorEl.textContent = t("nameError");
        errorEl.hidden = !!nama;
        if (!nama) { form.nama.focus(); return; }

        var yes = form.hadir.value === "yes";
        var pax = yes ? Number(form.pax.value) : 0;
        var ucapan = form.ucapan.value.trim();
        var lines = [
          t("waGreeting") + " " + title,
          "",
          t("waName") + ": " + nama,
          t("waAttendance") + ": " + (yes ? t("attending") + " (" + pax + " " + t("waPeople") + ")" : t("notAttending"))
        ];
        if (ucapan) lines.push(t("waWishes") + ": " + ucapan);
        var waUrl = C.rsvpWhatsApp ? "https://wa.me/" + C.rsvpWhatsApp + "?text=" + enc(lines.join("\n")) : "";

        if (!hasDB) { if (waUrl) window.location.href = waUrl; return; }

        submit.disabled = true;
        submit.textContent = t("sending");
        DB.client.from("rsvps")
          .insert({ name: nama, attending: yes, pax: pax, wishes: ucapan || null, lang: lang })
          .then(function (res) {
            if (res.error) throw res.error;
            try { localStorage.setItem("kadnikah-rsvp", "1"); } catch (err) { /* storage blocked */ }
            // A wish also goes to the wishes wall (shown once an organizer approves it)
            if (ucapan) DB.client.from("wishes").insert({ name: nama, message: ucapan }).then(function () {}, function () {});
            showRsvpDone(waUrl);
          })
          .catch(function (err) {
            console.error(err);
            submit.disabled = false;
            submit.textContent = t("sendRsvp");
            // Don't lose the RSVP: fall back to WhatsApp
            if (waUrl) { window.location.href = waUrl; return; }
            errorEl.textContent = t("saveFailed");
            errorEl.hidden = false;
          });
      });
    },
    upload: function (root) {
      var form = $("#uploadForm", root);
      var pickLabel = $(".file-pick span", root);
      var status = $("#uploadStatus", root);
      var submit = $("button[type=submit]", form);

      var picker = DB.makePicker($("input[type=file]", root), $("#pickPreview", root), {
        max: 20,
        removeLabel: t("remove"),
        onChange: function (n) {
          pickLabel.textContent = n ? t("addMore") : t("choosePhotos");
          submit.textContent = n ? fmt(t("uploadN"), { n: n }) : t("upload");
          status.textContent = n ? fmt(t("nSelected"), { n: n }) : "";
        }
      });

      form.addEventListener("submit", async function (e) {
        e.preventDefault();
        var files = picker.files();
        if (!files.length) { status.textContent = t("noFiles"); return; }
        submit.disabled = true;
        picker.setBusy(true);
        var uploader = form.uploader.value.trim() || null;
        var ok = 0, failed = 0;
        for (var i = 0; i < files.length; i++) {
          status.textContent = fmt(t("uploading"), { i: i + 1, n: files.length });
          picker.mark(i, "uploading");
          try {
            await DB.uploadPhoto(files[i], "guest", { uploader: uploader });
            picker.mark(i, "done");
            ok++;
          } catch (err) {
            console.error(err);
            picker.mark(i, "failed");
            failed++;
          }
        }
        picker.setBusy(false);
        submit.disabled = false;
        if (ok) {
          if (failed) picker.dropDone(); else picker.clear();
          loadGuestPhotos();
          confetti();
          buzz(30);
        }
        status.textContent = (ok ? fmt(t("uploadDone"), { n: ok }) : "") +
          (failed ? " " + fmt(t("uploadFailed"), { n: failed }) : "");
      });
    },
    hubungi: function (root) {
      var list = $("#contactList", root);
      C.contacts.forEach(function (c) {
        var li = el("li");
        var who = el("div", "who", c.name);
        who.appendChild(el("small", "", tr(c.role)));
        var wa = el("a", "btn btn-dark", "WhatsApp");
        wa.href = "https://wa.me/" + c.phone;
        wa.target = "_blank";
        wa.rel = "noopener";
        var call = el("a", "btn btn-outline", t("call"));
        call.href = "tel:+" + c.phone;
        li.appendChild(who);
        li.appendChild(wa);
        li.appendChild(call);
        list.appendChild(li);
      });
    }
  };

  function openSheet(name) {
    var tpl = $("#tpl-" + name);
    if (!tpl) return;
    sheetBody.innerHTML = "";
    sheetBody.appendChild(tpl.content.cloneNode(true));
    bind(sheetBody);
    if (setup[name]) setup[name](sheetBody);
    emit("kn:sheet", { name: name, root: sheetBody }); // other scripts' sheets (js/keepsake.js)
    lastFocus = document.activeElement;
    sheet.hidden = false;
    document.body.classList.add("sheet-open");
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { sheet.classList.add("open"); });
    });
    $(".sheet-close", sheet).focus({ preventScroll: true });
  }
  // Page scroll stays locked while an overlay (sheet, lightbox) is open
  function syncScrollLock() {
    var locked = sheet.classList.contains("open") || !lightbox.hidden;
    document.body.classList.toggle("sheet-open", locked);
  }

  function closeSheet() {
    sheet.classList.remove("open");
    syncScrollLock();
    setTimeout(function () { sheet.hidden = true; sheetBody.innerHTML = ""; }, 400);
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }

  function showRsvpDone(waUrl) {
    sheetBody.innerHTML = "";
    sheetBody.appendChild($("#tpl-rsvp-done").content.cloneNode(true));
    bind(sheetBody);
    var wa = $("#rsvpWaBtn", sheetBody);
    if (waUrl) { wa.href = waUrl; wa.hidden = false; }
    $("#rsvpAgain", sheetBody).addEventListener("click", function () { openSheet("rsvp"); });
    confetti();
    buzz([20, 60, 20]);
  }

  $$("[data-open]").forEach(function (b) {
    b.addEventListener("click", function () { openSheet(b.dataset.open); });
  });
  $$("[data-close]", sheet).forEach(function (b) { b.addEventListener("click", closeSheet); });

  /* ---------- Lightbox: items are { thumb, full, caption } ---------- */
  var lightbox = $("#lightbox");
  var lbImg = $(".lb-print img", lightbox);
  var lbItems = [];
  var lbIndex = 0;

  function showLightboxItem() {
    var it = lbItems[lbIndex];
    // Thumbnail first (already cached, instant), then swap in the full-size photo
    lbImg.src = it.thumb || it.full;
    if (it.thumb && it.thumb !== it.full) {
      var pre = new Image();
      pre.onload = function () { if (lbItems[lbIndex] === it) lbImg.src = it.full; };
      pre.src = it.full;
    }
    $(".lb-cap", lightbox).textContent = it.caption || "";
    var many = lbItems.length > 1;
    $(".lb-count", lightbox).textContent = many ? (lbIndex + 1) + " / " + lbItems.length : "";
    $(".lb-prev", lightbox).hidden = !many;
    $(".lb-next", lightbox).hidden = !many;
  }
  function openLightbox(items, index) {
    lbItems = items;
    lbIndex = index || 0;
    showLightboxItem();
    lightbox.hidden = false;
    syncScrollLock();
  }
  function stepLightbox(dir) {
    if (lbItems.length < 2) return;
    lbIndex = (lbIndex + dir + lbItems.length) % lbItems.length;
    showLightboxItem();
  }
  function closeLightbox() {
    lightbox.hidden = true;
    lbImg.removeAttribute("src");
    syncScrollLock();
  }

  $(".lb-close", lightbox).addEventListener("click", closeLightbox);
  $(".lb-prev", lightbox).addEventListener("click", function () { stepLightbox(-1); });
  $(".lb-next", lightbox).addEventListener("click", function () { stepLightbox(1); });
  // Tap outside the photo closes
  lightbox.addEventListener("click", function (e) {
    if (e.target === lightbox || e.target.classList.contains("lb-stage")) closeLightbox();
  });
  // Swipe between photos
  var touchX = null, touchY = null;
  lightbox.addEventListener("touchstart", function (e) {
    touchX = e.touches[0].clientX;
    touchY = e.touches[0].clientY;
  }, { passive: true });
  lightbox.addEventListener("touchend", function (e) {
    if (touchX === null) return;
    var dx = e.changedTouches[0].clientX - touchX;
    var dy = e.changedTouches[0].clientY - touchY;
    touchX = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) stepLightbox(dx < 0 ? 1 : -1);
  });

  document.addEventListener("keydown", function (e) {
    if (!lightbox.hidden && e.key === "ArrowLeft") return stepLightbox(-1);
    if (!lightbox.hidden && e.key === "ArrowRight") return stepLightbox(1);
    if (e.key !== "Escape") return;
    if (!lightbox.hidden) closeLightbox();
    else if (sheet.classList.contains("open")) closeSheet();
    else if (!photosView.hidden) closePhotos(false);
  });

  /* ---------- Photos from Supabase ---------- */
  function lightboxItem(p) {
    return {
      thumb: DB.publicUrl(p.thumb_path || p.path),
      full: DB.publicUrl(p.path),
      caption: p.uploader ? fmt(t("sharedBy"), { name: p.uploader }) : ""
    };
  }
  function guestTile(p, onOpen) {
    var tile = el("button", "guest-tile");
    tile.type = "button";
    var img = el("img");
    img.src = DB.publicUrl(p.thumb_path || p.path);
    img.alt = p.uploader || "";
    img.loading = "lazy";
    tile.appendChild(img);
    if (p.uploader) tile.appendChild(el("span", "", p.uploader));
    tile.addEventListener("click", onOpen);
    return tile;
  }

  // Invitation page: the latest photos as a fanned stack of prints
  var guestCount = 0;
  function renderSeeAll() {
    var link = $("#seeAll");
    link.hidden = !guestCount;
    link.textContent = fmt(t("viewAllN"), { n: guestCount });
  }
  function loadGuestStrip() {
    Promise.all([DB.listPhotos("guest", 5), DB.countPhotos("guest")]).then(function (res) {
      var rows = res[0];
      guestCount = res[1];
      var stack = $("#guestStack");
      stack.innerHTML = "";
      stack.classList.remove("fanned");
      // Fan layout per position, 0 = newest (front, centre)
      var FAN = [
        { x: 0, y: 0, r: -2 },
        { x: -82, y: 12, r: -10 },
        { x: 80, y: 8, r: 9 },
        { x: -44, y: -10, r: 4 },
        { x: 46, y: -8, r: -6 }
      ];
      // Oldest of the five at the back, newest on top
      rows.slice().reverse().forEach(function (p, i, all) {
        var pos = all.length - 1 - i;
        var card = el("figure", "print");
        card.style.setProperty("--i", String(pos));
        card.style.setProperty("--x", FAN[pos].x + "px");
        card.style.setProperty("--y", FAN[pos].y + "px");
        card.style.setProperty("--r", FAN[pos].r + "deg");
        var img = el("img");
        img.src = DB.publicUrl(p.thumb_path || p.path);
        img.alt = "";
        img.loading = "lazy";
        card.appendChild(img);
        if (p.uploader) card.appendChild(el("figcaption", "", p.uploader));
        stack.appendChild(card);
      });
      stack.hidden = rows.length === 0;
      $("#guestEmpty").hidden = rows.length > 0;
      renderSeeAll();
      // Fan out when it scrolls into view
      if ("IntersectionObserver" in window) {
        var fanIO = new IntersectionObserver(function (entries) {
          if (entries[0].isIntersecting) { stack.classList.add("fanned"); fanIO.disconnect(); }
        }, { threshold: .4 });
        fanIO.observe(stack);
      } else {
        stack.classList.add("fanned");
      }
    }).catch(function (e) { console.error(e); });
  }

  // Full-screen photo page, loaded a page at a time
  var PAGE = 60;
  var photosView = $("#photosView");
  var pvGrid = $("#pvGrid");
  var pvMore = $("#pvMore");
  var pvCount = 0;
  var pvLoading = false;
  var pvItems = []; // shared with the lightbox, so swiping reaches newly loaded pages too

  function loadPhotoPage(reset) {
    if (pvLoading) return;
    if (reset) { pvGrid.innerHTML = ""; pvCount = 0; pvItems = []; }
    pvLoading = true;
    pvMore.disabled = true;
    DB.listPhotos("guest", PAGE, pvCount).then(function (rows) {
      var items = pvItems;
      rows.forEach(function (p) {
        var idx = items.length;
        items.push(lightboxItem(p));
        pvGrid.appendChild(guestTile(p, function () { openLightbox(items, idx); }));
      });
      pvCount += rows.length;
      pvMore.hidden = rows.length < PAGE;
      $("#pvEmpty").hidden = pvCount > 0;
    }).catch(function (e) { console.error(e); })
      .then(function () { pvLoading = false; pvMore.disabled = false; });
  }
  // The photo page swaps in as the normal page (not a fixed overlay, which iOS
  // misplaces under its toolbar), and joins browser history so Back returns.
  var savedY = 0;
  function openPhotos(fromHistory) {
    if (!photosView.hidden) return;
    savedY = scroller.scrollTop;
    document.body.classList.add("photos-mode");
    photosView.hidden = false;
    scroller.scrollTop = 0;
    loadPhotoPage(true);
    if (!fromHistory) history.pushState({ kadnikahPhotos: true }, "", "#photos");
  }
  function closePhotos(fromHistory) {
    if (photosView.hidden) return;
    // Our own entry is on top: go back, and popstate finishes the close
    if (!fromHistory && history.state && history.state.kadnikahPhotos) { history.back(); return; }
    photosView.hidden = true;
    document.body.classList.remove("photos-mode");
    scroller.scrollTop = savedY;
  }
  window.addEventListener("popstate", function () {
    if (history.state && history.state.kadnikahPhotos) openPhotos(true);
    else closePhotos(true);
  });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  // A reload on #photos starts from the invitation
  if (location.hash === "#photos") history.replaceState(null, "", location.pathname + location.search);

  function loadGuestPhotos() {
    loadGuestStrip();
    if (!photosView.hidden) loadPhotoPage(true);
  }
  $$("[data-photos]").forEach(function (b) { b.addEventListener("click", function () { openPhotos(false); }); });
  $("#pvClose").addEventListener("click", function () { closePhotos(false); });
  pvMore.addEventListener("click", function () { loadPhotoPage(false); });

  /* ---------- Parallax: florals drift at their own depth while scrolling ---------- */
  var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var depthEls = $$("[data-depth]");
  // Layout position inside the scroller (unaffected by the `translate` we set)
  function offsetIn(node) {
    var y = 0;
    while (node && node !== scroller) { y += node.offsetTop; node = node.offsetParent; }
    return y;
  }
  var parallaxQueued = false;
  function parallax() {
    parallaxQueued = false;
    var mid = scroller.scrollTop + scroller.clientHeight / 2;
    depthEls.forEach(function (node) {
      if (!node.offsetParent) return; // hidden section
      var dist = offsetIn(node) + node.offsetHeight / 2 - mid;
      var y = Math.max(-70, Math.min(70, -dist * parseFloat(node.dataset.depth)));
      node.style.translate = "0 " + y.toFixed(1) + "px";
    });
  }
  if (!reduceMotion) {
    scroller.addEventListener("scroll", function () {
      if (!parallaxQueued) { parallaxQueued = true; requestAnimationFrame(parallax); }
    }, { passive: true });
    parallax();
  }

  /* ---------- Wishes wall ---------- */
  var wishes = [], wishIdx = 0, wishTimer = null;
  function showWish(i) {
    var card = $("#wishCard");
    card.classList.add("out");
    setTimeout(function () {
      var w = wishes[i];
      $("#wishText").textContent = w ? w.message : t("wishesEmpty");
      $("#wishName").textContent = w ? w.name : "";
      $("#wishDots").textContent = wishes.length > 1 ? (i + 1) + " / " + wishes.length : "";
      card.classList.remove("out");
    }, 320);
  }
  function stepWish(dir) {
    if (wishes.length < 2) return;
    wishIdx = (wishIdx + dir + wishes.length) % wishes.length;
    showWish(wishIdx);
    restartWishTimer();
  }
  function restartWishTimer() {
    clearInterval(wishTimer);
    if (wishes.length > 1) wishTimer = setInterval(function () { stepWish(1); }, 6500);
  }
  function loadWishes() {
    DB.client.from("wishes").select("name,message").eq("approved", true)
      .order("created_at", { ascending: false }).limit(60)
      .then(function (res) {
        if (res.error) return; // wishes.sql not run yet: keep the section hidden
        wishes = res.data || [];
        $("#wishesSection").hidden = false;
        wishIdx = 0;
        showWish(0);
        restartWishTimer();
        window.__knWishes = wishes;
        emit("kn:wishes", wishes); // design v3 turns them into lanterns
      }, function () {});
  }
  (function () {
    var stage = $("#wishStage"), sx = null;
    stage.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener("touchend", function (e) {
      if (sx === null) return;
      var dx = e.changedTouches[0].clientX - sx;
      sx = null;
      if (Math.abs(dx) > 40) stepWish(dx < 0 ? 1 : -1);
    });
  })();

  if (hasDB) {
    $("#guestSection").hidden = false;
    $("#navPhotos").hidden = false;
    DB.listPhotos("memory")
      .then(function (rows) { memories = rows; renderGallery(); })
      .catch(function (e) { console.error(e); });
    loadGuestPhotos();
    loadWishes();
  }
})();
