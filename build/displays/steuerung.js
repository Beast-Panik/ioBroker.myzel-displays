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
var steuerung_exports = {};
__export(steuerung_exports, {
  KANAELE: () => KANAELE,
  MESSWERTE: () => MESSWERTE,
  STEUERUNG: () => STEUERUNG,
  befehlAus: () => befehlAus,
  datenpunkteAus: () => datenpunkteAus,
  datenpunkteFuer: () => datenpunkteFuer,
  durchsageAus: () => durchsageAus,
  istSprechgeraet: () => istSprechgeraet,
  meldungAus: () => meldungAus,
  neustartText: () => neustartText
});
module.exports = __toCommonJS(steuerung_exports);
const n = (de, en) => ({ de, en });
const istSprechgeraet = (modell) => modell === "echo";
const KANAELE = {
  anzeige: n("Anzeige", "Display"),
  radio: n("Radio", "Radio"),
  messwerte: n("Messwerte", "Measurements"),
  ereignisse: n("Ereignisse", "Events"),
  update: n("Firmware-Update", "Firmware update")
};
const STEUERUNG = {
  "anzeige.helligkeit": {
    name: n("Helligkeit", "Brightness"),
    type: "number",
    role: "level.brightness",
    min: 0,
    max: 100,
    unit: "%",
    read: true,
    write: true
  },
  "anzeige.an": { name: n("Bildschirm an", "Screen on"), type: "boolean", role: "switch", read: true, write: true },
  "anzeige.seite": {
    name: n("Seite (0 = Startseite)", "Page (0 = home)"),
    type: "number",
    role: "level",
    min: 0,
    max: 8,
    read: true,
    write: true
  },
  "anzeige.meldung": {
    name: n("Meldung anzeigen (Text oder JSON mit titel, text, dauer)", "Show message"),
    type: "string",
    role: "text",
    read: true,
    write: true
  },
  "anzeige.neustart": {
    name: n("Neu starten", "Restart"),
    type: "boolean",
    role: "button",
    read: false,
    write: true
  },
  "radio.sender": {
    name: n("Sender (-1 = aus, 0 = erster)", "Station (-1 = off)"),
    type: "number",
    role: "level",
    min: -1,
    max: 9,
    read: true,
    write: true
  },
  "radio.lautstaerke": {
    name: n("Lautst\xE4rke", "Volume"),
    type: "number",
    role: "level.volume",
    min: 0,
    max: 100,
    unit: "%",
    read: true,
    write: true
  },
  "radio.titel": { name: n("Titel", "Title"), type: "string", role: "media.title", read: true, write: false },
  "radio.durchsage": {
    name: n(
      'Durchsage: Adresse einer MP3-Datei oder {"url": \u2026, "lautstaerke": 0\u2013100}',
      'Announcement: MP3 URL or {"url": \u2026, "lautstaerke": 0\u2013100}'
    ),
    type: "string",
    role: "text",
    read: true,
    write: true
  }
};
const MESSWERTE = {
  // nur Anzeige; geschaltet wird für alle Displays mit sperre.alle
  "anzeige.gesperrt": {
    name: n("Gesperrt (Sperrmodus)", "Locked (lock mode)"),
    type: "boolean",
    role: "indicator",
    read: true,
    write: false
  },
  "messwerte.rssi": {
    name: n("WLAN-Pegel", "WiFi signal"),
    type: "number",
    role: "value",
    unit: "dBm",
    read: true,
    write: false
  },
  "messwerte.akku": {
    name: n("Akku", "Battery"),
    type: "number",
    role: "value.battery",
    unit: "%",
    read: true,
    write: false
  },
  "messwerte.laden": { name: n("L\xE4dt", "Charging"), type: "boolean", role: "indicator", read: true, write: false },
  "messwerte.netzteil": {
    name: n("Am Netzteil", "External power"),
    type: "boolean",
    role: "indicator",
    read: true,
    write: false
  },
  "messwerte.spannung": {
    name: n("Spannung", "Voltage"),
    type: "number",
    role: "value.voltage",
    unit: "V",
    read: true,
    write: false
  },
  "messwerte.strom": {
    name: n("Strom", "Current"),
    type: "number",
    role: "value.current",
    unit: "mA",
    read: true,
    write: false
  },
  "messwerte.chiptemp": {
    name: n("Chiptemperatur (keine Raumtemperatur)", "Chip temperature"),
    type: "number",
    role: "value.temperature",
    unit: "\xB0C",
    read: true,
    write: false
  },
  "messwerte.laufzeit": {
    name: n("Laufzeit", "Uptime"),
    type: "number",
    role: "value",
    unit: "s",
    read: true,
    write: false
  },
  "messwerte.speicher": {
    name: n("Freier Speicher", "Free memory"),
    type: "number",
    role: "value",
    unit: "kB",
    read: true,
    write: false
  },
  "messwerte.bewegt": {
    name: n("Zuletzt bewegt oder angesto\xDFen", "Last moved"),
    type: "number",
    role: "date",
    read: true,
    write: false
  },
  "messwerte.lage": { name: n("Lage", "Orientation"), type: "string", role: "text", read: true, write: false },
  "messwerte.geraeusch": {
    name: n("Ger\xE4uschpegel (relativ)", "Noise level (relative)"),
    type: "number",
    role: "value",
    unit: "dB",
    read: true,
    write: false
  },
  "info.neustart": {
    name: n("Letzter Neustart", "Last restart"),
    type: "string",
    role: "text",
    read: true,
    write: false
  },
  "ereignisse.letztes": {
    name: n("Letzte Eingabe (JSON)", "Last input (JSON)"),
    type: "string",
    role: "json",
    read: true,
    write: false
  },
  "update.stand": { name: n("Stand", "State"), type: "string", role: "text", read: true, write: false },
  "update.fortschritt": {
    name: n("Fortschritt", "Progress"),
    type: "number",
    role: "value",
    unit: "%",
    read: true,
    write: false
  }
};
const SPRECHGERAET = [
  "anzeige.neustart",
  "messwerte.rssi",
  "messwerte.laufzeit",
  "messwerte.speicher",
  "info.neustart",
  "update.stand",
  "update.fortschritt"
];
function datenpunkteFuer(modell) {
  const alle = Object.entries({ ...STEUERUNG, ...MESSWERTE });
  if (!istSprechgeraet(modell)) {
    return { kanaele: Object.entries(KANAELE), punkte: alle };
  }
  const punkte = alle.filter(([name]) => SPRECHGERAET.includes(name));
  return {
    kanaele: Object.entries(KANAELE).filter(([k]) => punkte.some(([name]) => name.startsWith(`${k}.`))),
    punkte
  };
}
function befehlAus(name, val) {
  const zahl = typeof val === "number" ? val : typeof val === "string" && val.trim() !== "" ? Number(val) : NaN;
  const ganz = (min, max) => Number.isFinite(zahl) ? Math.max(min, Math.min(max, Math.round(zahl))) : void 0;
  switch (name) {
    case "anzeige.helligkeit": {
      const h = ganz(0, 100);
      return h === void 0 ? void 0 : { helligkeit: h };
    }
    case "anzeige.an":
      return { an: val === true || val === 1 || val === "true" };
    case "anzeige.seite": {
      const s = ganz(0, 8);
      return s === void 0 ? void 0 : { seite: s };
    }
    case "anzeige.neustart":
      return val ? { neustart: true } : void 0;
    case "radio.sender": {
      const s = ganz(-1, 9);
      return s === void 0 ? void 0 : { radio: { sender: s } };
    }
    case "radio.lautstaerke": {
      const l = ganz(0, 100);
      return l === void 0 ? void 0 : { radio: { lautstaerke: l } };
    }
    case "anzeige.meldung":
      return { meldung: meldungAus(val) };
    case "radio.durchsage": {
      const d = durchsageAus(val);
      return d ? { durchsage: d } : void 0;
    }
  }
  return void 0;
}
function durchsageAus(val) {
  const s = typeof val === "string" ? val.trim() : "";
  let url = s;
  let lautstaerke;
  if (s.startsWith("{")) {
    try {
      const o = JSON.parse(s);
      url = typeof o.url === "string" ? o.url.trim() : "";
      if (typeof o.lautstaerke === "number" && Number.isFinite(o.lautstaerke)) {
        lautstaerke = Math.max(0, Math.min(100, Math.round(o.lautstaerke)));
      }
    } catch {
      return void 0;
    }
  }
  if (!/^https?:\/\/[^\s"]+$/.test(url) || url.length > 300) {
    return void 0;
  }
  return { url, ...lautstaerke !== void 0 ? { lautstaerke } : {} };
}
function meldungAus(val) {
  const s = typeof val === "string" ? val.trim() : val === null || val === void 0 ? "" : String(val);
  if (!s) {
    return null;
  }
  if (s.startsWith("{")) {
    try {
      const o = JSON.parse(s);
      const text = typeof o.text === "string" ? o.text.slice(0, 500) : "";
      const titel = typeof o.titel === "string" ? o.titel.slice(0, 60) : "Meldung";
      const dauer = typeof o.dauer === "number" && o.dauer >= 1 ? Math.min(86400, Math.round(o.dauer)) : void 0;
      if (text) {
        return { titel, text, ...dauer ? { dauer } : {} };
      }
    } catch {
    }
  }
  return { titel: "Meldung", text: s.slice(0, 500) };
}
const NEUSTARTGRUND = {
  strom: "Strom eingeschaltet",
  usb: "\xFCber USB neu gestartet",
  absturz: "Absturz",
  watchdog: "hing, vom Watchdog neu gestartet",
  watchdogInterrupt: "hing, vom Interrupt-Watchdog neu gestartet",
  watchdogHardware: "hing, vom Hardware-Watchdog neu gestartet",
  unterspannung: "Unterspannung",
  spannungseinbruch: "Spannungseinbruch",
  blockiert: "Prozessor blockiert"
};
const UPDATE_TASK = "myzel-link";
function neustartText(s) {
  var _a;
  let text = (_a = NEUSTARTGRUND[s.grund]) != null ? _a : `Grund ${s.grund}`;
  let unerwartet = !["strom", "usb"].includes(s.grund);
  if (s.grund === "software" && !s.zweck && !s.task) {
    return { text: "durch Software, n\xE4here Angaben fehlen", unerwartet: false };
  }
  if (s.grund === "software") {
    const zweck = s.zweck || (s.task === UPDATE_TASK ? "Firmware-Update" : "");
    unerwartet = !zweck;
    text = zweck ? `gewollt: ${zweck}` : `vom System ausgel\xF6st (Task ${s.task})`;
  }
  if (unerwartet) {
    const teile = [];
    if (s.ende !== void 0) {
      teile.push(`nach ${s.ende} s Laufzeit`);
    }
    if (s.schleife !== void 0) {
      teile.push(`Hauptschleife zuletzt bei ${s.schleife} s`);
    }
    if (s.update !== void 0) {
      teile.push(`w\xE4hrend eines Updates bei ${s.update} %`);
    }
    if (s.frei !== void 0) {
      teile.push(`interner Speicher ${s.frei} KB frei${s.tief === void 0 ? "" : `, mindestens ${s.tief} KB`}`);
    }
    text = [text, ...teile].join(", ");
  }
  return { text, unerwartet };
}
function datenpunkteAus(w) {
  var _a;
  const d = {};
  const setze = (name, wert) => {
    if (wert !== void 0) {
      d[name] = wert;
    }
  };
  setze("messwerte.rssi", w.rssi);
  setze("messwerte.akku", w.akku);
  setze("messwerte.laden", w.laden);
  setze("messwerte.netzteil", w.netzteil);
  setze("messwerte.spannung", w.spannung);
  setze("messwerte.strom", w.strom);
  setze("messwerte.chiptemp", w.chiptemp);
  setze("messwerte.laufzeit", w.laufzeit);
  setze("messwerte.speicher", w.speicher);
  setze("messwerte.bewegt", w.bewegt ? w.bewegt * 1e3 : void 0);
  setze("messwerte.lage", w.lage);
  setze("messwerte.geraeusch", w.geraeusch);
  setze("info.neustart", w.neustart && neustartText(w.neustart).text);
  setze("anzeige.an", w.an);
  setze("anzeige.helligkeit", w.helligkeit);
  setze("anzeige.seite", w.seite);
  if (w.radio) {
    setze("radio.sender", w.radio.sender);
    setze("radio.lautstaerke", w.radio.lautstaerke);
    setze("radio.titel", (_a = w.radio.titel) != null ? _a : "");
  }
  return d;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  KANAELE,
  MESSWERTE,
  STEUERUNG,
  befehlAus,
  datenpunkteAus,
  datenpunkteFuer,
  durchsageAus,
  istSprechgeraet,
  meldungAus,
  neustartText
});
//# sourceMappingURL=steuerung.js.map
