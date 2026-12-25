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
var verteilung_exports = {};
__export(verteilung_exports, {
  Firmwareverteilung: () => Firmwareverteilung,
  TEIL_MAX: () => TEIL_MAX
});
module.exports = __toCommonJS(verteilung_exports);
var import_abbild = require("./abbild");
const TEIL_MAX = 16 * 1024;
class Firmwareverteilung {
  constructor(o) {
    this.o = o;
  }
  lieferungen = /* @__PURE__ */ new Map();
  staende = /* @__PURE__ */ new Map();
  laeuft(id) {
    const l = this.lieferungen.get(id);
    return l !== void 0 && Date.now() - l.zuletzt < 12e4;
  }
  // Verlauf des letzten Updates, für den Dialog im Admin
  stand(id) {
    return this.staende.get(id);
  }
  // Gibt den Befehl für das Display zurück; die Daten bleiben bis zum Ende oder 2 min ohne Anfrage bereit
  biete(id, daten) {
    const abbild = (0, import_abbild.leseAbbild)(daten);
    const jetzt = Date.now();
    this.lieferungen.set(id, { daten, abbild, seit: jetzt, zuletzt: jetzt });
    this.staende.set(id, { stand: "laedt", prozent: 0 });
    this.o.fortschritt(id, `angeboten: ${abbild.version}`, 0);
    return { version: abbild.version, groesse: abbild.groesse, sha256: abbild.sha256 };
  }
  nachricht(id, n, ziel) {
    var _a, _b;
    const l = this.lieferungen.get(id);
    if (n.t === "hole") {
      if (!l || n.ab >= l.daten.length) {
        ziel.sende({ t: "teil", ab: n.ab, daten: "" });
        return;
      }
      l.zuletzt = Date.now();
      const laenge = Math.min(n.laenge, TEIL_MAX, Math.floor((ziel.max - 256) * 3 / 4));
      const teil = l.daten.subarray(n.ab, n.ab + laenge);
      ziel.sende({ t: "teil", ab: n.ab, daten: teil.toString("base64url") });
      return;
    }
    if (n.t === "update") {
      const prozent = (_a = n.prozent) != null ? _a : n.stand === "fertig" ? 100 : 0;
      const text = n.stand === "laedt" ? "l\xE4dt" : n.stand === "fertig" ? "geschrieben, startet neu" : `Fehler: ${(_b = n.text) != null ? _b : ""}`;
      this.staende.set(id, { stand: n.stand, prozent, text: n.text });
      this.o.fortschritt(id, text, prozent);
      if (n.stand !== "laedt") {
        if (l) {
          const s = Math.round((Date.now() - l.seit) / 1e3);
          this.o.log.info(`Display ${id}: Firmware ${l.abbild.version} ${text} (${s} s)`);
        }
        this.lieferungen.delete(id);
      }
    }
  }
  abbrechen(id) {
    this.lieferungen.delete(id);
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Firmwareverteilung,
  TEIL_MAX
});
//# sourceMappingURL=verteilung.js.map
