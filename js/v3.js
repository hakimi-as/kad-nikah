/* Design v3: one continuous garden, like the reference video (issue/idea1.mp4).
   The carved gate swings open towards the guest; behind it is a single wide picture of
   the whole garden (house, fountain, big tree with the velvet drape, dessert table,
   staircase, palms). A camera glides, pans and zooms between the details, never cutting
   or fading; text puffs in on mist and dissolves as the camera moves on. At the end the
   gate swings shut. It plays by itself until the guest touches the screen; then each
   swipe moves one stop. Started by boot.js after main.js (which exposes window.KN). */
(function () {
  var C = window.CONFIG;
  var KN = window.KN;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var scroller = KN.scroller; // the document (see main.js)
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var STEP = 0.9;                // screens of scrolling from one stop to the next
  var WORLD_RATIO = 5504 / 3072; // width / height of the garden picture
  var COUPLE_RATIO = 1330 / 2146;

  /* Camera stops, in fractions of the garden picture.
     cam:    [x, y, zoom]   the point brought to the centre of the screen; zoom 1 = the
                            garden's full height fills the screen
     couple: [x, foot, height, opacity]   where the couple stands in the garden (they
                            come closer as the story goes on)
     doors:  0 open … 1 shut
     hold:   ms the autoplay lingers here */
  var FAR = [.56, .93, .3, 1];
  var STOPS = [
    { cam: [.5, .5, 1], couple: FAR, hold: 6500 },                          // 0 arrival (the garden draws itself)
    { cam: [.372, .4, 1.55], couple: FAR, hold: 5000 },                     // 1 the banner on the big tree
    { cam: [.54, .52, 1.08], couple: [.56, .96, .44, 1], hold: 8000 },      // 2 the invitation
    { cam: [.53, .66, 1.55], couple: [.56, 1.02, .6, 1], hold: 5500 },      // 3 the groom
    { cam: [.6, .66, 1.55], couple: [.56, 1.02, .6, 1], hold: 5500 },       // 4 the bride
    { cam: [.69, .55, 1.6], couple: [.56, 1.02, .6, 0], hold: 5500 },       // 5 date, by the staircase
    { cam: [.17, .6, 1.35], couple: FAR.slice(0, 3).concat(0), hold: 7500 }, // 6 itinerary, the dessert table
    { cam: [.19, .7, 1.8], couple: FAR.slice(0, 3).concat(0), hold: 6000 },  // 7 contacts, at the table
    { cam: [.27, .3, 1.3], couple: FAR.slice(0, 3).concat(0), hold: 6000 },  // 8 location, the big tree
    { cam: [.242, .66, 2.4], couple: FAR.slice(0, 3).concat(0), hold: 7000 }, // 9 memories, the photo frames
    { cam: [.65, .42, 1.6], couple: FAR.slice(0, 3).concat(0), hold: 7000 },  // 10 RSVP, the house
    { cam: [.47, .66, 1.9], couple: FAR.slice(0, 3).concat(0), hold: 7000 },  // 11 wishes, by the fountain
    { cam: [.89, .8, 1.7], couple: FAR.slice(0, 3).concat(0), hold: 7000 },   // 12 guestbook, by the roses
    { cam: [.66, .6, 1.8], couple: FAR.slice(0, 3).concat(0), hold: 7000 },   // 13 guest photos, under the house
    { cam: [.08, .24, 1.45], couple: FAR.slice(0, 3).concat(0), hold: 7000 }, // 14 the verse, up in the palms
    { cam: [.54, .52, 1.06], couple: [.56, .95, .42, 1], hold: 5500 },      // 15 thank you
    { cam: [.5, .5, 1], couple: FAR },                                      // 16 farewell (autoplay stops)
    { cam: [.5, .5, 1], couple: FAR, doors: 1 }                             // 17 the gate swings shut
  ];  var INTRO_ZOOM = 1.22; // the camera starts just behind the gate and walks in
  var ZMAX = 2.5;        // the closest the camera ever gets (stops + breathing)

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  /* ---------- Text the shared renderer doesn't cover ---------- */
  function renderText() {
    // (The monogram is a picture, assets/v3/mono.webp)
    ["hijriText", "groomParents", "brideParents"].forEach(function (k) {
      $$('[data-c="' + k + '"]').forEach(function (n) { n.hidden = !n.textContent.trim(); });
    });
    $$('[data-t="sonOf"], [data-t="daughterOf"]').forEach(function (n) {
      n.hidden = !(n.nextElementSibling && n.nextElementSibling.textContent.trim());
    });
    var ul = $("#v3Contacts");
    ul.innerHTML = "";
    (C.contacts || []).forEach(function (c) {
      var li = el("li");
      var who = el("span", "who", c.name);
      who.appendChild(el("small", "", KN.tr(c.role)));
      var wa = el("a", "btn-v3 btn-sm", "WhatsApp");
      wa.href = "https://wa.me/" + c.phone;
      wa.target = "_blank";
      wa.rel = "noopener";
      var call = el("a", "btn-v3 btn-sm", KN.t("call"));
      call.href = "tel:+" + c.phone;
      li.appendChild(who);
      li.appendChild(wa);
      li.appendChild(call);
      ul.appendChild(li);
    });
  }
  renderText();
  document.addEventListener("kn:lang", renderText);

  /* The gold frames on the table show the first two Memories photos (main.js fills #gallery
     from admin → Memories; the frames follow whatever it shows, blank if there are none) */
  /* They're painted INTO the garden picture (a canvas in place of the first two tiles),
     together with the embroidered drape, so nothing sits on top of the picture that could
     round to different pixels and shimmer against it as the camera moves. */
  var gallery = $("#gallery");
  var tileImgs = $$(".world .tile");
  // the first two strips as downloaded (on screen they get swapped for painted copies)
  var baseTiles = tileImgs.slice(0, 2).map(function (t) { var i = new Image(); i.src = t.getAttribute("src"); return i; });
  var drapeImg = $(".world .drape");
  // Positions as fractions of the whole garden: [left, top, width, height, rotation]
  var FRAMES_AT = [[.221, .6374, .0158, .0412, -3], [.2448, .6258, .0174, .049, 0]];
  var DRAPE_AT = [.29979, .07986, .17239, .62014];
  function loadImg(src) {
    return new Promise(function (ok) {
      var i = new Image();
      if (!/^(blob|data):/.test(src) && src.indexOf(location.origin) !== 0) i.crossOrigin = "anonymous"; // photos from storage (CORS), so the painted strips can be saved
      i.onload = function () { ok(i); };
      i.onerror = function () { ok(null); };
      i.src = src;
    });
  }
  var canvases = [];
  var frameSrcs = "";

  /* ---------- Day and night ----------
     The garden follows Malaysia's real time of day: day, a glowing dusk, and a night with
     fairy lights, lanterns and candles (assets/v3/world/n0–n3, the same garden at night).
     #night or #dusk on the link previews it. */
  function nightAmount() {
    if (/night/.test(location.hash)) return 1;
    if (/dusk/.test(location.hash)) return .5;
    if (/noon/.test(location.hash)) return 0;
    var d = new Date(Date.now() + 8 * 3600e3), m = d.getUTCHours() * 60 + d.getUTCMinutes();
    if (m >= 18 * 60 + 45 && m < 19 * 60 + 45) return (m - (18 * 60 + 45)) / 60; // dusk
    if (m >= 19 * 60 + 45 || m < 6 * 60 + 15) return 1;                         // night
    if (m < 7 * 60 + 15) return 1 - (m - (6 * 60 + 15)) / 60;                    // dawn
    return 0;
  }
  // tiles are placed explicitly (the night pictures get slotted in between them)
  tileImgs.forEach(function (t, i) { t.style.left = i * 25 + "%"; });
  // after the wedding the invitation becomes a thank-you (see css: html.after)
  var AFTER = !!(KN.isOver && KN.isOver());
  document.documentElement.classList.toggle("after", AFTER);
  var NIGHT = nightAmount();
  var nightTiles = [];
  if (NIGHT > 0) {
    document.documentElement.classList.toggle("night", NIGHT > .5);
    document.documentElement.style.setProperty("--night", NIGHT.toFixed(3));
    // every strip gets its night picture laid over it straight away. Strips 1 and 2 are
    // also painted with the frame photos (below); once that painted copy (night included)
    // is on screen its overlay steps aside. If painting fails (iPhones refuse big canvases
    // when memory is short) the overlay stays, so the garden is never half day, half night.
    // Full night: the strips simply become the night pictures (nothing stacked on the day
    // ones, so the phone decodes half as much as the doors open)
    if (NIGHT >= .999) {
      tileImgs.forEach(function (t, n) { t.src = t.getAttribute("src").replace(/w(\d)\.webp/, "n$1.webp"); });
      baseTiles.forEach(function (b) { b.src = b.src.replace(/w(\d)\.webp/, "n$1.webp"); });
    }
    if (NIGHT < .999) [0, 1, 2, 3].forEach(function (n) {
      var im = el("img", "tile ntile" + (n < 2 ? " nsafe" : ""));
      im.src = tileImgs[n].src.replace(/w(\d)\.webp/, "n$1.webp");
      im.alt = "";
      im.style.opacity = NIGHT.toFixed(3);
      im.style.left = n * 25 + "%";
      tileImgs[n].parentNode.insertBefore(im, tileImgs[n].nextSibling);
    });
  }
  function loadNight() {
    if (!NIGHT || NIGHT >= .999 || nightTiles.length) return Promise.resolve(); // (full night: the strips already are)
    var base = baseTiles[0].src.replace(/w0\.webp.*$/, "");
    var files = ["n0.webp", "n1.webp"].concat(drapeImg ? ["drape-gold.webp", "drape-blank-gold.webp"] : []);
    return Promise.all(files.map(function (f) { return loadImg(base + f); })).then(function (r) { nightTiles = r; });
  }
  // a darker, bluer version of a picture, for the evening light
  function dusk(g, x, y, w, h) {
    if (!NIGHT) return;
    g.save();
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = "rgba(14, 18, 44, " + (.55 * NIGHT).toFixed(3) + ")";
    g.fillRect(x, y, w, h);
    g.restore();
  }

  function paintTiles(photos) {
    if (!baseTiles[0].complete || !baseTiles[1].complete || (drapeImg && !drapeImg.complete)) return;
    var tw = baseTiles[0].naturalWidth, th = baseTiles[0].naturalHeight, ww = tw * 4;
    var dx = DRAPE_AT[0] * ww, dy = DRAPE_AT[1] * th, dw = DRAPE_AT[2] * ww, dh = DRAPE_AT[3] * th;
    // (design v4 has no drape picture: its banner is part of the drawing, the names are
    // written on it live by js/v4.js)
    // the embroidered drape, drawn once off-screen (with other names stitched on)
    var night = NIGHT > 0 && (NIGHT >= .999 || nightTiles.length); // (full night: the strips are the night pictures already)
    function drapeLayer(img) {
      var c = document.createElement("canvas"), cg = c.getContext("2d");
      c.width = Math.round(dw); c.height = Math.round(dh);
      if (img) cg.drawImage(img, 0, 0, c.width, c.height);
      if (!namesBaked() && drapeBlank) stitchNames(cg, 0, 0, c.width, c.height);
      return c;
    }
    var drape = drapeImg ? drapeLayer(namesBaked() || !drapeBlank ? drapeImg : drapeBlank) : null;
    // at night: only the gold threads, laid on the night garden's own velvet
    var gold = night && drapeImg ? drapeLayer(namesBaked() || !drapeBlank ? nightTiles[2] : nightTiles[3]) : null;
    [0, 1].forEach(function (n) {
      // Painted off-screen, then shown as an ordinary picture: a <canvas> on screen is
      // scaled by the phone differently from the <img> strips next to it, and the seam
      // between them showed as a line down the middle of the garden
      var cv = canvases[n];
      if (!cv) {
        cv = canvases[n] = document.createElement("canvas");
        cv.width = tw;
        cv.height = th;
      }
      var g = cv.getContext("2d");
      if (!g) { canvases[n] = null; return retryPaint(); }
      g.globalAlpha = 1;
      g.drawImage(baseTiles[n], 0, 0);
      if (night && NIGHT < .999 && nightTiles[n]) { g.globalAlpha = NIGHT; g.drawImage(nightTiles[n], 0, 0, tw, th); g.globalAlpha = 1; }
      g.save();
      g.translate(-n * tw, 0); // draw in whole-garden coordinates
      g.globalAlpha = 1 - (gold ? NIGHT : 0);
      if (drape) g.drawImage(drape, dx, dy, dw, dh);
      if (gold) {
        g.globalAlpha = NIGHT;
        g.shadowColor = "rgba(255, 196, 110, .55)"; g.shadowBlur = 10; // fairy lights catching the thread
        g.drawImage(gold, dx, dy, dw, dh);
        g.shadowColor = "transparent"; g.shadowBlur = 0;
      }
      g.globalAlpha = 1;
      photos.forEach(function (ph, k) {
        if (!ph) return;
        var f = FRAMES_AT[k], x = f[0] * ww, y = f[1] * th, w = f[2] * ww, h = f[3] * th;
        g.save();
        g.translate(x + w / 2, y + h / 2);
        g.rotate(f[4] * Math.PI / 180);
        g.beginPath(); g.rect(-w / 2, -h / 2, w, h); g.clip();
        // cover-fit the photo, warmed to the garden's light
        var s = Math.max(w / ph.naturalWidth, h / ph.naturalHeight);
        g.filter = "saturate(.9) sepia(.12) brightness(.97)";
        g.drawImage(ph, -ph.naturalWidth * s / 2, -ph.naturalHeight * s / 2, ph.naturalWidth * s, ph.naturalHeight * s);
        g.filter = "none";
        if (night) { g.fillStyle = "rgba(14, 18, 44, " + (.45 * NIGHT).toFixed(3) + ")"; g.fillRect(-w / 2, -h / 2, w, h); }
        // a sliver of glass glare and the frame's inner shadow
        var gl = g.createLinearGradient(-w / 2, -h / 2, w / 4, h / 6);
        gl.addColorStop(0, "rgba(255,255,255,.28)"); gl.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gl; g.fillRect(-w / 2, -h / 2, w, h);
        g.strokeStyle = "rgba(40,25,10,.45)"; g.lineWidth = Math.max(2, w * .04);
        g.strokeRect(-w / 2, -h / 2, w, h);
        g.restore();
      });
      g.restore();
      var withNight = !!(night && (NIGHT >= .999 || nightTiles[n]));
      try { cv.toBlob(function (b) {
        if (!b) return retryPaint();
        var url = URL.createObjectURL(b), old = tileImgs[n].dataset.painted;
        tileImgs[n].dataset.painted = url;
        tileImgs[n].onload = function () {
          tileImgs[n].onload = null;
          // the painted copy has the night in it: its overlay can go
          var safe = withNight && tileImgs[n].nextElementSibling;
          if (safe && safe.classList.contains("nsafe")) safe.remove();
        };
        tileImgs[n].src = url;
        if (old) URL.revokeObjectURL(old);
        cv.width = cv.height = 1; canvases[n] = null; // hand the memory back
      }, "image/jpeg", .93); } catch (err) {
        // a photo that couldn't be read back (no CORS): paint again without the photos,
        // so the strip still gets the night and the names
        canvases[n] = null;
        if (photos.some(Boolean)) paintTiles(photos.map(function () { return null; }));
      }
    });
  }
  // decode the garden while the gate is still being drawn, not at the moment it opens
  setTimeout(function () {
    tileImgs.concat($$(".world .ntile")).forEach(function (t) { if (t.decode) t.decode().catch(function () {}); });
  }, 600);
  // a phone that was short of memory gets another go a little later
  var paintTries = 0;
  function retryPaint() {
    if (++paintTries > 3) return;
    setTimeout(function () { frameSrcs = ""; fillFrames(); }, 2500 * paintTries);
  }
  function fillFrames() {
    // the frames hold the couple's memories; after the wedding, the guests' photos of the day
    var pool = AFTER ? $$("#guestStack img").concat($$("img", gallery)) : $$("img", gallery);
    var srcs = pool.map(function (i) { return i.currentSrc || i.src; }).filter(Boolean).slice(0, 2);
    var key = srcs.join("|") + "#" + C.groom + "&" + C.bride;
    if (key === frameSrcs && canvases.length) return;
    frameSrcs = key;
    var extra = namesBaked() || !drapeImg ? Promise.resolve() :
      Promise.all([drapeBlank ? null : loadImg(drapeImg.src.replace("drape.webp", "drape-blank.webp")).then(function (i) { drapeBlank = i; }),
                   document.fonts ? document.fonts.load('80px "Great Vibes"') : null]);
    extra.then(loadNight).then(function () { return Promise.all(srcs.map(loadImg)); }).then(paintTiles);
    updateMonogram();
  }

  /* ---------- If the names change in /admin ----------
     The monogram (assets/v3/mono.webp) and the embroidered drape were made for these names.
     With other names the site draws its own: silver calligraphy initials, and the names
     stitched in gold onto a blank embroidered drape (assets/v3/world/drape-blank.webp). */
  var BAKED = { groom: "Ikhmal", bride: "Natasha" };
  var drapeBlank = null;
  function same(a, b) { return String(a || "").trim().toLowerCase() === b.toLowerCase(); }
  function namesBaked() { return same(C.groom, BAKED.groom) && same(C.bride, BAKED.bride); }
  function initial(s) { return String(s || "").trim().charAt(0).toUpperCase(); }
  function initialsBaked() { return initial(C.groom) === "I" && initial(C.bride) === "N"; }
  function goldText(g, text, x, y, size, maxW) {
    g.save();
    g.font = size + 'px "Great Vibes", cursive';
    var w = g.measureText(text).width;
    if (w > maxW) { size *= maxW / w; g.font = size + 'px "Great Vibes", cursive'; }
    g.textAlign = "center";
    g.textBaseline = "middle";
    var gr = g.createLinearGradient(x, y - size / 2, x, y + size / 2);
    gr.addColorStop(0, "#f6e3a6"); gr.addColorStop(.45, "#d7b062"); gr.addColorStop(1, "#9c7430");
    g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = size * .06; g.shadowOffsetY = size * .03;
    g.fillStyle = gr;
    g.fillText(text, x, y);
    g.shadowColor = "transparent";
    g.lineWidth = Math.max(1, size * .012);
    g.strokeStyle = "rgba(255,240,200,.35)"; // the sheen of the thread
    g.strokeText(text, x, y - size * .01);
    g.restore();
  }
  function stitchNames(g, x, y, w, h) {
    var cx = x + w * .43, size = h * .065, maxW = w * .3;
    goldText(g, C.groom, cx, y + h * .52, size, maxW);
    goldText(g, "&", cx, y + h * .578, size * .55, maxW);
    goldText(g, C.bride, cx, y + h * .64, size, maxW);
  }
  var monoImgs = $$('img[src*="mono.webp"], img[src*="mono-gold.webp"]'), monoBaked = monoImgs.length ? monoImgs[0].getAttribute("src") : "";
  function updateMonogram() {
    if (initialsBaked()) { monoImgs.forEach(function (i) { if (i.getAttribute("src") !== monoBaked) i.src = monoBaked; }); return; }
    var a = initial(C.groom), b = initial(C.bride);
    (document.fonts ? document.fonts.load('200px "Great Vibes"') : Promise.resolve()).then(function () {
      var cv = document.createElement("canvas"), W2 = 760, H2 = 330, g = cv.getContext("2d");
      cv.width = W2; cv.height = H2;
      g.font = '250px "Great Vibes", cursive';
      var wa = g.measureText(a).width;
      var gr = g.createLinearGradient(0, 40, 0, 300);
      // gold foil, like the drawn invitation (silver chrome on the photo design)
      var gold = !!document.documentElement.classList.contains("v4");
      if (gold) {
        gr.addColorStop(0, "#fff3c4"); gr.addColorStop(.35, "#d9ad55"); gr.addColorStop(.5, "#fbe7a8");
        gr.addColorStop(.7, "#9a6a22"); gr.addColorStop(1, "#e8c77a");
      } else {
        gr.addColorStop(0, "#ffffff"); gr.addColorStop(.35, "#c9ced3"); gr.addColorStop(.5, "#f7f8f9");
        gr.addColorStop(.7, "#8c939a"); gr.addColorStop(1, "#e3e6e9");
      }
      [[a, W2 / 2 - wa * .78, 250], [b, W2 / 2 - wa * .05, 285]].forEach(function (p) {
        g.save();
        g.shadowColor = gold ? "rgba(60,35,10,.35)" : "rgba(0,0,0,.45)"; g.shadowBlur = 14; g.shadowOffsetY = 8;
        g.lineWidth = 9; g.strokeStyle = gold ? "#7a5418" : "#5c6168"; g.strokeText(p[0], p[1], p[2]);
        g.restore();
        g.fillStyle = gr; g.fillText(p[0], p[1], p[2]);
      });
      var url = cv.toDataURL("image/png");
      monoImgs.forEach(function (i) { i.src = url; });
    });
  }
  document.addEventListener("kn:lang", fillFrames); // admin's live preview re-renders with new names
  [baseTiles[0], baseTiles[1], drapeImg].filter(Boolean).forEach(function (i) { i.addEventListener("load", fillFrames); });
  if (drapeImg) drapeImg.style.display = "none"; // it's painted into the tiles
  fillFrames();
  new MutationObserver(fillFrames).observe(gallery, { childList: true, subtree: true });
  if ($("#guestStack")) new MutationObserver(fillFrames).observe($("#guestStack"), { childList: true, subtree: true });

  /* ---------- The world and its camera ---------- */
  var track = $("#world");
  var stage = $(".stage", track);
  var world = $("#worldPic");
  var couple = $("#couple");
  var endScene = $(".gate-end", track);
  var endL = $(".gate-end .leaf-l", track), endR = $(".gate-end .leaf-r", track);
  var cue = $(".v3-cue", track);
  var caps = $$(".cap", track).map(function (c) {
    return { el: c, at: +c.dataset.at, late: c.hasAttribute("data-late"), o: -1, on: false };
  });
  var snaps = STOPS.map(function () { var s = el("i", "snap"); track.appendChild(s); return s; });

  var W = 0, H = 0, HV = 0, top = 0; // H: steady size for the camera maths; HV: what is visible right now
  var clock = 0;
  var intro = reduce ? 1 : 0; // 0 → 1 as the camera walks in through the gate

  // The screen's full height, with the browser bars collapsed. It doesn't change as the
  // bars slide in and out, so nothing jumps while the guest scrolls.
  var vhProbe = el("div");
  vhProbe.style.cssText = "position:fixed;left:0;top:0;width:1px;visibility:hidden;pointer-events:none;height:100vh;height:100lvh";
  document.body.appendChild(vhProbe);

  function measure() {
    W = stage.clientWidth;
    H = Math.max(vhProbe.offsetHeight || 0, window.innerHeight); // never smaller than the screen
    HV = window.innerHeight;
    track.style.height = Math.round(H * (1 + STEP * (STOPS.length - 1))) + "px";
    snaps.forEach(function (s, i) { s.style.top = Math.round(i * STEP * H) + "px"; });
    document.documentElement.style.setProperty("--stage-h", HV + "px");
    sizeFg();
    // the garden's fixed layout size (see render)
    var lh = H * ZMAX, lw = lh * WORLD_RATIO;
    world.style.width = lw.toFixed(1) + "px";
    world.style.height = lh.toFixed(1) + "px";
    world.style.fontSize = (lw / 1000).toFixed(3) + "px"; // 1em = 1/1000 of the garden's width
    var base = scroller.getBoundingClientRect().top - scroller.scrollTop;
    top = track.getBoundingClientRect().top - base;
  }

  /* Foreground flowers: two strips (near and nearer) that only ever move by GPU
     transforms, and ease after the camera instead of snapping, so they glide */
  var STRIP_RATIO = 3296 / 600;
  var fgLayers = $$(".fg-layer", track).map(function (n) {
    var near = n.classList.contains("fg-front");
    return {
      el: n, sway: n.firstElementChild,
      h: near ? .2 : .13,          // strip height, in screen heights
      speed: near ? 1.5 : 1.15,    // how much faster than the garden it slides
      grow: near ? .35 : .2,       // how much bigger it gets as the camera zooms in
      shift: near ? 0 : .5,        // start the two strips at different flowers
      cur: null
    };
  });
  var lastT = 0;
  function sizeFg() {
    fgLayers.forEach(function (L) {
      L.ph = H * L.h;               // strip height in px (unscaled)
      L.P = L.ph * STRIP_RATIO;     // one repeat of the strip
      L.sway.style.height = L.ph + "px";
      L.sway.style.width = (L.P * 4) + "px";
      L.sway.style.backgroundSize = "auto " + L.ph + "px";
    });
  }
  function moveFg(cx, cy, z) {
    var now = performance.now(), dt = lastT ? Math.min(.1, (now - lastT) / 1000) : 1;
    lastT = now;
    var k = 1 - Math.exp(-dt * 6); // ease towards the target: smooth even on jerky scrolls
    fgLayers.forEach(function (L) {
      var target = {
        off: (cx + L.shift) * H * WORLD_RATIO * L.speed,
        s: 1 + (z - 1) * L.grow,
        drop: Math.max(0, (.48 - cy)) * H * 1.6,          // looking up: they sink out of view
        o: clamp(1 - (z - 1.7) / .6, 0, 1)                // close-ups: they melt away
      };
      if (!L.cur) L.cur = target;
      ["off", "s", "drop", "o"].forEach(function (key) { L.cur[key] += (target[key] - L.cur[key]) * k; });
      var u = 2 * L.P + (((L.cur.off % L.P) + L.P) % L.P); // repeating strip: wrap without a jump
      var tx = W / 2 - L.cur.s * u;
      L.el.style.transform = "translate3d(" + tx.toFixed(2) + "px," + L.cur.drop.toFixed(2) + "px,0) scale(" + L.cur.s.toFixed(4) + ")";
      L.el.style.opacity = L.cur.o.toFixed(3);
    });
  }

  // Camera between two stops: eased, and on a long move it pulls back a little in the
  // middle (a gentle crane) so the guest sees where they're going
  function camAt(p) {
    var n = STOPS.length;
    var i = Math.min(Math.floor(p), n - 2), t = ease(clamp(p - i, 0, 1));
    var a = STOPS[i].cam, b = STOPS[i + 1].cam;
    var dist = Math.hypot((b[0] - a[0]) * WORLD_RATIO, b[1] - a[1]);
    var dip = clamp(dist * .45, 0, .4) * Math.sin(Math.PI * t);
    var z = lerp(a[2], b[2], t);
    z = Math.max(1, z - dip * z);
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), z];
  }

  function render(p) {
    var n = STOPS.length;
    var i = Math.min(Math.floor(p), n - 2), t = ease(clamp(p - i, 0, 1));
    var A = STOPS[i], B = STOPS[i + 1];
    var c = camAt(p);
    // never quite still: a slow breathing push-in and sway, like a handheld crane
    var drift = reduce ? 0 : .5 - .5 * Math.cos(clock * Math.PI * 2 / 14);
    var z = c[2] * (1 + .025 * drift) * lerp(1, INTRO_ZOOM, 1 - ease(intro));
    var cx = c[0] + (reduce ? 0 : Math.sin(clock * Math.PI * 2 / 21) * .004);

    // The picture keeps one fixed size (laid out at the closest zoom, so it's always drawn
    // sharp) and the camera only moves and shrinks it with a GPU transform: every part of
    // the garden moves as one rigid picture, nothing re-rounds or shimmers
    var Hc = Math.max(H, HV); // the picture always covers what is visible
    var bh = Hc * z, bw = bh * WORLD_RATIO;
    var tx = clamp(W / 2 - cx * bw, W - bw, 0);
    var ty = clamp(HV / 2 - c[1] * bh, HV - bh, 0);
    world.style.transform = "translate3d(" + tx.toFixed(2) + "px," + ty.toFixed(2) + "px,0) scale(" + (bh / (H * ZMAX)).toFixed(5) + ")";
    // where the garden is on screen right now (js/v4.js draws the ink in live on top of it)
    KN.cam = { tx: tx, ty: ty, bw: bw, bh: bh, p: p };

    // The couple walk slowly towards the camera through the story
    var ca = A.couple, cb = B.couple;
    var cxp = lerp(ca[0], cb[0], t), foot = lerp(ca[1], cb[1], t), ch = lerp(ca[2], cb[2], t), co = lerp(ca[3], cb[3], t);
    if (intro < 1) co *= ease(intro);
    var walk = reduce ? 0 : Math.sin(clock * Math.PI * 2 / 1.3);
    couple.style.opacity = co.toFixed(3);
    couple.style.visibility = co > .01 ? "visible" : "hidden";
    couple.style.left = (cxp * 100).toFixed(3) + "%";
    couple.style.top = ((foot - ch) * 100).toFixed(3) + "%";
    couple.style.height = (ch * 100).toFixed(3) + "%";
    couple.style.transform = "translate(-50%," + (walk * .25).toFixed(2) + "%) rotate(" + (walk * .3).toFixed(2) + "deg)";

    // Flowers right in front of the lens: two depths sliding faster than the garden
    if (fgLayers.length) moveFg(cx, c[1], z);

    // The end, the opening in reverse: the camera backs out through the arch (the frame
    // shrinks into view), then the doors swing shut
    if (endScene) {
      var g = lerp(A.doors || 0, B.doors || 0, t);   // 0 → 1 over the last move
      var back = ease(clamp(g / .55, 0, 1));          // first the camera backs out…
      var shut = ease(clamp((g - .35) / .65, 0, 1));  // …then the doors close
      endScene.style.visibility = g > .001 ? "visible" : "hidden";
      endScene.style.opacity = clamp(back * 1.6, 0, 1).toFixed(3);
      endScene.style.transform = "translate(-50%," + lerp(-46, -50, back).toFixed(2) + "%) scale(" + lerp(2.1, 1, back).toFixed(4) + ")";
      setLeaves(endL, endR, shut);
    }
    caps.forEach(function (cp) {
      var d = p - cp.at;
      // Text clears out early in a camera move (so no haze hangs over the moving garden)
      // and settles in only as the camera arrives
      var o = cp.late ? clamp((d + .12) / .12, 0, 1) : clamp(1 - (Math.abs(d) - .06) / .16, 0, 1);
      if (Math.abs(o - cp.o) < .002) return;
      cp.o = o;
      cp.el.style.opacity = (o * o).toFixed(3);
      cp.el.style.visibility = o > 0 ? "visible" : "hidden";
      cp.el.style.transform = "translate3d(0," + (-d * 26).toFixed(1) + "px,0)";
      var on = o > .85;
      if (on !== cp.on) { cp.on = on; cp.el.classList.toggle("on", on); if (on) KN.emit("kn:scene", cp.at); }
    });

    if (cue) cue.style.opacity = clamp(1 - p * 4, 0, 1);
    syncDots(p);
  }

  // Door leaves: 1 = shut, 0 = swung away into the garden
  function setLeaves(l, r, shut) {
    var ang = (1 - shut) * 82;
    var dim = (1 - .45 * (1 - shut)).toFixed(3);
    l.style.transform = "rotateY(" + ang.toFixed(2) + "deg)";
    r.style.transform = "rotateY(" + (-ang).toFixed(2) + "deg)";
    l.style.filter = r.style.filter = "brightness(" + dim + ")";
  }
  function progress() { return clamp((scroller.scrollTop - top) / (H * STEP), 0, STOPS.length - 1); }

  // One loop drives everything while the garden is on screen
  var looping = false;
  function loop(now) {
    clock = now / 1000;
    if (document.hidden || stage.offsetParent === null) { looping = false; return; }
    render(progress());
    requestAnimationFrame(loop);
  }
  function wake() {
    if (looping) return;
    looping = true;
    requestAnimationFrame(loop);
  }
  scroller.addEventListener("scroll", wake, { passive: true });
  document.addEventListener("visibilitychange", wake);
  var lastW = 0;
  function onResize() {
    if (window.innerWidth === lastW) {   // only the browser bars slid in or out
      HV = window.innerHeight;
      document.documentElement.style.setProperty("--stage-h", HV + "px");
    } else measure();
    lastW = window.innerWidth;
    wake();
  }
  window.addEventListener("resize", onResize);
  if (window.visualViewport) visualViewport.addEventListener("resize", onResize);
  measure();
  render(0);
  wake();

  /* ---------- Autoplay: the story plays itself until the guest takes over ---------- */
  var auto = { on: false, timer: null, raf: null, glide: 0 };
  function setSnap() { /* no CSS snapping any more (see v3.css); kept as a no-op */ }
  function glide(toY, ms, done) {
    var fromY = scroller.scrollTop, t0 = performance.now(), id = ++auto.glide;
    setSnap(false); // snapping would yank a gradual scroll back to the nearest stop
    (function step(now) {
      var k = clamp((now - t0) / ms, 0, 1);
      scroller.scrollTop = fromY + (toY - fromY) * ease(k);
      if (id !== auto.glide) return;  // replaced by a newer move
      if (k < 1) { auto.raf = requestAnimationFrame(step); return; }
      setSnap(true);
      if (k >= 1 && done) done();
    })(t0);
  }
  // Fly the camera to a stop (menu, chapter dots)
  function goTo(i) {
    stopAuto();
    pg.id++; pg.target = null;
    var from = Math.round(progress());
    var a = STOPS[from].cam, b = STOPS[i].cam;
    var dist = Math.hypot((b[0] - a[0]) * WORLD_RATIO, b[1] - a[1]) + Math.abs(i - from) * .05;
    glide(top + i * STEP * H, clamp(1200 + dist * 900, 1200, 2600));
  }
  function scheduleFrom(i) {
    var s = STOPS[i];
    if (!auto.on || !s || !s.hold || i + 1 >= STOPS.length) return stopAuto();
    auto.timer = setTimeout(function () {
      // long camera moves take a little longer, like a real crane
      var a = STOPS[i].cam, b = STOPS[i + 1].cam;
      var dist = Math.hypot((b[0] - a[0]) * WORLD_RATIO, b[1] - a[1]);
      glide(top + (i + 1) * STEP * H, 1500 + dist * 900, function () { scheduleFrom(i + 1); });
    }, s.hold);
  }
  function startAuto() {
    if (reduce) return;
    auto.on = true;
    scheduleFrom(0);
  }
  function stopAuto() {
    clearTimeout(auto.timer);
    auto.glide++;
    cancelAnimationFrame(auto.raf);
    if (!auto.on) return;
    auto.on = false;
    setSnap(true);
  }
  ["touchstart", "wheel", "keydown", "mousedown"].forEach(function (ev) {
    window.addEventListener(ev, function (e) {
      // taps on the menu and dots start their own camera move
      if (e.target.closest && e.target.closest(".v3-menu, .chapter-dots, .seal-btn")) return;
      stopAuto();
    }, { passive: true, capture: true });
  });

  /* ---------- Swipes: one swipe = one scene, always ----------
     Native momentum scrolling can fling past several scenes, so inside the garden the
     page doesn't scroll by itself: each swipe (or wheel flick, or arrow key) moves the
     camera exactly one stop, gliding on a soft spring. Swiping again mid-move just
     carries on to the next stop, without a stutter. */
  var pg = { target: null, y: 0, v: 0, raf: 0, id: 0 };
  function curStop() { return pg.target != null ? pg.target : Math.round(progress()); }
  function stepBy(dir) {
    var to = clamp(curStop() + dir, 0, STOPS.length - 1);
    if (to === curStop() && pg.target != null) return;
    stopAuto();
    if (pg.target == null) { pg.y = scroller.scrollTop; pg.v = 0; }
    pg.target = to;
    setSnap(false);
    var id = ++pg.id, last = performance.now();
    cancelAnimationFrame(pg.raf);
    (function step(now) {
      if (id !== pg.id) return;
      var dt = Math.min(.05, (now - last) / 1000); last = now;
      var goal = top + pg.target * STEP * H;
      // critically damped spring (smooth start, gentle landing, smooth retargeting)
      var T = .42, w = 2 / T, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x);
      var d = pg.y - goal, tmp = (pg.v + w * d) * dt;
      pg.v = (pg.v - w * tmp) * e;
      pg.y = goal + (d + tmp) * e;
      scroller.scrollTop = pg.y;
      if (Math.abs(pg.y - goal) < .5 && Math.abs(pg.v) < 5) {
        scroller.scrollTop = goal; pg.target = null; setSnap(true); return;
      }
      pg.raf = requestAnimationFrame(step);
    })(last);
  }
  function pagingActive(e) {
    if (gate.isConnected || menu && !menu.hidden) return false;
    var b = document.body;
    if (b.classList.contains("photos-mode") || b.classList.contains("sheet-open")) return false;
    var t = e.target;
    return !(t && t.closest && t.closest(".gallery, .wish-stage, .v3-menu, .sheet, .lightbox, .photos-view, input, textarea, select"));
  }
  var ts = null;
  document.addEventListener("touchstart", function (e) {
    ts = pagingActive(e) && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, done: false } : null;
  }, { passive: true });
  document.addEventListener("touchmove", function (e) {
    if (!ts) return;
    e.preventDefault();
    var dy = ts.y - e.touches[0].clientY, dx = ts.x - e.touches[0].clientX;
    if (!ts.done && Math.abs(dy) > 28 && Math.abs(dy) > Math.abs(dx)) { ts.done = true; stepBy(dy > 0 ? 1 : -1); }
  }, { passive: false });
  var wheel = { last: 0 };
  window.addEventListener("wheel", function (e) {
    if (!pagingActive(e)) return;
    e.preventDefault();
    var now = performance.now(), fresh = now - wheel.last > 260; // a new flick, not the tail of one
    wheel.last = now;
    if (fresh && Math.abs(e.deltaY) > 3) stepBy(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });
  window.addEventListener("keydown", function (e) {
    if (!pagingActive(e)) return;
    var k = e.key;
    if (k === "ArrowDown" || k === "PageDown" || k === " ") { e.preventDefault(); stepBy(1); }
    else if (k === "ArrowUp" || k === "PageUp") { e.preventDefault(); stepBy(-1); }
  });

  /* ---------- Wishes become lanterns ----------
     Each approved wish is a paper lantern that rises from the fountain into the sky;
     tapping one flies the camera to the Ucapan scene and shows that wish. */
  document.addEventListener("kn:wishes", function (e) {
    var list = (e.detail || []).slice(0, 10);
    var box = $(".lanterns", world);
    if (!box) { box = el("div", "lanterns"); world.appendChild(box); }
    box.innerHTML = "";
    if (reduce) return;
    if (!list.length) return;
    // at least 7 in the sky, cycling through the wishes
    var count = Math.max(7, list.length);
    for (var j = 0; j < count; j++) (function (i, w) {
      var b = el("button", "lantern");
      b.type = "button";
      b.setAttribute("aria-label", (w.name || "") + ": " + (w.message || ""));
      var dur = 28 + Math.random() * 14;
      b.style.left = (44.5 + Math.random() * 5).toFixed(2) + "%";
      b.style.setProperty("--dur", dur.toFixed(1) + "s");
      b.style.setProperty("--delay", (-(j / count) * dur).toFixed(1) + "s"); // already spread up the sky
      b.style.setProperty("--dx", ((Math.random() - .5) * 220).toFixed(0) + "em");
      b.style.setProperty("--rot", ((Math.random() - .5) * 14).toFixed(1) + "deg");
      b.addEventListener("click", function () { KN.showWish && KN.showWish(i); goTo(11); });
      box.appendChild(b);
    })(j % list.length, list[j % list.length]);
  });
  if (window.__knWishes) document.dispatchEvent(new CustomEvent("kn:wishes", { detail: window.__knWishes })); // loaded before this script

  /* ---------- Wedding day: the programme follows the clock ---------- */
  function itemMinutes(it) {
    var s = it.t || (it.time && (it.time.en || it.time)) || "";
    var m = /(\d{1,2})[:.](\d{2})\s*(am|pm)?/i.exec(s);
    if (!m) return null;
    var h = +m[1] % 12, ap = (m[3] || "").toLowerCase();
    if (ap === "pm" || (!ap && +m[1] >= 12)) h += 12;
    if (!ap && +m[1] < 12 && !it.t) h = +m[1]; // already 24-hour
    return h * 60 + +m[2];
  }
  function liveProgramme() {
    if (!(KN.isWeddingDay && KN.isWeddingDay())) return;
    var d = new Date(Date.now() + 8 * 3600e3), now = d.getUTCHours() * 60 + d.getUTCMinutes();
    var items = $$("#itinerary li"), times = (C.itinerary || []).map(itemMinutes), cur = -1;
    times.forEach(function (m, i) { if (m != null && m <= now) cur = i; });
    items.forEach(function (li, i) {
      li.classList.toggle("done", i < cur);
      li.classList.toggle("now", i === cur);
      li.setAttribute("data-now", KN.t("nowLabel"));
    });
  }
  liveProgramme();
  setInterval(liveProgramme, 30000);
  document.addEventListener("kn:lang", liveProgramme);

  /* ---------- Navigation: the seal menu and the chapter dots ---------- */
  var CHAPTERS = [[1, "welcome"], [2, "chInvite"], [3, "chCouple"], [5, "date"], [6, "itinerary"],
    [7, "contact"], [8, "location"], [9, "memories"], [10, "RSVP"], [11, "wishesTitle"], [12, "guestbook"],
    [13, "guestPhotos"], [14, "chDoa"], [15, "thanks"]];
  var seal = $("#sealBtn"), menu = $("#v3Menu"), list = $("#v3MenuList"), dotsBox = $("#chapterDots");
  var dots = CHAPTERS.map(function (c) {
    var d = el("button", "dot");
    d.type = "button";
    d.addEventListener("click", function () { goTo(c[0]); });
    dotsBox.appendChild(d);
    return d;
  });
  function label(key) { return key === "RSVP" ? "RSVP" : KN.t(key); }
  function renderMenu() {
    list.innerHTML = "";
    CHAPTERS.forEach(function (c, n) {
      var li = el("li"), b = el("button", "", label(c[1]));
      b.type = "button";
      b.insertBefore(el("small", "", (n + 1 < 10 ? "0" : "") + (n + 1)), b.firstChild);
      b.addEventListener("click", function () { closeMenu(); setTimeout(function () { goTo(c[0]); }, 250); });
      li.appendChild(b);
      list.appendChild(li);
      dots[n].setAttribute("aria-label", label(c[1]));
    });
  }
  renderMenu();
  document.addEventListener("kn:lang", renderMenu);
  function openMenu() {
    stopAuto();
    // mark the chapter the guest is at
    $$("button", list).forEach(function (b, n) { b.classList.toggle("here", n === lastDot); });
    menu.hidden = false;
    menu.scrollTop = 0;
    requestAnimationFrame(function () { menu.classList.add("open"); });
  }
  // RSVP / Location open their sheet over the garden: the menu steps aside first
  $$(".v3-menu-actions button", menu).forEach(function (b) { b.addEventListener("click", closeMenu); });
  function closeMenu() { menu.classList.remove("open"); setTimeout(function () { menu.hidden = true; }, 350); }
  seal.addEventListener("click", openMenu);
  $("#v3MenuClose").addEventListener("click", closeMenu);
  menu.addEventListener("click", function (e) { if (e.target === menu) closeMenu(); });
  // Light up the chapter the camera is at
  var lastDot = -1;
  function syncDots(p) {
    if (!dots) return; // first frame draws before the menu exists
    var best = 0;
    CHAPTERS.forEach(function (c, n) { if (p >= c[0] - .5) best = n; });
    if (p < .5) best = -1;
    if (best === lastDot) return;
    lastDot = best;
    // brighten for a moment, then fade back so they never sit over the scene
    dotsBox.classList.add("show");
    clearTimeout(syncDots.t);
    syncDots.t = setTimeout(function () { dotsBox.classList.remove("show"); }, 2200);
    dots.forEach(function (d, n) { d.classList.toggle("on", n === best); });
  }

  /* ---------- The gate ---------- */
  var gate = $("#v3Gate");
  var gateMono = $("#gateOpen");
  var heroMono = $(".cap-hero .mono", track);
  if (KN.guestName) {
    $("#gateGuest").textContent = KN.guestName;
    $("#gateTo").hidden = false;
    if (KN.guestSeats) {
      var seatsEl = $("#gateSeats");
      var seatsText = function () { seatsEl.textContent = KN.t("reservedFor").replace("{n}", KN.guestSeats); };
      seatsText();
      seatsEl.hidden = false;
      document.addEventListener("kn:lang", seatsText);
    }
  }
  // While the gate is closed the page must not move: iOS ignores overflow:hidden on the
  // page, so swipes on the gate are stopped here (otherwise the garden underneath scrolls
  // and the browser bars slide, showing space around the gate)
  function holdStill(e) { if (gate.isConnected && !gate.classList.contains("gone")) e.preventDefault(); }
  ["touchmove", "wheel"].forEach(function (t) { document.addEventListener(t, holdStill, { passive: false }); });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.scrollTo(0, 0);
  document.body.classList.add("gate-closed"); // hides the garden's own monogram until it lands
  requestAnimationFrame(function () { gate.classList.add("ready"); });

  function walkIn() {
    var t0 = performance.now();
    (function step(now) {
      intro = clamp((now - t0) / 2600, 0, 1);
      if (intro < 1) requestAnimationFrame(step);
    })(t0);
    wake();
  }

  // Like the video: the I&N rises from the doors and settles at the top of the garden
  function flyMono() {
    var a = gateMono.getBoundingClientRect(), b = heroMono.getBoundingClientRect();
    var dx = (b.left + b.width / 2) - (a.left + a.width / 2);
    var dy = (b.top + b.height / 2) - (a.top + a.height / 2);
    gateMono.style.transition = "transform 2.2s cubic-bezier(.45, 0, .2, 1)";
    gateMono.style.transform = "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px)) scale(" + (b.width / a.width).toFixed(3) + ")";
  }

  var opening = false;
  gateMono.addEventListener("click", openGate);
  if (window.__gateTapped) openGate(); // tapped before this script had loaded
  // Admin's live preview (?preview=1): straight into the garden, no gate, no autoplay
  if (/[?&]preview=1/.test(location.search)) {
    opening = true;
    KN.open();
    gate.remove();
    document.body.classList.remove("gate-closed");
    intro = 1;
    measure();
    seal.hidden = false; dotsBox.hidden = false;
    wake();
  }
  function openGate() {
    if (opening) return;
    opening = true;
    KN.emit("kn:gate"); // inside the tap: unlocks sound (wow.js: latch, creaking doors, chime)
    KN.buzz([18, 40, 18]);
    KN.playMusic();
    KN.open();          // the invitation underneath is live (nav, music pill, countdown)
    measure();
    gate.classList.add("opening");
    walkIn();
    setTimeout(flyMono, 250);
    setTimeout(function () {
      document.body.classList.remove("gate-closed");
      gate.classList.add("gone");
    }, 2600);
    setTimeout(function () {
      gate.remove(); seal.hidden = false; dotsBox.hidden = false;
      // On the wedding day guests mostly need directions: go to the venue, offer the
      // directions and the programme, and don't make them sit through the story
      if (KN.isWeddingDay && KN.isWeddingDay()) {
        var bar = $("#todayBar");
        bar.hidden = false;
        requestAnimationFrame(function () { bar.classList.add("show"); });
        $("#todayItin").addEventListener("click", function () { goTo(6); });
        goTo(8);
      } else (KN.whenDrawn || Promise.resolve()).then(startAuto); // after the garden has been drawn (design v4)
    }, 3500);
  }
})();
