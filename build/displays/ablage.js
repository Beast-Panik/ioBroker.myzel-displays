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
var ablage_exports = {};
__export(ablage_exports, {
  IoBrokerAblage: () => IoBrokerAblage,
  NAME_LAENGE: () => NAME_LAENGE,
  displayIdAus: () => displayIdAus,
  displaystandAus: () => displaystandAus,
  nameAus: () => nameAus
});
module.exports = __toCommonJS(ablage_exports);
var import_steuerung = require("./steuerung");
const NAME_LAENGE = 40;
function nameAus(name, id) {
  var _a;
  const roh = typeof name === "string" ? name : typeof name === "object" && name !== null ? (_a = name.de) != null ? _a : name.en : void 0;
  const text = typeof roh === "string" ? [...roh].filter((z) => {
    var _a2;
    return ((_a2 = z.codePointAt(0)) != null ? _a2 : 0) >= 32 && z !== "\x7F";
  }).join("").trim() : "";
  return text ? text.slice(0, NAME_LAENGE) : id;
}
const ID = /^[a-z0-9]{2,12}-[0-9a-f]{6}$/;
const istText = (w) => typeof w === "string";
const istZahl = (w) => typeof w === "number" && Number.isFinite(w);
const displayIdAus = (namespace, objektId) => {
  const praefix = `${namespace}.displays.`;
  const rest = objektId.startsWith(praefix) ? objektId.slice(praefix.length) : "";
  return ID.test(rest) ? rest : void 0;
};
function displaystandAus(objekt) {
  if (!objekt) {
    return { art: "fehlt" };
  }
  const n = typeof objekt.native === "object" && objekt.native !== null ? objekt.native : {};
  const g = typeof n.geraet === "object" && n.geraet !== null ? n.geraet : {};
  const gueltig = objekt.type === "device" && istText(n.zugangHash) && /^[0-9a-f]{64}$/.test(n.zugangHash) && istZahl(n.gekoppeltAm) && istText(g.modell) && istText(g.firmware) && istZahl(g.breite) && istZahl(g.hoehe);
  if (!gueltig) {
    return { art: "beschaedigt" };
  }
  return {
    art: "da",
    daten: {
      zugangHash: n.zugangHash,
      gekoppeltAm: n.gekoppeltAm,
      geraet: {
        modell: g.modell,
        firmware: g.firmware,
        breite: g.breite,
        hoehe: g.hoehe
      }
    }
  };
}
const DATENPUNKTE = {
  online: {
    name: { de: "Verbunden", en: "Connected" },
    type: "boolean",
    role: "indicator.reachable",
    read: true,
    write: false
  },
  adresse: { name: { de: "Adresse", en: "Address" }, type: "string", role: "info.ip", read: true, write: false },
  zuletzt: {
    name: { de: "Zuletzt verbunden", en: "Last connected" },
    type: "number",
    role: "date",
    read: true,
    write: false
  },
  modell: { name: { de: "Modell", en: "Model" }, type: "string", role: "info.name", read: true, write: false },
  firmware: {
    name: { de: "Firmware", en: "Firmware" },
    type: "string",
    role: "info.firmware",
    read: true,
    write: false
  },
  aufloesung: {
    name: { de: "Aufl\xF6sung", en: "Resolution" },
    type: "string",
    role: "info.display",
    read: true,
    write: false
  }
};
const pfad = (id, name) => `displays.${id}.${name === "online" ? "" : "info."}${name}`;
class IoBrokerAblage {
  constructor(adapter) {
    this.adapter = adapter;
  }
  beschaedigt = /* @__PURE__ */ new Set();
  async stand(id) {
    const stand = displaystandAus(await this.adapter.getObjectAsync(`displays.${id}`));
    if (stand.art === "beschaedigt") {
      if (!this.beschaedigt.has(id)) {
        this.beschaedigt.add(id);
        this.adapter.log.warn(
          `Objekt des Displays ${id} ist besch\xE4digt: Es kann sich nicht anmelden, bleibt aber gekoppelt. Objekt reparieren oder, um es zu entkoppeln, l\xF6schen.`
        );
      }
    } else if (this.beschaedigt.delete(id) && stand.art === "da") {
      this.adapter.log.info(`Objekt des Displays ${id} ist wieder lesbar`);
    }
    return stand;
  }
  async alle() {
    const praefix = `${this.adapter.namespace}.displays.`;
    const ansicht = await this.adapter.getObjectViewAsync("system", "device", {
      startkey: praefix,
      endkey: `${praefix}\u9999`
    });
    return ansicht.rows.map((r) => displayIdAus(this.adapter.namespace, r.id)).filter((id) => id !== void 0);
  }
  async lege(id, daten) {
    var _a;
    await this.adapter.setObjectNotExistsAsync("displays", {
      type: "folder",
      common: { name: { de: "Displays", en: "Displays" } },
      native: {}
    });
    const alt = await this.adapter.getObjectAsync(`displays.${id}`);
    const anzeige = (_a = alt == null ? void 0 : alt.native) == null ? void 0 : _a.anzeige;
    await this.adapter.setObjectAsync(`displays.${id}`, {
      type: "device",
      common: {
        name: (alt == null ? void 0 : alt.type) === "device" ? alt.common.name : id,
        statusStates: { onlineId: `${this.adapter.namespace}.displays.${id}.online` }
      },
      native: anzeige === void 0 ? daten : { ...daten, anzeige }
    });
    await this.steuerungAnlegen(id, daten.geraet.modell);
    await this.geraetSchreiben(id, daten.geraet);
  }
  // Auch für Displays, die vor diesen Datenpunkten gekoppelt wurden oder denen Objekte fehlen
  async steuerungAnlegen(id, modell) {
    const { kanaele, punkte } = (0, import_steuerung.datenpunkteFuer)(modell);
    await this.adapter.setObjectNotExistsAsync(`displays.${id}.info`, {
      type: "channel",
      common: { name: { de: "Angaben", en: "Information" } },
      native: {}
    });
    for (const [name, common] of Object.entries(DATENPUNKTE)) {
      await this.adapter.setObjectNotExistsAsync(pfad(id, name), { type: "state", common, native: {} });
    }
    for (const [kanal, name] of kanaele) {
      await this.adapter.setObjectNotExistsAsync(`displays.${id}.${kanal}`, {
        type: "channel",
        common: { name },
        native: {}
      });
    }
    for (const name of ["anwesend", "raumhelligkeit"]) {
      const alt = `displays.${id}.messwerte.${name}`;
      if (await this.adapter.getObjectAsync(alt)) {
        await this.adapter.delObjectAsync(alt);
      }
    }
    for (const [name, common] of punkte) {
      await this.adapter.setObjectNotExistsAsync(`displays.${id}.${name}`, { type: "state", common, native: {} });
    }
  }
  async anzeige(id) {
    var _a;
    const o = await this.adapter.getObjectAsync(`displays.${id}`);
    return (_a = o == null ? void 0 : o.native) == null ? void 0 : _a.anzeige;
  }
  async name(id) {
    const o = await this.adapter.getObjectAsync(`displays.${id}`);
    return nameAus((o == null ? void 0 : o.type) === "device" ? o.common.name : void 0, id);
  }
  async setzeName(id, name) {
    const o = await this.adapter.getObjectAsync(`displays.${id}`);
    if ((o == null ? void 0 : o.type) !== "device") {
      throw new Error("Display nicht gefunden");
    }
    await this.adapter.setObjectAsync(`displays.${id}`, { ...o, common: { ...o.common, name: nameAus(name, id) } });
  }
  // Ganz ersetzen statt extendObject: Das führt native tief zusammen und ließe gelöschte Kacheln stehen
  async setzeAnzeige(id, anzeige) {
    const o = await this.adapter.getObjectAsync(`displays.${id}`);
    if ((o == null ? void 0 : o.type) !== "device") {
      throw new Error("Display nicht gefunden");
    }
    await this.adapter.setObjectAsync(`displays.${id}`, { ...o, native: { ...o.native, anzeige } });
  }
  async vorlagen() {
    var _a;
    const o = await this.adapter.getObjectAsync("vorlagen");
    return (_a = o == null ? void 0 : o.native) == null ? void 0 : _a.seiten;
  }
  async setzeVorlagen(vorlagen) {
    await this.adapter.setObjectAsync("vorlagen", {
      type: "folder",
      common: { name: { de: "Seitenvorlagen", en: "Page templates" } },
      native: { seiten: vorlagen }
    });
  }
  // Sperrmodus: Schalter für alle Displays, letztes Ereignis; der Stand selbst liegt in native des Kanals
  async sperreAnlegen() {
    await this.adapter.setObjectNotExistsAsync("sperre", {
      type: "channel",
      common: { name: { de: "Sperrmodus", en: "Lock mode" } },
      native: {}
    });
    await this.adapter.setObjectNotExistsAsync("sperre.alle", {
      type: "state",
      common: {
        name: { de: "Alle Displays sperren", en: "Lock all displays" },
        type: "boolean",
        role: "switch.lock",
        read: true,
        write: true
      },
      native: {}
    });
    await this.adapter.setObjectNotExistsAsync("sperre.ereignis", {
      type: "state",
      common: {
        name: {
          de: "Letztes Ereignis (JSON): entsperrt oder fehlversuche",
          en: "Last event (JSON): entsperrt (unlocked) or fehlversuche (failed attempts)"
        },
        type: "string",
        role: "json",
        read: true,
        write: false
      },
      native: {}
    });
  }
  async sperrstand() {
    var _a;
    return (_a = await this.adapter.getObjectAsync("sperre")) == null ? void 0 : _a.native;
  }
  // Ganz ersetzen wie bei setzeAnzeige, sonst blieben aufgehobene Sperren stehen
  async setzeSperrstand(stand) {
    const o = await this.adapter.getObjectAsync("sperre");
    if ((o == null ? void 0 : o.type) !== "channel") {
      throw new Error("Objekt sperre fehlt");
    }
    await this.adapter.setObjectAsync("sperre", { ...o, native: { ...stand } });
  }
  async schreibeWerte(id, werte) {
    for (const [name, wert] of Object.entries(werte)) {
      await this.adapter.setStateChangedAsync(`displays.${id}.${name}`, wert, true);
    }
  }
  async aendere(id, daten) {
    const objekt = await this.adapter.getObjectAsync(`displays.${id}`);
    if ((objekt == null ? void 0 : objekt.type) !== "device") {
      return;
    }
    await this.adapter.setObjectAsync(`displays.${id}`, { ...objekt, native: { ...objekt.native, ...daten } });
    if (daten.geraet) {
      await this.geraetSchreiben(id, daten.geraet);
    }
  }
  async entferne(id) {
    this.beschaedigt.delete(id);
    await this.adapter.delObjectAsync(`displays.${id}`, { recursive: true });
  }
  async schreibe(id, werte) {
    for (const [name, wert] of Object.entries(werte)) {
      if (wert !== void 0) {
        await this.adapter.setStateAsync(pfad(id, name), wert, true);
      }
    }
  }
  async geraetSchreiben(id, g) {
    await this.adapter.setStateAsync(pfad(id, "modell"), g.modell, true);
    await this.adapter.setStateAsync(pfad(id, "firmware"), g.firmware, true);
    await this.adapter.setStateAsync(
      pfad(id, "aufloesung"),
      (0, import_steuerung.istSprechgeraet)(g.modell) ? "" : `${g.breite}x${g.hoehe}`,
      true
    );
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  IoBrokerAblage,
  NAME_LAENGE,
  displayIdAus,
  displaystandAus,
  nameAus
});
//# sourceMappingURL=ablage.js.map
