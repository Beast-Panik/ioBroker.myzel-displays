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
var grundriss_exports = {};
__export(grundriss_exports, {
  DREHUNGEN: () => DREHUNGEN,
  GERAETE_JE_RAUM: () => GERAETE_JE_RAUM,
  RAEUME_MAX: () => RAEUME_MAX,
  RAUM_ARTEN: () => RAUM_ARTEN,
  gedreht: () => gedreht,
  geraetErkennen: () => geraetErkennen,
  geraetId: () => geraetId,
  grundrissInhalt: () => grundrissInhalt,
  gruppenInstanzen: () => gruppenInstanzen,
  istBewegung: () => istBewegung,
  istPraesenz: () => istPraesenz,
  planAus: () => planAus,
  raumId: () => raumId,
  raumPassend: () => raumPassend,
  raumVon: () => raumVon,
  raumgeraeteAus: () => raumgeraeteAus,
  vorschlag: () => vorschlag
});
module.exports = __toCommonJS(grundriss_exports);
var import_einstellungen = require("./einstellungen");
const DREHUNGEN = ["0", "90", "180", "270"];
const RAEUME_MAX = 16;
const GERAETE_JE_RAUM = 12;
const RAUM_ARTEN = ["licht", "schalter", "thermostat", "rollladen", "messwerte"];
const PUNKTE_MAX = 64;
const METER_MAX = 200;
const objekt = (w) => typeof w === "object" && w !== null && !Array.isArray(w) ? w : {};
const liste = (w) => Array.isArray(w) ? w : [];
const mass = (w) => typeof w === "number" && Number.isFinite(w) && w >= -1 && w <= METER_MAX ? w : void 0;
const punkt = (w) => {
  const [x, y] = liste(w).map(mass);
  return x !== void 0 && y !== void 0 ? [x, y] : void 0;
};
const linie = (w) => {
  const p = liste(w).map(punkt);
  return p.length >= 3 && p.length <= PUNKTE_MAX && p.every((x) => x !== void 0) ? p : void 0;
};
const rechteck = (w) => {
  const o = objekt(w);
  const [x, y, b, h] = [o.x, o.y, o.breite, o.hoehe].map(mass);
  return x !== void 0 && y !== void 0 && b !== void 0 && h !== void 0 && b > 0 && h > 0 ? { x, y, b, h } : void 0;
};
const da = (w) => w !== void 0;
function planAus(text) {
  var _a;
  if (typeof text !== "string" || !text.trim()) {
    return {};
  }
  let roh;
  try {
    roh = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return { fehler: "Der Grundriss ist kein g\xFCltiges JSON" };
  }
  const o = objekt(roh);
  if (o.einheit !== void 0 && o.einheit !== "m") {
    return { fehler: 'Der Grundriss muss in Metern angegeben sein (einheit "m")' };
  }
  const breite = mass(o.breite);
  const hoehe = mass(o.hoehe);
  if (!breite || !hoehe || breite < 1 || hoehe < 1) {
    return { fehler: "Dem Grundriss fehlen breite und hoehe" };
  }
  const aussen = linie(objekt(o.waende).aussenkante);
  if (!aussen) {
    return { fehler: "Dem Grundriss fehlt waende.aussenkante" };
  }
  const raeume = [];
  for (const r of liste(o.raeume).map(objekt)) {
    const umriss = linie(r.umriss);
    const id = typeof r.id === "string" ? r.id.trim().slice(0, 40) : "";
    if (!umriss || !id || raeume.some((x) => x.id === id)) {
      return { fehler: `Raum ${raeume.length + 1} im Grundriss braucht eine eigene id und einen umriss` };
    }
    const xs = umriss.map((p) => p[0]);
    const ys = umriss.map((p) => p[1]);
    raeume.push({
      id,
      name: (typeof r.name === "string" && r.name.trim() ? r.name.trim() : id).slice(0, 40),
      umriss,
      mitte: (_a = punkt(r.beschriftung)) != null ? _a : [
        (Math.min(...xs) + Math.max(...xs)) / 2,
        (Math.min(...ys) + Math.max(...ys)) / 2
      ]
    });
  }
  if (raeume.length === 0 || raeume.length > RAEUME_MAX) {
    return { fehler: `Der Grundriss braucht 1 bis ${RAEUME_MAX} R\xE4ume` };
  }
  return {
    plan: {
      breite,
      hoehe,
      aussen,
      raeume,
      tueren: liste(o.tueren).map((t) => rechteck(objekt(t).oeffnung)).filter(da).slice(0, 48),
      fenster: liste(o.fenster).map((f) => rechteck(objekt(f).oeffnung)).filter(da).slice(0, 48)
    }
  };
}
function gedreht(p, grad) {
  let r = p;
  for (let i = Math.max(0, DREHUNGEN.indexOf(grad)); i > 0; i--) {
    const h = r.hoehe;
    const pt = ([x, y]) => [h - y, x];
    const re = (a) => ({ x: h - a.y - a.h, y: a.x, b: a.h, h: a.b });
    r = {
      breite: h,
      hoehe: r.breite,
      aussen: r.aussen.map(pt),
      raeume: r.raeume.map((x) => ({ ...x, umriss: x.umriss.map(pt), mitte: pt(x.mitte) })),
      tueren: r.tueren.map(re),
      fenster: r.fenster.map(re)
    };
  }
  return r;
}
const cm = (m) => Math.max(0, Math.round(m * 100));
const flach = (p) => p.flatMap(([x, y]) => [cm(x), cm(y)]);
const feld = (r) => [cm(r.x), cm(r.y), cm(r.b), cm(r.h)];
const raumId = (raum) => `r${raum}`;
const geraetId = (raum, geraet) => `r${raum}g${geraet}`;
function grundrissInhalt(plan, q) {
  const p = gedreht(plan, q.tafel);
  return {
    art: q.art === "sprechen" ? "sprechen" : "grundriss",
    titel: (q.titel || (q.art === "sprechen" ? "Sprechen" : "Grundriss")).slice(0, 40),
    breite: cm(p.breite),
    hoehe: cm(p.hoehe),
    aussen: flach(p.aussen),
    raeume: p.raeume.map((r, i) => ({
      inhalt: raumId(i),
      name: r.name,
      umriss: flach(r.umriss),
      mitte: [cm(r.mitte[0]), cm(r.mitte[1])]
    })),
    tueren: p.tueren.map(feld),
    fenster: p.fenster.map(feld)
  };
}
function raumgeraeteAus(w) {
  var _a;
  const je = /* @__PURE__ */ new Map();
  const r = [];
  for (const o of liste(w).map(objekt)) {
    const raum = typeof o.raum === "string" ? o.raum : "";
    if (!raum || !RAUM_ARTEN.includes(o.art)) {
      continue;
    }
    const quelle = (0, import_einstellungen.quelleAus)({ art: o.art, titel: o.titel, dp: o.dp, dp2: o.dp2, dp3: o.dp3, dp4: o.dp4 });
    if (!quelle.dp && !quelle.dp2) {
      continue;
    }
    const n = (_a = je.get(raum)) != null ? _a : 0;
    if (n >= GERAETE_JE_RAUM) {
      continue;
    }
    je.set(raum, n + 1);
    if (quelle.art === "messwerte") {
      const m = (0, import_einstellungen.leereQuelle)("messwerte");
      m.titel = quelle.titel;
      m.zeilen[0] = { name: quelle.titel, dp: quelle.dp, dp2: quelle.dp2, erreichbar: "" };
      r.push({ raum, quelle: m });
    } else {
      r.push({ raum, quelle });
    }
  }
  return r;
}
const PRAESENZ = /\.(presence|occupancy_\d+|anwesen(d|heit))$/i;
const istPraesenz = (dp) => PRAESENZ.test(dp);
const istBewegung = (dp) => /\.(occupancy|motion|pir_detection|bewegung)$/i.test(dp);
const AUSGELASSEN = /^(alexa2|awtrix[^.]*|needalabel|info|admin)\.|^myzel-displays\.\d+\.displays\./;
function geraetErkennen(m) {
  if (AUSGELASSEN.test(m.id)) {
    return void 0;
  }
  const nach = (test) => {
    var _a, _b;
    return (_b = (_a = m.zustaende.find(test)) == null ? void 0 : _a.id) != null ? _b : "";
  };
  const rolle = (...r) => nach((z) => r.includes(z.rolle));
  const zeile = (art, dp, dp2 = "", dp3 = "", dp4 = "") => ({
    art,
    titel: m.name.slice(0, 40),
    dp,
    dp2,
    dp3,
    dp4
  });
  const letzter = (id) => id.slice(id.lastIndexOf(".") + 1);
  const schalter = nach(
    (z) => z.schreibbar && (z.typ === "boolean" || z.typ === "mixed") && /^switch(\.(light|power))?$/.test(z.rolle) && /^(state|switch|on|power|on_off)$/i.test(letzter(z.id))
  );
  const dimmer = rolle("level.dimmer");
  if (schalter && dimmer) {
    return zeile(
      "licht",
      schalter,
      dimmer,
      rolle("level.color.temperature"),
      rolle("level.color.rgb", "level.color.hue")
    );
  }
  const soll = nach((z) => z.schreibbar && z.rolle === "level.temperature");
  const ist = rolle("value.temperature");
  if (soll) {
    return zeile("thermostat", ist, soll);
  }
  const rollladen = nach((z) => z.schreibbar && /^level\.(blind|curtain)$/.test(z.rolle));
  if (rollladen) {
    return zeile(
      "rollladen",
      rollladen,
      nach((z) => z.schreibbar && /^button\.stop/.test(z.rolle))
    );
  }
  if (schalter) {
    const licht = m.zustaende.some((z) => z.rolle === "switch.light");
    return zeile(licht ? "licht" : "schalter", schalter);
  }
  const feuchte = rolle("value.humidity");
  return ist && feuchte ? zeile("messwerte", ist, feuchte) : void 0;
}
const schlicht = (s) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]/g, "");
function raumPassend(raum, namen) {
  var _a;
  const r = [schlicht(raum.name), schlicht(raum.id)];
  return (_a = namen.find((n) => r.includes(schlicht(n)))) != null ? _a : namen.find((n) => {
    const s = schlicht(n);
    return s.length >= 3 && r.some((x) => x.length >= 3 && (s.startsWith(x) || x.startsWith(s)));
  });
}
function raumVon(plan, name) {
  var _a, _b;
  const gleich = ((_a = plan == null ? void 0 : plan.raeume) != null ? _a : []).findIndex((r) => schlicht(r.name) === schlicht(name));
  const i = gleich >= 0 ? gleich : ((_b = plan == null ? void 0 : plan.raeume) != null ? _b : []).findIndex((r) => raumPassend(r, [name]) !== void 0);
  return i >= 0 ? raumId(i) : void 0;
}
const REIHENFOLGE = { messwerte: 0, thermostat: 1, licht: 2, rollladen: 3, schalter: 4 };
const ZIGBEE = /^(zigbee2mqtt\.\d+)\.(group_\d+)?/;
function gruppenInstanzen(raeume) {
  const r = /* @__PURE__ */ new Set();
  for (const g of raeume.flatMap((x) => x.geraete)) {
    const m = ZIGBEE.exec(g.id);
    if (m == null ? void 0 : m[2]) {
      r.add(m[1]);
    }
  }
  return [...r];
}
function vorschlag(plan, raeume, vorhanden, gruppen = /* @__PURE__ */ new Map()) {
  var _a, _b;
  const zeilen = [...vorhanden];
  const ohneRaum = [];
  let inGruppen = 0;
  let unklar = 0;
  const gezeigt = /* @__PURE__ */ new Set();
  for (const r of plan.raeume) {
    const name = raumPassend(
      r,
      raeume.map((x) => x.name)
    );
    for (const g of (_b = (_a = raeume.find((x) => x.name === name)) == null ? void 0 : _a.geraete) != null ? _b : []) {
      gezeigt.add(g.id);
    }
  }
  for (const z of vorhanden) {
    gezeigt.add(z.dp.slice(0, z.dp.lastIndexOf(".")));
  }
  const mitglieder = /* @__PURE__ */ new Set();
  for (const g of gruppen.values()) {
    for (const [id, m] of g != null ? g : []) {
      if (gezeigt.has(id)) {
        m.forEach((x) => mitglieder.add(x));
      }
    }
  }
  let neu = 0;
  for (const r of plan.raeume) {
    const name = raumPassend(
      r,
      raeume.map((x) => x.name)
    );
    const quelle = raeume.find((x) => x.name === name);
    if (!quelle) {
      ohneRaum.push(r.name);
      continue;
    }
    const gefunden = quelle.geraete.map((m) => {
      const g = geraetErkennen(m);
      const z = ZIGBEE.exec(m.id);
      const steht = zeilen.some((x) => (g == null ? void 0 : g.dp) && x.dp === g.dp);
      if (!g || !z || z[2] || steht) {
        return g;
      }
      if (mitglieder.has(m.id)) {
        inGruppen++;
        return void 0;
      }
      if (g.art === "licht" && gruppen.has(z[1]) && !gruppen.get(z[1])) {
        unklar++;
        return void 0;
      }
      return g;
    }).filter(da).sort((a, b) => REIHENFOLGE[a.art] - REIHENFOLGE[b.art]);
    for (const g of gefunden) {
      const imRaum = zeilen.filter((z) => z.raum === r.id);
      if (imRaum.length >= GERAETE_JE_RAUM) {
        break;
      }
      if (!imRaum.some((z) => g.dp && z.dp === g.dp || g.dp2 && z.dp2 === g.dp2)) {
        zeilen.push({ zeile: `${r.id} \xB7 ${g.titel}`, raum: r.id, ...g });
        neu++;
      }
    }
  }
  return { zeilen, neu, ohneRaum, inGruppen, unklar };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DREHUNGEN,
  GERAETE_JE_RAUM,
  RAEUME_MAX,
  RAUM_ARTEN,
  gedreht,
  geraetErkennen,
  geraetId,
  grundrissInhalt,
  gruppenInstanzen,
  istBewegung,
  istPraesenz,
  planAus,
  raumId,
  raumPassend,
  raumVon,
  raumgeraeteAus,
  vorschlag
});
//# sourceMappingURL=grundriss.js.map
