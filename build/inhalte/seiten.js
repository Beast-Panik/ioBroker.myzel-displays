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
var seiten_exports = {};
__export(seiten_exports, {
  VORLAGEN_MAX: () => VORLAGEN_MAX,
  kachelnText: () => kachelnText,
  seiteAus: () => seiteAus,
  seiteEinsetzen: () => seiteEinsetzen,
  seitenText: () => seitenText,
  seitenVon: () => seitenVon,
  vorlageSpeichern: () => vorlageSpeichern,
  vorlagenAus: () => vorlagenAus
});
module.exports = __toCommonJS(seiten_exports);
var import_einstellungen = require("./einstellungen");
const VORLAGEN_MAX = 30;
const kachelnText = (n) => ({
  de: n === 1 ? "1 Kachel" : `${n} Kacheln`,
  en: n === 1 ? "1 tile" : `${n} tiles`
});
function seitenVon(e) {
  const n = Math.max(e.seitentitel.length, ...e.kacheln.map((k) => k.seite), 0);
  return Array.from({ length: n }, (_, i) => {
    var _a;
    return {
      nr: i + 1,
      titel: (_a = e.seitentitel[i]) != null ? _a : "",
      kacheln: e.kacheln.filter((k) => k.seite === i + 1).length
    };
  });
}
function seitenText(s) {
  const k = kachelnText(s.kacheln);
  return {
    de: `Seite ${s.nr}${s.titel ? ` \u201E${s.titel}\u201C` : ""} (${k.de})`,
    en: `Page ${s.nr}${s.titel ? ` "${s.titel}"` : ""} (${k.en})`
  };
}
function seiteAus(e, nr, name = "") {
  var _a;
  return {
    name,
    titel: (_a = e.seitentitel[nr - 1]) != null ? _a : "",
    kacheln: e.kacheln.filter((k) => k.seite === nr).map(({ seite: _seite, ...k }) => structuredClone(k))
  };
}
function seiteEinsetzen(e, v, ziel) {
  const nr = ziel === "neu" ? seitenVon(e).length + 1 : ziel;
  if (!Number.isInteger(nr) || nr < 1 || nr > import_einstellungen.SEITEN_MAX) {
    return {
      fehler: {
        de: `Ein Display hat h\xF6chstens ${import_einstellungen.SEITEN_MAX} Kachelseiten.`,
        en: `A display has at most ${import_einstellungen.SEITEN_MAX} tile pages.`
      }
    };
  }
  if (v.kacheln.length === 0) {
    return { fehler: { de: "Die Seite hat keine Kacheln.", en: "The page has no tiles." } };
  }
  const rest = e.kacheln.filter((k) => k.seite !== nr);
  if (rest.length + v.kacheln.length > import_einstellungen.KACHELN_MAX) {
    const n = rest.length + v.kacheln.length;
    return {
      fehler: {
        de: `Ein Display hat h\xF6chstens ${import_einstellungen.KACHELN_MAX} Kacheln; mit dieser Seite w\xE4ren es ${n}.`,
        en: `A display has at most ${import_einstellungen.KACHELN_MAX} tiles; with this page it would have ${n}.`
      }
    };
  }
  const neu = structuredClone(e);
  neu.kacheln = [...rest, ...v.kacheln.map((k) => ({ ...structuredClone(k), seite: nr }))].sort(
    (a, b) => a.seite - b.seite
  );
  while (neu.seitentitel.length < nr) {
    neu.seitentitel.push("");
  }
  neu.seitentitel[nr - 1] = v.titel;
  return { e: neu, nr, ersetzt: e.kacheln.length - rest.length };
}
function vorlagenAus(w) {
  const liste = Array.isArray(w) ? w.slice(0, VORLAGEN_MAX) : [];
  return liste.flatMap((roh) => {
    const o = typeof roh === "object" && roh !== null ? roh : {};
    const name = typeof o.name === "string" ? o.name.trim().slice(0, 40) : "";
    const kacheln = Array.isArray(o.kacheln) ? o.kacheln : [];
    if (!name) {
      return [];
    }
    const e = (0, import_einstellungen.einstellungenAus)({
      seitentitel: [o.titel],
      kacheln: kacheln.map((k) => ({ ...typeof k === "object" && k !== null ? k : {}, seite: 1 }))
    });
    return [{ ...seiteAus(e, 1, name), name }];
  });
}
function vorlageSpeichern(vorlagen, v) {
  const name = v.name.trim().slice(0, 40);
  if (!name) {
    return { fehler: { de: "Die Vorlage braucht einen Namen.", en: "The template needs a name." } };
  }
  if (v.kacheln.length === 0) {
    return { fehler: { de: "Die Seite hat keine Kacheln.", en: "The page has no tiles." } };
  }
  const ersetzt = vorlagen.some((x) => x.name === name);
  const rest = vorlagen.filter((x) => x.name !== name);
  if (rest.length >= VORLAGEN_MAX) {
    return {
      fehler: {
        de: `H\xF6chstens ${VORLAGEN_MAX} Vorlagen; erst eine l\xF6schen.`,
        en: `At most ${VORLAGEN_MAX} templates; delete one first.`
      }
    };
  }
  return { vorlagen: [...rest, { ...structuredClone(v), name }], ersetzt };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  VORLAGEN_MAX,
  kachelnText,
  seiteAus,
  seiteEinsetzen,
  seitenText,
  seitenVon,
  vorlageSpeichern,
  vorlagenAus
});
//# sourceMappingURL=seiten.js.map
