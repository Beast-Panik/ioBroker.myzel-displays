"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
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
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var dienst_exports = {};
__export(dienst_exports, {
  Dienst: () => Dienst,
  NACH_ANMELDUNG: () => NACH_ANMELDUNG,
  adapterPruefer: () => adapterPruefer,
  displayPruefer: () => displayPruefer
});
module.exports = __toCommonJS(dienst_exports);
var import_adapter_an_display_schema = __toESM(require("../../protokoll/v1/adapter-an-display.schema.json"));
var import_display_an_adapter_schema = __toESM(require("../../protokoll/v1/display-an-adapter.schema.json"));
var import_gemeinsam_schema = __toESM(require("../../protokoll/v1/gemeinsam.schema.json"));
var import_grenzen = require("../basis/grenzen");
var import_kern = require("../basis/kern");
var import_kodierung = require("../basis/kodierung");
var import_schema = require("../basis/schema");
var import_anmeldetypen = require("./anmeldetypen");
const NACH_ANMELDUNG = /* @__PURE__ */ new Set([
  "ereignis",
  "messwerte",
  "hole",
  "update",
  "quittung",
  "ble",
  "bleSuche",
  "bleProbe",
  "bleGeraete",
  "bleVerbunden",
  "bleGesendet",
  "bleEmpfang",
  "bleGetrennt",
  "sperre",
  "sprechStart",
  "sprechTon",
  "sprechEnde",
  "abwesend"
]);
const displayPruefer = (versionen = import_anmeldetypen.VERSIONEN) => new import_schema.Nachrichtenpruefer(import_display_an_adapter_schema.default, [import_gemeinsam_schema.default], versionen);
const adapterPruefer = (versionen = import_anmeldetypen.VERSIONEN) => new import_schema.Nachrichtenpruefer(import_adapter_an_display_schema.default, [import_gemeinsam_schema.default], versionen);
class Dienst {
  constructor(o) {
    this.o = o;
    var _a;
    this.grenzen = (_a = o.grenzen) != null ? _a : import_grenzen.GRENZEN;
    this.pruefer = displayPruefer(o.versionen);
  }
  sitzungen = /* @__PURE__ */ new Map();
  anmeldungen = /* @__PURE__ */ new Map();
  grenzen;
  pruefer;
  verbunden(id) {
    var _a;
    return ((_a = this.sitzungen.get(id)) == null ? void 0 : _a.verbindung.offen) === true;
  }
  kennung(hallo) {
    return hallo.display;
  }
  async pruefeZugang(id, zugang) {
    return (await this.lageFuer(id, zugang)).art;
  }
  async angemeldet(v, hallo) {
    const id = hallo.display;
    if (!this.darfAnmelden(id, Date.now())) {
      v.sendeFehler("zuviel");
      v.schliesse(import_kern.SCHLIESSCODE.zuviel, "zu viele Anmeldungen");
      return;
    }
    const lage = await this.lageFuer(id, hallo.zugang);
    if (lage.art === "beschaedigt") {
      v.sendeFehler("intern");
      v.schliesse(import_kern.SCHLIESSCODE.intern, "Objekt besch\xE4digt");
      return;
    }
    if (lage.art !== "ok") {
      v.sendeFehler("zugang");
      v.schliesse(import_kern.SCHLIESSCODE.zugang, "zugang");
      return;
    }
    const g = lage.daten.geraet;
    const neu = hallo.geraet;
    if (g.modell !== neu.modell || g.firmware !== neu.firmware || g.breite !== neu.breite || g.hoehe !== neu.hoehe) {
      await this.o.ablage.aendere(id, { geraet: neu });
    }
    await this.oeffne(v, id, hallo.v, hallo.max, neu);
  }
  // Die ID schlägt das Display vor; bestätigt hat sie der Admin. Ist sie schon gekoppelt, ersetzt die neue Kopplung
  // die alte, und eine bestehende Verbindung wird getrennt.
  async kopplungAnnehmen(anfrage) {
    if (!this.o.kopplung.abschliessen(anfrage)) {
      return void 0;
    }
    return this.koppleEin(anfrage.verbindung, anfrage.nachricht, anfrage.version);
  }
  // Code im Admin richtig eingegeben (Codekopplung.pruefe)
  async koppleMitCode(anfrage) {
    if (!anfrage.verbindung.offen) {
      return void 0;
    }
    return this.koppleEin(anfrage.verbindung, anfrage.nachricht, anfrage.nachricht.v);
  }
  async koppleEin(v, n, version) {
    const { display: id, geraet, max } = n;
    const zugang = (0, import_kodierung.neuerZugang)();
    const ersetzt = (await this.o.ablage.stand(id)).art !== "fehlt";
    await this.o.ablage.lege(id, { zugangHash: (0, import_kodierung.sha256)(zugang).toString("hex"), gekoppeltAm: Date.now(), geraet });
    this.o.log.info(`Display ${id} gekoppelt${ersetzt ? ", bisherige Kopplung ersetzt" : ""}`);
    if (v.offen) {
      v.sende({ t: "gekoppelt", display: id, zugang });
      await this.oeffne(v, id, version, max, geraet);
    }
    return id;
  }
  async entferne(id) {
    const sitzung = this.sitzungen.get(id);
    this.sitzungen.delete(id);
    sitzung == null ? void 0 : sitzung.verbindung.schliesse(import_kern.SCHLIESSCODE.entfernt, "entfernt");
    await this.o.ablage.entferne(id);
    this.o.log.info(`Display ${id} entfernt`);
  }
  // Objekt geändert oder gelöscht, etwa von Hand: Eine Verbindung bleibt nur, solange das Objekt stimmt.
  async objektGeaendert(id) {
    const sitzung = this.sitzungen.get(id);
    if (!sitzung) {
      return;
    }
    const stand = await this.o.ablage.stand(id);
    if (stand.art === "fehlt") {
      this.o.log.info(`Display ${id} entfernt, Verbindung beendet`);
      sitzung.verbindung.schliesse(import_kern.SCHLIESSCODE.entfernt, "entfernt");
    } else if (stand.art === "beschaedigt") {
      sitzung.verbindung.schliesse(import_kern.SCHLIESSCODE.intern, "Objekt besch\xE4digt");
    }
  }
  async oeffne(v, id, version, max, geraet) {
    var _a;
    const alt = this.sitzungen.get(id);
    if (alt && alt.verbindung !== v) {
      this.o.log.info(`Display ${id}: neue Verbindung ersetzt die bisherige`);
      alt.verbindung.schliesse(import_kern.SCHLIESSCODE.ersetzt, "ersetzt");
    }
    const sitzung = { verbindung: v, version, max };
    const ziel = { sende: (n) => v.sende(n), max, geraet };
    this.sitzungen.set(id, sitzung);
    v.beiTrennung(() => {
      var _a2;
      (_a2 = this.o.beobachter) == null ? void 0 : _a2.getrennt(id, ziel);
      if (this.sitzungen.get(id) === sitzung) {
        this.sitzungen.delete(id);
        void this.o.ablage.schreibe(id, { online: false }).catch(() => void 0);
      }
    });
    let ungueltig = 0;
    v.empfaenger = (text) => {
      var _a2;
      const gelesen = this.pruefer.lies(text, Date.now());
      if (gelesen.art === "nachricht" && NACH_ANMELDUNG.has(gelesen.nachricht.t)) {
        (_a2 = this.o.beobachter) == null ? void 0 : _a2.nachricht(id, gelesen.nachricht);
        return;
      }
      ungueltig++;
      const grund = gelesen.art === "ungueltig" ? gelesen.grund : "nach der Anmeldung nicht vorgesehen";
      this.o.log.debug(`Display ${id}: Nachricht ung\xFCltig (${grund})`);
      v.sendeFehler("ungueltig", { text: grund.slice(0, 200) });
      if (ungueltig >= this.grenzen.ungueltigeNachrichten) {
        v.schliesse(import_kern.SCHLIESSCODE.ungueltig, "ungueltig");
      }
    };
    v.sende({
      t: "willkommen",
      v: version,
      adapter: this.o.adapterId,
      zeit: Date.now(),
      zeitzone: this.o.zeitzone()
    });
    await this.o.ablage.schreibe(id, { online: true, adresse: v.herkunft.adresse, zuletzt: Date.now() });
    this.o.log.debug(`Display ${id} angemeldet von ${v.herkunft.adresse}`);
    if (v.offen) {
      (_a = this.o.beobachter) == null ? void 0 : _a.angemeldet(id, ziel);
    }
  }
  async lageFuer(id, zugang) {
    const stand = await this.o.ablage.stand(id);
    if (stand.art === "fehlt") {
      return { art: "unbekannt" };
    }
    if (stand.art === "beschaedigt") {
      return { art: "beschaedigt" };
    }
    return (0, import_kodierung.passtZuHash)(zugang, Buffer.from(stand.daten.zugangHash, "hex")) ? { art: "ok", daten: stand.daten } : { art: "falsch" };
  }
  // Eimer je Display: anmeldungenStoss sofort, danach eine je anmeldungAbstandMs
  darfAnmelden(id, jetzt) {
    const g = this.grenzen;
    const alt = this.anmeldungen.get(id);
    const marken = alt ? Math.min(g.anmeldungenStoss, alt.marken + (jetzt - alt.zeit) / g.anmeldungAbstandMs) : g.anmeldungenStoss;
    if (marken < 1) {
      this.anmeldungen.set(id, { marken, zeit: jetzt, gemeldet: true });
      if (!(alt == null ? void 0 : alt.gemeldet)) {
        this.o.log.warn(`Display ${id} meldet sich zu oft an, vorerst abgewiesen`);
      }
      return false;
    }
    this.anmeldungen.set(id, { marken: marken - 1, zeit: jetzt, gemeldet: false });
    return true;
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Dienst,
  NACH_ANMELDUNG,
  adapterPruefer,
  displayPruefer
});
//# sourceMappingURL=dienst.js.map
