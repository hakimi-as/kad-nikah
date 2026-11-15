/* Design v3: a carved wooden gate swings open onto a garden, then a "camera"
   moves through illustrated scenes, like a wedding video. It plays by itself
   (scene by scene) until the guest touches the screen; scrolling then moves
   one scene per swipe. Started by boot.js after main.js (which exposes window.KN). */
(function () {
  var C = window.CONFIG;
  var KN = window.KN;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var scroller = $("#scroller");
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var STEP = 0.9;                  // screens of scrolling from one scene to the next
  var SCENE_RATIO = 1144 / 2048;   // width / height of the scene pictures (assets/v3/real)
  var ACTOR_RATIO = { couple: 900 / 1460, groom: 800 / 1982, bride: 800 / 2291 };
  // The garden gate's opening (centre of the arch) in the gate pictures, 0–1
  var GATE = { x: .52, y: .53, zoom: 1.45, pushX: .52, pushY: .56, pushZoom: 3.4 };

  /* Keyframes, one per scene.
     cam:   [x, y, zoom]  the point of the painting (0–1) brought to the centre of the screen
     actor: [x, bottom, height, opacity]  x = where the figure's centre stands across the
            screen (0–1); bottom and height are fractions of the screen height
     doors: 0 open … 1 closed
     hold:  ms the autoplay lingers on this scene */
  var FRAMES = {
    storyA: [
      { scene: "house", cam: [.5, .64, 1.02], couple: [.5, 1.0, .46, 1], hold: 4200 },           // arrival: walking up the path
      { scene: "tree", cam: [.6, .55, 1.08], hold: 4500 },                                     // welcome drape
      { scene: "house", cam: [.5, .6, 1.12], couple: [.5, 1.04, .6, 1], hold: 7500 },           // the invitation
      { scene: "house", cam: [.6, .62, 1.55], couple: [.42, 1.3, 1.05, 0],
        groom: [.64, 1.06, .98, 1], bride: [1.6, 1.06, 1.02, 1], hold: 5200 },                 // the groom
      // groom → bride is a camera pan: both stay solid and slide past (off-screen at the ends)
      { scene: "house", cam: [.4, .62, 1.55], groom: [-.6, 1.06, .98, 1],
        bride: [.36, 1.06, 1.02, 1], hold: 5200 },                                             // the bride
      { scene: "stairs", cam: [.55, .42, 1.06], bride: [-.6, 1.06, 1.02, 1], hold: 5000 },      // date, by the stairs
      { scene: "table", cam: [.6, .5, 1.04], hold: 7000 },                                     // itinerary
      { scene: "table", cam: [.72, .6, 1.38], hold: 5500 },                                    // contacts, at the table
      { scene: "tree", cam: [.38, .5, 1.25], hold: 5500 },                                     // location, by the big tree
      { scene: "stairs", cam: [.7, .3, 1.3] }                                                  // RSVP (autoplay stops here)
    ],
    storyB: [
      { scene: "stairs", cam: [.4, .22, 1.2] },                                                // verse, under the sky
      { scene: "house", cam: [.5, .6, 1.1], couple: [.5, 1.02, .56, 1] },                       // thank you
      { scene: "gate", cam: [GATE.x, GATE.y, 1.25], doors: 0 },                                // farewell at the open gate
      { scene: "gate", cam: [GATE.x, GATE.y, GATE.zoom], doors: 1 }                            // the doors swing shut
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
    // (The monogram is a picture, assets/v3/medal.webp: if the initials change, re-run
    //  python tools/make-monogram.py --medal <A> <B> allura assets/v3/medal.webp)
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

  /* ---------- Tracks: one sticky stage scrolled through its keyframes ---------- */
  function Track(node) {
    var frames = FRAMES[node.id];
    var actors = $$(".actor", node).map(function (n) {
      return { name: n.dataset.actor, el: n, ratio: ACTOR_RATIO[n.dataset.actor] };
    });
    // A figure missing from a keyframe keeps its nearest pose, just faded out
    actors.forEach(function (a) {
      var k = a.name, prev = null;
      frames.forEach(function (f, i) {
        if (f[k]) { prev = f[k]; return; }
        var ref = prev;
        for (var j = i + 1; !ref && j < frames.length; j++) if (frames[j][k]) ref = frames[j][k];
        f[k] = ref ? [ref[0], ref[1], ref[2], 0] : [.5, 1, .5, 0];
      });
    });
    this.node = node;
    this.id = node.id;
    this.stage = $(".stage", node);
    this.frames = frames;
    this.scenes = $$(".scene", node).map(function (s) { return { name: s.dataset.scene, el: s, shown: true }; });
    this.actors = actors;
    this.fg = $(".fg", node);
    this.wipe = $(".wipe", node);
    this.caps = $$(".cap", node).map(function (c) {
      return { el: c, at: +c.dataset.at, late: c.hasAttribute("data-late"), o: -1, on: false };
    });
    this.leafL = $(".leaf-l", node);
    this.leafR = $(".leaf-r", node);
    this.cue = $(".v3-cue", node);
    this.top = 0;
    this.p = 0;
    // Snap points: one per scene, so a swipe lands on a scene, never between two
    this.snaps = frames.map(function () {
      var s = el("i", "snap");
      node.appendChild(s);
      return s;
    });
  }

  var W = 0, H = 0, bw = 0, bh = 0;
  var clock = 0;         // seconds, for the ever-moving camera and the couple's walk
  var intro = reduce ? 1 : 0;

  Track.prototype.layout = function () {
    this.node.style.height = Math.round(H * (1 + STEP * (this.frames.length - 1))) + "px";
    this.snaps.forEach(function (s, i) { s.style.top = Math.round(i * STEP * H) + "px"; });
    this.scenes.forEach(function (s) {
      s.el.style.width = bw + "px";
      s.el.style.height = bh + "px";
    });
    this.actors.forEach(function (a) {
      a.el.style.height = H + "px";
      a.el.style.width = H * a.ratio + "px";
    });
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
    this.p = p;
    var F = this.frames, n = F.length;
    var i = Math.min(Math.floor(p), n - 2), t = ease(clamp(p - i, 0, 1));
    if (n === 1) { i = 0; t = 0; }
    var a = F[i], b = F[i + 1] || a;
    // The camera never quite stops: a slow push-in and drift, like the video
    var drift = reduce ? 0 : .5 - .5 * Math.cos(clock * Math.PI * 2 / 16);
    var push = 1 + .035 * drift, sway = Math.sin(clock * Math.PI * 2 / 23) * .012;
    var main = null;

    this.scenes.forEach(function (s) {
      var o = a.scene === s.name && b.scene === s.name ? 1
        : a.scene === s.name ? 1 - t : b.scene === s.name ? t : 0;
      var show = o > .001;
      if (show !== s.shown) { s.el.style.visibility = show ? "visible" : "hidden"; s.shown = show; }
      if (!show) return;
      var c = this.cam(s.name, p), z = c[2] * push;
      if (o >= .5) main = c;
      var tx = clamp(W / 2 - (c[0] + sway) * bw * z, W - bw * z, 0);
      var ty = clamp(H / 2 - c[1] * bh * z, H - bh * z, 0);
      s.el.style.opacity = o;
      s.el.style.transform = "translate3d(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px,0) scale(" + z.toFixed(4) + ")";
    }, this);

    // Between two different paintings, a drift of mist hides the cut
    if (this.wipe) {
      var w = a.scene !== b.scene ? Math.sin(Math.PI * clamp(p - i, 0, 1)) : 0;
      this.wipe.style.opacity = (w * .78).toFixed(3);
      this.wipe.style.visibility = w > .01 ? "visible" : "hidden";
    }

    var walk = reduce ? 0 : Math.sin(clock * Math.PI * 2 / 1.25);
    this.actors.forEach(function (ac) {
      var pa = a[ac.name], pb = b[ac.name];
      var x = lerp(pa[0], pb[0], t), bot = lerp(pa[1], pb[1], t), h = lerp(pa[2], pb[2], t), o = lerp(pa[3], pb[3], t);
      if (ac.name === "couple" && this === tracks[0] && intro < 1) { // walking in after the gate opens
        var k = ease(intro);
        h *= lerp(.8, 1, k);
        o *= k;
      }
      if (o < .005) { if (ac.shown !== false) { ac.el.style.visibility = "hidden"; ac.shown = false; } return; }
      if (ac.shown !== true) { ac.el.style.visibility = "visible"; ac.shown = true; }
      h *= 1 + .03 * drift;                 // slowly coming closer
      var bob = walk * H * .0022 * (ac.name === "couple" ? 1 : .4);
      var cw = h * H * ac.ratio;
      ac.el.style.opacity = o.toFixed(3);
      ac.el.style.transform = "translate3d(" + (x * W - cw / 2).toFixed(1) + "px," + (bot * H - h * H + bob).toFixed(1) +
        "px,0) rotate(" + (walk * .35).toFixed(2) + "deg) scale(" + h.toFixed(4) + ")";
    }, this);

    // Roses in the foreground slide faster than the painting behind: depth
    if (this.fg && main) {
      var fz = .9 + .22 * main[2];
      var fx = (.5 - main[0]) * W * 1.1;
      var fy = Math.max(0, (.55 - main[1]) * H * 1.1);  // looking up: the roses drop out of view
      this.fg.style.transform = "translate3d(" + fx.toFixed(1) + "px," + fy.toFixed(1) + "px,0) scale(" + fz.toFixed(3) + ")";
    }

    if (this.leafL) setLeaves(this.leafL, this.leafR, lerp(a.doors || 0, b.doors || 0, t));

    this.caps.forEach(function (c) {
      var d = Math.abs(p - c.at);
      // data-late: only once the scene has fully arrived (the monogram lands on the shut doors)
      var o = c.late ? clamp((p - c.at + .12) / .12, 0, 1) : clamp(1 - (d - .15) / .3, 0, 1);
      if (Math.abs(o - c.o) < .002) return;
      c.o = o;
      c.el.style.opacity = o.toFixed(3);
      c.el.style.visibility = o > 0 ? "visible" : "hidden";
      c.el.style.transform = "translate3d(0," + ((c.at - p) * 24).toFixed(1) + "px,0)";
      // Words blur into focus once the scene has settled (see .cap.on in v3.css)
      var on = o > .9;
      if (on !== c.on) { c.on = on; c.el.classList.toggle("on", on); }
    });

    if (this.cue) this.cue.style.opacity = clamp(1 - p * 4, 0, 1);
  };

  // The garden gate's door leaves: 1 = shut, 0 = swung open into the garden
  function setLeaves(l, r, shut) {
    var ang = (1 - shut) * 105;
    var vis = ang < 92 ? "visible" : "hidden";
    l.style.visibility = r.style.visibility = vis;
    l.style.transform = "perspective(900px) rotateY(" + ang.toFixed(2) + "deg)";
    r.style.transform = "perspective(900px) rotateY(" + (-ang).toFixed(2) + "deg)";
  }

  var tracks = $$(".track").map(function (n) { return new Track(n); });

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

  function visibleTracks() {
    var y = scroller.scrollTop;
    return tracks.filter(function (tr) { return y + H > tr.top - H * .2 && y < tr.top + tr.node.offsetHeight + H * .2; });
  }
  function update() {
    var y = scroller.scrollTop;
    visibleTracks().forEach(function (tr) {
      tr.render(clamp((y - tr.top) / (H * STEP), 0, tr.frames.length - 1));
    });
  }

  // One loop drives everything while a stage is on screen (the camera keeps drifting)
  var looping = false;
  function loop(now) {
    clock = now / 1000;
    if (!visibleTracks().length || document.hidden) { looping = false; return; }
    update();
    requestAnimationFrame(loop);
  }
  function wake() {
    if (looping) return;
    looping = true;
    requestAnimationFrame(loop);
  }
  scroller.addEventListener("scroll", wake, { passive: true });
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("resize", function () { measure(); update(); });
  // The gallery and guest photos change height as they load: keep story 2's position right
  if (window.ResizeObserver) new ResizeObserver(function () { measure(); wake(); }).observe($(".app"));
  measure();
  update();
  wake();

  /* ---------- Autoplay: the story plays itself until the guest takes over ---------- */
  var auto = { on: false, timer: null, raf: null };
  function setSnap(on) { scroller.classList.toggle("no-snap", !on); }
  function glide(toY, ms, done) {
    var fromY = scroller.scrollTop, t0 = performance.now();
    setSnap(false); // snapping would yank a gradual scroll back to the nearest scene
    (function step(now) {
      var k = clamp((now - t0) / ms, 0, 1);
      scroller.scrollTop = fromY + (toY - fromY) * ease(k);
      if (k < 1 && auto.on) { auto.raf = requestAnimationFrame(step); return; }
      setSnap(true);
      if (k >= 1 && done) done();
    })(t0);
  }
  function scheduleFrom(i) {
    var A = tracks[0], f = A.frames[i];
    if (!auto.on || !f || !f.hold || i + 1 >= A.frames.length) return stopAuto();
    auto.timer = setTimeout(function () {
      glide(A.top + (i + 1) * STEP * H, 1500, function () { scheduleFrom(i + 1); });
    }, f.hold);
  }
  function startAuto() {
    if (reduce) return;
    auto.on = true;
    scheduleFrom(0);
  }
  function stopAuto() {
    if (!auto.on) return;
    auto.on = false;
    clearTimeout(auto.timer);
    cancelAnimationFrame(auto.raf);
    setSnap(true);
  }
  ["touchstart", "wheel", "keydown", "mousedown"].forEach(function (ev) {
    window.addEventListener(ev, stopAuto, { passive: true, capture: true });
  });

  /* ---------- The gate ---------- */
  var gate = $("#v3Gate");
  var world = $("#gateWorld");
  if (KN.guestName) { $("#gateGuest").textContent = KN.guestName; $("#gateTo").hidden = false; }

  // The gate picture is framed like a scene: the arch brought to the centre of the screen
  function gateCam(cx, cy, z) {
    var gw = Math.max(innerWidth, innerHeight * SCENE_RATIO), gh = gw / SCENE_RATIO;
    world.style.width = gw + "px";
    world.style.height = gh + "px";
    var tx = clamp(innerWidth / 2 - cx * gw * z, innerWidth - gw * z, 0);
    var ty = clamp(innerHeight / 2 - cy * gh * z, innerHeight - gh * z, 0);
    world.style.transform = "translate3d(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px,0) scale(" + z + ")";
  }
  function frameGate() { if (!gate.classList.contains("opening")) gateCam(GATE.x, GATE.y, GATE.zoom); }
  frameGate();
  window.addEventListener("resize", frameGate);
  requestAnimationFrame(function () { gate.classList.add("ready"); });

  function startIntro() {
    if (intro >= 1) return;
    var t0 = performance.now();
    (function step(now) {
      intro = clamp((now - t0) / 2800, 0, 1);
      if (intro < 1) requestAnimationFrame(step);
    })(t0);
    wake();
  }

  var opening = false;
  $("#gateOpen").addEventListener("click", function () {
    if (opening) return;
    opening = true;
    KN.emit("kn:gate"); // inside the tap: unlocks sound (wow.js plays the doors)
    KN.buzz([18, 40, 18]);
    KN.playMusic();
    // Like the video: the doors swing into the garden, the monogram floats forward and
    // fades, then the camera walks through the arch into the garden
    gate.classList.add("opening");
    setTimeout(function () { gate.classList.add("mono-out"); }, 1500);
    setTimeout(function () {
      gate.classList.add("push");
      gateCam(GATE.pushX, GATE.pushY, GATE.pushZoom);
    }, 1700);
    setTimeout(function () { KN.open(); measure(); startIntro(); }, 2300);
    setTimeout(function () { gate.classList.add("gone"); }, 2700);
    setTimeout(function () { gate.remove(); startAuto(); }, 3700);
  });
})();
