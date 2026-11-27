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
module.exports = { HOME, fromHome, parseMaps, distKm };
