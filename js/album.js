/* Design v4: photos as paper keepsakes.
   - Memories: a little deck of taped prints. Swipe the top one away and it slips to the
     back of the pile; tap it to see it full size.
   - Guest photos in the garden: prints held on with washi tape.
   - "Open the album": the guests' photos taped into a cloth-bound book. Drag a page with
     a finger and it turns with you (or tap the edges / the arrows).
   The photos themselves still come from main.js (it fills #gallery, #guestStack and
   #pvGrid and owns the lightbox); this file only dresses them.
   Started by boot.js after main.js and v3.js. */
(function () {
  var KN = window.KN, C = window.CONFIG, root = document.documentElement;
  if (!KN || !root.classList.contains("v4")) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var base = (document.currentScript && document.currentScript.src || "").replace(/js\/album\.js.*$/, "") + "assets/v4/";
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TAPES = ["sprig", "sage", "blush", "kraft", "stripe", "jasmine"];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function tape(host, i, cls) {
    var t = el("i", "tape" + (cls ? " " + cls : ""));
    t.style.backgroundImage = "url(" + base + "tape-" + TAPES[i % TAPES.length] + ".webp)";
    t.style.setProperty("--tr", (((i * 37) % 15) - 7) + "deg");
    host.appendChild(t);
    return t;
  }

  /* ---------- Memories: a deck of taped prints ---------- */
  var gal = $("#gallery"), dots = $("#galleryDots");
  var TILT = [-3, 4, -5, 2];
  function arrange(animate) {
    var cards = $$(".polaroid", gal);
    cards.forEach(function (c, k) {
      c.style.zIndex = String(cards.length - k);
      c.style.transition = animate ? "transform .55s cubic-bezier(.2,.8,.2,1), opacity .4s" : "none";
      var r = TILT[(+c.dataset.i || 0) % TILT.length];
      c.style.transform = k === 0 ? "rotate(" + r + "deg)"
        : "translate(" + (k % 2 ? 7 : -7) * Math.min(k, 2) + "px," + (6 * Math.min(k, 2)) + "px) rotate(" + (r + (k % 2 ? 5 : -5)) + "deg)";
      c.style.opacity = k < 3 ? "1" : "0";
      c.style.pointerEvents = k === 0 ? "auto" : "none";
    });
    var top = cards[0];
    $$("i", dots).forEach(function (d, i) { d.classList.toggle("on", top && i === +top.dataset.i); });
  }
  function dressDeck() {
    if (!gal) return;
    gal.classList.add("deck");
    $$(".polaroid", gal).forEach(function (c, i) {
      if (c.dataset.i != null) return;
      c.dataset.i = i;
      tape(c, i, "tape-top");
    });
    arrange(false);
  }
  if (gal) {
    new MutationObserver(dressDeck).observe(gal, { childList: true });
    dressDeck();
    var drag = null, moved = false;
    gal.addEventListener("pointerdown", function (e) {
      var top = gal.querySelector(".polaroid");
      if (!top || !top.contains(e.target)) return;
      drag = { x: e.clientX, y: e.clientY, card: top, id: e.pointerId };
      moved = false;
      top.style.transition = "none";
    });
    gal.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!moved && Math.abs(dx) < 8) return;
      if (!moved && Math.abs(dy) > Math.abs(dx)) { drag = null; return; } // a page swipe, not ours
      moved = true;
      try { drag.card.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
      drag.card.style.transform = "translate(" + dx + "px," + (dy * .3) + "px) rotate(" + (dx / 14) + "deg)";
    });
    function release(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var card = drag.card, dx = (e ? e.clientX : drag.x) - drag.x;
      drag = null;
      if (!moved) return;
      if (Math.abs(dx) > 70) {
        // flick it off, then tuck it in at the back of the pile
        card.style.transition = "transform .35s ease-in";
        card.style.transform = "translate(" + (dx > 0 ? 420 : -420) + "px,30px) rotate(" + (dx > 0 ? 24 : -24) + "deg)";
        setTimeout(function () { gal.appendChild(card); arrange(true); }, 330);
        KN.buzz && KN.buzz(8);
      } else arrange(true);
    }
    gal.addEventListener("pointerup", release);
    gal.addEventListener("pointercancel", release);
    // a swipe is not a tap: don't open the lightbox
    gal.addEventListener("click", function (e) { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  }

  /* ---------- Guest photos in the garden: taped prints ---------- */
  var stack = $("#guestStack");
  function dressStack() {
    $$(".print", stack).forEach(function (p, i) { if (!p.querySelector(".tape")) tape(p, i + 2, "tape-top"); });
  }
  if (stack) { new MutationObserver(dressStack).observe(stack, { childList: true }); dressStack(); }

  /* ---------- The album: a cloth-bound book of taped photos ---------- */
  var view = $("#photosView"), grid = $("#pvGrid"), more = $("#pvMore"), empty = $("#pvEmpty");
  if (!view || !grid) return;
  var album = el("div", "album");
  var book = el("div", "album-book");
  var nav = el("div", "album-nav");
  var prev = el("button", "album-arrow", "‹"), next = el("button", "album-arrow", "›"), count = el("span", "album-count");
  prev.type = next.type = "button";
  prev.setAttribute("aria-label", "‹"); next.setAttribute("aria-label", "›");
  nav.appendChild(prev); nav.appendChild(count); nav.appendChild(next);
  var hint = el("p", "album-hint");
  album.appendChild(book); album.appendChild(nav); album.appendChild(hint);
  $(".pv-body", view).appendChild(album);

  var leaves = [], cur = 0, PER = 2;
  function face(cls) { var f = el("div", "face " + cls); f.appendChild(el("i", "shade")); return f; }
  function coverFront() {
    var f = face("front book-cover");
    var inner = el("div", "cover-inner");
    var m = el("img", "cover-mono"); m.src = base + "mono-gold.webp"; m.alt = "";
    inner.appendChild(m);
    inner.appendChild(el("p", "cover-title", KN.t("guestPhotos")));
    inner.appendChild(el("p", "cover-names", (C.groom || "") + " & " + (C.bride || "")));
    inner.appendChild(el("p", "cover-date", String(C.dateShort || "").replace(/\s/g, "").split(".").join(" · ")));
    f.appendChild(inner);
    f.appendChild(el("p", "cover-hint", KN.t("albumOpen")));
    return f;
  }
  function endpaper(text) {
    var f = face("back endpaper");
    if (text) f.appendChild(el("p", "endpaper-note", text));
    return f;
  }
  function pageFace(tiles, n) {
    var f = face("front page");
    var box = el("div", "page-content" + (tiles.length === 1 ? " single" : ""));
    f.appendChild(box);
    tiles.forEach(function (tile, k) {
      var img = tile.querySelector("img"), who = tile.querySelector("span");
      var p = el("figure", "print-snap print-snap-" + k);
      var ph = el("div", "print-snap-ph");
      var im = el("img"); im.alt = img.alt || ""; im.draggable = false;
      // each print takes its photo's own shape (nothing cropped)
      im.onload = function () { p.classList.toggle("wide", im.naturalWidth > im.naturalHeight * 1.1); };
      im.src = img.currentSrc || img.src;
      ph.appendChild(im);
      p.appendChild(ph);
      if (who && who.textContent) p.appendChild(el("figcaption", "", who.textContent));
      tape(p, n * 2 + k, "tape-a");
      if ((n + k) % 2) tape(p, n * 2 + k + 3, "tape-b");
      p.addEventListener("click", function () { if (!dragged) tile.click(); });
      box.appendChild(p);
    });
    f.appendChild(el("span", "page-no", String(n + 1)));
    return f;
  }
  function lastFace(isEmpty) {
    var f = face("front page last");
    var box = el("div", "last-inner");
    var ic = el("img", "last-icon"); ic.src = base + "icon-camera.webp"; ic.alt = "";
    box.appendChild(ic);
    box.appendChild(el("p", "last-title", isEmpty ? KN.t("guestEmpty") : KN.t("albumAdd")));
    var b = el("button", "btn-v3 btn-v3-solid", KN.t("sharePhotos"));
    b.type = "button";
    b.addEventListener("click", function () { KN.openSheet("upload"); });
    box.appendChild(b);
    f.appendChild(box);
    return f;
  }
  function leaf(front, back) {
    var l = el("div", "page-leaf");
    l.appendChild(front); l.appendChild(back);
    book.appendChild(l);
    return { el: l, p: 0, front: front, back: back };
  }
  var built = "";
  function build() {
    var tiles = $$(".guest-tile", grid);
    var key = tiles.length + "|" + (empty && !empty.hidden) + "|" + KN.lang();
    if (key === built) return;
    built = key;
    var keep = cur;
    book.innerHTML = "";
    leaves = [];
    leaves.push(leaf(coverFront(), endpaper(KN.t("albumNote"))));
    for (var i = 0, n = 0; i < tiles.length; i += PER, n++) leaves.push(leaf(pageFace(tiles.slice(i, i + PER), n), endpaper("")));
    leaves.push(leaf(lastFace(!tiles.length), endpaper("")));
    cur = Math.min(keep, leaves.length - 1);
    leaves.forEach(function (L, i) { setTurn(L, i < cur ? 1 : 0); });
    layer();
    status();
  }
  // which leaf lies on top: the ones not yet turned stack downwards from the current one
  function layer(moving) {
    var n = leaves.length;
    leaves.forEach(function (L, i) {
      L.el.style.zIndex = String(L === moving ? n + 2 : (L.p > .5 ? i + 1 : n - i));
      L.el.style.visibility = L !== moving && (L.p > .999 || i > cur + 1) ? "hidden" : "visible";
    });
  }
  function setTurn(L, p) {
    L.p = p;
    var e = Math.sin(p * Math.PI);
    L.el.style.transform = "rotateY(" + (-180 * p).toFixed(2) + "deg)";
    L.front.style.setProperty("--shade", (p * .55).toFixed(3));
    L.back.style.setProperty("--shade", ((1 - p) * .55).toFixed(3));
    L.el.style.setProperty("--lift", e.toFixed(3));
    // the shadow the lifted page casts on the page beneath it, narrowing as it rises
    book.style.setProperty("--cast", (e * .55).toFixed(3));
    book.style.setProperty("--castw", (Math.cos(p * Math.PI / 2) * 100).toFixed(1) + "%");
  }
  function status() {
    count.textContent = cur === 0 ? "" : cur + " / " + (leaves.length - 1);
    prev.disabled = cur === 0;
    next.disabled = cur >= leaves.length - 1;
    album.classList.toggle("is-open", cur > 0);
    hint.textContent = cur === 0 ? "" : KN.t("albumSwipe");
    // close to the end: fetch the next batch of photos
    if (more && !more.hidden && !more.disabled && cur >= leaves.length - 3) more.click();
  }
  var anim = 0;
  function animate(L, to, done) {
    var from = L.p, t0 = performance.now(), id = ++anim;
    var ms = reduce ? 1 : 260 + 520 * Math.abs(to - from);
    layer(L);
    (function step(now) {
      if (id !== anim) return;
      var k = clamp((now - t0) / ms, 0, 1);
      var e = 1 - Math.pow(1 - k, 3);
      setTurn(L, from + (to - from) * e);
      if (k < 1) return requestAnimationFrame(step);
      layer();
      if (done) done();
    })(t0);
  }
  function turn(dir) {
    if (dir > 0 && cur < leaves.length - 1) { var L = leaves[cur]; cur++; animate(L, 1); KN.buzz && KN.buzz(6); }
    else if (dir < 0 && cur > 0) { cur--; animate(leaves[cur], 0); KN.buzz && KN.buzz(6); }
    status();
  }
  prev.addEventListener("click", function () { turn(-1); });
  next.addEventListener("click", function () { turn(1); });
  document.addEventListener("keydown", function (e) {
    if (view.hidden) return;
    if (e.key === "ArrowRight") turn(1);
    if (e.key === "ArrowLeft") turn(-1);
  });

  // The page follows the finger
  var d = null, dragged = false;
  book.addEventListener("pointerdown", function (e) {
    d = { x: e.clientX, y: e.clientY, t: performance.now(), L: null, dir: 0, w: book.clientWidth };
    dragged = false;
  });
  book.addEventListener("pointermove", function (e) {
    if (!d) return;
    var dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.dir) {
      if (Math.abs(dx) < 10) return;
      if (Math.abs(dy) > Math.abs(dx)) { d = null; return; }
      d.dir = dx < 0 ? 1 : -1;
      if (d.dir > 0 && cur >= leaves.length - 1) { d = null; return; }
      if (d.dir < 0 && cur === 0) { d = null; return; }
      d.L = d.dir > 0 ? leaves[cur] : leaves[cur - 1];
      anim++;
      layer(d.L);
      dragged = true;
      try { book.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
    }
    var p = d.dir > 0 ? clamp(-dx / d.w, 0, 1) : 1 - clamp(dx / d.w, 0, 1);
    setTurn(d.L, p);
  });
  function drop(e) {
    if (!d) return;
    var D = d; d = null;
    if (!D.dir) {
      // a tap on the cover opens it; a tap near the edges turns
      if (cur === 0) return turn(1);
      var r = book.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
      if (e.target.closest && e.target.closest(".print-snap, button")) return;
      if (x > .72) turn(1); else if (x < .28) turn(-1);
      return;
    }
    var v = (e.clientX - D.x) / Math.max(1, performance.now() - D.t); // px per ms
    if (D.dir > 0) {
      if (D.L.p > .35 || v < -.5) { cur++; animate(D.L, 1); } else animate(D.L, 0);
    } else {
      if (D.L.p < .65 || v > .5) { cur--; animate(D.L, 0); } else animate(D.L, 1);
    }
    status();
    setTimeout(function () { dragged = false; }, 0);
  }
  book.addEventListener("pointerup", drop);
  book.addEventListener("pointercancel", drop);

  new MutationObserver(build).observe(grid, { childList: true });
  if (empty) new MutationObserver(build).observe(empty, { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("kn:lang", function () { built = ""; build(); });
  // every visit starts at the closed cover
  new MutationObserver(function () { if (!view.hidden) { cur = 0; built = ""; build(); } }).observe(view, { attributes: true, attributeFilter: ["hidden"] });
  build();
})();
