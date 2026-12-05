/* The "wow" layer: sound design, tilt-to-shine foil, gatefold card, hand-written names,
   touch petals, time-of-day light, countdown finale petals and the footer bloom.
   Loaded after main.js (see boot.js); reacts to the kn:* events main.js emits. */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var C = window.CONFIG;
  var root = document.documentElement;
  var reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  // Site root, so asset paths work wherever the page is served from
  var self = document.currentScript && document.currentScript.src;
  var base = self ? self.replace(/js\/wow\.js(\?.*)?$/, "") : "";

  /* ================= Sound design (synthesised — no audio files) ================= */
  var actx = null, master = null, noiseBuf = null;
  function audio() {
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = 0.55;
      master.connect(actx.destination);
    }
    if (actx.state === "suspended") actx.resume();
    return actx;
  }
  function noise(dur, o) {
    var a = audio();
    if (!a) return;
    if (!noiseBuf) {
      noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var src = a.createBufferSource();
    src.buffer = noiseBuf;
    var f = a.createBiquadFilter();
    f.type = o.type || "bandpass";
    f.frequency.value = o.freq || 2000;
    f.Q.value = o.q || 0.8;
    var g = a.createGain();
    var t0 = a.currentTime + (o.delay || 0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.2, t0 + (o.attack || 0.02));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0, Math.random() * 1.2, dur + 0.05);
  }
  function tone(freq, dur, o) {
    var a = audio();
    if (!a) return;
    o = o || {};
    var osc = a.createOscillator();
    osc.type = o.type || "sine";
    osc.frequency.value = freq;
    var g = a.createGain();
    var t0 = a.currentTime + (o.delay || 0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.1, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
  // A wooden hinge: a slow pulse train through a resonant filter (stick-slip friction)
  function creak(delay, dur, k) {
    var a = audio();
    if (!a) return;
    k = k || 1;
    var t0 = a.currentTime + delay;
    var osc = a.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(31 * k, t0);
    osc.frequency.linearRampToValueAtTime(18 * k, t0 + dur);
    var f = a.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 7;
    f.frequency.setValueAtTime(620 * k, t0);
    f.frequency.linearRampToValueAtTime(1020 * k, t0 + dur);
    var g = a.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.3);
    g.gain.setValueAtTime(0.2, t0 + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    var lfo = a.createOscillator(), depth = a.createGain();
    lfo.frequency.value = 6.5;
    depth.gain.value = 0.07;
    lfo.connect(depth); depth.connect(g.gain);
    osc.connect(f); f.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
    lfo.start(t0); lfo.stop(t0 + dur + 0.05);
  }

  var sfx = {
    // Design v3's gate: the latch, two heavy doors creaking open, air rushing in, then a chime
    gate: function () {
      tone(68, 0.3, { type: "triangle", vol: 0.24 });
      noise(0.08, { type: "highpass", freq: 1900, vol: 0.32, attack: 0.003 });
      creak(0.18, 1.7, 1);
      creak(0.32, 1.5, 1.22);
      noise(1.8, { freq: 520, q: 0.4, vol: 0.07, attack: 0.6, delay: 0.4 });
      setTimeout(function () { sfx.chime(); }, 1500);
    },
    // Flowers brushed aside, wax seal cracking, flap lifting, card sliding out
    opening: function () {
      noise(0.6, { freq: 3200, q: 0.6, vol: 0.16, attack: 0.12 });
      noise(0.45, { freq: 1800, q: 0.9, vol: 0.09, attack: 0.08, delay: 0.15 });
      noise(0.11, { type: "highpass", freq: 2600, vol: 0.45, attack: 0.003, delay: 0.32 });
      tone(105, 0.18, { type: "triangle", vol: 0.22, delay: 0.32 });
      noise(0.07, { type: "highpass", freq: 3600, vol: 0.28, attack: 0.002, delay: 0.4 });
      noise(0.55, { freq: 900, q: 0.7, vol: 0.12, attack: 0.15, delay: 0.6 });
      noise(0.7, { freq: 1400, q: 0.5, vol: 0.07, attack: 0.25, delay: 1.15 });
    },
    // A soft bell when the scratch card reveals the names
    chime: function () {
      tone(659.25, 2.4, { vol: 0.06 });
      [1318.5, 1975.5, 2637].forEach(function (f, i) { tone(f, 2.2 - i * 0.4, { vol: 0.09 / (i + 1), delay: i * 0.06 }); });
    },
    scratch: (function () {
      var last = 0;
      return function (dist) {
        var now = performance.now();
        if (now - last < 55) return;
        last = now;
        noise(0.07, { freq: 5200, q: 1.4, vol: Math.min(0.11, 0.03 + (dist || 0) / 400), attack: 0.005 });
      };
    })()
  };

  // Music fades in rather than starting abruptly (iOS fixes media volume, so it simply plays there)
  function fadeInMusic() {
    var m = $("#bgm");
    if (!m) return;
    m.volume = 0;
    var t0 = performance.now();
    (function step() {
      var k = Math.min(1, (performance.now() - t0) / 3000);
      try { m.volume = k; } catch (e) { return; }
      if (k < 1) requestAnimationFrame(step);
    })();
  }

  /* ================= Tilt: cards lean, gold foil catches the light ================= */
  var tilt = { x: 0, y: 0, tx: 0, ty: 0, running: false };
  function tiltLoop() {
    tilt.x += (tilt.tx - tilt.x) * 0.08;
    tilt.y += (tilt.ty - tilt.y) * 0.08;
    root.style.setProperty("--tilt-x", tilt.x.toFixed(3));
    root.style.setProperty("--tilt-y", tilt.y.toFixed(3));
    requestAnimationFrame(tiltLoop);
  }
  function startTilt() {
    if (tilt.running || reduce) return;
    tilt.running = true;
    root.classList.add("tilt");
    requestAnimationFrame(tiltLoop);
  }
  function onOrient(e) {
    if (e.gamma == null) return;
    tilt.tx = Math.max(-1, Math.min(1, e.gamma / 22));        // left–right
    tilt.ty = Math.max(-1, Math.min(1, (e.beta - 50) / 22));  // forward–back from a natural holding angle
    startTilt();
  }
  var needsPermission = !!(window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === "function");
  function requestTilt() {
    if (!needsPermission) return Promise.resolve(true);
    return DeviceOrientationEvent.requestPermission().then(function (s) {
      if (s === "granted") { window.addEventListener("deviceorientation", onOrient); return true; }
      return false;
    }, function () { return false; });
  }
  if (!reduce && window.DeviceOrientationEvent && !needsPermission) window.addEventListener("deviceorientation", onOrient);
  // Desktop: the light follows the mouse
  window.addEventListener("pointermove", function (e) {
    if (e.pointerType !== "mouse" || reduce) return;
    tilt.tx = (e.clientX / innerWidth - 0.5) * 2;
    tilt.ty = (e.clientY / innerHeight - 0.5) * 2;
    startTilt();
  }, { passive: true });

  // iPhones ask permission for motion; offer it with a small chip rather than an abrupt prompt
  var chip = $("#tiltChip");
  if (chip && needsPermission && !reduce) {
    chip.hidden = false;
    chip.addEventListener("click", function () {
      requestTilt().then(function (ok) { chip.hidden = true; if (ok) startTilt(); });
    });
  }

  /* ================= Gatefold: the invitation opens like two paper doors ================= */
  var panel = $(".panel");
  var foldSeal = $("#foldSeal");
  if (foldSeal) foldSeal.textContent = C.groom.charAt(0) + "&" + C.bride.charAt(0);
  if (panel && "IntersectionObserver" in window && !reduce) {
    var foldIO = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      foldIO.disconnect();
      setTimeout(function () { panel.classList.add("unfolded"); }, 350);
      setTimeout(function () { noise(0.6, { freq: 1100, q: 0.6, vol: 0.1, attack: 0.2, delay: 0.3 }); }, 0);
    }, { threshold: 0.35 });
    foldIO.observe(panel);
  } else if (panel) {
    panel.classList.add("unfolded");
  }

  /* ================= Hand-written names on the cover ================= */
  var nameHost = $(".cover .names-light");
  var font = null, fontFailed = false;
  if (nameHost && !reduce) {
    nameHost.classList.add("hw-pending"); // hide until written (or revealed if the font can't load)
    var s = document.createElement("script");
    s.src = base + "js/vendor/opentype-1.3.4.min.js";
    s.onload = function () {
      window.opentype.load(base + "assets/fonts/GreatVibes-Regular.ttf", function (err, f) {
        if (err) { fontFailed = true; return; }
        font = f;
      });
    };
    s.onerror = function () { fontFailed = true; };
    document.head.appendChild(s);
  }

  var NS = "http://www.w3.org/2000/svg";
  function writeName(span, delay, dur) {
    var text = span.textContent.trim();
    if (!text) return;
    var size = parseFloat(getComputedStyle(span).fontSize);
    var path = font.getPath(text, 0, 0, size);
    var bb = path.getBoundingBox();
    var pad = size * 0.12;
    var w = bb.x2 - bb.x1 + pad * 2, h = bb.y2 - bb.y1 + pad * 2;

    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "hw");
    svg.setAttribute("viewBox", (bb.x1 - pad) + " " + (bb.y1 - pad) + " " + w + " " + h);
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    svg.setAttribute("aria-hidden", "true");
    var defs = document.createElementNS(NS, "defs");
    var grad = document.createElementNS(NS, "linearGradient");
    grad.setAttribute("id", "hwFoil" + delay);
    grad.setAttribute("x1", "0"); grad.setAttribute("y1", "0"); grad.setAttribute("x2", "1"); grad.setAttribute("y2", "1");
    [["0", "#0f3b2e"], ["0.55", "#16503f"], ["1", "#0f3b2e"]].forEach(function (st) {
      var stop = document.createElementNS(NS, "stop");
      stop.setAttribute("offset", st[0]);
      stop.setAttribute("stop-color", st[1]);
      grad.appendChild(stop);
    });
    defs.appendChild(grad);
    svg.appendChild(defs);

    var p = document.createElementNS(NS, "path");
    p.setAttribute("d", path.toPathData(2));
    p.setAttribute("pathLength", "1");
    p.setAttribute("fill", "url(#hwFoil" + delay + ")");
    p.setAttribute("stroke", "#a07a30");
    p.setAttribute("stroke-width", (size * 0.012).toFixed(2));
    p.style.setProperty("--hw-dur", dur + "s");
    p.style.setProperty("--hw-delay", delay + "s");
    svg.appendChild(p);
    span.appendChild(svg);
    requestAnimationFrame(function () { requestAnimationFrame(function () { svg.classList.add("go"); }); });
    return dur + delay;
  }

  function writeNames() {
    if (!nameHost) return;
    if (!font) {
      // Give the font a moment; if it can't load, just show the names
      if (!fontFailed && (writeNames.tries = (writeNames.tries || 0) + 1) < 25) return setTimeout(writeNames, 100);
      nameHost.classList.remove("hw-pending");
      return;
    }
    var spans = nameHost.querySelectorAll("[data-c]");
    nameHost.classList.add("hw-writing");
    nameHost.classList.remove("hw-pending");
    var end = 0;
    if (spans[0]) end = writeName(spans[0], 0.4, 1.9) || end;
    if (spans[1]) end = writeName(spans[1], 2.0, 1.9) || end;
    // Hand back to the live (shimmering) text once the ink has settled
    setTimeout(function () {
      nameHost.classList.add("hw-done");
      setTimeout(function () {
        nameHost.classList.remove("hw-writing", "hw-done");
        Array.prototype.forEach.call(nameHost.querySelectorAll("svg.hw"), function (n) { n.remove(); });
      }, 900);
    }, (end + 0.9) * 1000);
  }

  /* ================= Petals: a flurry where you touch, a swirl when you scroll fast ================= */
  function burst(x, y, n, spread) {
    var layer = $(".petals");
    if (!layer || reduce) return;
    for (var i = 0; i < n; i++) {
      var p = document.createElement("i");
      p.className = "petal-burst";
      p.style.left = x + "px";
      p.style.top = y + "px";
      var ang = Math.random() * Math.PI * 2, dist = (spread || 40) + Math.random() * 70;
      p.style.setProperty("--bx", (Math.cos(ang) * dist).toFixed(0) + "px");
      p.style.setProperty("--by", (Math.sin(ang) * dist - 30).toFixed(0) + "px");
      p.style.setProperty("--fall", (140 + Math.random() * 180).toFixed(0) + "px");
      p.style.setProperty("--rot", (Math.random() * 720 - 360).toFixed(0) + "deg");
      p.style.setProperty("--s", (7 + Math.random() * 5).toFixed(1) + "px");
      layer.appendChild(p);
      setTimeout(p.remove.bind(p), 2700);
    }
  }
  document.addEventListener("pointerdown", function (e) {
    if (e.target.closest("button, a, input, textarea, select, label, canvas, .sheet, .lightbox, .nav, .music-player, .lang-toggle, .envelope-screen, .gate")) return;
    burst(e.clientX, e.clientY, 7);
  }, { passive: true });
  var scroller = (window.KN && KN.scroller) || $("#scroller"), lastY = 0, lastT = 0, lastGust = 0;
  if (scroller) scroller.addEventListener("scroll", function () {
    var now = performance.now(), y = scroller.scrollTop;
    var v = Math.abs(y - lastY) / Math.max(1, now - lastT);   // px per ms
    lastY = y; lastT = now;
    if (v > 2.2 && now - lastGust > 500) {
      lastGust = now;
      burst(innerWidth * (0.15 + Math.random() * 0.7), 10, 3, 20);
    }
  }, { passive: true });

  /* ================= Light that follows the guest's time of day ================= */
  var hour = new Date().getHours();
  root.classList.add(hour >= 5 && hour < 11 ? "tod-morning" : hour < 17 ? "tod-day" : hour < 20 ? "tod-evening" : "tod-night");
  var light = document.createElement("div");
  light.className = "daylight";
  light.setAttribute("aria-hidden", "true");
  document.body.appendChild(light);

  /* ================= Footer: the garland unfurls, a last line fades in ================= */
  var footer = $(".footer");
  if (footer && "IntersectionObserver" in window && !reduce) {
    var fIO = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      fIO.disconnect();
      footer.classList.add("bloomed");
    }, { threshold: 0.4 });
    fIO.observe(footer);
  } else if (footer) {
    footer.classList.add("bloomed");
  }

  /* ================= Wiring to the invitation's moments ================= */
  document.addEventListener("kn:seal", function () {
    // Still inside the guest's tap: unlock audio
    audio();
    sfx.opening();
    fadeInMusic();
  });
  /* ================= The garden's ambience (design v3) =================
     A soft breeze and the odd bird under the music, synthesised (no files to download).
     It follows the music: pausing the music quiets the garden too. */
  var amb = { on: false, gain: null, timer: null };
  function chirp(t0, base) {
    var a = actx, o = a.createOscillator(), g = a.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(base, t0);
    o.frequency.exponentialRampToValueAtTime(base * 1.45, t0 + .05);
    o.frequency.exponentialRampToValueAtTime(base * .9, t0 + .11);
    g.gain.setValueAtTime(.0001, t0);
    g.gain.exponentialRampToValueAtTime(.05, t0 + .015);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + .13);
    o.connect(g); g.connect(amb.gain);
    o.start(t0); o.stop(t0 + .15);
  }
  function birdSong() {
    if (!amb.on || !actx) return;
    var t = actx.currentTime + .05, base = 2600 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 4);
    for (var i = 0; i < n; i++) chirp(t + i * (.13 + Math.random() * .06), base * (1 + (Math.random() - .5) * .12));
    amb.timer = setTimeout(birdSong, 4500 + Math.random() * 7000);
  }
  function startAmbience() {
    var a = audio();
    if (!a || amb.gain) return;
    amb.gain = a.createGain();
    amb.gain.gain.value = 0.0001;
    amb.gain.connect(master);
    // breeze: noise through a low filter whose level drifts slowly
    if (!noiseBuf) noise(.01, { vol: .0002 });
    var src = a.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520; lp.Q.value = .3;
    var g = a.createGain(); g.gain.value = .05;
    var lfo = a.createOscillator(), depth = a.createGain();
    lfo.frequency.value = .09; depth.gain.value = .03;
    lfo.connect(depth); depth.connect(g.gain);
    src.connect(lp); lp.connect(g); g.connect(amb.gain);
    src.start(); lfo.start();
    setAmbience(true);
  }
  function setAmbience(on) {
    if (!amb.gain) return;
    amb.on = on;
    var t = actx.currentTime;
    amb.gain.gain.cancelScheduledValues(t);
    amb.gain.gain.setValueAtTime(Math.max(.0001, amb.gain.gain.value), t);
    amb.gain.gain.exponentialRampToValueAtTime(on ? .9 : .0001, t + (on ? 3 : .8));
    clearTimeout(amb.timer);
    if (on) amb.timer = setTimeout(birdSong, 2500);
  }
  var bgm = $("#bgm");
  if (bgm) {
    bgm.addEventListener("pause", function () { setAmbience(false); });
    bgm.addEventListener("play", function () { if (amb.gain) setAmbience(true); });
  }
  /* Kompang, like the couple's arrival at a real majlis: frame drums, "pak-pak-bung" */
  function drum(t0, slap) {
    var a = actx;
    if (slap) { // the bright slap at the rim
      noise(.09, { freq: 2300, q: 1.2, vol: .22, attack: .002, delay: t0 - a.currentTime });
      tone(390, .08, { type: "triangle", vol: .06, delay: t0 - a.currentTime });
    } else {    // the deep open tone in the middle
      var o = a.createOscillator(), g = a.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(150, t0);
      o.frequency.exponentialRampToValueAtTime(85, t0 + .18);
      g.gain.setValueAtTime(.0001, t0);
      g.gain.exponentialRampToValueAtTime(.32, t0 + .005);
      g.gain.exponentialRampToValueAtTime(.0001, t0 + .32);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + .35);
      noise(.05, { freq: 700, q: .8, vol: .08, attack: .002, delay: t0 - a.currentTime });
    }
  }
  function kompang() {
    var a = audio();
    if (!a) return;
    var beat = .19, t = a.currentTime + .05;
    // two drummers, slightly apart, playing the same "pak pak bung · pak pak bung bung" twice
    var pattern = [1, 1, 0, -1, 1, 1, 0, 0];
    for (var rep = 0; rep < 2; rep++) {
      pattern.forEach(function (p, i) {
        if (p < 0) return;
        var at = t + (rep * pattern.length + i) * beat;
        drum(at, p === 1);
        drum(at + .012, p === 1);
      });
    }
  }
  function petalShower() {
    for (var i = 0; i < 6; i++) {
      (function (k) {
        setTimeout(function () { burst(innerWidth * (.1 + Math.random() * .8), -20, 10, 90); }, k * 220);
      })(i);
    }
  }
  var kompangDone = false;
  document.addEventListener("kn:scene", function (e) {
    if (e.detail === 3 && !kompangDone) { // the camera reaches the groom (then the bride)
      kompangDone = true;
      petalShower();
      if (amb.on) kompang();
    }
  });

  // a very soft chime as each scene of the garden settles
  var lastChime = 0;
  document.addEventListener("kn:scene", function (e) {
    if (e.detail === 3) return; // the kompang plays there
    if (!amb.on || performance.now() - lastChime < 1500) return;
    lastChime = performance.now();
    tone(1568, 1.6, { vol: .025 });
    tone(2349, 1.3, { vol: .015, delay: .07 });
  });

  // The gate film brings its own sound (doors, birds): just unlock audio and fade the music in
  document.addEventListener("kn:gatevideo", function () {
    audio();
    fadeInMusic();
  });
  document.addEventListener("kn:gate", function () {
    audio();
    sfx.gate();
    fadeInMusic();
    startAmbience();
  });
  document.addEventListener("kn:scratch", function (e) { sfx.scratch(e.detail); });
  document.addEventListener("kn:reveal", function () { sfx.chime(); });
  document.addEventListener("kn:open", function () { setTimeout(writeNames, 650); });
  document.addEventListener("kn:finale", function () {
    sfx.chime();
    var box = $("#countdown");
    var r = box ? box.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
    for (var i = 0; i < 4; i++) {
      setTimeout(function () { burst(r.left + r.width * Math.random(), r.top + r.height / 2, 8, 60); }, i * 180);
    }
  });
})();
