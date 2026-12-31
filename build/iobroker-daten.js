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
var iobroker_daten_exports = {};
__export(iobroker_daten_exports, {
  IoBrokerDaten: () => IoBrokerDaten,
  raeumeLesen: () => raeumeLesen,
  zigbeeGruppen: () => zigbeeGruppen
});
module.exports = __toCommonJS(iobroker_daten_exports);
var import_zigbee_gruppen = require("./zigbee-gruppen");
const nameAus = (name) => {
  var _a, _b;
  if (typeof name === "string") {
    return name;
  }
  if (typeof name === "object" && name !== null) {
    const n = name;
    const text = (_b = (_a = n.de) != null ? _a : n.en) != null ? _b : Object.values(n)[0];
    return typeof text === "string" ? text : "";
  }
  return "";
};
const texteAus = (states) => {
  if (typeof states === "string") {
    const t = {};
    for (const teil of states.split(";")) {
      const i = teil.indexOf(":");
      if (i > 0) {
        t[teil.slice(0, i)] = teil.slice(i + 1);
      }
    }
    return Object.keys(t).length > 0 ? t : void 0;
  }
  if (typeof states === "object" && states !== null && !Array.isArray(states)) {
    const t = {};
    for (const [k, v] of Object.entries(states)) {
      if (typeof v === "string") {
        t[k] = v;
      }
    }
    return Object.keys(t).length > 0 ? t : void 0;
  }
  return void 0;
};
const zahl = (w) => typeof w === "number" && Number.isFinite(w) ? w : void 0;
class IoBrokerDaten {
  constructor(adapter) {
    this.adapter = adapter;
  }
  async lies(dp) {
    const s = await this.adapter.getForeignStateAsync(dp);
    return s ? { val: s.val, ts: s.ts } : void 0;
  }
  async info(dp) {
    var _a, _b;
    const o = await this.adapter.getForeignObjectAsync(dp);
    if ((o == null ? void 0 : o.type) !== "state") {
      return void 0;
    }
    const c = o.common;
    const ble = dp.startsWith(`${this.adapter.namespace}.ble.`) ? /^(.+\.ble\.[0-9a-f]{12})\.[a-z0-9]+$/.exec(dp) : null;
    const geraet = ble ? nameAus((_b = (_a = await this.adapter.getForeignObjectAsync(ble[1])) == null ? void 0 : _a.common) == null ? void 0 : _b.name) : "";
    return {
      name: nameAus(c.name).slice(0, 40),
      ...geraet ? { geraet: geraet.slice(0, 40) } : {},
      typ: c.type,
      einheit: c.unit,
      min: zahl(c.min),
      max: zahl(c.max),
      texte: texteAus(c.states),
      schreibbar: c.write !== false
    };
  }
  async abonniere(dps) {
    for (const dp of dps) {
      await this.adapter.subscribeForeignStatesAsync(dp);
    }
  }
  async kuendige(dps) {
    for (const dp of dps) {
      await this.adapter.unsubscribeForeignStatesAsync(dp);
    }
  }
  async schreibe(dp, wert) {
    await this.adapter.setForeignStateAsync(dp, wert, false);
  }
}
async function raeumeLesen(adapter) {
  var _a, _b, _c;
  const enums = (_a = (await adapter.getEnumsAsync("rooms"))["enum.rooms"]) != null ? _a : {};
  const raeume = [];
  for (const [id, e] of Object.entries(enums)) {
    const alle = [...new Set((_b = e.common.members) != null ? _b : [])];
    const geraete = [];
    for (const m of alle.filter((x) => !alle.some((y) => x.startsWith(`${y}.`)))) {
      const o = await adapter.getForeignObjectAsync(m);
      if (!o) {
        continue;
      }
      const zustaende = (await adapter.getObjectViewAsync("system", "state", { startkey: `${m}.`, endkey: `${m}.\u9999` })).rows.map((r) => r.value);
      geraete.push({
        id: m,
        name: nameAus((_c = o.common) == null ? void 0 : _c.name) || m,
        zustaende: [...o.type === "state" ? [o] : [], ...zustaende].map((z) => ({
          id: z._id,
          rolle: z.common.role,
          typ: z.common.type,
          schreibbar: z.common.write !== false
        }))
      });
    }
    raeume.push({ name: nameAus(e.common.name) || id.slice("enum.rooms.".length), geraete });
  }
  return raeume;
}
async function zigbeeGruppen(adapter, instanzen) {
  return new Map(
    await Promise.all(
      instanzen.map(async (i) => {
        var _a;
        const o = await adapter.getForeignObjectAsync(`system.adapter.${i}`);
        const adresse = (0, import_zigbee_gruppen.oberflaeche)((_a = o == null ? void 0 : o.native) != null ? _a : {});
        return [i, adresse ? await (0, import_zigbee_gruppen.gruppenLesen)(adresse, i) : void 0];
      })
    )
  );
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  IoBrokerDaten,
  raeumeLesen,
  zigbeeGruppen
});
//# sourceMappingURL=iobroker-daten.js.map
