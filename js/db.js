/* Supabase helpers shared by the invitation and /admin. */
(function () {
  var C = window.CONFIG;
  var client = null;
  if (C.supabaseUrl && C.supabaseKey && window.supabase) {
    var auth = window.KADNIKAH_ADMIN
      // Admin keeps a login session, but without navigator.locks (can hang in Safari)
      ? { persistSession: true, autoRefreshToken: true, lock: function (name, timeout, fn) { return fn(); } }
      // Guests never sign in
      : { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
    client = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: auth });
  }

  var BUCKET = "photos";

  function publicUrl(path) {
    return C.supabaseUrl.replace(/\/$/, "") + "/storage/v1/object/public/" + BUCKET + "/" + path;
  }

  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { resolve({ img: img, url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Could not read this image")); };
      img.src = url;
    });
  }

  // Downscale to a JPEG no larger than `max` px on its longest side
  function toJpeg(img, max, quality) {
    var scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    var c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) { b ? resolve(b) : reject(new Error("Could not process this image")); }, "image/jpeg", quality);
    });
  }

  // Compress, upload full + thumbnail, then record it in the photos table
  async function uploadPhoto(file, kind, extra) {
    if (!client) throw new Error("Supabase is not configured");
    var loaded = await loadImage(file);
    var full, thumb;
    try {
      full = await toJpeg(loaded.img, 1600, .82);
      thumb = await toJpeg(loaded.img, 480, .75);
    } finally {
      URL.revokeObjectURL(loaded.url);
    }
    var id = newId();
    var path = kind + "/" + id + ".jpg";
    var thumbPath = kind + "/" + id + "-t.jpg";
    var opts = { contentType: "image/jpeg", cacheControl: "31536000", upsert: false };

    var up = await client.storage.from(BUCKET).upload(path, full, opts);
    if (up.error) throw up.error;
    up = await client.storage.from(BUCKET).upload(thumbPath, thumb, opts);
    if (up.error) throw up.error;

    var row = { kind: kind, path: path, thumb_path: thumbPath };
    for (var k in extra) if (extra[k] !== undefined) row[k] = extra[k];
    var ins = await client.from("photos").insert(row);
    if (ins.error) throw ins.error;
    return row;
  }

  async function listPhotos(kind, limit, offset) {
    if (!client) return [];
    var q = client.from("photos").select("*").eq("kind", kind);
    q = kind === "memory"
      ? q.order("sort", { ascending: true }).order("created_at", { ascending: true })
      : q.order("created_at", { ascending: false }).order("id", { ascending: true });
    if (limit) q = q.range(offset || 0, (offset || 0) + limit - 1);
    var res = await q;
    if (res.error) throw res.error;
    return res.data || [];
  }

  async function countPhotos(kind) {
    if (!client) return 0;
    var res = await client.from("photos").select("id", { count: "exact", head: true }).eq("kind", kind);
    if (res.error) throw res.error;
    return res.count || 0;
  }

  /* Photo picker with thumbnails: choose (in several rounds), preview, remove, then upload.
     opts: { max, onChange(count), removeLabel } */
  function makePicker(input, preview, opts) {
    opts = opts || {};
    var max = opts.max || 20;
    var files = [], urls = [], states = [], items = [];

    function render() {
      preview.innerHTML = "";
      items = files.map(function (f, i) {
        var item = document.createElement("div");
        item.className = "pp-item";
        if (states[i]) item.setAttribute("data-state", states[i]);
        var img = document.createElement("img");
        img.src = urls[i];
        img.alt = "";
        var x = document.createElement("button");
        x.type = "button";
        x.className = "pp-remove";
        x.textContent = "×";
        x.setAttribute("aria-label", opts.removeLabel || "Remove");
        x.addEventListener("click", function () {
          URL.revokeObjectURL(urls[i]);
          files.splice(i, 1);
          urls.splice(i, 1);
          states.splice(i, 1);
          render();
        });
        item.appendChild(img);
        item.appendChild(x);
        preview.appendChild(item);
        return item;
      });
      preview.hidden = files.length === 0;
      if (opts.onChange) opts.onChange(files.length);
    }

    input.addEventListener("change", function () {
      Array.prototype.forEach.call(input.files || [], function (f) {
        // Some phones report an empty type for HEIC; let the upload step decide
        if (files.length < max && (!f.type || /^image\//.test(f.type))) {
          files.push(f);
          urls.push(URL.createObjectURL(f));
          states.push("");
        }
      });
      input.value = ""; // allow picking the same photo again after removing it
      render();
    });

    return {
      files: function () { return files.slice(); },
      // state: "uploading" | "done" | "failed"
      mark: function (i, state) {
        states[i] = state;
        if (items[i]) items[i].setAttribute("data-state", state);
      },
      setBusy: function (busy) { preview.classList.toggle("busy", busy); input.disabled = busy; },
      // After a partly failed upload: keep only the failed ones, so a retry doesn't duplicate
      dropDone: function () {
        for (var i = files.length - 1; i >= 0; i--) {
          if (states[i] === "done") {
            URL.revokeObjectURL(urls[i]);
            files.splice(i, 1); urls.splice(i, 1); states.splice(i, 1);
          }
        }
        render();
      },
      clear: function () {
        urls.forEach(function (u) { URL.revokeObjectURL(u); });
        files = []; urls = []; states = [];
        render();
      }
    };
  }

  /* iOS 26: after the on-screen keyboard closes, WebKit can keep a shrunken
     viewport, so fixed elements sit too high and the page scrolls past its end.
     Nudging the scroll position by 1px makes it recalculate. Shared by both pages. */
  (function () {
    function isField(n) { return n && /^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName); }
    var timer = null;
    function resync() {
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (isField(document.activeElement)) return; // keyboard still up
        var x = window.pageXOffset, y = window.pageYOffset;
        window.scrollTo(x, y + 1);
        requestAnimationFrame(function () { window.scrollTo(x, y); });
      }, 120);
    }
    document.addEventListener("focusout", function (e) { if (isField(e.target)) resync(); });
    // Viewport resizes also happen on every toolbar collapse while scrolling; only
    // act on the bug's signature (visible area stuck offset from the top)
    var vv = window.visualViewport;
    if (vv) vv.addEventListener("resize", function () { if (vv.offsetTop > 0) resync(); });
  })();

  window.DB = {
    client: client,
    publicUrl: publicUrl,
    uploadPhoto: uploadPhoto,
    listPhotos: listPhotos,
    countPhotos: countPhotos,
    makePicker: makePicker
  };
})();
