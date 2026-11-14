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

  window.DB = {
    client: client,
    publicUrl: publicUrl,
    uploadPhoto: uploadPhoto,
    listPhotos: listPhotos
  };
})();
