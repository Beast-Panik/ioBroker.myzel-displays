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
  TAGE: () => TAGE,
  himmelAus: () => himmelAus,
  holeWetter: () => holeWetter,
  holeWetterMitTagen: () => holeWetterMitTagen,
  ortsdatum: () => ortsdatum,
  tageBeschriften: () => tageBeschriften,
  tagesHimmel: () => tagesHimmel
});
module.exports = __toCommonJS(wetter_exports);
var import_abruf = require("./abruf");
const BRIGHTSKY = "https://api.brightsky.dev";
const STUNDEN_MAX = 48;
const TAGE = 3;
const TAG_NAMEN = ["Heute", "Morgen", "\xDCbermorgen"];
const TAG_VON = 7;
const TAG_BIS = 21;
const NIEDERSCHLAG = ["gewitter", "hagel", "schnee", "schneeregen", "regen"];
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
function ortsstunde(ms, zone) {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(new Date(ms))
  );
  return Number.isFinite(h) ? h : 12;
}
function tagesHimmel(stunden) {
  const zahl2 = (h) => stunden.filter((x) => x === h).length;
  if (zahl2("gewitter") >= 1) {
    return "gewitter";
  }
  const nass = NIEDERSCHLAG.filter((h) => h !== "gewitter");
  if (nass.reduce((n, h) => n + zahl2(h), 0) >= 2) {
    return nass.reduce((best2, h) => zahl2(h) > zahl2(best2) ? h : best2);
  }
  const trocken = ["nebel", "wind", "bewoelkt", "heiter", "klar"];
  const best = trocken.reduce((b, h) => zahl2(h) > zahl2(b) ? h : b);
  return zahl2(best) > 0 ? best : "unbekannt";
}
function tageBeschriften(tage, heute) {
  const ab = tage.filter((t) => t.datum >= heute).slice(0, TAGE);
  if (ab.length === 0) {
    return [];
  }
  const versatz = Math.round(
    (Date.parse(`${ab[0].datum}T12:00:00Z`) - Date.parse(`${heute}T12:00:00Z`)) / 864e5
  );
  return ab.map((t, i) => {
    var _a;
    return { ...t, name: (_a = TAG_NAMEN[i + versatz]) != null ? _a : t.datum };
  });
}
async function holeWetter(abruf, ort, zone, jetzt = Date.now()) {
  return (await holeWetterMitTagen(abruf, ort, zone, jetzt)).wetter;
}
async function holeWetterMitTagen(abruf, ort, zone, jetzt = Date.now()) {
  var _a, _b, _c, _d, _e;
  const wo = `lat=${ort.lat.toFixed(4)}&lon=${ort.lon.toFixed(4)}&tz=${encodeURIComponent(zone)}`;
  const aktuell = await abruf(`${BRIGHTSKY}/current_weather?${wo}`);
  if (aktuell.status !== 200) {
    throw new Error((0, import_abruf.httpFehler)(aktuell.status));
  }
  const a = (_a = JSON.parse(aktuell.text).weather) != null ? _a : {};
  const heute = ortsdatum(jetzt, zone);
  const bis = ortsdatum(jetzt + TAGE * 864e5, zone);
  const verlauf = await abruf(`${BRIGHTSKY}/weather?${wo}&date=${heute}&last_date=${bis}`);
  if (verlauf.status !== 200) {
    throw new Error((0, import_abruf.httpFehler)(verlauf.status));
  }
  const eintraege = (_b = JSON.parse(verlauf.text).weather) != null ? _b : [];
  let max = null;
  let min = null;
  let regen = null;
  const stunden = [];
  const tageRoh = /* @__PURE__ */ new Map();
  for (const e of eintraege) {
    const z = typeof e.timestamp === "string" ? Date.parse(e.timestamp) : NaN;
    if (!Number.isFinite(z)) {
      continue;
    }
    const t = zahl(e.temperature);
    const r = zahl(e.precipitation_probability);
    const datum = ortsdatum(z, zone);
    if (datum >= heute) {
      const d = (_c = tageRoh.get(datum)) != null ? _c : { t: [], r: [], tag: [], rest: [] };
      tageRoh.set(datum, d);
      const kommt = z + 36e5 > jetzt;
      if (t !== null) {
        d.t.push(t);
      }
      if (r !== null && (datum !== heute || kommt)) {
        d.r.push(r);
      }
      const std = ortsstunde(z, zone);
      if (datum !== heute || kommt) {
        const h = himmelAus(e.icon, e.condition).himmel;
        (std >= TAG_VON && std < TAG_BIS ? d.tag : d.rest).push(h);
      }
    }
    if (datum === heute) {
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
    temp = (_e = (_d = stunden.find((s) => s.z * 1e3 <= jetzt && s.z * 1e3 + 36e5 > jetzt)) == null ? void 0 : _d.t) != null ? _e : null;
  }
  if (temp === null || stunden.length === 0) {
    throw new Error("Antwort unvollst\xE4ndig");
  }
  const tage = [...tageRoh.entries()].sort(([a2], [b]) => a2.localeCompare(b)).slice(0, TAGE).map(([datum, d]) => ({
    datum,
    name: "",
    max: d.t.length > 0 ? Math.round(Math.max(...d.t)) : null,
    min: d.t.length > 0 ? Math.round(Math.min(...d.t)) : null,
    regen: d.r.length > 0 ? Math.max(0, Math.min(100, Math.round(Math.max(...d.r)))) : null,
    h: tagesHimmel(d.tag.length > 0 ? d.tag : d.rest)
  }));
  return {
    wetter: {
      art: "wetter",
      ort: ort.name.slice(0, 60),
      temp: runde(temp),
      ...himmelAus(a.icon, a.condition),
      max: runde(max),
      min: runde(min),
      regen: regen === null ? null : Math.round(regen),
      stunden,
      zeit: jetzt
    },
    tage: tageBeschriften(tage, heute)
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  TAGE,
  himmelAus,
  holeWetter,
  holeWetterMitTagen,
  ortsdatum,
  tageBeschriften,
  tagesHimmel
});
//# sourceMappingURL=wetter.js.map
