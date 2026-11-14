/* ============================================================
   KAD NIKAH — semua maklumat majlis di sini.
   Edit this file only; the page reads everything from it.
   ============================================================ */
window.CONFIG = {
  // Pengantin
  groom: "Ikhmal",
  bride: "Tasha",
  groomFull: "Muhammad Ikhmal bin Rahman",
  brideFull: "Nur Tasha binti Kamal",

  // Tuan rumah (ibu bapa yang menjemput)
  hostFather: "Rahman bin Yusof",
  hostMother: "Halimah binti Ahmad",
  hostSide: "Keluarga Pengantin Lelaki",
  childLabel: "putera kami",

  // Tarikh & masa (ISO, waktu Malaysia +08:00) — used by countdown & calendar
  start: "2027-03-13T11:00:00+08:00",
  end: "2027-03-13T16:00:00+08:00",
  // Teks paparan
  dayText: "Sabtu",
  dateText: "13 Mac 2027",
  dateShort: "13 . 03 . 2027",
  timeText: "11:00 pagi – 4:00 petang",

  // Lokasi
  venue: "Dewan Seri Melati",
  address: "Jalan Kenanga 7/2, Seksyen 7, 40000 Shah Alam, Selangor",
  mapsQuery: "", // optional: exact place name or "lat,lng". Blank = venue + address

  // Aturcara
  itinerary: [
    { time: "11:00 pagi", title: "Ketibaan tetamu", note: "Jamuan makan bermula" },
    { time: "12:30 tgh", title: "Ketibaan pengantin", note: "Diiringi paluan kompang" },
    { time: "1:00 ptg", title: "Sesi bergambar" },
    { time: "4:00 ptg", title: "Majlis bersurai" }
  ],

  // Galeri — put photos in /assets and set src, e.g. "assets/photo1.jpg".
  // Empty src shows a placeholder.
  gallery: [
    { src: "", caption: "Pertemuan" },
    { src: "", caption: "Bertunang" },
    { src: "", caption: "Akad Nikah" },
    { src: "", caption: "Selamanya" }
  ],

  // RSVP dihantar melalui WhatsApp ke nombor ini (format 60xxxxxxxxx)
  rsvpWhatsApp: "60123456789",
  rsvpNote: "Mohon maklumkan kehadiran sebelum 27 Februari 2027",

  // Hubungi
  contacts: [
    { name: "Rahman", role: "Bapa", phone: "60123456789" },
    { name: "Halimah", role: "Ibu", phone: "60129876543" },
    { name: "Aiman", role: "Abang", phone: "60131112222" }
  ],

  hashtag: "#IkhmalTashaBersatu",

  // Muzik latar — drop an mp3 at this path. Leave "" to disable.
  music: "assets/music.mp3"
};
