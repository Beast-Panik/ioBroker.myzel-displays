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
var abruf_exports = {};
__export(abruf_exports, {
  fehlerText: () => fehlerText,
  httpAbruf: () => httpAbruf,
  httpFehler: () => httpFehler
});
module.exports = __toCommonJS(abruf_exports);
const FRIST_MS = 15e3;
const GROESSTE = 4 * 1024 * 1024;
const httpAbruf = (kennung) => async (url, kopf = {}) => {
  var _a;
  const antwort = await fetch(url, {
    headers: { "user-agent": kennung, accept: "application/json, application/xml, text/xml, */*", ...kopf },
    signal: AbortSignal.timeout(FRIST_MS),
    redirect: "follow"
  });
  const laenge = Number((_a = antwort.headers.get("content-length")) != null ? _a : 0);
  if (laenge > GROESSTE) {
    throw new Error("Antwort zu gro\xDF");
  }
  const text = await antwort.text();
  if (text.length > GROESSTE) {
    throw new Error("Antwort zu gro\xDF");
  }
  return { status: antwort.status, text };
};
function fehlerText(e) {
  var _a, _b, _c, _d;
  const f = e;
  if ((f == null ? void 0 : f.name) === "TimeoutError" || (f == null ? void 0 : f.name) === "AbortError") {
    return "keine Antwort";
  }
  if (((_a = f == null ? void 0 : f.cause) == null ? void 0 : _a.code) === "ENOTFOUND" || ((_b = f == null ? void 0 : f.cause) == null ? void 0 : _b.code) === "EAI_AGAIN") {
    return "Name nicht aufl\xF6sbar";
  }
  if (((_c = f == null ? void 0 : f.cause) == null ? void 0 : _c.code) === "ECONNREFUSED") {
    return "Verbindung abgelehnt";
  }
  return ((_d = f == null ? void 0 : f.message) != null ? _d : String(e)).slice(0, 100);
}
const httpFehler = (status) => status === 401 || status === 403 ? "Zugang abgelehnt" : status === 404 ? "nicht gefunden" : `HTTP ${status}`;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  fehlerText,
  httpAbruf,
  httpFehler
});
//# sourceMappingURL=abruf.js.map
