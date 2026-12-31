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
var zigbee_gruppen_exports = {};
__export(zigbee_gruppen_exports, {
  gruppenAus: () => gruppenAus,
  gruppenLesen: () => gruppenLesen,
  oberflaeche: () => oberflaeche
});
module.exports = __toCommonJS(zigbee_gruppen_exports);
var import_ws = __toESM(require("ws"));
const WARTE_MS = 6e3;
const MAX_BYTES = 16 * 1024 * 1024;
function oberflaeche(native) {
  const s = (w) => typeof w === "string" || typeof w === "number" ? String(w).trim() : "";
  const ws = native.connectionType === "ws" && native.wsTokenEnabled !== true;
  const [schema, server, port] = ws ? [s(native.wsScheme) === "wss" ? "wss" : "ws", s(native.wsServerIP), s(native.wsServerPort)] : [s(native.webUIScheme) === "https" ? "wss" : "ws", s(native.webUIServer), s(native.webUIPort)];
  if (!/^[\w.-]+$|^\[[\da-f:]+\]$/i.test(server) || !/^\d{1,5}$/.test(port)) {
    return void 0;
  }
  return `${schema}://${server}:${port}/api`;
}
function gruppenAus(text, instanz) {
  let n;
  try {
    n = JSON.parse(text);
  } catch {
    return void 0;
  }
  if ((n == null ? void 0 : n.topic) !== "bridge/groups" || !Array.isArray(n.payload)) {
    return void 0;
  }
  const r = /* @__PURE__ */ new Map();
  for (const g of n.payload) {
    if (typeof (g == null ? void 0 : g.id) === "number" && Array.isArray(g.members)) {
      r.set(
        `${instanz}.group_${g.id}`,
        g.members.map((m) => m == null ? void 0 : m.ieee_address).filter((a) => typeof a === "string").map((a) => `${instanz}.${a}`)
      );
    }
  }
  return r;
}
function gruppenLesen(adresse, instanz, warteMs = WARTE_MS) {
  return new Promise((resolve) => {
    const ws = new import_ws.default(adresse, { handshakeTimeout: warteMs, maxPayload: MAX_BYTES });
    const uhr = setTimeout(() => ws.terminate(), warteMs);
    const fertig = (g) => {
      clearTimeout(uhr);
      resolve(g);
      ws.terminate();
    };
    ws.on("error", () => fertig());
    ws.on("close", () => fertig());
    ws.on("message", (d) => {
      const g = gruppenAus(d.toString(), instanz);
      if (g) {
        fertig(g);
      }
    });
  });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  gruppenAus,
  gruppenLesen,
  oberflaeche
});
//# sourceMappingURL=zigbee-gruppen.js.map
