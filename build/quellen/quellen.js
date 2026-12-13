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
var quellen_exports = {};
__export(quellen_exports, {
  Quellen: () => Quellen
});
module.exports = __toCommonJS(quellen_exports);
var import_abruf = require("./abruf");
var import_abfall = require("./abfall");
var import_livehub = require("./livehub");
var import_rss = require("./rss");
var import_wetter = require("./wetter");
const TAKT = {
  wetter: 15 * 6e4,
  katalog: 15 * 6e4,
  tafeln: 3e4,
  ticker: 15 * 6e4,
  wiederholen: 2 * 6e4,
  // Abfallkalender: zweimal am Tag laden, nach einem Fehler halbstündlich; die Tage rechnet er um Mitternacht neu
  abfall: 12 * 36e5,
  abfallWiederholen: 30 * 6e4
};
class Quellen {
  constructor(o) {
    this.o = o;
    this.takt = { ...TAKT, ...o.takt };
    const e = o.einstellungen;
    this.stand = {
      ort: e.ort,
      livehub: Boolean(e.livehubUrl && e.livehubZugang),
      katalog: [],
      tafeln: /* @__PURE__ */ new Map(),
      ticker: [],
      sender: e.sender
    };
  }
  stand;
  timer = /* @__PURE__ */ new Map();
  takt;
  beendet = false;
  katalogGeholt = 0;
  abfallGeholt = 0;
  abfallSpeicher;
  starte() {
    if (this.stand.ort) {
      this.plane("wetter", 0, () => this.wetter());
    }
    if (this.stand.livehub) {
      this.plane("tafeln", 0, () => this.tafeln());
    }
    if (this.o.einstellungen.feeds.length > 0) {
      this.plane("ticker", 0, () => this.ticker());
    }
    if (this.o.einstellungen.abfallKalender.length > 0) {
      this.plane("abfall", 0, () => this.abfall());
    }
  }
  // Ein Display braucht Tafeln, die noch nicht geholt sind: nicht bis zum nächsten Takt warten
  tafelnJetzt() {
    if (this.stand.livehub && this.o.tafelnNoetig().some((id) => !this.stand.tafeln.has(id))) {
      this.plane("tafeln", 0, () => this.tafeln());
    }
  }
  beende() {
    this.beendet = true;
    for (const t of this.timer.values()) {
      clearTimeout(t);
    }
    this.timer.clear();
  }
  plane(name, ms, lauf) {
    if (this.beendet) {
      return;
    }
    clearTimeout(this.timer.get(name));
    this.timer.set(
      name,
      setTimeout(() => {
        void lauf().catch((e) => {
          this.o.log.warn(`Abruf ${name}: ${(0, import_abruf.fehlerText)(e)}`);
          return this.takt.wiederholen;
        }).then((naechster) => this.plane(name, naechster, lauf));
      }, ms)
    );
  }
  async wetter() {
    var _a, _b, _c;
    const ort = this.stand.ort;
    if (!ort) {
      return this.takt.wetter;
    }
    const { heute, bisMitternacht } = (0, import_abfall.heuteIn)(this.o.zeitzone());
    try {
      const r = await (0, import_wetter.holeWetterMitTagen)(this.o.abruf, ort, this.o.zeitzone());
      this.stand.wetter = r.wetter;
      this.stand.wetterTage = r.tage;
      this.stand.wetterFehler = void 0;
      return Math.min(this.takt.wetter, bisMitternacht + 5e3);
    } catch (e) {
      this.stand.wetterFehler = (0, import_abruf.fehlerText)(e);
      if (this.stand.wetter && Date.now() - this.stand.wetter.zeit > 36e5) {
        this.stand.wetter = void 0;
      }
      this.stand.wetterTage = (0, import_wetter.tageBeschriften)((_a = this.stand.wetterTage) != null ? _a : [], heute);
      this.o.log.debug(`Wetter: ${this.stand.wetterFehler}`);
      return Math.min(this.takt.wiederholen, bisMitternacht + 5e3);
    } finally {
      this.o.geaendert("wetter");
      (_c = (_b = this.o).veroeffentliche) == null ? void 0 : _c.call(_b, "wetter", this.stand);
    }
  }
  async tafeln() {
    var _a, _b;
    const { livehubUrl: basis, livehubZugang: zugang } = this.o.einstellungen;
    let fehler;
    if (Date.now() - this.katalogGeholt > this.takt.katalog) {
      try {
        this.stand.katalog = await (0, import_livehub.holeKatalog)(this.o.abruf, basis, zugang);
        this.katalogGeholt = Date.now();
      } catch (e) {
        fehler = (0, import_abruf.fehlerText)(e);
        this.o.log.debug(`Livehub-Tafelliste: ${fehler}`);
      }
    }
    const noetig = this.o.tafelnNoetig();
    for (const id of [...this.stand.tafeln.keys()]) {
      if (!noetig.includes(id)) {
        this.stand.tafeln.delete(id);
      }
    }
    for (const id of noetig) {
      try {
        const t = await (0, import_livehub.holeTafel)(this.o.abruf, basis, zugang, id);
        this.stand.tafeln.set(id, t != null ? t : { fehler: "Tafel in Livehub gel\xF6scht" });
        if (!t) {
          this.katalogGeholt = 0;
        }
      } catch (e) {
        fehler = (0, import_abruf.fehlerText)(e);
        this.stand.tafeln.set(id, { fehler });
      }
    }
    this.o.geaendert("tafel");
    (_b = (_a = this.o).veroeffentliche) == null ? void 0 : _b.call(_a, "tafel", this.stand);
    return fehler ? this.takt.wiederholen : this.takt.tafeln;
  }
  async ticker() {
    var _a, _b;
    const meldungen = [];
    const fehler = [];
    for (const feed of this.o.einstellungen.feeds) {
      try {
        meldungen.push(...await (0, import_rss.holeFeed)(this.o.abruf, feed));
      } catch (e) {
        fehler.push(`${feed.name || new URL(feed.url).hostname}: ${(0, import_abruf.fehlerText)(e)}`);
      }
    }
    if (meldungen.length > 0 || fehler.length === this.o.einstellungen.feeds.length) {
      this.stand.ticker = meldungen.slice(0, 30);
    }
    this.stand.tickerFehler = fehler.length > 0 ? fehler.join("; ").slice(0, 120) : void 0;
    this.o.geaendert("ticker");
    (_b = (_a = this.o).veroeffentliche) == null ? void 0 : _b.call(_a, "ticker", this.stand);
    return fehler.length > 0 ? this.takt.wiederholen : this.takt.ticker;
  }
  // Kalenderspeicher leeren und alle Kalender neu laden, etwa nach falschen Terminen
  async abfallLoeschen() {
    var _a, _b, _c;
    this.abfallSpeicher = (0, import_abfall.leererSpeicher)();
    this.abfallGeholt = 0;
    this.stand.abfall = void 0;
    await ((_a = this.o.abfallSpeicher) == null ? void 0 : _a.schreibe(this.abfallSpeicher));
    if (this.o.einstellungen.abfallKalender.length > 0) {
      this.plane("abfall", 0, () => this.abfall());
    } else {
      this.o.geaendert("abfall");
      (_c = (_b = this.o).veroeffentliche) == null ? void 0 : _c.call(_b, "abfall", this.stand);
    }
  }
  async abfall() {
    var _a, _b, _c, _d;
    const { heute, bisMitternacht } = (0, import_abfall.heuteIn)(this.o.zeitzone());
    if (!this.abfallSpeicher) {
      this.abfallSpeicher = (0, import_abfall.speicherAus)(await ((_a = this.o.abfallSpeicher) == null ? void 0 : _a.lies().catch(() => void 0)));
    }
    let fehler = false;
    if (!this.abfallGeholt || Date.now() - this.abfallGeholt >= this.takt.abfall) {
      const r = await (0, import_abfall.speicherAuffrischen)(
        this.o.abruf,
        this.o.einstellungen.abfallKalender,
        this.abfallSpeicher,
        heute
      );
      this.abfallSpeicher = r.speicher;
      fehler = r.fehler.length > 0;
      this.abfallGeholt = fehler ? this.abfallGeholt : Date.now();
      this.stand.abfallFehler = fehler ? r.fehler.join("; ").slice(0, 120) : void 0;
      if (fehler) {
        this.o.log.debug(`Abfallkalender: ${this.stand.abfallFehler}`);
      }
      await ((_b = this.o.abfallSpeicher) == null ? void 0 : _b.schreibe(this.abfallSpeicher));
    }
    const termine = (0, import_abfall.alleTermine)(this.abfallSpeicher);
    this.stand.abfall = termine.length > 0 ? { heute, tonnen: (0, import_abfall.tonnenAus)(termine, this.o.einstellungen.abfallTonnen) } : void 0;
    this.o.geaendert("abfall");
    (_d = (_c = this.o).veroeffentliche) == null ? void 0 : _d.call(_c, "abfall", this.stand);
    return Math.min(fehler ? this.takt.abfallWiederholen : this.takt.abfall, bisMitternacht + 5e3);
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Quellen
});
//# sourceMappingURL=quellen.js.map
