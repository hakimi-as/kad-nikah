<div align="center">

# Kad Nikah

**A wedding invitation you walk into.**

A carved gate swings open onto a garden drawn in ink and watercolour, and the camera glides from one detail to the next.<br>
Made for phones, in English and Bahasa Melayu.

### [View the live invitation →](https://kadnikah.netlify.app/)

<img src="docs/screenshots/gate.jpg" width="260" alt="Illustrated carved gate with roses and a gold monogram">&nbsp;
<img src="docs/screenshots/invitation.jpg" width="260" alt="The couple in the garden below the invitation text">&nbsp;
<img src="docs/screenshots/night.jpg" width="260" alt="The same garden at night, drawn in gold ink on deep blue">

*The gate · The garden by day · The garden by night*

<img src="docs/screenshots/itinerary.jpg" width="260" alt="Itinerary above the dessert table">&nbsp;
<img src="docs/screenshots/location.jpg" width="260" alt="Venue and map buttons beside an embroidered velvet drape">&nbsp;
<img src="docs/screenshots/rsvp.jpg" width="260" alt="RSVP button and countdown by the staircase">

*Itinerary · Location · RSVP and countdown*

</div>

## Features

**For guests**
- One continuous garden: each swipe moves the camera to the next scene
- Hand-drawn scenery, turning to gold ink at night (Malaysia time)
- A photo album with turning pages
- Guestbook signatures and voice wishes
- English / Bahasa Melayu switch
- RSVP, wishes wall and shared guest photos
- Google Maps, Waze, phone calendar and Google Calendar links
- Personalised links (`?to=Name`)
- Opens quickly on repeat visits and works with a weak signal

**For organizers** (`/admin`)
- RSVP list with headcount and Excel download
- Edit names, date, venue, itinerary, contacts and music, with a preview
- Manage photos and approve wishes
- Create invitation links for individual guests

## Built with

- HTML, CSS and vanilla JavaScript, with no framework and no build step
- [Supabase](https://supabase.com/) for the database, storage and sign-in, protected by row-level security
- A service worker for offline caching
- Hosted on [Netlify](https://www.netlify.com/)
- Python scripts in `tools/` for preparing the artwork

## Run it yourself

```bash
git clone https://github.com/hakimi-as/kad-nikah.git
cd kad-nikah
python -m http.server 8000
```

Open `http://localhost:8000/` (dashboard: `/admin.html`).

> **Before running**, replace `supabaseUrl` and `supabaseKey` in `js/config.js` with your own, or leave both blank. Otherwise your test entries go into this wedding's database.

### Set up your own Supabase

1. Create a project and put its URL and **publishable** key in `js/config.js`.
2. In the SQL Editor run `supabase/setup.sql`, then `supabase/settings.sql`, `supabase/wishes.sql` and `supabase/keepsakes.sql`.
3. Create a user under Authentication, then run `supabase/add-organizer.sql` with that email.
4. Sign in at `/admin.html` and fill in your event details.

## Project layout

```
index.html    invitation          js/        behaviour (v3.js camera, v4.js drawing)
admin.html    organizer dashboard css/       styles
sw.js         offline cache       supabase/  database setup
assets/       artwork and fonts   tools/     image preparation
```

---

<sub>Screenshots use the sample details in <code>js/config.js</code>.</sub>
