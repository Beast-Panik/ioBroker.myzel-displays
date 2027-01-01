"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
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
var utils = __toESM(require("@iobroker/adapter-core"));
var import_node_path = require("node:path");
var import_adapter_an_display_schema = __toESM(require("../protokoll/v1/adapter-an-display.schema.json"));
var import_gemeinsam_schema = __toESM(require("../protokoll/v1/gemeinsam.schema.json"));
var import_geraete = require("./admin/geraete");
var import_heimnetz = require("./basis/heimnetz");
var import_kodierung = require("./basis/kodierung");
var import_schema = require("./basis/schema");
var import_zertifikat = require("./basis/zertifikat");
var import_ablage = require("./displays/ablage");
var import_ble = require("./displays/ble");
var import_server = require("./displays/server");
var import_steuerung = require("./displays/steuerung");
var import_einstellungen = require("./einstellungen");
var import_mitgeliefert = require("./firmware/mitgeliefert");
var import_verteilung = require("./firmware/verteilung");
var import_durchreiche = require("./inhalte/durchreiche");
var import_einstellungen2 = require("./inhalte/einstellungen");
var import_sperre = require("./inhalte/sperre");
var import_abwesend = require("./inhalte/abwesend");
var import_sprechen = require("./inhalte/sprechen");
var import_verteiler = require("./inhalte/verteiler");
var import_grundriss = require("./inhalte/grundriss");
var import_iobroker_daten = require("./iobroker-daten");
var import_abruf = require("./quellen/abruf");
var import_abfall = require("./quellen/abfall");
var import_quellen = require("./quellen/quellen");
var import_rss = require("./quellen/rss");
var import_vorschau = require("./admin/vorschau");
const PRODUKT = "myzel-displays";
const IDENTITAET = "identitaet";
const istAn = (val) => val === true || val === 1 || val === "true" || val === "1";
const pruefeAdapterId = (0, import_schema.erstellePruefer)({ $ref: `${import_gemeinsam_schema.default.$id}#/$defs/adapterId` }, [import_gemeinsam_schema.default]);
const pruefeProbe = (0, import_schema.erstellePruefer)({ $ref: `${import_adapter_an_display_schema.default.$id}#/$defs/befehl/properties/bleProbe` }, [
  import_gemeinsam_schema.default,
  import_adapter_an_display_schema.default
]);
const ALARM = "myzel-app.0.alarm";
class MyzelDisplays extends utils.Adapter {
  server;
  betrieb;
  verteiler;
  firmware;
  durchreiche;
  sperre;
  abwesend;
  sprechen;
  alarmDa = false;
  quellen;
  ble;
  beendet = false;
  angelegt = /* @__PURE__ */ new Set();
  constructor(options = {}) {
    super({ ...options, name: "myzel-displays" });
    this.on("ready", this.onReady.bind(this));
    this.on("objectChange", (id, obj) => {
      var _a, _b, _c, _d, _e, _f, _g;
      const display = (0, import_ablage.displayIdAus)(this.namespace, id);
      const ble = id.startsWith(`${this.namespace}.ble.`) ? (0, import_ble.macAus)(id.slice(this.namespace.length + 5)) : void 0;
      if (display && id === `${this.namespace}.displays.${display}`) {
        void ((_a = this.server) == null ? void 0 : _a.dienst.objektGeaendert(display));
        void ((_c = (_b = this.verteiler) == null ? void 0 : _b.einstellungenGeaendert(display)) == null ? void 0 : _c.then(() => {
          var _a2;
          return (_a2 = this.abwesend) == null ? void 0 : _a2.melde(display);
        }));
        void ((_d = this.sprechen) == null ? void 0 : _d.melde().catch((e) => this.log.debug(`Sprechen: ${e.message}`)));
        if (!obj) {
          (_e = this.sperre) == null ? void 0 : _e.entfernt(display);
        }
      } else if (ble && id === `${this.namespace}.ble.${ble}`) {
        (_f = this.ble) == null ? void 0 : _f.objektGeaendert(ble, obj);
      } else if (!id.startsWith(`${this.namespace}.`)) {
        (_g = this.verteiler) == null ? void 0 : _g.objektGeaendert(id);
      }
    });
    this.on("stateChange", (id, state) => this.zustand(id, state));
    this.on("unload", this.onUnload.bind(this));
    this.on("message", (obj) => this.nachricht(obj));
  }
  // Knopf und Auswahl im Reiter Grundriss: Geräte aus den Räumen von ioBroker vorschlagen, Räume des Plans nennen
  async grundrissNachricht(obj) {
    var _a, _b;
    const antwort = (a) => {
      if (obj.callback) {
        this.sendTo(obj.from, obj.command, a, obj.callback);
      }
    };
    const m = typeof obj.message === "object" && obj.message !== null ? obj.message : {};
    try {
      const { plan, fehler } = (0, import_grundriss.planAus)((_a = m.plan) != null ? _a : this.config.grundrissPlan);
      if (obj.command === "grundrissRaeume") {
        antwort(((_b = plan == null ? void 0 : plan.raeume) != null ? _b : []).map((r2) => ({ label: r2.name, value: r2.id })));
        return;
      }
      if (!plan) {
        antwort({ error: fehler != null ? fehler : "Erst den Grundriss einf\xFCgen" });
        return;
      }
      const vorhanden = Array.isArray(m.geraete) ? m.geraete : [];
      const raeume = await (0, import_iobroker_daten.raeumeLesen)(this);
      const gruppen = await (0, import_iobroker_daten.zigbeeGruppen)(this, (0, import_grundriss.gruppenInstanzen)(raeume));
      const r = (0, import_grundriss.vorschlag)(plan, raeume, vorhanden, gruppen);
      antwort({
        native: { grundrissGeraete: r.zeilen },
        result: `${plan.raeume.length} R\xE4ume im Plan, ${r.neu} Ger\xE4te erg\xE4nzt${r.inGruppen > 0 ? `; ${r.inGruppen} stecken in Gruppen und wurden nicht einzeln aufgenommen` : ""}${r.unklar > 0 ? `; Zigbee2MQTT nennt seine Gruppen gerade nicht, deshalb ${r.unklar} einzelne Lichter ausgelassen` : ""}${r.ohneRaum.length > 0 ? `; kein Raum in ioBroker f\xFCr: ${r.ohneRaum.join(", ")}` : ""}. Einstellungen speichern nicht vergessen`
      });
    } catch (e) {
      antwort({ error: e.message });
    }
  }
  // Nachrichten aus dem Admin, die nicht an den Gerätemanager gehen (der nimmt nur `dm:…`)
  nachricht(obj) {
    var _a;
    if (obj.command === "abfallTonnen" || obj.command === "abfallLoeschen") {
      void this.abfallNachricht(obj);
      return;
    }
    if (obj.command === "grundrissVorschlag" || obj.command === "grundrissRaeume") {
      void this.grundrissNachricht(obj);
      return;
    }
    if (obj.command === "bleNamen") {
      void this.bleNachricht(obj);
      return;
    }
    if (obj.command === "bleProbe") {
      void this.probeNachricht(obj);
      return;
    }
    if (["bleDisplays", "bleGeraete", "bleVerbinden", "bleSenden", "bleTrennen"].includes(obj.command)) {
      void this.durchreicheNachricht(obj);
      return;
    }
    if (obj.command === "vorschau" && obj.callback) {
      let bild = "";
      try {
        bild = (0, import_vorschau.vorschauSvg)((_a = obj.message) != null ? _a : {}, (0, import_grundriss.planAus)(this.config.grundrissPlan).plan);
      } catch (e) {
        this.log.warn(`Vorschau der Seiten: ${e.message}`);
      }
      this.sendTo(obj.from, obj.command, bild, obj.callback);
    }
  }
  async onReady() {
    var _a, _b, _c;
    new import_geraete.Geraete(this, new import_geraete.Verwaltung({ namespace: this.namespace, log: this.log, betrieb: () => this.betrieb }));
    await this.setStateAsync("info.connection", false, true);
    const fehler = (0, import_einstellungen.pruefeEinstellungen)(this.config);
    if (fehler.length > 0) {
      this.log.error(`Einstellungen ung\xFCltig, der Server startet nicht: ${fehler.join("; ")}`);
      return;
    }
    const identitaet = await this.identitaet();
    if (!identitaet) {
      return;
    }
    const fp = (0, import_zertifikat.fingerabdruck)(identitaet.zertifikat);
    this.log.info(`Fingerabdruck des Zertifikats: ${fp}`);
    const ablage = new import_ablage.IoBrokerAblage(this);
    const adressen = () => this.config.adressen.length > 0 ? this.config.adressen : (0, import_heimnetz.automatischeAdressen)(this.config.port);
    for (const id of await ablage.alle()) {
      const stand0 = await ablage.stand(id);
      await ablage.steuerungAnlegen(id, stand0.art === "da" ? stand0.daten.geraet.modell : "");
      await ablage.schreibe(id, { online: false });
      const stand = (_a = await this.getStateAsync(`displays.${id}.update.stand`)) == null ? void 0 : _a.val;
      if (typeof stand === "string" && /^(lädt|angeboten)/.test(stand)) {
        await ablage.schreibeWerte(id, { "update.stand": "Fehler: Update unterbrochen, bitte erneut starten" });
      }
    }
    await ablage.sperreAnlegen();
    const firmware = this.firmware = new import_verteilung.Firmwareverteilung({
      log: this.log,
      fortschritt: (id, stand, prozent) => void ablage.schreibeWerte(id, { "update.stand": stand, "update.fortschritt": prozent })
    });
    const quellen = new import_quellen.Quellen({
      abruf: (0, import_abruf.httpAbruf)(`ioBroker.myzel-displays/${(_b = this.version) != null ? _b : ""}`),
      log: this.log,
      zeitzone: import_server.ortszeit,
      einstellungen: {
        ort: await this.ort(),
        livehubUrl: this.config.livehubUrl.replace(/\/+$/, ""),
        livehubZugang: this.config.livehubZugang,
        feeds: this.feeds(),
        sender: this.sender(),
        abfallKalender: this.abfallKalender(),
        abfallTonnen: this.abfallTonnen()
      },
      abfallSpeicher: {
        lies: async () => {
          const s = await this.getStateAsync("quellen.abfall.speicher");
          return typeof (s == null ? void 0 : s.val) === "string" && s.val ? JSON.parse(s.val) : void 0;
        },
        schreibe: (s) => this.setze("quellen.abfall.speicher", JSON.stringify(s), {
          role: "json",
          name: "Kalenderspeicher des Abfallkalenders"
        })
      },
      geaendert: (art) => {
        var _a2;
        return (_a2 = this.verteiler) == null ? void 0 : _a2.quelleGeaendert(art);
      },
      veroeffentliche: (art, stand) => void this.veroeffentliche(art, stand),
      tafelnNoetig: () => {
        var _a2, _b2;
        return (_b2 = (_a2 = this.verteiler) == null ? void 0 : _a2.tafelnInBenutzung()) != null ? _b2 : [];
      }
    });
    const ble = new import_ble.BleAblage(this, (mac) => {
      var _a2;
      return (_a2 = this.verteiler) == null ? void 0 : _a2.geraetGeaendert(`${this.namespace}.ble.${mac}.`);
    });
    this.ble = ble;
    try {
      const r = await ble.tabelleUebernehmen((_c = this.config.bleNamen) != null ? _c : []);
      if (r.gesetzt > 0) {
        this.log.info(`Bluetooth: ${r.gesetzt} Namen aus den Einstellungen \xFCbernommen`);
      }
      if (r.ungueltig > 0) {
        this.log.warn(`Bluetooth: ${r.ungueltig} Zeilen ohne g\xFCltige MAC-Adresse in den Einstellungen`);
      }
    } catch (e) {
      this.log.warn(`Bluetooth: Namen aus den Einstellungen nicht \xFCbernommen: ${e.message}`);
    }
    const plan = (0, import_grundriss.planAus)(this.config.grundrissPlan);
    if (plan.fehler) {
      this.log.warn(`Grundriss: ${plan.fehler}`);
    }
    const verteiler = new import_verteiler.Verteiler({
      grundriss: { ...plan, geraete: (0, import_grundriss.raumgeraeteAus)(this.config.grundrissGeraete) },
      daten: new import_iobroker_daten.IoBrokerDaten(this),
      log: this.log,
      quellen: () => quellen.stand,
      einstellungen: async (id) => (0, import_einstellungen2.einstellungenAus)(await ablage.anzeige(id)),
      messwerte: (id, werte) => {
        void ablage.schreibeWerte(id, (0, import_steuerung.datenpunkteAus)(werte));
        const neustart = werte.neustart && (0, import_steuerung.neustartText)(werte.neustart);
        if (neustart == null ? void 0 : neustart.unerwartet) {
          this.log.warn(`Display ${id}: unerwarteter Neustart: ${neustart.text}`);
        }
        if (werte.hellAmDisplay !== void 0 || werte.akkuHellAmDisplay !== void 0) {
          void this.helligkeitAmDisplay(ablage, id, {
            helligkeit: werte.hellAmDisplay,
            akkuHelligkeit: werte.akkuHellAmDisplay
          });
        }
      },
      update: (id, n, ziel) => firmware.nachricht(id, n, ziel),
      ble: (id, geraete) => void ble.melde(id, geraete).catch((e) => this.log.warn(`Bluetooth: ${String(e)}`)),
      ereignis: (id, inhalt, setze) => void ablage.schreibeWerte(id, {
        "ereignisse.letztes": JSON.stringify({ inhalt, ...setze, ts: Date.now() })
      }),
      durchreiche: {
        nachricht: (id, n) => {
          var _a2;
          return (_a2 = this.durchreiche) == null ? void 0 : _a2.nachricht(id, n);
        },
        displayGetrennt: (id) => {
          var _a2;
          return (_a2 = this.durchreiche) == null ? void 0 : _a2.displayGetrennt(id);
        }
      },
      sperre: (id, n) => {
        var _a2;
        return void ((_a2 = this.sperre) == null ? void 0 : _a2.nachricht(id, n));
      },
      sprechen: (id, n) => {
        var _a2;
        return (_a2 = this.sprechen) == null ? void 0 : _a2.nachricht(id, n);
      },
      abwesend: (id, n) => {
        var _a2;
        return void ((_a2 = this.abwesend) == null ? void 0 : _a2.nachricht(id, n));
      }
    });
    const sperre = new import_sperre.Sperre({
      code: typeof this.config.sperrCode === "string" ? this.config.sperrCode.trim() : "",
      log: this.log,
      lade: () => ablage.sperrstand(),
      speichere: (stand) => ablage.setzeSperrstand(stand),
      // Ein Sprechgerät hat nichts zu sperren; sprechen kann es bei Sperre trotzdem nicht
      displays: async () => (await ablage.alle()).filter((id) => !verteiler.sprechgeraet(id)),
      sende: (id, n) => verteiler.sende(id, n),
      zeige: (id, gesperrt) => void this.setStateAsync(`displays.${id}.anzeige.gesperrt`, gesperrt, true),
      zeigeAlle: (gesperrt) => void this.setStateAsync("sperre.alle", gesperrt, true),
      ereignis: (id, ereignis) => void this.setStateAsync(
        "sperre.ereignis",
        JSON.stringify({ display: id, ereignis, ts: Date.now() }),
        true
      )
    });
    await sperre.starte();
    this.sperre = sperre;
    const sprechen = this.sprechen = new import_sprechen.Sprechen({
      log: this.log,
      displays: async () => Promise.all((await ablage.alle()).map(async (id) => ({ id, name: await ablage.name(id) }))),
      sende: (id, n) => verteiler.sende(id, n),
      gesperrt: () => sperre.gesperrt,
      laut: (id) => {
        const a = verteiler.anzeige(id);
        return a && (0, import_einstellungen2.nachts)(a, /* @__PURE__ */ new Date()) ? import_sprechen.LAUT_NACHTS : import_sprechen.LAUT;
      },
      raum: (name) => (0, import_grundriss.raumVon)(plan.plan, name)
    });
    const abwesend = this.abwesend = new import_abwesend.Abwesend({
      log: this.log,
      code: typeof this.config.sperrCode === "string" ? this.config.sperrCode.trim() : "",
      gesperrt: () => sperre.gesperrt,
      knopf: (id) => {
        var _a2, _b2;
        return (_b2 = (_a2 = verteiler.anzeige(id)) == null ? void 0 : _a2.abwesendKnopf) != null ? _b2 : false;
      },
      sende: (id, n) => verteiler.sende(id, n),
      schreibe: async (an) => void await this.setForeignStateAsync(`${ALARM}.abwesend`, an, false)
    });
    await this.alarmLesen();
    this.durchreiche = new import_durchreiche.Durchreiche({
      befehl: (id, b) => verteiler.befehl(id, b),
      anzeige: (id) => verteiler.anzeige(id),
      verbunden: () => verteiler.verbundene(),
      melde: (instanz, befehl, n) => this.sendTo(instanz, befehl, n),
      freigaben: () => this.freigaben(),
      log: this.log
    });
    this.quellen = quellen;
    this.verteiler = verteiler;
    const server = (0, import_server.starteServer)({
      adapterId: identitaet.adapterId,
      identitaet,
      ablage,
      port: this.config.port,
      log: this.log,
      zustand: (laeuft) => void this.setStateAsync("info.connection", laeuft, true),
      ankuendigen: true,
      beobachter: {
        angemeldet: (id, ziel) => {
          firmware.angemeldet(id, ziel);
          void verteiler.angemeldet(id, ziel).then(() => verteiler.sprechgeraet(id) ? void 0 : sperre.angemeldet(id)).then(() => sprechen.angemeldet(id, ziel.geraet)).then(() => this.alarmLesen()).then(() => abwesend.angemeldet(id, ziel.geraet)).then(() => quellen.tafelnJetzt()).catch((e) => this.log.warn(`Display ${id}: Aufbau nicht gesendet: ${e.message}`));
        },
        nachricht: (id, n) => verteiler.nachricht(id, n),
        getrennt: (id, ziel) => {
          firmware.getrennt(id, ziel);
          verteiler.getrennt(id, ziel);
          if (!verteiler.verbundene().includes(id)) {
            abwesend.getrennt(id);
            void sprechen.getrennt(id).catch((e) => this.log.debug(`Sprechen: ${e.message}`));
          }
        }
      }
    });
    if (this.beendet) {
      await server.beende();
      return;
    }
    this.server = server;
    let mitgeliefert;
    this.betrieb = {
      adapterId: identitaet.adapterId,
      fingerabdruck: fp,
      adressen,
      kopplung: server.kopplung,
      codekopplung: server.codekopplung,
      dienst: server.dienst,
      ablage,
      verteiler,
      firmware,
      quellen: () => quellen.stand,
      // eingetragene Namen der RSS-Quellen; ohne Namen heißt eine Quelle wie ihr Kanal (dann aus den Meldungen)
      feedNamen: () => this.feeds().map((f) => (0, import_rss.bereinige)(f.name, 40)),
      ble,
      lies: async (pfad) => {
        const teile = pfad.replace(/^\/+/, "").split("/");
        if (teile[0] !== this.namespace || teile[1] !== "firmware" || teile.some((t) => t === "..")) {
          throw new Error("nur aus dem Ordner firmware");
        }
        const { file } = await this.readFileAsync(this.namespace, teile.slice(1).join("/"));
        return Buffer.isBuffer(file) ? file : Buffer.from(file);
      },
      // Ordner firmware im Paket (build/main.js liegt eine Ebene tiefer); einmal gelesen, gilt bis zum Neustart
      mitgeliefert: () => mitgeliefert != null ? mitgeliefert : mitgeliefert = (0, import_mitgeliefert.mitgelieferteAbbilder)(
        (0, import_node_path.join)(__dirname, "..", "firmware"),
        (text) => this.log.warn(text)
      )
    };
    quellen.starte();
    await this.subscribeObjectsAsync("displays.*");
    await this.subscribeObjectsAsync("ble.*");
    await this.subscribeStatesAsync("displays.*");
    await this.subscribeStatesAsync("sperre.alle");
  }
  // Befehle über die Datenpunkte anzeige.* und radio.*; Inhalte aus fremden Datenpunkten
  zustand(id, state) {
    var _a, _b, _c;
    const praefix = `${this.namespace}.displays.`;
    if (id === `${this.namespace}.sperre.alle`) {
      if (state && !state.ack) {
        void ((_a = this.sperre) == null ? void 0 : _a.schalte(istAn(state.val)));
      }
      return;
    }
    if (id === `${ALARM}.scharfAb`) {
      (_b = this.abwesend) == null ? void 0 : _b.setze(state ? Number(state.val) : void 0);
    }
    if (!id.startsWith(praefix)) {
      (_c = this.verteiler) == null ? void 0 : _c.zustandGeaendert(id, state ? { val: state.val, ts: state.ts } : void 0);
      return;
    }
    if (!state || state.ack) {
      return;
    }
    const rest = id.slice(praefix.length);
    const punkt = rest.indexOf(".");
    const display = rest.slice(0, punkt);
    const name = rest.slice(punkt + 1);
    const befehl = (0, import_steuerung.befehlAus)(name, state.val);
    if (!befehl || !this.verteiler) {
      return;
    }
    void this.verteiler.befehl(display, befehl).then((r) => {
      var _a2;
      if (r.ok) {
        void this.setStateAsync(id, name === "anzeige.neustart" ? false : state.val, true);
      } else {
        this.log.warn(`Display ${display}: ${name} nicht umgesetzt (${(_a2 = r.text) != null ? _a2 : "unbekannt"})`);
      }
    });
  }
  // Gibt es Anwesend und Abwesend in myzel-app? Auch nachträglich installiert, daher bei jeder Anmeldung eines Displays
  async alarmLesen() {
    var _a, _b, _c;
    if (this.alarmDa) {
      return;
    }
    const da = await this.getForeignObjectAsync(`${ALARM}.abwesend`);
    if (!da) {
      return;
    }
    this.alarmDa = true;
    await this.subscribeForeignStatesAsync(`${ALARM}.scharfA*`);
    (_c = this.abwesend) == null ? void 0 : _c.setze(Number((_b = (_a = await this.getForeignStateAsync(`${ALARM}.scharfAb`)) == null ? void 0 : _a.val) != null ? _b : 0));
  }
  async helligkeitAmDisplay(ablage, id, werte) {
    try {
      const neu = (0, import_einstellungen2.mitHelligkeit)(await ablage.anzeige(id), werte);
      if (neu) {
        await ablage.setzeAnzeige(id, neu);
        this.log.info(
          `Display ${id}: Helligkeit am Display auf ${neu.anzeige.helligkeit} %, im Akkubetrieb ${neu.anzeige.akkuHelligkeit} % gestellt`
        );
      }
    } catch (e) {
      this.log.warn(`Display ${id}: Helligkeit vom Display nicht \xFCbernommen: ${String(e)}`);
    }
  }
  async ort() {
    var _a;
    const zahl = (w) => typeof w === "number" ? w : typeof w === "string" && w.trim() ? Number(w.replace(",", ".").trim()) : NaN;
    let lat = zahl(this.config.lat);
    let lon = zahl(this.config.lon);
    let name = this.config.ortName;
    const system = (_a = await this.getForeignObjectAsync("system.config")) == null ? void 0 : _a.common;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      lat = zahl(system == null ? void 0 : system.latitude);
      lon = zahl(system == null ? void 0 : system.longitude);
    }
    if (!name && typeof (system == null ? void 0 : system.city) === "string") {
      name = system.city;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      this.log.info("Kein Ort eingestellt (Instanz oder Systemeinstellungen): kein Wetter, keine Sonnenzeiten");
      return void 0;
    }
    if (!name.trim()) {
      this.log.warn(
        "Kein Ortsname: Die Displays zeigen nicht, f\xFCr welchen Ort Wetter und Sonnenzeiten gelten. Ortsname in den Instanzeinstellungen (Quellen) oder Stadt in den Systemeinstellungen eintragen."
      );
    }
    return { name: name.slice(0, 60), lat, lon };
  }
  feeds() {
    var _a;
    return ((_a = this.config.feeds) != null ? _a : []).filter((f) => typeof f.url === "string" && /^https?:\/\//.test(f.url)).slice(0, 3).map((f) => ({
      url: f.url,
      name: typeof f.name === "string" ? f.name : "",
      anzahl: Math.max(1, Math.min(10, Number(f.anzahl) || 5))
    }));
  }
  abfallKalender() {
    var _a;
    return ((_a = this.config.abfallKalender) != null ? _a : []).map((k) => k == null ? void 0 : k.url).map((u) => typeof u === "string" ? u.trim() : "").filter((u) => /^https?:\/\//.test(u) && u.length <= 500).slice(0, import_abfall.KALENDER_MAX);
  }
  abfallTonnen() {
    return (0, import_abfall.tonneneinstellungenAus)(this.config.abfallTonnen);
  }
  sender() {
    var _a;
    return ((_a = this.config.sender) != null ? _a : []).filter((s) => typeof s.url === "string" && /^https?:\/\//.test(s.url) && s.url.length <= 300).slice(0, 10).map((s, i) => ({ name: (s.name || `Sender ${i + 1}`).slice(0, 40), url: s.url }));
  }
  // Abrufergebnisse als Datenpunkte unter quellen.*, damit auch Skripte sie nutzen (N5)
  // Datenpunkt unter dem Adapter anlegen (einmal je Lauf) und setzen, nur bei Änderung
  async setze(pfad, wert, common) {
    var _a;
    if (!this.angelegt.has(pfad)) {
      await this.setObjectNotExistsAsync(pfad, {
        type: "state",
        common: {
          name: (_a = pfad.split(".").pop()) != null ? _a : pfad,
          read: true,
          write: false,
          role: "value",
          type: "string",
          ...common
        },
        native: {}
      });
      this.angelegt.add(pfad);
    }
    await this.setStateChangedAsync(pfad, wert, true);
  }
  // Abfallkalender für Skripte: je Tonne Name, Farbe, nächster Tag und Tage bis dahin, dazu die nächste Abholung
  async abfallDatenpunkte(stand) {
    var _a, _b, _c, _d;
    const a = stand.abfall;
    const liste = ((_a = a == null ? void 0 : a.tonnen) != null ? _a : []).map((t) => {
      var _a2, _b2;
      const n = a ? (0, import_abfall.naechsterTermin)(t, a.heute) : null;
      return { kennung: t.kennung, name: t.name, farbe: t.farbe, datum: (_a2 = n == null ? void 0 : n.datum) != null ? _a2 : null, tage: (_b2 = n == null ? void 0 : n.tage) != null ? _b2 : null };
    });
    await this.setze("quellen.abfall.fehler", (_b = stand.abfallFehler) != null ? _b : "", { role: "text" });
    await this.setze("quellen.abfall.json", JSON.stringify(liste), { role: "json" });
    for (const t of liste) {
      const p = `quellen.abfall.tonnen.${t.kennung}`;
      await this.setze(`${p}.name`, t.name, { role: "text" });
      await this.setze(`${p}.farbe`, t.farbe, { role: "level.color.rgb" });
      await this.setze(`${p}.datum`, t.datum, { role: "date" });
      await this.setze(`${p}.tage`, t.tage, { type: "number", unit: "Tage", role: "value" });
    }
    const kommend = liste.filter((t) => t.tage !== null);
    const tage = kommend.length > 0 ? Math.min(...kommend.map((t) => {
      var _a2;
      return (_a2 = t.tage) != null ? _a2 : 0;
    })) : null;
    const naechste = kommend.filter((t) => t.tage === tage);
    await this.setze("quellen.abfall.naechste.tage", tage, { type: "number", unit: "Tage", role: "value" });
    await this.setze("quellen.abfall.naechste.datum", (_d = (_c = naechste[0]) == null ? void 0 : _c.datum) != null ? _d : null, { role: "date" });
    await this.setze("quellen.abfall.naechste.tonnen", naechste.map((t) => t.name).join(", "), { role: "text" });
  }
  // Knöpfe in den Instanzeinstellungen: Tonnen aus den Kalendern lesen, Kalenderspeicher löschen
  async abfallNachricht(obj) {
    var _a;
    const antwort = (a) => {
      if (obj.callback) {
        this.sendTo(obj.from, obj.command, a, obj.callback);
      }
    };
    const m = typeof obj.message === "object" && obj.message !== null ? obj.message : {};
    try {
      if (obj.command === "abfallLoeschen") {
        if (this.quellen) {
          await this.quellen.abfallLoeschen();
        } else {
          await this.setze("quellen.abfall.speicher", "", { role: "json" });
        }
        antwort({ result: "Kalenderspeicher gel\xF6scht, die Kalender werden neu geladen" });
        return;
      }
      const urls = (Array.isArray(m.urls) ? m.urls : []).filter((u) => typeof u === "string" && /^https?:\/\//.test(u.trim())).map((u) => u.trim()).slice(0, import_abfall.KALENDER_MAX);
      if (urls.length === 0) {
        antwort({ error: "Erst eine Kalenderadresse eintragen" });
        return;
      }
      const abruf = (0, import_abruf.httpAbruf)(`ioBroker.myzel-displays/${(_a = this.version) != null ? _a : ""}`);
      const termine = [];
      for (const url of urls) {
        termine.push(...await (0, import_abfall.holeKalender)(abruf, url));
      }
      const tonnen = (0, import_abfall.tonnenVorschlag)(termine, (0, import_abfall.tonneneinstellungenAus)(m.tonnen));
      antwort({
        native: { abfallTonnen: tonnen },
        result: `${tonnen.length} Tonnen aus ${termine.length} Terminen gelesen; Einstellungen speichern nicht vergessen`
      });
    } catch (e) {
      antwort({ error: e.message });
    }
  }
  // Knopf in den Instanzeinstellungen: Tabelle der Bluetooth-Namen mit allen bekannten Sensoren füllen
  // Bluetooth-Probe (KONZEPT-DISPLAYS.md 15.2): sendTo('myzel-displays.0', 'bleProbe', { display, name, daten, … })
  async probeNachricht(obj) {
    var _a;
    const antwort = (a) => {
      if (obj.callback) {
        this.sendTo(obj.from, obj.command, a, obj.callback);
      }
    };
    const m = typeof obj.message === "object" && obj.message !== null ? obj.message : {};
    const { display, ...auftrag } = m;
    if (!this.verteiler) {
      antwort({ ok: false, text: "Der Adapter l\xE4uft nicht, erst die Einstellungen pr\xFCfen" });
      return;
    }
    if (typeof display !== "string" || !display) {
      antwort({ ok: false, text: "display fehlt" });
      return;
    }
    if (typeof auftrag.name === "string" && !this.freigaben().namen.some((n) => auftrag.name.startsWith(n))) {
      antwort({ ok: false, text: "Namensanfang nicht freigegeben (Einstellungen, Reiter Bluetooth)" });
      return;
    }
    const fehler = pruefeProbe(auftrag);
    if (fehler.length > 0) {
      const text = `Auftrag ung\xFCltig: ${fehler.join("; ").slice(0, 300)}`;
      this.log.warn(`Bluetooth-Probe ${display}: ${text}`);
      antwort({ ok: false, text });
      return;
    }
    try {
      const r = await this.verteiler.bleProbe(display, auftrag);
      const e = r.ergebnis;
      const werte = e ? `, MTU ${e.mtu}, Suche ${e.ms.suche} ms, Verbinden ${e.ms.verbinden} ms, Senden ${e.ms.senden} ms f\xFCr ${e.bytes} Bytes, ${e.meldungen.length} Meldungen, intern frei ${e.intern.vorher} (tiefstens ${e.intern.tief})` : "";
      this.log.info(`Bluetooth-Probe ${display}: ${(_a = r.text) != null ? _a : r.ok ? "fertig" : "abgelehnt"}${werte}`);
      if (e) {
        const { name: _name, ...ohneName } = e;
        this.log.info(`Bluetooth-Probe ${display}, Einzelheiten: ${JSON.stringify(ohneName)}`);
      }
      antwort(r);
    } catch (e) {
      antwort({ ok: false, text: e.message });
    }
  }
  freigaben() {
    var _a, _b;
    return {
      instanzen: (0, import_durchreiche.instanzen)((_a = this.config.bleDurchreicheInstanzen) != null ? _a : ""),
      namen: (0, import_durchreiche.namensanfaenge)((_b = this.config.bleDurchreicheNamen) != null ? _b : "")
    };
  }
  // Bluetooth-Durchreiche (KONZEPT-DISPLAYS.md 15.3): bleDisplays, bleGeraete, bleVerbinden, bleSenden, bleTrennen
  async durchreicheNachricht(obj) {
    let a;
    if (!this.durchreiche) {
      a = { ok: false, text: "Der Adapter l\xE4uft nicht, erst die Einstellungen pr\xFCfen" };
    } else {
      try {
        a = await this.durchreiche.anfrage(obj.from, obj.command, obj.message);
      } catch (e) {
        a = { ok: false, text: e.message };
      }
    }
    if (obj.callback) {
      this.sendTo(obj.from, obj.command, a, obj.callback);
    }
  }
  async bleNachricht(obj) {
    const antwort = (a) => {
      if (obj.callback) {
        this.sendTo(obj.from, obj.command, a, obj.callback);
      }
    };
    try {
      if (!this.ble) {
        antwort({ error: "Der Adapter l\xE4uft nicht, erst die Einstellungen pr\xFCfen" });
        return;
      }
      const m = typeof obj.message === "object" && obj.message !== null ? obj.message : {};
      const sensoren = await this.ble.alle();
      const zeilen = [];
      for (const s of sensoren) {
        zeilen.push({
          mac: (0, import_ble.macText)(s.mac),
          name: s.eigen,
          info: await this.bleInfo(s.mac, s.typ, s.eigen ? "" : s.name)
        });
      }
      for (const z of Array.isArray(m.zeilen) ? m.zeilen : []) {
        const mac = (0, import_ble.macAus)(z == null ? void 0 : z.mac);
        if (mac && !sensoren.some((s) => s.mac === mac) && !zeilen.some((x) => (0, import_ble.macAus)(x.mac) === mac)) {
          zeilen.push({ mac: (0, import_ble.macText)(mac), name: typeof z.name === "string" ? z.name.slice(0, 40) : "" });
        }
      }
      antwort({
        native: { bleNamen: zeilen.slice(0, 64) },
        result: `${sensoren.length} Sensoren \xFCbernommen; Einstellungen speichern nicht vergessen`
      });
    } catch (e) {
      antwort({ error: e.message });
    }
  }
  // Zum Wiedererkennen in der Tabelle: Typ, letzte Werte, Display und Zeitpunkt
  async bleInfo(mac, typ, name) {
    var _a, _b, _c, _d;
    const w = (_b = await ((_a = this.ble) == null ? void 0 : _a.zuletzt(mac))) != null ? _b : {};
    const zahl = (v, stellen, einheit) => typeof v === "number" ? `${v.toLocaleString("de-DE", { maximumFractionDigits: stellen })} ${einheit}` : "";
    const display = typeof w.display === "string" ? `\xFCber ${((_c = this.betrieb) == null ? void 0 : _c.ablage.name) ? await this.betrieb.ablage.name(w.display) : w.display}` : "";
    const zeit = typeof w.zuletzt === "number" ? new Date(w.zuletzt).toLocaleString("de-DE", {
      day: "numeric",
      month: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }) : "noch nicht geh\xF6rt";
    return [
      name,
      (_d = import_ble.TYPNAME[typ != null ? typ : ""]) != null ? _d : "",
      zahl(w.temperatur, 1, "\xB0C"),
      zahl(w.feuchte, 0, "%"),
      typeof w.batterie === "number" ? `Batterie ${w.batterie} %` : "",
      display,
      zeit
    ].filter(Boolean).join(" \xB7 ");
  }
  async veroeffentliche(art, stand) {
    var _a, _b, _c, _d, _e, _f, _g;
    const setze = this.setze.bind(this);
    try {
      if (art === "wetter") {
        const w = stand.wetter;
        await setze("quellen.wetter.temperatur", (_a = w == null ? void 0 : w.temp) != null ? _a : null, {
          type: "number",
          unit: "\xB0C",
          role: "value.temperature"
        });
        await setze("quellen.wetter.himmel", (_b = w == null ? void 0 : w.himmel) != null ? _b : null, { role: "weather.state" });
        await setze("quellen.wetter.max", (_c = w == null ? void 0 : w.max) != null ? _c : null, {
          type: "number",
          unit: "\xB0C",
          role: "value.temperature.max"
        });
        await setze("quellen.wetter.min", (_d = w == null ? void 0 : w.min) != null ? _d : null, {
          type: "number",
          unit: "\xB0C",
          role: "value.temperature.min"
        });
        await setze("quellen.wetter.regen", (_e = w == null ? void 0 : w.regen) != null ? _e : null, {
          type: "number",
          unit: "%",
          role: "value.precipitation.chance"
        });
        await setze("quellen.wetter.fehler", (_f = stand.wetterFehler) != null ? _f : "", { role: "text" });
        await setze("quellen.wetter.json", w ? JSON.stringify(w) : "", { role: "json" });
      } else if (art === "abfall") {
        await this.abfallDatenpunkte(stand);
      } else if (art === "ticker") {
        await setze("quellen.nachrichten.json", JSON.stringify(stand.ticker), { role: "json" });
        await setze("quellen.nachrichten.fehler", (_g = stand.tickerFehler) != null ? _g : "", { role: "text" });
      } else {
        for (const [id, t] of stand.tafeln) {
          await setze(`quellen.tafeln.t${id}.json`, JSON.stringify(t), { role: "json" });
        }
      }
    } catch (e) {
      this.log.debug(`quellen.${art}: ${e.message}`);
    }
  }
  // Eigenes Objekt statt Instanz-Einstellungen: Eine Admin-Seite, die vor dem ersten Start geöffnet wurde, schreibt beim
  // Speichern ihren alten Stand zurück und würde die Identität sonst löschen. Alle Displays müssten dann neu koppeln.
  async identitaet() {
    const objekt = await this.getObjectAsync(IDENTITAET);
    if (!objekt) {
      const adapterId2 = (0, import_kodierung.neueAdapterId)();
      const neu = (0, import_zertifikat.erzeugeIdentitaet)(PRODUKT, adapterId2);
      await this.setObjectAsync(IDENTITAET, {
        type: "config",
        common: { name: { de: "Identit\xE4t f\xFCr die Displays", en: "Identity for the displays" } },
        native: { adapterId: adapterId2, zertifikat: neu.zertifikat, schluessel: this.encrypt(neu.schluessel) }
      });
      this.log.info("Schl\xFCssel und Zertifikat erzeugt");
      return { adapterId: adapterId2, ...neu };
    }
    const { adapterId, zertifikat, schluessel } = objekt.native;
    let grund = "unvollst\xE4ndig";
    let gespeichert;
    if (typeof adapterId === "string" && typeof zertifikat === "string" && typeof schluessel === "string") {
      gespeichert = { adapterId, zertifikat, schluessel: this.decrypt(schluessel) };
      grund = pruefeAdapterId(adapterId).length > 0 ? "Adapter-ID ung\xFCltig" : (0, import_zertifikat.pruefeIdentitaet)(PRODUKT, adapterId, gespeichert);
    }
    if (grund) {
      this.log.error(
        `Identit\xE4t in ${this.namespace}.${IDENTITAET} unbrauchbar (${grund}), der Server startet nicht. Abhilfe: Objekt l\xF6schen und Instanz neu starten, danach alle Displays neu koppeln.`
      );
      return void 0;
    }
    return gespeichert;
  }
  onUnload(callback) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    try {
      this.beendet = true;
      (_a = this.quellen) == null ? void 0 : _a.beende();
      (_b = this.durchreiche) == null ? void 0 : _b.beende();
      (_c = this.sprechen) == null ? void 0 : _c.beende();
      (_d = this.sperre) == null ? void 0 : _d.beende();
      (_e = this.abwesend) == null ? void 0 : _e.beende();
      (_f = this.verteiler) == null ? void 0 : _f.beende();
      (_g = this.firmware) == null ? void 0 : _g.beende();
      void this.setState("info.connection", false, true);
      ((_i = (_h = this.server) == null ? void 0 : _h.beende()) != null ? _i : Promise.resolve()).catch((fehler) => this.log.error(`Fehler beim Beenden: ${fehler.message}`)).finally(callback);
    } catch (error) {
      this.log.error(`Fehler beim Beenden: ${error.message}`);
      callback();
    }
  }
}
if (require.main !== module) {
  module.exports = (options) => new MyzelDisplays(options);
} else {
  (() => new MyzelDisplays())();
}
//# sourceMappingURL=main.js.map
