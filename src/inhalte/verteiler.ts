import type { Protokoll } from '../basis/grenzen';
import { type Abfalltonne, datumKurz, naechsterTermin } from '../quellen/abfall';
import type { Geraet } from '../displays/anmeldetypen';
import { istSprechgeraet } from '../displays/steuerung';
import {
    type DisplayEinstellungen,
    MOND_ANSICHTEN,
    type Quelle,
    RASTER_VORGABE,
    datenpunkteVon,
    wochenplan,
} from './einstellungen';
import {
    type Datenpunktinfo,
    alsJaNein,
    aufProzent,
    ausProzent,
    farbeAus,
    farbeZu,
    formatiere,
    weissAus,
    weissZu,
} from './format';
import { type Plan, type Raumgeraet, geraetId, grundrissInhalt, istBewegung, istPraesenz, raumId } from './grundriss';
import type {
    Abfall,
    Befehl,
    DisplayMesswerte,
    Ereignis,
    Inhalt,
    Meldung,
    Raum,
    Sender,
    Stand,
    Tafel,
    AbwesendVomDisplay,
    SperreVomDisplay,
    SprechenVomDisplay,
    Tagwetter,
    BleFund,
    BleGeraet,
    BleProbeAuftrag,
    BleProbeErgebnis,
    VomDisplay,
    Wetter,
} from './typen';

// Baut aus den Einstellungen eines Displays Aufbau und Inhalte und hält sie aktuell: bei geänderten Datenpunkten,
// neuen Abrufergebnissen und geänderten Einstellungen. Gesendet wird nur, was sich geändert hat.

export interface Zustand {
    val: unknown;
    ts: number;
}

// Zugriff auf ioBroker; in Tests im Speicher
export interface Datenquelle {
    lies(dp: string): Promise<Zustand | undefined>;
    info(dp: string): Promise<Datenpunktinfo | undefined>;
    abonniere(dps: string[]): Promise<void>;
    kuendige(dps: string[]): Promise<void>;
    schreibe(dp: string, wert: boolean | number | string): Promise<void>;
}

// Ergebnisse der Abrufe (quellen/), vom Adapter gesammelt
export interface Quellstand {
    ort?: { name: string; lat: number; lon: number };
    wetter?: Wetter;
    wetterFehler?: string;
    // Wetter heute bis übermorgen für die Laufschrift
    wetterTage?: Tagwetter[];
    livehub: boolean;
    katalog: { id: string; name: string; halt: string }[];
    tafeln: Map<string, Tafel | { fehler: string }>;
    ticker: Meldung[];
    tickerFehler?: string;
    sender: Sender[];
    // Abfallkalender: Tonnen mit ihren Terminen und das Datum, für das die Tage gerechnet werden
    abfall?: { heute: string; tonnen: Abfalltonne[] };
    abfallFehler?: string;
}

export interface Ziel {
    sende(nachricht: object): void;
    max: number;
    geraet: Geraet;
}

export interface VerteilerOptionen {
    daten: Datenquelle;
    log: Protokoll;
    quellen: () => Quellstand;
    einstellungen: (id: string) => Promise<DisplayEinstellungen>;
    // Messwerte und Zustand des Displays (ablage)
    messwerte: (id: string, werte: DisplayMesswerte) => void;
    // Firmware-Update: hole, update
    update?: (id: string, nachricht: VomDisplay, ziel: Ziel) => void;
    // Ereignisse für Skripte (displays.<id>.ereignisse)
    ereignis?: (id: string, inhalt: string, setze: Ereignis['setze']) => void;
    ble?: (id: string, geraete: BleGeraet[]) => void;
    // Bluetooth-Durchreiche: Nachrichten des Displays und Trennung (durchreiche.ts)
    durchreiche?: { nachricht: (id: string, n: VomDisplay) => void; displayGetrennt: (id: string) => void };
    // Sperrmodus (sperre.ts)
    sperre?: (id: string, n: SperreVomDisplay) => void;
    // Sprechen von Display zu Display (sprechen.ts)
    sprechen?: (id: string, n: SprechenVomDisplay) => void;
    // Abwesend-Knopf (abwesend.ts)
    abwesend?: (id: string, n: AbwesendVomDisplay) => void;
    // Grundriss mit den Geräten der Räume (grundriss.ts)
    grundriss?: { plan?: Plan; fehler?: string; geraete: Raumgeraet[] };
    verzoegerungMs?: number;
}

interface Display {
    ziel: Ziel;
    e: DisplayEinstellungen;
    // Inhalts-ID zu Quelle
    quellen: Map<string, Quelle>;
    // Räume des Grundrisses: Kennung zu Name und Inhalts-IDs der Geräte; leer ohne Grundriss-Kachel
    raeume: Map<string, { name: string; geraete: string[] }>;
    gesendet: Map<string, string>;
    offen: Set<string>;
    timer?: NodeJS.Timeout;
    befehle: Map<number, (ok: boolean, text?: string) => void>;
    nummer: number;
}

const TITEL: Record<string, string> = {
    messwerte: 'Smart Home',
    text: 'Text',
    schalter: 'Schalter',
    licht: 'Licht',
    thermostat: 'Heizung',
    rollladen: 'Rollladen',
    nachrichten: 'Nachrichten',
    abfall: 'Abfall',
    grundriss: 'Grundriss',
    sprechen: 'Sprechen',
};

const zahlAus = (val: unknown): number | null => {
    const v = typeof val === 'number' ? val : typeof val === 'string' && val.trim() ? Number(val) : NaN;
    return Number.isFinite(v) ? v : null;
};

export class Verteiler {
    private readonly displays = new Map<string, Display>();
    // laufende Bluetooth-Suchen je Display: Abschluss und Frist
    private readonly suchen = new Map<string, { fertig: (f?: BleFund[]) => void; frist: NodeJS.Timeout }>();
    // laufende Bluetooth-Proben je Display
    private readonly proben = new Map<string, { fertig: (e?: BleProbeErgebnis) => void; frist: NodeJS.Timeout }>();
    private readonly zustaende = new Map<string, Zustand | undefined>();
    private readonly infos = new Map<string, Datenpunktinfo | undefined>();
    private abonniert = new Set<string>();

    public constructor(private readonly o: VerteilerOptionen) {}

    public verbunden(): string[] {
        return [...this.displays.keys()];
    }

    public async angemeldet(id: string, ziel: Ziel): Promise<void> {
        const alt = this.displays.get(id);
        if (alt?.timer) {
            clearTimeout(alt.timer);
        }
        const d: Display = {
            ziel,
            e: await this.o.einstellungen(id),
            quellen: new Map(),
            raeume: new Map(),
            gesendet: new Map(),
            offen: new Set(),
            befehle: new Map(),
            nummer: 0,
        };
        this.displays.set(id, d);
        await this.aufbau(id, d);
    }

    public getrennt(id: string, ziel: Ziel): void {
        const d = this.displays.get(id);
        if (d?.ziel !== ziel) {
            return;
        }
        if (d.timer) {
            clearTimeout(d.timer);
        }
        for (const fertig of d.befehle.values()) {
            fertig(false, 'Display getrennt');
        }
        this.displays.delete(id);
        this.o.durchreiche?.displayGetrennt(id);
        void this.abosAbgleichen();
    }

    public async einstellungenGeaendert(id: string): Promise<void> {
        const d = this.displays.get(id);
        if (!d) {
            return;
        }
        const neu = await this.o.einstellungen(id);
        if (JSON.stringify(neu) === JSON.stringify(d.e)) {
            return;
        }
        d.e = neu;
        d.gesendet.clear();
        await this.aufbau(id, d);
    }

    // Neue Abrufergebnisse: alle Inhalte dieser Art neu rechnen
    public quelleGeaendert(art: 'wetter' | 'tafel' | 'ticker' | 'abfall'): void {
        for (const [id, d] of this.displays) {
            for (const [inhalt, q] of d.quellen) {
                if (q.art === art || (art === 'ticker' && q.art === 'nachrichten')) {
                    this.vormerken(id, d, inhalt);
                }
            }
        }
    }

    public zustandGeaendert(dp: string, zustand: Zustand | undefined): void {
        // Bewegungsmelder: weckt den Bildschirm
        for (const [id, d] of this.displays) {
            if (d.e.anzeige.zeitplan && d.e.anzeige.weckDp === dp && alsJaNein(zustand?.val) === true) {
                void this.befehl(id, { wecken: true });
            }
        }
        if (!this.zustaende.has(dp)) {
            return;
        }
        this.zustaende.set(dp, zustand);
        for (const [id, d] of this.displays) {
            for (const [inhalt, q] of d.quellen) {
                if (datenpunkteVon(q).includes(dp)) {
                    this.vormerken(id, d, inhalt);
                    for (const [raum, r] of d.raeume) {
                        if (r.geraete.includes(inhalt)) {
                            this.vormerken(id, d, raum);
                        }
                    }
                }
            }
        }
    }

    // Objekt eines Datenpunkts geändert (Einheit, Name, Schreibrecht)
    public objektGeaendert(dp: string): void {
        if (this.infos.delete(dp)) {
            this.zustandGeaendert(dp, this.zustaende.get(dp));
        }
    }

    // Gerät umbenannt (Bluetooth-Sensor): alle seine Datenpunkte neu beschreiben, praefix etwa „myzel-displays.0.ble.<mac>.“
    public geraetGeaendert(praefix: string): void {
        for (const dp of [...this.infos.keys()]) {
            if (dp.startsWith(praefix)) {
                this.objektGeaendert(dp);
            }
        }
    }

    public tafelnInBenutzung(): string[] {
        const q = this.o.quellen();
        const ids = new Set<string>();
        for (const d of this.displays.values()) {
            for (const quelle of d.quellen.values()) {
                if (quelle.art === 'tafel') {
                    const id = this.tafelId(quelle.tafel, q);
                    if (id) {
                        ids.add(id);
                    }
                }
            }
        }
        return [...ids];
    }

    // Anzeigeeinstellungen eines verbundenen Displays
    public anzeige(id: string): DisplayEinstellungen['anzeige'] | undefined {
        return this.displays.get(id)?.e.anzeige;
    }

    // verbundenes Gerät ohne Bildschirm
    public sprechgeraet(id: string): boolean {
        return istSprechgeraet(this.displays.get(id)?.ziel.geraet.modell ?? '');
    }

    public verbundene(): string[] {
        return [...this.displays.keys()];
    }

    // Nachricht ohne Quittung an ein verbundenes Display
    public sende(id: string, nachricht: object): boolean {
        const d = this.displays.get(id);
        d?.ziel.sende(nachricht);
        return d !== undefined;
    }

    // Befehl an ein verbundenes Display; mit Rückmeldung, sobald es quittiert (höchstens 10 s)
    public befehl(id: string, b: Omit<Befehl, 't' | 'n'>): Promise<{ ok: boolean; text?: string }> {
        const d = this.displays.get(id);
        if (!d) {
            return Promise.resolve({ ok: false, text: 'Display nicht verbunden' });
        }
        const n = ++d.nummer;
        return new Promise(resolve => {
            const frist = setTimeout(() => {
                d.befehle.delete(n);
                resolve({ ok: false, text: 'keine Antwort' });
            }, 10_000);
            d.befehle.set(n, (ok, text) => {
                clearTimeout(frist);
                d.befehle.delete(n);
                resolve({ ok, text });
            });
            d.ziel.sende({ t: 'befehl', n, ...b });
        });
    }

    // Bluetooth-Sensoren in der Nähe des Displays suchen (Display-Manager); nur mit eingeschaltetem Proxy
    public async bleSuche(id: string, sek: number): Promise<{ ok: boolean; text?: string; geraete?: BleFund[] }> {
        const d = this.displays.get(id);
        if (!d) {
            return { ok: false, text: 'Display nicht verbunden' };
        }
        if (!d.e.anzeige.ble) {
            return { ok: false, text: 'Bluetooth-Proxy ist aus' };
        }
        if (this.suchen.has(id)) {
            return { ok: false, text: 'Suche läuft schon' };
        }
        const ergebnis = new Promise<BleFund[] | undefined>(fertig => {
            const frist = setTimeout(() => fertig(undefined), (sek + 20) * 1000);
            this.suchen.set(id, { fertig, frist });
        });
        try {
            const r = await this.befehl(id, { bleSuche: sek });
            if (!r.ok) {
                return { ok: false, text: r.text };
            }
            const geraete = await ergebnis;
            return geraete
                ? { ok: true, geraete }
                : { ok: false, text: 'keine Antwort (die Suche braucht Tab5-Firmware 0.10.13 oder neuer)' };
        } finally {
            clearTimeout(this.suchen.get(id)?.frist);
            this.suchen.delete(id);
        }
    }

    // Bluetooth-Probe (KONZEPT-DISPLAYS.md 15.2): ein Ablauf als GATT-Client, nur mit eingeschaltetem Proxy. Das Display
    // bricht nach 30 s ab; die Frist hier deckt dazu langsame GATT-Abfragen und das Trennen.
    public async bleProbe(
        id: string,
        auftrag: BleProbeAuftrag,
    ): Promise<{ ok: boolean; text?: string; ergebnis?: BleProbeErgebnis }> {
        const d = this.displays.get(id);
        if (!d) {
            return { ok: false, text: 'Display nicht verbunden' };
        }
        if (!d.e.anzeige.ble) {
            return { ok: false, text: 'Bluetooth-Proxy ist aus' };
        }
        if (!d.e.anzeige.bleDurchreiche) {
            return { ok: false, text: 'Bluetooth-Durchreiche ist an diesem Display aus' };
        }
        if (this.proben.has(id)) {
            return { ok: false, text: 'Bluetooth-Probe läuft schon' };
        }
        const ergebnis = new Promise<BleProbeErgebnis | undefined>(fertig => {
            const frist = setTimeout(() => fertig(undefined), 90_000);
            this.proben.set(id, { fertig, frist });
        });
        try {
            const r = await this.befehl(id, { bleProbe: auftrag });
            if (!r.ok) {
                return { ok: false, text: r.text };
            }
            const e = await ergebnis;
            return e ? { ok: e.ok, text: e.text, ergebnis: e } : { ok: false, text: 'keine Antwort' };
        } finally {
            clearTimeout(this.proben.get(id)?.frist);
            this.proben.delete(id);
        }
    }

    public nachricht(id: string, n: VomDisplay): void {
        const d = this.displays.get(id);
        if (!d) {
            return;
        }
        switch (n.t) {
            case 'ereignis':
                void this.ereignis(id, d, n);
                break;
            case 'messwerte':
                this.o.messwerte(id, n.werte);
                break;
            case 'quittung':
                d.befehle.get(n.n)?.(n.ok, n.text);
                break;
            case 'hole':
            case 'update':
                this.o.update?.(id, n, d.ziel);
                break;
            case 'ble':
                if (d.e.anzeige.ble) {
                    this.o.ble?.(id, n.geraete);
                }
                break;
            case 'sperre':
                this.o.sperre?.(id, n);
                break;
            case 'abwesend':
                this.o.abwesend?.(id, n);
                break;
            case 'sprechStart':
            case 'sprechTon':
            case 'sprechEnde':
                this.o.sprechen?.(id, n);
                break;
            case 'bleSuche':
                this.suchen.get(id)?.fertig(n.geraete);
                break;
            case 'bleProbe': {
                const { t: _t, ...e } = n;
                this.proben.get(id)?.fertig(e);
                break;
            }
            case 'bleGeraete':
            case 'bleVerbunden':
            case 'bleGesendet':
            case 'bleEmpfang':
            case 'bleGetrennt':
                this.o.durchreiche?.nachricht(id, n);
                break;
        }
    }

    public beende(): void {
        for (const d of this.displays.values()) {
            if (d.timer) {
                clearTimeout(d.timer);
            }
        }
        this.displays.clear();
        for (const s of this.suchen.values()) {
            clearTimeout(s.frist);
            s.fertig(undefined);
        }
        this.suchen.clear();
        for (const p of this.proben.values()) {
            clearTimeout(p.frist);
            p.fertig(undefined);
        }
        this.proben.clear();
    }

    private async aufbau(id: string, d: Display): Promise<void> {
        if (istSprechgeraet(d.ziel.geraet.modell)) {
            return; // keine Seiten, keine Inhalte
        }
        const e = d.e;
        const raster = d.ziel.geraet.raster ?? RASTER_VORGABE;
        d.quellen.clear();
        d.raeume.clear();
        const start = e.start.map((q, i) => {
            if (q.art === 'leer') {
                return null;
            }
            d.quellen.set(`p${i}`, q);
            return `p${i}`;
        });
        const seiten: Stand['seiten'] = [];
        e.kacheln.forEach((k0, i) => {
            const k = k0.quelle.art === 'sprechen' ? { ...k0, x: 1, y: 1, b: raster.spalten, h: raster.zeilen } : k0;
            if (k.quelle.art === 'leer' || k.x > raster.spalten || k.y > raster.zeilen) {
                return;
            }
            while (seiten.length < k.seite) {
                seiten.push({ titel: e.seitentitel[seiten.length] || `Seite ${seiten.length + 2}`, kacheln: [] });
            }
            d.quellen.set(`k${i}`, k.quelle);
            seiten[k.seite - 1].kacheln.push({
                x: k.x - 1,
                y: k.y - 1,
                b: Math.min(k.b, raster.spalten - k.x + 1),
                h: Math.min(k.h, raster.zeilen - k.y + 1),
                inhalt: `k${i}`,
            });
        });
        if ([...d.quellen.values()].some(q => q.art === 'grundriss')) {
            this.raeumeAnlegen(d);
        }
        const a = e.anzeige;
        const stand: Stand = {
            t: 'stand',
            start,
            ticker: null, // keine Laufschrift mehr (seit 0.1.17); das Feld bleibt für das Protokoll
            seiten: seiten.filter(s => s.kacheln.length > 0),
            anzeige: {
                helligkeit: a.helligkeit,
                akkuDimmen: a.akkuDimmen,
                akkuHelligkeit: a.akkuHelligkeit,
                zeitplan: wochenplan(a),
                wachSek: a.wachSek,
                startNachSek: a.startNachSek,
                sensoren: {
                    bewegungWeckt: a.bewegungWeckt,
                    geraeusch: a.geraeusch,
                    ble: a.ble,
                    bleDurchreiche: a.ble && a.bleDurchreiche,
                },
            },
        };
        d.ziel.sende(stand);
        await this.abosAbgleichen();
        d.offen = new Set([...d.quellen.keys(), ...d.raeume.keys()]);
        await this.senden(id, d);
    }

    private raeumeAnlegen(d: Display): void {
        const g = this.o.grundriss;
        g?.plan?.raeume.forEach((r, i) => {
            const geraete = g.geraete
                .filter(x => x.raum === r.id)
                .map((x, j) => {
                    const id = geraetId(i, j);
                    d.quellen.set(id, x.quelle);
                    return id;
                });
            d.raeume.set(raumId(i), { name: r.name, geraete });
        });
    }

    private vormerken(id: string, d: Display, inhalt: string): void {
        d.offen.add(inhalt);
        if (!d.timer) {
            d.timer = setTimeout(() => {
                d.timer = undefined;
                void this.senden(id, d);
            }, this.o.verzoegerungMs ?? 200);
        }
    }

    private async senden(id: string, d: Display): Promise<void> {
        const offen = [...d.offen];
        d.offen.clear();
        let paket: Record<string, Inhalt | null> = {};
        let groesse = 0;
        const grenze = d.ziel.max - 512;
        const raus = (): void => {
            if (Object.keys(paket).length > 0 && this.displays.get(id) === d) {
                d.ziel.sende({ t: 'aenderung', inhalte: paket });
            }
            paket = {};
            groesse = 0;
        };
        for (const inhaltId of offen) {
            const q = d.quellen.get(inhaltId);
            const raum = d.raeume.get(inhaltId);
            const inhalt = raum ? await this.rechneRaum(d, raum) : q ? await this.rechne(q) : null;
            const text = JSON.stringify(inhalt);
            if (d.gesendet.get(inhaltId) === text) {
                continue;
            }
            const laenge = Buffer.byteLength(text) + inhaltId.length + 8;
            if (laenge > grenze) {
                this.o.log.warn(
                    `Display ${id}: Inhalt ${inhaltId} ist zu groß (${laenge} Byte) und wird nicht gesendet`,
                );
                continue;
            }
            // höchstens 64 Inhalte je Nachricht (protokoll/v1)
            if (groesse + laenge > grenze || Object.keys(paket).length >= 64) {
                raus();
            }
            d.gesendet.set(inhaltId, text);
            paket[inhaltId] = inhalt;
            groesse += laenge;
        }
        raus();
    }

    private tafelId(tafel: string, q: Quellstand): string | undefined {
        const nr = /^#(\d+)$/.exec(tafel);
        return nr ? q.katalog[Number(nr[1]) - 1]?.id : tafel || undefined;
    }

    private async zustand(dp: string): Promise<Zustand | undefined> {
        if (!dp) {
            return undefined;
        }
        if (!this.zustaende.has(dp)) {
            this.zustaende.set(dp, await this.o.daten.lies(dp).catch(() => undefined));
        }
        return this.zustaende.get(dp);
    }

    private async info(dp: string): Promise<Datenpunktinfo | undefined> {
        if (!dp) {
            return undefined;
        }
        if (!this.infos.has(dp)) {
            this.infos.set(dp, await this.o.daten.info(dp).catch(() => undefined));
        }
        return this.infos.get(dp);
    }

    // Temperatur vom ersten Messwert, sonst vom Thermostat; Licht: an, sobald eines brennt; belegt und bewegung nach den
    // Präsenz- und Bewegungsmeldern des Raums
    private async rechneRaum(d: Display, raum: { name: string; geraete: string[] }): Promise<Raum> {
        // einer genügt; unbekannt nur, solange keiner etwas gesagt hat
        const oder = (a: boolean | null, b: boolean | null): boolean | null => (a || b ? true : (b ?? a));
        let mess: { wert: string; zusatz?: string } | undefined;
        let ist: string | undefined;
        let licht: boolean | null = null;
        let belegt: boolean | null = null;
        let bewegung: boolean | null = null;
        for (const id of raum.geraete) {
            const q = d.quellen.get(id);
            if (!q) {
                continue;
            }
            if (q.art === 'licht') {
                const an = alsJaNein((await this.zustand(q.dp))?.val);
                licht = oder(licht, an);
            } else if (q.art === 'messwerte') {
                const z = q.zeilen[0];
                for (const dp of [z.dp, z.dp2]) {
                    if (istPraesenz(dp)) {
                        belegt = oder(belegt, alsJaNein((await this.zustand(dp))?.val));
                    } else if (istBewegung(dp)) {
                        bewegung = oder(bewegung, alsJaNein((await this.zustand(dp))?.val));
                    }
                }
                // ein Melder ist nie die Temperatur des Raums
                if (mess || istPraesenz(z.dp) || istBewegung(z.dp)) {
                    continue;
                }
                const [s, i, s2, i2] = [
                    await this.zustand(z.dp),
                    await this.info(z.dp),
                    await this.zustand(z.dp2),
                    await this.info(z.dp2),
                ];
                mess = {
                    wert: i ? formatiere(s?.val, i, 16) : '–',
                    ...(i2 ? { zusatz: formatiere(s2?.val, i2, 16) } : {}),
                };
            } else if (q.art === 'thermostat' && q.dp && ist === undefined) {
                const i = await this.info(q.dp);
                ist = i ? formatiere((await this.zustand(q.dp))?.val, i, 16) : undefined;
            }
        }
        return {
            art: 'raum',
            titel: raum.name,
            ...(mess ?? (ist === undefined ? {} : { wert: ist })),
            licht,
            belegt,
            bewegung,
            geraete: raum.geraete,
        };
    }

    private async rechne(q: Quelle): Promise<Inhalt | null> {
        const quellen = this.o.quellen();
        switch (q.art) {
            case 'leer':
                return null;
            case 'wetter': {
                if (quellen.wetter) {
                    return quellen.wetter;
                }
                return quellen.wetterFehler
                    ? {
                          art: 'wetter',
                          ort: quellen.ort?.name ?? '',
                          temp: null,
                          himmel: 'unbekannt',
                          tag: true,
                          max: null,
                          min: null,
                          regen: null,
                          stunden: [],
                          zeit: Date.now(),
                          fehler: quellen.wetterFehler.slice(0, 120),
                      }
                    : null;
            }
            case 'tafel': {
                const leer = (fehler: string): Tafel => ({
                    art: 'tafel',
                    name: q.titel,
                    halt: '',
                    fehler,
                    abfahrten: [],
                });
                if (!quellen.livehub) {
                    return leer('Livehub nicht eingerichtet');
                }
                const id = this.tafelId(q.tafel, quellen);
                if (!id) {
                    return quellen.katalog.length > 0 || q.tafel ? leer('Tafel nicht gefunden') : null;
                }
                const t = quellen.tafeln.get(id);
                if (!t) {
                    return null;
                }
                if (!('art' in t)) {
                    return leer(t.fehler.slice(0, 120));
                }
                return q.titel ? { ...t, name: q.titel } : t;
            }
            case 'sonne':
                return quellen.ort
                    ? {
                          art: 'sonne',
                          ...(q.titel ? { titel: q.titel } : {}),
                          lat: quellen.ort.lat,
                          lon: quellen.ort.lon,
                          ...(q.tafel === 'kurve' || q.tafel === 'ring' ? { ansicht: q.tafel } : {}),
                      }
                    : null;
            case 'mond':
                return quellen.ort
                    ? {
                          art: 'mond',
                          ...(q.titel ? { titel: q.titel } : {}),
                          lat: quellen.ort.lat,
                          lon: quellen.ort.lon,
                          ansicht: MOND_ANSICHTEN.find(a => a === q.tafel) ?? 'phase',
                      }
                    : null;
            case 'radio':
                return { art: 'radio', sender: quellen.sender.slice(0, 10) };
            case 'messwerte': {
                const zeilen = [];
                for (const z of q.zeilen) {
                    if (!z.dp) {
                        continue;
                    }
                    const [s, i, s2, i2, er] = await Promise.all([
                        this.zustand(z.dp),
                        this.info(z.dp),
                        this.zustand(z.dp2),
                        this.info(z.dp2),
                        this.zustand(z.erreichbar),
                    ]);
                    zeilen.push({
                        name: (z.name || i?.geraet || i?.name || z.dp).slice(0, 40),
                        wert: i ? formatiere(s?.val, i) : 'fehlt',
                        ...(z.dp2 ? { zusatz: i2 ? formatiere(s2?.val, i2) : 'fehlt' } : {}),
                        erreichbar: z.erreichbar ? alsJaNein(er?.val) : null,
                        zeit: s?.ts ?? null,
                    });
                }
                return { art: 'messwerte', titel: (q.titel || TITEL.messwerte).slice(0, 40), zeilen };
            }
            case 'text': {
                const [s, i, s2, i2] = await Promise.all([
                    this.zustand(q.dp),
                    this.info(q.dp),
                    this.zustand(q.dp2),
                    this.info(q.dp2),
                ]);
                return {
                    art: 'text',
                    titel: (q.titel || i?.name || TITEL.text).slice(0, 40),
                    wert: q.dp ? (i ? formatiere(s?.val, i, 200) : 'Datenpunkt fehlt') : '',
                    ...(q.dp2 ? { info: i2 ? formatiere(s2?.val, i2, 120) : 'Datenpunkt fehlt' } : {}),
                };
            }
            case 'schalter': {
                const [s, i] = await Promise.all([this.zustand(q.dp), this.info(q.dp)]);
                return {
                    art: 'schalter',
                    titel: (q.titel || i?.name || TITEL.schalter).slice(0, 40),
                    an: alsJaNein(s?.val),
                    schreibbar: i?.schreibbar ?? false,
                    ...(i ? {} : { info: 'Datenpunkt fehlt' }),
                };
            }
            case 'licht': {
                const [s, i, s2, i2, s3, i3, s4, i4] = await Promise.all([
                    this.zustand(q.dp),
                    this.info(q.dp),
                    this.zustand(q.dp2),
                    this.info(q.dp2),
                    this.zustand(q.dp3),
                    this.info(q.dp3),
                    this.zustand(q.dp4),
                    this.info(q.dp4),
                ]);
                const weiss = q.dp3 ? weissAus(s3?.val, i3) : null;
                return {
                    art: 'licht',
                    titel: (q.titel || i?.name || TITEL.licht).slice(0, 40),
                    an: alsJaNein(s?.val),
                    hell: q.dp2 ? aufProzent(s2?.val, i2) : null,
                    ...(q.dp3 ? { weiss: weiss?.weiss ?? null, kelvin: weiss?.kelvin ?? null } : {}),
                    ...(q.dp4 ? { farbe: farbeAus(s4?.val, i4) } : {}),
                    schreibbar: i?.schreibbar ?? false,
                };
            }
            case 'thermostat': {
                const [s, i, s2, i2] = await Promise.all([
                    this.zustand(q.dp),
                    this.info(q.dp),
                    this.zustand(q.dp2),
                    this.info(q.dp2),
                ]);
                const min = i2?.min ?? 5;
                const max = i2?.max !== undefined && i2.max > min ? i2.max : Math.max(min + 1, 30);
                return {
                    art: 'thermostat',
                    titel: (q.titel || i2?.name || i?.name || TITEL.thermostat).slice(0, 40),
                    ist: q.dp ? zahlAus(s?.val) : null,
                    soll: q.dp2 ? zahlAus(s2?.val) : null,
                    min,
                    max: Math.min(max, min + 100),
                    schritt: max - min > 40 ? 1 : 0.5,
                    einheit: (i2?.einheit || i?.einheit || '°C').slice(0, 8),
                    schreibbar: !!q.dp2 && (i2?.schreibbar ?? false),
                    ...(q.tafel === 'regler' ? { regler: true } : {}),
                };
            }
            case 'rollladen': {
                const [s, i, i2] = await Promise.all([this.zustand(q.dp), this.info(q.dp), this.info(q.dp2)]);
                return {
                    art: 'rollladen',
                    titel: (q.titel || i?.name || TITEL.rollladen).slice(0, 40),
                    position: q.dp ? aufProzent(s?.val, i) : null,
                    stopp: !!q.dp2 && (i2?.schreibbar ?? false),
                    schreibbar: i?.schreibbar ?? false,
                };
            }
            case 'sprechen':
            case 'grundriss': {
                const g = this.o.grundriss;
                return g?.plan
                    ? grundrissInhalt(g.plan, q)
                    : {
                          art: q.art,
                          titel: (q.titel || TITEL[q.art]).slice(0, 40),
                          breite: 100,
                          hoehe: 100,
                          aussen: [],
                          raeume: [],
                          tueren: [],
                          fenster: [],
                          fehler: (g?.fehler ?? 'Kein Grundriss in den Einstellungen').slice(0, 120),
                      };
            }
            case 'abfall':
                return abfallInhalt(q, this.o.quellen());
            case 'nachrichten': {
                // tafel = Name einer RSS-Quelle, leer = alle Quellen
                const n = this.o.quellen();
                const meldungen = q.tafel ? n.ticker.filter(m => m.quelle === q.tafel) : n.ticker;
                const fehler =
                    n.tickerFehler && n.ticker.length === 0
                        ? n.tickerFehler
                        : q.tafel && meldungen.length === 0
                          ? `Keine Meldungen von ${q.tafel}`
                          : '';
                return {
                    art: 'nachrichten',
                    titel: (q.titel || q.tafel || TITEL.nachrichten).slice(0, 40),
                    meldungen: meldungen.slice(0, 12),
                    ...(fehler ? { fehler: fehler.slice(0, 120) } : {}),
                };
            }
        }
    }

    // Eingabe am Display: nur auf eigene Inhalte und deren beschreibbare Felder (Abschnitt 10)
    private async ereignis(id: string, d: Display, n: Ereignis): Promise<void> {
        const antwort = (ok: boolean, text?: string): void =>
            d.ziel.sende({ t: 'quittung', n: n.n, ok, ...(text ? { text } : {}) });
        const q = d.quellen.get(n.inhalt);
        const ziel = q ? this.ziel(q, n.setze) : undefined;
        if (!q || ziel === undefined) {
            antwort(
                false,
                q && ['schalter', 'licht', 'thermostat', 'rollladen'].includes(q.art)
                    ? 'Feld nicht beschreibbar'
                    : 'nicht steuerbar',
            );
            return;
        }
        this.o.ereignis?.(id, n.inhalt, n.setze);
        try {
            const i = await this.info(ziel.dp);
            if (!i?.schreibbar) {
                antwort(false, 'nur lesbar');
                return;
            }
            await this.o.daten.schreibe(ziel.dp, ziel.wert(i));
            antwort(true);
        } catch (e) {
            this.o.log.warn(`Display ${id}: ${n.inhalt} nicht geschrieben: ${(e as Error).message}`);
            antwort(false, 'Schreiben fehlgeschlagen');
        }
    }

    // Welcher Datenpunkt ein Feld vom Display aufnimmt und wie der Wert umgerechnet wird
    private ziel(
        q: Quelle,
        z: Ereignis['setze'],
    ): { dp: string; wert: (i: Datenpunktinfo) => boolean | number | string } | undefined {
        const an = q.art === 'schalter' || q.art === 'licht';
        if (z.an !== undefined && an && q.dp) {
            const wert = z.an;
            return { dp: q.dp, wert: i => (i.typ === 'number' ? Number(wert) : wert) };
        }
        if (q.art === 'licht') {
            if (z.hell !== undefined && q.dp2) {
                const p = z.hell;
                return { dp: q.dp2, wert: i => ausProzent(p, i) };
            }
            if (z.weiss !== undefined && q.dp3) {
                const w = z.weiss;
                return { dp: q.dp3, wert: i => weissZu(w, i) };
            }
            if (z.farbe !== undefined && q.dp4) {
                const f = z.farbe;
                return { dp: q.dp4, wert: i => farbeZu(f, i) };
            }
        }
        if (q.art === 'thermostat' && z.soll !== undefined && q.dp2) {
            const soll = z.soll;
            return {
                dp: q.dp2,
                wert: i => {
                    const v = Math.max(i.min ?? -50, Math.min(i.max ?? 100, soll));
                    return i.typ === 'string' ? String(v) : v;
                },
            };
        }
        if (q.art === 'rollladen') {
            if (z.position !== undefined && q.dp) {
                const p = z.position;
                return { dp: q.dp, wert: i => ausProzent(p, i) };
            }
            if (z.stopp && q.dp2) {
                return { dp: q.dp2, wert: i => (i.typ === 'number' ? 1 : true) };
            }
        }
        return undefined;
    }

    private async abosAbgleichen(): Promise<void> {
        const noetig = new Set<string>();
        for (const d of this.displays.values()) {
            for (const q of d.quellen.values()) {
                for (const dp of datenpunkteVon(q)) {
                    noetig.add(dp);
                }
            }
            if (d.e.anzeige.zeitplan && d.e.anzeige.weckDp) {
                noetig.add(d.e.anzeige.weckDp);
            }
        }
        const neu = [...noetig].filter(dp => !this.abonniert.has(dp));
        const weg = [...this.abonniert].filter(dp => !noetig.has(dp));
        this.abonniert = noetig;
        for (const dp of weg) {
            this.zustaende.delete(dp);
            this.infos.delete(dp);
        }
        // Vor dem Lesen abonnieren, damit keine Änderung dazwischen verloren geht
        if (neu.length > 0) {
            for (const dp of neu) {
                this.zustaende.delete(dp);
            }
            await this.o.daten.abonniere(neu).catch(() => undefined);
        }
        if (weg.length > 0) {
            await this.o.daten.kuendige(weg).catch(() => undefined);
        }
    }
}

// Abfall: eine Tonne (Kennung in q.tafel) oder alle sichtbaren, nach Tagen bis zur Abholung
export function abfallInhalt(q: Quelle, stand: Quellstand): Abfall {
    const a = stand.abfall;
    const alle = !q.tafel;
    const tonnen = (a?.tonnen ?? []).filter(t => alle || t.kennung === q.tafel);
    const fehler = stand.abfallFehler && !a ? { fehler: stand.abfallFehler.slice(0, 120) } : {};
    if (!a) {
        return {
            art: 'abfall',
            titel: (q.titel || 'Abfall').slice(0, 40),
            tonnen: [],
            ...(stand.abfallFehler ? fehler : { fehler: 'Kalender wird geladen' }),
        };
    }
    if (tonnen.length === 0) {
        return {
            art: 'abfall',
            titel: (q.titel || 'Abfall').slice(0, 40),
            tonnen: [],
            fehler: alle ? 'Keine Tonnen' : 'Tonne nicht mehr im Kalender',
        };
    }
    const zeilen = tonnen
        .map((t: Abfalltonne) => {
            const n = naechsterTermin(t, a.heute);
            return {
                name: t.name,
                farbe: t.farbe,
                tage: n ? Math.min(n.tage, 400) : null,
                ...(n ? { datum: datumKurz(n.datum) } : {}),
            };
        })
        .sort((x, y) => (x.tage ?? 9999) - (y.tage ?? 9999) || x.name.localeCompare(y.name));
    return { art: 'abfall', titel: (q.titel || (alle ? 'Abfall' : tonnen[0].name)).slice(0, 40), tonnen: zeilen };
}
