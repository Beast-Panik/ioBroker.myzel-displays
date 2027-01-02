import * as utils from '@iobroker/adapter-core';
import { join } from 'node:path';
import adapterAnDisplay from '../protokoll/v1/adapter-an-display.schema.json';
import gemeinsam from '../protokoll/v1/gemeinsam.schema.json';
import { type Betrieb, Geraete, Verwaltung } from './admin/geraete';
import { automatischeAdressen } from './basis/heimnetz';
import { neueAdapterId } from './basis/kodierung';
import { erstellePruefer } from './basis/schema';
import { type Identitaet, erzeugeIdentitaet, fingerabdruck, pruefeIdentitaet } from './basis/zertifikat';
import { IoBrokerAblage, displayIdAus } from './displays/ablage';
import { BleAblage, type BleNamenzeile, TYPNAME, macAus, macText } from './displays/ble';
import { type Server, ortszeit, starteServer } from './displays/server';
import { befehlAus, datenpunkteAus, neustartText } from './displays/steuerung';
import { pruefeEinstellungen } from './einstellungen';
import { type Mitgeliefert, mitgelieferteAbbilder } from './firmware/mitgeliefert';
import { Firmwareverteilung } from './firmware/verteilung';
import { Durchreiche, instanzen, namensanfaenge } from './inhalte/durchreiche';
import { einstellungenAus, mitHelligkeit, nachts } from './inhalte/einstellungen';
import { Sperre } from './inhalte/sperre';
import { Abwesend } from './inhalte/abwesend';
import { LAUT, LAUT_NACHTS, Sprechen } from './inhalte/sprechen';
import type { BleProbeAuftrag, Sender, VomDisplay } from './inhalte/typen';
import { type Quellstand, Verteiler } from './inhalte/verteiler';
import { type Geraetezeile, gruppenInstanzen, planAus, raumVon, raumgeraeteAus, vorschlag } from './inhalte/grundriss';
import { IoBrokerDaten, raeumeLesen, zigbeeGruppen } from './iobroker-daten';
import { httpAbruf } from './quellen/abruf';
import {
    KALENDER_MAX,
    type Tonneneinstellung,
    holeKalender,
    naechsterTermin,
    tonneneinstellungenAus,
    tonnenVorschlag,
} from './quellen/abfall';
import { Quellen, type Quellart } from './quellen/quellen';
import { bereinige, type Feed } from './quellen/rss';
import type { Ort } from './quellen/wetter';
import { type VorschauEingabe, vorschauSvg } from './admin/vorschau';

// Name im Zertifikat; ändert er sich, verlieren alle Displays ihren Pin
const PRODUKT = 'myzel-displays';
const IDENTITAET = 'identitaet';
const istAn = (val: ioBroker.StateValue): boolean => val === true || val === 1 || val === 'true' || val === '1';
const pruefeAdapterId = erstellePruefer({ $ref: `${gemeinsam.$id}#/$defs/adapterId` }, [gemeinsam]);
// Auftrag der Bluetooth-Probe wie im Befehl an das Display
const pruefeProbe = erstellePruefer({ $ref: `${adapterAnDisplay.$id}#/$defs/befehl/properties/bleProbe` }, [
    gemeinsam,
    adapterAnDisplay,
]);

// Anwesend und Abwesend führt der Adapter myzel-app
const ALARM = 'myzel-app.0.alarm';

class MyzelDisplays extends utils.Adapter {
    private server?: Server;
    private betrieb?: Betrieb;
    private verteiler?: Verteiler;
    private firmware?: Firmwareverteilung;
    private durchreiche?: Durchreiche;
    private sperre?: Sperre;
    private abwesend?: Abwesend;
    private sprechen?: Sprechen;
    private alarmDa = false;
    private quellen?: Quellen;
    private ble?: BleAblage;
    private beendet = false;
    private readonly angelegt = new Set<string>();

    public constructor(options: Partial<utils.AdapterOptions> = {}) {
        super({ ...options, name: 'myzel-displays' });
        this.on('ready', this.onReady.bind(this));
        this.on('objectChange', (id, obj) => {
            const display = displayIdAus(this.namespace, id);
            const ble = id.startsWith(`${this.namespace}.ble.`)
                ? macAus(id.slice(this.namespace.length + 5))
                : undefined;
            if (display && id === `${this.namespace}.displays.${display}`) {
                void this.server?.dienst.objektGeaendert(display);
                void this.verteiler?.einstellungenGeaendert(display)?.then(() => this.abwesend?.melde(display));
                void this.sprechen?.melde().catch((e: Error) => this.log.debug(`Sprechen: ${e.message}`));
                if (!obj) {
                    this.sperre?.entfernt(display);
                }
            } else if (ble && id === `${this.namespace}.ble.${ble}`) {
                // Sensor umbenannt, auch im Objektbaum
                this.ble?.objektGeaendert(ble, obj);
            } else if (!id.startsWith(`${this.namespace}.`)) {
                this.verteiler?.objektGeaendert(id);
            }
        });
        this.on('stateChange', (id, state) => this.zustand(id, state));
        this.on('unload', this.onUnload.bind(this));
        this.on('message', obj => this.nachricht(obj));
    }

    // Knopf und Auswahl im Reiter Grundriss: Geräte aus den Räumen von ioBroker vorschlagen, Räume des Plans nennen
    private async grundrissNachricht(obj: ioBroker.Message): Promise<void> {
        const antwort = (a: object): void => {
            if (obj.callback) {
                this.sendTo(obj.from, obj.command, a, obj.callback);
            }
        };
        const m = (typeof obj.message === 'object' && obj.message !== null ? obj.message : {}) as Record<
            string,
            unknown
        >;
        try {
            const { plan, fehler } = planAus(m.plan ?? this.config.grundrissPlan);
            if (obj.command === 'grundrissRaeume') {
                antwort((plan?.raeume ?? []).map(r => ({ label: r.name, value: r.id })));
                return;
            }
            if (!plan) {
                antwort({ error: fehler ?? 'Erst den Grundriss einfügen' });
                return;
            }
            const vorhanden = (Array.isArray(m.geraete) ? m.geraete : []) as Geraetezeile[];
            const raeume = await raeumeLesen(this);
            const gruppen = await zigbeeGruppen(this, gruppenInstanzen(raeume));
            const r = vorschlag(plan, raeume, vorhanden, gruppen);
            antwort({
                native: { grundrissGeraete: r.zeilen },
                result:
                    `${plan.raeume.length} Räume im Plan, ${r.neu} Geräte ergänzt` +
                    `${r.inGruppen > 0 ? `; ${r.inGruppen} stecken in Gruppen und wurden nicht einzeln aufgenommen` : ''}` +
                    `${r.unklar > 0 ? `; Zigbee2MQTT nennt seine Gruppen gerade nicht, deshalb ${r.unklar} einzelne Lichter ausgelassen` : ''}` +
                    `${r.ohneRaum.length > 0 ? `; kein Raum in ioBroker für: ${r.ohneRaum.join(', ')}` : ''}. ` +
                    'Einstellungen speichern nicht vergessen',
            });
        } catch (e) {
            antwort({ error: (e as Error).message });
        }
    }

    // Nachrichten aus dem Admin, die nicht an den Gerätemanager gehen (der nimmt nur `dm:…`)
    private nachricht(obj: ioBroker.Message): void {
        if (obj.command === 'abfallTonnen' || obj.command === 'abfallLoeschen') {
            void this.abfallNachricht(obj);
            return;
        }
        if (obj.command === 'grundrissVorschlag' || obj.command === 'grundrissRaeume') {
            void this.grundrissNachricht(obj);
            return;
        }
        if (obj.command === 'bleNamen') {
            void this.bleNachricht(obj);
            return;
        }
        if (obj.command === 'bleProbe') {
            void this.probeNachricht(obj);
            return;
        }
        if (['bleDisplays', 'bleGeraete', 'bleVerbinden', 'bleSenden', 'bleTrennen'].includes(obj.command)) {
            void this.durchreicheNachricht(obj);
            return;
        }
        if (obj.command === 'vorschau' && obj.callback) {
            let bild = '';
            try {
                bild = vorschauSvg((obj.message ?? {}) as VorschauEingabe, planAus(this.config.grundrissPlan).plan);
            } catch (e) {
                this.log.warn(`Vorschau der Seiten: ${(e as Error).message}`);
            }
            this.sendTo(obj.from, obj.command, bild, obj.callback);
        }
    }

    private async onReady(): Promise<void> {
        // Vor dem Start, damit der Gerätemanager auch antwortet, wenn der Start scheitert
        new Geraete(this, new Verwaltung({ namespace: this.namespace, log: this.log, betrieb: () => this.betrieb }));
        await this.setStateAsync('info.connection', false, true);
        const fehler = pruefeEinstellungen(this.config);
        if (fehler.length > 0) {
            this.log.error(`Einstellungen ungültig, der Server startet nicht: ${fehler.join('; ')}`);
            return;
        }
        const identitaet = await this.identitaet();
        if (!identitaet) {
            return;
        }
        const fp = fingerabdruck(identitaet.zertifikat);
        this.log.info(`Fingerabdruck des Zertifikats: ${fp}`);
        const ablage = new IoBrokerAblage(this);
        const adressen = (): string[] =>
            this.config.adressen.length > 0 ? this.config.adressen : automatischeAdressen(this.config.port);
        // Nach einem Neustart des Adapters ist kein Display verbunden, bis es sich wieder meldet
        for (const id of await ablage.alle()) {
            const stand0 = await ablage.stand(id);
            await ablage.steuerungAnlegen(id, stand0.art === 'da' ? stand0.daten.geraet.modell : '');
            await ablage.schreibe(id, { online: false });
            // Ein Update übersteht den Neustart des Adapters nicht; sein Stand bliebe sonst für immer auf „lädt“
            const stand = (await this.getStateAsync(`displays.${id}.update.stand`))?.val;
            if (typeof stand === 'string' && /^(lädt|angeboten)/.test(stand)) {
                await ablage.schreibeWerte(id, { 'update.stand': 'Fehler: Update unterbrochen, bitte erneut starten' });
            }
        }
        await ablage.sperreAnlegen();
        const firmware = (this.firmware = new Firmwareverteilung({
            log: this.log,
            fortschritt: (id, stand, prozent) =>
                void ablage.schreibeWerte(id, { 'update.stand': stand, 'update.fortschritt': prozent }),
        }));
        const quellen = new Quellen({
            abruf: httpAbruf(`ioBroker.myzel-displays/${this.version ?? ''}`),
            log: this.log,
            zeitzone: ortszeit,
            einstellungen: {
                ort: await this.ort(),
                livehubUrl: this.config.livehubUrl.replace(/\/+$/, ''),
                livehubZugang: this.config.livehubZugang,
                feeds: this.feeds(),
                sender: this.sender(),
                abfallKalender: this.abfallKalender(),
                abfallTonnen: this.abfallTonnen(),
            },
            abfallSpeicher: {
                lies: async () => {
                    const s = await this.getStateAsync('quellen.abfall.speicher');
                    return typeof s?.val === 'string' && s.val ? (JSON.parse(s.val) as unknown) : undefined;
                },
                schreibe: s =>
                    this.setze('quellen.abfall.speicher', JSON.stringify(s), {
                        role: 'json',
                        name: 'Kalenderspeicher des Abfallkalenders',
                    }),
            },
            geaendert: art => this.verteiler?.quelleGeaendert(art),
            veroeffentliche: (art, stand) => void this.veroeffentliche(art, stand),
            tafelnNoetig: () => this.verteiler?.tafelnInBenutzung() ?? [],
        });
        const ble = new BleAblage(this, mac => this.verteiler?.geraetGeaendert(`${this.namespace}.ble.${mac}.`));
        this.ble = ble;
        try {
            const r = await ble.tabelleUebernehmen(this.config.bleNamen ?? []);
            if (r.gesetzt > 0) {
                this.log.info(`Bluetooth: ${r.gesetzt} Namen aus den Einstellungen übernommen`);
            }
            if (r.ungueltig > 0) {
                this.log.warn(`Bluetooth: ${r.ungueltig} Zeilen ohne gültige MAC-Adresse in den Einstellungen`);
            }
        } catch (e) {
            this.log.warn(`Bluetooth: Namen aus den Einstellungen nicht übernommen: ${(e as Error).message}`);
        }
        const plan = planAus(this.config.grundrissPlan);
        if (plan.fehler) {
            this.log.warn(`Grundriss: ${plan.fehler}`);
        }
        const verteiler = new Verteiler({
            grundriss: { ...plan, geraete: raumgeraeteAus(this.config.grundrissGeraete) },
            daten: new IoBrokerDaten(this),
            log: this.log,
            quellen: () => quellen.stand,
            einstellungen: async id => einstellungenAus(await ablage.anzeige(id)),
            messwerte: (id, werte) => {
                void ablage.schreibeWerte(id, datenpunkteAus(werte));
                const neustart = werte.neustart && neustartText(werte.neustart);
                if (neustart?.unerwartet) {
                    this.log.warn(`Display ${id}: unerwarteter Neustart: ${neustart.text}`);
                }
                if (werte.hellAmDisplay !== undefined || werte.akkuHellAmDisplay !== undefined) {
                    void this.helligkeitAmDisplay(ablage, id, {
                        helligkeit: werte.hellAmDisplay,
                        akkuHelligkeit: werte.akkuHellAmDisplay,
                    });
                }
            },
            update: (id, n, ziel) => firmware.nachricht(id, n, ziel),
            ble: (id, geraete) => void ble.melde(id, geraete).catch(e => this.log.warn(`Bluetooth: ${String(e)}`)),
            ereignis: (id, inhalt, setze) =>
                void ablage.schreibeWerte(id, {
                    'ereignisse.letztes': JSON.stringify({ inhalt, ...setze, ts: Date.now() }),
                }),
            durchreiche: {
                nachricht: (id, n) => this.durchreiche?.nachricht(id, n),
                displayGetrennt: id => this.durchreiche?.displayGetrennt(id),
            },
            sperre: (id, n) => void this.sperre?.nachricht(id, n),
            sprechen: (id, n) => this.sprechen?.nachricht(id, n),
            abwesend: (id, n) => void this.abwesend?.nachricht(id, n),
        });
        const sperre = new Sperre({
            code: typeof this.config.sperrCode === 'string' ? this.config.sperrCode.trim() : '',
            log: this.log,
            lade: () => ablage.sperrstand(),
            speichere: stand => ablage.setzeSperrstand(stand),
            // Ein Sprechgerät hat nichts zu sperren; sprechen kann es bei Sperre trotzdem nicht
            displays: async () => (await ablage.alle()).filter(id => !verteiler.sprechgeraet(id)),
            sende: (id, n) => verteiler.sende(id, n),
            zeige: (id, gesperrt) => void this.setStateAsync(`displays.${id}.anzeige.gesperrt`, gesperrt, true),
            zeigeAlle: gesperrt => void this.setStateAsync('sperre.alle', gesperrt, true),
            ereignis: (id, ereignis) =>
                void this.setStateAsync(
                    'sperre.ereignis',
                    JSON.stringify({ display: id, ereignis, ts: Date.now() }),
                    true,
                ),
        });
        await sperre.starte();
        this.sperre = sperre;
        const sprechen = (this.sprechen = new Sprechen({
            log: this.log,
            displays: async () =>
                Promise.all((await ablage.alle()).map(async id => ({ id, name: await ablage.name(id) }))),
            sende: (id, n) => verteiler.sende(id, n),
            gesperrt: () => sperre.gesperrt,
            laut: id => {
                const a = verteiler.anzeige(id);
                return a && nachts(a, new Date()) ? LAUT_NACHTS : LAUT;
            },
            raum: name => raumVon(plan.plan, name),
        }));
        const abwesend = (this.abwesend = new Abwesend({
            log: this.log,
            code: typeof this.config.sperrCode === 'string' ? this.config.sperrCode.trim() : '',
            gesperrt: () => sperre.gesperrt,
            knopf: id => verteiler.anzeige(id)?.abwesendKnopf ?? false,
            sende: (id, n) => verteiler.sende(id, n),
            schreibe: async an => void (await this.setForeignStateAsync(`${ALARM}.abwesend`, an, false)),
        }));
        await this.alarmLesen();
        this.durchreiche = new Durchreiche({
            befehl: (id, b) => verteiler.befehl(id, b),
            anzeige: id => verteiler.anzeige(id),
            verbunden: () => verteiler.verbundene(),
            melde: (instanz, befehl, n) => this.sendTo(instanz, befehl, n),
            freigaben: () => this.freigaben(),
            log: this.log,
        });
        this.quellen = quellen;
        this.verteiler = verteiler;
        const server = starteServer({
            adapterId: identitaet.adapterId,
            identitaet,
            ablage,
            port: this.config.port,
            log: this.log,
            zustand: laeuft => void this.setStateAsync('info.connection', laeuft, true),
            ankuendigen: true,
            beobachter: {
                angemeldet: (id, ziel) => {
                    firmware.angemeldet(id, ziel);
                    void verteiler
                        .angemeldet(id, ziel)
                        .then(() => (verteiler.sprechgeraet(id) ? undefined : sperre.angemeldet(id)))
                        .then(() => sprechen.angemeldet(id, ziel.geraet))
                        .then(() => this.alarmLesen())
                        .then(() => abwesend.angemeldet(id, ziel.geraet))
                        .then(() => quellen.tafelnJetzt())
                        .catch((e: Error) => this.log.warn(`Display ${id}: Aufbau nicht gesendet: ${e.message}`));
                },
                nachricht: (id, n) => verteiler.nachricht(id, n as unknown as VomDisplay),
                getrennt: (id, ziel) => {
                    firmware.getrennt(id, ziel);
                    verteiler.getrennt(id, ziel);
                    if (!verteiler.verbundene().includes(id)) {
                        abwesend.getrennt(id);
                        void sprechen.getrennt(id).catch((e: Error) => this.log.debug(`Sprechen: ${e.message}`));
                    }
                },
            },
        });
        if (this.beendet) {
            await server.beende();
            return;
        }
        this.server = server;
        let mitgeliefert: Promise<Mitgeliefert[]> | undefined;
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
            feedNamen: () => this.feeds().map(f => bereinige(f.name, 40)),
            ble,
            lies: async pfad => {
                // Aus dem Dateidialog: /<namespace>/firmware/datei.myz oder <namespace>/firmware/datei.myz
                const teile = pfad.replace(/^\/+/, '').split('/');
                if (teile[0] !== this.namespace || teile[1] !== 'firmware' || teile.some(t => t === '..')) {
                    throw new Error('nur aus dem Ordner firmware');
                }
                const { file } = await this.readFileAsync(this.namespace, teile.slice(1).join('/'));
                return Buffer.isBuffer(file) ? file : Buffer.from(file);
            },
            // Ordner firmware im Paket (build/main.js liegt eine Ebene tiefer); einmal gelesen, gilt bis zum Neustart
            mitgeliefert: () =>
                (mitgeliefert ??= mitgelieferteAbbilder(join(__dirname, '..', 'firmware'), text =>
                    this.log.warn(text),
                )),
        };
        quellen.starte();
        await this.subscribeObjectsAsync('displays.*');
        await this.subscribeObjectsAsync('ble.*');
        await this.subscribeStatesAsync('displays.*');
        // Muster statt Name: Zeigt eine Kachel denselben Datenpunkt und wird entfernt, meldet der Verteiler nur den Namen ab
        await this.subscribeStatesAsync('sperre.all*');
    }

    // Befehle über die Datenpunkte anzeige.* und radio.*; Inhalte aus fremden Datenpunkten
    private zustand(id: string, state: ioBroker.State | null | undefined): void {
        const praefix = `${this.namespace}.displays.`;
        // Kacheln können auch eigene Datenpunkte zeigen, etwa „Sperren“: immer zuerst weitergeben
        this.verteiler?.zustandGeaendert(id, state ? { val: state.val, ts: state.ts } : undefined);
        if (id === `${this.namespace}.sperre.alle`) {
            if (state && !state.ack) {
                void this.sperre?.schalte(istAn(state.val));
            }
            return;
        }
        if (id === `${ALARM}.scharfAb`) {
            this.abwesend?.setze(state ? Number(state.val) : undefined);
        }
        if (!id.startsWith(praefix) || !state || state.ack) {
            return;
        }
        const rest = id.slice(praefix.length);
        const punkt = rest.indexOf('.');
        const display = rest.slice(0, punkt);
        const name = rest.slice(punkt + 1);
        const befehl = befehlAus(name, state.val);
        if (!befehl || !this.verteiler) {
            return;
        }
        void this.verteiler.befehl(display, befehl).then(r => {
            if (r.ok) {
                void this.setStateAsync(id, name === 'anzeige.neustart' ? false : state.val, true);
            } else {
                this.log.warn(`Display ${display}: ${name} nicht umgesetzt (${r.text ?? 'unbekannt'})`);
            }
        });
    }

    // Gibt es Anwesend und Abwesend in myzel-app? Auch nachträglich installiert, daher bei jeder Anmeldung eines Displays
    private async alarmLesen(): Promise<void> {
        if (this.alarmDa) {
            return;
        }
        const da = await this.getForeignObjectAsync(`${ALARM}.abwesend`);
        if (!da) {
            return;
        }
        this.alarmDa = true;
        // Muster statt Name: Zeigt eine Kachel denselben Datenpunkt und wird entfernt, meldet der Verteiler nur den Namen ab
        await this.subscribeForeignStatesAsync(`${ALARM}.scharfA*`);
        this.abwesend?.setze(Number((await this.getForeignStateAsync(`${ALARM}.scharfAb`))?.val ?? 0));
    }

    private async helligkeitAmDisplay(
        ablage: IoBrokerAblage,
        id: string,
        werte: { helligkeit?: number; akkuHelligkeit?: number },
    ): Promise<void> {
        try {
            const neu = mitHelligkeit(await ablage.anzeige(id), werte);
            if (neu) {
                await ablage.setzeAnzeige(id, neu);
                this.log.info(
                    `Display ${id}: Helligkeit am Display auf ${neu.anzeige.helligkeit} %, im Akkubetrieb ${neu.anzeige.akkuHelligkeit} % gestellt`,
                );
            }
        } catch (e) {
            this.log.warn(`Display ${id}: Helligkeit vom Display nicht übernommen: ${String(e)}`);
        }
    }

    private async ort(): Promise<Ort | undefined> {
        const zahl = (w: unknown): number =>
            typeof w === 'number' ? w : typeof w === 'string' && w.trim() ? Number(w.replace(',', '.').trim()) : NaN;
        let lat = zahl(this.config.lat);
        let lon = zahl(this.config.lon);
        let name = this.config.ortName;
        const system = (await this.getForeignObjectAsync('system.config'))?.common as
            Record<string, unknown> | undefined;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
            lat = zahl(system?.latitude);
            lon = zahl(system?.longitude);
        }
        if (!name && typeof system?.city === 'string') {
            name = system.city;
        }
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
            this.log.info('Kein Ort eingestellt (Instanz oder Systemeinstellungen): kein Wetter, keine Sonnenzeiten');
            return undefined;
        }
        if (!name.trim()) {
            this.log.warn(
                'Kein Ortsname: Die Displays zeigen nicht, für welchen Ort Wetter und Sonnenzeiten gelten. Ortsname in den Instanzeinstellungen (Quellen) oder Stadt in den Systemeinstellungen eintragen.',
            );
        }
        return { name: name.slice(0, 60), lat, lon };
    }

    private feeds(): Feed[] {
        return (this.config.feeds ?? [])
            .filter(f => typeof f.url === 'string' && /^https?:\/\//.test(f.url))
            .slice(0, 3)
            .map(f => ({
                url: f.url,
                name: typeof f.name === 'string' ? f.name : '',
                anzahl: Math.max(1, Math.min(10, Number(f.anzahl) || 5)),
            }));
    }

    private abfallKalender(): string[] {
        return ((this.config.abfallKalender ?? []) as unknown[])
            .map(k => (k as { url?: unknown } | null)?.url)
            .map(u => (typeof u === 'string' ? u.trim() : ''))
            .filter(u => /^https?:\/\//.test(u) && u.length <= 500)
            .slice(0, KALENDER_MAX);
    }

    private abfallTonnen(): Tonneneinstellung[] {
        return tonneneinstellungenAus(this.config.abfallTonnen);
    }

    private sender(): Sender[] {
        return (this.config.sender ?? [])
            .filter(s => typeof s.url === 'string' && /^https?:\/\//.test(s.url) && s.url.length <= 300)
            .slice(0, 10)
            .map((s, i) => ({ name: (s.name || `Sender ${i + 1}`).slice(0, 40), url: s.url }));
    }

    // Abrufergebnisse als Datenpunkte unter quellen.*, damit auch Skripte sie nutzen (N5)
    // Datenpunkt unter dem Adapter anlegen (einmal je Lauf) und setzen, nur bei Änderung
    private async setze(pfad: string, wert: ioBroker.StateValue, common: Partial<ioBroker.StateCommon>): Promise<void> {
        if (!this.angelegt.has(pfad)) {
            await this.setObjectNotExistsAsync(pfad, {
                type: 'state',
                common: {
                    name: pfad.split('.').pop() ?? pfad,
                    read: true,
                    write: false,
                    role: 'value',
                    type: 'string',
                    ...common,
                },
                native: {},
            });
            this.angelegt.add(pfad);
        }
        await this.setStateChangedAsync(pfad, wert, true);
    }

    // Abfallkalender für Skripte: je Tonne Name, Farbe, nächster Tag und Tage bis dahin, dazu die nächste Abholung
    private async abfallDatenpunkte(stand: Quellstand): Promise<void> {
        const a = stand.abfall;
        const liste = (a?.tonnen ?? []).map(t => {
            const n = a ? naechsterTermin(t, a.heute) : null;
            return { kennung: t.kennung, name: t.name, farbe: t.farbe, datum: n?.datum ?? null, tage: n?.tage ?? null };
        });
        await this.setze('quellen.abfall.fehler', stand.abfallFehler ?? '', { role: 'text' });
        await this.setze('quellen.abfall.json', JSON.stringify(liste), { role: 'json' });
        for (const t of liste) {
            const p = `quellen.abfall.tonnen.${t.kennung}`;
            await this.setze(`${p}.name`, t.name, { role: 'text' });
            await this.setze(`${p}.farbe`, t.farbe, { role: 'level.color.rgb' });
            await this.setze(`${p}.datum`, t.datum, { role: 'date' });
            await this.setze(`${p}.tage`, t.tage, { type: 'number', unit: 'Tage', role: 'value' });
        }
        const kommend = liste.filter(t => t.tage !== null);
        const tage = kommend.length > 0 ? Math.min(...kommend.map(t => t.tage ?? 0)) : null;
        const naechste = kommend.filter(t => t.tage === tage);
        await this.setze('quellen.abfall.naechste.tage', tage, { type: 'number', unit: 'Tage', role: 'value' });
        await this.setze('quellen.abfall.naechste.datum', naechste[0]?.datum ?? null, { role: 'date' });
        await this.setze('quellen.abfall.naechste.tonnen', naechste.map(t => t.name).join(', '), { role: 'text' });
    }

    // Knöpfe in den Instanzeinstellungen: Tonnen aus den Kalendern lesen, Kalenderspeicher löschen
    private async abfallNachricht(obj: ioBroker.Message): Promise<void> {
        const antwort = (a: object): void => {
            if (obj.callback) {
                this.sendTo(obj.from, obj.command, a, obj.callback);
            }
        };
        const m = (typeof obj.message === 'object' && obj.message !== null ? obj.message : {}) as Record<
            string,
            unknown
        >;
        try {
            if (obj.command === 'abfallLoeschen') {
                if (this.quellen) {
                    await this.quellen.abfallLoeschen();
                } else {
                    await this.setze('quellen.abfall.speicher', '', { role: 'json' });
                }
                antwort({ result: 'Kalenderspeicher gelöscht, die Kalender werden neu geladen' });
                return;
            }
            const urls = (Array.isArray(m.urls) ? m.urls : [])
                .filter((u): u is string => typeof u === 'string' && /^https?:\/\//.test(u.trim()))
                .map(u => u.trim())
                .slice(0, KALENDER_MAX);
            if (urls.length === 0) {
                antwort({ error: 'Erst eine Kalenderadresse eintragen' });
                return;
            }
            const abruf = httpAbruf(`ioBroker.myzel-displays/${this.version ?? ''}`);
            const termine = [];
            for (const url of urls) {
                termine.push(...(await holeKalender(abruf, url)));
            }
            const tonnen = tonnenVorschlag(termine, tonneneinstellungenAus(m.tonnen));
            antwort({
                native: { abfallTonnen: tonnen },
                result: `${tonnen.length} Tonnen aus ${termine.length} Terminen gelesen; Einstellungen speichern nicht vergessen`,
            });
        } catch (e) {
            antwort({ error: (e as Error).message });
        }
    }

    // Knopf in den Instanzeinstellungen: Tabelle der Bluetooth-Namen mit allen bekannten Sensoren füllen
    // Bluetooth-Probe (KONZEPT-DISPLAYS.md 15.2): sendTo('myzel-displays.0', 'bleProbe', { display, name, daten, … })
    private async probeNachricht(obj: ioBroker.Message): Promise<void> {
        const antwort = (a: object): void => {
            if (obj.callback) {
                this.sendTo(obj.from, obj.command, a, obj.callback);
            }
        };
        const m = (typeof obj.message === 'object' && obj.message !== null ? obj.message : {}) as Record<
            string,
            unknown
        >;
        const { display, ...auftrag } = m;
        if (!this.verteiler) {
            antwort({ ok: false, text: 'Der Adapter läuft nicht, erst die Einstellungen prüfen' });
            return;
        }
        if (typeof display !== 'string' || !display) {
            antwort({ ok: false, text: 'display fehlt' });
            return;
        }
        if (
            typeof auftrag.name === 'string' &&
            !this.freigaben().namen.some(n => (auftrag.name as string).startsWith(n))
        ) {
            antwort({ ok: false, text: 'Namensanfang nicht freigegeben (Einstellungen, Reiter Bluetooth)' });
            return;
        }
        const fehler = pruefeProbe(auftrag);
        if (fehler.length > 0) {
            const text = `Auftrag ungültig: ${fehler.join('; ').slice(0, 300)}`;
            this.log.warn(`Bluetooth-Probe ${display}: ${text}`);
            antwort({ ok: false, text });
            return;
        }
        try {
            const r = await this.verteiler.bleProbe(display, auftrag as unknown as BleProbeAuftrag);
            const e = r.ergebnis;
            const werte = e
                ? `, MTU ${e.mtu}, Suche ${e.ms.suche} ms, Verbinden ${e.ms.verbinden} ms, Senden ${e.ms.senden} ms für ` +
                  `${e.bytes} Bytes, ${e.meldungen.length} Meldungen, intern frei ${e.intern.vorher} (tiefstens ${e.intern.tief})`
                : '';
            this.log.info(`Bluetooth-Probe ${display}: ${r.text ?? (r.ok ? 'fertig' : 'abgelehnt')}${werte}`);
            if (e) {
                // für den Versuch: Merkmale und Meldungen, ohne Name des Geräts
                const { name: _name, ...ohneName } = e;
                this.log.info(`Bluetooth-Probe ${display}, Einzelheiten: ${JSON.stringify(ohneName)}`);
            }
            antwort(r);
        } catch (e) {
            antwort({ ok: false, text: (e as Error).message });
        }
    }

    private freigaben(): { instanzen: string[]; namen: string[] } {
        return {
            instanzen: instanzen(this.config.bleDurchreicheInstanzen ?? ''),
            namen: namensanfaenge(this.config.bleDurchreicheNamen ?? ''),
        };
    }

    // Bluetooth-Durchreiche (KONZEPT-DISPLAYS.md 15.3): bleDisplays, bleGeraete, bleVerbinden, bleSenden, bleTrennen
    private async durchreicheNachricht(obj: ioBroker.Message): Promise<void> {
        let a: object;
        if (!this.durchreiche) {
            a = { ok: false, text: 'Der Adapter läuft nicht, erst die Einstellungen prüfen' };
        } else {
            try {
                a = await this.durchreiche.anfrage(obj.from, obj.command, obj.message);
            } catch (e) {
                a = { ok: false, text: (e as Error).message };
            }
        }
        if (obj.callback) {
            this.sendTo(obj.from, obj.command, a, obj.callback);
        }
    }

    private async bleNachricht(obj: ioBroker.Message): Promise<void> {
        const antwort = (a: object): void => {
            if (obj.callback) {
                this.sendTo(obj.from, obj.command, a, obj.callback);
            }
        };
        try {
            if (!this.ble) {
                antwort({ error: 'Der Adapter läuft nicht, erst die Einstellungen prüfen' });
                return;
            }
            const m = (typeof obj.message === 'object' && obj.message !== null ? obj.message : {}) as {
                zeilen?: unknown;
            };
            const sensoren = await this.ble.alle();
            const zeilen: (BleNamenzeile & { info?: string })[] = [];
            for (const s of sensoren) {
                zeilen.push({
                    mac: macText(s.mac),
                    name: s.eigen,
                    info: await this.bleInfo(s.mac, s.typ, s.eigen ? '' : s.name),
                });
            }
            // Zeilen für Sensoren, die noch kein Display gehört hat, bleiben stehen
            for (const z of Array.isArray(m.zeilen) ? (m.zeilen as Partial<BleNamenzeile>[]) : []) {
                const mac = macAus(z?.mac);
                if (mac && !sensoren.some(s => s.mac === mac) && !zeilen.some(x => macAus(x.mac) === mac)) {
                    zeilen.push({ mac: macText(mac), name: typeof z.name === 'string' ? z.name.slice(0, 40) : '' });
                }
            }
            antwort({
                native: { bleNamen: zeilen.slice(0, 64) },
                result: `${sensoren.length} Sensoren übernommen; Einstellungen speichern nicht vergessen`,
            });
        } catch (e) {
            antwort({ error: (e as Error).message });
        }
    }

    // Zum Wiedererkennen in der Tabelle: Typ, letzte Werte, Display und Zeitpunkt
    private async bleInfo(mac: string, typ: string | undefined, name: string): Promise<string> {
        const w = (await this.ble?.zuletzt(mac)) ?? {};
        const zahl = (v: unknown, stellen: number, einheit: string): string =>
            typeof v === 'number' ? `${v.toLocaleString('de-DE', { maximumFractionDigits: stellen })} ${einheit}` : '';
        const display =
            typeof w.display === 'string'
                ? `über ${this.betrieb?.ablage.name ? await this.betrieb.ablage.name(w.display) : w.display}`
                : '';
        const zeit =
            typeof w.zuletzt === 'number'
                ? new Date(w.zuletzt).toLocaleString('de-DE', {
                      day: 'numeric',
                      month: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                  })
                : 'noch nicht gehört';
        return [
            name,
            TYPNAME[typ ?? ''] ?? '',
            zahl(w.temperatur, 1, '°C'),
            zahl(w.feuchte, 0, '%'),
            typeof w.batterie === 'number' ? `Batterie ${w.batterie} %` : '',
            display,
            zeit,
        ]
            .filter(Boolean)
            .join(' · ');
    }

    private async veroeffentliche(art: Quellart, stand: Quellstand): Promise<void> {
        const setze = this.setze.bind(this);
        try {
            if (art === 'wetter') {
                const w = stand.wetter;
                await setze('quellen.wetter.temperatur', w?.temp ?? null, {
                    type: 'number',
                    unit: '°C',
                    role: 'value.temperature',
                });
                await setze('quellen.wetter.himmel', w?.himmel ?? null, { role: 'weather.state' });
                await setze('quellen.wetter.max', w?.max ?? null, {
                    type: 'number',
                    unit: '°C',
                    role: 'value.temperature.max',
                });
                await setze('quellen.wetter.min', w?.min ?? null, {
                    type: 'number',
                    unit: '°C',
                    role: 'value.temperature.min',
                });
                await setze('quellen.wetter.regen', w?.regen ?? null, {
                    type: 'number',
                    unit: '%',
                    role: 'value.precipitation.chance',
                });
                await setze('quellen.wetter.fehler', stand.wetterFehler ?? '', { role: 'text' });
                await setze('quellen.wetter.json', w ? JSON.stringify(w) : '', { role: 'json' });
            } else if (art === 'abfall') {
                await this.abfallDatenpunkte(stand);
            } else if (art === 'ticker') {
                await setze('quellen.nachrichten.json', JSON.stringify(stand.ticker), { role: 'json' });
                await setze('quellen.nachrichten.fehler', stand.tickerFehler ?? '', { role: 'text' });
            } else {
                for (const [id, t] of stand.tafeln) {
                    await setze(`quellen.tafeln.t${id}.json`, JSON.stringify(t), { role: 'json' });
                }
            }
        } catch (e) {
            this.log.debug(`quellen.${art}: ${(e as Error).message}`);
        }
    }

    // Eigenes Objekt statt Instanz-Einstellungen: Eine Admin-Seite, die vor dem ersten Start geöffnet wurde, schreibt beim
    // Speichern ihren alten Stand zurück und würde die Identität sonst löschen. Alle Displays müssten dann neu koppeln.
    private async identitaet(): Promise<(Identitaet & { adapterId: string }) | undefined> {
        const objekt = await this.getObjectAsync(IDENTITAET);
        if (!objekt) {
            const adapterId = neueAdapterId();
            const neu = erzeugeIdentitaet(PRODUKT, adapterId);
            await this.setObjectAsync(IDENTITAET, {
                type: 'config',
                common: { name: { de: 'Identität für die Displays', en: 'Identity for the displays' } },
                native: { adapterId, zertifikat: neu.zertifikat, schluessel: this.encrypt(neu.schluessel) },
            });
            this.log.info('Schlüssel und Zertifikat erzeugt');
            return { adapterId, ...neu };
        }
        const { adapterId, zertifikat, schluessel } = objekt.native as Record<string, unknown>;
        let grund: string | undefined = 'unvollständig';
        let gespeichert: (Identitaet & { adapterId: string }) | undefined;
        if (typeof adapterId === 'string' && typeof zertifikat === 'string' && typeof schluessel === 'string') {
            gespeichert = { adapterId, zertifikat, schluessel: this.decrypt(schluessel) };
            grund =
                pruefeAdapterId(adapterId).length > 0
                    ? 'Adapter-ID ungültig'
                    : pruefeIdentitaet(PRODUKT, adapterId, gespeichert);
        }
        if (grund) {
            this.log.error(
                `Identität in ${this.namespace}.${IDENTITAET} unbrauchbar (${grund}), der Server startet nicht. ` +
                    'Abhilfe: Objekt löschen und Instanz neu starten, danach alle Displays neu koppeln.',
            );
            return undefined;
        }
        return gespeichert;
    }

    private onUnload(callback: () => void): void {
        try {
            this.beendet = true;
            this.quellen?.beende();
            this.durchreiche?.beende();
            this.sprechen?.beende();
            this.sperre?.beende();
            this.abwesend?.beende();
            this.verteiler?.beende();
            this.firmware?.beende();
            void this.setState('info.connection', false, true);
            (this.server?.beende() ?? Promise.resolve())
                .catch((fehler: Error) => this.log.error(`Fehler beim Beenden: ${fehler.message}`))
                .finally(callback);
        } catch (error) {
            this.log.error(`Fehler beim Beenden: ${(error as Error).message}`);
            callback();
        }
    }
}

if (require.main !== module) {
    module.exports = (options: Partial<utils.AdapterOptions> | undefined) => new MyzelDisplays(options);
} else {
    (() => new MyzelDisplays())();
}
