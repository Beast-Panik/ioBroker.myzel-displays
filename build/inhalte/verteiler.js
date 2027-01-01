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
var verteiler_exports = {};
__export(verteiler_exports, {
  Verteiler: () => Verteiler,
  abfallInhalt: () => abfallInhalt
});
module.exports = __toCommonJS(verteiler_exports);
var import_abfall = require("../quellen/abfall");
var import_steuerung = require("../displays/steuerung");
var import_einstellungen = require("./einstellungen");
var import_format = require("./format");
var import_grundriss = require("./grundriss");
const TITEL = {
  messwerte: "Smart Home",
  text: "Text",
  schalter: "Schalter",
  licht: "Licht",
  thermostat: "Heizung",
  rollladen: "Rollladen",
  nachrichten: "Nachrichten",
  abfall: "Abfall",
  grundriss: "Grundriss",
  sprechen: "Sprechen"
};
const zahlAus = (val) => {
  const v = typeof val === "number" ? val : typeof val === "string" && val.trim() ? Number(val) : NaN;
  return Number.isFinite(v) ? v : null;
};
class Verteiler {
  constructor(o) {
    this.o = o;
  }
  displays = /* @__PURE__ */ new Map();
  // laufende Bluetooth-Suchen je Display: Abschluss und Frist
  suchen = /* @__PURE__ */ new Map();
  // laufende Bluetooth-Proben je Display
  proben = /* @__PURE__ */ new Map();
  zustaende = /* @__PURE__ */ new Map();
  infos = /* @__PURE__ */ new Map();
  abonniert = /* @__PURE__ */ new Set();
  verbunden() {
    return [...this.displays.keys()];
  }
  async angemeldet(id, ziel) {
    const alt = this.displays.get(id);
    if (alt == null ? void 0 : alt.timer) {
      clearTimeout(alt.timer);
    }
    const d = {
      ziel,
      e: await this.o.einstellungen(id),
      quellen: /* @__PURE__ */ new Map(),
      raeume: /* @__PURE__ */ new Map(),
      gesendet: /* @__PURE__ */ new Map(),
      offen: /* @__PURE__ */ new Set(),
      befehle: /* @__PURE__ */ new Map(),
      nummer: 0
    };
    this.displays.set(id, d);
    await this.aufbau(id, d);
  }
  getrennt(id, ziel) {
    var _a;
    const d = this.displays.get(id);
    if ((d == null ? void 0 : d.ziel) !== ziel) {
      return;
    }
    if (d.timer) {
      clearTimeout(d.timer);
    }
    for (const fertig of d.befehle.values()) {
      fertig(false, "Display getrennt");
    }
    this.displays.delete(id);
    (_a = this.o.durchreiche) == null ? void 0 : _a.displayGetrennt(id);
    void this.abosAbgleichen();
  }
  async einstellungenGeaendert(id) {
    const d = this.displays.get(id);
    if (!d) {
      return;
    }
    const neu = await this.o.einstellungen(id);
    if (JSON.stringify(neu) === JSON.stringify(d.e)) {
      return;
    }
    d.e = neu;
    d.gesendet.clear();
    await this.aufbau(id, d);
  }
  // Neue Abrufergebnisse: alle Inhalte dieser Art neu rechnen
  quelleGeaendert(art) {
    for (const [id, d] of this.displays) {
      for (const [inhalt, q] of d.quellen) {
        if (q.art === art || art === "ticker" && q.art === "nachrichten") {
          this.vormerken(id, d, inhalt);
        }
      }
    }
  }
  zustandGeaendert(dp, zustand) {
    for (const [id, d] of this.displays) {
      if (d.e.anzeige.zeitplan && d.e.anzeige.weckDp === dp && (0, import_format.alsJaNein)(zustand == null ? void 0 : zustand.val) === true) {
        void this.befehl(id, { wecken: true });
      }
    }
    if (!this.zustaende.has(dp)) {
      return;
    }
    this.zustaende.set(dp, zustand);
    for (const [id, d] of this.displays) {
      for (const [inhalt, q] of d.quellen) {
        if ((0, import_einstellungen.datenpunkteVon)(q).includes(dp)) {
          this.vormerken(id, d, inhalt);
          for (const [raum, r] of d.raeume) {
            if (r.geraete.includes(inhalt)) {
              this.vormerken(id, d, raum);
            }
          }
        }
      }
    }
  }
  // Objekt eines Datenpunkts geändert (Einheit, Name, Schreibrecht)
  objektGeaendert(dp) {
    if (this.infos.delete(dp)) {
      this.zustandGeaendert(dp, this.zustaende.get(dp));
    }
  }
  // Gerät umbenannt (Bluetooth-Sensor): alle seine Datenpunkte neu beschreiben, praefix etwa „myzel-displays.0.ble.<mac>.“
  geraetGeaendert(praefix) {
    for (const dp of [...this.infos.keys()]) {
      if (dp.startsWith(praefix)) {
        this.objektGeaendert(dp);
      }
    }
  }
  tafelnInBenutzung() {
    const q = this.o.quellen();
    const ids = /* @__PURE__ */ new Set();
    for (const d of this.displays.values()) {
      for (const quelle of d.quellen.values()) {
        if (quelle.art === "tafel") {
          const id = this.tafelId(quelle.tafel, q);
          if (id) {
            ids.add(id);
          }
        }
      }
    }
    return [...ids];
  }
  // Anzeigeeinstellungen eines verbundenen Displays
  anzeige(id) {
    var _a;
    return (_a = this.displays.get(id)) == null ? void 0 : _a.e.anzeige;
  }
  // verbundenes Gerät ohne Bildschirm
  sprechgeraet(id) {
    var _a, _b;
    return (0, import_steuerung.istSprechgeraet)((_b = (_a = this.displays.get(id)) == null ? void 0 : _a.ziel.geraet.modell) != null ? _b : "");
  }
  verbundene() {
    return [...this.displays.keys()];
  }
  // Nachricht ohne Quittung an ein verbundenes Display
  sende(id, nachricht) {
    const d = this.displays.get(id);
    d == null ? void 0 : d.ziel.sende(nachricht);
    return d !== void 0;
  }
  // Befehl an ein verbundenes Display; mit Rückmeldung, sobald es quittiert (höchstens 10 s)
  befehl(id, b) {
    const d = this.displays.get(id);
    if (!d) {
      return Promise.resolve({ ok: false, text: "Display nicht verbunden" });
    }
    const n = ++d.nummer;
    return new Promise((resolve) => {
      const frist = setTimeout(() => {
        d.befehle.delete(n);
        resolve({ ok: false, text: "keine Antwort" });
      }, 1e4);
      d.befehle.set(n, (ok, text) => {
        clearTimeout(frist);
        d.befehle.delete(n);
        resolve({ ok, text });
      });
      d.ziel.sende({ t: "befehl", n, ...b });
    });
  }
  // Bluetooth-Sensoren in der Nähe des Displays suchen (Display-Manager); nur mit eingeschaltetem Proxy
  async bleSuche(id, sek) {
    var _a;
    const d = this.displays.get(id);
    if (!d) {
      return { ok: false, text: "Display nicht verbunden" };
    }
    if (!d.e.anzeige.ble) {
      return { ok: false, text: "Bluetooth-Proxy ist aus" };
    }
    if (this.suchen.has(id)) {
      return { ok: false, text: "Suche l\xE4uft schon" };
    }
    const ergebnis = new Promise((fertig) => {
      const frist = setTimeout(() => fertig(void 0), (sek + 20) * 1e3);
      this.suchen.set(id, { fertig, frist });
    });
    try {
      const r = await this.befehl(id, { bleSuche: sek });
      if (!r.ok) {
        return { ok: false, text: r.text };
      }
      const geraete = await ergebnis;
      return geraete ? { ok: true, geraete } : { ok: false, text: "keine Antwort (die Suche braucht Tab5-Firmware 0.10.13 oder neuer)" };
    } finally {
      clearTimeout((_a = this.suchen.get(id)) == null ? void 0 : _a.frist);
      this.suchen.delete(id);
    }
  }
  // Bluetooth-Probe (KONZEPT-DISPLAYS.md 15.2): ein Ablauf als GATT-Client, nur mit eingeschaltetem Proxy. Das Display
  // bricht nach 30 s ab; die Frist hier deckt dazu langsame GATT-Abfragen und das Trennen.
  async bleProbe(id, auftrag) {
    var _a;
    const d = this.displays.get(id);
    if (!d) {
      return { ok: false, text: "Display nicht verbunden" };
    }
    if (!d.e.anzeige.ble) {
      return { ok: false, text: "Bluetooth-Proxy ist aus" };
    }
    if (!d.e.anzeige.bleDurchreiche) {
      return { ok: false, text: "Bluetooth-Durchreiche ist an diesem Display aus" };
    }
    if (this.proben.has(id)) {
      return { ok: false, text: "Bluetooth-Probe l\xE4uft schon" };
    }
    const ergebnis = new Promise((fertig) => {
      const frist = setTimeout(() => fertig(void 0), 9e4);
      this.proben.set(id, { fertig, frist });
    });
    try {
      const r = await this.befehl(id, { bleProbe: auftrag });
      if (!r.ok) {
        return { ok: false, text: r.text };
      }
      const e = await ergebnis;
      return e ? { ok: e.ok, text: e.text, ergebnis: e } : { ok: false, text: "keine Antwort" };
    } finally {
      clearTimeout((_a = this.proben.get(id)) == null ? void 0 : _a.frist);
      this.proben.delete(id);
    }
  }
  nachricht(id, n) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n;
    const d = this.displays.get(id);
    if (!d) {
      return;
    }
    switch (n.t) {
      case "ereignis":
        void this.ereignis(id, d, n);
        break;
      case "messwerte":
        this.o.messwerte(id, n.werte);
        break;
      case "quittung":
        (_a = d.befehle.get(n.n)) == null ? void 0 : _a(n.ok, n.text);
        break;
      case "hole":
      case "update":
        (_c = (_b = this.o).update) == null ? void 0 : _c.call(_b, id, n, d.ziel);
        break;
      case "ble":
        if (d.e.anzeige.ble) {
          (_e = (_d = this.o).ble) == null ? void 0 : _e.call(_d, id, n.geraete);
        }
        break;
      case "sperre":
        (_g = (_f = this.o).sperre) == null ? void 0 : _g.call(_f, id, n);
        break;
      case "abwesend":
        (_i = (_h = this.o).abwesend) == null ? void 0 : _i.call(_h, id, n);
        break;
      case "sprechStart":
      case "sprechTon":
      case "sprechEnde":
        (_k = (_j = this.o).sprechen) == null ? void 0 : _k.call(_j, id, n);
        break;
      case "bleSuche":
        (_l = this.suchen.get(id)) == null ? void 0 : _l.fertig(n.geraete);
        break;
      case "bleProbe": {
        const { t: _t, ...e } = n;
        (_m = this.proben.get(id)) == null ? void 0 : _m.fertig(e);
        break;
      }
      case "bleGeraete":
      case "bleVerbunden":
      case "bleGesendet":
      case "bleEmpfang":
      case "bleGetrennt":
        (_n = this.o.durchreiche) == null ? void 0 : _n.nachricht(id, n);
        break;
    }
  }
  beende() {
    for (const d of this.displays.values()) {
      if (d.timer) {
        clearTimeout(d.timer);
      }
    }
    this.displays.clear();
    for (const s of this.suchen.values()) {
      clearTimeout(s.frist);
      s.fertig(void 0);
    }
    this.suchen.clear();
    for (const p of this.proben.values()) {
      clearTimeout(p.frist);
      p.fertig(void 0);
    }
    this.proben.clear();
  }
  async aufbau(id, d) {
    var _a;
    if ((0, import_steuerung.istSprechgeraet)(d.ziel.geraet.modell)) {
      return;
    }
    const e = d.e;
    const raster = (_a = d.ziel.geraet.raster) != null ? _a : import_einstellungen.RASTER_VORGABE;
    d.quellen.clear();
    d.raeume.clear();
    const start = e.start.map((q, i) => {
      if (q.art === "leer") {
        return null;
      }
      d.quellen.set(`p${i}`, q);
      return `p${i}`;
    });
    const seiten = [];
    e.kacheln.forEach((k0, i) => {
      const k = k0.quelle.art === "sprechen" ? { ...k0, x: 1, y: 1, b: raster.spalten, h: raster.zeilen } : k0;
      if (k.quelle.art === "leer" || k.x > raster.spalten || k.y > raster.zeilen) {
        return;
      }
      while (seiten.length < k.seite) {
        seiten.push({ titel: e.seitentitel[seiten.length] || `Seite ${seiten.length + 2}`, kacheln: [] });
      }
      d.quellen.set(`k${i}`, k.quelle);
      seiten[k.seite - 1].kacheln.push({
        x: k.x - 1,
        y: k.y - 1,
        b: Math.min(k.b, raster.spalten - k.x + 1),
        h: Math.min(k.h, raster.zeilen - k.y + 1),
        inhalt: `k${i}`
      });
    });
    if ([...d.quellen.values()].some((q) => q.art === "grundriss")) {
      this.raeumeAnlegen(d);
    }
    const a = e.anzeige;
    const stand = {
      t: "stand",
      start,
      ticker: null,
      // keine Laufschrift mehr (seit 0.1.17); das Feld bleibt für das Protokoll
      seiten: seiten.filter((s) => s.kacheln.length > 0),
      anzeige: {
        helligkeit: a.helligkeit,
        akkuDimmen: a.akkuDimmen,
        akkuHelligkeit: a.akkuHelligkeit,
        zeitplan: (0, import_einstellungen.wochenplan)(a),
        wachSek: a.wachSek,
        startNachSek: a.startNachSek,
        sensoren: {
          bewegungWeckt: a.bewegungWeckt,
          geraeusch: a.geraeusch,
          ble: a.ble,
          bleDurchreiche: a.ble && a.bleDurchreiche
        }
      }
    };
    d.ziel.sende(stand);
    await this.abosAbgleichen();
    d.offen = /* @__PURE__ */ new Set([...d.quellen.keys(), ...d.raeume.keys()]);
    await this.senden(id, d);
  }
  raeumeAnlegen(d) {
    var _a;
    const g = this.o.grundriss;
    (_a = g == null ? void 0 : g.plan) == null ? void 0 : _a.raeume.forEach((r, i) => {
      const geraete = g.geraete.filter((x) => x.raum === r.id).map((x, j) => {
        const id = (0, import_grundriss.geraetId)(i, j);
        d.quellen.set(id, x.quelle);
        return id;
      });
      d.raeume.set((0, import_grundriss.raumId)(i), { name: r.name, geraete });
    });
  }
  vormerken(id, d, inhalt) {
    var _a;
    d.offen.add(inhalt);
    if (!d.timer) {
      d.timer = setTimeout(() => {
        d.timer = void 0;
        void this.senden(id, d);
      }, (_a = this.o.verzoegerungMs) != null ? _a : 200);
    }
  }
  async senden(id, d) {
    const offen = [...d.offen];
    d.offen.clear();
    let paket = {};
    let groesse = 0;
    const grenze = d.ziel.max - 512;
    const raus = () => {
      if (Object.keys(paket).length > 0 && this.displays.get(id) === d) {
        d.ziel.sende({ t: "aenderung", inhalte: paket });
      }
      paket = {};
      groesse = 0;
    };
    for (const inhaltId of offen) {
      const q = d.quellen.get(inhaltId);
      const raum = d.raeume.get(inhaltId);
      const inhalt = raum ? await this.rechneRaum(d, raum) : q ? await this.rechne(q) : null;
      const text = JSON.stringify(inhalt);
      if (d.gesendet.get(inhaltId) === text) {
        continue;
      }
      const laenge = Buffer.byteLength(text) + inhaltId.length + 8;
      if (laenge > grenze) {
        this.o.log.warn(
          `Display ${id}: Inhalt ${inhaltId} ist zu gro\xDF (${laenge} Byte) und wird nicht gesendet`
        );
        continue;
      }
      if (groesse + laenge > grenze || Object.keys(paket).length >= 64) {
        raus();
      }
      d.gesendet.set(inhaltId, text);
      paket[inhaltId] = inhalt;
      groesse += laenge;
    }
    raus();
  }
  tafelId(tafel, q) {
    var _a;
    const nr = /^#(\d+)$/.exec(tafel);
    return nr ? (_a = q.katalog[Number(nr[1]) - 1]) == null ? void 0 : _a.id : tafel || void 0;
  }
  async zustand(dp) {
    if (!dp) {
      return void 0;
    }
    if (!this.zustaende.has(dp)) {
      this.zustaende.set(dp, await this.o.daten.lies(dp).catch(() => void 0));
    }
    return this.zustaende.get(dp);
  }
  async info(dp) {
    if (!dp) {
      return void 0;
    }
    if (!this.infos.has(dp)) {
      this.infos.set(dp, await this.o.daten.info(dp).catch(() => void 0));
    }
    return this.infos.get(dp);
  }
  // Temperatur vom ersten Messwert, sonst vom Thermostat; Licht: an, sobald eines brennt; belegt und bewegung nach den
  // Präsenz- und Bewegungsmeldern des Raums
  async rechneRaum(d, raum) {
    var _a, _b, _c, _d;
    const oder = (a, b) => a || b ? true : b != null ? b : a;
    let mess;
    let ist;
    let licht = null;
    let belegt = null;
    let bewegung = null;
    for (const id of raum.geraete) {
      const q = d.quellen.get(id);
      if (!q) {
        continue;
      }
      if (q.art === "licht") {
        const an = (0, import_format.alsJaNein)((_a = await this.zustand(q.dp)) == null ? void 0 : _a.val);
        licht = oder(licht, an);
      } else if (q.art === "messwerte") {
        const z = q.zeilen[0];
        for (const dp of [z.dp, z.dp2]) {
          if ((0, import_grundriss.istPraesenz)(dp)) {
            belegt = oder(belegt, (0, import_format.alsJaNein)((_b = await this.zustand(dp)) == null ? void 0 : _b.val));
          } else if ((0, import_grundriss.istBewegung)(dp)) {
            bewegung = oder(bewegung, (0, import_format.alsJaNein)((_c = await this.zustand(dp)) == null ? void 0 : _c.val));
          }
        }
        if (mess || (0, import_grundriss.istPraesenz)(z.dp) || (0, import_grundriss.istBewegung)(z.dp)) {
          continue;
        }
        const [s, i, s2, i2] = [
          await this.zustand(z.dp),
          await this.info(z.dp),
          await this.zustand(z.dp2),
          await this.info(z.dp2)
        ];
        mess = {
          wert: i ? (0, import_format.formatiere)(s == null ? void 0 : s.val, i, 16) : "\u2013",
          ...i2 ? { zusatz: (0, import_format.formatiere)(s2 == null ? void 0 : s2.val, i2, 16) } : {}
        };
      } else if (q.art === "thermostat" && q.dp && ist === void 0) {
        const i = await this.info(q.dp);
        ist = i ? (0, import_format.formatiere)((_d = await this.zustand(q.dp)) == null ? void 0 : _d.val, i, 16) : void 0;
      }
    }
    return {
      art: "raum",
      titel: raum.name,
      ...mess != null ? mess : ist === void 0 ? {} : { wert: ist },
      licht,
      belegt,
      bewegung,
      geraete: raum.geraete
    };
  }
  async rechne(q) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m;
    const quellen = this.o.quellen();
    switch (q.art) {
      case "leer":
        return null;
      case "wetter": {
        if (quellen.wetter) {
          return quellen.wetter;
        }
        return quellen.wetterFehler ? {
          art: "wetter",
          ort: (_b = (_a = quellen.ort) == null ? void 0 : _a.name) != null ? _b : "",
          temp: null,
          himmel: "unbekannt",
          tag: true,
          max: null,
          min: null,
          regen: null,
          stunden: [],
          zeit: Date.now(),
          fehler: quellen.wetterFehler.slice(0, 120)
        } : null;
      }
      case "tafel": {
        const leer = (fehler) => ({
          art: "tafel",
          name: q.titel,
          halt: "",
          fehler,
          abfahrten: []
        });
        if (!quellen.livehub) {
          return leer("Livehub nicht eingerichtet");
        }
        const id = this.tafelId(q.tafel, quellen);
        if (!id) {
          return quellen.katalog.length > 0 || q.tafel ? leer("Tafel nicht gefunden") : null;
        }
        const t = quellen.tafeln.get(id);
        if (!t) {
          return null;
        }
        if (!("art" in t)) {
          return leer(t.fehler.slice(0, 120));
        }
        return q.titel ? { ...t, name: q.titel } : t;
      }
      case "sonne":
        return quellen.ort ? {
          art: "sonne",
          ...q.titel ? { titel: q.titel } : {},
          lat: quellen.ort.lat,
          lon: quellen.ort.lon,
          ...q.tafel === "kurve" || q.tafel === "ring" ? { ansicht: q.tafel } : {}
        } : null;
      case "mond":
        return quellen.ort ? {
          art: "mond",
          ...q.titel ? { titel: q.titel } : {},
          lat: quellen.ort.lat,
          lon: quellen.ort.lon,
          ansicht: (_c = import_einstellungen.MOND_ANSICHTEN.find((a) => a === q.tafel)) != null ? _c : "phase"
        } : null;
      case "radio":
        return { art: "radio", sender: quellen.sender.slice(0, 10) };
      case "messwerte": {
        const zeilen = [];
        for (const z of q.zeilen) {
          if (!z.dp) {
            continue;
          }
          const [s, i, s2, i2, er] = await Promise.all([
            this.zustand(z.dp),
            this.info(z.dp),
            this.zustand(z.dp2),
            this.info(z.dp2),
            this.zustand(z.erreichbar)
          ]);
          zeilen.push({
            name: (z.name || (i == null ? void 0 : i.geraet) || (i == null ? void 0 : i.name) || z.dp).slice(0, 40),
            wert: i ? (0, import_format.formatiere)(s == null ? void 0 : s.val, i) : "fehlt",
            ...z.dp2 ? { zusatz: i2 ? (0, import_format.formatiere)(s2 == null ? void 0 : s2.val, i2) : "fehlt" } : {},
            erreichbar: z.erreichbar ? (0, import_format.alsJaNein)(er == null ? void 0 : er.val) : null,
            zeit: (_d = s == null ? void 0 : s.ts) != null ? _d : null
          });
        }
        return { art: "messwerte", titel: (q.titel || TITEL.messwerte).slice(0, 40), zeilen };
      }
      case "text": {
        const [s, i, s2, i2] = await Promise.all([
          this.zustand(q.dp),
          this.info(q.dp),
          this.zustand(q.dp2),
          this.info(q.dp2)
        ]);
        return {
          art: "text",
          titel: (q.titel || (i == null ? void 0 : i.name) || TITEL.text).slice(0, 40),
          wert: q.dp ? i ? (0, import_format.formatiere)(s == null ? void 0 : s.val, i, 200) : "Datenpunkt fehlt" : "",
          ...q.dp2 ? { info: i2 ? (0, import_format.formatiere)(s2 == null ? void 0 : s2.val, i2, 120) : "Datenpunkt fehlt" } : {}
        };
      }
      case "schalter": {
        const [s, i] = await Promise.all([this.zustand(q.dp), this.info(q.dp)]);
        return {
          art: "schalter",
          titel: (q.titel || (i == null ? void 0 : i.name) || TITEL.schalter).slice(0, 40),
          an: (0, import_format.alsJaNein)(s == null ? void 0 : s.val),
          schreibbar: (_e = i == null ? void 0 : i.schreibbar) != null ? _e : false,
          ...i ? {} : { info: "Datenpunkt fehlt" }
        };
      }
      case "licht": {
        const [s, i, s2, i2, s3, i3, s4, i4] = await Promise.all([
          this.zustand(q.dp),
          this.info(q.dp),
          this.zustand(q.dp2),
          this.info(q.dp2),
          this.zustand(q.dp3),
          this.info(q.dp3),
          this.zustand(q.dp4),
          this.info(q.dp4)
        ]);
        const weiss = q.dp3 ? (0, import_format.weissAus)(s3 == null ? void 0 : s3.val, i3) : null;
        return {
          art: "licht",
          titel: (q.titel || (i == null ? void 0 : i.name) || TITEL.licht).slice(0, 40),
          an: (0, import_format.alsJaNein)(s == null ? void 0 : s.val),
          hell: q.dp2 ? (0, import_format.aufProzent)(s2 == null ? void 0 : s2.val, i2) : null,
          ...q.dp3 ? { weiss: (_f = weiss == null ? void 0 : weiss.weiss) != null ? _f : null, kelvin: (_g = weiss == null ? void 0 : weiss.kelvin) != null ? _g : null } : {},
          ...q.dp4 ? { farbe: (0, import_format.farbeAus)(s4 == null ? void 0 : s4.val, i4) } : {},
          schreibbar: (_h = i == null ? void 0 : i.schreibbar) != null ? _h : false
        };
      }
      case "thermostat": {
        const [s, i, s2, i2] = await Promise.all([
          this.zustand(q.dp),
          this.info(q.dp),
          this.zustand(q.dp2),
          this.info(q.dp2)
        ]);
        const min = (_i = i2 == null ? void 0 : i2.min) != null ? _i : 5;
        const max = (i2 == null ? void 0 : i2.max) !== void 0 && i2.max > min ? i2.max : Math.max(min + 1, 30);
        return {
          art: "thermostat",
          titel: (q.titel || (i2 == null ? void 0 : i2.name) || (i == null ? void 0 : i.name) || TITEL.thermostat).slice(0, 40),
          ist: q.dp ? zahlAus(s == null ? void 0 : s.val) : null,
          soll: q.dp2 ? zahlAus(s2 == null ? void 0 : s2.val) : null,
          min,
          max: Math.min(max, min + 100),
          schritt: max - min > 40 ? 1 : 0.5,
          einheit: ((i2 == null ? void 0 : i2.einheit) || (i == null ? void 0 : i.einheit) || "\xB0C").slice(0, 8),
          schreibbar: !!q.dp2 && ((_j = i2 == null ? void 0 : i2.schreibbar) != null ? _j : false),
          ...q.tafel === "regler" ? { regler: true } : {}
        };
      }
      case "rollladen": {
        const [s, i, i2] = await Promise.all([this.zustand(q.dp), this.info(q.dp), this.info(q.dp2)]);
        return {
          art: "rollladen",
          titel: (q.titel || (i == null ? void 0 : i.name) || TITEL.rollladen).slice(0, 40),
          position: q.dp ? (0, import_format.aufProzent)(s == null ? void 0 : s.val, i) : null,
          stopp: !!q.dp2 && ((_k = i2 == null ? void 0 : i2.schreibbar) != null ? _k : false),
          schreibbar: (_l = i == null ? void 0 : i.schreibbar) != null ? _l : false
        };
      }
      case "sprechen":
      case "grundriss": {
        const g = this.o.grundriss;
        return (g == null ? void 0 : g.plan) ? (0, import_grundriss.grundrissInhalt)(g.plan, q) : {
          art: q.art,
          titel: (q.titel || TITEL[q.art]).slice(0, 40),
          breite: 100,
          hoehe: 100,
          aussen: [],
          raeume: [],
          tueren: [],
          fenster: [],
          fehler: ((_m = g == null ? void 0 : g.fehler) != null ? _m : "Kein Grundriss in den Einstellungen").slice(0, 120)
        };
      }
      case "abfall":
        return abfallInhalt(q, this.o.quellen());
      case "nachrichten": {
        const n = this.o.quellen();
        const meldungen = q.tafel ? n.ticker.filter((m) => m.quelle === q.tafel) : n.ticker;
        const fehler = n.tickerFehler && n.ticker.length === 0 ? n.tickerFehler : q.tafel && meldungen.length === 0 ? `Keine Meldungen von ${q.tafel}` : "";
        return {
          art: "nachrichten",
          titel: (q.titel || q.tafel || TITEL.nachrichten).slice(0, 40),
          meldungen: meldungen.slice(0, 12),
          ...fehler ? { fehler: fehler.slice(0, 120) } : {}
        };
      }
    }
  }
  // Eingabe am Display: nur auf eigene Inhalte und deren beschreibbare Felder (Abschnitt 10)
  async ereignis(id, d, n) {
    var _a, _b;
    const antwort = (ok, text) => d.ziel.sende({ t: "quittung", n: n.n, ok, ...text ? { text } : {} });
    const q = d.quellen.get(n.inhalt);
    const ziel = q ? this.ziel(q, n.setze) : void 0;
    if (!q || ziel === void 0) {
      antwort(
        false,
        q && ["schalter", "licht", "thermostat", "rollladen"].includes(q.art) ? "Feld nicht beschreibbar" : "nicht steuerbar"
      );
      return;
    }
    (_b = (_a = this.o).ereignis) == null ? void 0 : _b.call(_a, id, n.inhalt, n.setze);
    try {
      const i = await this.info(ziel.dp);
      if (!(i == null ? void 0 : i.schreibbar)) {
        antwort(false, "nur lesbar");
        return;
      }
      await this.o.daten.schreibe(ziel.dp, ziel.wert(i));
      antwort(true);
    } catch (e) {
      this.o.log.warn(`Display ${id}: ${n.inhalt} nicht geschrieben: ${e.message}`);
      antwort(false, "Schreiben fehlgeschlagen");
    }
  }
  // Welcher Datenpunkt ein Feld vom Display aufnimmt und wie der Wert umgerechnet wird
  ziel(q, z) {
    const an = q.art === "schalter" || q.art === "licht";
    if (z.an !== void 0 && an && q.dp) {
      const wert = z.an;
      return { dp: q.dp, wert: (i) => i.typ === "number" ? Number(wert) : wert };
    }
    if (q.art === "licht") {
      if (z.hell !== void 0 && q.dp2) {
        const p = z.hell;
        return { dp: q.dp2, wert: (i) => (0, import_format.ausProzent)(p, i) };
      }
      if (z.weiss !== void 0 && q.dp3) {
        const w = z.weiss;
        return { dp: q.dp3, wert: (i) => (0, import_format.weissZu)(w, i) };
      }
      if (z.farbe !== void 0 && q.dp4) {
        const f = z.farbe;
        return { dp: q.dp4, wert: (i) => (0, import_format.farbeZu)(f, i) };
      }
    }
    if (q.art === "thermostat" && z.soll !== void 0 && q.dp2) {
      const soll = z.soll;
      return {
        dp: q.dp2,
        wert: (i) => {
          var _a, _b;
          const v = Math.max((_a = i.min) != null ? _a : -50, Math.min((_b = i.max) != null ? _b : 100, soll));
          return i.typ === "string" ? String(v) : v;
        }
      };
    }
    if (q.art === "rollladen") {
      if (z.position !== void 0 && q.dp) {
        const p = z.position;
        return { dp: q.dp, wert: (i) => (0, import_format.ausProzent)(p, i) };
      }
      if (z.stopp && q.dp2) {
        return { dp: q.dp2, wert: (i) => i.typ === "number" ? 1 : true };
      }
    }
    return void 0;
  }
  async abosAbgleichen() {
    const noetig = /* @__PURE__ */ new Set();
    for (const d of this.displays.values()) {
      for (const q of d.quellen.values()) {
        for (const dp of (0, import_einstellungen.datenpunkteVon)(q)) {
          noetig.add(dp);
        }
      }
      if (d.e.anzeige.zeitplan && d.e.anzeige.weckDp) {
        noetig.add(d.e.anzeige.weckDp);
      }
    }
    const neu = [...noetig].filter((dp) => !this.abonniert.has(dp));
    const weg = [...this.abonniert].filter((dp) => !noetig.has(dp));
    this.abonniert = noetig;
    for (const dp of weg) {
      this.zustaende.delete(dp);
      this.infos.delete(dp);
    }
    if (neu.length > 0) {
      for (const dp of neu) {
        this.zustaende.delete(dp);
      }
      await this.o.daten.abonniere(neu).catch(() => void 0);
    }
    if (weg.length > 0) {
      await this.o.daten.kuendige(weg).catch(() => void 0);
    }
  }
}
function abfallInhalt(q, stand) {
  var _a;
  const a = stand.abfall;
  const alle = !q.tafel;
  const tonnen = ((_a = a == null ? void 0 : a.tonnen) != null ? _a : []).filter((t) => alle || t.kennung === q.tafel);
  const fehler = stand.abfallFehler && !a ? { fehler: stand.abfallFehler.slice(0, 120) } : {};
  if (!a) {
    return {
      art: "abfall",
      titel: (q.titel || "Abfall").slice(0, 40),
      tonnen: [],
      ...stand.abfallFehler ? fehler : { fehler: "Kalender wird geladen" }
    };
  }
  if (tonnen.length === 0) {
    return {
      art: "abfall",
      titel: (q.titel || "Abfall").slice(0, 40),
      tonnen: [],
      fehler: alle ? "Keine Tonnen" : "Tonne nicht mehr im Kalender"
    };
  }
  const zeilen = tonnen.map((t) => {
    const n = (0, import_abfall.naechsterTermin)(t, a.heute);
    return {
      name: t.name,
      farbe: t.farbe,
      tage: n ? Math.min(n.tage, 400) : null,
      ...n ? { datum: (0, import_abfall.datumKurz)(n.datum) } : {}
    };
  }).sort((x, y) => {
    var _a2, _b;
    return ((_a2 = x.tage) != null ? _a2 : 9999) - ((_b = y.tage) != null ? _b : 9999) || x.name.localeCompare(y.name);
  });
  return { art: "abfall", titel: (q.titel || (alle ? "Abfall" : tonnen[0].name)).slice(0, 40), tonnen: zeilen };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Verteiler,
  abfallInhalt
});
//# sourceMappingURL=verteiler.js.map
