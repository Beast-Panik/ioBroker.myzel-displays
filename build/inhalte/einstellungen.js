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
var einstellungen_exports = {};
__export(einstellungen_exports, {
  ARTEN: () => ARTEN,
  KACHELN_MAX: () => KACHELN_MAX,
  LAUFSCHRIFT_QUELLEN: () => LAUFSCHRIFT_QUELLEN,
  MOND_ANSICHTEN: () => MOND_ANSICHTEN,
  PLAETZE: () => PLAETZE,
  RASTER_VORGABE: () => RASTER_VORGABE,
  SEITEN_MAX: () => SEITEN_MAX,
  SONNEN_ANSICHTEN: () => SONNEN_ANSICHTEN,
  ZEILEN: () => ZEILEN,
  datenpunkteVon: () => datenpunkteVon,
  einstellungenAus: () => einstellungenAus,
  halbstunden: () => halbstunden,
  leereQuelle: () => leereQuelle,
  mitHelligkeit: () => mitHelligkeit,
  quelleAus: () => quelleAus,
  vorgabe: () => vorgabe,
  wochenplan: () => wochenplan
});
module.exports = __toCommonJS(einstellungen_exports);
const ARTEN = [
  "leer",
  "wetter",
  "tafel",
  "messwerte",
  "sonne",
  "mond",
  "radio",
  "text",
  "schalter",
  "licht",
  "thermostat",
  "rollladen",
  "nachrichten",
  "abfall"
];
const ZEILEN = 3;
const SONNEN_ANSICHTEN = ["zeiten", "kurve", "ring"];
const MOND_ANSICHTEN = ["phase", "woche", "monat", "bahn", "himmel"];
const LAUFSCHRIFT_QUELLEN = ["nachrichten", "wetter", "beides"];
const PLAETZE = [
  { name: "Oben links", vorgabe: "wetter" },
  { name: "Oben rechts", vorgabe: "leer" },
  { name: "Links Mitte", vorgabe: "sonne" },
  { name: "Unten links", vorgabe: "tafel" },
  { name: "Unten rechts", vorgabe: "tafel" },
  { name: "Ganz unten", vorgabe: "tafel" },
  { name: "Rechts unter der Uhr", vorgabe: "radio" }
];
const SEITEN_MAX = 8;
const KACHELN_MAX = 48;
const RASTER_VORGABE = { spalten: 4, zeilen: 6 };
const leereQuelle = (art = "leer") => ({
  art,
  titel: "",
  tafel: "",
  dp: "",
  dp2: "",
  dp3: "",
  dp4: "",
  zeilen: Array.from({ length: ZEILEN }, () => ({ name: "", dp: "", dp2: "", erreichbar: "" }))
});
function vorgabe() {
  let tafel = 0;
  return {
    start: PLAETZE.map((p) => {
      const q = leereQuelle(p.vorgabe);
      if (p.vorgabe === "tafel") {
        q.tafel = `#${++tafel}`;
      }
      return q;
    }),
    ticker: true,
    tickerQuelle: "nachrichten",
    seitentitel: [],
    kacheln: [],
    anzeige: {
      helligkeit: 60,
      akkuDimmen: true,
      akkuHelligkeit: 30,
      zeitplan: true,
      werktagVon: "06:00",
      werktagBis: "23:00",
      wochenendeVon: "07:00",
      wochenendeBis: "23:00",
      wachSek: 30,
      startNachSek: 60,
      kameraAn: false,
      kameraBenutzer: "",
      kameraPasswort: "",
      kameraDrehung: 1,
      bewegungWeckt: true,
      weckDp: "",
      kameraSensor: false,
      anwesenheitWeckt: true,
      autoHelligkeit: false,
      geraeusch: false,
      ble: false,
      bleDurchreiche: false
    }
  };
}
const text = (w, max, sonst = "") => typeof w === "string" ? w.slice(0, max) : sonst;
const ganz = (w, min, max, sonst) => typeof w === "number" && Number.isInteger(w) && w >= min && w <= max ? w : sonst;
const jaNein = (w, sonst) => typeof w === "boolean" ? w : sonst;
const uhrzeit = (w, sonst) => typeof w === "string" && /^([01]\d|2[0-4]):[0-5]\d$/.test(w) && w <= "24:00" ? w : sonst;
const datenpunkt = (w) => typeof w === "string" && w.length <= 255 && !/[\s*?"'`]/.test(w) ? w : "";
const objekt = (w) => typeof w === "object" && w !== null && !Array.isArray(w) ? w : {};
function quelleAus(w, sonst = leereQuelle()) {
  const o = objekt(w);
  const art = ARTEN.includes(o.art) ? o.art : sonst.art;
  const zeilen = Array.isArray(o.zeilen) ? o.zeilen : [];
  return {
    art,
    titel: text(o.titel, 40),
    tafel: text(o.tafel, 40).trim(),
    dp: datenpunkt(o.dp),
    dp2: datenpunkt(o.dp2),
    dp3: datenpunkt(o.dp3),
    dp4: datenpunkt(o.dp4),
    zeilen: Array.from({ length: ZEILEN }, (_, i) => {
      const z = objekt(zeilen[i]);
      return {
        name: text(z.name, 40),
        dp: datenpunkt(z.dp),
        dp2: datenpunkt(z.dp2),
        erreichbar: datenpunkt(z.erreichbar)
      };
    })
  };
}
function einstellungenAus(w) {
  var _a;
  const v = vorgabe();
  const o = objekt(w);
  const a = objekt(o.anzeige);
  const start = Array.isArray(o.start) ? o.start : [];
  const kacheln = Array.isArray(o.kacheln) ? o.kacheln.slice(0, KACHELN_MAX) : [];
  return {
    start: v.start.map((q, i) => i < start.length ? quelleAus(start[i], q) : q),
    ticker: jaNein(o.ticker, v.ticker),
    tickerQuelle: (_a = LAUFSCHRIFT_QUELLEN.find((q) => q === o.tickerQuelle)) != null ? _a : v.tickerQuelle,
    seitentitel: (Array.isArray(o.seitentitel) ? o.seitentitel : []).slice(0, SEITEN_MAX).map((t) => text(t, 40)),
    kacheln: kacheln.map((k) => {
      const ko = objekt(k);
      return {
        seite: ganz(ko.seite, 1, SEITEN_MAX, 1),
        x: ganz(ko.x, 1, 12, 1),
        y: ganz(ko.y, 1, 16, 1),
        b: ganz(ko.b, 1, 12, 1),
        h: ganz(ko.h, 1, 16, 1),
        quelle: quelleAus(ko.quelle)
      };
    }),
    anzeige: {
      helligkeit: ganz(a.helligkeit, 0, 100, v.anzeige.helligkeit),
      akkuDimmen: jaNein(a.akkuDimmen, v.anzeige.akkuDimmen),
      akkuHelligkeit: ganz(a.akkuHelligkeit, 0, 100, v.anzeige.akkuHelligkeit),
      zeitplan: jaNein(a.zeitplan, v.anzeige.zeitplan),
      werktagVon: uhrzeit(a.werktagVon, v.anzeige.werktagVon),
      werktagBis: uhrzeit(a.werktagBis, v.anzeige.werktagBis),
      wochenendeVon: uhrzeit(a.wochenendeVon, v.anzeige.wochenendeVon),
      wochenendeBis: uhrzeit(a.wochenendeBis, v.anzeige.wochenendeBis),
      wachSek: ganz(a.wachSek, 5, 3600, v.anzeige.wachSek),
      startNachSek: ganz(a.startNachSek, 0, 3600, v.anzeige.startNachSek),
      kameraAn: jaNein(a.kameraAn, v.anzeige.kameraAn),
      kameraBenutzer: text(a.kameraBenutzer, 40),
      kameraPasswort: text(a.kameraPasswort, 400),
      kameraDrehung: ganz(a.kameraDrehung, 0, 3, v.anzeige.kameraDrehung),
      bewegungWeckt: jaNein(a.bewegungWeckt, v.anzeige.bewegungWeckt),
      weckDp: datenpunkt(a.weckDp),
      kameraSensor: jaNein(a.kameraSensor, v.anzeige.kameraSensor),
      anwesenheitWeckt: jaNein(a.anwesenheitWeckt, v.anzeige.anwesenheitWeckt),
      autoHelligkeit: jaNein(a.autoHelligkeit, v.anzeige.autoHelligkeit),
      geraeusch: jaNein(a.geraeusch, v.anzeige.geraeusch),
      ble: jaNein(a.ble, v.anzeige.ble),
      bleDurchreiche: jaNein(a.bleDurchreiche, v.anzeige.bleDurchreiche)
    }
  };
}
function halbstunden(von, bis) {
  const h = (t) => {
    const [s, m] = t.split(":").map(Number);
    return Math.min(48, Math.round((s * 60 + m) / 30));
  };
  const a = h(von);
  const b = h(bis);
  let bits = 0n;
  for (let i = 0; i < 48; i++) {
    const drin = a <= b ? i >= a && i < b : i >= a || i < b;
    if (drin) {
      bits |= 1n << BigInt(i);
    }
  }
  return bits.toString(16).padStart(12, "0");
}
function wochenplan(a) {
  if (!a.zeitplan) {
    return null;
  }
  const werktag = halbstunden(a.werktagVon, a.werktagBis);
  const wochenende = halbstunden(a.wochenendeVon, a.wochenendeBis);
  return [werktag, werktag, werktag, werktag, werktag, wochenende, wochenende];
}
function datenpunkteVon(q) {
  switch (q.art) {
    case "messwerte":
      return q.zeilen.flatMap((z) => [z.dp, z.dp2, z.erreichbar]).filter(Boolean);
    case "text":
    case "thermostat":
    case "rollladen":
      return [q.dp, q.dp2].filter(Boolean);
    case "licht":
      return [q.dp, q.dp2, q.dp3, q.dp4].filter(Boolean);
    case "schalter":
      return [q.dp].filter(Boolean);
    default:
      return [];
  }
}
function mitHelligkeit(gespeichert, werte) {
  const e = einstellungenAus(gespeichert);
  const anzeige = { ...e.anzeige };
  let geaendert = false;
  for (const feld of ["helligkeit", "akkuHelligkeit"]) {
    const w = werte[feld];
    if (typeof w !== "number" || !Number.isFinite(w)) {
      continue;
    }
    const h = Math.round(w);
    if (h >= 0 && h <= 100 && anzeige[feld] !== h) {
      anzeige[feld] = h;
      geaendert = true;
    }
  }
  return geaendert ? { ...e, anzeige } : void 0;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ARTEN,
  KACHELN_MAX,
  LAUFSCHRIFT_QUELLEN,
  MOND_ANSICHTEN,
  PLAETZE,
  RASTER_VORGABE,
  SEITEN_MAX,
  SONNEN_ANSICHTEN,
  ZEILEN,
  datenpunkteVon,
  einstellungenAus,
  halbstunden,
  leereQuelle,
  mitHelligkeit,
  quelleAus,
  vorgabe,
  wochenplan
});
//# sourceMappingURL=einstellungen.js.map
