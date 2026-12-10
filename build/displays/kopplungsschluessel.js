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
var kopplungsschluessel_exports = {};
__export(kopplungsschluessel_exports, {
  SCHLUESSELFORMAT: () => SCHLUESSELFORMAT,
  schluesselText: () => schluesselText
});
module.exports = __toCommonJS(kopplungsschluessel_exports);
const SCHLUESSELFORMAT = 1;
function schluesselText(s) {
  const teile = [
    ["v", String(SCHLUESSELFORMAT)],
    ["a", s.adapterId],
    ["f", s.fingerabdruck],
    ["g", s.geheimnis],
    ...s.adressen.map((h) => ["h", h])
  ];
  return `myzeldisplay://koppeln?${teile.map(([k, w]) => `${k}=${encodeURIComponent(w)}`).join("&")}`;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  SCHLUESSELFORMAT,
  schluesselText
});
//# sourceMappingURL=kopplungsschluessel.js.map
