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
var abwesend_exports = {};
__export(abwesend_exports, {
  Abwesend: () => Abwesend
});
module.exports = __toCommonJS(abwesend_exports);
var import_steuerung = require("../displays/steuerung");
var import_abbild = require("../firmware/abbild");
var import_sperre = require("./sperre");
const AB_FIRMWARE = "0.17.0";
const FEHL_MAX = 5;
const WARTE_MS = 3e4;
const ANTWORT_MS = 5e3;
const REST_MAX = 36e5;
class Abwesend {
  constructor(o) {
    this.o = o;
  }
  da = /* @__PURE__ */ new Set();
  // undefined: myzel-app fehlt oder kennt alarm.abwesend nicht
  ab;
  fehl = 0;
  warteBis = 0;
  frist;
  get stand() {
    if (!this.ab) {
      return "aus";
    }
    return this.ab > this.jetzt() ? "gehen" : "an";
  }
  // alarm.scharfAb, undefined = nicht vorhanden
  setze(ab) {
    this.ab = ab === void 0 || !Number.isFinite(ab) ? void 0 : Math.max(0, ab);
    this.fristAus();
    for (const id of this.da) {
      this.melde(id);
    }
  }
  angemeldet(id, g) {
    if ((0, import_steuerung.istSprechgeraet)(g.modell) || (0, import_abbild.vergleicheVersion)(g.firmware, AB_FIRMWARE) < 0) {
      this.da.delete(id);
      return;
    }
    this.da.add(id);
    this.melde(id);
  }
  getrennt(id) {
    this.da.delete(id);
  }
  // auch nach geänderten Einstellungen
  melde(id, antwort = {}) {
    if (!this.da.has(id)) {
      return;
    }
    const { stand } = this;
    const warten = Math.ceil((this.warteBis - this.jetzt()) / 1e3);
    this.o.sende(id, {
      t: "abwesend",
      da: this.ab !== void 0 && this.o.knopf(id),
      stand,
      ...stand === "gehen" ? { rest: Math.min(REST_MAX, Math.round(this.ab - this.jetzt())) } : {},
      code: import_sperre.CODE.test(this.o.code),
      ...antwort.antwort === "warten" ? { sek: Math.max(1, warten) } : {},
      ...antwort
    });
  }
  async nachricht(id, n) {
    var _a;
    if (!this.da.has(id) || this.ab === void 0 || !this.o.knopf(id)) {
      return;
    }
    if (this.o.gesperrt()) {
      this.melde(id, { text: "Displays sind gesperrt" });
      return;
    }
    const { stand } = this;
    if (n.an === (stand !== "aus")) {
      this.melde(id);
      return;
    }
    if (stand === "an" && !this.codeStimmt(id, n.code)) {
      return;
    }
    this.fristAus();
    this.frist = setTimeout(() => {
      this.o.log.warn("Abwesend: myzel-app hat die \xC4nderung nicht \xFCbernommen");
      this.melde(id, { text: "ioBroker hat nicht umgestellt" });
    }, (_a = this.o.antwortMs) != null ? _a : ANTWORT_MS);
    this.o.log.info(`Abwesend ${n.an ? "eingeschaltet" : "ausgeschaltet"} an ${id}`);
    try {
      await this.o.schreibe(n.an);
    } catch (e) {
      this.fristAus();
      this.o.log.warn(`Abwesend: nicht umgestellt: ${e.message}`);
      this.melde(id, { text: "ioBroker hat nicht umgestellt" });
    }
  }
  beende() {
    this.fristAus();
    this.da.clear();
  }
  // Die Fehlversuche zählen für alle Displays zusammen, sonst hätte man an jedem fünf
  codeStimmt(id, code) {
    if (!import_sperre.CODE.test(this.o.code)) {
      this.melde(id, { text: "Kein Sperrcode eingestellt, bitte in der App ausschalten" });
      return false;
    }
    if (this.warteBis > this.jetzt()) {
      this.melde(id, { antwort: "warten" });
      return false;
    }
    if (code === void 0) {
      this.melde(id, { antwort: "code" });
      return false;
    }
    if (code === this.o.code) {
      this.fehl = 0;
      return true;
    }
    if (++this.fehl >= FEHL_MAX) {
      this.fehl = 0;
      this.warteBis = this.jetzt() + WARTE_MS;
      this.o.log.warn(`Abwesend: Code an ${id} f\xFCnfmal falsch eingegeben, Eingabe f\xFCr 30 s gesperrt`);
      this.melde(id, { antwort: "warten" });
    } else {
      this.melde(id, { antwort: "falsch" });
    }
    return false;
  }
  jetzt() {
    var _a, _b, _c;
    return (_c = (_b = (_a = this.o).jetzt) == null ? void 0 : _b.call(_a)) != null ? _c : Date.now();
  }
  fristAus() {
    clearTimeout(this.frist);
    this.frist = void 0;
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Abwesend
});
//# sourceMappingURL=abwesend.js.map
