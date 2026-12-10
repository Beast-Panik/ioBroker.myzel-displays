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
var rss_exports = {};
__export(rss_exports, {
  bereinige: () => bereinige,
  holeFeed: () => holeFeed,
  leseFeed: () => leseFeed
});
module.exports = __toCommonJS(rss_exports);
var import_fast_xml_parser = require("fast-xml-parser");
var import_abruf = require("./abruf");
const parser = new import_fast_xml_parser.XMLParser({
  ignoreAttributes: true,
  processEntities: true,
  htmlEntities: true,
  // keine externen Verweise auflösen; fast-xml-parser lädt nichts nach
  isArray: (name) => name === "item" || name === "entry"
});
const ENTITAETEN = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function bereinige(w, max = 200) {
  let s = typeof w === "string" ? w : typeof w === "number" ? String(w) : "";
  s = s.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&(\w+);/g, (m, n) => {
    var _a;
    return (_a = ENTITAETEN[n]) != null ? _a : m;
  }).replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1)}\u2026` : s;
}
const titelVon = (w) => bereinige(typeof w === "object" && w !== null ? w["#text"] : w);
function leseFeed(xml, feed) {
  var _a, _b, _c, _d, _e, _f, _g;
  const d = parser.parse(xml);
  const kanal = (_c = (_b = (_a = d.rss) == null ? void 0 : _a.channel) != null ? _b : d["rdf:RDF"]) != null ? _c : d.feed;
  if (!kanal) {
    throw new Error("kein RSS oder Atom");
  }
  const eintraege = ((_g = (_f = (_d = kanal.item) != null ? _d : kanal.entry) != null ? _f : (_e = d["rdf:RDF"]) == null ? void 0 : _e.item) != null ? _g : []).slice(
    0,
    feed.anzahl
  );
  const quelle = bereinige(feed.name, 40) || titelVon(kanal.title).slice(0, 40);
  return eintraege.map((e) => ({ quelle, titel: titelVon(e.title) })).filter((m) => m.titel.length > 0);
}
async function holeFeed(abruf, feed) {
  const a = await abruf(feed.url);
  if (a.status !== 200) {
    throw new Error((0, import_abruf.httpFehler)(a.status));
  }
  return leseFeed(a.text, feed);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  bereinige,
  holeFeed,
  leseFeed
});
//# sourceMappingURL=rss.js.map
