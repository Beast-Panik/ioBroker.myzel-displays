import type { Befehl, DisplayMesswerte, Neustart } from '../inhalte/typen';

// Datenpunkte je Display zum Steuern (anzeige.*, radio.*) und für seine eigenen Werte (messwerte.*), KONZEPT-DISPLAYS.md 7.1.
// Befehle bekommen ack=true erst, wenn das Display sie umgesetzt hat.

type Common = ioBroker.StateCommon;

const n = (de: string, en: string): ioBroker.StringOrTranslated => ({ de, en });

// Myzel Echo: nur Taste, Mikrofon und Lautsprecher (KONZEPT-DISPLAYS.md 20)
export const istSprechgeraet = (modell: string): boolean => modell === 'echo';

export const KANAELE: Record<string, ioBroker.StringOrTranslated> = {
    anzeige: n('Anzeige', 'Display'),
    radio: n('Radio', 'Radio'),
    messwerte: n('Messwerte', 'Measurements'),
    ereignisse: n('Ereignisse', 'Events'),
    update: n('Firmware-Update', 'Firmware update'),
};

export const STEUERUNG: Record<string, Common> = {
    'anzeige.helligkeit': {
        name: n('Helligkeit', 'Brightness'),
        type: 'number',
        role: 'level.brightness',
        min: 0,
        max: 100,
        unit: '%',
        read: true,
        write: true,
    },
    'anzeige.an': { name: n('Bildschirm an', 'Screen on'), type: 'boolean', role: 'switch', read: true, write: true },
    'anzeige.seite': {
        name: n('Seite (0 = Startseite)', 'Page (0 = home)'),
        type: 'number',
        role: 'level',
        min: 0,
        max: 8,
        read: true,
        write: true,
    },
    'anzeige.meldung': {
        name: n('Meldung anzeigen (Text oder JSON mit titel, text, dauer)', 'Show message'),
        type: 'string',
        role: 'text',
        read: true,
        write: true,
    },
    'anzeige.neustart': {
        name: n('Neu starten', 'Restart'),
        type: 'boolean',
        role: 'button',
        read: false,
        write: true,
    },
    'radio.sender': {
        name: n('Sender (-1 = aus, 0 = erster)', 'Station (-1 = off)'),
        type: 'number',
        role: 'level',
        min: -1,
        max: 9,
        read: true,
        write: true,
    },
    'radio.lautstaerke': {
        name: n('Lautstärke', 'Volume'),
        type: 'number',
        role: 'level.volume',
        min: 0,
        max: 100,
        unit: '%',
        read: true,
        write: true,
    },
    'radio.titel': { name: n('Titel', 'Title'), type: 'string', role: 'media.title', read: true, write: false },
    'radio.durchsage': {
        name: n(
            'Durchsage: Adresse einer MP3-Datei oder {"url": …, "lautstaerke": 0–100}',
            'Announcement: MP3 URL or {"url": …, "lautstaerke": 0–100}',
        ),
        type: 'string',
        role: 'text',
        read: true,
        write: true,
    },
};

export const MESSWERTE: Record<string, Common> = {
    // nur Anzeige; geschaltet wird für alle Displays mit sperre.alle
    'anzeige.gesperrt': {
        name: n('Gesperrt (Sperrmodus)', 'Locked (lock mode)'),
        type: 'boolean',
        role: 'indicator',
        read: true,
        write: false,
    },
    'messwerte.rssi': {
        name: n('WLAN-Pegel', 'WiFi signal'),
        type: 'number',
        role: 'value',
        unit: 'dBm',
        read: true,
        write: false,
    },
    'messwerte.akku': {
        name: n('Akku', 'Battery'),
        type: 'number',
        role: 'value.battery',
        unit: '%',
        read: true,
        write: false,
    },
    'messwerte.laden': { name: n('Lädt', 'Charging'), type: 'boolean', role: 'indicator', read: true, write: false },
    'messwerte.netzteil': {
        name: n('Am Netzteil', 'External power'),
        type: 'boolean',
        role: 'indicator',
        read: true,
        write: false,
    },
    'messwerte.spannung': {
        name: n('Spannung', 'Voltage'),
        type: 'number',
        role: 'value.voltage',
        unit: 'V',
        read: true,
        write: false,
    },
    'messwerte.strom': {
        name: n('Strom', 'Current'),
        type: 'number',
        role: 'value.current',
        unit: 'mA',
        read: true,
        write: false,
    },
    'messwerte.chiptemp': {
        name: n('Chiptemperatur (keine Raumtemperatur)', 'Chip temperature'),
        type: 'number',
        role: 'value.temperature',
        unit: '°C',
        read: true,
        write: false,
    },
    'messwerte.laufzeit': {
        name: n('Laufzeit', 'Uptime'),
        type: 'number',
        role: 'value',
        unit: 's',
        read: true,
        write: false,
    },
    'messwerte.speicher': {
        name: n('Freier Speicher', 'Free memory'),
        type: 'number',
        role: 'value',
        unit: 'kB',
        read: true,
        write: false,
    },
    'messwerte.bewegt': {
        name: n('Zuletzt bewegt oder angestoßen', 'Last moved'),
        type: 'number',
        role: 'date',
        read: true,
        write: false,
    },
    'messwerte.lage': { name: n('Lage', 'Orientation'), type: 'string', role: 'text', read: true, write: false },
    'messwerte.geraeusch': {
        name: n('Geräuschpegel (relativ)', 'Noise level (relative)'),
        type: 'number',
        role: 'value',
        unit: 'dB',
        read: true,
        write: false,
    },
    'info.neustart': {
        name: n('Letzter Neustart', 'Last restart'),
        type: 'string',
        role: 'text',
        read: true,
        write: false,
    },
    'ereignisse.letztes': {
        name: n('Letzte Eingabe (JSON)', 'Last input (JSON)'),
        type: 'string',
        role: 'json',
        read: true,
        write: false,
    },
    'update.stand': { name: n('Stand', 'State'), type: 'string', role: 'text', read: true, write: false },
    'update.fortschritt': {
        name: n('Fortschritt', 'Progress'),
        type: 'number',
        role: 'value',
        unit: '%',
        read: true,
        write: false,
    },
};

const SPRECHGERAET = [
    'anzeige.neustart',
    'messwerte.rssi',
    'messwerte.laufzeit',
    'messwerte.speicher',
    'info.neustart',
    'update.stand',
    'update.fortschritt',
];

// Kanäle und Datenpunkte, die zu einem Modell gehören
export function datenpunkteFuer(modell: string): {
    kanaele: [string, ioBroker.StringOrTranslated][];
    punkte: [string, Common][];
} {
    const alle = Object.entries({ ...STEUERUNG, ...MESSWERTE });
    if (!istSprechgeraet(modell)) {
        return { kanaele: Object.entries(KANAELE), punkte: alle };
    }
    const punkte = alle.filter(([name]) => SPRECHGERAET.includes(name));
    return {
        kanaele: Object.entries(KANAELE).filter(([k]) => punkte.some(([name]) => name.startsWith(`${k}.`))),
        punkte,
    };
}

// Geschriebener Datenpunkt (ack=false) in einen Befehl; undefined, wenn der Wert unbrauchbar ist
export function befehlAus(name: string, val: ioBroker.StateValue): Omit<Befehl, 't' | 'n'> | undefined {
    const zahl = typeof val === 'number' ? val : typeof val === 'string' && val.trim() !== '' ? Number(val) : NaN;
    const ganz = (min: number, max: number): number | undefined =>
        Number.isFinite(zahl) ? Math.max(min, Math.min(max, Math.round(zahl))) : undefined;
    switch (name) {
        case 'anzeige.helligkeit': {
            const h = ganz(0, 100);
            return h === undefined ? undefined : { helligkeit: h };
        }
        case 'anzeige.an':
            return { an: val === true || val === 1 || val === 'true' };
        case 'anzeige.seite': {
            const s = ganz(0, 8);
            return s === undefined ? undefined : { seite: s };
        }
        case 'anzeige.neustart':
            return val ? { neustart: true } : undefined;
        case 'radio.sender': {
            const s = ganz(-1, 9);
            return s === undefined ? undefined : { radio: { sender: s } };
        }
        case 'radio.lautstaerke': {
            const l = ganz(0, 100);
            return l === undefined ? undefined : { radio: { lautstaerke: l } };
        }
        case 'anzeige.meldung':
            return { meldung: meldungAus(val) };
        case 'radio.durchsage': {
            const d = durchsageAus(val);
            return d ? { durchsage: d } : undefined;
        }
    }
    return undefined;
}

// Durchsage: Adresse (http oder https) oder JSON mit url und lautstaerke
export function durchsageAus(val: ioBroker.StateValue): Befehl['durchsage'] | undefined {
    const s = typeof val === 'string' ? val.trim() : '';
    let url = s;
    let lautstaerke: number | undefined;
    if (s.startsWith('{')) {
        try {
            const o = JSON.parse(s) as Record<string, unknown>;
            url = typeof o.url === 'string' ? o.url.trim() : '';
            if (typeof o.lautstaerke === 'number' && Number.isFinite(o.lautstaerke)) {
                lautstaerke = Math.max(0, Math.min(100, Math.round(o.lautstaerke)));
            }
        } catch {
            return undefined;
        }
    }
    if (!/^https?:\/\/[^\s"]+$/.test(url) || url.length > 300) {
        return undefined;
    }
    return { url, ...(lautstaerke !== undefined ? { lautstaerke } : {}) };
}

export function meldungAus(val: ioBroker.StateValue): Befehl['meldung'] {
    const s = typeof val === 'string' ? val.trim() : val === null || val === undefined ? '' : String(val);
    if (!s) {
        return null;
    }
    if (s.startsWith('{')) {
        try {
            const o = JSON.parse(s) as Record<string, unknown>;
            const text = typeof o.text === 'string' ? o.text.slice(0, 500) : '';
            const titel = typeof o.titel === 'string' ? o.titel.slice(0, 60) : 'Meldung';
            const dauer =
                typeof o.dauer === 'number' && o.dauer >= 1 ? Math.min(86400, Math.round(o.dauer)) : undefined;
            if (text) {
                return { titel, text, ...(dauer ? { dauer } : {}) };
            }
        } catch {
            // dann als Text
        }
    }
    return { titel: 'Meldung', text: s.slice(0, 500) };
}

const NEUSTARTGRUND: Record<string, string> = {
    strom: 'Strom eingeschaltet',
    usb: 'über USB neu gestartet',
    absturz: 'Absturz',
    watchdog: 'hing, vom Watchdog neu gestartet',
    watchdogInterrupt: 'hing, vom Interrupt-Watchdog neu gestartet',
    watchdogHardware: 'hing, vom Hardware-Watchdog neu gestartet',
    unterspannung: 'Unterspannung',
    spannungseinbruch: 'Spannungseinbruch',
    blockiert: 'Prozessor blockiert',
};

// myzel-link startet nur nach einem geschriebenen Update selbst neu
const UPDATE_TASK = 'myzel-link';

// Text für info.neustart; unerwartet: gehört ins Protokoll
export function neustartText(s: Neustart): { text: string; unerwartet: boolean } {
    let text = NEUSTARTGRUND[s.grund] ?? `Grund ${s.grund}`;
    let unerwartet = !['strom', 'usb'].includes(s.grund);
    if (s.grund === 'software' && !s.zweck && !s.task) {
        // Die Firmware davor kannte den Merker noch nicht, etwa beim ersten Start nach dem Update auf 0.14.2
        return { text: 'durch Software, nähere Angaben fehlen', unerwartet: false };
    }
    if (s.grund === 'software') {
        const zweck = s.zweck || (s.task === UPDATE_TASK ? 'Firmware-Update' : '');
        unerwartet = !zweck;
        text = zweck ? `gewollt: ${zweck}` : `vom System ausgelöst (Task ${s.task})`;
    }
    if (unerwartet) {
        const teile: string[] = [];
        if (s.ende !== undefined) {
            teile.push(`nach ${s.ende} s Laufzeit`);
        }
        if (s.schleife !== undefined) {
            teile.push(`Hauptschleife zuletzt bei ${s.schleife} s`);
        }
        if (s.update !== undefined) {
            teile.push(`während eines Updates bei ${s.update} %`);
        }
        if (s.frei !== undefined) {
            teile.push(`interner Speicher ${s.frei} KB frei${s.tief === undefined ? '' : `, mindestens ${s.tief} KB`}`);
        }
        text = [text, ...teile].join(', ');
    }
    return { text, unerwartet };
}

// Messwerte des Displays auf Datenpunkte; was es nicht nennt, bleibt
export function datenpunkteAus(w: DisplayMesswerte): Record<string, ioBroker.StateValue> {
    const d: Record<string, ioBroker.StateValue> = {};
    const setze = (name: string, wert: ioBroker.StateValue | undefined): void => {
        if (wert !== undefined) {
            d[name] = wert;
        }
    };
    setze('messwerte.rssi', w.rssi);
    setze('messwerte.akku', w.akku);
    setze('messwerte.laden', w.laden);
    setze('messwerte.netzteil', w.netzteil);
    setze('messwerte.spannung', w.spannung);
    setze('messwerte.strom', w.strom);
    setze('messwerte.chiptemp', w.chiptemp);
    setze('messwerte.laufzeit', w.laufzeit);
    setze('messwerte.speicher', w.speicher);
    setze('messwerte.bewegt', w.bewegt ? w.bewegt * 1000 : undefined);
    setze('messwerte.lage', w.lage);
    setze('messwerte.geraeusch', w.geraeusch);
    setze('info.neustart', w.neustart && neustartText(w.neustart).text);
    setze('anzeige.an', w.an);
    setze('anzeige.helligkeit', w.helligkeit);
    setze('anzeige.seite', w.seite);
    if (w.radio) {
        setze('radio.sender', w.radio.sender);
        setze('radio.lautstaerke', w.radio.lautstaerke);
        setze('radio.titel', w.radio.titel ?? '');
    }
    return d;
}
