// Personalised cover letter as PDF (pdfkit), styled like the site: moss band, paddy accent, Inter.
const path = require("path");
const PDFDocument = require("pdfkit");
const TXT = require("./letter-text.json");

const ROOT = path.join(__dirname, "..");
const MOSS = "#17503A", PADDY = "#A8D06E", INK = "#0F2219", MUTED = "#5A6B60", BODY = "#16231C";
const LOCALE = { en: "en-GB", de: "de-CH", id: "id-ID" };
const SUBJ = {
  en: "Application for a two-week teaching internship at {s}, 1–14 February 2027",
  de: "Bewerbung um ein zweiwöchiges Praktikum bei {s}, 1.–14. Februar 2027",
  id: "Permohonan magang mengajar di {s}, 1–14 Februari 2027",
};
const CONTACT = { en: "Rorschach, Switzerland", de: "Rorschach, Schweiz", id: "Rorschach, Swiss" };

function dateLine(lang) {
  let d;
  try { d = new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zurich" }).format(new Date()); }
  catch (e) { d = new Date().toISOString().slice(0, 10); }
  return "Rorschach, " + d;
}

// Returns { toLines, salute } for the recipient block and greeting.
function recipient(lang, school) {
  const t = TXT[lang];
  const name = school.contactName, sal = school.salutation;
  const addr = (school.address || "").split("\n").map((x) => x.trim()).filter(Boolean);
  const titled = name && (sal === "ms" || sal === "mr");
  const lines = [];
  let salute = t.salute;
  if (lang === "en") {
    if (titled) { lines.push((sal === "ms" ? "Ms " : "Mr ") + name); salute = "Dear " + (sal === "ms" ? "Ms " : "Mr ") + name + ","; }
    else if (name) { lines.push(name); salute = "Dear " + name + ","; }
  } else if (lang === "de") {
    if (titled) { lines.push((sal === "ms" ? "Frau " : "Herr ") + name); salute = (sal === "ms" ? "Sehr geehrte Frau " : "Sehr geehrter Herr ") + name + ","; }
    else if (name) { lines.push(name); }
  } else {
    if (titled) { lines.push((sal === "ms" ? "Yth. Ibu " : "Yth. Bapak ") + name); }
    else if (name) { lines.push("Yth. " + name); }
    else lines.push("Yth. Kepala Sekolah dan Dewan Guru");
  }
  lines.push(school.name);
  lines.push(...addr);
  return { lines, salute };
}

function buildLetter(school, langIn) {
  const lang = TXT[langIn] ? langIn : "en";
  const t = TXT[lang];
  const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: "Larissa Wyss – " + school.name, Author: "Larissa Wyss" } });
  doc.registerFont("R", path.join(ROOT, "fonts/Inter-Regular.otf"));
  doc.registerFont("SB", path.join(ROOT, "fonts/Inter-SemiBold.otf"));
  doc.registerFont("B", path.join(ROOT, "fonts/Inter-Bold.otf"));
  const W = 595.28;

  // band
  doc.rect(0, 0, W, 96).fill(MOSS);
  doc.rect(0, 96, W, 6).fill(PADDY);
  doc.circle(78, 48, 32).fill(PADDY);
  doc.save(); doc.circle(78, 48, 29).clip();
  doc.image(path.join(ROOT, "assets/photo.png"), 49, 19, { width: 58, height: 58 });
  doc.restore();
  doc.fillColor("#FFFFFF").font("B").fontSize(21).text("Larissa Wyss", 124, 30, { lineBreak: false });
  doc.fillColor(PADDY).font("SB").fontSize(8.6).text(t.role, 124, 58, { width: 280 });
  doc.fillColor("#DCE8D5").font("R").fontSize(8.4).text([CONTACT[lang], "larissa@iwyss.ch", "+41 76 598 55 41"].join("\n"), W - 62 - 160, 34, { width: 160, align: "right", lineGap: 2 });

  const L = 64, CW = W - 2 * L;
  doc.x = L; doc.y = 128;
  doc.fillColor(MUTED).font("R").fontSize(9.5).text(dateLine(lang), L, 124, { width: CW, align: "right" });

  const rc = recipient(lang, school);
  doc.fillColor(BODY).font("R").fontSize(10);
  let y = 146;
  rc.lines.forEach((ln, i) => {
    doc.font(ln === school.name ? "SB" : "R").text(ln, L, y, { width: CW });
    y = doc.y + 1;
  });
  y += 12;
  doc.fillColor(INK).font("B").fontSize(11).text(SUBJ[lang].replace("{s}", school.name), L, y, { width: CW });
  y = doc.y + 12;
  doc.fillColor(BODY).font("R").fontSize(10).text(rc.salute, L, y, { width: CW });
  y = doc.y + 8;
  const paras = t.paras.slice();
  if (school.note) paras.splice(1, 0, school.note);
  // shrink the body text slightly if a long personal paragraph would push the letter onto a second page
  let fs = 10;
  const need = (f) => { doc.font("R").fontSize(f); return paras.reduce((h, p) => h + doc.heightOfString(p, { width: CW, lineGap: f * 0.24 }) + 8, 0); };
  while (fs > 8.4 && y + need(fs) + 135 > 805) fs -= 0.2;
  paras.forEach((p) => {
    doc.fillColor(BODY).font("R").fontSize(fs).text(p, L, y, { width: CW, lineGap: fs * 0.24 });
    y = doc.y + 8;
  });
  doc.fontSize(10);
  doc.text(t.close, L, y + 4, { width: CW });
  const sy = doc.y + 6;
  try { doc.image(path.join(ROOT, "assets/signature.png"), L, sy, { width: 84 }); } catch (e) {}
  doc.font("B").text("Larissa Wyss", L, sy + 52, { width: CW });
  doc.fillColor(MUTED).font("R").fontSize(8.6).text(t.enc, L, doc.y + 16, { width: CW });
  doc.end();
  return doc;
}
module.exports = { buildLetter };
