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
const STILLSTAND_MS = 6e4;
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
    this.abbrechen(id);
    const l = { daten, abbild, seit: jetzt, zuletzt: jetzt, ganz: false };
    this.lieferungen.set(id, l);
    this.ueberwache(id, l);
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
      l.ziel = ziel;
      const laenge = Math.min(n.laenge, TEIL_MAX, Math.floor((ziel.max - 256) * 3 / 4));
      const teil = l.daten.subarray(n.ab, n.ab + laenge);
      ziel.sende({ t: "teil", ab: n.ab, daten: teil.toString("base64url") });
      l.ganz = n.ab + teil.length >= l.daten.length;
      this.ueberwache(id, l);
      return;
    }
    if (n.t === "update" && (l || n.stand !== "laedt")) {
      const prozent = (_a = n.prozent) != null ? _a : n.stand === "fertig" ? 100 : 0;
      const text = n.stand === "laedt" ? "l\xE4dt" : n.stand === "fertig" ? "geschrieben, startet neu" : `Fehler: ${(_b = n.text) != null ? _b : ""}`;
      this.staende.set(id, { stand: n.stand, prozent, text: n.text });
      this.o.fortschritt(id, text, prozent);
      if (n.stand !== "laedt") {
        if (l) {
          const s = Math.round((Date.now() - l.seit) / 1e3);
          this.o.log.info(`Display ${id}: Firmware ${l.abbild.version} ${text} (${s} s)`);
        }
        this.abbrechen(id);
      }
    }
  }
  // Verbindung beendet; zählt nur, wenn gerade über sie geladen wird
  getrennt(id, ziel) {
    const l = this.lieferungen.get(id);
    if (l && l.ziel === ziel && !l.ganz) {
      this.gescheitert(id, l, "Verbindung beim Laden abgerissen", "connection lost while loading");
    }
  }
  // Display meldet sich (wieder): Ein begonnenes Update läuft nicht weiter, das Display fängt immer von vorn an
  angemeldet(id, ziel) {
    const l = this.lieferungen.get(id);
    if (!l || l.ziel === ziel) {
      return;
    }
    if (!l.ganz) {
      this.gescheitert(id, l, "Display hat sich beim Laden neu verbunden", "display reconnected while loading");
    } else if (ziel.geraet.firmware === l.abbild.version) {
      this.nachricht(id, { t: "update", stand: "fertig" }, ziel);
    } else {
      const v = ziel.geraet.firmware;
      this.gescheitert(id, l, `Display l\xE4uft weiter mit ${v}`, `display is still running ${v}`);
    }
  }
  abbrechen(id) {
    var _a;
    clearTimeout((_a = this.lieferungen.get(id)) == null ? void 0 : _a.uhr);
    this.lieferungen.delete(id);
  }
  beende() {
    [...this.lieferungen.keys()].forEach((id) => this.abbrechen(id));
  }
  ueberwache(id, l) {
    var _a;
    clearTimeout(l.uhr);
    if (!l.ganz) {
      l.uhr = setTimeout(
        () => this.gescheitert(id, l, "Display l\xE4dt nicht weiter", "display stopped loading"),
        (_a = this.o.stillstandMs) != null ? _a : STILLSTAND_MS
      );
    }
  }
  gescheitert(id, l, de, en) {
    var _a, _b;
    const prozent = (_b = (_a = this.staende.get(id)) == null ? void 0 : _a.prozent) != null ? _b : 0;
    this.abbrechen(id);
    const text = `${de}, bitte erneut starten`;
    this.staende.set(id, { stand: "fehler", prozent, text, en: `${en}, please start again` });
    this.o.fortschritt(id, `Fehler: ${text}`, prozent);
    this.o.log.warn(`Display ${id}: Firmware ${l.abbild.version} bei ${prozent} % abgebrochen: ${de}`);
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Firmwareverteilung,
  TEIL_MAX
});
//# sourceMappingURL=verteilung.js.map
