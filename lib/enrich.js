// Ergänzt eine Schule automatisch: Website, E-Mail, Telefon/WhatsApp, Altersstufe, Sprache, Textentwurf.
// Quellen: OSM-Zusatzdaten (Nominatim), Websuche, die Website der Schule selbst.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const SKIP = /(facebook|instagram|tripadvisor|google|yelp|wikipedia|linkedin|youtube|tiktok|whatsnewindonesia|littlestepsasia|ischooladvisor|doris\.school|honeycombers|indonesiaexpat|schooladvisor|kompass|village\.ai|waze|apple\.com|bing|duckduckgo|twitter|x\.com|pinterest|mapcarta|foursquare|booking\.com|agoda|traveloka|detik|kompas|yellowpages|rocketreach|zoominfo|dnb\.com)\./i;
const BADMAIL = /(sentry|wixpress|example|domain\.com|yourdomain|email\.com|schema|w3\.org|godaddy|cloudflare|\.(png|jpe?g|gif|webp|svg|css|js))/i;

async function get(f, url, ms, noJina) {
  try {
    const r = await f(url, { headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "Accept-Language": "en-US,en;q=0.9", "Upgrade-Insecure-Requests": "1" }, redirect: "follow", signal: AbortSignal.timeout(ms || 6000) });
    const t = r.ok ? (await r.text()).slice(0, 500000) : "";
    if (!/duckduckgo|nominatim|api\.anthropic/.test(url)) console.log("fetch", url, r.status, t.length);
    if (t.length > 300 || noJina || /duckduckgo|nominatim|api\.anthropic|r\.jina\.ai/.test(url)) return t;
  } catch (e) { if (noJina || /duckduckgo|nominatim/.test(url)) return ""; console.log("fetch failed", url, e.message); }
  // Fallback: gerenderte Textfassung über r.jina.ai (umgeht einfache Bot-Sperren)
  try {
    const r = await f("https://r.jina.ai/" + url, { headers: { "Accept": "text/plain", "X-Return-Format": "markdown" }, signal: AbortSignal.timeout(15000) });
    const t = r.ok ? (await r.text()).slice(0, 300000) : "";
    console.log("fetch jina", url, r.status, t.length);
    const ti = /^Title:\s*(.*)$/m.exec(t);
    return t ? "<title>" + (ti ? ti[1] : "") + "</title>\n" + t : "";
  } catch (e) { console.log("jina failed", e.message); return ""; }
}
function text(h) { return h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " "); }
function fmtPhone(raw) {
  let d = String(raw).replace(/[^\d+]/g, "");
  if (d.startsWith("00")) d = "+" + d.slice(2);
  if (d.startsWith("0")) d = "+62" + d.slice(1);
  if (/^62/.test(d)) d = "+" + d;
  if (!/^\+62\d{8,12}$/.test(d)) return "";
  const n = d.slice(3);
  return n[0] === "8" ? "+62 " + n.slice(0, 3) + " " + n.slice(3, 7) + " " + n.slice(7) : "+62 " + n.slice(0, 3) + " " + n.slice(3, 6) + " " + n.slice(6);
}
function findPhone(html) {
  const wa = /(?:wa\.me\/|api\.whatsapp\.com\/send\?phone=|whatsapp:\/\/send\?phone=)\+?(\d{9,15})/i.exec(html);
  if (wa && fmtPhone(wa[1])) return fmtPhone(wa[1]);
  const tel = /href=["']tel:([^"']+)["']/i.exec(html);
  if (tel && fmtPhone(decodeURIComponent(tel[1]))) return fmtPhone(decodeURIComponent(tel[1]));
  const t = text(html), re = /(\+62[\s\-.()]*\d[\d\s\-.()]{7,16}\d|\b08\d{2}[\s\-.]?\d{3,4}[\s\-.]?\d{3,5})/g;
  let m; while ((m = re.exec(t))) { const p = fmtPhone(m[1]); if (p) return p; }
  return "";
}
function cfDecode(html) {
  const out = []; let m; const re = /(?:data-cfemail=["']|email-protection#)([0-9a-f]{6,})/gi;
  while ((m = re.exec(html))) { try { const h = m[1], k = parseInt(h.slice(0, 2), 16); let r = ""; for (let i = 2; i < h.length; i += 2) r += String.fromCharCode(parseInt(h.slice(i, i + 2), 16) ^ k); out.push(r); } catch (e) {} }
  return out.join(" ");
}
function findEmail(html, host) {
  html = html + " " + cfDecode(html);
  const list = [];
  let m; const mt = /mailto:([^"'?\s>]+)/gi; while ((m = mt.exec(html))) list.push(decodeURIComponent(m[1]));
  const re = /[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/gi; while ((m = re.exec(html))) list.push(m[0]);
  const ok = list.map((x) => x.trim().toLowerCase()).filter((x) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(x) && !BADMAIL.test(x));
  const base = (host || "").replace(/^www\./, "");
  return ok.find((x) => base && x.endsWith("@" + base)) || ok.find((x) => /^(info|admission|admissions|hello|contact|office|enquir)/.test(x)) || ok[0] || "";
}
function meta(html, name) {
  const a = new RegExp('<meta[^>]+(?:name|property)=["\']' + name + '["\'][^>]*content=["\']([^"\']*)["\']', "i").exec(html) || new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:name|property)=["\']' + name + '["\']', "i").exec(html);
  return a ? a[1].replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").trim() : "";
}
function ages(t) {
  t = t.toLowerCase();
  let lo = 99, hi = 0;
  const up = (a, b) => { lo = Math.min(lo, a); hi = Math.max(hi, b); };
  if (/(playgroup|nursery|early years|toddler|pre-?school|kindergarten|\btk\b|paud|reception)/.test(t)) up(3, 6);
  if (/(primary|elementary|\bsd\b|grade [1-6]\b|year [1-6]\b|kelas [1-6]\b)/.test(t)) up(6, 12);
  if (/(secondary|middle school|junior high|\bsmp\b|grade [7-9]\b|year [7-9]\b)/.test(t)) up(12, 15);
  if (/(high school|\bsma\b|sixth form|grade (1[0-2])\b|igcse|a level|as level|\bib diploma)/.test(t)) up(15, 18);
  return hi ? { ageMin: lo, ageMax: hi } : {};
}
function features(t) {
  t = t.toLowerCase(); const o = [];
  if (/montessori/.test(t)) o.push("montessori");
  if (/\bib\b|international baccalaureate/.test(t)) o.push("ib");
  if (/cambridge|igcse/.test(t)) o.push("cambridge");
  if (/bilingual|dual language|dwibahasa|trilingual/.test(t)) o.push("bilingual");
  if (/nature|forest|outdoor|green school|garden/.test(t)) o.push("nature");
  if (/\barts?\b|creative|music/.test(t)) o.push("arts");
  if (/early years|kindergarten|playgroup|preschool/.test(t)) o.push("early");
  return o;
}
const FEAT = {
  en: { montessori: "the Montessori approach", ib: "the IB programme", cambridge: "the Cambridge curriculum", bilingual: "your bilingual approach", nature: "the learning close to nature", arts: "the focus on creativity", early: "your early years programme" },
  de: { montessori: "den Montessori-Ansatz", ib: "das IB-Programm", cambridge: "das Cambridge-Curriculum", bilingual: "den zweisprachigen Ansatz", nature: "das Lernen in der Natur", arts: "den Schwerpunkt auf Kreativität", early: "das Angebot für die frühe Kindheit" },
  id: { montessori: "pendekatan Montessori", ib: "program IB", cambridge: "kurikulum Cambridge", bilingual: "pendekatan dwibahasa", nature: "belajar dekat dengan alam", arts: "fokus pada kreativitas", early: "program anak usia dini" }
};
function draft(lang, name, feats) {
  const F = FEAT[lang] || FEAT.en, f = feats.slice(0, 2).map((k) => F[k]);
  const fs = f.length ? f.join(lang === "de" ? " und " : lang === "id" ? " dan " : " and ") : "";
  if (lang === "de") return "Ich habe mich über " + name + " informiert" + (fs ? " und mag besonders " + fs : "") + ". Ich spreche Indonesisch, Deutsch, Englisch und Französisch und würde gerne erleben, wie bei Ihnen unterrichtet wird.";
  if (lang === "id") return "Saya membaca tentang " + name + (fs ? " dan sangat tertarik pada " + fs : "") + ". Saya berbicara bahasa Indonesia, Jerman, Inggris, dan Prancis, dan ingin melihat langsung bagaimana Anda mengajar.";
  return "I read about " + name + (fs ? " and especially like " + fs : "") + ". I speak Indonesian, German, English and French, and I would love to see how you teach in practice.";
}
async function askClaude(f, name, address, pages, rule, opt) {
  const key = process.env.ANTHROPIC_API_KEY || "";
  if (!/^sk-ant-/.test(key)) return null;
  const body = pages ? text(pages + " " + cfDecode(pages)).slice(0, 14000) : "";
  const prompt = "Du hilfst Larissa Wyss, einer Schweizer Lehramtsstudentin (3. Semester PHSG Rorschach), ein zweiwöchiges Praktikum (1. bis 14. Februar 2027) an einer Schule auf Bali zu finden. Sie spricht Indonesisch und Deutsch (Muttersprache), Englisch (C1) und Französisch (B2).\n\nSchule: " + (name || "(unbekannt)") + "\nAdresse: " + (address || "(unbekannt)") + (rule && rule.website ? "\nWebsite: " + rule.website : "") + "\n\n" + (body ? "Text von der Website der Schule (kann unvollständig sein):\n" + body + "\n\n" : "") + (opt && opt.context ? "Bekannte Notizen zur Schule (vom Team, können ungenau sein):\n" + opt.context + "\n\n" : "") + (opt && opt.oldNote ? "Bisheriger Absatz (nur als Anhaltspunkt, schreibe einen neuen, besseren):\n" + opt.oldNote + "\n\n" : "") + (opt && opt.lang ? "WICHTIG: lang muss \"" + opt.lang + "\" sein, der Absatz ist in dieser Sprache zu schreiben.\n\n" : "") + "Nutze die Websuche, um fehlende Angaben zu finden: offizielle Website, Kontakt-E-Mail, WhatsApp- oder Telefonnummer, Adresse, Altersstufen, Besonderheiten (Pädagogik, Curriculum, Sprachen, Eröffnungsdatum, ob Praktikanten willkommen sind). Erfinde nichts. Was du nicht findest, bleibt leer.\n\nAntworte am Ende NUR mit einem JSON-Objekt mit diesen Feldern:\n- name: offizieller Name der Schule\n- website: offizielle Website (https://…) oder \"\"\n- address: Adresse der Schule in Bali (Strasse, Ort, PLZ), sonst \"\"\n- email: beste Kontakt-E-Mail der Schule, sonst \"\"\n- phone: WhatsApp- oder Telefonnummer mit Landesvorwahl, sonst \"\"\n- contactName: Name einer Ansprechperson (z. B. Leitung, Admissions), sonst \"\"\n- ageMin, ageMax: Altersspanne der Kinder in Jahren (Zahlen), sonst 0\n- lang: \"en\", \"de\" oder \"id\", die Sprache, in der die Schule angeschrieben werden sollte\n- warn: kurzer deutscher Hinweis, wenn etwas gegen ein Praktikum im Februar 2027 spricht (z. B. Eröffnung erst später, nur Vorschule, keine Praktikanten), sonst \"\"\n- note: persönlicher Absatz von Larissa in der Sprache lang, 3 bis 4 Sätze, höchstens 600 Zeichen, Ich-Form. Er muss auf konkrete, nachprüfbare Merkmale dieser Schule eingehen (Pädagogik, Programm, Werte, Standort, Besonderheiten), erklärt, warum diese Schule für eine angehende Lehrerin interessant ist, erwähnt ihre vier Sprachen und den Zeitraum 1. bis 14. Februar 2027. Ehrlich und bescheiden, ohne Floskeln, ohne Anrede und Gruss. Keine Allgemeinplätze, die auf jede Schule passen würden.\n- highlights: 2 bis 4 Stichworte auf Deutsch zu dem, was die Schule auszeichnet\n- sources: Liste der URLs, aus denen die Angaben stammen";
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
  const call = async (withSearch) => {
    const payload = { model, max_tokens: 3000, messages: [{ role: "user", content: prompt }] };
    if (withSearch) payload.tools = [{ type: "web_search_20250305", name: "web_search", max_uses: 5 }];
    const r = await f("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(75000) });
    const j = await r.json();
    if (!r.ok) { console.error("claude enrich http", r.status, JSON.stringify(j).slice(0, 300)); return { err: r.status }; }
    return { t: (j.content || []).filter((c) => c.type === "text").map((c) => c.text || "").join("\n"), stop: j.stop_reason };
  };
  try {
    let r = await call(true);
    if (r.err) r = await call(false);
    if (r.err) return null;
    const t = r.t; let o = null;
    for (let i = t.lastIndexOf("{"); i >= 0 && !o; i = t.lastIndexOf("{", i - 1)) { const e = t.lastIndexOf("}"); if (e > i) { try { o = JSON.parse(t.slice(i, e + 1)); } catch (x) {} } }
    if (!o) { const a = t.indexOf("{"), e = t.lastIndexOf("}"); try { o = JSON.parse(t.slice(a, e + 1)); } catch (x) {} }
    if (!o) { console.error("claude enrich: kein JSON, stop=" + r.stop + " Text: " + t.slice(0, 300)); return null; }
    const out = {};
    const em = String(o.email || "").trim().toLowerCase();
    if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(em) && !BADMAIL.test(em)) out.email = em;
    if (o.phone && fmtPhone(o.phone)) out.phone = fmtPhone(o.phone);
    if (Number(o.ageMax) > 0) { out.ageMin = Number(o.ageMin) || 0; out.ageMax = Number(o.ageMax); }
    if (/^(en|de|id)$/.test(o.lang)) out.lang = o.lang;
    if (o.name) out.siteName = String(o.name).slice(0, 90);
    if (o.address) out.address = String(o.address).slice(0, 200);
    if (/^https?:\/\//.test(o.website || "")) out.website = String(o.website).replace(/\/$/, "");
    if (o.contactName) out.contactName = String(o.contactName).slice(0, 80);
    if (o.warn) out.warn = String(o.warn).slice(0, 300);
    if (o.note) out.note = String(o.note).slice(0, 700);
    if (Array.isArray(o.highlights)) out.highlights = o.highlights.slice(0, 4).map(String);
    if (Array.isArray(o.sources)) out.sources = o.sources.filter((x) => /^https?:/.test(x)).slice(0, 5);
    return out;
  } catch (e) { console.error("claude enrich failed", e.message); return null; }
}
async function findSite(f, name, address) {
  const q = encodeURIComponent(name + " " + (/bali|canggu|ubud|denpasar|badung|kerobokan|sanur|gianyar/i.test(name + address) ? "" : "Bali ") + "school");
  const html = await get(f, "https://html.duckduckgo.com/html/?q=" + q, 7000);
  const out = []; let m; const re = /uddg=([^"&]+)/g;
  while ((m = re.exec(html))) { try { const u = new URL(decodeURIComponent(m[1])); if (!SKIP.test(u.hostname + ".") && !out.includes(u.origin)) out.push(u.origin); } catch (e) {} }
  return out.slice(0, 6);
}
async function enrich(name, address, lat, lng, opt) {
  const f = (opt && opt.fetch) || fetch, res = { sources: [] };
  let site = "";
  // 1. OSM-Zusatzdaten
  try {
    const j = JSON.parse(await get(f, "https://nominatim.openstreetmap.org/search?format=jsonv2&extratags=1&limit=3&q=" + encodeURIComponent(name + " " + address.split(/[\n,]/).slice(-3).join(" ")), 6000) || "[]");
    for (const x of j) { const t = x.extratags || {}; if (t.website || t["contact:website"]) { site = (t.website || t["contact:website"]); if (!/^https?:/.test(site)) site = "https://" + site; } if (t.phone || t["contact:phone"]) res.phone = res.phone || fmtPhone(t.phone || t["contact:phone"]); if (t.email || t["contact:email"]) res.email = res.email || (t.email || t["contact:email"]); if (site) break; }
  } catch (e) {}
  // 2. Websuche
  if (opt && opt.site) site = opt.site;
  let cands = site ? [new URL(site).origin] : await findSite(f, name, address);
  const key = (opt && opt.site) ? "" : (name.toLowerCase().replace(/\b(the|school|schools|sekolah|bali|international|kindergarten|tk|sd)\b/g, "").match(/[a-z]{4,}/) || [""])[0];
  const guess = () => { const w = name.toLowerCase().replace(/[^a-z0-9]/g, ""); return key ? ["https://" + w + ".com", "https://" + w + "s.sch.id", "https://" + w + ".sch.id", "https://www." + w + ".com"] : []; };
  const PARK = /(domain (is )?for sale|buy this domain|domain parking|parked (free|domain)|sedoparking|this domain may be for sale)/i;
  let pages = "", host = "", fallback = null;
  for (const o of cands.concat(site ? [] : guess())) {
    const home = await get(f, o + "/");
    if (!home || PARK.test(text(home).slice(0, 3000))) continue;
    const title = ((/<title[^>]*>([^<]*)/i.exec(home) || [])[1] || "") + " " + meta(home, "og:site_name");
    if (key && !title.toLowerCase().includes(key)) continue;
    let all = home;
    const hrefs = [...home.matchAll(/href=["']([^"'#]*(?:contact|kontak|about|admission|program)[^"']*)["']/gi)].map((m) => m[1]).slice(0, 3);
    for (const h of hrefs) { try { all += " " + await get(f, new URL(h, o + "/").href, 5000); } catch (e) {} }
    const cand = { o, all, host: new URL(o).hostname };
    if (findEmail(all, cand.host) || findPhone(all)) { res.website = o; pages = all; host = cand.host; break; }
    if (text(all).length > 1500) fallback = fallback || cand;
  }
  if (!pages && fallback) { res.website = fallback.o; pages = fallback.all; host = fallback.host; }
  if (!pages) {
    const ai0 = await askClaude(f, name, address, "", res);
    if (ai0) { Object.assign(res, ai0); res.ai = true; }
    return res;
  }
  if (res.website) res.sources.push(res.website);
  res.email = res.email || findEmail(pages, host);
  res.phone = res.phone || findPhone(pages);
  const t = text(pages), desc = meta(pages, "og:description") || meta(pages, "description");
  Object.assign(res, ages(desc + " " + t.slice(0, 6000)));
  const lg = /<html[^>]+lang=["']?(id|de|en)/i.exec(pages); res.lang = lg ? lg[1].toLowerCase() : "en";
  res.desc = desc.slice(0, 200);
  const am = /(Jl\.?|Jalan)\s[^<>|]{3,70}?,[^<>|]{4,90}?(Bali|Badung|Gianyar|Denpasar|Tabanan|Buleleng)[^<>|]{0,25}/i.exec(t);
  if (am) { let ad = am[0].replace(/\s+/g, " ").trim(); const pc = /\b\d{5}\b/.exec(ad); if (pc) ad = ad.slice(0, pc.index + 5); res.address = ad; }
  const tt = ((/<title[^>]*>([^<]*)/i.exec(pages) || [])[1] || "").replace(/\s+/g, " ").trim();
  res.siteName = (meta(pages, "og:site_name") || tt.split(/[|\-–—:]/)[0]).trim().slice(0, 90);
  res.note = draft(res.lang, name || res.siteName || "your school", features(desc + " " + t.slice(0, 6000)));
  const ai = await askClaude(f, name || res.siteName || "", address || res.address || "", pages, res);
  if (ai) { const src = ai.sources; delete ai.sources; Object.assign(res, ai); res.ai = true; if (src) res.sources = (res.sources || []).concat(src); }
  return res;
}
module.exports = { askClaude, enrich, fmtPhone, findPhone, findEmail, ages, draft };
