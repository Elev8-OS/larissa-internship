// Tiny JSON store: schools (written immediately) and visit sessions (written debounced).
// DATA_DIR should point at a persistent volume on Railway (e.g. /data).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
fs.mkdirSync(DIR, { recursive: true });
const F_SCHOOLS = path.join(DIR, "schools.json");
const F_SESS = path.join(DIR, "sessions.json");

function readJson(f, fallback) {
  try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return fallback; }
}
function writeAtomic(f, obj) {
  const tmp = f + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj));
  fs.renameSync(tmp, f);
}

let schools = readJson(F_SCHOOLS, []);
let sessions = readJson(F_SESS, {});
let dirty = false;
setInterval(() => { if (dirty) { dirty = false; try { writeAtomic(F_SESS, sessions); } catch (e) { console.error("write sessions", e.message); } } }, 3000).unref();
function flush() { if (dirty) { dirty = false; try { writeAtomic(F_SESS, sessions); } catch (e) {} } }
process.on("SIGTERM", () => { flush(); process.exit(0); });
process.on("SIGINT", () => { flush(); process.exit(0); });

const STATUSES = ["draft", "sent", "replied", "yes", "no"];
const LANGS = ["en", "de", "id"];
const SALS = ["team", "ms", "mr"];
const REASONS = ["", "no_slot", "no_internships", "wrong_dates", "no_reply", "other"];
const geo = require("./geo");
const clip = (v, n) => String(v == null ? "" : v).replace(/\r/g, "").slice(0, n).trim();

function slug(name) {
  const s = String(name).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 28);
  return s || "school";
}
function newToken(name) {
  for (;;) {
    const t = slug(name) + "-" + crypto.randomBytes(3).toString("hex").slice(0, 4);
    if (!schools.some((s) => s.token === t)) return t;
  }
}
function clean(b, base) {
  const o = Object.assign({}, base);
  if ("kind" in b) o.kind = b.kind === "person" ? "person" : "school";
  if ("distKm" in b) { o.distKm = Math.max(0, Math.round(Number(b.distKm)) || 0); o.distMin = Math.max(0, Math.round(Number(b.distMin)) || 0); }
  if ("ageMin" in b) { const a = Math.max(0, Number(b.ageMin) || 0), z = Math.max(0, Number(b.ageMax) || 0); o.ageMin = Math.min(a, z || a); o.ageMax = Math.max(a, z); }
  if ("lat" in b) { const la = Number(b.lat), ln = Number(b.lng); if (isFinite(la) && isFinite(ln) && la && ln) { o.lat = la; o.lng = ln; } else { delete o.lat; delete o.lng; } }
  if ("apptDate" in b) o.apptDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.apptDate)) ? String(b.apptDate) : "";
  if ("apptNote" in b) o.apptNote = clip(b.apptNote, 120);
  if ("crit" in b) { const c = b.crit || {}; o.crit = { fach: !!c.fach, atmo: !!c.atmo, mentor: !!c.mentor }; }
  if ("reason" in b) o.reason = REASONS.includes(b.reason) ? b.reason : "";
  if ("followAt" in b) o.followAt = Math.max(0, Number(b.followAt) || 0);
  if ("log" in b && Array.isArray(b.log)) o.log = b.log.slice(-120).map((e) => ({ t: Number(e && e.t) || Date.now(), x: clip(e && e.x, 400) })).filter((e) => e.x);
  if ("priority" in b) o.priority = [1, 2, 3].includes(Number(b.priority)) ? Number(b.priority) : 0;
  if ("phone" in b) o.phone = clip(b.phone, 30);
  if ("name" in b) o.name = clip(b.name, 90);
  if ("address" in b) o.address = clip(b.address, 300);
  if ("contactName" in b) o.contactName = clip(b.contactName, 90);
  if ("contactEmail" in b) o.contactEmail = clip(b.contactEmail, 120);
  if ("salutation" in b) o.salutation = SALS.includes(b.salutation) ? b.salutation : "team";
  if ("lang" in b) o.lang = LANGS.includes(b.lang) ? b.lang : "en";
  if ("note" in b) o.note = clip(b.note, 700);
  if ("status" in b) o.status = STATUSES.includes(b.status) ? b.status : "draft";
  if ("internal" in b) o.internal = clip(b.internal, 1000);
  return o;
}

function seedFromFile() {
  try {
    const f = path.join(__dirname, "..", "seed", "schools.json");
    if (!fs.existsSync(f)) return;
    const list = JSON.parse(fs.readFileSync(f, "utf8"));
    const mf = path.join(DIR, "seeded.json");
    let done = [];
    try { done = JSON.parse(fs.readFileSync(mf, "utf8")); } catch (e) {}
    let n = 0;
    for (const b of list) {
      const key = String(b.name).toLowerCase();
      const pk = "phone:" + key;
      if (b.phone && !done.includes(pk)) {
        done.push(pk);
        const ex = schools.find((x) => x.name.toLowerCase() === key);
        if (ex && !ex.phone) api.updateSchool(ex.id, { phone: b.phone });
      }
      const dk = "dist:" + key;
      if (b.distKm && !done.includes(dk)) {
        done.push(dk);
        const ex3 = schools.find((x) => x.name.toLowerCase() === key);
        if (ex3 && !ex3.distKm) api.updateSchool(ex3.id, { distKm: b.distKm, distMin: b.distMin });
      }
      const fk = "fill:" + key;
      if (!done.includes(fk)) {
        done.push(fk);
        const ex6 = schools.find((x) => x.name.toLowerCase() === key);
        if (ex6 && b.fill) {
          const patch = {};
          for (const f of ["contactEmail", "phone", "address", "note", "internal"]) if (b[f] && !ex6[f]) patch[f] = b[f];
          if (Object.keys(patch).length) api.updateSchool(ex6.id, patch);
        }
      }
      const gk = "geo:" + key;
      if (b.lat && !done.includes(gk)) {
        done.push(gk);
        const ex5 = schools.find((x) => x.name.toLowerCase() === key);
        if (ex5 && !ex5.lat) api.updateSchool(ex5.id, { lat: b.lat, lng: b.lng });
      }
      const ak = "age:" + key;
      if (b.ageMax && !done.includes(ak)) {
        done.push(ak);
        const ex4 = schools.find((x) => x.name.toLowerCase() === key);
        if (ex4 && !ex4.ageMax) api.updateSchool(ex4.id, { ageMin: b.ageMin, ageMax: b.ageMax });
      }
      const rk = "prio:" + key;
      if (b.priority && !done.includes(rk)) {
        done.push(rk);
        const ex2 = schools.find((x) => x.name.toLowerCase() === key);
        if (ex2 && !ex2.priority) api.updateSchool(ex2.id, { priority: b.priority });
      }
      if (done.includes(key)) continue; // never re-add schools that were seeded before (even if deleted)
      done.push(key);
      if (schools.some((s) => s.name.toLowerCase() === key)) continue;
      api.createSchool(b, true); n++;
    }
    writeAtomic(mf, done);
    if (n) console.log("Seeded " + n + " schools");
  } catch (e) { console.error("Seed failed:", e.message); }
}

const F_CHECK = path.join(DIR, "checklist.json");
let checklist = readJson(F_CHECK, { done: {}, custom: [] });

const api = {
  getChecklist: () => checklist,
  setChecklist(b) {
    const done = {};
    for (const k of Object.keys((b && b.done) || {})) if (/^[a-z0-9_-]{1,40}$/.test(k) && b.done[k]) done[k] = true;
    const custom = Array.isArray(b && b.custom) ? b.custom.slice(0, 40).map((c) => ({ id: clip(c && c.id, 40).replace(/[^a-z0-9_-]/gi, "") || "c" + crypto.randomBytes(3).toString("hex"), t: clip(c && c.t, 120) })).filter((c) => c.t) : [];
    checklist = { done, custom };
    writeAtomic(F_CHECK, checklist);
    return checklist;
  },
  listSchools: () => schools.slice(),
  getByToken: (t) => schools.find((s) => s.token === t) || null,
  getById: (id) => schools.find((s) => s.id === id) || null,
  findDuplicate(b) {
    if ((b.kind || "school") === "person") return null;
    const norm = (x) => String(x || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\b(the|school|sekolah|kindergarten|tk|sd|bali|preschool)\b/g, "").replace(/[^a-z0-9]+/g, "");
    const n = norm(b.name), la = Number(b.lat), ln = Number(b.lng);
    return schools.find((x) => x.kind !== "person" && ((n.length >= 4 && norm(x.name) === n) || (la && ln && x.lat && x.lng && geo.distKm(la, ln, x.lat, x.lng) < 0.15))) || null;
  },
  createSchool(b, force) {
    if (!force) { const d = api.findDuplicate(b); if (d) { const e = new Error("Schon erfasst: «" + d.name + "». Trotzdem anlegen?"); e.dup = true; throw e; } }
    const o = clean(b, { priority: 0, kind: "school", salutation: "team", lang: "en", status: "draft", address: "", contactName: "", contactEmail: "", note: "", internal: "" });
    if (!o.name) throw new Error("Name fehlt");
    o.id = crypto.randomBytes(5).toString("hex");
    o.token = newToken(o.name);
    o.created = Date.now();
    schools.push(o);
    writeAtomic(F_SCHOOLS, schools);
    return o;
  },
  updateSchool(id, b) {
    const i = schools.findIndex((s) => s.id === id);
    if (i < 0) throw new Error("Nicht gefunden");
    const o = clean(b, schools[i]);
    if (!o.name) throw new Error("Name fehlt");
    if (o.status !== schools[i].status) {
      o.statusAt = Date.now();
      const L = { draft: "Entwurf", sent: "Gesendet", replied: "Antwort erhalten", yes: "Zusage", no: "Absage" };
      o.log = (o.log || []).concat([{ t: o.statusAt, x: "Status: " + L[o.status] }]).slice(-120);
    }
    schools[i] = o;
    writeAtomic(F_SCHOOLS, schools);
    return o;
  },
  deleteSchool(id) {
    const s = schools.find((x) => x.id === id);
    if (!s) return false;
    schools = schools.filter((x) => x.id !== id);
    writeAtomic(F_SCHOOLS, schools);
    for (const k of Object.keys(sessions)) if (sessions[k].tok === s.token) delete sessions[k];
    dirty = true;
    return true;
  },

  // ---- tracking ----
  EVENTS: new Set(["open", "ping", "sec", "wa", "mail", "cv", "letter", "dl_other", "share", "copy", "lang", "faq", "sound", "video"]),
  track(p) {
    const sid = String(p.s || "");
    if (!/^[a-z0-9]{6,16}$/.test(sid)) return false;
    const tok = p.k ? String(p.k) : "";
    if (tok && !schools.some((s) => s.token === tok)) return false;
    const type = String(p.e || "");
    if (!api.EVENTS.has(type)) return false;
    const now = Date.now();
    let s = sessions[sid];
    if (!s) {
      if (Object.keys(sessions).length > 30000) {
        const oldest = Object.keys(sessions).sort((a, b) => sessions[a].t1 - sessions[b].t1).slice(0, 3000);
        oldest.forEach((k) => delete sessions[k]);
      }
      s = sessions[sid] = { id: sid, u: /^[a-z0-9]{6,16}$/.test(String(p.u||"")) ? String(p.u) : "", tok, t0: now, t1: now, a: 0, m: 0, lang: "", mob: 0, ref: "", c: {}, sec: [], ev: [] };
    }
    if (s.tok !== tok) return false;
    s.t1 = now;
    const a = Math.min(Math.max(parseInt(p.a, 10) || 0, 0), 6 * 3600);
    if (a > s.a) s.a = a;
    const m = Math.min(Math.max(parseInt(p.m, 10) || 0, 0), 100);
    if (m > s.m) s.m = m;
    const d = p.d && typeof p.d === "object" ? p.d : {};
    if (type === "open") {
      s.lang = clip(d.l, 2);
      s.mob = d.mob ? 1 : 0;
      s.ref = clip(d.r, 60);
    } else if (type === "sec") {
      const id = clip(d.id, 20);
      if (id && !s.sec.includes(id) && s.sec.length < 20) { s.sec.push(id); s.ev.length < 120 && s.ev.push([now - s.t0, "sec", id]); }
    } else if (type !== "ping") {
      s.c[type] = (s.c[type] || 0) + 1;
      if (s.ev.length < 120) s.ev.push([now - s.t0, type, clip(d.x, 40)]);
    }
    dirty = true;
    return true;
  },

  stats() {
    const out = {};
    const bucket = (tok) => out[tok] || (out[tok] = { tok, vset: {}, visits: 0, active: 0, engaged: 0, scroll: 0, mob: 0, first: 0, last: 0, c: {}, sec: {}, langs: {}, sessions: [] });
    for (const sid of Object.keys(sessions)) {
      const s = sessions[sid];
      const b = bucket(s.tok);
      b.visits++; b.vset[s.u || s.id] = 1; b.active += s.a; if (s.a >= 30) b.engaged++; b.scroll += s.m; b.mob += s.mob;
      b.first = b.first ? Math.min(b.first, s.t0) : s.t0; b.last = Math.max(b.last, s.t0);
      for (const k of Object.keys(s.c)) b.c[k] = (b.c[k] || 0) + s.c[k];
      for (const k of s.sec) b.sec[k] = (b.sec[k] || 0) + 1;
      if (s.lang) b.langs[s.lang] = (b.langs[s.lang] || 0) + 1;
      b.sessions.push(s);
    }
    for (const k of Object.keys(out)) {
      const b = out[k];
      b.uniq = Object.keys(b.vset).length; delete b.vset;
      b.avgActive = b.visits ? Math.round(b.active / b.visits) : 0;
      b.avgScroll = b.visits ? Math.round(b.scroll / b.visits) : 0;
      b.sessions.sort((x, y) => y.t0 - x.t0);
      b.sessions = b.sessions.slice(0, 25);
      const act = (b.c.wa || 0) + (b.c.mail || 0) + (b.c.cv || 0) + (b.c.letter || 0) + (b.c.dl_other || 0);
      b.heat = !b.visits ? 0 : act ? 3 : (b.engaged || b.avgScroll >= 60) ? 2 : 1;
    }
    return out;
  },
  exportAll: () => ({ exported: new Date().toISOString(), schools, sessions, checklist }),
};
seedFromFile();
module.exports = api;
