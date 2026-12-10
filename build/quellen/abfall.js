"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var abfall_exports = {};
__export(abfall_exports, {
  KALENDER_MAX: () => KALENDER_MAX,
  TONNEN_MAX: () => TONNEN_MAX,
  alleTermine: () => alleTermine,
  datumKurz: () => datumKurz,
  heuteIn: () => heuteIn,
  holeKalender: () => holeKalender,
  kennungVon: () => kennungVon,
  leererSpeicher: () => leererSpeicher,
  leseKalender: () => leseKalender,
  naechsterTermin: () => naechsterTermin,
  rechnerVon: () => rechnerVon,
  speicherAuffrischen: () => speicherAuffrischen,
  speicherAus: () => speicherAus,
  speicherSchluessel: () => speicherSchluessel,
  tageBis: () => tageBis,
  tonnenAus: () => tonnenAus,
  tonnenVorschlag: () => tonnenVorschlag,
  tonneneinstellungenAus: () => tonneneinstellungenAus,
  vorbelegung: () => vorbelegung
});
module.exports = __toCommonJS(abfall_exports);
var import_node_crypto = require("node:crypto");
var import_abruf = require("./abruf");
const TONNEN_MAX = 12;
const KALENDER_MAX = 4;
const SPEICHER_MAX = 8;
const TERMINE_MAX = 2e3;
function zeilen(ics) {
  return ics.replace(/\r?\n[ \t]/g, "").split(/\r?\n/).map((z) => {
    const doppel = z.indexOf(":");
    if (doppel < 0) {
      return { name: "", param: "", wert: "" };
    }
    const kopf = z.slice(0, doppel);
    const semi = kopf.indexOf(";");
    return {
      name: (semi < 0 ? kopf : kopf.slice(0, semi)).toUpperCase(),
      param: semi < 0 ? "" : kopf.slice(semi + 1),
      wert: z.slice(doppel + 1)
    };
  });
}
const entschluessele = (t) => t.replace(/\\[nN]/g, " ").replace(/\\([,;\\])/g, "$1").replace(/\s+/g, " ").trim();
function leseKalender(ics) {
  if (!/BEGIN:VCALENDAR/i.test(ics)) {
    throw new Error("kein Kalender im iCalendar-Format");
  }
  const termine = [];
  let offen = null;
  for (const z of zeilen(ics)) {
    if (z.name === "BEGIN" && z.wert.toUpperCase() === "VEVENT") {
      offen = {};
    } else if (z.name === "END" && z.wert.toUpperCase() === "VEVENT") {
      if ((offen == null ? void 0 : offen.datum) && offen.text) {
        termine.push({ datum: offen.datum, text: offen.text });
        if (termine.length >= TERMINE_MAX) {
          break;
        }
      }
      offen = null;
    } else if (offen && z.name === "DTSTART") {
      const m = /^(\d{4})(\d{2})(\d{2})/.exec(z.wert.trim());
      if (m) {
        offen.datum = `${m[1]}-${m[2]}-${m[3]}`;
      }
    } else if (offen && z.name === "SUMMARY") {
      offen.text = entschluessele(z.wert).slice(0, 100);
    }
  }
  return termine.sort((a, b) => a.datum.localeCompare(b.datum));
}
const STICHWORTE = [
  { muster: /bio|kompost/i, name: "Bio", farbe: "#8b5a2b" },
  { muster: /papier|pappe|blau/i, name: "Papier", farbe: "#1e6fd9" },
  { muster: /gelb|wertstoff|verpackung|leichtstoff/i, name: "Gelb", farbe: "#f2c200" },
  { muster: /glas/i, name: "Glas", farbe: "#2e9e5b" },
  { muster: /schadstoff|sonder|problem/i, name: "Schadstoffe", farbe: "#d63a2f" },
  { muster: /sperr/i, name: "Sperrm\xFCll", farbe: "#e07b24" },
  { muster: /grün|garten|baum|strauch|laub/i, name: "Gr\xFCnschnitt", farbe: "#6aa84f" },
  { muster: /rest|grau|schwarz|hausmüll/i, name: "Rest", farbe: "#6e6e6e" }
];
function vorbelegung(text) {
  const s = STICHWORTE.find((w) => w.muster.test(text));
  return s ? { name: s.name, farbe: s.farbe } : { name: text.slice(0, 30), farbe: "#808080" };
}
function kennungVon(name) {
  const k = name.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);
  return k || "tonne";
}
const farbeAus = (f, sonst) => /^#[0-9a-f]{6}$/i.test(f) ? f.toLowerCase() : sonst;
function tonneneinstellungenAus(w) {
  return (Array.isArray(w) ? w : []).map((z) => typeof z === "object" && z !== null ? z : {}).map((z) => ({
    text: typeof z.text === "string" ? z.text.trim().slice(0, 100) : "",
    name: typeof z.name === "string" ? z.name.trim().slice(0, 30) : "",
    farbe: typeof z.farbe === "string" ? z.farbe.trim() : "",
    anzeigen: z.anzeigen !== false
  })).filter((z) => z.text).slice(0, TONNEN_MAX);
}
function tonnenVorschlag(termine, bisher = []) {
  const texte = [...new Set(termine.map((t) => t.text))].slice(0, TONNEN_MAX);
  return texte.map((text) => {
    const alt = bisher.find((b) => b.text === text);
    return alt != null ? alt : { text, ...vorbelegung(text), anzeigen: true };
  });
}
function tonnenAus(termine, einstellungen) {
  const liste = (einstellungen.length > 0 ? einstellungen : tonnenVorschlag(termine)).filter((e) => e.anzeigen && e.text.trim()).slice(0, TONNEN_MAX);
  const kennungen = /* @__PURE__ */ new Set();
  return liste.map((e) => {
    const v = vorbelegung(e.text);
    const name = (e.name.trim() || v.name).slice(0, 30);
    let kennung = kennungVon(name);
    for (let n = 2; kennungen.has(kennung); ++n) {
      kennung = `${kennungVon(name)}_${n}`;
    }
    kennungen.add(kennung);
    const muster = e.text.trim().toLowerCase();
    const tage = new Set(termine.filter((t) => t.text.toLowerCase().includes(muster)).map((t) => t.datum));
    return { kennung, name, farbe: farbeAus(e.farbe, v.farbe), termine: [...tage].sort() };
  });
}
function tageBis(heute, datum) {
  return Math.round((Date.parse(`${datum}T00:00:00Z`) - Date.parse(`${heute}T00:00:00Z`)) / 864e5);
}
function naechsterTermin(t, heute) {
  const datum = t.termine.find((d) => d >= heute);
  return datum ? { datum, tage: tageBis(heute, datum) } : null;
}
const WOCHENTAGE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
function datumKurz(datum) {
  const [j, m, t] = datum.split("-").map(Number);
  return `${WOCHENTAGE[new Date(Date.UTC(j, m - 1, t)).getUTCDay()]} ${t}.${m}.`;
}
function heuteIn(zeitzone, jetzt = Date.now()) {
  const teile = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zeitzone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(jetzt).map((p) => [p.type, p.value])
  );
  const sek = Number(teile.hour) * 3600 + Number(teile.minute) * 60 + Number(teile.second);
  return { heute: `${teile.year}-${teile.month}-${teile.day}`, bisMitternacht: (86400 - sek) * 1e3 };
}
const rechnerVon = (url) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "Adresse ung\xFCltig";
  }
};
async function holeKalender(abruf, url) {
  try {
    const r = await abruf(url, { accept: "text/calendar, */*" });
    if (r.status !== 200) {
      throw new Error((0, import_abruf.httpFehler)(r.status));
    }
    return leseKalender(r.text);
  } catch (e) {
    throw new Error(`${rechnerVon(url)}: ${(0, import_abruf.fehlerText)(e)}`);
  }
}
const leererSpeicher = () => ({ kalender: {} });
const speicherSchluessel = (url) => (0, import_node_crypto.createHash)("sha256").update(url).digest("hex").slice(0, 16);
function speicherAus(w) {
  const o = typeof w === "object" && w !== null ? w : {};
  const k = typeof o.kalender === "object" && o.kalender !== null ? o.kalender : {};
  const s = leererSpeicher();
  for (const [schluessel, eintrag] of Object.entries(k).slice(0, SPEICHER_MAX)) {
    const e = eintrag != null ? eintrag : {};
    const termine = (Array.isArray(e.termine) ? e.termine : []).filter(
      (t) => typeof t === "object" && t !== null && /^\d{4}-\d{2}-\d{2}$/.test(String(t.datum)) && typeof t.text === "string"
    ).slice(0, TERMINE_MAX).map((t) => ({ datum: t.datum, text: t.text.slice(0, 100) }));
    s.kalender[schluessel] = { geholt: Number(e.geholt) || 0, termine };
  }
  return s;
}
function alleTermine(s) {
  const gesehen = /* @__PURE__ */ new Set();
  const termine = [];
  for (const k of Object.values(s.kalender)) {
    for (const t of k.termine) {
      const schluessel = `${t.datum}|${t.text}`;
      if (!gesehen.has(schluessel)) {
        gesehen.add(schluessel);
        termine.push(t);
      }
    }
  }
  return termine.sort((a, b) => a.datum.localeCompare(b.datum));
}
async function speicherAuffrischen(abruf, urls, alt, heute, jetzt = Date.now()) {
  const kalender = { ...alt.kalender };
  const fehler = [];
  for (const url of urls.slice(0, KALENDER_MAX)) {
    try {
      kalender[speicherSchluessel(url)] = { geholt: jetzt, termine: await holeKalender(abruf, url) };
    } catch (e) {
      fehler.push(e.message);
    }
  }
  const eingestellt = new Set(urls.map(speicherSchluessel));
  const speicher = leererSpeicher();
  for (const [schluessel, k] of Object.entries(kalender).filter(([s, k2]) => eingestellt.has(s) || k2.termine.some((t) => t.datum >= heute)).sort((x, y) => y[1].geholt - x[1].geholt).slice(0, SPEICHER_MAX)) {
    speicher.kalender[schluessel] = k;
  }
  return { speicher, fehler };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  KALENDER_MAX,
  TONNEN_MAX,
  alleTermine,
  datumKurz,
  heuteIn,
  holeKalender,
  kennungVon,
  leererSpeicher,
  leseKalender,
  naechsterTermin,
  rechnerVon,
  speicherAuffrischen,
  speicherAus,
  speicherSchluessel,
  tageBis,
  tonnenAus,
  tonnenVorschlag,
  tonneneinstellungenAus,
  vorbelegung
});
//# sourceMappingURL=abfall.js.map
