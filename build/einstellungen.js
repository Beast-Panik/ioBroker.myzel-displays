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
var einstellungen_exports = {};
__export(einstellungen_exports, {
  pruefeEinstellungen: () => pruefeEinstellungen
});
module.exports = __toCommonJS(einstellungen_exports);
var import_gemeinsam_schema = __toESM(require("../protokoll/v1/gemeinsam.schema.json"));
var import_schema = require("./basis/schema");
const schema = {
  type: "object",
  required: ["port", "adressen"],
  properties: {
    port: { type: "integer", minimum: 1024, maximum: 65535 },
    adressen: {
      type: "array",
      maxItems: 4,
      uniqueItems: true,
      items: { $ref: `${import_gemeinsam_schema.default.$id}#/$defs/adresse` }
    },
    ortName: { type: "string", maxLength: 60 },
    lat: {},
    lon: {},
    livehubUrl: { type: "string", maxLength: 200 },
    livehubZugang: { type: "string", maxLength: 400 },
    feeds: {
      type: "array",
      maxItems: 3,
      items: {
        type: "object",
        required: ["url"],
        properties: {
          url: { type: "string", maxLength: 300 },
          name: { type: "string", maxLength: 40 },
          anzahl: {}
        }
      }
    },
    abfallKalender: {
      type: "array",
      maxItems: 4,
      items: { type: "object", properties: { url: { type: "string", maxLength: 500 } } }
    },
    abfallTonnen: {
      type: "array",
      maxItems: 12,
      items: {
        type: "object",
        properties: {
          text: { type: "string", maxLength: 100 },
          name: { type: "string", maxLength: 30 },
          farbe: { type: "string", maxLength: 30 },
          anzeigen: {}
        }
      }
    },
    bleNamen: {
      type: "array",
      maxItems: 64,
      items: {
        type: "object",
        properties: {
          mac: { type: "string", maxLength: 40 },
          name: { type: "string", maxLength: 60 },
          info: { type: "string", maxLength: 300 }
        }
      }
    },
    // ungeprüft: Ein unbrauchbarer Code verhindert nur das Sperren, nicht den Start (sperre.ts)
    sperrCode: {},
    // ungeprüft: Ein unbrauchbarer Plan lässt nur den Grundriss weg (inhalte/grundriss.ts)
    grundrissPlan: {},
    grundrissGeraete: {},
    bleDurchreicheInstanzen: { type: "string", maxLength: 200 },
    bleDurchreicheNamen: { type: "string", maxLength: 120 },
    sender: {
      type: "array",
      maxItems: 10,
      items: {
        type: "object",
        required: ["url"],
        properties: { name: { type: "string", maxLength: 40 }, url: { type: "string", maxLength: 300 } }
      }
    }
  }
};
const pruefeEinstellungen = (0, import_schema.erstellePruefer)(schema, [import_gemeinsam_schema.default]);
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  pruefeEinstellungen
});
//# sourceMappingURL=einstellungen.js.map
