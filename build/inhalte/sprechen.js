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
var sprechen_exports = {};
__export(sprechen_exports, {
  LAUT: () => LAUT,
  LAUT_NACHTS: () => LAUT_NACHTS,
  Sprechen: () => Sprechen
});
module.exports = __toCommonJS(sprechen_exports);
var import_steuerung = require("../displays/steuerung");
var import_abbild = require("../firmware/abbild");
const AB_FIRMWARE = "0.16.0";
const HOECHST_MS = 6e4;
const STILLE_MS = 3e3;
const LAUT = 70;
const LAUT_NACHTS = 35;
class Sprechen {
  constructor(o) {
    this.o = o;
  }
  da = /* @__PURE__ */ new Set();
  namen = /* @__PURE__ */ new Map();
  laufend;
  async angemeldet(id, g) {
    if ((0, import_steuerung.istSprechgeraet)(g.modell) || (0, import_abbild.vergleicheVersion)(g.firmware, AB_FIRMWARE) >= 0) {
      this.da.add(id);
    } else {
      this.da.delete(id);
    }
    await this.melde();
  }
  async getrennt(id) {
    if (!this.da.delete(id)) {
      return;
    }
    const g = this.laufend;
    if ((g == null ? void 0 : g.von) === id) {
      this.beende();
    } else if ((g == null ? void 0 : g.an.delete(id)) && g.an.size === 0) {
      this.beende("Niemand h\xF6rt mehr zu");
    }
    await this.melde();
  }
  nachricht(id, n) {
    if (n.t === "sprechStart") {
      this.starte(id, n.n, n.an);
      return;
    }
    const g = this.laufend;
    if (!g || g.von !== id || g.n !== n.n) {
      return;
    }
    if (n.t === "sprechEnde") {
      this.beende();
      return;
    }
    g.stille.refresh();
    for (const e of g.an) {
      this.o.sende(e, { t: "sprechTon", i: n.i, d: n.d });
    }
  }
  // text: Der Adapter beendet von sich aus, dann erfährt es auch der Sprecher
  beende(text) {
    const g = this.laufend;
    if (!g) {
      return;
    }
    this.laufend = void 0;
    clearTimeout(g.ende);
    clearTimeout(g.stille);
    for (const e of g.an) {
      this.o.sende(e, { t: "sprechen", stand: "ende" });
    }
    if (text !== void 0) {
      this.o.sende(g.von, { t: "sprechen", stand: "ende", n: g.n, text });
    }
  }
  starte(id, n, an) {
    var _a, _b;
    const ab = (text) => void this.o.sende(id, { t: "sprechen", stand: "besetzt", n, text });
    if (this.o.gesperrt()) {
      ab("Displays sind gesperrt");
      return;
    }
    if (this.laufend && this.laufend.von !== id) {
      ab(`Es spricht gerade ${this.name(this.laufend.von)}`);
      return;
    }
    this.beende();
    const ziele = new Set([...this.da].filter((d) => an ? an.includes(d) : d !== id));
    if (ziele.size === 0) {
      ab("Kein Display erreichbar");
      return;
    }
    this.laufend = {
      von: id,
      n,
      an: ziele,
      ende: setTimeout(() => this.beende("H\xF6chstens eine Minute"), (_a = this.o.hoechstMs) != null ? _a : HOECHST_MS),
      stille: setTimeout(() => this.beende("Kein Ton angekommen"), (_b = this.o.stilleMs) != null ? _b : STILLE_MS)
    };
    for (const e of ziele) {
      this.o.sende(e, { t: "sprechen", stand: "start", von: this.name(id), laut: this.o.laut(e) });
    }
    this.o.sende(id, { t: "sprechen", stand: "frei", n });
    this.o.log.debug(`Sprechen: ${id} an ${[...ziele].join(", ")}`);
  }
  name(id) {
    var _a;
    return ((_a = this.namen.get(id)) != null ? _a : id).slice(0, 40);
  }
  // Wer erreichbar ist und wo, geht an alle Displays, die sprechen können; auch nach dem Umbenennen
  async melde() {
    const alle = await this.o.displays();
    this.namen = new Map(alle.map((d) => [d.id, d.name]));
    const displays = alle.slice(0, 32).map((d) => ({ id: d.id, name: this.name(d.id), da: this.da.has(d.id), raum: this.o.raum(d.name) }));
    for (const id of this.da) {
      this.o.sende(id, { t: "sprechen", stand: "bereit", displays });
    }
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  LAUT,
  LAUT_NACHTS,
  Sprechen
});
//# sourceMappingURL=sprechen.js.map
