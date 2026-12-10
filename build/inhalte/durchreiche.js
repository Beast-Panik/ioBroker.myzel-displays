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
var durchreiche_exports = {};
__export(durchreiche_exports, {
  Durchreiche: () => Durchreiche,
  FUND_GUELTIG_MS: () => FUND_GUELTIG_MS,
  SENDUNG_MAX: () => SENDUNG_MAX,
  b64urlLaenge: () => b64urlLaenge,
  instanzen: () => instanzen,
  namensanfaenge: () => namensanfaenge
});
module.exports = __toCommonJS(durchreiche_exports);
const FUND_GUELTIG_MS = 12e4;
const SENDUNG_MAX = 4096;
const FRISTEN = { sucheZusatzMs: 15e3, verbindenMs: 4e4, sendenMs: 3e4 };
const HALTEN_MAX = 64;
const UUID = /^([0-9a-fA-F]{4}|[0-9a-fA-F]{8}|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
const ASCII = /^[ -~]+$/;
const B64URL = /^[A-Za-z0-9_-]+$/;
function namensanfaenge(text) {
  return text.split(/[,;\n]/).map((s) => s.trim()).filter((s) => s.length > 0 && s.length <= 20 && ASCII.test(s)).slice(0, 4);
}
function instanzen(text) {
  return text.split(/[,;\s]+/).map((s) => s.trim().replace(/^system\.adapter\./, "")).filter((s) => /^[a-z0-9_-]+\.\d+$/.test(s));
}
function b64urlLaenge(s) {
  if (!B64URL.test(s) || s.length % 4 === 1) {
    return -1;
  }
  return Math.floor(s.length * 3 / 4);
}
function wahlAus(m) {
  const w = {};
  for (const f of ["dienst", "schreiben", "melden"]) {
    const v = m[f];
    if (v === void 0) {
      continue;
    }
    if (typeof v !== "string" || !UUID.test(v)) {
      return `${f} ist keine UUID`;
    }
    w[f] = v;
  }
  if ((w.schreiben || w.melden) && !w.dienst) {
    return "schreiben und melden nur zusammen mit dienst";
  }
  if (w.dienst && !w.schreiben) {
    return "zu dienst geh\xF6rt schreiben";
  }
  if (m.bevorzugt !== void 0) {
    if (!Array.isArray(m.bevorzugt) || m.bevorzugt.length > 4) {
      return "bevorzugt: h\xF6chstens 4 Eintr\xE4ge";
    }
    w.bevorzugt = [];
    for (const b of m.bevorzugt) {
      const e = b != null ? b : {};
      if (typeof e.dienst !== "string" || typeof e.merkmal !== "string" || !UUID.test(e.dienst) || !UUID.test(e.merkmal)) {
        return "bevorzugt: dienst und merkmal als UUID";
      }
      w.bevorzugt.push({ dienst: e.dienst, merkmal: e.merkmal });
    }
  }
  return w;
}
class Durchreiche {
  constructor(o) {
    this.o = o;
    this.fristen = { ...FRISTEN, ...o.fristen };
  }
  fristen;
  // Ergebnis einer Suche: Geräte, Fehlertext des Displays oder undefined (keine Antwort)
  suchen = /* @__PURE__ */ new Map();
  // letzte Suche je Display: Name → Zeit
  funde = /* @__PURE__ */ new Map();
  kanaele = /* @__PURE__ */ new Map();
  naechster = 1;
  // sendTo von einer anderen Instanz; von ist obj.from (system.adapter.needalabel.0)
  async anfrage(von, befehl, nachricht) {
    const instanz = von.replace(/^system\.adapter\./, "");
    const f = this.o.freigaben();
    if (!f.instanzen.includes(instanz)) {
      this.o.log.warn(
        `Bluetooth-Durchreiche: ${instanz} ist nicht freigegeben (Einstellungen, Reiter Bluetooth)`
      );
      return { ok: false, text: `${instanz} ist f\xFCr die Bluetooth-Durchreiche nicht freigegeben` };
    }
    const m = typeof nachricht === "object" && nachricht !== null ? nachricht : {};
    switch (befehl) {
      case "bleDisplays":
        return this.displays();
      case "bleGeraete":
        return this.geraete(m, f.namen);
      case "bleVerbinden":
        return this.verbinden(instanz, m, f.namen);
      case "bleSenden":
        return this.senden(instanz, m);
      case "bleTrennen":
        return this.trennen(instanz, m);
      default:
        return { ok: false, text: "unbekannter Befehl" };
    }
  }
  // Nachrichten des Displays zur Durchreiche
  nachricht(id, n) {
    var _a, _b, _c, _d;
    switch (n.t) {
      case "bleGeraete": {
        if (n.text) {
          (_a = this.suchen.get(id)) == null ? void 0 : _a.fertig(n.text);
          break;
        }
        const jetzt = Date.now();
        this.funde.set(id, new Map(n.geraete.map((g) => [g.name, jetzt])));
        (_b = this.suchen.get(id)) == null ? void 0 : _b.fertig(n.geraete);
        break;
      }
      case "bleVerbunden": {
        const k = this.kanaele.get(n.kanal);
        if ((k == null ? void 0 : k.display) === id) {
          const { t: _t, ...v } = n;
          (_c = k.verbunden) == null ? void 0 : _c.call(k, v);
        }
        break;
      }
      case "bleGesendet": {
        const k = this.kanaele.get(n.kanal);
        if ((k == null ? void 0 : k.display) === id && ((_d = k.sendung) == null ? void 0 : _d.nr) === n.nr) {
          const s = k.sendung;
          clearTimeout(s.frist);
          k.sendung = void 0;
          s.fertig({ ok: n.ok, text: n.text, bytes: n.bytes });
        }
        break;
      }
      case "bleEmpfang": {
        const k = this.kanaele.get(n.kanal);
        if ((k == null ? void 0 : k.display) === id) {
          this.meldeKanal(k, "bleEmpfang", { kanal: k.nr, daten: n.daten });
        }
        break;
      }
      case "bleGetrennt": {
        const k = this.kanaele.get(n.kanal);
        if ((k == null ? void 0 : k.display) === id) {
          this.schliesse(k, n.grund, n.bytes);
        }
        break;
      }
      default:
        break;
    }
  }
  // Das Display hat die Verbindung zum Adapter verloren: es trennt selbst, hier nur aufräumen
  displayGetrennt(id) {
    var _a, _b;
    (_a = this.suchen.get(id)) == null ? void 0 : _a.fertig(void 0);
    this.funde.delete(id);
    for (const k of [...this.kanaele.values()]) {
      if (k.display === id) {
        (_b = k.verbunden) == null ? void 0 : _b.call(k, void 0);
        this.schliesse(k, "Display getrennt");
      }
    }
  }
  beende() {
    var _a;
    for (const s of this.suchen.values()) {
      s.fertig(void 0);
    }
    for (const k of [...this.kanaele.values()]) {
      (_a = k.verbunden) == null ? void 0 : _a.call(k, void 0);
      this.schliesse(k, "Adapter beendet");
    }
  }
  pruefeDisplay(id) {
    if (typeof id !== "string" || !id) {
      return "display fehlt";
    }
    const a = this.o.anzeige(id);
    if (!a) {
      return "Display nicht verbunden";
    }
    if (!a.ble || !a.bleDurchreiche) {
      return "Bluetooth-Durchreiche ist an diesem Display aus";
    }
    return a;
  }
  displays() {
    const displays = this.o.verbunden().filter((id) => {
      const a = this.o.anzeige(id);
      return (a == null ? void 0 : a.ble) && a.bleDurchreiche;
    });
    return { ok: true, displays };
  }
  async geraete(m, namen) {
    const a = this.pruefeDisplay(m.display);
    if (typeof a === "string") {
      return { ok: false, text: a };
    }
    const id = m.display;
    if (namen.length === 0) {
      return { ok: false, text: "Keine Namensanf\xE4nge freigegeben (Einstellungen, Reiter Bluetooth)" };
    }
    if (this.suchen.has(id)) {
      return { ok: false, text: "Suche l\xE4uft schon" };
    }
    const sek = typeof m.sek === "number" && Number.isInteger(m.sek) ? Math.min(10, Math.max(2, m.sek)) : 5;
    let frist;
    const ergebnis = new Promise((fertig) => {
      frist = setTimeout(() => fertig(void 0), sek * 1e3 + this.fristen.sucheZusatzMs);
      this.suchen.set(id, { fertig });
    });
    try {
      const r = await this.o.befehl(id, { bleGeraete: { namen, sek } });
      if (!r.ok) {
        return { ok: false, text: r.text };
      }
      const geraete = await ergebnis;
      if (typeof geraete === "string") {
        return { ok: false, text: geraete };
      }
      return geraete ? { ok: true, geraete } : { ok: false, text: "keine Antwort" };
    } finally {
      clearTimeout(frist);
      this.suchen.delete(id);
    }
  }
  async verbinden(instanz, m, namen) {
    var _a, _b;
    const a = this.pruefeDisplay(m.display);
    if (typeof a === "string") {
      return { ok: false, text: a };
    }
    const id = m.display;
    const name = m.name;
    if (typeof name !== "string" || !name || name.length > 32 || !ASCII.test(name)) {
      return { ok: false, text: "name fehlt oder ist ung\xFCltig" };
    }
    if (!namen.some((n) => name.startsWith(n))) {
      return { ok: false, text: "Namensanfang nicht freigegeben" };
    }
    const zeit = (_a = this.funde.get(id)) == null ? void 0 : _a.get(name);
    if (zeit === void 0 || Date.now() - zeit > FUND_GUELTIG_MS) {
      return { ok: false, text: "Ger\xE4t nicht k\xFCrzlich gefunden, bitte neu suchen" };
    }
    const wahl = wahlAus(m);
    if (typeof wahl === "string") {
      return { ok: false, text: wahl };
    }
    const abstand = m.abstand_ms;
    if (abstand !== void 0 && (typeof abstand !== "number" || !Number.isInteger(abstand) || abstand < 0 || abstand > 50)) {
      return { ok: false, text: "abstand_ms: ganze Zahl von 0 bis 50" };
    }
    if ([...this.kanaele.values()].some((k2) => k2.display === id)) {
      return { ok: false, text: "An diesem Display besteht schon eine Verbindung" };
    }
    const k = { nr: this.naechster++, display: id, instanz, nummer: 0, halten: [] };
    this.kanaele.set(k.nr, k);
    let frist;
    const ergebnis = new Promise((fertig) => {
      frist = setTimeout(() => fertig(void 0), this.fristen.verbindenMs);
      k.verbunden = fertig;
    });
    try {
      const r = await this.o.befehl(id, {
        bleVerbinden: { kanal: k.nr, name, ...wahl, ...abstand ? { abstand_ms: abstand } : {} }
      });
      if (!r.ok) {
        this.kanaele.delete(k.nr);
        return { ok: false, text: r.text };
      }
      const v = await ergebnis;
      if (!(v == null ? void 0 : v.ok)) {
        this.kanaele.delete(k.nr);
        if (!v) {
          void this.o.befehl(id, { bleTrennen: { kanal: k.nr } });
        }
        return {
          ok: false,
          text: (_b = v == null ? void 0 : v.text) != null ? _b : "keine Antwort",
          ...(v == null ? void 0 : v.gefunden) ? { gefunden: v.gefunden } : {}
        };
      }
      this.o.log.info(`Bluetooth-Durchreiche: Kanal ${k.nr} f\xFCr ${instanz} \xFCber ${id} verbunden, MTU ${v.mtu}`);
      setImmediate(() => {
        var _a2;
        const h = (_a2 = k.halten) != null ? _a2 : [];
        k.halten = void 0;
        for (const m2 of h) {
          this.o.melde(k.instanz, m2.befehl, m2.nachricht);
        }
      });
      const { kanal: _k, ok: _ok, text: _text, ...rest } = v;
      return { ok: true, kanal: k.nr, ...rest };
    } finally {
      clearTimeout(frist);
      k.verbunden = void 0;
    }
  }
  kanalVon(instanz, m) {
    const k = typeof m.kanal === "number" ? this.kanaele.get(m.kanal) : void 0;
    if (!k || k.instanz !== instanz) {
      return "Kanal unbekannt";
    }
    if (k.verbunden) {
      return "Kanal verbindet noch";
    }
    return k;
  }
  async senden(instanz, m) {
    const k = this.kanalVon(instanz, m);
    if (typeof k === "string") {
      return { ok: false, text: k };
    }
    if (k.sendung) {
      return { ok: false, text: "Vorige Sendung l\xE4uft noch" };
    }
    const daten = m.daten;
    const laenge = typeof daten === "string" ? b64urlLaenge(daten) : -1;
    if (typeof daten !== "string" || laenge < 1 || laenge > SENDUNG_MAX) {
      return { ok: false, text: "daten: base64url ohne F\xFCllzeichen, 1 bis 4096 Bytes" };
    }
    const nr = ++k.nummer;
    const ergebnis = new Promise((fertig) => {
      const frist = setTimeout(() => {
        k.sendung = void 0;
        fertig({ ok: false, text: "keine Antwort" });
        void this.o.befehl(k.display, { bleTrennen: { kanal: k.nr } });
      }, this.fristen.sendenMs);
      k.sendung = { nr, fertig, frist };
    });
    const r = await this.o.befehl(k.display, { bleSenden: { kanal: k.nr, nr, daten } });
    const offen = k.sendung;
    if (!r.ok && (offen == null ? void 0 : offen.nr) === nr) {
      clearTimeout(offen.frist);
      k.sendung = void 0;
      return { ok: false, text: r.text };
    }
    return ergebnis;
  }
  async trennen(instanz, m) {
    const k = this.kanalVon(instanz, m);
    if (typeof k === "string") {
      return { ok: false, text: k };
    }
    const r = await this.o.befehl(k.display, { bleTrennen: { kanal: k.nr } });
    return r.ok ? { ok: true } : { ok: false, text: r.text };
  }
  schliesse(k, grund, bytes) {
    if (!this.kanaele.delete(k.nr)) {
      return;
    }
    if (k.sendung) {
      clearTimeout(k.sendung.frist);
      k.sendung.fertig({ ok: false, text: `getrennt: ${grund}` });
      k.sendung = void 0;
    }
    this.o.log.info(
      `Bluetooth-Durchreiche: Kanal ${k.nr} getrennt (${grund})${bytes !== void 0 ? `, ${bytes} Bytes gesendet` : ""}`
    );
    this.meldeKanal(k, "bleGetrennt", { kanal: k.nr, grund, ...bytes !== void 0 ? { bytes } : {} });
  }
  meldeKanal(k, befehl, nachricht) {
    if (!k.halten) {
      this.o.melde(k.instanz, befehl, nachricht);
    } else if (k.halten.length < HALTEN_MAX) {
      k.halten.push({ befehl, nachricht });
    }
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Durchreiche,
  FUND_GUELTIG_MS,
  SENDUNG_MAX,
  b64urlLaenge,
  instanzen,
  namensanfaenge
});
//# sourceMappingURL=durchreiche.js.map
