(function () {
  var C = window.CONFIG;
  var sb = window.DB && DB.client;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  $("#orgTitle").textContent = "Walimatul Urus · " + C.groom + " & " + C.bride;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function show(id) {
    ["viewLoading", "viewSetup", "viewLogin", "viewDenied", "viewApp"].forEach(function (v) { $("#" + v).hidden = v !== id; });
    $("#signOut").hidden = id === "viewLogin" || id === "viewSetup";
  }
  function fmtDate(iso) {
    return new Date(iso).toLocaleString("en-MY", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  }
  function fail(err) {
    console.error(err);
    alert("Something went wrong: " + (err && err.message ? err.message : err));
  }

  if (!sb) {
    show(window.supabase ? "viewSetup" : "viewLogin");
    if (!window.supabase) loginError("Couldn't load the Supabase library. Check your connection and reload.");
    return;
  }

  /* ---------- Auth ---------- */
  function withTimeout(promise, ms) {
    return Promise.race([promise, new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error("Supabase took too long to respond")); }, ms);
    })]);
  }
  function loginError(msg) {
    var err = $("#loginError");
    err.textContent = msg;
    err.hidden = !msg;
  }

  async function route() {
    try {
      var s = await withTimeout(sb.auth.getSession(), 8000);
      if (s.error) throw s.error;
      if (!s.data.session) { show("viewLogin"); return; }
      var org = await withTimeout(
        sb.from("organizers").select("user_id").eq("user_id", s.data.session.user.id).maybeSingle(), 8000);
      if (org.error) throw org.error;
      if (!org.data) { show("viewDenied"); return; }
      show("viewApp");
      loadRsvps();
      loadMemories();
      loadGuests();
      if (window.AdminDetails) AdminDetails.init(sb);
      if (window.AdminExtras) AdminExtras.init(sb);
    } catch (e) {
      console.error(e);
      show("viewLogin");
      loginError("Couldn't check your sign-in: " + (e.message || e) + ". Try signing in again.");
    }
  }

  $("#loginForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var f = e.target;
    var btn = $("button[type=submit]", f);
    loginError("");
    btn.disabled = true;
    try {
      var res = await withTimeout(
        sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value }), 15000);
      if (res.error) throw res.error;
      f.password.value = "";
      route();
    } catch (err) {
      loginError(err.message || String(err));
    } finally {
      btn.disabled = false;
    }
  });

  $("#signOut").addEventListener("click", async function () {
    await sb.auth.signOut();
    show("viewLogin");
  });

  /* ---------- Tabs ---------- */
  $$(".org-tabs button").forEach(function (b) {
    b.addEventListener("click", function () {
      $$(".org-tabs button").forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
      $$(".org-panel").forEach(function (p) { p.hidden = p.id !== "tab-" + b.dataset.tab; });
    });
  });

  /* ---------- RSVP ---------- */
  var rsvps = [];

  async function loadRsvps() {
    var res = await sb.from("rsvps").select("*").order("created_at", { ascending: false });
    if (res.error) return fail(res.error);
    rsvps = res.data;
    renderRsvps();
  }

  function renderRsvps() {
    var yes = rsvps.filter(function (r) { return r.attending; });
    $("#stAttendPax").textContent = yes.reduce(function (sum, r) { return sum + r.pax; }, 0);
    $("#stAttend").textContent = yes.length;
    $("#stDecline").textContent = rsvps.length - yes.length;

    var q = $("#rsvpSearch").value.trim().toLowerCase();
    var rows = q
      ? rsvps.filter(function (r) { return (r.name + " " + (r.wishes || "")).toLowerCase().indexOf(q) !== -1; })
      : rsvps;

    var list = $("#rsvpList");
    list.innerHTML = "";
    $("#rsvpEmpty").hidden = rows.length > 0;
    rows.forEach(function (r) {
      var li = el("li", "org-rsvp");
      var head = el("div", "org-rsvp-head");
      head.appendChild(el("b", "", r.name));
      head.appendChild(el("span", "org-badge " + (r.attending ? "yes" : "no"),
        r.attending ? "Attending · " + r.pax : "Not attending"));
      li.appendChild(head);
      if (r.wishes) li.appendChild(el("p", "org-wish", "“" + r.wishes + "”"));
      var foot = el("div", "org-rsvp-foot");
      foot.appendChild(el("small", "", fmtDate(r.created_at) + (r.lang ? " · " + r.lang.toUpperCase() : "")));
      var del = el("button", "org-del", "Delete");
      del.addEventListener("click", async function () {
        if (!confirm("Delete the RSVP from " + r.name + "?")) return;
        var res = await sb.from("rsvps").delete().eq("id", r.id);
        if (res.error) return fail(res.error);
        rsvps = rsvps.filter(function (x) { return x.id !== r.id; });
        renderRsvps();
      });
      foot.appendChild(del);
      li.appendChild(foot);
      list.appendChild(li);
    });
  }

  $("#rsvpSearch").addEventListener("input", renderRsvps);
  $("#rsvpRefresh").addEventListener("click", loadRsvps);

  // CSV with a BOM so Excel opens Malay text and emoji correctly
  $("#rsvpExport").addEventListener("click", function () {
    function cell(v) {
      var s = v == null ? "" : String(v);
      if (/^[=+\-@]/.test(s)) s = "'" + s; // stop Excel treating text as a formula
      return '"' + s.replace(/"/g, '""') + '"';
    }
    var header = ["No", "Date", "Name", "Attendance", "Guests", "Wishes", "Language"];
    var lines = [header.map(cell).join(",")];
    rsvps.slice().reverse().forEach(function (r, i) {
      lines.push([
        i + 1,
        new Date(r.created_at).toLocaleString("en-MY"),
        r.name,
        r.attending ? "Attending" : "Not attending",
        r.attending ? r.pax : 0,
        r.wishes || "",
        (r.lang || "").toUpperCase()
      ].map(cell).join(","));
    });
    var blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var a = el("a");
    a.href = URL.createObjectURL(blob);
    a.download = "rsvp-" + C.groom.toLowerCase() + "-" + C.bride.toLowerCase() + ".csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });

  /* ---------- Photos (shared) ---------- */
  async function deletePhoto(p) {
    var files = [p.path];
    if (p.thumb_path) files.push(p.thumb_path);
    var rm = await sb.storage.from("photos").remove(files);
    if (rm.error) throw rm.error;
    var res = await sb.from("photos").delete().eq("id", p.id);
    if (res.error) throw res.error;
  }

  /* ---------- Memories ---------- */
  var memories = [];

  async function loadMemories() {
    try {
      memories = await DB.listPhotos("memory");
      renderMemories();
    } catch (e) { fail(e); }
  }

  function renderMemories() {
    var list = $("#memList");
    list.innerHTML = "";
    $("#memEmpty").hidden = memories.length > 0;
    memories.forEach(function (p, i) {
      var li = el("li", "org-mem-item");
      var img = el("img");
      img.src = DB.publicUrl(p.thumb_path || p.path);
      img.alt = "";
      li.appendChild(img);

      var body = el("div", "org-mem-body");
      var cap = el("input");
      cap.type = "text";
      cap.maxLength = 200;
      cap.placeholder = "Caption (optional)";
      cap.value = p.caption || "";
      cap.addEventListener("change", async function () {
        var value = cap.value.trim() || null;
        var res = await sb.from("photos").update({ caption: value }).eq("id", p.id);
        if (res.error) return fail(res.error);
        p.caption = value;
        flash(cap);
      });
      body.appendChild(cap);

      var actions = el("div", "org-mem-actions");
      var up = el("button", "org-icon", "↑");
      up.disabled = i === 0;
      up.setAttribute("aria-label", "Move up");
      up.addEventListener("click", function () { move(i, -1); });
      var down = el("button", "org-icon", "↓");
      down.disabled = i === memories.length - 1;
      down.setAttribute("aria-label", "Move down");
      down.addEventListener("click", function () { move(i, 1); });
      var del = el("button", "org-del", "Delete");
      del.addEventListener("click", async function () {
        if (!confirm("Delete this photo from Memories?")) return;
        try {
          await deletePhoto(p);
          memories.splice(memories.indexOf(p), 1);
          renderMemories();
        } catch (e) { fail(e); }
      });
      actions.appendChild(up);
      actions.appendChild(down);
      actions.appendChild(del);
      body.appendChild(actions);
      li.appendChild(body);
      list.appendChild(li);
    });
  }

  function flash(input) {
    input.classList.add("saved");
    setTimeout(function () { input.classList.remove("saved"); }, 900);
  }

  async function move(i, dir) {
    var j = i + dir;
    if (j < 0 || j >= memories.length) return;
    var tmp = memories[i]; memories[i] = memories[j]; memories[j] = tmp;
    renderMemories();
    // Persist the new order for every row whose position changed
    var updates = [];
    memories.forEach(function (p, idx) {
      if (p.sort !== idx) {
        p.sort = idx;
        updates.push(sb.from("photos").update({ sort: idx }).eq("id", p.id));
      }
    });
    var results = await Promise.all(updates);
    var bad = results.filter(function (r) { return r.error; })[0];
    if (bad) { fail(bad.error); loadMemories(); }
  }

  // Choose → preview (remove any) → upload
  var memUpload = $("#memUpload");
  var memPicker = DB.makePicker($("#memFiles"), $("#memPreview"), {
    max: 30,
    onChange: function (n) {
      $("#memPickLabel").textContent = n ? "+ Add more photos" : "+ Add photos from this device";
      memUpload.hidden = n === 0;
      memUpload.textContent = "Upload " + n + " photo" + (n === 1 ? "" : "s");
      $("#memStatus").textContent = "";
    }
  });

  memUpload.addEventListener("click", async function () {
    var files = memPicker.files();
    if (!files.length) return;
    var status = $("#memStatus");
    memUpload.disabled = true;
    memPicker.setBusy(true);
    var nextSort = memories.reduce(function (m, p) { return Math.max(m, p.sort); }, -1) + 1;
    var failed = 0;
    for (var i = 0; i < files.length; i++) {
      status.textContent = "Uploading " + (i + 1) + " of " + files.length + "…";
      memPicker.mark(i, "uploading");
      try {
        await DB.uploadPhoto(files[i], "memory", { sort: nextSort++ });
        memPicker.mark(i, "done");
      } catch (err) {
        console.error(err);
        memPicker.mark(i, "failed");
        failed++;
      }
    }
    memPicker.setBusy(false);
    memUpload.disabled = false;
    if (failed) {
      memPicker.dropDone();
      status.textContent = failed + " photo(s) failed to upload (marked !). Tap Upload to retry, or remove them.";
    } else {
      memPicker.clear();
      status.textContent = "Done! Add captions below.";
    }
    loadMemories();
  });

  /* ---------- Guest photos ---------- */
  async function loadGuests() {
    try {
      var rows = await DB.listPhotos("guest");
      var grid = $("#guestList");
      grid.innerHTML = "";
      $("#guestEmpty").hidden = rows.length > 0;
      rows.forEach(function (p) {
        var fig = el("figure", "org-guest");
        var a = el("a");
        a.href = DB.publicUrl(p.path);
        a.target = "_blank";
        a.rel = "noopener";
        var img = el("img");
        img.src = DB.publicUrl(p.thumb_path || p.path);
        img.alt = "";
        img.loading = "lazy";
        a.appendChild(img);
        fig.appendChild(a);
        var cap = el("figcaption");
        cap.appendChild(el("span", "", (p.uploader || "Anonymous") + " · " + fmtDate(p.created_at)));
        var del = el("button", "org-del", "Delete");
        del.addEventListener("click", async function () {
          if (!confirm("Delete this guest photo?")) return;
          try { await deletePhoto(p); fig.remove(); } catch (e) { fail(e); }
        });
        cap.appendChild(del);
        fig.appendChild(cap);
        grid.appendChild(fig);
      });
    } catch (e) { fail(e); }
  }
  $("#guestRefresh").addEventListener("click", loadGuests);

  route();
})();
