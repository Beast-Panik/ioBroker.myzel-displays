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
var typen_exports = {};
__export(typen_exports, {
  BLE_WERTE: () => BLE_WERTE
});
module.exports = __toCommonJS(typen_exports);
const BLE_WERTE = [
  "temperatur",
  "feuchte",
  "batterie",
  "spannung",
  "druck",
  "helligkeit",
  "co2",
  "bewegung",
  "oeffnung",
  "taste"
];
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  BLE_WERTE
});
//# sourceMappingURL=typen.js.map
