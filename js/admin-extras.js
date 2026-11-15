/* Admin: wishes-wall moderation and personal invitation links. */
(function () {
  var C = window.CONFIG;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var sb = null;
  var details = {}; // invitation details (names, date) for the WhatsApp message

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function fmtDate(iso) {
    return new Date(iso).toLocaleString("en-MY", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  }
  function pick(v, lang) { return v && typeof v === "object" ? (v[lang] || v.en || "") : (v || ""); }
  function fail(err) {
    console.error(err);
    alert("Something went wrong: " + (err && err.message ? err.message : err));
  }

  /* ---------- Wishes ---------- */
  var filter = "pending";
  var wishes = [];

  async function loadWishes() {
    var res = await sb.from("wishes").select("*").order("created_at", { ascending: false });
    if (res.error) { $("#wishesSetup").hidden = false; return; }
    wishes = res.data || [];
    renderWishes();
  }

  function renderWishes() {
    var pending = wishes.filter(function (w) { return !w.approved; });
    $$("[data-wfilter]").forEach(function (b) {
      var on = b.dataset.wfilter === filter;
      b.className = "btn " + (on ? "btn-dark" : "btn-outline");
      if (b.dataset.wfilter === "pending") b.textContent = "Waiting" + (pending.length ? " (" + pending.length + ")" : "");
    });
    $("#wishApproveAll").hidden = filter !== "pending" || pending.length < 2;

    var rows = wishes.filter(function (w) { return filter === "approved" ? w.approved : !w.approved; });
    var list = $("#wishList");
    list.innerHTML = "";
    var empty = $("#wishEmpty");
    empty.hidden = rows.length > 0;
    empty.textContent = filter === "approved" ? "No wishes shown yet." : "No wishes waiting for approval.";

    rows.forEach(function (w) {
      var li = el("li", "org-rsvp");
      var head = el("div", "org-rsvp-head");
      head.appendChild(el("b", "", w.name));
      head.appendChild(el("span", "org-badge " + (w.approved ? "yes" : "no"), w.approved ? "Shown" : "Waiting"));
      li.appendChild(head);
      li.appendChild(el("p", "org-wish", "“" + w.message + "”"));
      var foot = el("div", "org-rsvp-foot");
      foot.appendChild(el("small", "", fmtDate(w.created_at)));
      var actions = el("div", "org-row-actions");
      var toggle = el("button", "btn " + (w.approved ? "btn-outline" : "btn-dark") + " org-small", w.approved ? "Hide" : "Approve");
      toggle.type = "button";
      toggle.addEventListener("click", async function () {
        toggle.disabled = true;
        var res = await sb.from("wishes").update({ approved: !w.approved }).eq("id", w.id);
        if (res.error) { toggle.disabled = false; return fail(res.error); }
        w.approved = !w.approved;
        renderWishes();
      });
      var del = el("button", "org-del", "Delete");
      del.type = "button";
      del.addEventListener("click", async function () {
        if (!confirm("Delete this wish from " + w.name + "?")) return;
        var res = await sb.from("wishes").delete().eq("id", w.id);
        if (res.error) return fail(res.error);
        wishes = wishes.filter(function (x) { return x.id !== w.id; });
        renderWishes();
      });
      actions.appendChild(toggle);
      actions.appendChild(del);
      foot.appendChild(actions);
      li.appendChild(foot);
      list.appendChild(li);
    });
  }

  /* ---------- Personal links ---------- */
  function message(name, link, lang) {
    var couple = (details.groom || C.groom) + " & " + (details.bride || C.bride);
    var date = pick(details.dateText || C.dateText, lang);
    return lang === "en"
      ? "Assalamualaikum " + name + ",\n\nWith great honour, we invite you to the wedding reception of " + couple + " on " + date + ".\n\nYour invitation: " + link
      : "Assalamualaikum " + name + ",\n\nDengan segala hormatnya, kami menjemput anda ke Walimatul Urus " + couple + " pada " + date + ".\n\nKad jemputan anda: " + link;
  }

  function makeLinks(e) {
    e.preventDefault();
    var names = $("#linkNames").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    var lang = $("#linkLang").value;
    try { localStorage.setItem("kadnikah-guest-names", $("#linkNames").value); } catch (err) { /* ignore */ }
    var list = $("#linkList");
    list.innerHTML = "";
    names.forEach(function (line) {
      // "Pak Ali & Family | 4" → name + reserved seats
      var parts = line.split("|"), name = parts[0].trim(), seats = parseInt(parts[1], 10);
      if (!name) return;
      var link = location.origin + "/?to=" + encodeURIComponent(name) + (seats > 0 ? "&seats=" + Math.min(20, seats) : "") + (lang === "ms" ? "&lang=ms" : "");
      var li = el("li", "org-rsvp");
      li.appendChild(el("b", "", name + (seats > 0 ? " · " + seats + (seats > 1 ? " seats" : " seat") : "")));
      var input = el("input", "org-linkbox");
      input.readOnly = true;
      input.value = link;
      input.addEventListener("focus", function () { input.select(); });
      li.appendChild(input);
      var actions = el("div", "org-row-actions");
      var copy = el("button", "btn btn-outline org-small", "Copy link");
      copy.type = "button";
      copy.addEventListener("click", function () {
        var done = function () { copy.textContent = "Copied ✓"; setTimeout(function () { copy.textContent = "Copy link"; }, 1500); };
        if (navigator.clipboard) navigator.clipboard.writeText(link).then(done, function () { input.select(); document.execCommand("copy"); done(); });
        else { input.select(); document.execCommand("copy"); done(); }
      });
      var wa = el("a", "btn btn-dark org-small", "Send on WhatsApp");
      wa.href = "https://wa.me/?text=" + encodeURIComponent(message(name, link, lang));
      wa.target = "_blank";
      wa.rel = "noopener";
      actions.appendChild(copy);
      actions.appendChild(wa);
      li.appendChild(actions);
      list.appendChild(li);
    });
  }

  /* ---------- Init ---------- */
  async function init(client) {
    sb = client;
    $$("[data-wfilter]").forEach(function (b) {
      b.addEventListener("click", function () { filter = b.dataset.wfilter; renderWishes(); });
    });
    $("#wishApproveAll").addEventListener("click", async function () {
      var ids = wishes.filter(function (w) { return !w.approved; }).map(function (w) { return w.id; });
      if (!ids.length || !confirm("Show all " + ids.length + " waiting wishes on the invitation?")) return;
      var res = await sb.from("wishes").update({ approved: true }).in("id", ids);
      if (res.error) return fail(res.error);
      wishes.forEach(function (w) { w.approved = true; });
      renderWishes();
    });
    $("#linkForm").addEventListener("submit", makeLinks);
    try { $("#linkNames").value = localStorage.getItem("kadnikah-guest-names") || ""; } catch (err) { /* ignore */ }

    var s = await sb.from("settings").select("data").eq("id", 1).maybeSingle();
    if (!s.error && s.data && s.data.data) details = s.data.data;
    loadWishes();
  }

  window.AdminExtras = { init: init };
})();
