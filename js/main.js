(function () {
  var C = window.CONFIG;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var enc = encodeURIComponent;

  var start = new Date(C.start);
  var end = new Date(C.end);
  var title = "Walimatul Urus " + C.groom + " & " + C.bride;
  var place = C.mapsQuery || C.venue + ", " + C.address;

  /* ---------- Links ---------- */
  function toUTC(d) { return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
  function icsEscape(s) { return String(s).replace(/([,;\\])/g, "\\$1"); }

  var ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kad Nikah//MS", "BEGIN:VEVENT",
    "UID:" + toUTC(start) + "-kadnikah",
    "DTSTAMP:" + toUTC(new Date()),
    "DTSTART:" + toUTC(start),
    "DTEND:" + toUTC(end),
    "SUMMARY:" + icsEscape(title),
    "LOCATION:" + icsEscape(C.venue + ", " + C.address),
    "END:VEVENT", "END:VCALENDAR"
  ].join("\r\n");

  var LINKS = {
    maps: "https://www.google.com/maps/search/?api=1&query=" + enc(place),
    waze: "https://waze.com/ul?q=" + enc(place) + "&navigate=yes",
    mapEmbed: "https://www.google.com/maps?q=" + enc(place) + "&output=embed",
    gcal: "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      "&text=" + enc(title) +
      "&dates=" + toUTC(start) + "/" + toUTC(end) +
      "&location=" + enc(C.venue + ", " + C.address) +
      "&details=" + enc("Dengan segala hormatnya, anda dijemput ke majlis kami."),
    ics: "data:text/calendar;charset=utf-8," + enc(ics)
  };

  /* ---------- Fill content from config ---------- */
  function bind(root) {
    $$("[data-c]", root).forEach(function (el) { el.textContent = C[el.dataset.c] || ""; });
    $$("[data-href]", root).forEach(function (el) { el.href = LINKS[el.dataset.href]; });
    $$("[data-src]", root).forEach(function (el) { el.src = LINKS[el.dataset.src]; });
  }
  bind(document);
  document.title = "Walimatul Urus · " + C.groom + " & " + C.bride;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  var tl = $("#itinerary");
  C.itinerary.forEach(function (item) {
    var li = el("li");
    li.appendChild(el("div", "tl-time", item.time));
    var body = el("div");
    body.appendChild(el("div", "tl-title", item.title));
    if (item.note) body.appendChild(el("div", "tl-note", item.note));
    li.appendChild(body);
    tl.appendChild(li);
  });

  var gal = $("#gallery");
  var tilts = [-3, 2.5, -1.5, 3, -2.5];
  C.gallery.forEach(function (g, i) {
    var card = el("figure", "polaroid");
    card.style.setProperty("--r", tilts[i % tilts.length] + "deg");
    var ph = el("div", "ph", g.src ? "" : "Gambar " + (i + 1));
    if (g.src) {
      var img = el("img");
      img.src = g.src;
      img.alt = g.caption || "";
      img.loading = "lazy";
      ph.appendChild(img);
    }
    card.appendChild(ph);
    card.appendChild(el("p", "", g.caption));
    gal.appendChild(card);
  });

  /* ---------- Scratch card ---------- */
  var card = $("#scratchCard");
  var canvas = $("#scratch");
  var ctx = canvas.getContext("2d", { willReadFrequently: true });
  var cw = 0, ch = 0, dpr = 1, drawing = false, last = null, moves = 0, revealed = false;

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
    ctx.font = Math.round(cw * .26) + "px 'Pinyon Script', cursive";
    ctx.fillText(C.groom.charAt(0) + " & " + C.bride.charAt(0), cw / 2, ch * .46);
    ctx.fillStyle = "rgba(70, 50, 14, .75)";
    ctx.font = "600 11px Montserrat, sans-serif";
    ctx.fillText("G O R E S   D I   S I N I", cw / 2, ch * .64);

    canvas.style.background = "none";
  }

  function pos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function brush() { return Math.max(34, cw * .14); }

  function scratchLine(a, b) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineWidth = brush();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  function scratchDot(p) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(p.x, p.y, brush() / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  function clearedRatio() {
    var data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    var clear = 0, total = 0;
    for (var i = 3; i < data.length; i += 4 * 23) {
      total++;
      if (data[i] === 0) clear++;
    }
    return clear / total;
  }
  function check() {
    if (!revealed && clearedRatio() > .45) reveal();
  }

  canvas.addEventListener("pointerdown", function (e) {
    drawing = true;
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    last = pos(e);
    scratchDot(last);
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drawing) return;
    var p = pos(e);
    scratchLine(last, p);
    last = p;
    if (++moves % 8 === 0) check();
  });
  ["pointerup", "pointercancel"].forEach(function (t) {
    canvas.addEventListener(t, function () { drawing = false; check(); });
  });

  function reveal() {
    if (revealed) return;
    revealed = true;
    canvas.classList.add("cleared");
    setTimeout(function () { canvas.remove(); }, 900);
    $("#scratchHint").hidden = true;
    $("#skipBtn").hidden = true;
    $("#openBtn").hidden = false;
    confetti();
    if (navigator.vibrate) navigator.vibrate(40);
  }

  var lastWidth = 0;
  function setupFoil() {
    lastWidth = card.getBoundingClientRect().width;
    paintFoil();
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(setupFoil);
  else window.addEventListener("load", setupFoil);
  window.addEventListener("resize", function () {
    var w = card.getBoundingClientRect().width;
    if (!revealed && Math.abs(w - lastWidth) > 1) setupFoil();
  });

  $("#skipBtn").addEventListener("click", reveal);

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

  /* ---------- Open invitation ---------- */
  var audio = $("#bgm");
  var musicBtn = $("#musicBtn");

  function playMusic() {
    if (!C.music) return;
    if (!audio.src) audio.src = C.music;
    var p = audio.play();
    if (p && p.then) {
      p.then(function () { musicBtn.hidden = false; musicBtn.classList.add("playing"); })
        .catch(function () { /* no file or blocked: keep button hidden */ });
    }
  }
  musicBtn.addEventListener("click", function () {
    if (audio.paused) { audio.play(); musicBtn.classList.add("playing"); }
    else { audio.pause(); musicBtn.classList.remove("playing"); }
  });

  $("#openBtn").addEventListener("click", function () {
    var gate = $("#gate");
    window.scrollTo(0, 0);
    gate.classList.add("gone");
    document.body.classList.remove("locked");
    $("#nav").hidden = false;
    playMusic();
    setTimeout(function () { gate.remove(); }, 1100);
  });

  /* ---------- Countdown ---------- */
  var cd = { d: $("#cdD"), h: $("#cdH"), m: $("#cdM"), s: $("#cdS") };
  function pad(n) { return n < 10 ? "0" + n : String(n); }
  function tick() {
    var ms = start - Date.now();
    if (ms <= 0) {
      $("#countdown").classList.add("over");
      clearInterval(timer);
      return;
    }
    var s = Math.floor(ms / 1000);
    cd.d.textContent = Math.floor(s / 86400);
    cd.h.textContent = pad(Math.floor((s % 86400) / 3600));
    cd.m.textContent = pad(Math.floor((s % 3600) / 60));
    cd.s.textContent = pad(s % 60);
  }
  var timer = setInterval(tick, 1000);
  tick();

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
        r.addEventListener("change", function () { pax.hidden = form.hadir.value !== "Hadir"; });
      });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var nama = form.nama.value.trim();
        $("#rsvpError", root).hidden = !!nama;
        if (!nama) { form.nama.focus(); return; }
        var hadir = form.hadir.value;
        var lines = [
          "Assalamualaikum. RSVP " + title,
          "",
          "Nama: " + nama,
          "Kehadiran: " + hadir + (hadir === "Hadir" ? " (" + form.pax.value + " orang)" : "")
        ];
        var ucapan = form.ucapan.value.trim();
        if (ucapan) lines.push("Ucapan: " + ucapan);
        window.location.href = "https://wa.me/" + C.rsvpWhatsApp + "?text=" + enc(lines.join("\n"));
      });
    },
    hubungi: function (root) {
      var list = $("#contactList", root);
      C.contacts.forEach(function (c) {
        var li = el("li");
        var who = el("div", "who", c.name);
        who.appendChild(el("small", "", c.role));
        var wa = el("a", "btn btn-dark", "WhatsApp");
        wa.href = "https://wa.me/" + c.phone;
        wa.target = "_blank";
        wa.rel = "noopener";
        var call = el("a", "btn btn-outline", "Panggil");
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
    lastFocus = document.activeElement;
    sheet.hidden = false;
    document.body.classList.add("sheet-open");
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { sheet.classList.add("open"); });
    });
    $(".sheet-close", sheet).focus({ preventScroll: true });
  }
  function closeSheet() {
    sheet.classList.remove("open");
    document.body.classList.remove("sheet-open");
    setTimeout(function () { sheet.hidden = true; sheetBody.innerHTML = ""; }, 400);
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }

  $$("[data-open]").forEach(function (b) {
    b.addEventListener("click", function () { openSheet(b.dataset.open); });
  });
  $$("[data-close]", sheet).forEach(function (b) { b.addEventListener("click", closeSheet); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !sheet.hidden) closeSheet();
  });
})();
