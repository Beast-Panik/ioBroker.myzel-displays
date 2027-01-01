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
var geraete_exports = {};
__export(geraete_exports, {
  Geraete: () => Geraete,
  Verwaltung: () => Verwaltung
});
module.exports = __toCommonJS(geraete_exports);
var import_dm_utils = require("@iobroker/dm-utils");
var import_grenzen = require("../basis/grenzen");
var import_ablage = require("../displays/ablage");
var import_ble = require("../displays/ble");
var import_kopplungsschluessel = require("../displays/kopplungsschluessel");
var import_steuerung = require("../displays/steuerung");
var import_abbild = require("../firmware/abbild");
var import_mitgeliefert = require("../firmware/mitgeliefert");
var import_einstellungen = require("../inhalte/einstellungen");
var import_seiten = require("../inhalte/seiten");
var import_anzeigeformular = require("./anzeigeformular");
const MINUTEN = import_grenzen.GRENZEN.einmalMs / 6e4;
const T = {
  koppeln: { en: "Pair with key", de: "Mit Schl\xFCssel koppeln" },
  mitCode: { en: "Pair", de: "Koppeln" },
  ablehnen: { en: "Reject", de: "Ablehnen" },
  code: { en: "Code shown on the display", de: "Code vom Display" },
  wartet: { en: "Waiting for pairing", de: "Wartet auf Kopplung" },
  codeFalsch: { en: "Wrong code.", de: "Der Code stimmt nicht." },
  codeGesperrt: {
    en: "Wrong code three times. The display starts a new request with a new code.",
    de: "Dreimal falscher Code. Das Display stellt eine neue Anfrage mit neuem Code."
  },
  anfrageWeg: {
    en: "This display is no longer waiting. Refresh the list.",
    de: "Dieses Display wartet nicht mehr. Bitte die Liste neu laden."
  },
  entfernen: { en: "Remove", de: "Entfernen" },
  weiter: { en: "Next", de: "Weiter" },
  schluessel: { en: "Pairing key", de: "Kopplungsschl\xFCssel" },
  codeAnleitung: {
    en: "Enter the six-digit code shown on the display. It only matches if nobody sits in between.",
    de: "Den sechsstelligen Code eingeben, den das Display zeigt. Er passt nur, wenn niemand dazwischensitzt."
  },
  anleitung: {
    en: `Only needed if the display does not find ioBroker by itself (for example ioBroker in Docker without host network). 1. Copy the key. 2. Connect to the display's own WLAN (name and password are shown on the display) and open its setup page. 3. Paste the key there and save. 4. Once the display shows "Waiting for confirmation", press Next. The key is valid for ${MINUTEN} minutes and once only.`,
    de: `Nur n\xF6tig, wenn das Display ioBroker nicht von selbst findet (etwa ioBroker in Docker ohne Host-Netz). 1. Schl\xFCssel kopieren. 2. Mit dem eigenen WLAN des Displays verbinden (Name und Kennwort stehen auf dem Display) und dessen Einrichtungsseite \xF6ffnen. 3. Den Schl\xFCssel dort einf\xFCgen und speichern. 4. Sobald das Display \u201EWarte auf Best\xE4tigung\u201C zeigt, auf Weiter dr\xFCcken. Der Schl\xFCssel gilt ${MINUTEN} Minuten und nur einmal.`
  },
  warte: { en: "Waiting for the display", de: "Warte auf das Display" },
  verbunden: { en: "Connected", de: "Verbunden" },
  getrennt: { en: "Not connected", de: "Nicht verbunden" },
  laeuftNicht: {
    en: "The adapter is not running. The cause is in the log.",
    de: "Der Adapter l\xE4uft nicht. Die Ursache steht im Log."
  },
  fehler: {
    en: "That did not work. The cause is in the log.",
    de: "Das hat nicht geklappt. Die Ursache steht im Log."
  },
  keineAdresse: {
    en: "No address of the adapter is known. Please enter it in the settings.",
    de: "Keine Adresse des Adapters bekannt. Bitte in den Einstellungen eintragen."
  },
  abgelaufen: {
    en: "No display has responded. The key is no longer valid.",
    de: "Kein Display hat sich gemeldet. Der Schl\xFCssel gilt nicht mehr."
  },
  weg: {
    en: "The display has disconnected. Please pair again.",
    de: "Das Display hat die Verbindung getrennt. Bitte neu koppeln."
  },
  displayWeg: { en: "This display no longer exists.", de: "Dieses Display gibt es nicht mehr." },
  einrichten: { en: "Set up display", de: "Anzeige einrichten" },
  uebernehmen: { en: "Copy settings from another display", de: "Einstellungen von anderem Display \xFCbernehmen" },
  umbenennen: { en: "Rename", de: "Umbenennen" },
  name: { en: "Name of the display", de: "Name des Displays" },
  nameHilfe: {
    en: "For example the room. Empty: the ID. The ID itself stays the same.",
    de: "Zum Beispiel der Raum. Leer: die Kennung. Die Kennung selbst bleibt gleich."
  },
  vonDisplay: { en: "From display", de: "Von Display" },
  seiten: { en: "Copy pages and templates", de: "Seiten kopieren und Vorlagen" },
  seitenWas: { en: "What to do", de: "Was tun" },
  seiteKopieren: { en: "Copy a page to other displays", de: "Seite auf andere Displays kopieren" },
  vorlageSpeichern: { en: "Save a page as template", de: "Seite als Vorlage speichern" },
  vorlageEinsetzen: { en: "Insert a template on this display", de: "Vorlage auf diesem Display einsetzen" },
  vorlageLoeschen: { en: "Delete a template", de: "Vorlage l\xF6schen" },
  welcheSeite: { en: "Page of this display", de: "Seite dieses Displays" },
  anDisplays: { en: "To displays", de: "Auf Displays" },
  vorlagenName: {
    en: "Name of the template (empty: title of the page)",
    de: "Name der Vorlage (leer: Titel der Seite)"
  },
  welcheVorlage: { en: "Template", de: "Vorlage" },
  wohin: { en: "Where", de: "Wohin" },
  alsNeueSeite: { en: "As new page at the end", de: "Als neue Seite am Ende" },
  seitenHinweis: {
    en: 'Pages are the tile pages; the home page stays as it is. Copies use the same data points, adjust them afterwards under "Set up display". Templates are available for all displays of this instance.',
    de: "Gemeint sind die Kachelseiten, die Startseite bleibt, wie sie ist. Kopien nutzen dieselben Datenpunkte, anpassen l\xE4sst sich danach alles unter \u201EAnzeige einrichten\u201C. Vorlagen stehen allen Displays dieser Instanz zur Verf\xFCgung."
  },
  keineSeiten: {
    en: "This display has no tile pages yet and there are no templates.",
    de: "Dieses Display hat noch keine Kachelseiten, und es gibt keine Vorlagen."
  },
  keinZiel: { en: "No display selected, nothing copied.", de: "Kein Display gew\xE4hlt, nichts kopiert." },
  keinAnderes: { en: "There is no other display.", de: "Es gibt kein anderes Display." },
  neustart: { en: "Restart", de: "Neu starten" },
  bluetooth: { en: "Search Bluetooth sensors", de: "Bluetooth-Sensoren suchen" },
  bleAnleitung: {
    en: "The display searches actively for Bluetooth sensors and shows which ones the proxy can read. Other devices such as phones are not shown. The Bluetooth proxy must be switched on in the Screen tab.",
    de: "Das Display sucht aktiv nach Bluetooth-Sensoren und zeigt, welche der Proxy lesen kann. Andere Ger\xE4te wie Handys erscheinen nicht. Der Bluetooth-Proxy muss im Reiter \u201EBildschirm\u201C eingeschaltet sein."
  },
  bleDauer: { en: "Duration", de: "Dauer" },
  suchen: { en: "Search", de: "Suchen" },
  fertig: { en: "Done", de: "Fertig" },
  bleName: { en: "Name of the sensor", de: "Name des Sensors" },
  namenSpeichern: { en: "Save names", de: "Namen speichern" },
  bleNamenHinweis: {
    en: "Names apply in ioBroker and on the displays (rows without their own name). The data points stay under ble.<MAC>. Empty: the name the sensor sends. All names: instance settings, tab Bluetooth.",
    de: "Die Namen gelten in ioBroker und auf den Displays (Zeilen ohne eigenen Namen). Die Datenpunkte bleiben unter ble.<MAC>. Leer: der Name, den der Sensor sendet. Alle Namen: Instanzeinstellungen, Reiter \u201EBluetooth\u201C."
  },
  bleNichts: {
    en: "No sensors found. Is the sensor close to the display? Some sensors send only every few minutes: search longer.",
    de: "Keine Sensoren gefunden. Liegt der Sensor in der N\xE4he des Displays? Manche senden nur alle paar Minuten: l\xE4nger suchen."
  },
  firmware: { en: "Update firmware", de: "Firmware aktualisieren" },
  firmwareAnleitung: {
    en: "The firmware comes with the adapter from GitHub. The display checks the signature itself.",
    de: "Die Firmware kommt mit dem Adapter von GitHub. Die Signatur pr\xFCft das Display selbst; ein fremdes Abbild lehnt es ab."
  },
  keineFirmware: {
    en: "This adapter version brings no firmware for this display. Update the adapter from GitHub.",
    de: "Diese Adapter-Version bringt keine Firmware f\xFCr dieses Display mit. Den Adapter von GitHub aktualisieren."
  },
  ausOrdner: { en: "File from the folder firmware (tests)", de: "Datei aus dem Ordner firmware (Tests)" }
};
const MIKROFON = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#8a8a8a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>'
).toString("base64")}`;
const MONITOR = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>'
).toString("base64")}`;
const KOPIEREN = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#8a8a8a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
).toString("base64")}`;
const SEITEN = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#8a8a8a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/></svg>'
).toString("base64")}`;
const FARBE = { gut: "#00ac00", schlecht: "#ff0000", wartet: "#ff9800", update: "#ff9800" };
const KEINE = { refresh: false };
const GERAETE = { refresh: "devices" };
const KEINE_AENDERUNG = { refresh: "none" };
const vorschauFeld = (raster) => ({
  type: "imageSendTo",
  command: "vorschau",
  jsonData: `{"kacheln":\${JSON.stringify(data.kacheln || [])},"seitentitel":\${JSON.stringify(data.seitentitel || "")},"spalten":${raster.spalten},"zeilen":${raster.zeilen}}`,
  alsoDependsOn: ["kacheln", "seitentitel"],
  height: 340,
  xs: 12,
  md: 5,
  newLine: true,
  // Steht links neben den Kacheln und bleibt beim Scrollen stehen. Unter 900 px (md) stehen beide untereinander; dort
  // schiebt die Rechnung die Haltekante weit nach oben, die Vorschau scrollt also mit.
  style: { position: "sticky", top: "min(0px, calc((100vw - 900px) * 1000))", alignSelf: "flex-start" }
});
const panel = (items) => ({ type: "panel", items });
const BLUETOOTH = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#8a8a8a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7l10 10-5 5V2l5 5L7 17"/></svg>'
).toString("base64")}`;
const SUCHDAUER = [30, 60, 120];
const beschreibe = (g) => (0, import_steuerung.istSprechgeraet)(g.modell) ? `Myzel Echo, Firmware ${g.firmware}` : `${g.modell}, Firmware ${g.firmware}, ${g.breite}\xD7${g.hoehe}`;
const SPRECHGERAET_AKTIONEN = ["umbenennen", "neustart", "firmware", "entfernen"];
class Verwaltung {
  constructor(o) {
    this.o = o;
    var _a, _b;
    this.warteMs = (_a = o.warteMs) != null ? _a : import_grenzen.GRENZEN.kopplungWartenMs;
    this.taktMs = (_b = o.taktMs) != null ? _b : 3e3;
  }
  warteMs;
  taktMs;
  async geraete() {
    var _a;
    const b = this.o.betrieb();
    if (!b) {
      return [];
    }
    const liste = [];
    const mit = b.mitgeliefert ? await b.mitgeliefert() : [];
    for (const id of await b.ablage.alle()) {
      const stand = await b.ablage.stand(id);
      if (stand.art === "da") {
        const g = stand.daten.geraet;
        const neu = (_a = (0, import_mitgeliefert.neuereFuer)(mit, g.modell, g.firmware)) == null ? void 0 : _a.abbild.version;
        liste.push(this.eintrag(id, stand.daten, b.ablage.name ? await b.ablage.name(id) : id, neu));
      }
    }
    for (const anfrage of b.codekopplung.wartende()) {
      liste.push(this.wartend(anfrage));
    }
    return liste;
  }
  // Code vom Display eingeben; passt er, ist das Display gekoppelt
  mitCode(display, ctx) {
    return this.sicher(ctx, "Koppeln mit Code", GERAETE, async (b) => {
      const antwort = await ctx.showForm(
        panel({
          anleitung: { type: "staticText", text: T.codeAnleitung, xs: 12 },
          code: { type: "text", label: T.code, maxLength: 7, xs: 12 }
        }),
        {
          title: { en: `Pair display "${display}"`, de: `Display \u201E${display}\u201C koppeln` },
          data: { code: "" },
          buttons: ["cancel", { type: "apply", label: T.mitCode }]
        }
      );
      if (!antwort) {
        return GERAETE;
      }
      const ergebnis = b.codekopplung.pruefe(display, typeof antwort.code === "string" ? antwort.code : "");
      if (ergebnis.art === "fehlt") {
        await ctx.showMessage(T.anfrageWeg);
      } else if (ergebnis.art === "falsch") {
        await ctx.showMessage(ergebnis.uebrig > 0 ? T.codeFalsch : T.codeGesperrt);
      } else if (!await b.dienst.koppleMitCode(ergebnis.anfrage)) {
        await ctx.showMessage(T.weg);
      }
      return GERAETE;
    });
  }
  ablehnen(display, ctx) {
    return this.sicher(ctx, "Ablehnen", GERAETE, (b) => {
      b.codekopplung.ablehnen(display);
      return Promise.resolve(GERAETE);
    });
  }
  koppeln(ctx) {
    return this.sicher(ctx, "Display koppeln", KEINE, async (b) => {
      const adressen = b.adressen();
      if (adressen.length === 0) {
        await ctx.showMessage(T.keineAdresse);
        return KEINE;
      }
      const { geheimnis, gueltigBis } = b.kopplung.starte();
      const schluessel = (0, import_kopplungsschluessel.schluesselText)({
        adapterId: b.adapterId,
        fingerabdruck: b.fingerabdruck,
        geheimnis,
        adressen
      });
      const antwort = await ctx.showForm(
        panel({
          anleitung: { type: "staticText", text: T.anleitung, xs: 12 },
          schluessel: {
            type: "text",
            label: T.schluessel,
            readOnly: true,
            copyToClipboard: true,
            minRows: 3,
            xs: 12
          }
        }),
        {
          title: T.koppeln,
          data: { schluessel },
          buttons: ["cancel", { type: "apply", label: T.weiter }],
          ignoreApplyDisabled: true
        }
      );
      if (!antwort || Date.now() > gueltigBis) {
        b.kopplung.brichAb();
        if (antwort) {
          await ctx.showMessage(T.abgelaufen);
        }
        return KEINE;
      }
      const fortschritt = await ctx.openProgress(T.warte, { indeterminate: true });
      const anfrage = await b.kopplung.warte(this.warteMs).finally(() => fortschritt.close());
      if (!anfrage) {
        b.kopplung.brichAb();
        await ctx.showMessage(T.abgelaufen);
        return KEINE;
      }
      if (!await ctx.showConfirmation(await this.koppelnFrage(b, anfrage))) {
        b.kopplung.ablehnen(anfrage);
        return KEINE;
      }
      if (!await b.dienst.kopplungAnnehmen(anfrage)) {
        await ctx.showMessage(T.weg);
        return KEINE;
      }
      return { refresh: true };
    });
  }
  entferne(id, ctx) {
    return this.sicher(ctx, "Entfernen", GERAETE, async (b) => {
      if ((await b.ablage.stand(id)).art === "fehlt") {
        await ctx.showMessage(T.displayWeg);
        return GERAETE;
      }
      const wer = await this.benenne(b, id);
      const frage = {
        en: `Remove display "${wer}"? Its access and data points are deleted and an existing connection is closed. The display then shows "Not paired".`,
        de: `Display \u201E${wer}\u201C entfernen? Zugang und Datenpunkte werden gel\xF6scht und eine bestehende Verbindung getrennt. Das Display zeigt danach \u201ENicht gekoppelt\u201C.`
      };
      if (await ctx.showConfirmation(frage)) {
        await b.dienst.entferne(id);
      }
      return GERAETE;
    });
  }
  // Geräte mit Bildschirm außer diesem
  async andereDisplays(ablage, id) {
    const liste = [];
    for (const x of await ablage.alle()) {
      const stand = x === id ? void 0 : await ablage.stand(x);
      if (stand && !(stand.art === "da" && (0, import_steuerung.istSprechgeraet)(stand.daten.geraet.modell))) {
        liste.push(x);
      }
    }
    return liste;
  }
  eintrag(id, daten, name, update) {
    const firmware = `${this.o.namespace}.displays.${id}.info.firmware`;
    const sprechgeraet = (0, import_steuerung.istSprechgeraet)(daten.geraet.modell);
    const aktionen = [
      {
        id: "einrichten",
        icon: "settings",
        description: T.einrichten,
        handler: (geraet, ctx) => this.einrichten(geraet, ctx)
      },
      {
        id: "umbenennen",
        icon: "rename",
        description: T.umbenennen,
        handler: (geraet, ctx) => this.umbenennen(geraet, ctx)
      },
      {
        id: "uebernehmen",
        icon: KOPIEREN,
        description: T.uebernehmen,
        handler: (geraet, ctx) => this.uebernehmen(geraet, ctx)
      },
      {
        id: "seiten",
        icon: SEITEN,
        description: T.seiten,
        handler: (geraet, ctx) => this.seiten(geraet, ctx)
      },
      {
        id: "neustart",
        icon: "refresh",
        description: T.neustart,
        handler: (geraet, ctx) => this.neustart(geraet, ctx)
      },
      {
        id: "bluetooth",
        icon: BLUETOOTH,
        description: T.bluetooth,
        handler: (geraet, ctx) => this.bluetooth(geraet, ctx)
      },
      {
        id: "firmware",
        icon: "update",
        // mit Update in Signalfarbe und mit beiden Versionen im Hinweis, sonst wie die anderen Knöpfe
        ...update ? {
          description: {
            de: `Firmware aktualisieren: ${daten.geraet.firmware} \u2192 ${update}`,
            en: `Update firmware: ${daten.geraet.firmware} \u2192 ${update}`
          },
          color: "#ffffff",
          backgroundColor: FARBE.update,
          // ältere Admins (8.0) werten backgroundColor nicht aus, style aber als sx des Knopfs
          style: {
            backgroundColor: FARBE.update,
            color: "#ffffff",
            "&:hover": { backgroundColor: "#e65100" }
          }
        } : {
          description: {
            de: `Firmware ${daten.geraet.firmware}, aktuell`,
            en: `Firmware ${daten.geraet.firmware}, up to date`
          }
        },
        handler: (geraet, ctx) => this.firmware(geraet, ctx)
      },
      {
        id: "entfernen",
        icon: "delete",
        description: T.entfernen,
        handler: (geraet, ctx) => this.entferne(geraet, ctx)
      }
    ];
    return {
      id,
      identifier: id,
      name,
      icon: sprechgeraet ? MIKROFON : MONITOR,
      // Am Datenpunkt der Firmware, damit die offene Liste nach einem Update nicht die alte Version zeigt
      model: update ? {
        stateId: firmware,
        mapping: {
          [daten.geraet.firmware]: {
            de: `${beschreibe(daten.geraet)} \xB7 Update auf ${update} bereit`,
            en: `${beschreibe(daten.geraet)} \xB7 update to ${update} ready`
          },
          [update]: beschreibe({ ...daten.geraet, firmware: update })
        }
      } : beschreibe(daten.geraet),
      // eigene Update-Anzeige des Admins (Symbol auf der Karte, Filter „Update verfügbar“)
      update: {
        available: update ? { stateId: firmware, mapping: { [daten.geraet.firmware]: true } } : false,
        version: { stateId: firmware },
        ...update ? { newVersion: update } : {}
      },
      indicators: [
        {
          id: "online",
          value: { stateId: `${this.o.namespace}.displays.${id}.online` },
          hideIfEmpty: false,
          levels: [
            { value: true, icon: "fa-wifi", color: FARBE.gut, text: T.verbunden },
            { icon: "fa-unlink", color: FARBE.schlecht, text: T.getrennt }
          ]
        }
      ],
      actions: aktionen.filter((a) => !sprechgeraet || SPRECHGERAET_AKTIONEN.includes(a.id))
    };
  }
  // Startseite, Kachelseiten und Bildschirm; gespeichert in native.anzeige, der Verteiler schickt es sofort
  einrichten(id, ctx) {
    return this.sicher(ctx, "Anzeige einrichten", KEINE_AENDERUNG, async (b) => {
      var _a, _b, _c, _d, _e, _f, _g, _h;
      const stand = await b.ablage.stand(id);
      if (stand.art !== "da" || !b.ablage.anzeige || !b.ablage.setzeAnzeige) {
        await ctx.showMessage(T.displayWeg);
        return GERAETE;
      }
      const alt = (0, import_einstellungen.einstellungenAus)(await b.ablage.anzeige(id));
      const raster = (_a = stand.daten.geraet.raster) != null ? _a : import_einstellungen.RASTER_VORGABE;
      const quellstand = (_b = b.quellen) == null ? void 0 : _b.call(b);
      const { schema, data } = (0, import_anzeigeformular.formular)(
        alt,
        (_c = quellstand == null ? void 0 : quellstand.katalog) != null ? _c : [],
        raster,
        vorschauFeld(raster),
        (_e = (_d = quellstand == null ? void 0 : quellstand.abfall) == null ? void 0 : _d.tonnen) != null ? _e : [],
        [
          ...new Set(
            [...(_g = (_f = b.feedNamen) == null ? void 0 : _f.call(b)) != null ? _g : [], ...((_h = quellstand == null ? void 0 : quellstand.ticker) != null ? _h : []).map((m) => m.quelle)].filter(Boolean)
          )
        ]
      );
      const wer = await this.benenne(b, id);
      const neu = await ctx.showForm(schema, {
        data,
        title: { de: `Anzeige von ${wer} einrichten`, en: `Set up display ${wer}` },
        maxWidth: "xl"
      });
      if (!neu) {
        return KEINE_AENDERUNG;
      }
      const e = (0, import_anzeigeformular.ausFormular)(neu, alt);
      await b.ablage.setzeAnzeige(id, (0, import_einstellungen.einstellungenAus)(e));
      return KEINE_AENDERUNG;
    });
  }
  umbenennen(id, ctx) {
    return this.sicher(ctx, "Umbenennen", KEINE_AENDERUNG, async (b) => {
      if (!b.ablage.name || !b.ablage.setzeName || (await b.ablage.stand(id)).art !== "da") {
        await ctx.showMessage(T.displayWeg);
        return KEINE_AENDERUNG;
      }
      const alt = await b.ablage.name(id);
      const antwort = await ctx.showForm(
        {
          type: "panel",
          items: {
            name: {
              type: "text",
              label: T.name,
              help: T.nameHilfe,
              maxLength: import_ablage.NAME_LAENGE,
              xs: 12
            }
          }
        },
        {
          data: { name: alt === id ? "" : alt },
          title: { de: `${T.umbenennen.de}: ${id}`, en: `${T.umbenennen.en}: ${id}` }
        }
      );
      if (!antwort) {
        return KEINE_AENDERUNG;
      }
      const neu = (0, import_ablage.nameAus)(antwort.name, id);
      if (neu === alt) {
        return KEINE_AENDERUNG;
      }
      await b.ablage.setzeName(id, neu);
      return GERAETE;
    });
  }
  // Einstellungen eines anderen Displays übernehmen, etwa für mehrere Tab5 mit gleicher Aufgabe
  uebernehmen(id, ctx) {
    return this.sicher(ctx, "Einstellungen \xFCbernehmen", KEINE_AENDERUNG, async (b) => {
      if (!b.ablage.anzeige || !b.ablage.setzeAnzeige) {
        return KEINE_AENDERUNG;
      }
      const andere = await this.andereDisplays(b.ablage, id);
      if (andere.length === 0) {
        await ctx.showMessage(T.keinAnderes);
        return KEINE_AENDERUNG;
      }
      const antwort = await ctx.showForm(
        {
          type: "panel",
          items: {
            von: {
              type: "select",
              label: T.vonDisplay,
              options: await Promise.all(
                andere.map(async (a) => {
                  const n = b.ablage.name ? await b.ablage.name(a) : a;
                  const text = n === a ? a : `${n} (${a})`;
                  return { label: { de: text, en: text }, value: a };
                })
              ),
              xs: 12
            }
          }
        },
        { data: { von: andere[0] }, title: T.uebernehmen }
      );
      const von = typeof (antwort == null ? void 0 : antwort.von) === "string" ? antwort.von : "";
      if (!andere.includes(von)) {
        return KEINE_AENDERUNG;
      }
      await b.ablage.setzeAnzeige(id, (0, import_einstellungen.einstellungenAus)(await b.ablage.anzeige(von)));
      await ctx.showMessage({ de: `Einstellungen von ${von} \xFCbernommen.`, en: `Settings copied from ${von}.` });
      return KEINE_AENDERUNG;
    });
  }
  // Einzelne Kachelseiten auf andere Displays kopieren, als Vorlage speichern und Vorlagen einsetzen
  seiten(id, ctx) {
    return this.sicher(ctx, "Seiten kopieren", KEINE_AENDERUNG, async (b) => {
      var _a, _b, _c, _d, _e, _f, _g;
      const a = b.ablage;
      if (!a.anzeige || !a.setzeAnzeige || !a.vorlagen || !a.setzeVorlagen) {
        return KEINE_AENDERUNG;
      }
      const e = (0, import_einstellungen.einstellungenAus)(await a.anzeige(id));
      const seiten = (0, import_seiten.seitenVon)(e).filter((s) => s.kacheln > 0);
      const vorlagen = (0, import_seiten.vorlagenAus)(await a.vorlagen());
      const andere = await this.andereDisplays(a, id);
      const benannt = await Promise.all(
        andere.map(async (x) => {
          const n = a.name ? await a.name(x) : x;
          return n === x ? x : `${n} (${x})`;
        })
      );
      const aktionen = [
        ...seiten.length > 0 && andere.length > 0 ? [{ value: "kopieren", label: T.seiteKopieren }] : [],
        ...seiten.length > 0 ? [{ value: "speichern", label: T.vorlageSpeichern }] : [],
        ...vorlagen.length > 0 ? [
          { value: "einsetzen", label: T.vorlageEinsetzen },
          { value: "loeschen", label: T.vorlageLoeschen }
        ] : []
      ];
      if (aktionen.length === 0) {
        await ctx.showMessage(seiten.length > 0 ? T.keinAnderes : T.keineSeiten);
        return KEINE_AENDERUNG;
      }
      const bei = (...was) => `![${was.map((w) => `'${w}'`).join(",")}].includes(data.aktion)`;
      const gleich = (x) => ({ de: x, en: x });
      const items = {
        aktion: { type: "select", label: T.seitenWas, options: aktionen, xs: 12 },
        seite: {
          type: "select",
          label: T.welcheSeite,
          options: seiten.map((s) => ({ value: String(s.nr), label: (0, import_seiten.seitenText)(s) })),
          hidden: bei("kopieren", "speichern"),
          xs: 12
        },
        _ziele: { type: "header", text: T.anDisplays, size: 5, hidden: bei("kopieren"), xs: 12 },
        ...Object.fromEntries(
          benannt.map((n, i) => [
            `ziel${i}`,
            { type: "checkbox", label: gleich(n), hidden: bei("kopieren"), xs: 12, sm: 6 }
          ])
        ),
        name: { type: "text", label: T.vorlagenName, maxLength: 40, hidden: bei("speichern"), xs: 12 },
        vorlage: {
          type: "select",
          label: T.welcheVorlage,
          options: vorlagen.map((v) => ({
            value: v.name,
            label: {
              de: `${v.name} (${(0, import_seiten.kachelnText)(v.kacheln.length).de})`,
              en: `${v.name} (${(0, import_seiten.kachelnText)(v.kacheln.length).en})`
            }
          })),
          hidden: bei("einsetzen", "loeschen"),
          xs: 12
        },
        wohin: {
          type: "select",
          label: T.wohin,
          options: [
            { value: "neu", label: T.alsNeueSeite },
            ...Array.from({ length: import_einstellungen.SEITEN_MAX }, (_, i) => ({
              value: String(i + 1),
              label: { de: `Seite ${i + 1} ersetzen`, en: `Replace page ${i + 1}` }
            }))
          ],
          hidden: bei("kopieren", "einsetzen"),
          xs: 12
        },
        _hinweis: { type: "staticText", text: T.seitenHinweis, xs: 12, newLine: true }
      };
      const antwort = await ctx.showForm(panel(items), {
        data: {
          aktion: aktionen[0].value,
          seite: String((_b = (_a = seiten[0]) == null ? void 0 : _a.nr) != null ? _b : ""),
          name: "",
          vorlage: (_d = (_c = vorlagen[0]) == null ? void 0 : _c.name) != null ? _d : "",
          wohin: "neu"
        },
        title: T.seiten
      });
      if (!antwort) {
        return KEINE_AENDERUNG;
      }
      const aktion = String((_e = antwort.aktion) != null ? _e : "");
      const nr = Number(antwort.seite);
      const seite = seiten.find((s) => s.nr === nr);
      const wohinRoh = String((_f = antwort.wohin) != null ? _f : "neu");
      const wohin = wohinRoh === "neu" ? "neu" : Number(wohinRoh);
      const vorlage = vorlagen.find((v) => v.name === antwort.vorlage);
      if (aktion === "kopieren" && seite) {
        const ziele = andere.filter((_, i) => antwort[`ziel${i}`] === true);
        if (ziele.length === 0) {
          await ctx.showMessage(T.keinZiel);
          return KEINE_AENDERUNG;
        }
        const v = (0, import_seiten.seiteAus)(e, seite.nr);
        const plan = await Promise.all(
          ziele.map(async (z) => {
            var _a2, _b2;
            const stand = await a.stand(z);
            const raster = stand.art === "da" ? (_a2 = stand.daten.geraet.raster) != null ? _a2 : import_einstellungen.RASTER_VORGABE : import_einstellungen.RASTER_VORGABE;
            const draussen = v.kacheln.filter((k) => k.x > raster.spalten || k.y > raster.zeilen).length;
            const name = benannt[andere.indexOf(z)];
            return {
              z,
              name,
              draussen,
              r: (0, import_seiten.seiteEinsetzen)((0, import_einstellungen.einstellungenAus)(await ((_b2 = a.anzeige) == null ? void 0 : _b2.call(a, z))), v, wohin)
            };
          })
        );
        const ersetzen = plan.flatMap(
          (p) => "e" in p.r && p.r.ersetzt > 0 ? [{ name: p.name, nr: p.r.nr, k: (0, import_seiten.kachelnText)(p.r.ersetzt) }] : []
        );
        if (ersetzen.length > 0 && !await ctx.showConfirmation({
          de: `Ersetzt wird: ${ersetzen.map((x) => `${x.name}: Seite ${x.nr} (${x.k.de})`).join("; ")}. Fortfahren?`,
          en: `This replaces: ${ersetzen.map((x) => `${x.name}: page ${x.nr} (${x.k.en})`).join("; ")}. Continue?`
        })) {
          return KEINE_AENDERUNG;
        }
        const zeilen = { de: [], en: [] };
        for (const p of plan) {
          if ("fehler" in p.r) {
            zeilen.de.push(`${p.name} nicht kopiert: ${p.r.fehler.de}`);
            zeilen.en.push(`${p.name} not copied: ${p.r.fehler.en}`);
            continue;
          }
          await a.setzeAnzeige(p.z, p.r.e);
          const raus = (0, import_seiten.kachelnText)(p.draussen);
          zeilen.de.push(
            `Auf ${p.name} als Seite ${p.r.nr} kopiert.${p.draussen > 0 ? ` ${raus.de} au\xDFerhalb des Rasters, nicht sichtbar.` : ""}`
          );
          zeilen.en.push(
            `Copied to ${p.name} as page ${p.r.nr}.${p.draussen > 0 ? ` ${raus.en} outside the grid, not visible.` : ""}`
          );
        }
        this.o.log.info(`Seite ${seite.nr} von ${id} kopiert auf ${plan.length} Display(s)`);
        const st = (0, import_seiten.seitenText)(seite);
        await ctx.showMessage({
          de: `${st.de}: ${zeilen.de.join(" ")}`,
          en: `${st.en}: ${zeilen.en.join(" ")}`
        });
        return KEINE_AENDERUNG;
      }
      if (aktion === "speichern" && seite) {
        const name = (String((_g = antwort.name) != null ? _g : "").trim() || seite.titel || `Seite ${seite.nr}`).slice(0, 40);
        if (vorlagen.some((v) => v.name === name) && !await ctx.showConfirmation({
          de: `Die Vorlage \u201E${name}\u201C gibt es schon. Ersetzen?`,
          en: `The template "${name}" already exists. Replace it?`
        })) {
          return KEINE_AENDERUNG;
        }
        const r = (0, import_seiten.vorlageSpeichern)(vorlagen, (0, import_seiten.seiteAus)(e, seite.nr, name));
        if ("fehler" in r) {
          await ctx.showMessage(r.fehler);
          return KEINE_AENDERUNG;
        }
        await a.setzeVorlagen(r.vorlagen);
        const st = (0, import_seiten.seitenText)(seite);
        await ctx.showMessage({
          de: `${st.de} als Vorlage \u201E${name}\u201C gespeichert.`,
          en: `${st.en} saved as template "${name}".`
        });
        return KEINE_AENDERUNG;
      }
      if (aktion === "einsetzen" && vorlage) {
        const r = (0, import_seiten.seiteEinsetzen)(e, vorlage, wohin);
        if ("fehler" in r) {
          await ctx.showMessage(r.fehler);
          return KEINE_AENDERUNG;
        }
        if (r.ersetzt > 0 && !await ctx.showConfirmation({
          de: `Seite ${r.nr} (${(0, import_seiten.kachelnText)(r.ersetzt).de}) wird durch die Vorlage ersetzt. Fortfahren?`,
          en: `Page ${r.nr} (${(0, import_seiten.kachelnText)(r.ersetzt).en}) will be replaced by the template. Continue?`
        })) {
          return KEINE_AENDERUNG;
        }
        await a.setzeAnzeige(id, r.e);
        await ctx.showMessage({
          de: `Vorlage \u201E${vorlage.name}\u201C als Seite ${r.nr} eingesetzt.`,
          en: `Template "${vorlage.name}" inserted as page ${r.nr}.`
        });
        return KEINE_AENDERUNG;
      }
      if (aktion === "loeschen" && vorlage) {
        if (!await ctx.showConfirmation({
          de: `Vorlage \u201E${vorlage.name}\u201C l\xF6schen?`,
          en: `Delete template "${vorlage.name}"?`
        })) {
          return KEINE_AENDERUNG;
        }
        await a.setzeVorlagen(vorlagen.filter((v) => v.name !== vorlage.name));
        await ctx.showMessage({
          de: `Vorlage \u201E${vorlage.name}\u201C gel\xF6scht.`,
          en: `Template "${vorlage.name}" deleted.`
        });
      }
      return KEINE_AENDERUNG;
    });
  }
  neustart(id, ctx) {
    return this.sicher(ctx, "Neu starten", KEINE_AENDERUNG, async (b) => {
      var _a, _b;
      const wer = await this.benenne(b, id);
      if (!b.verteiler || !await ctx.showConfirmation({ de: `Display ${wer} neu starten?`, en: `Restart display ${wer}?` })) {
        return KEINE_AENDERUNG;
      }
      const r = await b.verteiler.befehl(id, { neustart: true });
      if (!r.ok) {
        await ctx.showMessage({
          de: `Nicht neu gestartet: ${(_a = r.text) != null ? _a : ""}`,
          en: `Not restarted: ${(_b = r.text) != null ? _b : ""}`
        });
      }
      return KEINE_AENDERUNG;
    });
  }
  // Bluetooth-Sensoren in der Nähe suchen und zeigen, wie der Proxy sie liest (KONZEPT-DISPLAYS.md A8)
  bluetooth(id, ctx) {
    return this.sicher(ctx, "Bluetooth", KEINE_AENDERUNG, async (b) => {
      var _a, _b, _c, _d, _e;
      const wer = await this.benenne(b, id);
      if (!b.verteiler) {
        await ctx.showMessage(T.displayWeg);
        return KEINE_AENDERUNG;
      }
      const wahl = await ctx.showForm(
        panel({
          anleitung: { type: "staticText", text: T.bleAnleitung, xs: 12 },
          sek: {
            type: "select",
            label: T.bleDauer,
            options: SUCHDAUER.map((s) => ({ label: { de: `${s} Sekunden`, en: `${s} seconds` }, value: s })),
            xs: 12
          }
        }),
        {
          title: { de: `Bluetooth-Sensoren bei ${wer} suchen`, en: `Search Bluetooth sensors near ${wer}` },
          data: { sek: SUCHDAUER[0] },
          buttons: ["cancel", { type: "apply", label: T.suchen }],
          ignoreApplyDisabled: true
        }
      );
      if (!wahl) {
        return KEINE_AENDERUNG;
      }
      const sek = SUCHDAUER.includes(Number(wahl.sek)) ? Number(wahl.sek) : SUCHDAUER[0];
      const titel = {
        de: `Das Display sucht ${sek} Sekunden \u2026`,
        en: `The display searches for ${sek} seconds \u2026`
      };
      const fortschritt = await ctx.openProgress(titel, { indeterminate: false, value: 0 });
      const start = Date.now();
      let fertig = false;
      const suche = b.verteiler.bleSuche(id, sek).finally(() => fertig = true);
      try {
        while (!fertig) {
          await Promise.race([suche, new Promise((r2) => setTimeout(r2, this.taktMs))]);
          if (!fertig) {
            const value = Math.min(100, Math.round((Date.now() - start) / 10 / sek));
            await fortschritt.update({ title: titel, indeterminate: false, value });
          }
        }
      } finally {
        await fortschritt.close();
      }
      const r = await suche;
      if (!r.ok || !r.geraete) {
        await ctx.showMessage({ de: `Keine Suche: ${(_a = r.text) != null ? _a : ""}`, en: `No search: ${(_b = r.text) != null ? _b : ""}` });
        return KEINE_AENDERUNG;
      }
      const funde = [...r.geraete].sort((a, c) => c.rssi - a.rssi);
      const items = {};
      const data = {};
      const namen = /* @__PURE__ */ new Map();
      if (funde.length === 0) {
        items._leer = { type: "staticText", text: T.bleNichts, xs: 12 };
      }
      for (const [i, f] of funde.entries()) {
        const d = (0, import_ble.fundBeschreiben)(f, this.o.namespace);
        const bisher = b.ble ? await b.ble.name(f.mac) : void 0;
        items[`_k${i}`] = { type: "header", text: (_c = bisher == null ? void 0 : bisher.name) != null ? _c : d.titel, size: 5, xs: 12 };
        items[`_z${i}`] = { type: "staticText", text: d.zeile, xs: 12 };
        items[`_h${i}`] = { type: "staticText", text: d.hinweis, xs: 12 };
        if (d.lesbar && b.ble) {
          namen.set(i, (_d = bisher == null ? void 0 : bisher.eigen) != null ? _d : "");
          data[`name${i}`] = (_e = bisher == null ? void 0 : bisher.eigen) != null ? _e : "";
          items[`name${i}`] = { type: "text", label: T.bleName, maxLength: import_ble.BLE_NAME_LAENGE, xs: 12, sm: 8 };
        }
      }
      if (namen.size > 0) {
        items._namen = { type: "staticText", text: T.bleNamenHinweis, xs: 12, newLine: true };
      }
      const antwort = await ctx.showForm(panel(items), {
        data,
        title: {
          de: `Bluetooth bei ${wer}: ${funde.length} ${funde.length === 1 ? "Sensor" : "Sensoren"}`,
          en: `Bluetooth near ${wer}: ${funde.length} ${funde.length === 1 ? "sensor" : "sensors"}`
        },
        buttons: namen.size > 0 ? ["cancel", { type: "apply", label: T.namenSpeichern }] : [{ type: "apply", label: T.fertig }],
        ignoreApplyDisabled: true
      });
      if (!antwort || !b.ble || namen.size === 0) {
        return KEINE_AENDERUNG;
      }
      for (const [i, alt] of namen) {
        const neu = typeof antwort[`name${i}`] === "string" ? antwort[`name${i}`].trim() : "";
        if (neu !== alt) {
          await b.ble.setzeName(funde[i].mac, neu);
        }
      }
      return KEINE_AENDERUNG;
    });
  }
  // Abbild aus dem Dateispeicher wählen, prüfen und dem Display anbieten (KONZEPT-DISPLAYS.md 0.3)
  firmware(id, ctx) {
    return this.sicher(ctx, "Firmware", KEINE_AENDERUNG, async (b) => {
      var _a, _b;
      const stand = await b.ablage.stand(id);
      if (stand.art !== "da" || !b.verteiler || !b.firmware || !b.lies) {
        await ctx.showMessage(T.displayWeg);
        return KEINE_AENDERUNG;
      }
      if (!b.dienst.verbunden(id)) {
        await ctx.showMessage({ de: "Das Display ist nicht verbunden.", en: "The display is not connected." });
        return KEINE_AENDERUNG;
      }
      const wer = await this.benenne(b, id);
      const mit = (b.mitgeliefert ? await b.mitgeliefert() : []).filter(
        (m) => m.abbild.modell === stand.daten.geraet.modell
      );
      const laeuft = stand.daten.geraet.firmware;
      const neu = (0, import_mitgeliefert.neuereFuer)(mit, stand.daten.geraet.modell, laeuft);
      const optionen = [
        ...mit.map((m) => {
          const v = m.abbild.version;
          const vgl = (0, import_abbild.vergleicheVersion)(v, laeuft);
          const art = vgl > 0 ? { de: "neu", en: "new" } : vgl === 0 ? { de: "installiert", en: "installed" } : { de: "\xE4lter", en: "older" };
          return {
            label: { de: `${v} \xB7 mitgeliefert, ${art.de}`, en: `${v} \xB7 included, ${art.en}` },
            value: `mit:${m.datei}`
          };
        }),
        { label: T.ausOrdner, value: "ordner" }
      ];
      const kopf = neu ? { de: `Update ${laeuft} \u2192 ${neu.abbild.version}`, en: `Update ${laeuft} \u2192 ${neu.abbild.version}` } : { de: `Firmware ${laeuft} ist aktuell`, en: `Firmware ${laeuft} is up to date` };
      const stand2 = neu ? {
        de: `Installiert ist ${laeuft}. Mit dem Adapter kommt ${neu.abbild.version}.`,
        en: `Installed is ${laeuft}. The adapter brings ${neu.abbild.version}.`
      } : {
        de: `Installiert ist ${laeuft}. Der Adapter bringt keine neuere Firmware mit.`,
        en: `Installed is ${laeuft}. The adapter brings no newer firmware.`
      };
      const antwort = await ctx.showForm(
        {
          type: "panel",
          items: {
            _kopf: { type: "header", text: kopf, size: 2, xs: 12 },
            _stand: { type: "staticText", text: stand2, xs: 12 },
            _hinweis: {
              type: "staticText",
              text: mit.length ? T.firmwareAnleitung : T.keineFirmware,
              xs: 12
            },
            quelle: {
              type: "select",
              label: { de: "Firmware", en: "Firmware" },
              options: optionen,
              xs: 12
            },
            datei: {
              type: "file",
              label: { de: "Firmware-Abbild (.myz)", en: "Firmware image (.myz)" },
              limitPath: `${this.o.namespace}/firmware`,
              filterFiles: ["myz"],
              allowUpload: true,
              allowCreateFolder: false,
              hidden: "data.quelle !== 'ordner'",
              xs: 12
            },
            aelter: {
              type: "checkbox",
              label: { de: "Auch eine \xE4ltere Version zulassen", en: "Allow an older version" },
              xs: 12
            }
          }
        },
        {
          data: { quelle: optionen[0].value, datei: "", aelter: false },
          title: { de: `Firmware f\xFCr ${wer}`, en: `Firmware for ${wer}` },
          // Die vorgewählte mitgelieferte Firmware gilt sonst nicht als Änderung, und OK bliebe gesperrt
          applyDisabledRule: "data.quelle === 'ordner' && !data.datei"
        }
      );
      const quelle = typeof (antwort == null ? void 0 : antwort.quelle) === "string" ? antwort.quelle : "";
      const gewaehlt = mit.find((m) => `mit:${m.datei}` === quelle);
      const datei = typeof (antwort == null ? void 0 : antwort.datei) === "string" ? antwort.datei : "";
      if (!gewaehlt && (quelle !== "ordner" || !datei)) {
        return KEINE_AENDERUNG;
      }
      let daten;
      try {
        daten = gewaehlt ? await gewaehlt.lies() : await b.lies(datei);
      } catch {
        await ctx.showMessage({ de: "Datei nicht lesbar.", en: "File not readable." });
        return KEINE_AENDERUNG;
      }
      let abbild;
      try {
        abbild = (0, import_abbild.leseAbbild)(daten);
      } catch (e) {
        await ctx.showMessage({ de: e.message, en: e.message });
        return KEINE_AENDERUNG;
      }
      const g = stand.daten.geraet;
      if (abbild.modell !== g.modell) {
        await ctx.showMessage({
          de: `Das Abbild ist f\xFCr ${abbild.modell}, das Display ist ein ${g.modell}.`,
          en: `The image is for ${abbild.modell}, the display is a ${g.modell}.`
        });
        return KEINE_AENDERUNG;
      }
      if ((0, import_abbild.vergleicheVersion)(abbild.version, g.firmware) <= 0 && (antwort == null ? void 0 : antwort.aelter) !== true) {
        await ctx.showMessage({
          de: `Version ${abbild.version} ist nicht neuer als ${g.firmware}. F\xFCr eine \xE4ltere Version das H\xE4kchen setzen.`,
          en: `Version ${abbild.version} is not newer than ${g.firmware}.`
        });
        return KEINE_AENDERUNG;
      }
      const mb = (abbild.groesse / (1024 * 1024)).toFixed(1);
      const frage = {
        de: `Firmware f\xFCr ${wer} aufspielen: ${g.firmware} \u2192 ${abbild.version} (${mb.replace(".", ",")} MB)? Das Display l\xE4dt sie, pr\xFCft die Signatur und startet neu. Meldet es sich danach nicht innerhalb von 3 Minuten beim Adapter, startet es wieder mit ${g.firmware}.`,
        en: `Install firmware on ${wer}: ${g.firmware} \u2192 ${abbild.version} (${mb} MB)? The display downloads it, checks the signature and restarts. If it does not report back to the adapter within 3 minutes, it starts ${g.firmware} again.`
      };
      if (!await ctx.showConfirmation(frage)) {
        return KEINE_AENDERUNG;
      }
      const angebot = b.firmware.biete(id, daten);
      const r = await b.verteiler.befehl(id, { update: angebot });
      if (!r.ok) {
        b.firmware.abbrechen(id);
        await ctx.showMessage({ de: `Abgelehnt: ${(_a = r.text) != null ? _a : ""}`, en: `Refused: ${(_b = r.text) != null ? _b : ""}` });
        return KEINE_AENDERUNG;
      }
      const fehler = await this.updateAbwarten(b, b.firmware, ctx, id, wer, g.firmware, abbild.version);
      if (fehler) {
        await ctx.showMessage(fehler);
      }
      return GERAETE;
    });
  }
  // Zeigt den Fortschritt, bis sich das Display mit der neuen Firmware meldet. Das Update läuft auch weiter, wenn der
  // Admin geschlossen wird.
  async updateAbwarten(b, firmware, ctx, id, wer, vorher, version) {
    var _a, _b, _c, _d, _e;
    const title = { de: `Firmware ${version} f\xFCr ${wer}`, en: `Firmware ${version} for ${wer}` };
    const anzeige = await ctx.openProgress(title, { indeterminate: false, value: 0 });
    const ende = Date.now() + ((_a = this.o.updateMs) != null ? _a : 5 * 6e4);
    let getrennt = false;
    try {
      while (Date.now() < ende) {
        const s = firmware.stand(id);
        if ((s == null ? void 0 : s.stand) === "fehler") {
          return {
            de: `Update abgebrochen: ${(_b = s.text) != null ? _b : ""}`,
            en: `Update cancelled: ${(_d = (_c = s.en) != null ? _c : s.text) != null ? _d : ""}`
          };
        }
        if ((s == null ? void 0 : s.stand) === "fertig") {
          const verbunden = b.dienst.verbunden(id);
          getrennt || (getrennt = !verbunden);
          const jetzt = await b.ablage.stand(id);
          const laeuft = jetzt.art === "da" ? jetzt.daten.geraet.firmware : void 0;
          if (verbunden && laeuft === version && (getrennt || vorher !== version)) {
            return void 0;
          }
          if (verbunden && getrennt && laeuft) {
            return {
              de: `Das Display l\xE4uft wieder mit ${laeuft}.`,
              en: `The display is back on ${laeuft}.`
            };
          }
          await anzeige.update({
            title,
            indeterminate: true,
            label: { de: "Startet neu", en: "Restarting" }
          });
        } else {
          const value = (_e = s == null ? void 0 : s.prozent) != null ? _e : 0;
          await anzeige.update({ title, indeterminate: false, value, label: `${value} %` });
        }
        await new Promise((r) => setTimeout(r, Math.min(this.taktMs, 1e3)));
      }
    } finally {
      await anzeige.close();
    }
    return {
      de: "Das Display hat sich nach dem Update noch nicht gemeldet. Den Stand zeigt der Datenpunkt update.stand.",
      en: "The display has not reported back after the update yet. See the data point update.stand."
    };
  }
  // Eigene ID, damit ein schon gekoppeltes Display, das neu gekoppelt werden will, nicht mit sich selbst kollidiert
  wartend(anfrage) {
    const { display, geraet } = anfrage.nachricht;
    return {
      id: `neu:${display}`,
      identifier: display,
      name: display,
      icon: MONITOR,
      model: `${beschreibe(geraet)} \xB7 ${anfrage.verbindung.herkunft.adresse}`,
      indicators: [
        {
          id: "kopplung",
          value: "wartet",
          hideIfEmpty: false,
          levels: [{ value: "wartet", icon: "fa-link", color: FARBE.wartet, text: T.wartet }]
        }
      ],
      actions: [
        {
          id: "koppeln",
          icon: "pairDevice",
          description: T.mitCode,
          handler: (_, ctx) => this.mitCode(display, ctx)
        },
        {
          id: "ablehnen",
          icon: "delete",
          description: T.ablehnen,
          handler: (_, ctx) => this.ablehnen(display, ctx)
        }
      ]
    };
  }
  // Mit Adresse und Gerät: Hat jemand anderes den Schlüssel abgegriffen, fällt es hier auf, nicht erst danach. Die ID
  // steht auch auf dem Display.
  async koppelnFrage(b, anfrage) {
    const { display, geraet } = anfrage.nachricht;
    const von = `${anfrage.verbindung.herkunft.adresse}, ${beschreibe(geraet)}`;
    const ersetzt = (await b.ablage.stand(display)).art !== "fehlt";
    return ersetzt ? {
      en: `Pair display "${display}" (${von})? It is already paired: the previous pairing is replaced. If it was not just set up again, cancel.`,
      de: `Display \u201E${display}\u201C (${von}) koppeln? Es ist schon gekoppelt: Die bisherige Kopplung wird ersetzt. Wurde es nicht gerade neu eingerichtet, abbrechen.`
    } : {
      en: `Pair display "${display}" (${von})? Compare the ID with the one shown on the display.`,
      de: `Display \u201E${display}\u201C (${von}) koppeln? Die ID mit der auf dem Display vergleichen.`
    };
  }
  // Ein Fehler darf den Dialog im Admin nicht offen hängen lassen: dm-utils schickt dann kein Ergebnis.
  // In Abfragen: „Wohnzimmer (tab5-e2d601)“, ohne eigenen Namen nur die Kennung
  async benenne(b, id) {
    const name = b.ablage.name ? await b.ablage.name(id) : id;
    return name === id ? id : `${name} (${id})`;
  }
  async sicher(ctx, was, sonst, schritt) {
    const b = this.o.betrieb();
    try {
      if (!b) {
        await ctx.showMessage(T.laeuftNicht);
        return sonst;
      }
      return await schritt(b);
    } catch (fehler) {
      this.o.log.error(`Ger\xE4temanager, ${was}: ${fehler.message}`);
      try {
        await ctx.showMessage(T.fehler);
      } catch {
      }
      return sonst;
    }
  }
}
class Geraete extends import_dm_utils.DeviceManagement {
  constructor(adapter, verwaltung) {
    super(adapter);
    this.verwaltung = verwaltung;
  }
  gebunden;
  getInstanceInfo() {
    return {
      apiVersion: "v3",
      actions: [{ id: "koppeln", icon: "add", title: T.koppeln, handler: (ctx) => this.verwaltung.koppeln(ctx) }]
    };
  }
  // dm-utils hängt this.log.error ungebunden an .catch: Ohne gebundene Funktionen wird jeder Fehler dort zur
  // unbehandelten Ablehnung, und js-controller beendet den Adapter.
  get log() {
    if (!this.gebunden) {
      const log = this.adapter.log;
      const gebunden = Object.create(log);
      for (const stufe of ["silly", "debug", "info", "warn", "error"]) {
        gebunden[stufe] = log[stufe].bind(log);
      }
      this.gebunden = gebunden;
    }
    return this.gebunden;
  }
  async loadDevices(context) {
    const geraete = await this.verwaltung.geraete();
    context.setTotalDevices(geraete.length);
    geraete.forEach((g) => context.addDevice(g));
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Geraete,
  Verwaltung
});
//# sourceMappingURL=geraete.js.map
