/* Design v4: the garden as a hand-drawn ink and watercolour illustration.
   The pictures draw themselves in front of the guest: a pen (with a gold glint at its
   tip) traces every line of the gate, then, as the doors swing open, of the whole garden
   behind them; then watercolour blooms into the drawing. When the drawing is finished
   the live layer steps aside and the finished pictures (the same sums, baked by
   tools/v4-prep.py) carry on with the camera of js/v3.js.
   Also: the couple's names are written onto the banner in gold ink, and at night the
   garden is drawn in gold on midnight paper.
   Started by boot.js after v3.js (window.KN, KN.cam). */
(function () {
  var KN = window.KN, C = window.CONFIG;
  var root = document.documentElement;
  if (!KN || !root.classList.contains("v4")) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var base = (document.currentScript && document.currentScript.src || "").replace(/js\/v4\.js.*$/, "") + "assets/v4/world/";
  var NIGHT = parseFloat(getComputedStyle(root).getPropertyValue("--night")) || 0;
  var DPR = Math.min(1.5, window.devicePixelRatio || 1); // the live layers only: light enough for phones to keep up
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function loadImg(src) {
    return new Promise(function (ok, no) {
      var i = new Image();
      i.onload = function () { ok(i); };
      i.onerror = no;
      i.src = src;
    });
  }

  /* ---------- The pen: a WebGL layer that draws a picture in ----------
     ink:  the lines alone (white paper, dark ink)
     time: when the pen reaches each line, 0..1 (greyscale)
     tint: the watercolour alone (white = bare paper) */
  var VS = "attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }";
  var FS = [
    "precision highp float;",
    "varying vec2 v;",
    "uniform sampler2D ink, tm, tint;",
    "uniform vec4 rect;      // the picture on the canvas: x, y (from the top), w, h, in px",
    "uniform vec2 size;      // the canvas, px",
    "uniform float prog, wash, night, ar;",
    "float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
    "float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);",
    "  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }",
    "float fbm(vec2 p){ return .55 * noise(p) + .3 * noise(p * 2.1 + 7.) + .15 * noise(p * 4.3 + 3.); }",
    "void main(){",
    "  vec2 px = vec2(v.x * size.x, (1. - v.y) * size.y);",
    "  vec2 uv = (px - rect.xy) / rect.zw;",
    "  vec3 paper = vec3(.965, .933, .875), sepia = vec3(.231, .161, .102);",
    "  vec3 mid = vec3(.078, .118, .227), gold = vec3(.925, .769, .471);",
    "  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) { gl_FragColor = vec4(mix(paper, mid, night), 1.); return; }",
    "  float a = 1. - texture2D(ink, uv).r;",
    "  float t = texture2D(tm, uv).r;",
    "  float shown = smoothstep(t, t + .006, prog);",
    "  float tip = exp(-abs(prog - t) / .004) * step(t, prog + .002);",
    "  vec3 tn = texture2D(tint, uv).rgb;",
    "  // watercolour blooms in blotches, wet edges first",
    "  float w = 0.;",
    "  if (wash > 0.) { float n = fbm(uv * vec2(ar, 1.) * 5.); w = smoothstep(n * .7, n * .7 + .18, wash * 1.2); }",
    "  vec3 col = mix(vec3(1.), tn, w);",
    "  vec3 day = paper * col;",
    "  day = mix(day, sepia * (.55 + .45 * col), a * shown);",
    "  float amount = (3. - col.r - col.g - col.b) / 3.;",
    "  vec3 nt = mid + amount * .5 * (gold * .55 + mid * .2);",
    "  nt = mix(nt, gold, a * shown);",
    "  vec3 c = mix(day, nt, night);",
    "  c = mix(c, mix(vec3(1., .82, .45), vec3(1., .9, .6), night), clamp(a * tip * 1.3, 0., 1.));",
    "  gl_FragColor = vec4(c, 1.);",
    "}"
  ].join("\n");

  function Pen(canvas, name) {
    var gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!gl) return null;
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var U = {};
    ["ink", "tm", "tint", "rect", "size", "prog", "wash", "night", "ar"].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    function tex(unit, img, fmt, nearest) {
      var t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt, fmt, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var f = nearest ? gl.NEAREST : gl.LINEAR;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    }
    var pen = { ar: 1 };
    pen.ready = Promise.all([loadImg(base + name + "-ink.webp"), loadImg(base + name + "-time.png"), loadImg(base + name + "-tint.webp")])
      .then(function (r) {
        tex(0, r[0], gl.LUMINANCE); tex(1, r[1], gl.LUMINANCE); tex(2, r[2], gl.RGB);
        gl.uniform1i(U.ink, 0); gl.uniform1i(U.tm, 1); gl.uniform1i(U.tint, 2);
        pen.ar = r[0].width / r[0].height;
        gl.uniform1f(U.ar, pen.ar);
      });
    pen.size = function () {
      var w = Math.round(canvas.clientWidth * DPR), h = Math.round(canvas.clientHeight * DPR);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
    };
    // rect: where the picture is, in CSS px relative to the canvas
    pen.draw = function (prog, wash, rect, night) {
      pen.size();
      gl.uniform2f(U.size, canvas.width, canvas.height);
      gl.uniform4f(U.rect, rect[0] * DPR, rect[1] * DPR, rect[2] * DPR, rect[3] * DPR);
      gl.uniform1f(U.prog, prog);
      gl.uniform1f(U.wash, wash);
      gl.uniform1f(U.night, night || 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    pen.free = function () {
      var lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext(); // give the phone its memory back
    };
    return pen;
  }
  function makePen(canvas, name) {
    try { return Pen(canvas, name); } catch (e) { return null; }
  }

  // One timeline: pen 0 → 1 over `draw` ms, then the watercolour over `paint` ms
  function play(pen, opts) {
    // The pen's time only moves on frames that are actually drawn (each counts at most
    // 1/25 s): if the phone stutters while the doors swing, the drawing waits for it
    // instead of jumping ahead and appearing all at once.
    var t = 0, last = null, done = false, stopAt = null;
    function frame(now) {
      if (done) return;
      if (last !== null) t += Math.min(now - last, 40);
      last = now;
      if (stopAt !== null) t = Math.max(t, stopAt); // hurried: jump to the end
      var prog = clamp(t / opts.draw, 0, 1) * 1.03;
      var wash = ease(clamp((t - opts.draw * .82) / opts.paint, 0, 1));
      var rect = opts.rect();
      if (rect) pen.draw(prog, wash, rect, opts.night);
      if (t >= opts.draw * .82 + opts.paint) { done = true; opts.end(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return { hurry: function () { stopAt = opts.draw * .82 + opts.paint; } };
  }
  /* ---------- The gate draws itself ---------- */
  var gate = $("#v3Gate");
  var gateScene = gate && $(".gate-scene", gate);
  var gateFrame = gateScene && $(".gate-frame", gateScene);
  function showGate() { if (gate) gate.classList.add("drawn"); }
  // after dark the gate is gold ink on midnight paper too (both the opening one and the
  // one that shuts at the end); the pen draws it before it is shown, so no day gate flashes
  if (NIGHT > .5) {
    Array.prototype.forEach.call(document.querySelectorAll(".gate-scene img"), function (im) {
      im.src = im.getAttribute("src").replace(/(gate-frame|leaf-l|leaf-r)\.webp/, "$1-night.webp");
    });
  }
  if (gate && gateFrame && !reduce) {
    var gcv = document.createElement("canvas");
    gcv.className = "pen-layer pen-gate";
    gate.insertBefore(gcv, gateScene.nextSibling);
    var gpen = makePen(gcv, "gate");
    if (!gpen) { gcv.remove(); showGate(); }
    else {
      var gdone = false, gplay = null;
      var finishGate = function () {
        if (gdone) return;
        gdone = true;
        showGate();                          // the finished picture underneath…
        setTimeout(function () {             // …and the live layer fades off it
          gcv.classList.add("off");
          setTimeout(function () { gcv.remove(); gpen.free(); }, 700);
        }, 60);
      };
      gpen.ready.then(function () {
        if (gate.classList.contains("opening")) return finishGate();
        gate.classList.add("drawing");
        gplay = play(gpen, {
          draw: 3600, paint: 1500, night: NIGHT > .5 ? 1 : 0,
          rect: function () {
            var r = gateFrame.getBoundingClientRect(), c = gcv.getBoundingClientRect();
            return [r.left - c.left, r.top - c.top, r.width, r.height];
          },
          end: finishGate
        });
      }, function () { gcv.remove(); showGate(); });
      // tapped before the drawing finished: complete it at once
      document.addEventListener("kn:gate", function () { if (gplay) gplay.hurry(); finishGate(); });
    }
  } else showGate();

  /* ---------- The garden draws itself behind the opening doors ----------
     Only the slice of the garden a phone sees at the start (CROP, a fraction of its width)
     is drawn live: a fraction of the memory, so iPhones keep up. If the phone's graphics
     give out anyway (lost context, no WebGL, textures too slow), the finished garden is
     revealed softly from the path upwards instead: never blank, never a sudden pop. */
  var CROP = [.3, .7];
  // the camera tour (js/v3.js) waits until the garden is drawn
  var drawn; KN.whenDrawn = new Promise(function (ok) { drawn = ok; });
  setTimeout(function () { drawn(); }, 30000); // never wait forever
  var stage = $("#world .stage");
  var worldEl = $("#worldPic");
  function softReveal() {
    if (!stage) return;
    stage.classList.remove("drawing");
    stage.classList.add("revealing");
    setTimeout(function () { stage.classList.remove("revealing"); }, 2600);
  }
  if (!(stage && worldEl && !reduce && !/[?&]preview=1/.test(location.search))) drawn();
  else {
    var wcv = document.createElement("canvas");
    wcv.className = "pen-layer pen-world";
    var clip = $(".world-clip", stage);
    stage.insertBefore(wcv, clip.nextSibling);
    var wpen = makePen(wcv, "world");
    if (!wpen) { wcv.remove(); drawn(); }
    else {
      stage.classList.add("drawing");
      var started = false, ready = false, frames = 0, gaveUp = false;
      var giveUp = function (why) {
        if (gaveUp) return;
        gaveUp = true;
        window.__penWhy = String(why && why.type || why || "?"); // for testing
        wcv.remove();
        try { wpen.free(); } catch (e) { /* ok */ }
        softReveal();
        setTimeout(drawn, 2400);
      };
      wcv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); giveUp("lost"); });
      var rect = function () {
        var cam = KN.cam;
        if (!cam) return null;
        return [cam.tx + CROP[0] * cam.bw, cam.ty, (CROP[1] - CROP[0]) * cam.bw, cam.bh];
      };
      wpen.ready.then(function () {
        ready = true;
        // a blank sheet straight away, so the finished garden never flashes first
        if (!started && KN.cam) wpen.draw(0, 0, rect(), NIGHT > .5 ? 1 : 0);
      }, giveUp);
      var start = function () {
        if (started || gaveUp) return;
        started = true;
        if (!ready) {
          // still downloading: wait a moment, then reveal rather than leave it blank
          var waited = setTimeout(function () { giveUp("slow"); }, 1500);
          wpen.ready.then(function () { clearTimeout(waited); if (!gaveUp) run(); });
          return;
        }
        run();
      };
      var run = function () {
        play(wpen, {
          draw: 8000, paint: 2600, night: NIGHT > .5 ? 1 : 0,
          rect: function () { frames++; return rect(); },
          end: function () {
            if (gaveUp) return;
            stage.classList.remove("drawing");  // the couple and the finished garden appear…
            setTimeout(drawn, 1200);
            wcv.classList.add("off");          // …as the live layer fades away
            setTimeout(function () { wcv.remove(); wpen.free(); }, 900);
          }
        });
      };
      // the pen starts the moment the doors begin to part: the first lines appear in the gap
      document.addEventListener("kn:gate", start);
    }
  }
  /* ---------- The names, written onto the banner in gold ink ---------- */
  var BANNER = { left: 34.4, top: 21.4, width: 5.5, height: 40.8 }; // % of the garden
  var NS = "http://www.w3.org/2000/svg";
  var names = document.createElementNS(NS, "svg");
  names.setAttribute("class", "banner-names");
  names.setAttribute("viewBox", "0 0 100 400");
  names.setAttribute("aria-hidden", "true");
  names.style.left = BANNER.left + "%";
  names.style.top = BANNER.top + "%";
  names.style.width = BANNER.width + "%";
  names.style.height = BANNER.height + "%";
  worldEl && worldEl.appendChild(names);
  function fit(text, max) { return Math.min(max, 150 / Math.max(3, String(text).length) * 1.9); }
  function renderNames() {
    var g = C.groom || "", b = C.bride || "";
    names.innerHTML =
      '<text class="bn-small" x="50" y="118">' + esc(KN.t("welcome")) + "</text>" +
      '<line class="bn-rule" x1="30" y1="132" x2="70" y2="132"/>' +
      '<text class="bn-name" x="50" y="190" font-size="' + fit(g, 30).toFixed(1) + '">' + esc(g) + "</text>" +
      '<text class="bn-amp" x="50" y="228">&amp;</text>' +
      '<text class="bn-name" x="50" y="275" font-size="' + fit(b, 30).toFixed(1) + '">' + esc(b) + "</text>" +
      '<line class="bn-rule" x1="30" y1="300" x2="70" y2="300"/>';
    if (written) names.classList.add("written", "instant");
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var written = false;
  renderNames();
  document.addEventListener("kn:lang", renderNames);
  // written as the camera settles on the banner (stop 1; it has no caption of its own)
  var watch = setInterval(function () {
    var p = KN.cam && KN.cam.p;
    if (p == null || Math.abs(p - 1) > .12) return;
    clearInterval(watch);
    written = true;
    names.classList.add("written");
  }, 150);
  // the camera can skip the banner (menu, wedding day): write them anyway after a while
  setTimeout(function () { if (!written) { clearInterval(watch); written = true; names.classList.add("written"); } }, 30000);

})();
