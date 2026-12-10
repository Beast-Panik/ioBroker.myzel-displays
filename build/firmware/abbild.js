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
var abbild_exports = {};
__export(abbild_exports, {
  leseAbbild: () => leseAbbild,
  vergleicheVersion: () => vergleicheVersion
});
module.exports = __toCommonJS(abbild_exports);
var import_node_crypto = require("node:crypto");
const KOPF_FEST = 80;
const textAus = (b) => {
  const ende = b.indexOf(0);
  return b.subarray(0, ende < 0 ? b.length : ende).toString("latin1");
};
function leseAbbild(daten) {
  if (daten.length < KOPF_FEST + 8 || daten.subarray(0, 4).toString("latin1") !== "MYZ2") {
    throw new Error("kein Myzel-Firmware-Abbild (MYZ2)");
  }
  const kopf = daten.readUInt16LE(4);
  const sig = daten.readUInt16LE(78);
  const fw = daten.readUInt32LE(42);
  if (kopf !== KOPF_FEST + sig || sig < 8 || sig > 72 || kopf + fw !== daten.length) {
    throw new Error("Abbild unvollst\xE4ndig oder besch\xE4digt");
  }
  const modell = textAus(daten.subarray(6, 22));
  const version = textAus(daten.subarray(22, 42));
  if (!/^[a-z0-9-]{1,16}$/.test(modell) || !/^[0-9A-Za-z.+-]{1,20}$/.test(version)) {
    throw new Error("Modell oder Version im Abbild ung\xFCltig");
  }
  const soll = daten.subarray(46, 78);
  const ist = (0, import_node_crypto.createHash)("sha256").update(daten.subarray(kopf)).digest();
  if (!ist.equals(soll)) {
    throw new Error("Pr\xFCfsumme der Firmware passt nicht");
  }
  return { modell, version, groesse: daten.length, sha256: (0, import_node_crypto.createHash)("sha256").update(daten).digest("base64url") };
}
function vergleicheVersion(a, b) {
  var _a, _b;
  const teile = (v) => v.split(/[+-]/)[0].split(".").map((t) => Number.parseInt(t, 10) || 0);
  const x = teile(a);
  const y = teile(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = ((_a = x[i]) != null ? _a : 0) - ((_b = y[i]) != null ? _b : 0);
    if (d !== 0) {
      return Math.sign(d);
    }
  }
  return 0;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  leseAbbild,
  vergleicheVersion
});
//# sourceMappingURL=abbild.js.map
