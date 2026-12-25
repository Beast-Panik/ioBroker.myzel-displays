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
var sperre_exports = {};
__export(sperre_exports, {
  CODE: () => CODE,
  Sperre: () => Sperre,
  sperrstandAus: () => sperrstandAus
});
module.exports = __toCommonJS(sperre_exports);
var import_node_crypto = require("node:crypto");
const CODE = /^\d{4}$/;
const ANTWORT_MS = 1e4;
const HOECHSTE_NUMMER = 2147483647;
function sperrstandAus(roh) {
  var _a;
  const nr = (_a = typeof roh === "object" && roh !== null ? roh.nr : 0) != null ? _a : 0;
  return { nr: typeof nr === "number" && Number.isInteger(nr) && nr > 0 && nr <= HOECHSTE_NUMMER ? nr : 0 };
}
class Sperre {
  constructor(o) {
    this.o = o;
    this.hash = (0, import_node_crypto.createHash)("sha256").update(`${this.salz}${o.code}`).digest("hex");
  }
  nr = 0;
  // 0 = nicht gesperrt
  letzte = 0;
  fristen = /* @__PURE__ */ new Map();
  salz = (0, import_node_crypto.randomBytes)(8).toString("hex");
  hash;
  // Änderungen nacheinander, damit sich Schalten und Aufheben nicht überholen
  kette = Promise.resolve();
  get codeGesetzt() {
    return CODE.test(this.o.code);
  }
  get gesperrt() {
    return this.nr > 0;
  }
  starte() {
    return this.nacheinander(async () => {
      this.nr = this.letzte = sperrstandAus(await this.o.lade()).nr;
      if (this.gesperrt && !this.codeGesetzt) {
        this.o.log.warn("Sperrmodus aufgehoben: In den Einstellungen steht kein g\xFCltiger Code (4 Ziffern)");
        await this.setze(0);
      }
      this.o.zeigeAlle(this.gesperrt);
      for (const id of await this.o.displays()) {
        this.o.zeige(id, this.gesperrt, false);
      }
    });
  }
  // Schalter aus ioBroker, immer für alle Displays
  schalte(an) {
    return this.nacheinander(async () => {
      if (an && !this.codeGesetzt) {
        this.o.log.warn(
          "Nicht gesperrt: Erst in den Einstellungen der Instanz einen Code mit 4 Ziffern festlegen"
        );
        this.o.zeigeAlle(this.gesperrt);
        return;
      }
      await this.setze(an ? this.neueNummer() : 0);
      this.o.zeigeAlle(an);
      for (const id of await this.o.displays()) {
        this.uebertrage(id);
      }
      this.o.log.info(`Sperrmodus ${an ? "an" : "aus"}, f\xFCr alle Displays`);
    });
  }
  // Nach der Anmeldung immer den Stand schicken, auch „aus“: Das Display kann eine alte Sperre gespeichert haben
  angemeldet(id) {
    return this.nacheinander(() => {
      this.uebertrage(id);
      return Promise.resolve();
    });
  }
  entfernt(id) {
    this.fristAus(id);
  }
  nachricht(id, n) {
    return this.nacheinander(async () => {
      if (n.stand === "fehlversuche") {
        this.o.log.warn(`Display ${id}: Code f\xFCnfmal falsch eingegeben, Eingabe f\xFCr 30 s gesperrt`);
        this.o.ereignis(id, "fehlversuche");
        return;
      }
      if (n.stand === "aus") {
        if (!this.gesperrt) {
          this.o.zeige(id, false, true);
        }
        return;
      }
      if (!this.gesperrt || n.nr !== this.nr) {
        return;
      }
      this.fristAus(id);
      if (n.stand === "gesperrt") {
        this.o.zeige(id, true, true);
        return;
      }
      await this.setze(0);
      this.o.log.info(`Sperrmodus mit Code aufgehoben an ${id}, alle Displays sind frei`);
      this.o.zeigeAlle(false);
      this.o.zeige(id, false, true);
      for (const d of await this.o.displays()) {
        if (d !== id) {
          this.uebertrage(d);
        }
      }
      this.o.ereignis(id, "entsperrt");
    });
  }
  beende() {
    for (const frist of this.fristen.values()) {
      clearTimeout(frist);
    }
    this.fristen.clear();
  }
  async setze(nr) {
    this.nr = nr;
    await this.o.speichere({ nr });
  }
  uebertrage(id) {
    var _a;
    this.fristAus(id);
    const nr = this.nr;
    const an = this.gesperrt;
    this.o.zeige(id, an, false);
    if (!this.o.sende(id, an ? { t: "sperre", an, nr, salz: this.salz, hash: this.hash } : { t: "sperre", an })) {
      return;
    }
    if (an) {
      this.fristen.set(
        id,
        setTimeout(() => {
          this.fristen.delete(id);
          this.o.log.warn(
            `Display ${id} hat die Sperre nicht best\xE4tigt; der Sperrmodus braucht Tab5-Firmware 0.12.0 oder neuer`
          );
        }, (_a = this.o.antwortMs) != null ? _a : ANTWORT_MS)
      );
    }
  }
  fristAus(id) {
    clearTimeout(this.fristen.get(id));
    this.fristen.delete(id);
  }
  // Zeit in Sekunden, damit auch nach verlorenem Speicher keine alte Nummer wiederkommt
  neueNummer() {
    this.letzte = Math.min(HOECHSTE_NUMMER, Math.max(this.letzte + 1, Math.floor(Date.now() / 1e3)));
    return this.letzte;
  }
  nacheinander(tu) {
    this.kette = this.kette.then(tu).catch((e) => this.o.log.warn(`Sperrmodus: ${e.message}`));
    return this.kette;
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  CODE,
  Sperre,
  sperrstandAus
});
//# sourceMappingURL=sperre.js.map
