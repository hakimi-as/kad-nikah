/* Photo booth (design v3): a guest takes a selfie, it's set in an ornate gold frame with
   the couple's monogram, names and date, ready to share to WhatsApp / Instagram Stories,
   save, or add to the guest photo wall. Started by boot.js after main.js (window.KN). */
(function () {
  var C = window.CONFIG, KN = window.KN;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var booth = $("#booth");
  if (!booth || !KN) return;
  var base = (document.currentScript && document.currentScript.src || "").replace(/js\/booth\.js.*$/, "");

  // The opening inside assets/v3/booth-frame.webp, as fractions (tools: measured once)
  var OPEN = [.232, .199, .536, .602]; // the green opening found in tools, plus a sliver of bleed
  var OUT_W = 1080, OUT_H = 1350; // 4:5, what Instagram and WhatsApp show best
  var video = $("#boothVideo"), shot = $("#boothShot"), count = $("#boothCount");
  var frameImg = new Image(); frameImg.src = base + "assets/v3/booth-frame.webp";
  var monoImg = $('img.mono');
  var stream = null, result = null;
  booth.style.setProperty("--ox", OPEN[0] * 100 + "%");
  booth.style.setProperty("--oy", OPEN[1] * 100 + "%");
  booth.style.setProperty("--ow", OPEN[2] * 100 + "%");
  booth.style.setProperty("--oh", OPEN[3] * 100 + "%");

  function state(s) { booth.setAttribute("data-state", s); }
  function open() {
    shot.hidden = true;
    booth.hidden = false;
    document.body.classList.add("sheet-open");
    requestAnimationFrame(function () { booth.classList.add("open"); });
    state("live");
    startCamera();
  }
  function close() {
    stopCamera();
    booth.classList.remove("open");
    document.body.classList.remove("sheet-open");
    setTimeout(function () { booth.hidden = true; }, 300);
  }
  function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return state("nocam");
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1600 } }, audio: false })
      .then(function (s) { stream = s; video.srcObject = s; video.play().catch(function () {}); })
      .catch(function () { if (booth.getAttribute("data-state") !== "done") state("nocam"); });
  }
  function stopCamera() {
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
    video.srcObject = null;
  }

  // 3 · 2 · 1 · flash
  function shoot() {
    if (!stream) return;
    var n = 3;
    state("counting");
    count.textContent = n;
    var iv = setInterval(function () {
      n--;
      if (n > 0) { count.textContent = n; return; }
      clearInterval(iv);
      count.textContent = "";
      booth.classList.add("flash");
      setTimeout(function () { booth.classList.remove("flash"); }, 450);
      compose(video, true);
    }, 800);
  }

  function compose(src, mirror) {
    var sw = src.videoWidth || src.naturalWidth, sh = src.videoHeight || src.naturalHeight;
    if (!sw || !sh) return;
    var cv = document.createElement("canvas"), g = cv.getContext("2d");
    cv.width = OUT_W; cv.height = OUT_H;
    g.fillStyle = "#1d140c"; g.fillRect(0, 0, OUT_W, OUT_H);
    // the photo, cover-fitted into the frame's opening
    var ox = OPEN[0] * OUT_W, oy = OPEN[1] * OUT_H, ow = OPEN[2] * OUT_W, oh = OPEN[3] * OUT_H;
    var s = Math.max(ow / sw, oh / sh), dw = sw * s, dh = sh * s;
    g.save();
    g.beginPath(); g.rect(ox, oy, ow, oh); g.clip();
    if (mirror) { g.translate(ox + ow / 2, 0); g.scale(-1, 1); g.translate(-(ox + ow / 2), 0); }
    g.filter = "saturate(1.05) contrast(1.03)";
    g.drawImage(src, ox + (ow - dw) / 2, oy + (oh - dh) / 2, dw, dh);
    g.filter = "none";
    // a soft warm vignette, like an old portrait
    var vg = g.createRadialGradient(ox + ow / 2, oy + oh / 2, ow * .35, ox + ow / 2, oy + oh / 2, ow * .8);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(40,22,8,.35)");
    g.fillStyle = vg; g.fillRect(ox, oy, ow, oh);
    g.restore();
    // the gold frame
    if (frameImg.complete) g.drawImage(frameImg, 0, 0, OUT_W, OUT_H);
    // the couple's monogram, names and date on a soft band at the bottom of the photo
    var by = oy + oh - 150;
    var band = g.createLinearGradient(0, by - 40, 0, oy + oh);
    band.addColorStop(0, "rgba(20,12,6,0)"); band.addColorStop(1, "rgba(20,12,6,.72)");
    g.fillStyle = band; g.fillRect(ox, by - 40, ow, oh - (by - 40 - oy));
    if (monoImg && monoImg.complete && monoImg.naturalWidth) {
      var mw = 190, mh = mw * monoImg.naturalHeight / monoImg.naturalWidth;
      g.drawImage(monoImg, OUT_W / 2 - mw / 2, by - mh * .55, mw, mh);
    }
    g.textAlign = "center";
    g.fillStyle = "#f3e2b0";
    g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 8;
    g.font = '54px "Great Vibes", cursive';
    g.fillText(C.groom + " & " + C.bride, OUT_W / 2, by + 78);
    g.font = '600 22px "Quicksand", "Montserrat", sans-serif';
    g.fillText(String(C.dateShort || "").replace(/\s/g, "").split(".").join("  ·  "), OUT_W / 2, by + 118);
    result = cv;
    shot.src = cv.toDataURL("image/jpeg", .92);
    shot.hidden = false;
    state("done");
    stopCamera(); // the photo is taken: switch the camera off
  }

  function blob() { return new Promise(function (ok) { result.toBlob(ok, "image/jpeg", .92); }); }
  function fileName() { return ("kad-nikah-" + C.groom + "-" + C.bride).toLowerCase().replace(/[^a-z0-9-]+/g, "-") + ".jpg"; }
  function share() {
    blob().then(function (b) {
      var f = new File([b], fileName(), { type: "image/jpeg" });
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        navigator.share({ files: [f], text: "Walimatul Urus " + C.groom + " & " + C.bride + " · " + location.origin }).catch(function () {});
      } else save();
    });
  }
  function save() {
    var a = document.createElement("a");
    a.href = result.toDataURL("image/jpeg", .92);
    a.download = fileName();
    document.body.appendChild(a); a.click(); a.remove();
  }
  function addToWall(btn) {
    if (!(window.DB && DB.uploadPhoto)) return;
    btn.disabled = true;
    blob().then(function (b) {
      return DB.uploadPhoto(new File([b], fileName(), { type: "image/jpeg" }), "guest", { uploader: KN.guestName || "" });
    }).then(function () { btn.textContent = KN.t("boothAdded"); },
      function () { btn.disabled = false; });
  }

  $("#boothShutter").addEventListener("click", shoot);
  $("#boothClose").addEventListener("click", close);
  $("#boothX").addEventListener("click", close);
  $("#boothDone").addEventListener("click", close);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !booth.hidden) close(); });
  $("#boothRetake").addEventListener("click", function () { shot.hidden = true; state("live"); if (!stream) startCamera(); });
  $("#boothShare").addEventListener("click", share);
  $("#boothSave").addEventListener("click", save);
  $("#boothAdd").addEventListener("click", function () { addToWall(this); });
  $("#boothFile").addEventListener("change", function () {
    var f = this.files && this.files[0];
    if (!f) return;
    var im = new Image();
    im.onload = function () { compose(im, false); };
    im.src = URL.createObjectURL(f);
  });
  KN.booth = { open: open, compose: function (img) { open(); stopCamera(); compose(img, false); } }; // for testing
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("[data-booth]")) open();
  });
})();
