/* Admin "Details" tab: edit everything the invitation shows.
   Saved as one JSON row in Supabase `settings`; js/boot.js applies it over config.js. */
(function () {
  var C = window.CONFIG;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var sb = null;
  var data = null;   // working copy of the details
  var dirty = false;
  var removedFiles = []; // storage paths of removed songs, deleted once the save succeeds

  // Keys organizers can edit (everything except Supabase connection and gallery placeholders)
  var KEYS = ["groom", "bride", "groomFull", "brideFull", "hostFather", "hostMother", "hostSide", "childLabel",
    "groomParents", "brideParents", "hijriText",
    "start", "end", "dayText", "dateText", "dateShort", "timeText", "calendarFile",
    "venue", "address", "mapsQuery", "mapsUrl", "wazeUrl", "itinerary",
    "rsvpWhatsApp", "rsvpNote", "rsvpMaxPax", "contacts", "hashtag", "music", "playlist", "defaultLang"];

  var DAYS = {
    en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    ms: ["Ahad", "Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu"]
  };
  var MONTHS = {
    en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    ms: ["Januari", "Februari", "Mac", "April", "Mei", "Jun", "Julai", "Ogos", "September", "Oktober", "November", "Disember"]
  };

  /* ---------- Helpers ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function bi(v) { return v && typeof v === "object" ? { en: v.en || "", ms: v.ms || "" } : { en: v || "", ms: v || "" }; }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function markDirty() { dirty = true; $("#saveState").textContent = "Unsaved changes"; schedulePreview(); }

  /* ---------- Live preview: the real invitation, fed the unsaved draft as you type ---------- */
  var previewTimer = null;
  function sendPreview() {
    var f = $("#previewFrame");
    if (!f || $("#orgPreview").hidden || !f.contentWindow) return;
    var d;
    try { d = finalize(); } catch (e) { return; } // half-filled (e.g. a name is blank): keep the last good one
    f.contentWindow.postMessage({ type: "kn-preview", data: d }, location.origin);
  }
  function schedulePreview() { clearTimeout(previewTimer); previewTimer = setTimeout(sendPreview, 400); }
  function openPreview() {
    var p = $("#orgPreview"), f = $("#previewFrame");
    p.hidden = false;
    document.body.classList.add("previewing");
    if (!f.src) {
      f.addEventListener("load", function () { setTimeout(sendPreview, 600); });
      f.src = "./?preview=1";
    } else sendPreview();
  }
  function closePreview() { $("#orgPreview").hidden = true; document.body.classList.remove("previewing"); }

  // "11:00" -> "11:00 AM" / "11:00 pagi" (short: itinerary abbreviations)
  function fmtTime(hm, lang, short) {
    if (!hm) return "";
    var p = hm.split(":"), h = +p[0], m = p[1], h12 = h % 12 || 12;
    if (lang === "en") return h12 + ":" + m + " " + (h < 12 ? "AM" : "PM");
    var part = h < 12 ? "pagi" : h < 14 ? (short ? "tgh" : "tengah hari") : h < 19 ? (short ? "ptg" : "petang") : (short ? "mlm" : "malam");
    return h12 + ":" + m + " " + part;
  }
  // "11:00 AM" -> "11:00" (for older itinerary rows saved without a raw time)
  function parseEnTime(s) {
    var m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(s || "");
    if (!m) return "";
    var h = +m[1];
    if (m[3]) { h = h % 12; if (/pm/i.test(m[3])) h += 12; }
    return pad(h) + ":" + m[2];
  }
  // Malaysian numbers: keep digits, 012… -> 6012…
  function normPhone(s) {
    var d = String(s || "").replace(/\D/g, "");
    if (d.charAt(0) === "0") d = "6" + d;
    return d;
  }
  function isoParts(iso) {
    var m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso || "");
    return m ? { date: m[1], time: m[2] } : { date: "", time: "" };
  }
  function filesUrl(path) { return C.supabaseUrl.replace(/\/$/, "") + "/storage/v1/object/public/files/" + path; }
  function storagePath(url) {
    var m = /\/storage\/v1\/object\/public\/files\/([^?#]+)/.exec(url || "");
    return m ? decodeURIComponent(m[1]) : null;
  }

  /* ---------- Field builders ---------- */
  function group(form, title, hint) {
    var fs = el("fieldset", "org-group");
    fs.appendChild(el("legend", "", title));
    if (hint) fs.appendChild(el("p", "org-hint", hint));
    form.appendChild(fs);
    return fs;
  }
  function textField(parent, key, label, opts) {
    opts = opts || {};
    var wrap = el("label", "field");
    wrap.appendChild(el("span", "", label));
    var input = el(opts.area ? "textarea" : "input");
    if (!opts.area) input.type = opts.type || "text";
    if (opts.area) input.rows = 2;
    if (opts.placeholder) input.placeholder = opts.placeholder;
    input.value = data[key] || "";
    input.addEventListener("input", function () { data[key] = input.value; markDirty(); });
    wrap.appendChild(input);
    parent.appendChild(wrap);
    return input;
  }
  function biField(parent, key, label) {
    data[key] = bi(data[key]);
    var wrap = el("div", "field");
    wrap.appendChild(el("span", "", label));
    var row = el("div", "org-bi");
    ["en", "ms"].forEach(function (lang) {
      var cell = el("label", "org-bi-cell");
      cell.appendChild(el("small", "", lang === "en" ? "English" : "Bahasa Melayu"));
      var input = el("input");
      input.type = "text";
      input.value = data[key][lang];
      input.addEventListener("input", function () { data[key][lang] = input.value; markDirty(); });
      cell.appendChild(input);
      row.appendChild(cell);
    });
    wrap.appendChild(row);
    parent.appendChild(wrap);
  }
  function smallInput(type, value, placeholder, onInput) {
    var i = el("input");
    i.type = type;
    i.value = value || "";
    if (placeholder) i.placeholder = placeholder;
    i.addEventListener("input", function () { onInput(i.value); markDirty(); });
    return i;
  }

  // Editable list (itinerary, contacts) with add / remove / reorder
  function listEditor(parent, list, renderRow, makeNew, addLabel) {
    var box = el("div", "org-rows");
    parent.appendChild(box);
    function render() {
      box.innerHTML = "";
      list.forEach(function (item, i) {
        var card = el("div", "org-row");
        renderRow(card, item);
        var actions = el("div", "org-row-actions");
        var up = el("button", "org-icon", "↑"); up.type = "button"; up.disabled = i === 0;
        var down = el("button", "org-icon", "↓"); down.type = "button"; down.disabled = i === list.length - 1;
        var del = el("button", "org-del", "Remove"); del.type = "button";
        up.addEventListener("click", function () { list.splice(i - 1, 0, list.splice(i, 1)[0]); markDirty(); render(); });
        down.addEventListener("click", function () { list.splice(i + 1, 0, list.splice(i, 1)[0]); markDirty(); render(); });
        del.addEventListener("click", function () { list.splice(i, 1); markDirty(); render(); });
        actions.appendChild(up); actions.appendChild(down); actions.appendChild(del);
        card.appendChild(actions);
        box.appendChild(card);
      });
      var add = el("button", "btn btn-outline org-add", addLabel); add.type = "button";
      add.addEventListener("click", function () { list.push(makeNew()); markDirty(); render(); });
      box.appendChild(add);
    }
    render();
  }

  /* ---------- Form ---------- */
  function build() {
    var form = $("#detailsForm");
    form.innerHTML = "";

    var g = group(form, "Couple");
    textField(g, "groom", "Groom's short name (cover & scratch card)");
    textField(g, "bride", "Bride's short name");
    textField(g, "groomFull", "Groom's full name");
    textField(g, "brideFull", "Bride's full name");
    textField(g, "groomParents", "Groom's parents (\"Son of …\")", { placeholder: "Father & Mother" });
    textField(g, "brideParents", "Bride's parents (\"Daughter of …\")", { placeholder: "Father & Mother" });
    textField(g, "hashtag", "Hashtag", { placeholder: "#NameNameBersatu" });

    g = group(form, "Hosts", "The parents inviting the guests.");
    textField(g, "hostFather", "Father's name");
    textField(g, "hostMother", "Mother's name");
    biField(g, "hostSide", "Which family is hosting");
    biField(g, "childLabel", "\"our son\" / \"putera kami\"");

    g = group(form, "Date & time", "Malaysia time. The day/date wording in both languages, the countdown and the phone calendar update automatically.");
    var s = isoParts(data.start), e = isoParts(data.end);
    var dt = { date: s.date, start: s.time, end: e.time };
    var row = el("div", "org-bi org-tri");
    [["date", "Date", "date"], ["start", "Starts", "time"], ["end", "Ends", "time"]].forEach(function (f) {
      var cell = el("label", "org-bi-cell");
      cell.appendChild(el("small", "", f[1]));
      cell.appendChild(smallInput(f[2], dt[f[0]], "", function (v) { dt[f[0]] = v; }));
      row.appendChild(cell);
    });
    g.appendChild(row);
    data.__dt = dt;
    textField(g, "hijriText", "Hijri date (optional)", { placeholder: "6 Muharram 1449H" });

    g = group(form, "Venue & maps");
    textField(g, "venue", "Venue name");
    textField(g, "address", "Full address", { area: true });
    textField(g, "mapsQuery", "Map search text (map preview & directions)", { placeholder: "Blank = venue name + address" });
    textField(g, "mapsUrl", "Google Maps link (optional — paste a shared pin for exact directions)", { type: "url", placeholder: "https://maps.app.goo.gl/…" });
    textField(g, "wazeUrl", "Waze link (optional)", { type: "url", placeholder: "https://waze.com/ul/…" });

    g = group(form, "Itinerary");
    data.itinerary = (data.itinerary || []).map(function (it) {
      return { t: it.t || parseEnTime(bi(it.time).en), title: bi(it.title), note: bi(it.note) };
    });
    listEditor(g, data.itinerary, function (card, it) {
      var top = el("div", "org-bi org-tri");
      var tc = el("label", "org-bi-cell"); tc.appendChild(el("small", "", "Time"));
      tc.appendChild(smallInput("time", it.t, "", function (v) { it.t = v; })); top.appendChild(tc);
      ["en", "ms"].forEach(function (lang) {
        var c = el("label", "org-bi-cell"); c.appendChild(el("small", "", lang === "en" ? "Activity (EN)" : "Aktiviti (BM)"));
        c.appendChild(smallInput("text", it.title[lang], "", function (v) { it.title[lang] = v; })); top.appendChild(c);
      });
      card.appendChild(top);
      var notes = el("div", "org-bi");
      ["en", "ms"].forEach(function (lang) {
        var c = el("label", "org-bi-cell"); c.appendChild(el("small", "", lang === "en" ? "Note (EN, optional)" : "Nota (BM, pilihan)"));
        c.appendChild(smallInput("text", it.note[lang], "", function (v) { it.note[lang] = v; })); notes.appendChild(c);
      });
      card.appendChild(notes);
    }, function () { return { t: "", title: { en: "", ms: "" }, note: { en: "", ms: "" } }; }, "+ Add itinerary item");

    g = group(form, "RSVP");
    var wa = textField(g, "rsvpWhatsApp", "WhatsApp number that receives RSVPs (optional)", { type: "tel", placeholder: "012-345 6789" });
    wa.value = data.rsvpWhatsApp || "";
    biField(g, "rsvpNote", "RSVP deadline note");
    var maxIn = textField(g, "rsvpMaxPax", "Maximum guests per RSVP (1–20)", { type: "number" });
    maxIn.min = 1; maxIn.max = 20; maxIn.inputMode = "numeric";
    maxIn.value = data.rsvpMaxPax || 6;

    g = group(form, "Contacts", "Shown under Contact on the invitation, with WhatsApp and call buttons.");
    data.contacts = (data.contacts || []).map(function (c) { return { name: c.name || "", role: bi(c.role), phone: c.phone || "" }; });
    listEditor(g, data.contacts, function (card, c) {
      var r = el("div", "org-bi org-tri");
      var n = el("label", "org-bi-cell"); n.appendChild(el("small", "", "Name"));
      n.appendChild(smallInput("text", c.name, "", function (v) { c.name = v; })); r.appendChild(n);
      var p = el("label", "org-bi-cell"); p.appendChild(el("small", "", "Phone"));
      p.appendChild(smallInput("tel", c.phone, "012-345 6789", function (v) { c.phone = v; })); r.appendChild(p);
      card.appendChild(r);
      var roles = el("div", "org-bi");
      ["en", "ms"].forEach(function (lang) {
        var cl = el("label", "org-bi-cell"); cl.appendChild(el("small", "", lang === "en" ? "Role (EN), e.g. Father" : "Peranan (BM), cth. Bapa"));
        cl.appendChild(smallInput("text", c.role[lang], "", function (v) { c.role[lang] = v; })); roles.appendChild(cl);
      });
      card.appendChild(roles);
    }, function () { return { name: "", role: { en: "", ms: "" }, phone: "" }; }, "+ Add contact");

    g = group(form, "Music", "Songs play in random order after guests open the invitation. MP3 or M4A, up to 15 MB each.");
    // Older single-song setting becomes the first song of the playlist
    if (!Array.isArray(data.playlist)) data.playlist = [];
    if (!data.playlist.length && data.music) data.playlist.push({ url: data.music, name: "Song" });
    data.music = "";

    var songList = el("div", "org-rows");
    var status = el("p", "org-hint");
    function renderSongs() {
      songList.innerHTML = "";
      data.playlist.forEach(function (song, i) {
        var card = el("div", "org-row org-song");
        card.appendChild(el("b", "org-song-name", song.name || "Song " + (i + 1)));
        var player = el("audio"); player.controls = true; player.preload = "none"; player.src = song.url;
        card.appendChild(player);
        var actions = el("div", "org-row-actions");
        var del = el("button", "org-del", "Remove"); del.type = "button";
        del.addEventListener("click", function () {
          var path = storagePath(song.url);
          if (path) removedFiles.push(path); // deleted from storage after a successful save
          data.playlist.splice(i, 1);
          markDirty();
          renderSongs();
        });
        actions.appendChild(del);
        card.appendChild(actions);
        songList.appendChild(card);
      });
      status.textContent = data.playlist.length
        ? data.playlist.length + (data.playlist.length === 1 ? " song (plays on repeat)." : " songs, played in random order.")
        : "No music.";
    }

    var pick = el("label", "file-pick");
    var fileIn = el("input"); fileIn.type = "file"; fileIn.multiple = true;
    fileIn.accept = "audio/mpeg,audio/mp4,audio/aac,audio/x-m4a,.mp3,.m4a";
    pick.appendChild(fileIn); pick.appendChild(el("span", "", "+ Upload songs"));
    fileIn.addEventListener("change", async function () {
      var files = Array.prototype.slice.call(fileIn.files || []);
      fileIn.value = "";
      if (!files.length) return;
      fileIn.disabled = true;
      var failed = 0;
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        status.textContent = "Uploading " + (i + 1) + " of " + files.length + "…";
        var ext = /\.m4a$/i.test(f.name) ? "m4a" : "mp3";
        var path = "music/song-" + Date.now() + "-" + i + "." + ext;
        var res = await sb.storage.from("files").upload(path, f,
          { contentType: f.type || (ext === "mp3" ? "audio/mpeg" : "audio/mp4"), upsert: false });
        if (res.error) { failed++; console.error(res.error); continue; }
        data.playlist.push({ url: filesUrl(path), name: f.name.replace(/\.[^.]+$/, "") });
      }
      fileIn.disabled = false;
      markDirty();
      renderSongs();
      status.textContent += failed ? " " + failed + " upload(s) failed." : " Press Save changes to use them.";
    });
    g.appendChild(songList); g.appendChild(status); g.appendChild(pick);
    renderSongs();

    g = group(form, "Language");
    var langWrap = el("label", "field");
    langWrap.appendChild(el("span", "", "Language the invitation opens in"));
    var sel = el("select");
    [["en", "English"], ["ms", "Bahasa Melayu"]].forEach(function (o) {
      var opt = el("option", "", o[1]); opt.value = o[0]; sel.appendChild(opt);
    });
    sel.value = data.defaultLang === "ms" ? "ms" : "en";
    sel.addEventListener("change", function () { data.defaultLang = sel.value; markDirty(); });
    langWrap.appendChild(sel);
    g.appendChild(langWrap);
  }

  /* ---------- Save ---------- */
  function toUTC(d) { return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
  function icsEscape(s) { return String(s || "").replace(/([,;\\])/g, "\\$1"); }

  function finalize() {
    var d = clone(data);
    var dt = d.__dt; delete d.__dt;
    if (!d.groom || !d.bride) throw new Error("Please fill in both short names.");
    if (!dt.date || !dt.start) throw new Error("Please choose the date and start time.");

    d.start = dt.date + "T" + dt.start + ":00+08:00";
    d.end = dt.date + "T" + (dt.end || dt.start) + ":00+08:00";
    var p = dt.date.split("-"), y = +p[0], mo = +p[1], day = +p[2];
    var wd = new Date(Date.UTC(y, mo - 1, day)).getUTCDay();
    d.dayText = { en: DAYS.en[wd], ms: DAYS.ms[wd] };
    d.dateText = { en: day + " " + MONTHS.en[mo - 1] + " " + y, ms: day + " " + MONTHS.ms[mo - 1] + " " + y };
    d.dateShort = pad(day) + " . " + pad(mo) + " . " + y;
    d.timeText = {
      en: fmtTime(dt.start, "en") + (dt.end ? " – " + fmtTime(dt.end, "en") : ""),
      ms: fmtTime(dt.start, "ms") + (dt.end ? " – " + fmtTime(dt.end, "ms") : "")
    };

    d.itinerary = d.itinerary.filter(function (it) { return it.title.en || it.title.ms; }).map(function (it) {
      var out = { t: it.t, time: { en: fmtTime(it.t, "en", true), ms: fmtTime(it.t, "ms", true) }, title: it.title };
      if (it.note.en || it.note.ms) out.note = it.note;
      return out;
    });
    d.contacts = d.contacts.filter(function (c) { return c.name && c.phone; })
      .map(function (c) { return { name: c.name, role: c.role, phone: normPhone(c.phone) }; });
    d.rsvpWhatsApp = normPhone(d.rsvpWhatsApp);
    d.rsvpMaxPax = Math.max(1, Math.min(20, parseInt(d.rsvpMaxPax, 10) || 6));
    return d;
  }

  function buildIcs(d) {
    var title = "Walimatul Urus " + d.groom + " & " + d.bride;
    return [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kad Nikah//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:" + d.start.replace(/\D/g, "").slice(0, 12) + "-kadnikah@" + location.host,
      "DTSTAMP:" + toUTC(new Date()),
      "DTSTART:" + toUTC(new Date(d.start)),
      "DTEND:" + toUTC(new Date(d.end)),
      "SUMMARY:" + icsEscape(title),
      "LOCATION:" + icsEscape(d.venue + ", " + d.address),
      "DESCRIPTION:" + icsEscape(location.origin),
      "URL:" + location.origin,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsEscape(title), "TRIGGER:-P1D", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"
    ].join("\r\n") + "\r\n";
  }

  async function save() {
    var btn = $("#saveDetails"), state = $("#saveState");
    var d;
    try { d = finalize(); } catch (e) { state.textContent = e.message; return; }
    btn.disabled = true;
    state.textContent = "Saving…";
    try {
      // Phone-calendar file, rebuilt so it always matches the date & venue
      var ics = new Blob([buildIcs(d)], { type: "text/calendar" });
      var up = await sb.storage.from("files").upload("walimatul-urus.ics", ics,
        { upsert: true, contentType: "text/calendar", cacheControl: "60" });
      if (up.error) throw up.error;
      d.calendarFile = filesUrl("walimatul-urus.ics") + "?v=" + Date.now();

      var res = await sb.from("settings").upsert({ id: 1, data: d, updated_at: new Date().toISOString() });
      if (res.error) throw res.error;
      dirty = false;
      state.textContent = "Saved ✓ — live for guests now.";
      // Removed songs are no longer referenced; free their storage
      if (removedFiles.length) {
        var gone = removedFiles.splice(0);
        sb.storage.from("files").remove(gone).then(function (r) { if (r.error) console.error(r.error); });
      }
    } catch (e) {
      console.error(e);
      state.textContent = "Couldn't save: " + (e.message || e);
    } finally {
      btn.disabled = false;
    }
  }

  /* ---------- Init ---------- */
  async function init(client) {
    sb = client;
    var res = await sb.from("settings").select("data").eq("id", 1).maybeSingle();
    if (res.error) {
      // Table missing: settings.sql hasn't been run yet
      $("#detailsSetup").hidden = false;
      $("#saveDetails").disabled = true;
      return;
    }
    var saved = (res.data && res.data.data) || {};
    data = {};
    KEYS.forEach(function (k) { data[k] = k in saved ? clone(saved[k]) : clone(C[k] === undefined ? "" : C[k]); });
    // config.js points at a placeholder path that has no file behind it
    if (!("music" in saved) && data.music === "assets/music.mp3") data.music = "";
    build();
    $("#saveDetails").addEventListener("click", save);
    $("#previewBtn").addEventListener("click", openPreview);
    $("#previewClose").addEventListener("click", closePreview);
    window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
  }

  window.AdminDetails = { init: init };
})();
