/* Design v3: a carved wooden gate swings open onto a garden, then a "camera"
   moves through illustrated scenes as the guest scrolls, like a wedding video.
   Started by boot.js after main.js (which exposes window.KN). */
(function () {
  var C = window.CONFIG;
  var KN = window.KN;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var scroller = $("#scroller");
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var STEP = 0.9;                   // screens of scrolling from one scene to the next
  var SCENE_RATIO = 1200 / 2150;    // width / height of the scene paintings
  var COUPLE_RATIO = 1000 / 1610;   // width / height of the couple cut-out

  /* Keyframes, one per scene.
     cam:    [x, y, zoom]  the point of the painting (0–1) brought to the centre of the screen
     couple: [x, bottom, height, opacity]  x = the point across the couple (0 bride … 1 groom)
             placed at the screen centre; bottom and height are fractions of the screen height
     doors:  0 open … 1 closed */
  var FRAMES = {
    storyA: [
      { scene: "house", cam: [.5, .62, 1], couple: [.5, .97, .42, 1] },     // arrival
      { scene: "tree", cam: [.52, .44, 1.04] },                            // welcome banner
      { scene: "house", cam: [.5, .6, 1.15], couple: [.5, 1.03, .56, 1] },  // the invitation
      { scene: "house", cam: [.62, .64, 1.45], couple: [.72, 1.34, 1.3, 1] }, // the groom
      { scene: "house", cam: [.38, .64, 1.45], couple: [.27, 1.34, 1.3, 1] }, // the bride
      { scene: "house", cam: [.8, .6, 2.1] },                              // date, at the stairs
      { scene: "table", cam: [.6, .64, 1.08] },                            // itinerary
      { scene: "table", cam: [.62, .34, 1.3] },                            // contacts, under the canopy
      { scene: "table", cam: [.45, .52, 1.22] },                           // location
      { scene: "house", cam: [.82, .24, 1.5] }                             // RSVP, by the big tree
    ],
    storyB: [
      { scene: "house", cam: [.16, .16, 1.8] },                            // verse, under the palms
      { scene: "house", cam: [.5, .6, 1.1], couple: [.5, 1.0, .52, 1] },    // thank you
      { scene: "house", cam: [.5, .62, 1], couple: [.5, .97, .42, 1] },     // farewell
      { scene: "house", cam: [.5, .62, 1], couple: [.5, .97, .42, 1], doors: 1 } // the gate closes
    ]
  };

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
    var a = C.groom.charAt(0), b = C.bride.charAt(0);
    $$(".mono-a").forEach(function (n) { n.textContent = a; });
    $$(".mono-b").forEach(function (n) { n.textContent = b; });
    // Optional details: hide their line when blank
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

  /* ---------- Scroll-driven scenes ---------- */
  function Track(node) {
    var frames = FRAMES[node.id];
    // A scene without the couple keeps their last pose, just faded out
    var prev = null;
    frames.forEach(function (f, i) {
      if (f.couple) { prev = f.couple; return; }
      var ref = prev;
      for (var j = i + 1; !ref && j < frames.length; j++) if (frames[j].couple) ref = frames[j].couple;
      f.couple = ref ? [ref[0], ref[1], ref[2], 0] : [.5, 1, .5, 0];
    });
    this.node = node;
    this.stage = $(".stage", node);
    this.frames = frames;
    this.scenes = $$(".scene", node).map(function (s) { return { name: s.dataset.scene, el: s, shown: true }; });
    this.couple = $(".couple", node);
    this.caps = $$(".cap", node).map(function (c) { return { el: c, at: +c.dataset.at, o: -1 }; });
    this.doorL = $(".door-l", node);
    this.doorR = $(".door-r", node);
    this.cue = $(".v3-cue", node);
    this.top = 0;
  }

  var W = 0, H = 0, bw = 0, bh = 0;
  Track.prototype.layout = function () {
    this.node.style.height = Math.round(H * (1 + STEP * (this.frames.length - 1))) + "px";
    this.scenes.forEach(function (s) {
      s.el.style.width = bw + "px";
      s.el.style.height = bh + "px";
    });
    if (this.couple) {
      this.couple.style.height = H + "px";
      this.couple.style.width = H * COUPLE_RATIO + "px";
    }
  };

  // Camera for one painting: eased between the keyframes that show it
  Track.prototype.cam = function (name, p) {
    var F = this.frames, k0 = -1, k1 = -1;
    for (var i = 0; i < F.length; i++) {
      if (F[i].scene !== name) continue;
      if (i <= p) k0 = i;
      if (i >= p && k1 < 0) k1 = i;
    }
    if (k0 < 0) return F[k1].cam;
    if (k1 < 0 || k1 === k0) return F[k0].cam;
    var t = ease((p - k0) / (k1 - k0)), a = F[k0].cam, b = F[k1].cam;
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  };

  Track.prototype.render = function (p) {
    var F = this.frames, n = F.length;
    var i = Math.min(Math.floor(p), n - 2), t = ease(clamp(p - i, 0, 1));
    if (n === 1) { i = 0; t = 0; }
    var a = F[i], b = F[i + 1] || a;

    this.scenes.forEach(function (s) {
      var o = a.scene === s.name && b.scene === s.name ? 1
        : a.scene === s.name ? 1 - t : b.scene === s.name ? t : 0;
      var show = o > .001;
      if (show !== s.shown) { s.el.style.visibility = show ? "" : "hidden"; s.shown = show; }
      if (!show) return;
      var c = this.cam(s.name, p), z = c[2];
      var tx = clamp(W / 2 - c[0] * bw * z, W - bw * z, 0);
      var ty = clamp(H / 2 - c[1] * bh * z, H - bh * z, 0);
      s.el.style.opacity = o;
      s.el.style.transform = "translate3d(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px,0) scale(" + z.toFixed(4) + ")";
    }, this);

    if (this.couple) {
      var ca = a.couple, cb = b.couple;
      var fx = lerp(ca[0], cb[0], t), bot = lerp(ca[1], cb[1], t), h = lerp(ca[2], cb[2], t), co = lerp(ca[3], cb[3], t);
      if (this === tracks[0] && intro < 1) { // walking in after the gate opens
        var k = ease(intro);
        h *= lerp(.8, 1, k);
        co *= k;
      }
      var cw = h * H * COUPLE_RATIO;
      this.couple.style.opacity = co.toFixed(3);
      this.couple.style.transform = "translate3d(" + (W / 2 - fx * cw).toFixed(1) + "px," + (bot * H - h * H).toFixed(1) + "px,0) scale(" + h.toFixed(4) + ")";
    }

    if (this.doorL) {
      var dv = lerp(a.doors || 0, b.doors || 0, t);
      var ang = (1 - dv) * 100;
      var vis = dv > .01 ? "visible" : "hidden";
      this.doorL.style.visibility = this.doorR.style.visibility = vis;
      this.doorL.style.transform = "rotateY(" + ang.toFixed(2) + "deg)";
      this.doorR.style.transform = "rotateY(" + (-ang).toFixed(2) + "deg)";
    }

    this.caps.forEach(function (c) {
      var d = Math.abs(p - c.at);
      var o = clamp(1 - (d - .2) / .3, 0, 1);
      if (Math.abs(o - c.o) < .002 && (o === 0 || o === 1)) return;
      c.o = o;
      c.el.style.opacity = o.toFixed(3);
      c.el.style.visibility = o > 0 ? "visible" : "hidden";
      c.el.style.transform = "translate3d(0," + ((c.at - p) * 28).toFixed(1) + "px,0)";
      c.el.classList.toggle("on", o > .6);
    });

    if (this.cue) this.cue.style.opacity = clamp(1 - p * 4, 0, 1);
  };

  var tracks = $$(".track").map(function (n) { return new Track(n); });
  var intro = reduce ? 1 : 0;

  function measure() {
    W = tracks[0].stage.clientWidth; // the invitation column (narrower than the screen on desktop)
    H = scroller.clientHeight;
    bw = Math.max(W, H * SCENE_RATIO);
    bh = bw / SCENE_RATIO;
    document.documentElement.style.setProperty("--stage-h", H + "px");
    document.documentElement.style.setProperty("--scene-w", bw + "px");
    tracks.forEach(function (tr) { tr.layout(); });
    var base = scroller.getBoundingClientRect().top - scroller.scrollTop;
    tracks.forEach(function (tr) { tr.top = tr.node.getBoundingClientRect().top - base; });
  }

  function update() {
    var y = scroller.scrollTop;
    tracks.forEach(function (tr) {
      var len = tr.node.offsetHeight;
      if (y + H < tr.top - H || y > tr.top + len + H) return; // far off-screen
      tr.render(clamp((y - tr.top) / (H * STEP), 0, tr.frames.length - 1));
    });
  }

  var queued = false;
  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; update(); });
  }
  scroller.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", function () { measure(); update(); });
  // The gallery and guest photos change height as they load: keep story 2's position right
  if (window.ResizeObserver) new ResizeObserver(function () { measure(); queue(); }).observe($(".app"));
  measure();
  update();

  /* ---------- The gate ---------- */
  var gate = $("#v3Gate");
  if (KN.guestName) { $("#gateGuest").textContent = KN.guestName; $("#gateTo").hidden = false; }
  requestAnimationFrame(function () { gate.classList.add("ready"); });

  function startIntro() {
    if (intro >= 1) return update();
    var t0 = performance.now();
    (function step(now) {
      intro = clamp((now - t0) / 2600, 0, 1);
      update();
      if (intro < 1) requestAnimationFrame(step);
    })(t0);
  }

  var opening = false;
  $("#gateOpen").addEventListener("click", function () {
    if (opening) return;
    opening = true;
    KN.emit("kn:seal"); // inside the tap: unlocks sound (wow.js)
    KN.buzz([18, 40, 18]);
    KN.playMusic();
    gate.classList.add("opening");
    setTimeout(function () { KN.open(); measure(); startIntro(); }, 700);
    setTimeout(function () { gate.classList.add("gone"); }, 2100);
    setTimeout(function () { gate.remove(); }, 3000);
  });
})();
