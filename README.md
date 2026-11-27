# Larissa Wyss: internship application site

Site (English, German, Indonesian) for Larissa's two-week teaching internship in Bali, 1–14 February 2027, with a small admin area.

- `index.html`: the public site (HTML, CSS, JS, all texts in a `T` dictionary)
- `admin.html`: admin dashboard at `/admin` (add schools, copy links and messages, see statistics)
- `server.js`: Node server (routes, login, tracking API, downloads); `lib/` holds the JSON store and the letter PDF generator
- `media/docs/`: CV PDFs and editable Word letters; the school letters are generated on request

## How it works
- Each school gets its own link `/s/<token>`: school name, personal paragraph, language, link preview and the cover letter PDF are personalised.
- Statistics (anonymous, no cookies): opens, devices, active time, scroll depth, sections reached, clicks on WhatsApp/e-mail, downloads, forwards.
- The owner's own visits (logged in) are not counted. Visitors with Do Not Track are not counted.

## Environment variables
- `ADMIN_PASSWORD`: login for `/admin` (admin is disabled without it)
- `SESSION_SECRET`: random string used to sign the login cookie
- `DATA_DIR`: where `schools.json` and `sessions.json` live. On Railway, mount a volume and point this at it (e.g. `/data`), otherwise data is lost on redeploy.

Run locally: `ADMIN_PASSWORD=test npm start`, then open http://localhost:3000 and http://localhost:3000/admin.
