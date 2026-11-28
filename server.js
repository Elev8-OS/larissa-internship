// Larissa internship site: static pages, per-school links (/s/<token>), tracking, admin API and personalised letter PDFs.
// Dependencies: pdfkit only. Persistent data lives in DATA_DIR (mount a Railway volume there).
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const store = require("./lib/store");
const geo = require("./lib/geo");
const enrich = require("./lib/enrich");
const REWRITE = { running: false, total: 0, done: 0, failed: 0, current: "", backup: "" };
const { buildLetter } = require("./lib/letter");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".mp4": "video/mp4", ".jpg": "image/jpeg", ".png": "image/png",
  ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
const LANGS = ["en", "de", "id"];
const COOKIE = "lw_admin";

// ---------- helpers ----------
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();
const sign = (v) => crypto.createHmac("sha256", SECRET).update(v).digest("hex");
function parseCookies(req) {
  const o = {};
  String(req.headers.cookie || "").split(";").forEach((p) => { const i = p.indexOf("="); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); });
  return o;
}
function isAdmin(req) {
  const c = parseCookies(req)[COOKIE];
  if (!c) return false;
  const [exp, sig] = c.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = sign("a." + exp);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
const isHttps = (req) => (req.headers["x-forwarded-proto"] || "").split(",")[0] === "https";
const origin = (req) => (req.headers["x-forwarded-proto"] || "http").split(",")[0] + "://" + (req.headers["x-forwarded-host"] || req.headers.host || "localhost");
function json(res, code, obj, extra) {
  res.writeHead(code, Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, extra || {}));
  res.end(JSON.stringify(obj));
}
function readBody(req, max) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on("data", (c) => { n += c.length; if (n > max) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  let h = hits.get(key);
  if (!h || now - h.t > windowMs) h = { t: now, n: 0 };
  h.n++; hits.set(key, h);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.t > windowMs) hits.delete(k);
  return h.n > max;
}
const ip = (req) => (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const safeJson = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const asciiName = (s) => String(s).normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "School";

// ---------- pages ----------
let indexCache = { m: 0, html: "" };
function indexHtml() {
  const f = path.join(ROOT, "index.html");
  const m = fs.statSync(f).mtimeMs;
  if (m !== indexCache.m) indexCache = { m, html: fs.readFileSync(f, "utf8") };
  return indexCache.html;
}
const OG = {
  en: (n) => ["Larissa Wyss for " + n, "Swiss teacher in training. Indonesian roots. Two-week internship in Bali, 1–14 February 2027. Prepared for " + n + "."],
  de: (n) => ["Larissa Wyss für " + n, "Angehende Schweizer Lehrerin mit indonesischen Wurzeln. Zweiwöchiges Praktikum in Bali, 1.–14. Februar 2027. Vorbereitet für " + n + "."],
  id: (n) => ["Larissa Wyss untuk " + n, "Calon guru dari Swiss dengan akar Indonesia. Magang dua minggu di Bali, 1–14 Februari 2027. Disiapkan untuk " + n + "."],
};
function sendIndex(req, res, school) {
  let html = indexHtml();
  let sdata = null, title = "Larissa Wyss, Teacher in Training", desc = "Swiss teacher in training. Ready to lead your class in Bali, 1–14 February 2027.";
  if (school) {
    if (school.kind === "person") sdata = { k: school.token, l: school.lang, p: 1 };
    else sdata = { k: school.token, n: school.name, l: school.lang, sal: school.salutation, c: school.contactName, note: school.note };
    if (school.kind !== "person") { const o = (OG[school.lang] || OG.en)(school.name); title = o[0]; desc = o[1]; }
    html = html.replace("</head>", '<meta name="robots" content="noindex,nofollow">\n</head>');
  }
  if (isAdmin(req)) sdata = Object.assign(sdata || {}, { admin: 1 });
  const base = origin(req);
  html = html
    .replace(/<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="' + esc(title) + '">')
    .replace(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="' + esc(desc) + '">')
    .replace('<meta property="og:url" content="__ORIGIN__/">', '<meta property="og:url" content="' + esc(base + req.url.split("?")[0]) + '">')
    .split("__ORIGIN__").join(base)
    .replace("__SDATA__", safeJson(sdata));
  res.writeHead(200, { "Content-Type": TYPES[".html"], "Cache-Control": "no-store", "X-Robots-Tag": school ? "noindex" : "all" });
  res.end(html);
}
function sendFile(req, res, file, cacheCtl, extraHeaders) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
    const range = req.headers.range;
    const base = Object.assign({ "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": cacheCtl }, extraHeaders || {});
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m && m[1] ? parseInt(m[1], 10) : 0;
      let end = m && m[2] ? parseInt(m[2], 10) : st.size - 1;
      if (isNaN(start) || isNaN(end) || start > end || start >= st.size) { res.writeHead(416, { "Content-Range": "bytes */" + st.size }); return res.end(); }
      end = Math.min(end, st.size - 1);
      res.writeHead(206, Object.assign(base, { "Content-Range": "bytes " + start + "-" + end + "/" + st.size, "Content-Length": end - start + 1 }));
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, Object.assign(base, { "Content-Length": st.size }));
    fs.createReadStream(file).pipe(res);
  });
}

// ---------- downloads (/d/<token|g>/<cv|letter>/<lang>?s=<session>) ----------
function download(req, res, parts, query) {
  const tok = parts[0], kind = parts[1], lang = LANGS.includes(parts[2]) ? parts[2] : "en";
  const school = tok === "g" ? null : store.getByToken(tok);
  if (tok !== "g" && !school) { res.writeHead(404); return res.end("Not found"); }
  const U = lang.toUpperCase();
  const sid = query.get("s") || "";
  if (!isAdmin(req) && sid) store.track({ s: sid, k: school ? school.token : "", e: kind === "cv" ? "cv" : kind === "letter" ? "letter" : "dl_other", d: { x: lang } });
  const docs = path.join(ROOT, "media", "docs");
  if (kind === "cv") return sendFile(req, res, path.join(docs, "Larissa-Wyss_CV_" + U + ".pdf"), "no-store", { "Content-Disposition": 'attachment; filename="Larissa-Wyss_CV_' + U + '.pdf"' });
  if (kind === "letter") {
    if (!school || school.kind === "person") return sendFile(req, res, path.join(docs, "Larissa-Wyss_Cover-Letter_" + U + ".pdf"), "no-store", { "Content-Disposition": 'attachment; filename="Larissa-Wyss_Cover-Letter_' + U + '.pdf"' });
    const copy = Object.assign({}, school, { note: lang === school.lang ? school.note : "" });
    res.writeHead(200, { "Content-Type": "application/pdf", "Cache-Control": "no-store", "Content-Disposition": 'attachment; filename="Larissa-Wyss_Cover-Letter_' + asciiName(school.name) + "_" + U + '.pdf"' });
    const doc = buildLetter(copy, lang);
    return doc.pipe(res);
  }
  res.writeHead(404); res.end("Not found");
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  if (p === "/api/t" && m === "POST") {
    if (limited("t:" + ip(req), 240, 60000)) { res.writeHead(429); return res.end(); }
    try {
      const body = JSON.parse(await readBody(req, 4096));
      if (!isAdmin(req)) store.track(body);
    } catch (e) {}
    res.writeHead(204); return res.end();
  }
  if (p === "/api/login" && m === "POST") {
    if (!ADMIN_PASSWORD) return json(res, 503, { error: "Admin ist nicht eingerichtet (ADMIN_PASSWORD fehlt)." });
    if (limited("l:" + ip(req), 8, 60000)) return json(res, 429, { error: "Zu viele Versuche. Bitte kurz warten." });
    let b; try { b = JSON.parse(await readBody(req, 2048)); } catch (e) { return json(res, 400, { error: "Ungültig" }); }
    if (!crypto.timingSafeEqual(sha(b.password || ""), sha(ADMIN_PASSWORD))) return json(res, 401, { error: "Passwort falsch." });
    const exp = Date.now() + 30 * 86400e3;
    const cookie = COOKIE + "=" + exp + "." + sign("a." + exp) + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + 30 * 86400 + (isHttps(req) ? "; Secure" : "");
    return json(res, 200, { ok: true }, { "Set-Cookie": cookie });
  }
  if (p === "/api/logout" && m === "POST") return json(res, 200, { ok: true }, { "Set-Cookie": COOKIE + "=; Path=/; HttpOnly; Max-Age=0" });
  if (p === "/api/import-contacts" && m === "POST") {
    const tok = process.env.CONTACTS_TOKEN || "";
    const given = String(new URL(req.url, "http://x").searchParams.get("t") || req.headers["x-token"] || "");
    if (limited("ic:" + ip(req), 20, 60000)) return json(res, 429, { error: "Zu viele Versuche" });
    if (tok.length < 24 || given.length !== tok.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(tok))) return json(res, 403, { error: "Zugang abgelehnt" });
    let raw = ""; try { raw = await readBody(req, 300000); } catch (e) { return json(res, 400, { error: "Zu gross" }); }
    let items = [];
    const t0 = raw.trim();
    if (/^[\[{]/.test(t0)) { try { let j = JSON.parse(t0); if (!Array.isArray(j)) j = j.contacts || [j]; items = j.map((c) => ({ name: c.name || c.Name || "", phone: c.phone || c.Phone || c.tel || "" })); } catch (e) { return json(res, 400, { error: "Ungültiges JSON" }); } }
    else items = t0.split(/\r?\n/).map((l) => l.split(/[|;\t]/).map((x) => x.trim())).map((a) => {
      const last = a.length > 1 ? a[a.length - 1] : "", isPh = last.replace(/\D/g, "").length >= 6;
      return { name: (isPh ? a.slice(0, -1) : a).filter(Boolean).join(" "), phone: isPh ? last : "" };
    }).filter((c) => c.name && !/^[\d+\s()-]+$/.test(c.name));
    const digits = (x) => String(x || "").replace(/\D/g, "");
    const people = store.listSchools().filter((x) => x.kind === "person");
    const seenN = new Set(people.map((x) => x.name.toLowerCase())), seenP = new Set(people.map((x) => digits(x.phone)).filter((x) => x.length > 6));
    const out = { added: [], skipped: [] };
    for (const c of items.slice(0, 500)) {
      const name = String(c.name || "").replace(/\s+/g, " ").trim().slice(0, 90), phone = String(c.phone || "").replace(/[^\d+ ()-]/g, "").trim().slice(0, 30), d = digits(phone);
      if (!name) continue;
      if (seenN.has(name.toLowerCase()) || (d.length > 6 && seenP.has(d))) { out.skipped.push(name); continue; }
      try { store.createSchool({ kind: "person", name, phone, lang: "en", salutation: "team" }, true); seenN.add(name.toLowerCase()); if (d.length > 6) seenP.add(d); out.added.push(name); } catch (e) { out.skipped.push(name); }
    }
    const nocode = out.added.filter((n) => { const c = items.find((x) => String(x.name).replace(/\s+/g, " ").trim() === n); return c && c.phone && !/^\s*(\+|00)/.test(c.phone); });
    return json(res, 200, Object.assign({ message: out.added.length + " neu angelegt, " + out.skipped.length + " übersprungen" + (nocode.length ? ". Ohne Landesvorwahl (kein WhatsApp-Link): " + nocode.join(", ") : "") }, out, { nocode }));
  }
  if (!isAdmin(req)) return json(res, 401, { error: "Nicht angemeldet" });
  if (m !== "GET" && !/application\/json/.test(req.headers["content-type"] || "")) return json(res, 415, { error: "JSON erwartet" });

  if (p === "/api/contacts-setup" && m === "GET") {
    const tok = process.env.CONTACTS_TOKEN || "";
    return json(res, 200, { ready: tok.length >= 24, url: tok.length >= 24 ? "https://" + (req.headers["x-forwarded-host"] || req.headers.host) + "/api/import-contacts?t=" + tok : "" });
  }
  if (p === "/api/schools" && m === "GET") {
    const st = store.stats();
    return json(res, 200, { checklist: store.getChecklist(), schools: store.listSchools().map((s) => Object.assign({}, s, { stats: st[s.token] || null })), general: st[""] || null, origin: origin(req) });
  }
  if (p === "/api/schools" && m === "POST") {
    try { const b = JSON.parse(await readBody(req, 8192)); return json(res, 200, store.createSchool(b, !!b.force)); } catch (e) { return json(res, e.dup ? 409 : 400, { error: e.message }); }
  }
  const mm = /^\/api\/schools\/([a-f0-9]+)$/.exec(p);
  if (mm && m === "PUT") {
    try { return json(res, 200, store.updateSchool(mm[1], JSON.parse(await readBody(req, 8192)))); } catch (e) { return json(res, 400, { error: e.message }); }
  }
  if (mm && m === "DELETE") return json(res, store.deleteSchool(mm[1]) ? 200 : 404, { ok: true });
  if (p === "/api/checklist" && m === "PUT") {
    try { return json(res, 200, store.setChecklist(JSON.parse(await readBody(req, 8192)))); } catch (e) { return json(res, 400, { error: e.message }); }
  }
  if (p === "/api/rewrite-notes" && (m === "GET" || m === "POST")) {
    if (!isAdmin(req)) return json(res, 401, { error: "Nicht angemeldet" });
    if (m === "GET") return json(res, 200, REWRITE);
    if (REWRITE.running) return json(res, 200, REWRITE);
    if (!/^sk-ant-/.test(process.env.ANTHROPIC_API_KEY || "")) return json(res, 400, { error: "Kein gültiger ANTHROPIC_API_KEY auf dem Server gesetzt" });
    const list = store.listSchools().filter((x) => x.kind !== "person" && (x.status === "draft" || !x.status));
    Object.assign(REWRITE, { running: true, total: list.length, done: 0, failed: 0, current: "", started: Date.now(), backup: "" });
    (async () => {
      const bk = [];
      for (const x of list) {
        REWRITE.current = x.name;
        try {
          const ai = await enrich.askClaude(fetch, x.name, x.address || "", "", {}, { lang: x.lang || "en", context: x.internal || "", oldNote: x.note || "" });
          if (ai && ai.note) {
            bk.push({ id: x.id, name: x.name, old: x.note || "" });
            store.updateSchool(x.id, { note: ai.note, log: (x.log || []).concat([{ t: Date.now(), x: "Absatz neu geschrieben. Vorher: " + (x.note || "(leer)").slice(0, 330) }]) });
          } else REWRITE.failed++;
        } catch (e) { REWRITE.failed++; console.error("rewrite failed", x.name, e.message); }
        REWRITE.done++;
      }
      try { const fn = "notes-backup-" + Date.now() + ".json"; require("fs").writeFileSync(require("path").join(process.env.DATA_DIR || "data", fn), JSON.stringify(bk, null, 1)); REWRITE.backup = fn; } catch (e) {}
      REWRITE.running = false; REWRITE.current = "";
    })();
    return json(res, 200, REWRITE);
  }
  if (p === "/api/maps" && m === "POST") {
    try {
      const b = JSON.parse(await readBody(req, 2048));
      let u = String(b.url || "").trim();
      const cm = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(u);
      if (cm) {
        const lat = Number(cm[1]), lng = Number(cm[2]);
        if (!geo.inID(lat, lng)) throw new Error("Die Koordinaten liegen nicht in Indonesien. Reihenfolge: Breite, Länge, z. B. -8.65, 115.14");
        const dup0 = store.findDuplicate({ name: "", lat, lng });
        let address0 = "", name0 = "";
        try { const r = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=" + lat + "&lon=" + lng, { headers: { "User-Agent": "larissa-internship-admin/1.0" }, signal: AbortSignal.timeout(6000) }); const j = await r.json(); address0 = j.display_name || ""; name0 = j.name || ""; } catch (e) {}
        return json(res, 200, Object.assign({ address: address0, name: name0, lat, lng, dup: dup0 ? dup0.name : "" }, geo.fromHome(lat, lng)));
      }
      if (!/^https?:\/\//i.test(u)) throw new Error("Bitte einen Google-Maps-Link oder Koordinaten einfügen");
      const okHost = (x) => /(^|\.)(google\.[a-z.]+|goo\.gl|maps\.app\.goo\.gl)$/i.test(new URL(x).hostname);
      if (!okHost(u)) {
        const hn = new URL(u).hostname;
        if (!/\./.test(hn) || /^(\d+\.){3}\d+$/.test(hn) || /^(localhost|.*\.(local|internal))$/i.test(hn)) throw new Error("Das ist keine gültige Website");
        const ex = await Promise.race([enrich.enrich("", "", null, null, { site: new URL(u).origin }), new Promise((r) => setTimeout(() => r(null), 90000))]).catch(() => null);
        if (!ex || (!ex.website && !ex.ai)) throw new Error("Die Website konnte nicht gelesen werden. Bitte einen Google-Maps-Link versuchen.");
        const nm = ex.siteName || "";
        console.log("website import:", nm, "->", [ex.website, ex.email, ex.phone, ex.address].join(" | "));
        let pos = null;
        if (nm || ex.address) { try { pos = await geo.geocode(nm, ex.address || ""); } catch (e) {} }
        if (pos && !geo.inID(pos.lat, pos.lng)) pos = null;
        const dupw = store.findDuplicate({ name: nm, lat: pos && pos.lat, lng: pos && pos.lng });
        return json(res, 200, Object.assign({ name: nm, address: ex.address || "", extra: ex, dup: dupw ? dupw.name : "", nopos: !pos, approx: pos && pos.approx }, pos ? Object.assign({ lat: pos.lat, lng: pos.lng }, geo.fromHome(pos.lat, pos.lng)) : {}));
      }
      const found = await geo.resolveMaps(u, okHost);
      if (!found.lat) console.error("maps lookup failed:", found.trail);
      if (found.lat && !geo.inID(found.lat, found.lng)) { found.lat = null; }
      if (!found.lat && (found.address || found.name)) {
        const gc = await geo.geocode(found.name, found.address);
        if (gc) { found.lat = gc.lat; found.lng = gc.lng; found.approx = gc.approx; console.log("maps geocoded via", gc.src); }
        else console.error("maps geocode failed for:", found.name, "|", found.address);
      }
      const extra = async (n, a) => { try { const x = n ? await Promise.race([enrich.enrich(n, a || "", found.lat, found.lng), new Promise((r) => setTimeout(() => r(null), 90000))]) : null; console.log("enrich:", n, "->", x ? [x.website, x.email, x.phone].join(" | ") : "nothing"); return x; } catch (e) { console.error("enrich failed", e.message); return null; } };
      if (!found.lat && (found.name || found.address)) return json(res, 200, { extra: await extra(found.name, found.address), name: found.name, address: found.address || "", nopos: true, dup: (store.findDuplicate({ name: found.name }) || {}).name || "" });
      if (!found.lat) throw new Error("Kein Standort im Link gefunden (Ende: " + found.trail + "). Tipp: Koordinaten wie «-8.65, 115.14» oder den langen Link aus dem Browser einfügen.");
      let address = found.address || "";
      if (!address) try {
        const r = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=" + found.lat + "&lon=" + found.lng, { headers: { "User-Agent": "larissa-internship-admin/1.0" }, signal: AbortSignal.timeout(6000) });
        const j = await r.json(); address = j.display_name || "";
      } catch (e) {}
      const dup = store.findDuplicate({ name: found.name, lat: found.lat, lng: found.lng });
      return json(res, 200, Object.assign({ address, dup: dup ? dup.name : "", extra: await extra(found.name, address) }, found, geo.fromHome(found.lat, found.lng)));
    } catch (e) { return json(res, 400, { error: e.message }); }
  }
  if (p === "/api/changelog" && m === "GET") {
    if (!isAdmin(req)) return json(res, 401, { error: "Nicht angemeldet" });
    let text = "";
    try { text = fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8"); } catch (e) {}
    return json(res, 200, { text });
  }
  if (p === "/api/export" && m === "GET") {
    res.writeHead(200, { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="larissa-backup-' + new Date().toISOString().slice(0, 10) + '.json"' });
    return res.end(JSON.stringify(store.exportAll(), null, 1));
  }
  return json(res, 404, { error: "Not found" });
}

// ---------- router ----------
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://x");
    let pathname; try { pathname = decodeURIComponent(url.pathname); } catch (e) { res.writeHead(400); return res.end(); }
    if (pathname === "/health") { res.writeHead(200, { "Content-Type": "text/plain" }); return res.end("ok"); }
    if (pathname === "/robots.txt") { res.writeHead(200, { "Content-Type": "text/plain" }); return res.end("User-agent: *\nDisallow: /admin\nDisallow: /s/\nDisallow: /api/\nDisallow: /d/\n"); }
    if (pathname.startsWith("/api/")) return api(req, res, url);
    if (pathname === "/admin" || pathname === "/admin/") {
      return sendFile(req, res, path.join(ROOT, "admin.html"), "no-store", { "X-Robots-Tag": "noindex" });
    }
    if (pathname === "/favicon.ico") return sendFile(req, res, path.join(ROOT, "media", "favicon-32.png"), "public, max-age=86400");
    if (pathname === "/") return sendIndex(req, res, null);
    const sm = /^\/s\/([a-z0-9-]{3,40})\/?$/.exec(pathname);
    if (sm) return sendIndex(req, res, store.getByToken(sm[1]));
    const dm = /^\/d\/([a-z0-9-]{1,40})\/(cv|letter)\/(en|de|id)$/.exec(pathname);
    if (dm) return download(req, res, [dm[1], dm[2], dm[3]], url.searchParams);
    const rel = path.posix.normalize(pathname);
    if (rel.startsWith("/vendor/leaflet/")) {
      const file = path.join(ROOT, path.normalize(rel));
      if (!file.startsWith(path.join(ROOT, "vendor", "leaflet"))) { res.writeHead(403); return res.end(); }
      return sendFile(req, res, file, "public, max-age=86400");
    }
    if (rel.startsWith("/media/")) {
      const file = path.join(ROOT, path.normalize(rel));
      if (!file.startsWith(path.join(ROOT, "media"))) { res.writeHead(403); return res.end(); }
      return sendFile(req, res, file, "public, max-age=86400");
    }
    res.writeHead(404, { "Content-Type": "text/plain" }); res.end("Not found");
  } catch (e) {
    console.error(e);
    if (!res.headersSent) { res.writeHead(500, { "Content-Type": "text/plain" }); }
    res.end("Server error");
  }
}).listen(PORT, "0.0.0.0", () => console.log("Listening on " + PORT + (ADMIN_PASSWORD ? "" : " (ADMIN_PASSWORD not set: admin disabled)")));
