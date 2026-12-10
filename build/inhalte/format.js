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
var format_exports = {};
__export(format_exports, {
  alsJaNein: () => alsJaNein,
  aufProzent: () => aufProzent,
  ausProzent: () => ausProzent,
  farbeAus: () => farbeAus,
  farbeZu: () => farbeZu,
  formatiere: () => formatiere,
  mitEinheit: () => mitEinheit,
  weissAus: () => weissAus,
  weissZu: () => weissZu,
  zahlText: () => zahlText
});
module.exports = __toCommonJS(format_exports);
const zahlFormat = (stellen) => new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: stellen,
  maximumFractionDigits: stellen,
  useGrouping: false
});
function zahlText(v) {
  return zahlFormat(Number.isInteger(v) || Math.abs(v) >= 100 ? 0 : 1).format(v);
}
function mitEinheit(wert, einheit) {
  const e = (einheit != null ? einheit : "").trim();
  if (!e) {
    return wert;
  }
  if (e === "\xB0C" || e === "\xB0") {
    return `${wert}\xB0`;
  }
  return `${wert} ${e}`;
}
function formatiere(val, info, max = 40) {
  if (val === null || val === void 0 || val === "") {
    return "\u2013";
  }
  const texte = info == null ? void 0 : info.texte;
  const schluessel = typeof val === "string" ? val : typeof val === "number" || typeof val === "boolean" ? String(val) : JSON.stringify(val);
  if (texte && Object.hasOwn(texte, schluessel)) {
    return texte[schluessel].slice(0, max);
  }
  if (typeof val === "boolean") {
    return val ? "an" : "aus";
  }
  if (typeof val === "number" && Number.isFinite(val)) {
    return mitEinheit(zahlText(val), info == null ? void 0 : info.einheit).slice(0, max);
  }
  const s = typeof val === "string" ? val : JSON.stringify(val);
  return s.replace(/\s+/g, " ").trim().slice(0, max);
}
function alsJaNein(val) {
  if (typeof val === "boolean") {
    return val;
  }
  if (typeof val === "number") {
    return val !== 0;
  }
  if (typeof val === "string") {
    const s = val.trim().toLowerCase();
    if (["true", "on", "an", "1", "ein", "ja"].includes(s)) {
      return true;
    }
    if (["false", "off", "aus", "0", "nein"].includes(s)) {
      return false;
    }
  }
  return null;
}
function aufProzent(val, info) {
  var _a, _b;
  const v = typeof val === "number" ? val : typeof val === "string" ? Number(val) : NaN;
  if (!Number.isFinite(v)) {
    return null;
  }
  const min = (_a = info == null ? void 0 : info.min) != null ? _a : 0;
  const max = (_b = info == null ? void 0 : info.max) != null ? _b : 100;
  if (max <= min) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round((v - min) / (max - min) * 100)));
}
function ausProzent(p, info) {
  var _a, _b;
  const min = (_a = info == null ? void 0 : info.min) != null ? _a : 0;
  const max = (_b = info == null ? void 0 : info.max) != null ? _b : 100;
  const v = min + p / 100 * (max - min);
  return max - min > 2 ? Math.round(v) : Math.round(v * 100) / 100;
}
const KELVIN_VORGABE = { min: 2700, max: 6500 };
function weissart(info) {
  var _a, _b;
  const e = (_b = (_a = info == null ? void 0 : info.einheit) == null ? void 0 : _a.toLowerCase()) != null ? _b : "";
  if (e === "mired" || e === "mireds") {
    return "mired";
  }
  if (e === "k" || e === "kelvin") {
    return "kelvin";
  }
  if (e === "%" || (info == null ? void 0 : info.max) !== void 0 && info.max <= 100) {
    return "prozent";
  }
  if ((info == null ? void 0 : info.max) !== void 0 && info.max < 1e3) {
    return "mired";
  }
  return "kelvin";
}
function kelvinGrenzen(info, art) {
  var _a, _b;
  if (art === "mired") {
    const lo = (_a = info == null ? void 0 : info.min) != null ? _a : 153;
    const hi = (_b = info == null ? void 0 : info.max) != null ? _b : 370;
    return { min: Math.round(1e6 / Math.max(hi, 1)), max: Math.round(1e6 / Math.max(lo, 1)) };
  }
  if (art === "kelvin" && (info == null ? void 0 : info.min) !== void 0 && info.max !== void 0 && info.max > info.min) {
    return { min: info.min, max: info.max };
  }
  return KELVIN_VORGABE;
}
function weissAus(val, info) {
  const v = typeof val === "number" ? val : typeof val === "string" ? Number(val) : NaN;
  if (!Number.isFinite(v)) {
    return null;
  }
  const art = weissart(info);
  if (art === "prozent") {
    const p = aufProzent(v, info);
    return p === null ? null : { weiss: p, kelvin: null };
  }
  const g = kelvinGrenzen(info, art);
  const k = art === "mired" ? 1e6 / Math.max(v, 1) : v;
  const weiss = Math.max(0, Math.min(100, Math.round((k - g.min) / (g.max - g.min) * 100)));
  return { weiss, kelvin: Math.round(k / 10) * 10 };
}
function weissZu(weiss, info) {
  const art = weissart(info);
  if (art === "prozent") {
    return ausProzent(weiss, info);
  }
  const g = kelvinGrenzen(info, art);
  const k = g.min + weiss / 100 * (g.max - g.min);
  return art === "mired" ? Math.round(1e6 / k) : Math.round(k);
}
function hsvZuRgb(h, s, v) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
}
function rgbZuFarbton(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) {
    return 0;
  }
  const h = max === r ? (g - b) / d % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}
const hex = (r, g, b) => `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
function farbeAus(val, info) {
  var _a, _b;
  if (typeof val === "string") {
    const t = val.trim().replace(/^#/, "");
    if (/^[0-9a-f]{6}$/i.test(t)) {
      return `#${t.toLowerCase()}`;
    }
    if (/^[0-9a-f]{3}$/i.test(t)) {
      return `#${[...t].map((c) => c + c).join("").toLowerCase()}`;
    }
    return null;
  }
  if (typeof val === "number" && Number.isFinite(val)) {
    if ((info == null ? void 0 : info.typ) !== "string" && ((_a = info == null ? void 0 : info.max) != null ? _a : 0) > 0 && ((_b = info == null ? void 0 : info.max) != null ? _b : 0) <= 360) {
      return hex(...hsvZuRgb((val % 360 + 360) % 360, 1, 1));
    }
    const n = Math.max(0, Math.min(16777215, Math.round(val)));
    return hex(n >> 16 & 255, n >> 8 & 255, n & 255);
  }
  return null;
}
function farbeZu(farbe, info) {
  var _a, _b;
  const n = parseInt(farbe.slice(1), 16);
  const [r, g, b] = [n >> 16 & 255, n >> 8 & 255, n & 255];
  if ((info == null ? void 0 : info.typ) === "number") {
    return ((_a = info.max) != null ? _a : 0) > 0 && ((_b = info.max) != null ? _b : 0) <= 360 ? rgbZuFarbton(r, g, b) : n;
  }
  return farbe.toLowerCase();
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  alsJaNein,
  aufProzent,
  ausProzent,
  farbeAus,
  farbeZu,
  formatiere,
  mitEinheit,
  weissAus,
  weissZu,
  zahlText
});
//# sourceMappingURL=format.js.map
