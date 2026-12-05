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

  /* ---------- The album: a cloth-bound book of taped photos ----------
     The page turn is StPageFlip (js/vendor/page-flip-2.0.7.js, MIT): the paper bends
     under the finger, with light and shadow across the curl, and the turned page lands
     on the stack instead of vanishing. One page at a time on a phone. */
  var view = $("#photosView"), grid = $("#pvGrid"), more = $("#pvMore"), empty = $("#pvEmpty");
  if (!view || !grid) return;
  var album = el("div", "album");
  var stage = el("div", "album-stage");
  var nav = el("div", "album-nav");
  var prev = el("button", "album-arrow", "‹"), next = el("button", "album-arrow", "›"), count = el("span", "album-count");
  prev.type = next.type = "button";
  prev.setAttribute("aria-label", "‹"); next.setAttribute("aria-label", "›");
  nav.appendChild(prev); nav.appendChild(count); nav.appendChild(next);
  var hint = el("p", "album-hint");
  album.appendChild(stage); album.appendChild(nav); album.appendChild(hint);
  $(".pv-body", view).appendChild(album);

  var PER = 2, flip = null, pageCount = 0, photoPages = 0, wasDragged = false;
  function page(cls, hard) {
    var p = el("div", "album-page " + cls);
    if (hard) p.setAttribute("data-density", "hard");
    return p;
  }
  function coverFront() {
    var f = page("book-cover", true);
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
    var f = page("endpaper");
    if (text) f.appendChild(el("p", "endpaper-note", text));
    return f;
  }
  function photoPage(tiles, n) {
    var f = page("paper-page");
    var box = el("div", "page-content" + (tiles.length === 1 ? " single" : ""));
    f.appendChild(box);
    tiles.forEach(function (tile, k) {
      var img = tile.querySelector("img"), who = tile.querySelector("span");
      var p = el("figure", "print-snap print-snap-" + k);
      var ph = el("div", "print-snap-ph");
      var im = el("img"); im.alt = img.alt || ""; im.draggable = false;
      im.onload = function () { p.classList.toggle("wide", im.naturalWidth > im.naturalHeight * 1.1); };
      im.src = img.currentSrc || img.src;
      ph.appendChild(im);
      p.appendChild(ph);
      if (who && who.textContent) p.appendChild(el("figcaption", "", who.textContent));
      tape(p, n * 2 + k, "tape-a");
      p.addEventListener("click", function () { if (!wasDragged) tile.click(); });
      box.appendChild(p);
    });
    f.appendChild(el("span", "page-no", String(n + 1)));
    return f;
  }
  function lastPage(isEmpty) {
    var f = page("paper-page last");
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
  function backCover() {
    var f = page("book-cover back-cover", true);
    var m = el("img", "cover-mono small"); m.src = base + "mono-gold.webp"; m.alt = "";
    f.appendChild(m);
    return f;
  }

  var built = "";
  function build() {
    var tiles = $$(".guest-tile", grid);
    var key = tiles.length + "|" + (empty && !empty.hidden) + "|" + KN.lang();
    if (key === built || view.hidden) return;
    built = key;
    var at = flip ? flip.getCurrentPageIndex() : 0;
    if (flip) { try { flip.destroy(); } catch (e) { /* ok */ } flip = null; }
    stage.innerHTML = "";
    // the book around the pages: cover board, cloth spine, page edges, and the pile of
    // pages already turned (StPageFlip only draws the page in hand)
    var body = el("div", "album-body");
    body.appendChild(el("i", "ab-board"));
    body.appendChild(el("i", "ab-edges"));
    body.appendChild(el("i", "ab-turned"));
    body.appendChild(el("i", "ab-spine"));
    var bookEl = el("div", "album-book");
    body.appendChild(bookEl);
    stage.appendChild(body);
    var pages = [coverFront(), endpaper(KN.t("albumNote"))];
    for (var i = 0, n = 0; i < tiles.length; i += PER, n++) pages.push(photoPage(tiles.slice(i, i + PER), n));
    pages.push(lastPage(!tiles.length));
    if (pages.length % 2) pages.push(endpaper(""));
    pages.push(backCover());
    pages.forEach(function (p) { bookEl.appendChild(p); });
    pageCount = pages.length;
    photoPages = Math.ceil(tiles.length / PER);
    var w = Math.min(Math.round(window.innerWidth * .8), 380), h = Math.round(w * 1.42);
    body.style.width = w + "px"; body.style.height = h + "px";
    if (!window.St || reduce) {           // no library: pages simply stack, one at a time
      bookEl.classList.add("no-flip");
      return status(0);
    }
    flip = new St.PageFlip(bookEl, {
      width: w, height: h, size: "fixed",
      usePortrait: true, showCover: true,
      drawShadow: true, maxShadowOpacity: .55,
      flippingTime: 1000, startZIndex: 2,
      mobileScrollSupport: false, swipeDistance: 24,
      showPageCorners: true, disableFlipByClick: true, clickEventForward: true
    });
    flip.loadFromHTML(pages);
    flip.on("flip", function (e) { status(e.data); KN.buzz && KN.buzz(6); });
    flip.on("changeState", function (e) { if (e.data === "user_fold" || e.data === "flipping") wasDragged = true; if (e.data === "read") setTimeout(function () { wasDragged = false; }, 50); });
    if (at) flip.turnToPage(Math.min(at, pageCount - 1));
    status(flip.getCurrentPageIndex());
  }
  function status(i) {
    // pages: 0 cover, 1 endpaper, 2… photos
    count.textContent = i < 2 || !photoPages ? "" : Math.min(i - 1, photoPages) + " / " + photoPages;
    prev.disabled = i <= 0;
    next.disabled = i >= pageCount - 1;
    hint.textContent = i <= 0 ? KN.t("albumOpen") : KN.t("albumSwipe");
    album.classList.toggle("is-open", i > 0);
    // the pile on the left grows as pages are turned, the one on the right shrinks
    album.style.setProperty("--turned", Math.min(7, Math.max(0, i - 1) * .9).toFixed(1) + "px");
    album.style.setProperty("--left", Math.min(7, Math.max(1, pageCount - i - 2) * .9).toFixed(1) + "px");
    if (more && !more.hidden && !more.disabled && i >= pageCount - 4) more.click();
  }
  prev.addEventListener("click", function () { if (flip) flip.flipPrev("bottom"); });
  next.addEventListener("click", function () { if (flip) flip.flipNext("bottom"); });
  stage.addEventListener("click", function (e) {
    // a tap on the closed cover opens the book
    if (flip && flip.getCurrentPageIndex() === 0 && !(e.target.closest && e.target.closest("button"))) flip.flipNext("bottom");
  });
  document.addEventListener("keydown", function (e) {
    if (view.hidden || !flip) return;
    if (e.key === "ArrowRight") flip.flipNext("bottom");
    if (e.key === "ArrowLeft") flip.flipPrev("bottom");
  });

  new MutationObserver(build).observe(grid, { childList: true });
  if (empty) new MutationObserver(build).observe(empty, { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("kn:lang", function () { built = ""; build(); });
  // every visit starts at the closed cover
  new MutationObserver(function () {
    if (view.hidden) return;
    if (flip) { try { flip.destroy(); } catch (e) { /* ok */ } flip = null; }
    built = "";
    setTimeout(build, 0);
  }).observe(view, { attributes: true, attributeFilter: ["hidden"] });
})();