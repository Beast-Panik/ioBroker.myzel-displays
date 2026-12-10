// Bluetooth-Proxy: Werte von Sensoren, die ein Display in der Nähe hört, als ble.<mac>.* (KONZEPT-DISPLAYS.md A8).
// Mehrere Displays können denselben Sensor hören; es gilt die jeweils letzte Meldung, dazu steht, wer sie geschickt hat.
import type { BleFormat, BleFund, BleGeraet, BleWert } from '../inhalte/typen';

type Common = ioBroker.StateCommon;
const n = (de: string, en: string): ioBroker.StringOrTranslated => ({ de, en });
const wert = (name: ioBroker.StringOrTranslated, role: string, unit?: string): Common => ({
    name,
    type: 'number',
    role,
    ...(unit ? { unit } : {}),
    read: true,
    write: false,
});

export const BLE_DATENPUNKTE: Record<BleWert, Common> = {
    temperatur: wert(n('Temperatur', 'Temperature'), 'value.temperature', '°C'),
    feuchte: wert(n('Luftfeuchte', 'Humidity'), 'value.humidity', '%'),
    batterie: wert(n('Batterie', 'Battery'), 'value.battery', '%'),
    spannung: wert(n('Batteriespannung', 'Battery voltage'), 'value.voltage', 'V'),
    druck: wert(n('Luftdruck', 'Pressure'), 'value.pressure', 'hPa'),
    helligkeit: wert(n('Helligkeit', 'Illuminance'), 'value.brightness', 'lx'),
    co2: wert(n('CO2', 'CO2'), 'value.co2', 'ppm'),
    bewegung: wert(n('Bewegung (1 = erkannt)', 'Motion'), 'sensor.motion'),
    oeffnung: wert(n('Fenster/Tür (1 = offen)', 'Window/door (1 = open)'), 'sensor.window'),
    taste: wert(n('Taste (letztes Ereignis)', 'Button (last event)'), 'value'),
};

const ALLGEMEIN: Record<string, Common> = {
    rssi: wert(n('Empfangsstärke', 'Signal'), 'value', 'dBm'),
    display: { name: n('Gehört von', 'Heard by'), type: 'string', role: 'text', read: true, write: false },
    zuletzt: { name: n('Zuletzt gehört', 'Last seen'), type: 'number', role: 'date', read: true, write: false },
};

// Datenpunkte eines Sensors; nur bekannte Werte, MAC nur aus 12 Hexziffern
export function bleWerte(
    display: string,
    g: BleGeraet,
    jetzt: number,
): Record<string, ioBroker.StateValue> | undefined {
    if (!/^[0-9a-f]{12}$/.test(g.mac)) {
        return undefined;
    }
    const d: Record<string, ioBroker.StateValue> = { rssi: g.rssi, display, zuletzt: jetzt };
    for (const [k, v] of Object.entries(g.werte)) {
        if (k in BLE_DATENPUNKTE && typeof v === 'number' && Number.isFinite(v)) {
            d[k] = v;
        }
    }
    return d;
}

// Namen der Sensoren: Der Name steht am Objekt ble.<mac> (common.name), die IDs bleiben die MAC. Eigene Namen kommen
// aus dem Gerätemanager, dem Suchergebnis oder der Tabelle in den Instanzeinstellungen; der Proxy überschreibt sie nie.
export const BLE_NAME_LAENGE = 40;
export const TYPNAME: Record<string, string> = { pvvx: 'pvvx/ATC', xiaomi: 'Xiaomi', bthome: 'BTHome' };

/** Name ohne eigenen: was der Sensor sendet, sonst Typ und MAC */
export const automatischerName = (mac: string, typ?: string, gesendet?: string): string =>
    gesendet?.slice(0, 32) || `${TYPNAME[typ ?? ''] ?? 'Sensor'} ${mac}`;

/** MAC aus „4C:65:A8:…“, „4c65a8…“ oder mit Bindestrichen; undefined, wenn es keine ist */
export function macAus(text: unknown): string | undefined {
    if (typeof text !== 'string') {
        return undefined;
    }
    const mac = text
        .trim()
        .toLowerCase()
        .replace(/[:\-\s]/g, '');
    return /^[0-9a-f]{12}$/.test(mac) ? mac : undefined;
}

const textAus = (name: unknown): string => {
    if (typeof name === 'string') {
        return name;
    }
    if (typeof name === 'object' && name !== null) {
        const n = name as Record<string, unknown>;
        const t = n.de ?? n.en ?? Object.values(n)[0];
        return typeof t === 'string' ? t : '';
    }
    return '';
};

/** Ein Sensor, wie er im Objektbaum steht */
export interface BleSensor {
    mac: string;
    name: string;
    // eigener Name, sonst leer
    eigen: string;
    typ?: string;
    gesendet?: string;
    felder: string[];
}

/** Eine Zeile der Tabelle in den Instanzeinstellungen */
export interface BleNamenzeile {
    mac: string;
    name: string;
}

interface Schreiber {
    namespace: string;
    getObjectAsync(id: string): Promise<ioBroker.Object | null | undefined>;
    setObjectNotExistsAsync(id: string, obj: ioBroker.SettableObject): Promise<unknown>;
    extendObjectAsync(id: string, obj: ioBroker.PartialObject): Promise<unknown>;
    setStateChangedAsync(id: string, wert: ioBroker.StateValue, ack: boolean): Promise<unknown>;
    getStateAsync(id: string): Promise<ioBroker.State | null | undefined>;
    getObjectViewAsync(
        design: 'system',
        search: 'device' | 'state',
        params: { startkey: string; endkey: string },
    ): Promise<{ rows: { id: string; value: ioBroker.Object }[] }>;
}

interface Bekannt {
    name: string;
    eigen: string;
    typ?: string;
    gesendet?: string;
}

export class BleAblage {
    private readonly angelegt = new Set<string>();
    private readonly bekannt = new Map<string, Bekannt>();

    /** geaendert: Name eines Sensors hat sich geändert, die Displays bekommen ihn neu */
    public constructor(
        private readonly adapter: Schreiber,
        private readonly geaendert: (mac: string) => void = () => undefined,
    ) {}

    public async melde(display: string, geraete: BleGeraet[]): Promise<void> {
        const jetzt = Date.now();
        for (const g of geraete.slice(0, 32)) {
            const werte = bleWerte(display, g, jetzt);
            if (!werte) {
                continue;
            }
            await this.anlegen(g, Object.keys(werte));
            for (const [k, v] of Object.entries(werte)) {
                await this.adapter.setStateChangedAsync(`ble.${g.mac}.${k}`, v, true);
            }
        }
    }

    /** Eigener Name; leer = wieder der automatische. Legt den Sensor an, wenn ihn noch kein Display gehört hat. */
    public async setzeName(mac: string, name: string, tabelle?: string): Promise<string> {
        const eigen = name.trim().slice(0, BLE_NAME_LAENGE);
        const b = await this.lies(mac);
        const neu = eigen || automatischerName(mac, b?.typ, b?.gesendet);
        const native: Record<string, unknown> = { name: eigen, ...(tabelle !== undefined ? { tabelle } : {}) };
        if (!b) {
            await this.ordner();
            await this.adapter.setObjectNotExistsAsync(`ble.${mac}`, {
                type: 'device',
                common: { name: neu },
                native,
            });
            this.angelegt.add(mac);
        } else {
            await this.adapter.extendObjectAsync(`ble.${mac}`, { common: { name: neu }, native });
        }
        const alt = b?.name;
        this.bekannt.set(mac, { name: neu, eigen, typ: b?.typ, gesendet: b?.gesendet });
        if (alt !== neu) {
            this.geaendert(mac);
        }
        return neu;
    }

    /**
     * Tabelle aus den Instanzeinstellungen beim Start: Eine Zeile gilt nur, wenn sie seit dem letzten Mal geändert
     * wurde. So überschreibt die Tabelle keinen Namen, der danach im Suchergebnis vergeben wurde.
     */
    public async tabelleUebernehmen(zeilen: BleNamenzeile[]): Promise<{ gesetzt: number; ungueltig: number }> {
        let gesetzt = 0;
        let ungueltig = 0;
        for (const z of zeilen.slice(0, 64)) {
            const mac = macAus(z?.mac);
            const name = typeof z?.name === 'string' ? z.name.trim().slice(0, BLE_NAME_LAENGE) : '';
            if (!mac) {
                ungueltig += z?.mac || name ? 1 : 0;
                continue;
            }
            // Geleerte Zeile: zurück zum automatischen Namen, aber nur, wenn die Tabelle vorher einen gesetzt hatte
            const o = await this.adapter.getObjectAsync(`ble.${mac}`);
            const vorher = (o?.native as { tabelle?: unknown } | undefined)?.tabelle;
            if ((typeof vorher === 'string' ? vorher : '') === name) {
                continue;
            }
            await this.setzeName(mac, name, name);
            gesetzt++;
        }
        return { gesetzt, ungueltig };
    }

    /** Alle Sensoren im Objektbaum, mit den Datenpunkten, die es zu ihnen gibt */
    public async alle(): Promise<BleSensor[]> {
        const ns = this.adapter.namespace;
        const bereich = { startkey: `${ns}.ble.`, endkey: `${ns}.ble.香` };
        const [geraete, zustaende] = await Promise.all([
            this.adapter.getObjectViewAsync('system', 'device', bereich),
            this.adapter.getObjectViewAsync('system', 'state', bereich),
        ]);
        const felder = new Map<string, string[]>();
        for (const r of zustaende.rows) {
            const [mac, feld] = r.id.slice(`${ns}.ble.`.length).split('.');
            if (mac && feld) {
                felder.set(mac, [...(felder.get(mac) ?? []), feld]);
            }
        }
        const liste: BleSensor[] = [];
        for (const r of geraete.rows) {
            const mac = r.id.slice(`${ns}.ble.`.length);
            if (!/^[0-9a-f]{12}$/.test(mac)) {
                continue;
            }
            const b = bekanntAus(mac, r.value);
            liste.push({ mac, ...b, felder: felder.get(mac) ?? [] });
        }
        return liste.sort((a, c) => a.name.localeCompare(c.name, 'de'));
    }

    /** Name, eigener Name (sonst leer) und der Name, der ohne eigenen gälte */
    public async name(mac: string): Promise<{ name: string; eigen: string; automatisch: string } | undefined> {
        const b = await this.lies(mac);
        return b ? { name: b.name, eigen: b.eigen, automatisch: automatischerName(mac, b.typ, b.gesendet) } : undefined;
    }

    /** Letzte Werte, Display und Zeitpunkt, für die Tabelle in den Instanzeinstellungen */
    public async zuletzt(mac: string): Promise<Record<string, ioBroker.StateValue>> {
        const felder = ['temperatur', 'feuchte', 'batterie', 'rssi', 'display', 'zuletzt'];
        const zustaende = await Promise.all(felder.map(f => this.adapter.getStateAsync(`ble.${mac}.${f}`)));
        const werte: Record<string, ioBroker.StateValue> = {};
        felder.forEach((f, i) => {
            const v = zustaende[i]?.val;
            if (v !== undefined && v !== null && v !== '') {
                werte[f] = v;
            }
        });
        return werte;
    }

    /** Objekt ble.<mac> wurde geändert, etwa im Objektbaum umbenannt */
    public objektGeaendert(mac: string, obj: ioBroker.Object | null | undefined): void {
        const alt = this.bekannt.get(mac)?.name;
        if (obj) {
            const b = bekanntAus(mac, obj);
            // Im Objektbaum umbenannt: als eigenen Namen vermerken, sonst folgte er dem, was der Sensor sendet
            const neu = textAus(obj.common?.name).trim().slice(0, BLE_NAME_LAENGE);
            if (neu && neu !== b.eigen && neu !== automatischerName(mac, b.typ, b.gesendet) && neu !== alt) {
                b.eigen = neu;
                void this.adapter.extendObjectAsync(`ble.${mac}`, { native: { name: neu } }).catch(() => undefined);
            }
            this.bekannt.set(mac, b);
        } else {
            this.bekannt.delete(mac);
            this.angelegt.delete(mac);
        }
        if (alt !== this.bekannt.get(mac)?.name) {
            this.geaendert(mac);
        }
    }

    private async lies(mac: string): Promise<Bekannt | undefined> {
        if (!this.bekannt.has(mac)) {
            const o = await this.adapter.getObjectAsync(`ble.${mac}`);
            if (!o) {
                return undefined;
            }
            this.bekannt.set(mac, bekanntAus(mac, o));
        }
        return this.bekannt.get(mac);
    }

    private async ordner(): Promise<void> {
        if (!this.angelegt.has('ble')) {
            await this.adapter.setObjectNotExistsAsync('ble', {
                type: 'folder',
                common: { name: n('Bluetooth-Sensoren (über Displays)', 'Bluetooth sensors (via displays)') },
                native: {},
            });
            this.angelegt.add('ble');
        }
    }

    private async anlegen(g: BleGeraet, felder: string[]): Promise<void> {
        await this.ordner();
        const gesendet = g.name?.slice(0, 32) || undefined;
        const b = await this.lies(g.mac);
        if (!b) {
            const name = automatischerName(g.mac, g.typ, gesendet);
            await this.adapter.setObjectNotExistsAsync(`ble.${g.mac}`, {
                type: 'device',
                common: { name },
                native: { typ: g.typ, ...(gesendet ? { gesendet } : {}) },
            });
            this.bekannt.set(g.mac, { name, eigen: '', typ: g.typ, gesendet });
            this.angelegt.add(g.mac);
        } else if (b.typ !== g.typ || (gesendet && b.gesendet !== gesendet)) {
            // Ohne eigenen Namen folgt der Name dem, was der Sensor sendet
            const eigen = b.eigen;
            const name = eigen || automatischerName(g.mac, g.typ, gesendet ?? b.gesendet);
            await this.adapter.extendObjectAsync(`ble.${g.mac}`, {
                common: { name },
                native: { typ: g.typ, ...(gesendet ? { gesendet } : {}) },
            });
            this.bekannt.set(g.mac, { name, eigen, typ: g.typ, gesendet: gesendet ?? b.gesendet });
            if (name !== b.name) {
                this.geaendert(g.mac);
            }
        }
        for (const f of felder) {
            const id = `ble.${g.mac}.${f}`;
            if (this.angelegt.has(id)) {
                continue;
            }
            const common = BLE_DATENPUNKTE[f as BleWert] ?? ALLGEMEIN[f];
            await this.adapter.setObjectNotExistsAsync(id, { type: 'state', common, native: {} });
            this.angelegt.add(id);
        }
    }
}

// Eigener Name steht in native.name; Objekte von vor 0.1.6 haben keinen und tragen den Namen, den der Sensor sendet
function bekanntAus(mac: string, o: ioBroker.Object): Bekannt {
    const native = (o.native ?? {}) as { name?: unknown; typ?: unknown; gesendet?: unknown };
    const typ = typeof native.typ === 'string' ? native.typ : undefined;
    const gesendet = typeof native.gesendet === 'string' && native.gesendet ? native.gesendet : undefined;
    const name = textAus(o.common?.name) || automatischerName(mac, typ, gesendet);
    const eigen = typeof native.name === 'string' ? native.name : '';
    return { name, eigen, typ, gesendet };
}

// Suche im Display-Manager: was ein gefundenes Gerät ist und was zu tun ist, damit der Proxy es meldet

// Produktkennungen aus dem Xiaomi-MiBeacon; die Thermometer mit Telink-Chip lassen sich auf die Firmware von pvvx umstellen
const XIAOMI_MODELLE: Record<number, { name: string; pvvx: boolean }> = {
    0x0098: { name: 'HHCCJCY01 (Mi Flora)', pvvx: false },
    0x01aa: { name: 'LYWSDCGQ', pvvx: false },
    0x045b: { name: 'LYWSD02', pvvx: false },
    0x055b: { name: 'LYWSD03MMC', pvvx: true },
    0x0347: { name: 'CGG1', pvvx: true },
    0x0387: { name: 'MHO-C401', pvvx: true },
    0x06d3: { name: 'MHO-C303', pvvx: false },
};

const FORMATE: Record<BleFormat, ioBroker.StringOrTranslated> = {
    bthome: n('BTHome', 'BTHome'),
    pvvx: n('pvvx', 'pvvx'),
    atc: n('ATC1441', 'ATC1441'),
    xiaomi: n('Xiaomi MiBeacon', 'Xiaomi MiBeacon'),
    'bthome-verschluesselt': n('BTHome verschlüsselt', 'BTHome encrypted'),
    'xiaomi-verschluesselt': n('Xiaomi verschlüsselt', 'Xiaomi encrypted'),
    'xiaomi-ohne-werte': n('Xiaomi ohne Messwerte', 'Xiaomi without readings'),
    qingping: n('Qingping', 'Qingping'),
    unlesbar: n('unbekannter Aufbau', 'unknown layout'),
};

export const macText = (mac: string): string => (mac.match(/../g) ?? []).join(':').toUpperCase();

export interface Fundbeschreibung {
    titel: string;
    lesbar: boolean;
    zeile: { de: string; en: string };
    hinweis: { de: string; en: string };
}

export function fundBeschreiben(f: BleFund, namespace: string): Fundbeschreibung {
    const modell = f.produkt !== undefined ? XIAOMI_MODELLE[f.produkt] : undefined;
    const produkt = f.produkt !== undefined && !modell ? `Xiaomi 0x${f.produkt.toString(16).padStart(4, '0')}` : '';
    const titel =
        [f.name, modell?.name ?? produkt].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ') || 'Sensor';
    const format = FORMATE[f.format] as { de: string; en: string };
    const zeile = {
        de: `${macText(f.mac)} · ${f.rssi} dBm · ${format.de}`,
        en: `${macText(f.mac)} · ${f.rssi} dBm · ${format.en}`,
    };
    const lesbar = f.format === 'bthome' || f.format === 'pvvx' || f.format === 'atc' || f.format === 'xiaomi';
    let hinweis: { de: string; en: string };
    if (lesbar) {
        hinweis = { de: `Wird gemeldet unter ${namespace}.ble.${f.mac}`, en: `Reported as ${namespace}.ble.${f.mac}` };
    } else if (f.format === 'bthome-verschluesselt') {
        hinweis = {
            de: 'Die Werte sind verschlüsselt. Schalte die Verschlüsselung im Sensor aus, dann meldet der Proxy sie.',
            en: 'The readings are encrypted. Turn encryption off in the sensor and the proxy reports them.',
        };
    } else if (f.format === 'xiaomi-verschluesselt') {
        hinweis = modell?.pvvx
            ? {
                  de: 'Originalfirmware von Xiaomi, die Werte sind verschlüsselt. Lesbar wird der Sensor mit der freien Firmware von pvvx (ATC_MiThermometer, im Browser per Bluetooth aufspielbar); dort Format BTHome oder pvvx wählen.',
                  en: 'Original Xiaomi firmware, the readings are encrypted. Flash the free pvvx firmware (ATC_MiThermometer, in the browser via Bluetooth) and choose the BTHome or pvvx format.',
              }
            : {
                  de: 'Die Werte sind verschlüsselt; ohne Schlüssel liest der Proxy sie nicht.',
                  en: 'The readings are encrypted; the proxy cannot read them without a key.',
              };
    } else if (f.format === 'xiaomi-ohne-werte' && f.produkt !== undefined && !modell) {
        hinweis = {
            de: 'Xiaomi-Gerät ohne Messwerte, vermutlich kein Sensor.',
            en: 'Xiaomi device without readings, probably not a sensor.',
        };
    } else if (f.format === 'xiaomi-ohne-werte') {
        hinweis = {
            de: 'Während der Suche kamen keine Messwerte. Manche Sensoren senden sie nur alle paar Minuten: länger suchen oder kurz die Taste am Sensor drücken.',
            en: 'No readings arrived during the search. Some sensors send them only every few minutes: search longer or briefly press the button on the sensor.',
        };
    } else if (f.format === 'qingping') {
        hinweis = {
            de: 'Das Format von Qingping liest der Proxy noch nicht.',
            en: 'The proxy does not read the Qingping format yet.',
        };
    } else {
        hinweis = { de: 'Sensordaten in unbekanntem Aufbau.', en: 'Sensor data in an unknown layout.' };
    }
    return { titel, lesbar, zeile, hinweis };
}
