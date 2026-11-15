/* ============================================================
   KAD NIKAH — semua maklumat majlis di sini.
   Edit this file only; the page reads everything from it.

   Fields written as { en: "...", ms: "..." } change with the
   EN | BM switch. Plain strings are the same in both languages.
   ============================================================ */
window.CONFIG = {
  // Supabase (RSVP log, photos). Dashboard → Project Settings → API Keys.
  // Use the PUBLISHABLE key (sb_publishable_...) — never the secret key.
  // Leave blank to run without Supabase (RSVP falls back to WhatsApp only).
  supabaseUrl: "https://nccxqjoptgpozjvhyvbe.supabase.co",
  supabaseKey: "sb_publishable_PWh5N8PjRYb2fJsowGQImw_1EatT9hj",

  // Default language: "en" or "ms". Guests can switch with the EN | BM button.
  // A link ending in ?lang=ms always opens in Malay (handy for older relatives).
  defaultLang: "en",

  // Pengantin
  groom: "Ikhmal",
  bride: "Natasha",
  groomFull: "Mohamad Nur Ikhmal bin Asmadi",
  brideFull: "Nurul Natasha binti Mohammad Khairani",

  // Tuan rumah (ibu bapa yang menjemput)
  hostFather: "Rahman bin Yusof",
  hostMother: "Halimah binti Ahmad",
  hostSide: { en: "Family of the Groom", ms: "Keluarga Pengantin Lelaki" },
  childLabel: { en: "our son", ms: "putera kami" },
  // Shown under each name ("Son of …" / "Daughter of …")
  groomParents: "Rahman bin Yusof & Halimah binti Ahmad",
  brideParents: "Mohammad Khairani bin Abdullah & Siti Aminah binti Hassan",

  // Tarikh & masa (ISO, waktu Malaysia +08:00) — used by countdown & calendar
  start: "2027-06-12T11:00:00+08:00",
  end: "2027-06-12T16:00:00+08:00",
  // Teks paparan
  dayText: { en: "Saturday", ms: "Sabtu" },
  dateText: { en: "12 June 2027", ms: "12 Jun 2027" },
  dateShort: "12 . 06 . 2027",
  hijriText: "", // optional, e.g. "6 Muharram 1449H"
  timeText: { en: "11:00 AM – 4:00 PM", ms: "11:00 pagi – 4:00 petang" },
  // Phone calendar file — if the date/time/venue changes, update this file too
  calendarFile: "assets/walimatul-urus.ics",

  // Lokasi
  venue: "Astana Fartisha",
  address: "Jalan Kenanga 7/2, Seksyen 7, 40000 Shah Alam, Selangor",
  mapsQuery: "", // optional: exact place name or "lat,lng". Blank = venue + address

  // Aturcara
  itinerary: [
    {
      time: { en: "11:00 AM", ms: "11:00 pagi" },
      title: { en: "Guests arrive", ms: "Ketibaan tetamu" },
      note: { en: "Lunch is served", ms: "Jamuan makan bermula" }
    },
    {
      time: { en: "12:30 PM", ms: "12:30 tgh" },
      title: { en: "Arrival of the bride & groom", ms: "Ketibaan pengantin" },
      note: { en: "Accompanied by kompang", ms: "Diiringi paluan kompang" }
    },
    {
      time: { en: "1:00 PM", ms: "1:00 ptg" },
      title: { en: "Photo session", ms: "Sesi bergambar" }
    },
    {
      time: { en: "4:00 PM", ms: "4:00 ptg" },
      title: { en: "End of reception", ms: "Majlis bersurai" }
    }
  ],

  // Galeri — organizers manage photos at /admin. These placeholders only show
  // until the first photo is uploaded there.
  gallery: [
    { src: "", caption: { en: "First Meeting", ms: "Pertemuan" } },
    { src: "", caption: { en: "Engagement", ms: "Bertunang" } },
    { src: "", caption: { en: "Akad Nikah", ms: "Akad Nikah" } },
    { src: "", caption: { en: "Forever", ms: "Selamanya" } }
  ],

  // RSVP is saved to Supabase. After saving, guests can optionally also
  // notify this WhatsApp number (format 60xxxxxxxxx). "" hides that button.
  rsvpWhatsApp: "60175130347",
  rsvpMaxPax: 6, // most guests one RSVP can bring (1–20); editable in /admin → Details
  rsvpNote: {
    en: "Kindly let us know by 27 February 2027",
    ms: "Mohon maklumkan kehadiran sebelum 27 Februari 2027"
  },

  // Hubungi
  contacts: [
    { name: "Rahman", role: { en: "Father", ms: "Bapa" }, phone: "60123456789" },
    { name: "Halimah", role: { en: "Mother", ms: "Ibu" }, phone: "60129876543" },
    { name: "Aiman", role: { en: "Brother", ms: "Abang" }, phone: "60131112222" }
  ],

  hashtag: "#IkhmalTashaBersatu",

  // Muzik latar — drop an mp3 at this path. Leave "" to disable.
  music: "assets/music.mp3"
};
