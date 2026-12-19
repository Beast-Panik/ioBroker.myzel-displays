// Was ein Display zeigt und wie es sich verhält; liegt im Geräteobjekt unter native.anzeige und wird im Gerätemanager
// bearbeitet. Gelesen wird nachsichtig: Fehlt etwas oder ist es unbrauchbar, gilt die Vorgabe.

export const ARTEN = [
    'leer',
    'wetter',
    'tafel',
    'messwerte',
    'sonne',
    'mond',
    'radio',
    'text',
    'schalter',
    'licht',
    'thermostat',
    'rollladen',
    'nachrichten',
    'abfall',
] as const;
export type Art = (typeof ARTEN)[number];

export const ZEILEN = 3;

export interface Zeile {
    name: string;
    dp: string;
    dp2: string;
    erreichbar: string;
}

// Woher ein Inhalt kommt. Welche Felder zählen, hängt von der Art ab:
// tafel: tafel (Livehub-Kennung oder #n für die n-te Tafel des Kontos);
// messwerte: zeilen; text: dp (Wert), dp2 (Info); schalter: dp; licht: dp (an), dp2 (Helligkeit), dp3 (Weißton),
// dp4 (Farbe); thermostat: dp (Ist), dp2 (Soll), tafel = „regler“ für einen Regler statt − und +; rollladen: dp (Position, 100 = offen), dp2 (Stopp);
// nachrichten: die Schlagzeilen der RSS-Quellen; abfall: tafel = Kennung der Tonne, leer = alle Tonnen;
// sonne und mond: tafel = Ansicht (SONNEN_ANSICHTEN, MOND_ANSICHTEN), leer = die erste.
export interface Quelle {
    art: Art;
    titel: string;
    tafel: string;
    dp: string;
    dp2: string;
    dp3: string;
    dp4: string;
    zeilen: Zeile[];
}

export interface Kachel {
    seite: number;
    x: number;
    y: number;
    b: number;
    h: number;
    quelle: Quelle;
}

export interface Anzeigeeinstellungen {
    helligkeit: number;
    akkuDimmen: boolean;
    akkuHelligkeit: number;
    zeitplan: boolean;
    werktagVon: string;
    werktagBis: string;
    wochenendeVon: string;
    wochenendeBis: string;
    wachSek: number;
    // Weitere Seiten: ohne Berührung so viele Sekunden, dann zurück zur Startseite; 0 = nie
    startNachSek: number;
    kameraAn: boolean;
    kameraBenutzer: string;
    // verschlüsselt mit adapter.encrypt
    kameraPasswort: string;
    kameraDrehung: number;
    // Sensoren: Bewegen weckt (Lagesensor), Bewegungsmelder aus ioBroker weckt, Kamera als Sensor (Anwesenheit,
    // Raumhelligkeit), Geräuschpegel, Bluetooth-Proxy
    bewegungWeckt: boolean;
    weckDp: string;
    kameraSensor: boolean;
    anwesenheitWeckt: boolean;
    autoHelligkeit: boolean;
    geraeusch: boolean;
    ble: boolean;
    // Bluetooth-Durchreiche für Etikettendrucker (KONZEPT-DISPLAYS.md 15.3); nur mit ble, Vorgabe aus
    bleDurchreiche: boolean;
}

// Was die Laufschrift in der oberen Zeile zeigt
// Ansichten von Sonne und Mond auf der Startseite (Tab5 ab 0.10.23); die erste ist die Vorgabe
export const SONNEN_ANSICHTEN = ['zeiten', 'kurve', 'ring'] as const;
export const MOND_ANSICHTEN = ['phase', 'woche', 'monat', 'bahn', 'himmel'] as const;

export const LAUFSCHRIFT_QUELLEN = ['nachrichten', 'wetter', 'beides'] as const;
export type Laufschriftquelle = (typeof LAUFSCHRIFT_QUELLEN)[number];

export interface DisplayEinstellungen {
    start: Quelle[];
    ticker: boolean;
    tickerQuelle: Laufschriftquelle;
    seitentitel: string[];
    kacheln: Kachel[];
    anzeige: Anzeigeeinstellungen;
}

// Feste Plätze der Tab5-Startseite in der Reihenfolge der Firmware (ui.cpp, PLAETZE)
export const PLAETZE = [
    { name: 'Oben links', vorgabe: 'wetter' },
    { name: 'Oben rechts', vorgabe: 'leer' },
    { name: 'Links Mitte', vorgabe: 'sonne' },
    { name: 'Unten links', vorgabe: 'tafel' },
    { name: 'Unten rechts', vorgabe: 'tafel' },
    { name: 'Ganz unten', vorgabe: 'tafel' },
    { name: 'Rechts unter der Uhr', vorgabe: 'radio' },
] as const;

export const SEITEN_MAX = 8;
export const KACHELN_MAX = 48;
export const RASTER_VORGABE = { spalten: 4, zeilen: 6 };

export const leereQuelle = (art: Art = 'leer'): Quelle => ({
    art,
    titel: '',
    tafel: '',
    dp: '',
    dp2: '',
    dp3: '',
    dp4: '',
    zeilen: Array.from({ length: ZEILEN }, () => ({ name: '', dp: '', dp2: '', erreichbar: '' })),
});

export function vorgabe(): DisplayEinstellungen {
    let tafel = 0;
    return {
        start: PLAETZE.map(p => {
            const q = leereQuelle(p.vorgabe);
            if (p.vorgabe === 'tafel') {
                q.tafel = `#${++tafel}`;
            }
            return q;
        }),
        ticker: true,
        tickerQuelle: 'nachrichten',
        seitentitel: [],
        kacheln: [],
        anzeige: {
            helligkeit: 60,
            akkuDimmen: true,
            akkuHelligkeit: 30,
            zeitplan: true,
            werktagVon: '06:00',
            werktagBis: '23:00',
            wochenendeVon: '07:00',
            wochenendeBis: '23:00',
            wachSek: 30,
            startNachSek: 60,
            kameraAn: false,
            kameraBenutzer: '',
            kameraPasswort: '',
            kameraDrehung: 1,
            bewegungWeckt: true,
            weckDp: '',
            kameraSensor: false,
            anwesenheitWeckt: true,
            autoHelligkeit: false,
            geraeusch: false,
            ble: false,
            bleDurchreiche: false,
        },
    };
}

const text = (w: unknown, max: number, sonst = ''): string => (typeof w === 'string' ? w.slice(0, max) : sonst);
const ganz = (w: unknown, min: number, max: number, sonst: number): number =>
    typeof w === 'number' && Number.isInteger(w) && w >= min && w <= max ? w : sonst;
const jaNein = (w: unknown, sonst: boolean): boolean => (typeof w === 'boolean' ? w : sonst);
const uhrzeit = (w: unknown, sonst: string): string =>
    typeof w === 'string' && /^([01]\d|2[0-4]):[0-5]\d$/.test(w) && w <= '24:00' ? w : sonst;
const datenpunkt = (w: unknown): string => (typeof w === 'string' && w.length <= 255 && !/[\s*?"'`]/.test(w) ? w : '');
const objekt = (w: unknown): Record<string, unknown> =>
    typeof w === 'object' && w !== null && !Array.isArray(w) ? (w as Record<string, unknown>) : {};

export function quelleAus(w: unknown, sonst: Quelle = leereQuelle()): Quelle {
    const o = objekt(w);
    const art = ARTEN.includes(o.art as Art) ? (o.art as Art) : sonst.art;
    const zeilen = Array.isArray(o.zeilen) ? o.zeilen : [];
    return {
        art,
        titel: text(o.titel, 40),
        tafel: text(o.tafel, 40).trim(),
        dp: datenpunkt(o.dp),
        dp2: datenpunkt(o.dp2),
        dp3: datenpunkt(o.dp3),
        dp4: datenpunkt(o.dp4),
        zeilen: Array.from({ length: ZEILEN }, (_, i) => {
            const z = objekt(zeilen[i]);
            return {
                name: text(z.name, 40),
                dp: datenpunkt(z.dp),
                dp2: datenpunkt(z.dp2),
                erreichbar: datenpunkt(z.erreichbar),
            };
        }),
    };
}

export function einstellungenAus(w: unknown): DisplayEinstellungen {
    const v = vorgabe();
    const o = objekt(w);
    const a = objekt(o.anzeige);
    const start = Array.isArray(o.start) ? o.start : [];
    const kacheln = Array.isArray(o.kacheln) ? o.kacheln.slice(0, KACHELN_MAX) : [];
    return {
        start: v.start.map((q, i) => (i < start.length ? quelleAus(start[i], q) : q)),
        ticker: jaNein(o.ticker, v.ticker),
        tickerQuelle: LAUFSCHRIFT_QUELLEN.find(q => q === o.tickerQuelle) ?? v.tickerQuelle,
        seitentitel: (Array.isArray(o.seitentitel) ? o.seitentitel : []).slice(0, SEITEN_MAX).map(t => text(t, 40)),
        kacheln: kacheln.map(k => {
            const ko = objekt(k);
            return {
                seite: ganz(ko.seite, 1, SEITEN_MAX, 1),
                x: ganz(ko.x, 1, 12, 1),
                y: ganz(ko.y, 1, 16, 1),
                b: ganz(ko.b, 1, 12, 1),
                h: ganz(ko.h, 1, 16, 1),
                quelle: quelleAus(ko.quelle),
            };
        }),
        anzeige: {
            helligkeit: ganz(a.helligkeit, 0, 100, v.anzeige.helligkeit),
            akkuDimmen: jaNein(a.akkuDimmen, v.anzeige.akkuDimmen),
            akkuHelligkeit: ganz(a.akkuHelligkeit, 0, 100, v.anzeige.akkuHelligkeit),
            zeitplan: jaNein(a.zeitplan, v.anzeige.zeitplan),
            werktagVon: uhrzeit(a.werktagVon, v.anzeige.werktagVon),
            werktagBis: uhrzeit(a.werktagBis, v.anzeige.werktagBis),
            wochenendeVon: uhrzeit(a.wochenendeVon, v.anzeige.wochenendeVon),
            wochenendeBis: uhrzeit(a.wochenendeBis, v.anzeige.wochenendeBis),
            wachSek: ganz(a.wachSek, 5, 3600, v.anzeige.wachSek),
            startNachSek: ganz(a.startNachSek, 0, 3600, v.anzeige.startNachSek),
            kameraAn: jaNein(a.kameraAn, v.anzeige.kameraAn),
            kameraBenutzer: text(a.kameraBenutzer, 40),
            kameraPasswort: text(a.kameraPasswort, 400),
            kameraDrehung: ganz(a.kameraDrehung, 0, 3, v.anzeige.kameraDrehung),
            bewegungWeckt: jaNein(a.bewegungWeckt, v.anzeige.bewegungWeckt),
            weckDp: datenpunkt(a.weckDp),
            kameraSensor: jaNein(a.kameraSensor, v.anzeige.kameraSensor),
            anwesenheitWeckt: jaNein(a.anwesenheitWeckt, v.anzeige.anwesenheitWeckt),
            autoHelligkeit: jaNein(a.autoHelligkeit, v.anzeige.autoHelligkeit),
            geraeusch: jaNein(a.geraeusch, v.anzeige.geraeusch),
            ble: jaNein(a.ble, v.anzeige.ble),
            bleDurchreiche: jaNein(a.bleDurchreiche, v.anzeige.bleDurchreiche),
        },
    };
}

// Halbe Stunden von bis als 48 Bit in 12 Hexziffern (Bit h = halbe Stunde ab h·30 min); über Mitternacht erlaubt
export function halbstunden(von: string, bis: string): string {
    const h = (t: string): number => {
        const [s, m] = t.split(':').map(Number);
        return Math.min(48, Math.round((s * 60 + m) / 30));
    };
    const a = h(von);
    const b = h(bis);
    let bits = 0n;
    for (let i = 0; i < 48; i++) {
        const drin = a <= b ? i >= a && i < b : i >= a || i < b;
        if (drin) {
            bits |= 1n << BigInt(i);
        }
    }
    return bits.toString(16).padStart(12, '0');
}

// Montag bis Sonntag
export function wochenplan(a: Anzeigeeinstellungen): string[] | null {
    if (!a.zeitplan) {
        return null;
    }
    const werktag = halbstunden(a.werktagVon, a.werktagBis);
    const wochenende = halbstunden(a.wochenendeVon, a.wochenendeBis);
    return [werktag, werktag, werktag, werktag, werktag, wochenende, wochenende];
}

// Alle Datenpunkte, die eine Quelle liest
export function datenpunkteVon(q: Quelle): string[] {
    switch (q.art) {
        case 'messwerte':
            return q.zeilen.flatMap(z => [z.dp, z.dp2, z.erreichbar]).filter(Boolean);
        case 'text':
        case 'thermostat':
        case 'rollladen':
            return [q.dp, q.dp2].filter(Boolean);
        case 'licht':
            return [q.dp, q.dp2, q.dp3, q.dp4].filter(Boolean);
        case 'schalter':
            return [q.dp].filter(Boolean);
        default:
            return [];
    }
}

// Am Display eingestellte Helligkeit in die gespeicherten Einstellungen übernehmen, sonst setzte der nächste Stand
// sie zurück und das Formular zeigte einen alten Wert. undefined: unbrauchbar oder schon so gespeichert.
// Beide Werte in einem Schritt: Zwei getrennte Schreibvorgänge könnten sich gegenseitig überschreiben.
export function mitHelligkeit(
    gespeichert: unknown,
    werte: { helligkeit?: unknown; akkuHelligkeit?: unknown },
): DisplayEinstellungen | undefined {
    const e = einstellungenAus(gespeichert);
    const anzeige = { ...e.anzeige };
    let geaendert = false;
    for (const feld of ['helligkeit', 'akkuHelligkeit'] as const) {
        const w = werte[feld];
        if (typeof w !== 'number' || !Number.isFinite(w)) {
            continue;
        }
        const h = Math.round(w);
        if (h >= 0 && h <= 100 && anzeige[feld] !== h) {
            anzeige[feld] = h;
            geaendert = true;
        }
    }
    return geaendert ? { ...e, anzeige } : undefined;
}
