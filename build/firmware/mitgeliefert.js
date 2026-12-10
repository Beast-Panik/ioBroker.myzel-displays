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
var mitgeliefert_exports = {};
__export(mitgeliefert_exports, {
  mitgelieferteAbbilder: () => mitgelieferteAbbilder,
  neuereFuer: () => neuereFuer
});
module.exports = __toCommonJS(mitgeliefert_exports);
var import_promises = require("node:fs/promises");
var import_node_path = require("node:path");
var import_abbild = require("./abbild");
const MUSTER = /^[a-z0-9]{2,12}-[a-z0-9._-]{1,40}\.myz$/;
async function mitgelieferteAbbilder(ordner, warnung = () => {
}) {
  let namen;
  try {
    namen = await (0, import_promises.readdir)(ordner);
  } catch {
    return [];
  }
  const liste = [];
  for (const datei of namen.filter((n) => MUSTER.test(n)).sort()) {
    const pfad = (0, import_node_path.join)(ordner, datei);
    try {
      const abbild = (0, import_abbild.leseAbbild)(await (0, import_promises.readFile)(pfad));
      liste.push({ datei, abbild, lies: () => (0, import_promises.readFile)(pfad) });
    } catch (e) {
      warnung(`Mitgelieferte Firmware ${datei} \xFCbersprungen: ${e.message}`);
    }
  }
  return liste.sort(
    (a, b) => a.abbild.modell === b.abbild.modell ? (0, import_abbild.vergleicheVersion)(b.abbild.version, a.abbild.version) : a.abbild.modell.localeCompare(b.abbild.modell)
  );
}
function neuereFuer(liste, modell, laeuft) {
  const neueste = liste.find((m) => m.abbild.modell === modell);
  return neueste && (0, import_abbild.vergleicheVersion)(neueste.abbild.version, laeuft) > 0 ? neueste : void 0;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  mitgelieferteAbbilder,
  neuereFuer
});
//# sourceMappingURL=mitgeliefert.js.map
