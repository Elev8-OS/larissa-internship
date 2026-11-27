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
  let name = "", lat = null, lng = null, address = "";
  const pm = /\/maps\/place\/([^/@?]+)/.exec(u);
  if (pm) { try { name = decodeURIComponent(pm[1].replace(/\+/g, " ")); } catch (e) { name = pm[1].replace(/\+/g, " "); } }
  const qm = /[?&]q=([^&#]+)/.exec(u);
  if (qm && !name) {
    let q = ""; try { q = decodeURIComponent(qm[1].replace(/\+/g, " ")); } catch (e) { q = qm[1].replace(/\+/g, " "); }
    if (q && !/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(q.trim())) { name = q.split(",")[0].trim(); address = q.split(",").slice(1).map((x) => x.trim()).filter(Boolean).join(", "); }
  }
  let m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(u) || /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(u) || /[?&](?:q|query|ll)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/.exec(u);
  if (m) { lat = Number(m[1]); lng = Number(m[2]); }
  return { name, lat, lng, address };
}
// Follows a Google Maps (short) link and extracts name and coordinates; tries several client identities and falls back to reading the page.
const UAS = ["curl/8.5.0", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"];
function unesc(t) { return t.replace(/\\u003d/gi, "=").replace(/\\u0026/gi, "&").replace(/\\u002F/gi, "/").replace(/\\\//g, "/").replace(/&amp;/g, "&"); }
const inID = (la, ln) => la >= -11.5 && la <= 6.5 && ln >= 94.5 && ln <= 141.5;
function pageCoords(html) {
  const pats = [/center=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/, /\[null,null,(-?\d+\.\d+),(-?\d+\.\d+)\]/, /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/, /ll=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/];
  for (const p of pats) {
    const re = new RegExp(p.source, "g"); let m, n = 0;
    while ((m = re.exec(html)) && n++ < 50) { const la = Number(m[1]), ln = Number(m[2]); if (inID(la, ln)) return [la, ln]; }
  }
  return null;
}
async function tryResolve(start, okHost, ua) {
  const H = { "User-Agent": ua, "Accept-Language": "en", Cookie: "SOCS=CAI; CONSENT=YES+cb" };
  let u = start, found = parseMaps(u), trail = [], html = "";
  if (found.lat && !inID(found.lat, found.lng)) { found.lat = null; found.lng = null; }
  for (let i = 0; i < 8; i++) {
    if (found.lat && found.name) break;
    let r;
    try { r = await fetch(u, { redirect: "manual", headers: H, signal: AbortSignal.timeout(9000) }); } catch (e) { trail.push("Fehler"); break; }
    trail.push(r.status);
    const loc = r.headers.get("location");
    let next = loc ? new URL(loc, u).toString() : "";
    if (!loc && r.ok) {
      html = unesc((await r.text()).slice(0, 2000000));
      const m = /<meta[^>]+http-equiv=["']refresh["'][^>]+url=([^"']+)/i.exec(html) || /(?:window\.location(?:\.href)?|location\.replace)\s*[=(]\s*["']([^"']+)/.exec(html) || /https?:\/\/(?:www\.)?google\.[a-z.]+\/maps\/(?:place|search|@)[^"'\s<>\\]+/.exec(html);
      if (m) { try { next = new URL(m[1] || m[0], u).toString(); } catch (e) {} }
      if (next && next === u) next = "";
    }
    if (next) {
      try { const x = new URL(next); if (/consent\./.test(x.hostname) && x.searchParams.get("continue")) next = x.searchParams.get("continue"); } catch (e) {}
      if (!okHost(next)) { trail.push("blocked:" + new URL(next).hostname); break; }
      u = next;
      const f = parseMaps(u);
      if (f.name) found.name = found.name || f.name;
      if (f.address) found.address = found.address || f.address;
      if (f.lat && inID(f.lat, f.lng)) { found.lat = f.lat; found.lng = f.lng; }
      html = html && found.lat ? html : "";
      continue;
    }
    break;
  }
  if (!found.lat && html) { const c = pageCoords(html); if (c) { found.lat = c[0]; found.lng = c[1]; } }
  if (!found.name && html) {
    const m = /<meta property="og:title" content="([^"]+)"/.exec(html) || /<title>([^<]+)<\/title>/.exec(html);
    if (m) found.name = m[1].replace(/ - Google Maps.*$/, "").replace(/&#39;/g, "'").trim();
    if (found.name === "Google Maps") found.name = "";
  }
  found.trail = ua.slice(0, 6) + ": " + u.slice(0, 140) + " [" + trail.join(",") + "]" + (html && !found.lat ? " Seite: " + (/<title>([^<]{0,60})/.exec(html) || ["", "ohne Titel"])[1] : "");
  return found;
}
async function resolveMaps(start, okHost) {
  let best = null, trails = [];
  for (const ua of UAS) {
    try { const f = await tryResolve(start, okHost, ua); trails.push(f.trail); if (f.lat) { f.trail = trails.join(" | "); return f; } if (!best) best = f; } catch (e) { trails.push(ua.slice(0, 6) + ": " + e.message); }
  }
  best = best || { name: "", lat: null, lng: null };
  best.trail = trails.join(" | ");
  return best;
}
// Looks a place up by text (name + address): Nominatim first, then Photon, from precise to rough queries.
async function geocode(name, address) {
  const UA = { "User-Agent": "larissa-internship-admin/1.0" };
  const tidy = (t) => String(t || "").replace(/\bJl\.?\s*/gi, "Jalan ").replace(/\bNo\.?\s*\d+\w*/gi, "").replace(/\b(Kabupaten|Kecamatan|Regency|Kota|Kec|Kab)\.?\s*/gi, "").replace(/,?\s*Indonesi\w+/gi, "").replace(/\s+/g, " ").replace(/\s+,/g, ",").trim();
  const parts = String(address || "").split(",").map((x) => x.trim()).filter(Boolean);
  const street = parts.find((x) => /^(jl|jalan)\b/i.test(x)) || "";
  const area = parts.filter((x) => !/^(jl|jalan)\b/i.test(x) && !/\d{5}/.test(x))[0] || "";
  const qs = [
    { q: tidy([name].concat(parts).join(", ")), approx: false },
    { q: tidy(name + ", " + area), approx: false },
    { q: tidy(name), approx: false },
    { q: tidy(name + ", Bali"), approx: false },
    { q: tidy(street + ", " + area + ", Bali"), approx: true },
  ].filter((x) => x.q.length > 4 && !(x.approx && !street));
  const seen = new Set();
  for (const { q, approx } of qs) {
    if (seen.has(q)) continue; seen.add(q);
    try {
      const r = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&countrycodes=id&q=" + encodeURIComponent(q), { headers: UA, signal: AbortSignal.timeout(7000) });
      const j = await r.json();
      const hit = (j || []).find((x) => inID(Number(x.lat), Number(x.lon)));
      if (hit) return { lat: Number(hit.lat), lng: Number(hit.lon), approx, src: "osm: " + q };
    } catch (e) {}
    try {
      const r = await fetch("https://photon.komoot.io/api/?limit=5&lat=-8.65&lon=115.15&q=" + encodeURIComponent(q), { headers: UA, signal: AbortSignal.timeout(7000) });
      const j = await r.json();
      const hit = ((j && j.features) || []).find((f) => f.geometry && inID(f.geometry.coordinates[1], f.geometry.coordinates[0]));
      if (hit) return { lat: hit.geometry.coordinates[1], lng: hit.geometry.coordinates[0], approx, src: "photon: " + q };
    } catch (e) {}
  }
  return null;
}
function distKm(a, b, c, d) { return hav([a, b], [c, d]); }
module.exports = { geocode, inID, resolveMaps, HOME, fromHome, parseMaps, distKm };
