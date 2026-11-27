// Rough scooter estimate from The R Apartments, Pererenan (straight line x 1.35, urban scooter speeds).
const HOME = [-8.649273, 115.123774];
function hav(a, b) {
  const p = Math.PI / 180, dl = (b[1] - a[1]) * p, dp = (b[0] - a[0]) * p;
  const x = Math.sin(dp / 2) ** 2 + Math.cos(a[0] * p) * Math.cos(b[0] * p) * Math.sin(dl / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
function fromHome(lat, lng) {
  const km = hav(HOME, [lat, lng]) * 1.35;
  const sp = km < 8 ? 22 : km < 20 ? 26 : 29;
  return { distKm: Math.round(km), distMin: Math.max(5, Math.round((km / sp) * 60 / 5) * 5) };
}
// Reads name and coordinates from a Google Maps link (after redirects).
function parseMaps(u) {
  let name = "", lat = null, lng = null;
  const pm = /\/maps\/place\/([^/@?]+)/.exec(u);
  if (pm) { try { name = decodeURIComponent(pm[1].replace(/\+/g, " ")); } catch (e) { name = pm[1].replace(/\+/g, " "); } }
  let m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(u) || /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(u) || /[?&](?:q|query|ll)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/.exec(u);
  if (m) { lat = Number(m[1]); lng = Number(m[2]); }
  return { name, lat, lng };
}
function distKm(a, b, c, d) { return hav([a, b], [c, d]); }
// Follows a Google Maps (short) link and extracts name and coordinates; falls back to reading the page itself.
async function resolveMaps(start, okHost) {
  const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
  const H = { "User-Agent": UA, "Accept-Language": "en", Cookie: "SOCS=CAI; CONSENT=YES+cb" };
  let u = start, found = parseMaps(u), html = "", trail = [];
  for (let i = 0; i < 8; i++) {
    if (found.lat && found.name) break;
    const r = await fetch(u, { redirect: "manual", headers: H, signal: AbortSignal.timeout(9000) });
    trail.push(r.status);
    const loc = r.headers.get("location");
    if (loc) {
      let nu = new URL(loc, u).toString();
      try { const x = new URL(nu); if (/consent\./.test(x.hostname) && x.searchParams.get("continue")) nu = x.searchParams.get("continue"); } catch (e) {}
      if (!okHost(nu)) break;
      u = nu;
      const f = parseMaps(u);
      if (f.name) found.name = found.name || f.name;
      if (f.lat) { found.lat = f.lat; found.lng = f.lng; }
      continue;
    }
    if (r.ok) { html = (await r.text()).slice(0, 2000000); }
    break;
  }
  if (!found.lat && html) {
    const pats = [/center=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/, /\[null,null,(-?\d+\.\d+),(-?\d+\.\d+)\]/, /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/, /ll=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/];
    for (const p of pats) { const m = p.exec(html); if (m) { found.lat = Number(m[1]); found.lng = Number(m[2]); break; } }
  }
  if (!found.name && html) {
    const m = /<meta property="og:title" content="([^"]+)"/.exec(html) || /<title>([^<]+)<\/title>/.exec(html);
    if (m) found.name = m[1].replace(/ - Google Maps.*$/, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").trim();
    if (found.name === "Google Maps") found.name = "";
  }
  found.trail = u.slice(0, 160) + " [" + trail.join(",") + "]";
  return found;
}
module.exports = { resolveMaps, HOME, fromHome, parseMaps, distKm };
