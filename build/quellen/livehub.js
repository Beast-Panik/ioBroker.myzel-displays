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
var livehub_exports = {};
__export(livehub_exports, {
  holeKatalog: () => holeKatalog,
  holeTafel: () => holeTafel,
  mittelAus: () => mittelAus
});
module.exports = __toCommonJS(livehub_exports);
var import_abruf = require("./abruf");
function mittelAus(mode, linie) {
  switch (mode) {
    case "suburban":
      return "sbahn";
    case "replacement":
      return "sev";
    case "subway":
      return "ubahn";
    case "tram":
      return "tram";
    case "regional":
      return "regio";
    case "longdistance":
      return "fern";
    case "bus":
    case "ondemand":
      return "bus";
  }
  const l = linie.toUpperCase().replace(/ /g, "");
  if (/^S\d/.test(l)) {
    return "sbahn";
  }
  if (/^U\d/.test(l)) {
    return "ubahn";
  }
  if (/^R[EB]\d/.test(l)) {
    return "regio";
  }
  if (/^(ICE|IC|EC)/.test(l)) {
    return "fern";
  }
  if (l.startsWith("SEV")) {
    return "sev";
  }
  if (/^(SB|NE|E|O)?\d+$/.test(l)) {
    return "bus";
  }
  return "sonst";
}
const kopf = (zugang) => ({ authorization: `Bearer ${zugang}` });
const text = (w, max) => typeof w === "string" ? w.slice(0, max) : "";
async function holeKatalog(abruf, basis, zugang) {
  const a = await abruf(`${basis}/v1/device/displays`, kopf(zugang));
  if (a.status !== 200) {
    throw new Error((0, import_abruf.httpFehler)(a.status));
  }
  const liste = JSON.parse(a.text);
  if (!Array.isArray(liste)) {
    throw new Error("Antwort unerwartet");
  }
  return liste.map((e) => e).filter((e) => typeof e.id === "number" || typeof e.id === "string" && /^\d+$/.test(e.id)).map((e) => ({
    id: String(e.id),
    name: text(e.name, 60),
    halt: (Array.isArray(e.stops) ? e.stops : []).filter((s) => typeof s === "string").join(" \xB7 ").slice(0, 80)
  }));
}
async function holeTafel(abruf, basis, zugang, id) {
  var _a;
  const a = await abruf(`${basis}/v1/device/displays/${encodeURIComponent(id)}`, kopf(zugang));
  if (a.status === 404) {
    return void 0;
  }
  if (a.status !== 200) {
    throw new Error((0, import_abruf.httpFehler)(a.status));
  }
  const d = JSON.parse(a.text);
  const halte = Array.isArray(d.stops) ? d.stops : [];
  const fehler = halte.map((h) => text(h.error, 120)).filter(Boolean);
  const tafel = {
    art: "tafel",
    name: text(d.name, 60),
    halt: text((_a = halte[0]) == null ? void 0 : _a.name, 80),
    abfahrten: []
  };
  if (fehler.length > 0 && fehler.length === halte.length) {
    tafel.fehler = fehler[0];
  }
  if (d.active === false) {
    tafel.fehler = "Ruhezeit";
  }
  for (const e of Array.isArray(d.departures) ? d.departures : []) {
    const ts = typeof e.ts === "number" && Number.isFinite(e.ts) ? Math.round(e.ts) : 0;
    if (ts < 1577836800 || tafel.abfahrten.length >= 40) {
      continue;
    }
    const linie = text(e.line, 16);
    const verspaetung = typeof e.delay === "number" && Number.isInteger(e.delay) ? e.delay : null;
    const abfahrt = {
      linie,
      mittel: mittelAus(e.mode, linie),
      ziel: text(e.direction, 80),
      ts,
      plan: verspaetung === null ? ts : Math.floor((ts + 30) / 60) * 60 - verspaetung * 60,
      verspaetung,
      echtzeit: e.realtime === true,
      faellt: e.cancelled === true
    };
    tafel.abfahrten.push(abfahrt);
  }
  return tafel;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  holeKatalog,
  holeTafel,
  mittelAus
});
//# sourceMappingURL=livehub.js.map
