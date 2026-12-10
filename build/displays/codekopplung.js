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
var codekopplung_exports = {};
__export(codekopplung_exports, {
  CODE_KONTEXT: () => CODE_KONTEXT,
  Codekopplung: () => Codekopplung,
  kopplungscode: () => kopplungscode
});
module.exports = __toCommonJS(codekopplung_exports);
var import_node_crypto = require("node:crypto");
var import_kern = require("../basis/kern");
const CODE_KONTEXT = "myzel-displays/kopplung/v1";
function kopplungscode(fingerabdruck, nAdapter, nDisplay, display) {
  const h = (0, import_node_crypto.createHash)("sha256").update(CODE_KONTEXT).update(Buffer.from([0])).update(fingerabdruck).update(nAdapter).update(nDisplay).update(display, "utf8").digest();
  return String(h.readUInt32BE(0) % 1e6).padStart(6, "0");
}
class Codekopplung {
  constructor(o) {
    this.o = o;
    var _a, _b, _c;
    this.hoechstens = (_a = o.hoechstens) != null ? _a : 8;
    this.jeAdresse = (_b = o.jeAdresse) != null ? _b : 2;
    this.versuche = (_c = o.versuche) != null ? _c : 3;
  }
  anfragen = /* @__PURE__ */ new Map();
  hoechstens;
  jeAdresse;
  versuche;
  // Erste Nachricht anfrage, schon gegen das Schema geprüft
  behandle(v, roh) {
    const nachricht = roh;
    const offen = [...this.anfragen.values()];
    const vonDort = offen.filter(
      (a) => a.verbindung.herkunft.adresse === v.herkunft.adresse && a.nachricht.display !== nachricht.display
    );
    if (offen.length >= this.hoechstens || vonDort.length >= this.jeAdresse) {
      v.sendeFehler("zuviel");
      v.schliesse(import_kern.SCHLIESSCODE.zuviel, "zu viele Kopplungsanfragen");
      this.o.log.warn(`Kopplungsanfrage von ${v.herkunft.adresse} abgewiesen: zu viele offen`);
      return;
    }
    const nAdapter = (0, import_node_crypto.randomBytes)(16);
    const anfrage = { verbindung: v, nachricht, fehlversuche: 0, seit: Date.now() };
    v.empfaenger = (text) => this.aufdecken(anfrage, nAdapter, text);
    v.beiTrennung(() => {
      var _a, _b;
      if (this.anfragen.get(nachricht.display) === anfrage) {
        this.anfragen.delete(nachricht.display);
        (_b = (_a = this.o).geaendert) == null ? void 0 : _b.call(_a);
      }
    });
    v.sende({ t: "kopplung", adapter: this.o.adapterId, n: nAdapter.toString("base64url") });
  }
  wartende() {
    return [...this.anfragen.values()].filter((a) => a.code && a.verbindung.offen);
  }
  // Eingabe im Admin; Leerzeichen sind erlaubt, weil das Display den Code in Dreiergruppen zeigt
  pruefe(display, eingabe) {
    var _a, _b, _c, _d;
    const anfrage = this.anfragen.get(display);
    if (!(anfrage == null ? void 0 : anfrage.code) || !anfrage.verbindung.offen) {
      return { art: "fehlt" };
    }
    const code = eingabe.replace(/\s+/g, "");
    if (/^\d{6}$/.test(code) && (0, import_node_crypto.timingSafeEqual)(Buffer.from(code), Buffer.from(anfrage.code))) {
      this.anfragen.delete(display);
      (_b = (_a = this.o).geaendert) == null ? void 0 : _b.call(_a);
      return { art: "ok", anfrage };
    }
    anfrage.fehlversuche++;
    const uebrig = this.versuche - anfrage.fehlversuche;
    this.o.log.warn(`Kopplung von Display ${display}: Code falsch eingegeben`);
    if (uebrig <= 0) {
      this.anfragen.delete(display);
      anfrage.verbindung.sendeFehler("abgelehnt");
      anfrage.verbindung.schliesse(import_kern.SCHLIESSCODE.abgelehnt, "Code falsch");
      (_d = (_c = this.o).geaendert) == null ? void 0 : _d.call(_c);
    }
    return { art: "falsch", uebrig: Math.max(0, uebrig) };
  }
  ablehnen(display) {
    var _a, _b;
    const anfrage = this.anfragen.get(display);
    if (!anfrage) {
      return;
    }
    this.anfragen.delete(display);
    anfrage.verbindung.sendeFehler("abgelehnt");
    anfrage.verbindung.schliesse(import_kern.SCHLIESSCODE.abgelehnt, "abgelehnt");
    (_b = (_a = this.o).geaendert) == null ? void 0 : _b.call(_a);
  }
  aufdecken(anfrage, nAdapter, text) {
    var _a, _b;
    const v = anfrage.verbindung;
    const ablehnen = (grund) => {
      v.sendeFehler("ungueltig", { text: grund });
      v.schliesse(import_kern.SCHLIESSCODE.ungueltig, "ungueltig");
      this.o.log.warn(`Kopplungsanfrage von ${v.herkunft.adresse} abgewiesen: ${grund}`);
    };
    if (anfrage.code) {
      ablehnen("weitere Nachricht vor Abschluss der Kopplung");
      return;
    }
    const gelesen = this.o.pruefer.lies(text, Date.now());
    if (gelesen.art !== "nachricht" || gelesen.nachricht.t !== "aufdecken") {
      ablehnen(gelesen.art === "ungueltig" ? gelesen.grund : "aufdecken erwartet");
      return;
    }
    const nDisplay = Buffer.from(gelesen.nachricht.n, "base64url");
    const zusage = (0, import_node_crypto.createHash)("sha256").update(nDisplay).digest();
    if (!(0, import_node_crypto.timingSafeEqual)(zusage, Buffer.from(anfrage.nachricht.zusage, "base64url"))) {
      ablehnen("Zahl passt nicht zur Zusage");
      return;
    }
    const id = anfrage.nachricht.display;
    anfrage.code = kopplungscode(this.o.fingerabdruck, nAdapter, nDisplay, id);
    v.fristErfuellt();
    const alt = this.anfragen.get(id);
    if (alt && alt !== anfrage) {
      alt.verbindung.schliesse(import_kern.SCHLIESSCODE.ersetzt, "ersetzt");
    }
    this.anfragen.set(id, anfrage);
    this.o.log.info(
      `Display ${id} (${v.herkunft.adresse}) m\xF6chte gekoppelt werden: Code vom Display im Ger\xE4temanager eingeben`
    );
    (_b = (_a = this.o).geaendert) == null ? void 0 : _b.call(_a);
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  CODE_KONTEXT,
  Codekopplung,
  kopplungscode
});
//# sourceMappingURL=codekopplung.js.map
