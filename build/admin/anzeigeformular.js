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
var anzeigeformular_exports = {};
__export(anzeigeformular_exports, {
  ART_NAMEN: () => ART_NAMEN,
  ausFormular: () => ausFormular,
  feedAuswahl: () => feedAuswahl,
  formular: () => formular,
  tafelAuswahl: () => tafelAuswahl,
  tonnenAuswahl: () => tonnenAuswahl
});
module.exports = __toCommonJS(anzeigeformular_exports);
var import_einstellungen = require("../inhalte/einstellungen");
var import_grundriss = require("../inhalte/grundriss");
const t = (de, en) => ({ de, en });
const ART_NAMEN = {
  leer: t("\u2013 leer \u2013", "\u2013 empty \u2013"),
  wetter: t("Wetter", "Weather"),
  tafel: t("Abfahrten (Livehub)", "Departures (Livehub)"),
  messwerte: t("Messwerte", "Measurements"),
  sonne: t("Sonne", "Sun"),
  mond: t("Mond", "Moon"),
  radio: t("Radio", "Radio"),
  text: t("Text oder Wert", "Text or value"),
  schalter: t("Schalter", "Switch"),
  licht: t("Licht", "Light"),
  thermostat: t("Thermostat", "Thermostat"),
  rollladen: t("Rollladen", "Shutter"),
  nachrichten: t("Nachrichten (RSS)", "News (RSS)"),
  abfall: t("Abfallkalender", "Waste calendar"),
  grundriss: t("Grundriss", "Floor plan")
};
const DREHUNG_NAMEN = {
  0: t("wie im Plan (0\xB0)", "as in the plan (0\xB0)"),
  90: t("90\xB0 nach rechts", "90\xB0 clockwise"),
  180: t("auf den Kopf (180\xB0)", "upside down (180\xB0)"),
  270: t("90\xB0 nach links", "90\xB0 counterclockwise")
};
const NUR_KACHEL = ["thermostat", "rollladen", "nachrichten", "grundriss"];
const NUR_START = ["mond"];
const SONNEN_NAMEN = {
  zeiten: t("Auf- und Untergang", "Sunrise and sunset"),
  kurve: t("H\xF6henkurve \xFCber 24 Stunden", "Elevation curve over 24 hours"),
  ring: t("24-Stunden-Ring", "24-hour ring")
};
const MOND_NAMEN = {
  phase: t("Phase", "Phase"),
  woche: t("Woche", "Week"),
  monat: t("Mondmonat", "Lunar month"),
  bahn: t("Bahn am Himmel", "Path across the sky"),
  himmel: t("Sonne und Mond", "Sun and moon")
};
const artAuswahl = (ohne = []) => import_einstellungen.ARTEN.filter((a) => !ohne.includes(a)).map((a) => ({ label: ART_NAMEN[a], value: a }));
function tafelAuswahl(katalog) {
  return [
    ...[1, 2, 3].map((n) => ({ label: t(`${n}. Tafel des Kontos`, `Board ${n} of the account`), value: `#${n}` })),
    ...katalog.map((k) => {
      const name = k.halt ? `${k.name} (${k.halt})` : k.name;
      return { label: t(name, name), value: k.id };
    })
  ];
}
function tonnenAuswahl(tonnen) {
  return [
    { label: t("Alle Tonnen", "All bins"), value: "" },
    ...tonnen.map((x) => ({ label: t(x.name, x.name), value: x.kennung }))
  ];
}
function feedAuswahl(quellen) {
  return [
    { label: t("Alle Quellen", "All sources"), value: "" },
    ...quellen.map((q) => ({ label: t(q, q), value: q }))
  ];
}
const ist = (feld, ...arten) => `![${arten.map((a) => `'${a}'`).join(",")}].includes(data.${feld})`;
const DP_FELDER = {
  schalter: [{ feld: "dp", label: t("An/aus", "On/off") }],
  licht: [
    { feld: "dp", label: t("An/aus", "On/off") },
    { feld: "dp2", label: t("Helligkeit (optional)", "Brightness (optional)") },
    { feld: "dp3", label: t("Wei\xDFton (optional; Kelvin, Mired oder %)", "Colour temperature (optional)") },
    { feld: "dp4", label: t("Farbe (optional; #rrggbb oder Farbton)", "Colour (optional; #rrggbb or hue)") }
  ],
  text: [
    { feld: "dp", label: t("Wert", "Value") },
    { feld: "dp2", label: t("Info darunter (optional)", "Info below (optional)") }
  ],
  thermostat: [
    { feld: "dp", label: t("Isttemperatur", "Actual temperature") },
    { feld: "dp2", label: t("Solltemperatur", "Target temperature") }
  ],
  rollladen: [
    { feld: "dp", label: t("Position (0 bis 100, 100 = offen)", "Position (0 to 100, 100 = open)") },
    { feld: "dp2", label: t("Stopp (optional)", "Stop (optional)") }
  ],
  messwerte: [
    { feld: "dp", label: t("Wert", "Value") },
    { feld: "dp2", label: t("Zusatz (optional, z. B. Feuchte)", "Extra (optional, e.g. humidity)") }
  ]
};
const MIT_TITEL = [
  "tafel",
  "messwerte",
  "sonne",
  "mond",
  "text",
  "schalter",
  "licht",
  "thermostat",
  "rollladen",
  "nachrichten",
  "abfall"
];
function dpFelder(praefix, artFeld, arten) {
  var _a;
  const felder = {};
  for (const art of arten) {
    ((_a = DP_FELDER[art]) != null ? _a : []).forEach((f, j) => {
      felder[`${praefix}${art}_${f.feld}`] = {
        type: "objectId",
        label: f.label,
        hidden: ist(artFeld, art),
        xs: 12,
        sm: 6,
        md: 6,
        ...j % 2 === 0 ? { newLine: true } : {}
      };
    });
  }
  return felder;
}
function platzFelder(i, tafeln, tonnen) {
  const p = `p${i}`;
  const art = `${p}_art`;
  const felder = {
    [`${p}_kopf`]: {
      type: "header",
      text: t(`Platz ${i + 1}: ${import_einstellungen.PLAETZE[i].name}`, `Place ${i + 1}`),
      size: 5,
      newLine: true
    },
    [art]: {
      type: "select",
      label: t("Inhalt", "Content"),
      options: artAuswahl([...NUR_KACHEL]),
      xs: 12,
      sm: 4,
      md: 3,
      newLine: true
    },
    [`${p}_titel`]: {
      type: "text",
      label: t("Titel (leer: Vorgabe)", "Title (empty: default)"),
      maxLength: 40,
      hidden: ist(art, ...MIT_TITEL),
      xs: 12,
      sm: 4,
      md: 3
    },
    [`${p}_tafel`]: {
      type: "select",
      label: t("Tafel", "Board"),
      options: tafeln,
      hidden: ist(art, "tafel"),
      xs: 12,
      sm: 4,
      md: 4
    },
    [`${p}_tonne`]: {
      type: "select",
      label: t("Tonne", "Bin"),
      options: tonnen,
      hidden: ist(art, "abfall"),
      xs: 12,
      sm: 4,
      md: 4
    },
    [`${p}_sonne`]: {
      type: "select",
      label: t("Ansicht", "View"),
      options: import_einstellungen.SONNEN_ANSICHTEN.map((a) => ({ label: SONNEN_NAMEN[a], value: a })),
      hidden: ist(art, "sonne"),
      xs: 12,
      sm: 4,
      md: 4
    },
    [`${p}_mond`]: {
      type: "select",
      label: t("Ansicht", "View"),
      options: import_einstellungen.MOND_ANSICHTEN.map((a) => ({ label: MOND_NAMEN[a], value: a })),
      hidden: ist(art, "mond"),
      xs: 12,
      sm: 4,
      md: 4
    },
    ...dpFelder(`${p}_`, art, ["schalter", "licht", "text"])
  };
  for (let j = 0; j < import_einstellungen.ZEILEN; j++) {
    const z = `${p}_z${j}`;
    const sichtbar = ist(art, "messwerte");
    felder[`${z}_name`] = {
      type: "text",
      label: t(`Zeile ${j + 1}: Name`, `Row ${j + 1}: name`),
      maxLength: 40,
      hidden: sichtbar,
      xs: 12,
      sm: 3,
      md: 2,
      newLine: true
    };
    felder[`${z}_dp`] = { type: "objectId", label: t("Wert", "Value"), hidden: sichtbar, xs: 12, sm: 3, md: 3 };
    felder[`${z}_dp2`] = {
      type: "objectId",
      label: t("Zusatz (z. B. Feuchte)", "Extra (e.g. humidity)"),
      hidden: sichtbar,
      xs: 12,
      sm: 3,
      md: 3
    };
    felder[`${z}_er`] = {
      type: "objectId",
      label: t("Erreichbar (true/false)", "Reachable (true/false)"),
      hidden: sichtbar,
      xs: 12,
      sm: 3,
      md: 3
    };
  }
  return felder;
}
function formular(e, katalog, raster = import_einstellungen.RASTER_VORGABE, vorschau, abfalltonnen = [], rssQuellen = []) {
  const tafeln = tafelAuswahl(katalog);
  const tonnen = tonnenAuswahl(abfalltonnen);
  const gewaehlt = e.kacheln.filter((k) => k.quelle.art === "nachrichten" && k.quelle.tafel).map((k) => k.quelle.tafel);
  const feeds = feedAuswahl([.../* @__PURE__ */ new Set([...rssQuellen, ...gewaehlt])].slice(0, 20));
  const start = {
    _hinweis: {
      type: "staticText",
      text: t(
        "Die Startseite beh\xE4lt ihr Myzel-Design; hier wird gew\xE4hlt, was jeder Knoten zeigt. Tippen auf einen Knoten \xF6ffnet seine Karte.",
        "The home page keeps its design; choose what each node shows."
      ),
      xs: 12
    }
  };
  import_einstellungen.PLAETZE.forEach((_, i) => Object.assign(start, platzFelder(i, tafeln, tonnen)));
  const seiten = {
    _hinweis: {
      type: "staticText",
      text: t(
        `Weitere Seiten zum Wischen, Raster ${raster.spalten} Spalten \xD7 ${raster.zeilen} Zeilen. Spalte und Zeile z\xE4hlen ab 1 von oben links. Jede Kachel aufklappen zum Bearbeiten; es erscheinen nur die Felder, die zum gew\xE4hlten Inhalt passen. Die Nummer vor jeder Kachel steht auch in der Vorschau.`,
        `More pages to swipe, grid ${raster.spalten} columns \xD7 ${raster.zeilen} rows. Column and row count from 1 at the top left. Expand a tile to edit it; only the fields that fit the chosen content are shown. The number of each tile also appears in the preview.`
      ),
      xs: 12
    },
    seitentitel: {
      type: "text",
      label: t("Namen der Seiten, durch Komma getrennt", "Page names, comma separated"),
      xs: 12
    },
    startNachSek: {
      type: "number",
      label: t(
        "Ohne Ber\xFChrung zur\xFCck zur Startseite nach (Sekunden, 0 = nie)",
        "Back to the home page without touch after (seconds, 0 = never)"
      ),
      min: 0,
      max: 3600,
      xs: 12,
      sm: 6
    },
    ...vorschau ? { _vorschau: vorschau } : {},
    kacheln: {
      type: "accordion",
      titleAttr: "kopf",
      clone: true,
      xs: 12,
      ...vorschau ? { md: 7 } : {},
      // neben der Vorschau
      items: kachelFelder(raster, tafeln, tonnen, feeds)
    }
  };
  const anzeige = {
    helligkeit: {
      type: "slider",
      label: t("Helligkeit", "Brightness"),
      min: 5,
      max: 100,
      unit: "%",
      xs: 12,
      sm: 6
    },
    akkuDimmen: {
      type: "checkbox",
      label: t("Im Akkubetrieb dunkler", "Dimmer on battery"),
      xs: 12,
      sm: 6,
      newLine: true
    },
    akkuHelligkeit: {
      type: "slider",
      label: t("Helligkeit im Akkubetrieb", "Brightness on battery"),
      min: 5,
      max: 100,
      unit: "%",
      hidden: "!data.akkuDimmen",
      xs: 12,
      sm: 6
    },
    zeitplan: {
      type: "checkbox",
      label: t("Bildschirm nur zu diesen Zeiten an, sonst weckt Antippen", "Screen only on at these times"),
      xs: 12,
      newLine: true
    },
    werktagVon: {
      type: "text",
      label: t("Montag bis Freitag von", "Mon to Fri from"),
      hidden: "!data.zeitplan",
      xs: 6,
      sm: 3,
      newLine: true,
      validator: "data.werktagVon.match(/^([01]\\d|2[0-4]):[0-5]\\d$/)"
    },
    werktagBis: {
      type: "text",
      label: t("bis", "to"),
      hidden: "!data.zeitplan",
      xs: 6,
      sm: 3,
      validator: "data.werktagBis.match(/^([01]\\d|2[0-4]):[0-5]\\d$/)"
    },
    wochenendeVon: {
      type: "text",
      label: t("Samstag und Sonntag von", "Sat and Sun from"),
      hidden: "!data.zeitplan",
      xs: 6,
      sm: 3,
      validator: "data.wochenendeVon.match(/^([01]\\d|2[0-4]):[0-5]\\d$/)"
    },
    wochenendeBis: {
      type: "text",
      label: t("bis", "to"),
      hidden: "!data.zeitplan",
      xs: 6,
      sm: 3,
      validator: "data.wochenendeBis.match(/^([01]\\d|2[0-4]):[0-5]\\d$/)"
    },
    wachSek: {
      type: "number",
      label: t("Nach Antippen an f\xFCr (Sekunden)", "On after touch for (seconds)"),
      min: 5,
      max: 3600,
      hidden: "!data.zeitplan",
      xs: 12,
      sm: 4,
      newLine: true
    },
    bewegungWeckt: {
      type: "checkbox",
      label: t("Bewegen oder Ansto\xDFen des Displays weckt den Bildschirm", "Moving the display wakes the screen"),
      hidden: "!data.zeitplan",
      xs: 12,
      newLine: true
    },
    weckDp: {
      type: "objectId",
      label: t(
        "Bewegungsmelder aus ioBroker weckt den Bildschirm (Datenpunkt, true = Bewegung)",
        "Motion sensor state that wakes the screen"
      ),
      hidden: "!data.zeitplan",
      xs: 12,
      sm: 8,
      newLine: true
    },
    _sensoren: { type: "header", text: t("Sensoren", "Sensors"), size: 5, newLine: true },
    kameraSensor: {
      type: "checkbox",
      label: t(
        "Kamera als Sensor: Anwesenheit und Raumhelligkeit (kein Bild verl\xE4sst das Display)",
        "Camera as sensor: presence and room brightness"
      ),
      xs: 12
    },
    anwesenheitWeckt: {
      type: "checkbox",
      label: t("Anwesenheit weckt den Bildschirm", "Presence wakes the screen"),
      hidden: "!data.kameraSensor",
      xs: 12,
      sm: 6,
      newLine: true
    },
    autoHelligkeit: {
      type: "checkbox",
      label: t("Helligkeit nach dem Raum richten", "Adapt brightness to the room"),
      hidden: "!data.kameraSensor",
      xs: 12,
      sm: 6
    },
    geraeusch: {
      type: "checkbox",
      label: t(
        "Ger\xE4uschpegel messen (nur der Pegel, keine Aufnahme; nicht w\xE4hrend Radio oder Durchsage)",
        "Measure noise level (level only, no recording)"
      ),
      xs: 12,
      newLine: true
    },
    ble: {
      type: "checkbox",
      label: t(
        "Bluetooth-Proxy: Sensoren in der N\xE4he (BTHome, pvvx/ATC) nach ioBroker melden",
        "Bluetooth proxy: report nearby sensors (BTHome, pvvx/ATC)"
      ),
      xs: 12,
      newLine: true
    },
    bleDurchreiche: {
      type: "checkbox",
      label: t(
        "Bluetooth-Durchreiche: freigegebene Adapter (etwa needalabel) d\xFCrfen \xFCber dieses Display Etikettendrucker ansprechen",
        "Bluetooth pass-through: allowed adapters (e.g. needalabel) may use label printers via this display"
      ),
      hidden: "!data.ble",
      xs: 12,
      newLine: true
    },
    _kamera: { type: "header", text: t("Kamera (RTSP im Heimnetz)", "Camera (RTSP)"), size: 5, newLine: true },
    kameraAn: { type: "checkbox", label: t("Kamerabild per RTSP anbieten", "Offer camera via RTSP"), xs: 12 },
    kameraBenutzer: {
      type: "text",
      label: t("Benutzer", "User"),
      maxLength: 40,
      hidden: "!data.kameraAn",
      xs: 12,
      sm: 4,
      newLine: true
    },
    kameraPasswort: {
      type: "password",
      label: t("Kennwort (leer lassen: unver\xE4ndert)", "Password (empty: unchanged)"),
      hidden: "!data.kameraAn",
      xs: 12,
      sm: 4
    },
    kameraDrehung: {
      type: "select",
      label: t("Bildlage", "Orientation"),
      options: [
        { label: t("quer wie der Sensor", "landscape"), value: 0 },
        { label: t("hochkant wie das Display", "portrait"), value: 1 },
        { label: t("180\xB0", "180\xB0"), value: 2 },
        { label: t("hochkant andersherum", "portrait, reversed"), value: 3 }
      ],
      hidden: "!data.kameraAn",
      xs: 12,
      sm: 4
    }
  };
  const data = { seitentitel: e.seitentitel.join(", ") };
  e.start.forEach((q, i) => {
    const p = `p${i}`;
    Object.assign(data, {
      [`${p}_art`]: q.art,
      [`${p}_titel`]: q.titel,
      [`${p}_tafel`]: q.art === "tafel" ? q.tafel || "#1" : "#1",
      [`${p}_tonne`]: q.art === "abfall" ? q.tafel : "",
      [`${p}_sonne`]: q.art === "sonne" && import_einstellungen.SONNEN_ANSICHTEN.find((a) => a === q.tafel) || "zeiten",
      [`${p}_mond`]: q.art === "mond" && import_einstellungen.MOND_ANSICHTEN.find((a) => a === q.tafel) || "phase",
      ...dpDaten(`${p}_`, q)
    });
    q.zeilen.forEach((z, j) => {
      Object.assign(data, {
        [`${p}_z${j}_name`]: z.name,
        [`${p}_z${j}_dp`]: z.dp,
        [`${p}_z${j}_dp2`]: z.dp2,
        [`${p}_z${j}_er`]: z.erreichbar
      });
    });
  });
  data.kacheln = e.kacheln.map((k, i) => {
    var _a, _b, _c, _d, _e;
    const q = k.quelle;
    const titel = q.art === "messwerte" ? ((_a = q.zeilen[0]) == null ? void 0 : _a.name) || q.titel : q.titel;
    return {
      kopf: kopfText(i, k.seite, k.x, k.y, q.art, titel),
      art: q.art,
      titel,
      seite: k.seite,
      x: k.x,
      y: k.y,
      b: k.b,
      h: k.h,
      tafel: q.art === "tafel" ? q.tafel || "#1" : "#1",
      tonne: q.art === "abfall" ? q.tafel : "",
      feed: q.art === "nachrichten" ? q.tafel : "",
      drehung: q.art === "grundriss" && import_grundriss.DREHUNGEN.find((g) => g === q.tafel) || "0",
      bedienung: q.art === "thermostat" && q.tafel === "regler" ? "regler" : "knoepfe",
      ...dpDaten(
        "",
        q.art === "messwerte" ? { ...q, dp: (_c = (_b = q.zeilen[0]) == null ? void 0 : _b.dp) != null ? _c : "", dp2: (_e = (_d = q.zeilen[0]) == null ? void 0 : _d.dp2) != null ? _e : "" } : q
      )
    };
  });
  const { kameraPasswort: _versteckt, ...rest } = e.anzeige;
  Object.assign(data, rest, { kameraPasswort: "" });
  return {
    schema: {
      type: "tabs",
      items: {
        _start: { type: "panel", label: t("Startseite", "Home page"), items: start },
        _seiten: {
          type: "panel",
          label: t("Weitere Seiten", "More pages"),
          items: seiten,
          // Der Reiter scrollt selbst (Dialog ohne Titel, Reiter und Knöpfe): Nur so kann die Vorschau stehen
          // bleiben, denn der Admin legt um jeden Reiter einen Rahmen mit eigenem Überlauf.
          innerStyle: { maxHeight: "max(320px, calc(100vh - 280px))", overflowY: "auto" }
        },
        _anzeige: { type: "panel", label: t("Bildschirm", "Screen"), items: anzeige }
      }
    },
    data
  };
}
const s = (w) => typeof w === "string" ? w : typeof w === "number" ? String(w) : "";
const zahl = (w, min, max, sonst) => {
  const n = typeof w === "number" ? w : Number(s(w));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : sonst;
};
function ausFormular(d, alt, verschluessele) {
  const start = import_einstellungen.PLAETZE.map((_, i) => {
    var _a, _b;
    const p = `p${i}`;
    const art = import_einstellungen.ARTEN.includes(d[`${p}_art`]) ? d[`${p}_art`] : "leer";
    return {
      art,
      titel: s(d[`${p}_titel`]).slice(0, 40),
      tafel: art === "tafel" ? s(d[`${p}_tafel`]) : art === "abfall" ? s(d[`${p}_tonne`]) : art === "sonne" ? (_a = import_einstellungen.SONNEN_ANSICHTEN.find((a) => a === d[`${p}_sonne`] && a !== "zeiten")) != null ? _a : "" : art === "mond" ? (_b = import_einstellungen.MOND_ANSICHTEN.find((a) => a === d[`${p}_mond`])) != null ? _b : "phase" : "",
      ...dpAus(d, `${p}_`, art === "messwerte" ? "leer" : art),
      zeilen: Array.from({ length: import_einstellungen.ZEILEN }, (_2, j) => ({
        name: s(d[`${p}_z${j}_name`]).slice(0, 40),
        dp: s(d[`${p}_z${j}_dp`]),
        dp2: s(d[`${p}_z${j}_dp2`]),
        erreichbar: s(d[`${p}_z${j}_er`])
      }))
    };
  });
  const kacheln = (Array.isArray(d.kacheln) ? d.kacheln : []).map((k) => {
    var _a;
    const art = import_einstellungen.ARTEN.includes(k.art) ? k.art : "leer";
    const q = (0, import_einstellungen.leereQuelle)(art);
    q.titel = MIT_TITEL.includes(art) ? s(k.titel).slice(0, 40) : "";
    const dps = dpAus(k, "", art);
    if (art === "messwerte") {
      q.zeilen[0] = { name: q.titel, dp: dps.dp, dp2: dps.dp2, erreichbar: "" };
    } else {
      Object.assign(q, dps);
    }
    q.tafel = art === "tafel" ? s(k.tafel) || "#1" : art === "abfall" ? s(k.tonne) : art === "nachrichten" ? s(k.feed).slice(0, 40) : art === "thermostat" && s(k.bedienung) === "regler" ? "regler" : art === "grundriss" ? (_a = import_grundriss.DREHUNGEN.find((g) => g === s(k.drehung))) != null ? _a : "0" : "";
    return {
      seite: zahl(k.seite, 1, import_einstellungen.SEITEN_MAX, 1),
      x: zahl(k.x, 1, 12, 1),
      y: zahl(k.y, 1, 16, 1),
      b: zahl(k.b, 1, 12, 1),
      h: zahl(k.h, 1, 16, 1),
      quelle: q
    };
  });
  const passwort = s(d.kameraPasswort);
  return {
    start,
    seitentitel: s(d.seitentitel).split(",").map((x) => x.trim().slice(0, 40)).filter((x, i, a) => x || i < a.length - 1).slice(0, import_einstellungen.SEITEN_MAX),
    kacheln,
    anzeige: {
      helligkeit: zahl(d.helligkeit, 0, 100, alt.anzeige.helligkeit),
      akkuDimmen: d.akkuDimmen === true,
      akkuHelligkeit: zahl(d.akkuHelligkeit, 0, 100, alt.anzeige.akkuHelligkeit),
      zeitplan: d.zeitplan === true,
      werktagVon: s(d.werktagVon) || alt.anzeige.werktagVon,
      werktagBis: s(d.werktagBis) || alt.anzeige.werktagBis,
      wochenendeVon: s(d.wochenendeVon) || alt.anzeige.wochenendeVon,
      wochenendeBis: s(d.wochenendeBis) || alt.anzeige.wochenendeBis,
      wachSek: zahl(d.wachSek, 5, 3600, alt.anzeige.wachSek),
      startNachSek: zahl(d.startNachSek, 0, 3600, alt.anzeige.startNachSek),
      kameraAn: d.kameraAn === true,
      kameraBenutzer: s(d.kameraBenutzer).slice(0, 40),
      kameraPasswort: passwort ? verschluessele(passwort.slice(0, 64)) : alt.anzeige.kameraPasswort,
      kameraDrehung: zahl(d.kameraDrehung, 0, 3, alt.anzeige.kameraDrehung),
      bewegungWeckt: d.bewegungWeckt !== false,
      weckDp: s(d.weckDp),
      kameraSensor: d.kameraSensor === true,
      anwesenheitWeckt: d.anwesenheitWeckt !== false,
      autoHelligkeit: d.autoHelligkeit === true,
      geraeusch: d.geraeusch === true,
      ble: d.ble === true,
      bleDurchreiche: d.ble === true && d.bleDurchreiche === true
    }
  };
}
function kachelFelder(raster, tafeln, tonnen, feeds) {
  const zahlFeld = (attr, de, en, max, neu = false) => ({
    type: "number",
    attr,
    label: t(de, en),
    min: 1,
    max,
    default: 1,
    xs: 4,
    sm: 2,
    ...neu ? { newLine: true } : {}
  });
  return [
    { type: "text", attr: "kopf", hidden: true, default: "Neue Kachel" },
    {
      type: "select",
      attr: "art",
      label: t("Inhalt", "Content"),
      options: artAuswahl(["leer", ...NUR_START]),
      default: "schalter",
      xs: 12,
      sm: 6,
      md: 4
    },
    {
      type: "text",
      attr: "titel",
      label: t("Titel (leer: Vorgabe)", "Title (empty: default)"),
      maxLength: 40,
      hidden: ist("art", ...MIT_TITEL),
      xs: 12,
      sm: 6,
      md: 4
    },
    {
      type: "select",
      attr: "tafel",
      label: t("Tafel", "Board"),
      options: tafeln,
      default: "#1",
      hidden: ist("art", "tafel"),
      xs: 12,
      sm: 6,
      md: 4
    },
    {
      type: "select",
      attr: "tonne",
      label: t("Tonne", "Bin"),
      options: tonnen,
      default: "",
      hidden: ist("art", "abfall"),
      xs: 12,
      sm: 6,
      md: 4
    },
    {
      type: "select",
      attr: "feed",
      label: t("RSS-Quelle", "RSS source"),
      options: feeds,
      default: "",
      hidden: ist("art", "nachrichten"),
      xs: 12,
      sm: 6,
      md: 4
    },
    {
      type: "select",
      attr: "bedienung",
      label: t("Bedienung auf der Kachel", "Control on the tile"),
      options: [
        { label: t("Kn\xF6pfe \u2212 und +", "Buttons \u2212 and +"), value: "knoepfe" },
        { label: t("Regler", "Slider"), value: "regler" }
      ],
      default: "knoepfe",
      hidden: ist("art", "thermostat"),
      xs: 12,
      sm: 6,
      md: 4
    },
    {
      type: "select",
      attr: "drehung",
      label: t("Plan drehen", "Rotate the plan"),
      options: import_grundriss.DREHUNGEN.map((g) => ({ label: DREHUNG_NAMEN[g], value: g })),
      default: "0",
      hidden: ist("art", "grundriss"),
      xs: 12,
      sm: 6,
      md: 4
    },
    {
      type: "staticText",
      attr: "_grundriss",
      text: t(
        "Plan und Ger\xE4te der R\xE4ume stehen in den Instanzeinstellungen, Reiter Grundriss. Ein liegender Plan passt gut auf 4 \xD7 3 Felder, ein stehender auf 4 \xD7 6. Braucht Tab5-Firmware 0.13 oder neuer.",
        "The plan and the devices of the rooms are in the instance settings, tab Floor plan. A landscape plan fits 4 \xD7 3 cells, a portrait one 4 \xD7 6. Needs Tab5 firmware 0.13 or newer."
      ),
      hidden: ist("art", "grundriss"),
      xs: 12
    },
    ...Object.entries(dpFelder("", "art", import_einstellungen.ARTEN)).map(([attr, f]) => ({ ...f, attr })),
    zahlFeld("seite", "Seite", "Page", import_einstellungen.SEITEN_MAX, true),
    zahlFeld("x", "Spalte", "Column", raster.spalten),
    zahlFeld("y", "Zeile", "Row", raster.zeilen),
    zahlFeld("b", "Breite", "Width", raster.spalten),
    zahlFeld("h", "H\xF6he", "Height", raster.zeilen)
  ];
}
function kopfText(i, seite, x, y, art, titel) {
  const name = ART_NAMEN[art].de;
  return `${i + 1} \xB7 ${name}${titel ? ` \u201E${titel}\u201C` : ""} \xB7 Seite ${seite}, Spalte ${x}, Zeile ${y}`;
}
function dpDaten(praefix, q) {
  var _a;
  const d = {};
  for (const f of (_a = DP_FELDER[q.art]) != null ? _a : []) {
    d[`${praefix}${q.art}_${f.feld}`] = q[f.feld];
  }
  return d;
}
function dpAus(d, praefix, art) {
  var _a;
  const r = { dp: "", dp2: "", dp3: "", dp4: "" };
  for (const f of (_a = DP_FELDER[art]) != null ? _a : []) {
    r[f.feld] = s(d[`${praefix}${art}_${f.feld}`]);
  }
  return r;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ART_NAMEN,
  ausFormular,
  feedAuswahl,
  formular,
  tafelAuswahl,
  tonnenAuswahl
});
//# sourceMappingURL=anzeigeformular.js.map
