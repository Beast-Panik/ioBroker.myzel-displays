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
var wetter_exports = {};
__export(wetter_exports, {
  himmelAus: () => himmelAus,
  holeWetter: () => holeWetter,
  ortsdatum: () => ortsdatum
});
module.exports = __toCommonJS(wetter_exports);
var import_abruf = require("./abruf");
const BRIGHTSKY = "https://api.brightsky.dev";
const STUNDEN_MAX = 48;
function himmelAus(icon, condition) {
  const i = typeof icon === "string" ? icon : "";
  const c = typeof condition === "string" ? condition : "";
  const tag = !i.endsWith("-night");
  const ist = (n) => c === n || i === n;
  const himmel = ist("thunderstorm") ? "gewitter" : ist("hail") ? "hagel" : ist("snow") ? "schnee" : ist("sleet") ? "schneeregen" : ist("rain") ? "regen" : ist("fog") ? "nebel" : i === "wind" ? "wind" : i === "cloudy" ? "bewoelkt" : i.startsWith("partly-cloudy") ? "heiter" : i.startsWith("clear") ? "klar" : "unbekannt";
  return { himmel, tag };
}
const zahl = (w) => typeof w === "number" && Number.isFinite(w) ? w : null;
const runde = (w, stellen = 1) => w === null ? null : Math.round(w * 10 ** stellen) / 10 ** stellen;
function ortsdatum(ms, zone) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(ms));
}
async function holeWetter(abruf, ort, zone, jetzt = Date.now()) {
  var _a, _b, _c, _d;
  const wo = `lat=${ort.lat.toFixed(4)}&lon=${ort.lon.toFixed(4)}&tz=${encodeURIComponent(zone)}`;
  const aktuell = await abruf(`${BRIGHTSKY}/current_weather?${wo}`);
  if (aktuell.status !== 200) {
    throw new Error((0, import_abruf.httpFehler)(aktuell.status));
  }
  const a = (_a = JSON.parse(aktuell.text).weather) != null ? _a : {};
  const heute = ortsdatum(jetzt, zone);
  const bis = ortsdatum(jetzt + 2 * 864e5, zone);
  const verlauf = await abruf(`${BRIGHTSKY}/weather?${wo}&date=${heute}&last_date=${bis}`);
  if (verlauf.status !== 200) {
    throw new Error((0, import_abruf.httpFehler)(verlauf.status));
  }
  const eintraege = (_b = JSON.parse(verlauf.text).weather) != null ? _b : [];
  let max = null;
  let min = null;
  let regen = null;
  const stunden = [];
  for (const e of eintraege) {
    const z = typeof e.timestamp === "string" ? Date.parse(e.timestamp) : NaN;
    if (!Number.isFinite(z)) {
      continue;
    }
    const t = zahl(e.temperature);
    const r = zahl(e.precipitation_probability);
    if (ortsdatum(z, zone) === heute) {
      if (t !== null) {
        max = max === null ? t : Math.max(max, t);
        min = min === null ? t : Math.min(min, t);
      }
      if (r !== null && z + 36e5 > jetzt) {
        regen = regen === null ? r : Math.max(regen, r);
      }
    }
    if (z + 36e5 > jetzt && stunden.length < STUNDEN_MAX) {
      const { himmel, tag } = himmelAus(e.icon, e.condition);
      stunden.push({
        z: Math.round(z / 1e3),
        t: runde(t),
        r: r === null ? null : Math.max(0, Math.min(100, Math.round(r))),
        h: himmel,
        tag
      });
    }
  }
  let temp = zahl(a.temperature);
  if (temp === null) {
    temp = (_d = (_c = stunden.find((s) => s.z * 1e3 <= jetzt && s.z * 1e3 + 36e5 > jetzt)) == null ? void 0 : _c.t) != null ? _d : null;
  }
  if (temp === null || stunden.length === 0) {
    throw new Error("Antwort unvollst\xE4ndig");
  }
  return {
    art: "wetter",
    ort: ort.name.slice(0, 60),
    temp: runde(temp),
    ...himmelAus(a.icon, a.condition),
    max: runde(max),
    min: runde(min),
    regen: regen === null ? null : Math.round(regen),
    stunden,
    zeit: jetzt
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  himmelAus,
  holeWetter,
  ortsdatum
});
//# sourceMappingURL=wetter.js.map
