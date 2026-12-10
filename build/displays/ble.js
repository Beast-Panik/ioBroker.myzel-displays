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
var ble_exports = {};
__export(ble_exports, {
  BLE_DATENPUNKTE: () => BLE_DATENPUNKTE,
  BLE_NAME_LAENGE: () => BLE_NAME_LAENGE,
  BleAblage: () => BleAblage,
  TYPNAME: () => TYPNAME,
  automatischerName: () => automatischerName,
  bleWerte: () => bleWerte,
  fundBeschreiben: () => fundBeschreiben,
  macAus: () => macAus,
  macText: () => macText
});
module.exports = __toCommonJS(ble_exports);
const n = (de, en) => ({ de, en });
const wert = (name, role, unit) => ({
  name,
  type: "number",
  role,
  ...unit ? { unit } : {},
  read: true,
  write: false
});
const BLE_DATENPUNKTE = {
  temperatur: wert(n("Temperatur", "Temperature"), "value.temperature", "\xB0C"),
  feuchte: wert(n("Luftfeuchte", "Humidity"), "value.humidity", "%"),
  batterie: wert(n("Batterie", "Battery"), "value.battery", "%"),
  spannung: wert(n("Batteriespannung", "Battery voltage"), "value.voltage", "V"),
  druck: wert(n("Luftdruck", "Pressure"), "value.pressure", "hPa"),
  helligkeit: wert(n("Helligkeit", "Illuminance"), "value.brightness", "lx"),
  co2: wert(n("CO2", "CO2"), "value.co2", "ppm"),
  bewegung: wert(n("Bewegung (1 = erkannt)", "Motion"), "sensor.motion"),
  oeffnung: wert(n("Fenster/T\xFCr (1 = offen)", "Window/door (1 = open)"), "sensor.window"),
  taste: wert(n("Taste (letztes Ereignis)", "Button (last event)"), "value")
};
const ALLGEMEIN = {
  rssi: wert(n("Empfangsst\xE4rke", "Signal"), "value", "dBm"),
  display: { name: n("Geh\xF6rt von", "Heard by"), type: "string", role: "text", read: true, write: false },
  zuletzt: { name: n("Zuletzt geh\xF6rt", "Last seen"), type: "number", role: "date", read: true, write: false }
};
function bleWerte(display, g, jetzt) {
  if (!/^[0-9a-f]{12}$/.test(g.mac)) {
    return void 0;
  }
  const d = { rssi: g.rssi, display, zuletzt: jetzt };
  for (const [k, v] of Object.entries(g.werte)) {
    if (k in BLE_DATENPUNKTE && typeof v === "number" && Number.isFinite(v)) {
      d[k] = v;
    }
  }
  return d;
}
const BLE_NAME_LAENGE = 40;
const TYPNAME = { pvvx: "pvvx/ATC", xiaomi: "Xiaomi", bthome: "BTHome" };
const automatischerName = (mac, typ, gesendet) => {
  var _a;
  return (gesendet == null ? void 0 : gesendet.slice(0, 32)) || `${(_a = TYPNAME[typ != null ? typ : ""]) != null ? _a : "Sensor"} ${mac}`;
};
function macAus(text) {
  if (typeof text !== "string") {
    return void 0;
  }
  const mac = text.trim().toLowerCase().replace(/[:\-\s]/g, "");
  return /^[0-9a-f]{12}$/.test(mac) ? mac : void 0;
}
const textAus = (name) => {
  var _a, _b;
  if (typeof name === "string") {
    return name;
  }
  if (typeof name === "object" && name !== null) {
    const n2 = name;
    const t = (_b = (_a = n2.de) != null ? _a : n2.en) != null ? _b : Object.values(n2)[0];
    return typeof t === "string" ? t : "";
  }
  return "";
};
class BleAblage {
  /** geaendert: Name eines Sensors hat sich geändert, die Displays bekommen ihn neu */
  constructor(adapter, geaendert = () => void 0) {
    this.adapter = adapter;
    this.geaendert = geaendert;
  }
  angelegt = /* @__PURE__ */ new Set();
  bekannt = /* @__PURE__ */ new Map();
  async melde(display, geraete) {
    const jetzt = Date.now();
    for (const g of geraete.slice(0, 32)) {
      const werte = bleWerte(display, g, jetzt);
      if (!werte) {
        continue;
      }
      await this.anlegen(g, Object.keys(werte));
      for (const [k, v] of Object.entries(werte)) {
        await this.adapter.setStateChangedAsync(`ble.${g.mac}.${k}`, v, true);
      }
    }
  }
  /** Eigener Name; leer = wieder der automatische. Legt den Sensor an, wenn ihn noch kein Display gehört hat. */
  async setzeName(mac, name, tabelle) {
    const eigen = name.trim().slice(0, BLE_NAME_LAENGE);
    const b = await this.lies(mac);
    const neu = eigen || automatischerName(mac, b == null ? void 0 : b.typ, b == null ? void 0 : b.gesendet);
    const native = { name: eigen, ...tabelle !== void 0 ? { tabelle } : {} };
    if (!b) {
      await this.ordner();
      await this.adapter.setObjectNotExistsAsync(`ble.${mac}`, {
        type: "device",
        common: { name: neu },
        native
      });
      this.angelegt.add(mac);
    } else {
      await this.adapter.extendObjectAsync(`ble.${mac}`, { common: { name: neu }, native });
    }
    const alt = b == null ? void 0 : b.name;
    this.bekannt.set(mac, { name: neu, eigen, typ: b == null ? void 0 : b.typ, gesendet: b == null ? void 0 : b.gesendet });
    if (alt !== neu) {
      this.geaendert(mac);
    }
    return neu;
  }
  /**
   * Tabelle aus den Instanzeinstellungen beim Start: Eine Zeile gilt nur, wenn sie seit dem letzten Mal geändert
   * wurde. So überschreibt die Tabelle keinen Namen, der danach im Suchergebnis vergeben wurde.
   */
  async tabelleUebernehmen(zeilen) {
    var _a;
    let gesetzt = 0;
    let ungueltig = 0;
    for (const z of zeilen.slice(0, 64)) {
      const mac = macAus(z == null ? void 0 : z.mac);
      const name = typeof (z == null ? void 0 : z.name) === "string" ? z.name.trim().slice(0, BLE_NAME_LAENGE) : "";
      if (!mac) {
        ungueltig += (z == null ? void 0 : z.mac) || name ? 1 : 0;
        continue;
      }
      const o = await this.adapter.getObjectAsync(`ble.${mac}`);
      const vorher = (_a = o == null ? void 0 : o.native) == null ? void 0 : _a.tabelle;
      if ((typeof vorher === "string" ? vorher : "") === name) {
        continue;
      }
      await this.setzeName(mac, name, name);
      gesetzt++;
    }
    return { gesetzt, ungueltig };
  }
  /** Alle Sensoren im Objektbaum, mit den Datenpunkten, die es zu ihnen gibt */
  async alle() {
    var _a, _b;
    const ns = this.adapter.namespace;
    const bereich = { startkey: `${ns}.ble.`, endkey: `${ns}.ble.\u9999` };
    const [geraete, zustaende] = await Promise.all([
      this.adapter.getObjectViewAsync("system", "device", bereich),
      this.adapter.getObjectViewAsync("system", "state", bereich)
    ]);
    const felder = /* @__PURE__ */ new Map();
    for (const r of zustaende.rows) {
      const [mac, feld] = r.id.slice(`${ns}.ble.`.length).split(".");
      if (mac && feld) {
        felder.set(mac, [...(_a = felder.get(mac)) != null ? _a : [], feld]);
      }
    }
    const liste = [];
    for (const r of geraete.rows) {
      const mac = r.id.slice(`${ns}.ble.`.length);
      if (!/^[0-9a-f]{12}$/.test(mac)) {
        continue;
      }
      const b = bekanntAus(mac, r.value);
      liste.push({ mac, ...b, felder: (_b = felder.get(mac)) != null ? _b : [] });
    }
    return liste.sort((a, c) => a.name.localeCompare(c.name, "de"));
  }
  /** Name, eigener Name (sonst leer) und der Name, der ohne eigenen gälte */
  async name(mac) {
    const b = await this.lies(mac);
    return b ? { name: b.name, eigen: b.eigen, automatisch: automatischerName(mac, b.typ, b.gesendet) } : void 0;
  }
  /** Letzte Werte, Display und Zeitpunkt, für die Tabelle in den Instanzeinstellungen */
  async zuletzt(mac) {
    const felder = ["temperatur", "feuchte", "batterie", "rssi", "display", "zuletzt"];
    const zustaende = await Promise.all(felder.map((f) => this.adapter.getStateAsync(`ble.${mac}.${f}`)));
    const werte = {};
    felder.forEach((f, i) => {
      var _a;
      const v = (_a = zustaende[i]) == null ? void 0 : _a.val;
      if (v !== void 0 && v !== null && v !== "") {
        werte[f] = v;
      }
    });
    return werte;
  }
  /** Objekt ble.<mac> wurde geändert, etwa im Objektbaum umbenannt */
  objektGeaendert(mac, obj) {
    var _a, _b, _c;
    const alt = (_a = this.bekannt.get(mac)) == null ? void 0 : _a.name;
    if (obj) {
      const b = bekanntAus(mac, obj);
      const neu = textAus((_b = obj.common) == null ? void 0 : _b.name).trim().slice(0, BLE_NAME_LAENGE);
      if (neu && neu !== b.eigen && neu !== automatischerName(mac, b.typ, b.gesendet) && neu !== alt) {
        b.eigen = neu;
        void this.adapter.extendObjectAsync(`ble.${mac}`, { native: { name: neu } }).catch(() => void 0);
      }
      this.bekannt.set(mac, b);
    } else {
      this.bekannt.delete(mac);
      this.angelegt.delete(mac);
    }
    if (alt !== ((_c = this.bekannt.get(mac)) == null ? void 0 : _c.name)) {
      this.geaendert(mac);
    }
  }
  async lies(mac) {
    if (!this.bekannt.has(mac)) {
      const o = await this.adapter.getObjectAsync(`ble.${mac}`);
      if (!o) {
        return void 0;
      }
      this.bekannt.set(mac, bekanntAus(mac, o));
    }
    return this.bekannt.get(mac);
  }
  async ordner() {
    if (!this.angelegt.has("ble")) {
      await this.adapter.setObjectNotExistsAsync("ble", {
        type: "folder",
        common: { name: n("Bluetooth-Sensoren (\xFCber Displays)", "Bluetooth sensors (via displays)") },
        native: {}
      });
      this.angelegt.add("ble");
    }
  }
  async anlegen(g, felder) {
    var _a, _b;
    await this.ordner();
    const gesendet = ((_a = g.name) == null ? void 0 : _a.slice(0, 32)) || void 0;
    const b = await this.lies(g.mac);
    if (!b) {
      const name = automatischerName(g.mac, g.typ, gesendet);
      await this.adapter.setObjectNotExistsAsync(`ble.${g.mac}`, {
        type: "device",
        common: { name },
        native: { typ: g.typ, ...gesendet ? { gesendet } : {} }
      });
      this.bekannt.set(g.mac, { name, eigen: "", typ: g.typ, gesendet });
      this.angelegt.add(g.mac);
    } else if (b.typ !== g.typ || gesendet && b.gesendet !== gesendet) {
      const eigen = b.eigen;
      const name = eigen || automatischerName(g.mac, g.typ, gesendet != null ? gesendet : b.gesendet);
      await this.adapter.extendObjectAsync(`ble.${g.mac}`, {
        common: { name },
        native: { typ: g.typ, ...gesendet ? { gesendet } : {} }
      });
      this.bekannt.set(g.mac, { name, eigen, typ: g.typ, gesendet: gesendet != null ? gesendet : b.gesendet });
      if (name !== b.name) {
        this.geaendert(g.mac);
      }
    }
    for (const f of felder) {
      const id = `ble.${g.mac}.${f}`;
      if (this.angelegt.has(id)) {
        continue;
      }
      const common = (_b = BLE_DATENPUNKTE[f]) != null ? _b : ALLGEMEIN[f];
      await this.adapter.setObjectNotExistsAsync(id, { type: "state", common, native: {} });
      this.angelegt.add(id);
    }
  }
}
function bekanntAus(mac, o) {
  var _a, _b;
  const native = (_a = o.native) != null ? _a : {};
  const typ = typeof native.typ === "string" ? native.typ : void 0;
  const gesendet = typeof native.gesendet === "string" && native.gesendet ? native.gesendet : void 0;
  const name = textAus((_b = o.common) == null ? void 0 : _b.name) || automatischerName(mac, typ, gesendet);
  const eigen = typeof native.name === "string" ? native.name : "";
  return { name, eigen, typ, gesendet };
}
const XIAOMI_MODELLE = {
  152: { name: "HHCCJCY01 (Mi Flora)", pvvx: false },
  426: { name: "LYWSDCGQ", pvvx: false },
  1115: { name: "LYWSD02", pvvx: false },
  1371: { name: "LYWSD03MMC", pvvx: true },
  839: { name: "CGG1", pvvx: true },
  903: { name: "MHO-C401", pvvx: true },
  1747: { name: "MHO-C303", pvvx: false }
};
const FORMATE = {
  bthome: n("BTHome", "BTHome"),
  pvvx: n("pvvx", "pvvx"),
  atc: n("ATC1441", "ATC1441"),
  xiaomi: n("Xiaomi MiBeacon", "Xiaomi MiBeacon"),
  "bthome-verschluesselt": n("BTHome verschl\xFCsselt", "BTHome encrypted"),
  "xiaomi-verschluesselt": n("Xiaomi verschl\xFCsselt", "Xiaomi encrypted"),
  "xiaomi-ohne-werte": n("Xiaomi ohne Messwerte", "Xiaomi without readings"),
  qingping: n("Qingping", "Qingping"),
  unlesbar: n("unbekannter Aufbau", "unknown layout")
};
const macText = (mac) => {
  var _a;
  return ((_a = mac.match(/../g)) != null ? _a : []).join(":").toUpperCase();
};
function fundBeschreiben(f, namespace) {
  var _a;
  const modell = f.produkt !== void 0 ? XIAOMI_MODELLE[f.produkt] : void 0;
  const produkt = f.produkt !== void 0 && !modell ? `Xiaomi 0x${f.produkt.toString(16).padStart(4, "0")}` : "";
  const titel = [f.name, (_a = modell == null ? void 0 : modell.name) != null ? _a : produkt].filter((x, i, a) => x && a.indexOf(x) === i).join(" \xB7 ") || "Sensor";
  const format = FORMATE[f.format];
  const zeile = {
    de: `${macText(f.mac)} \xB7 ${f.rssi} dBm \xB7 ${format.de}`,
    en: `${macText(f.mac)} \xB7 ${f.rssi} dBm \xB7 ${format.en}`
  };
  const lesbar = f.format === "bthome" || f.format === "pvvx" || f.format === "atc" || f.format === "xiaomi";
  let hinweis;
  if (lesbar) {
    hinweis = { de: `Wird gemeldet unter ${namespace}.ble.${f.mac}`, en: `Reported as ${namespace}.ble.${f.mac}` };
  } else if (f.format === "bthome-verschluesselt") {
    hinweis = {
      de: "Die Werte sind verschl\xFCsselt. Schalte die Verschl\xFCsselung im Sensor aus, dann meldet der Proxy sie.",
      en: "The readings are encrypted. Turn encryption off in the sensor and the proxy reports them."
    };
  } else if (f.format === "xiaomi-verschluesselt") {
    hinweis = (modell == null ? void 0 : modell.pvvx) ? {
      de: "Originalfirmware von Xiaomi, die Werte sind verschl\xFCsselt. Lesbar wird der Sensor mit der freien Firmware von pvvx (ATC_MiThermometer, im Browser per Bluetooth aufspielbar); dort Format BTHome oder pvvx w\xE4hlen.",
      en: "Original Xiaomi firmware, the readings are encrypted. Flash the free pvvx firmware (ATC_MiThermometer, in the browser via Bluetooth) and choose the BTHome or pvvx format."
    } : {
      de: "Die Werte sind verschl\xFCsselt; ohne Schl\xFCssel liest der Proxy sie nicht.",
      en: "The readings are encrypted; the proxy cannot read them without a key."
    };
  } else if (f.format === "xiaomi-ohne-werte" && f.produkt !== void 0 && !modell) {
    hinweis = {
      de: "Xiaomi-Ger\xE4t ohne Messwerte, vermutlich kein Sensor.",
      en: "Xiaomi device without readings, probably not a sensor."
    };
  } else if (f.format === "xiaomi-ohne-werte") {
    hinweis = {
      de: "W\xE4hrend der Suche kamen keine Messwerte. Manche Sensoren senden sie nur alle paar Minuten: l\xE4nger suchen oder kurz die Taste am Sensor dr\xFCcken.",
      en: "No readings arrived during the search. Some sensors send them only every few minutes: search longer or briefly press the button on the sensor."
    };
  } else if (f.format === "qingping") {
    hinweis = {
      de: "Das Format von Qingping liest der Proxy noch nicht.",
      en: "The proxy does not read the Qingping format yet."
    };
  } else {
    hinweis = { de: "Sensordaten in unbekanntem Aufbau.", en: "Sensor data in an unknown layout." };
  }
  return { titel, lesbar, zeile, hinweis };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  BLE_DATENPUNKTE,
  BLE_NAME_LAENGE,
  BleAblage,
  TYPNAME,
  automatischerName,
  bleWerte,
  fundBeschreiben,
  macAus,
  macText
});
//# sourceMappingURL=ble.js.map
