import { createHash } from 'node:crypto';
import { type Abrufer, fehlerText, httpFehler } from './abruf';

// Abfallkalender im iCalendar-Format (RFC 5545), direkt vom Anbieter geladen. Gelesen werden nur ganztägige oder
// datierte Termine (DTSTART) mit ihrem Text (SUMMARY); Wiederholungsregeln kennen die Abfuhrkalender der Städte nicht.
// Die Adresse kann private Angaben wie die Straße enthalten: Sie erscheint weder im Log noch in Fehlertexten, dort
// steht nur der Rechnername.

export interface Termin {
    // JJJJ-MM-TT
    datum: string;
    text: string;
}

// Eine Tonne aus den Einstellungen: Termine, deren Text `text` enthält, gehören zu ihr
export interface Tonneneinstellung {
    text: string;
    name: string;
    farbe: string;
    anzeigen: boolean;
}

export interface Abfalltonne {
    kennung: string;
    name: string;
    farbe: string;
    // kommende und vergangene Termine, aufsteigend, JJJJ-MM-TT
    termine: string[];
}

export const TONNEN_MAX = 12;
// eingestellte Kalender und gespeicherte (auch solche, deren Adresse entfernt wurde)
export const KALENDER_MAX = 4;
const SPEICHER_MAX = 8;
const TERMINE_MAX = 2000;

// Zeilen entfalten (Folgezeile beginnt mit Leerzeichen oder Tab) und in Name, Parameter, Wert zerlegen
function zeilen(ics: string): { name: string; param: string; wert: string }[] {
    return ics
        .replace(/\r?\n[ \t]/g, '')
        .split(/\r?\n/)
        .map(z => {
            const doppel = z.indexOf(':');
            if (doppel < 0) {
                return { name: '', param: '', wert: '' };
            }
            const kopf = z.slice(0, doppel);
            const semi = kopf.indexOf(';');
            return {
                name: (semi < 0 ? kopf : kopf.slice(0, semi)).toUpperCase(),
                param: semi < 0 ? '' : kopf.slice(semi + 1),
                wert: z.slice(doppel + 1),
            };
        });
}

const entschluessele = (t: string): string =>
    t
        .replace(/\\[nN]/g, ' ')
        .replace(/\\([,;\\])/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();

export function leseKalender(ics: string): Termin[] {
    if (!/BEGIN:VCALENDAR/i.test(ics)) {
        throw new Error('kein Kalender im iCalendar-Format');
    }
    const termine: Termin[] = [];
    let offen: { datum?: string; text?: string } | null = null;
    for (const z of zeilen(ics)) {
        if (z.name === 'BEGIN' && z.wert.toUpperCase() === 'VEVENT') {
            offen = {};
        } else if (z.name === 'END' && z.wert.toUpperCase() === 'VEVENT') {
            if (offen?.datum && offen.text) {
                termine.push({ datum: offen.datum, text: offen.text });
                if (termine.length >= TERMINE_MAX) {
                    break;
                }
            }
            offen = null;
        } else if (offen && z.name === 'DTSTART') {
            // 20260114 oder 20260114T070000(Z): der Tag zählt, die Uhrzeit nicht
            const m = /^(\d{4})(\d{2})(\d{2})/.exec(z.wert.trim());
            if (m) {
                offen.datum = `${m[1]}-${m[2]}-${m[3]}`;
            }
        } else if (offen && z.name === 'SUMMARY') {
            offen.text = entschluessele(z.wert).slice(0, 100);
        }
    }
    return termine.sort((a, b) => a.datum.localeCompare(b.datum));
}

// Vorbelegung nach Stichworten im Termintext: Farbe der Tonne und kurze Beschriftung
const STICHWORTE: { muster: RegExp; name: string; farbe: string }[] = [
    { muster: /bio|kompost/i, name: 'Bio', farbe: '#8b5a2b' },
    { muster: /papier|pappe|blau/i, name: 'Papier', farbe: '#1e6fd9' },
    { muster: /gelb|wertstoff|verpackung|leichtstoff/i, name: 'Gelb', farbe: '#f2c200' },
    { muster: /glas/i, name: 'Glas', farbe: '#2e9e5b' },
    { muster: /schadstoff|sonder|problem/i, name: 'Schadstoffe', farbe: '#d63a2f' },
    { muster: /sperr/i, name: 'Sperrmüll', farbe: '#e07b24' },
    { muster: /grün|garten|baum|strauch|laub/i, name: 'Grünschnitt', farbe: '#6aa84f' },
    { muster: /rest|grau|schwarz|hausmüll/i, name: 'Rest', farbe: '#6e6e6e' },
];

export function vorbelegung(text: string): { name: string; farbe: string } {
    const s = STICHWORTE.find(w => w.muster.test(text));
    return s ? { name: s.name, farbe: s.farbe } : { name: text.slice(0, 30), farbe: '#808080' };
}

export function kennungVon(name: string): string {
    const k = name
        .toLowerCase()
        .replace(/ä/g, 'ae')
        .replace(/ö/g, 'oe')
        .replace(/ü/g, 'ue')
        .replace(/ß/g, 'ss')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 30);
    return k || 'tonne';
}

const farbeAus = (f: string, sonst: string): string => (/^#[0-9a-f]{6}$/i.test(f) ? f.toLowerCase() : sonst);

// Tabelle der Tonnen aus den Instanzeinstellungen, nachsichtig gelesen
export function tonneneinstellungenAus(w: unknown): Tonneneinstellung[] {
    return (Array.isArray(w) ? w : [])
        .map(z => (typeof z === 'object' && z !== null ? (z as Record<string, unknown>) : {}))
        .map(z => ({
            text: typeof z.text === 'string' ? z.text.trim().slice(0, 100) : '',
            name: typeof z.name === 'string' ? z.name.trim().slice(0, 30) : '',
            farbe: typeof z.farbe === 'string' ? z.farbe.trim() : '',
            anzeigen: z.anzeigen !== false,
        }))
        .filter(z => z.text)
        .slice(0, TONNEN_MAX);
}

// Verschiedene Termintexte des Kalenders als Vorschlag für die Tabelle der Tonnen; vorhandene Zeilen mit gleichem
// Text behalten Name, Farbe und Sichtbarkeit
export function tonnenVorschlag(termine: Termin[], bisher: Tonneneinstellung[] = []): Tonneneinstellung[] {
    const texte = [...new Set(termine.map(t => t.text))].slice(0, TONNEN_MAX);
    return texte.map(text => {
        const alt = bisher.find(b => b.text === text);
        return alt ?? { text, ...vorbelegung(text), anzeigen: true };
    });
}

// Termine den Tonnen zuordnen. Ohne eingestellte Tonnen wird jeder Termintext eine Tonne mit Vorbelegung; sonst
// gehört ein Termin zu jeder sichtbaren Tonne, deren Text in seinem vorkommt (Groß- und Kleinschreibung egal).
export function tonnenAus(termine: Termin[], einstellungen: Tonneneinstellung[]): Abfalltonne[] {
    const liste = (einstellungen.length > 0 ? einstellungen : tonnenVorschlag(termine))
        .filter(e => e.anzeigen && e.text.trim())
        .slice(0, TONNEN_MAX);
    const kennungen = new Set<string>();
    return liste.map(e => {
        const v = vorbelegung(e.text);
        const name = (e.name.trim() || v.name).slice(0, 30);
        let kennung = kennungVon(name);
        for (let n = 2; kennungen.has(kennung); ++n) {
            kennung = `${kennungVon(name)}_${n}`;
        }
        kennungen.add(kennung);
        const muster = e.text.trim().toLowerCase();
        const tage = new Set(termine.filter(t => t.text.toLowerCase().includes(muster)).map(t => t.datum));
        return { kennung, name, farbe: farbeAus(e.farbe, v.farbe), termine: [...tage].sort() };
    });
}

// Tage von heute bis zum Datum (beides JJJJ-MM-TT)
export function tageBis(heute: string, datum: string): number {
    return Math.round((Date.parse(`${datum}T00:00:00Z`) - Date.parse(`${heute}T00:00:00Z`)) / 86_400_000);
}

export function naechsterTermin(t: Abfalltonne, heute: string): { datum: string; tage: number } | null {
    const datum = t.termine.find(d => d >= heute);
    return datum ? { datum, tage: tageBis(heute, datum) } : null;
}

const WOCHENTAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

// „Mi 10.12.“
export function datumKurz(datum: string): string {
    const [j, m, t] = datum.split('-').map(Number);
    return `${WOCHENTAGE[new Date(Date.UTC(j, m - 1, t)).getUTCDay()]} ${t}.${m}.`;
}

// Heutiges Datum und Millisekunden bis Mitternacht in der Zeitzone des ioBroker
export function heuteIn(zeitzone: string, jetzt = Date.now()): { heute: string; bisMitternacht: number } {
    const teile = Object.fromEntries(
        new Intl.DateTimeFormat('en-GB', {
            timeZone: zeitzone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23',
        })
            .formatToParts(jetzt)
            .map(p => [p.type, p.value]),
    );
    const sek = Number(teile.hour) * 3600 + Number(teile.minute) * 60 + Number(teile.second);
    return { heute: `${teile.year}-${teile.month}-${teile.day}`, bisMitternacht: (86_400 - sek) * 1000 };
}

export const rechnerVon = (url: string): string => {
    try {
        return new URL(url).hostname;
    } catch {
        return 'Adresse ungültig';
    }
};

export async function holeKalender(abruf: Abrufer, url: string): Promise<Termin[]> {
    try {
        const r = await abruf(url, { accept: 'text/calendar, */*' });
        if (r.status !== 200) {
            throw new Error(httpFehler(r.status));
        }
        return leseKalender(r.text);
    } catch (e) {
        throw new Error(`${rechnerVon(url)}: ${fehlerText(e)}`);
    }
}

// Kalenderspeicher: die zuletzt erfolgreich geladenen Termine je Adresse. Mehrere Kalender (etwa je Jahr einer)
// ergänzen sich; fällt ein Abruf aus, gelten die gespeicherten Termine weiter. Schlüssel ist ein Hash der Adresse,
// damit die Adresse nicht ein zweites Mal gespeichert wird.
export interface Abfallspeicher {
    kalender: Record<string, { geholt: number; termine: Termin[] }>;
}

export const leererSpeicher = (): Abfallspeicher => ({ kalender: {} });

export const speicherSchluessel = (url: string): string => createHash('sha256').update(url).digest('hex').slice(0, 16);

export function speicherAus(w: unknown): Abfallspeicher {
    const o = typeof w === 'object' && w !== null ? (w as Record<string, unknown>) : {};
    const k = typeof o.kalender === 'object' && o.kalender !== null ? (o.kalender as Record<string, unknown>) : {};
    const s = leererSpeicher();
    for (const [schluessel, eintrag] of Object.entries(k).slice(0, SPEICHER_MAX)) {
        const e = (eintrag ?? {}) as { geholt?: unknown; termine?: unknown };
        const termine = (Array.isArray(e.termine) ? e.termine : [])
            .filter(
                (t): t is Termin =>
                    typeof t === 'object' &&
                    t !== null &&
                    /^\d{4}-\d{2}-\d{2}$/.test(String((t as Termin).datum)) &&
                    typeof (t as Termin).text === 'string',
            )
            .slice(0, TERMINE_MAX)
            .map(t => ({ datum: t.datum, text: t.text.slice(0, 100) }));
        s.kalender[schluessel] = { geholt: Number(e.geholt) || 0, termine };
    }
    return s;
}

// Alle Termine des Speichers, ohne doppelte (gleicher Tag und Text aus zwei Kalendern)
export function alleTermine(s: Abfallspeicher): Termin[] {
    const gesehen = new Set<string>();
    const termine: Termin[] = [];
    for (const k of Object.values(s.kalender)) {
        for (const t of k.termine) {
            const schluessel = `${t.datum}|${t.text}`;
            if (!gesehen.has(schluessel)) {
                gesehen.add(schluessel);
                termine.push(t);
            }
        }
    }
    return termine.sort((a, b) => a.datum.localeCompare(b.datum));
}

// Alle eingestellten Kalender laden und den Speicher ergänzen: Ein geladener Kalender ersetzt seine alten Termine,
// ein ausgefallener behält sie. Kommt später ein Kalender dazu (etwa fürs nächste Jahr), ergänzen sich die Termine;
// wird eine Adresse entfernt, bleiben ihre Termine, bis keiner mehr in der Zukunft liegt oder der Speicher gelöscht
// wird. Höchstens SPEICHER_MAX Kalender, die zuletzt geladenen zuerst.
export async function speicherAuffrischen(
    abruf: Abrufer,
    urls: string[],
    alt: Abfallspeicher,
    heute: string,
    jetzt = Date.now(),
): Promise<{ speicher: Abfallspeicher; fehler: string[] }> {
    const kalender = { ...alt.kalender };
    const fehler: string[] = [];
    for (const url of urls.slice(0, KALENDER_MAX)) {
        try {
            kalender[speicherSchluessel(url)] = { geholt: jetzt, termine: await holeKalender(abruf, url) };
        } catch (e) {
            fehler.push((e as Error).message);
        }
    }
    const eingestellt = new Set(urls.map(speicherSchluessel));
    const speicher = leererSpeicher();
    for (const [schluessel, k] of Object.entries(kalender)
        .filter(([s, k]) => eingestellt.has(s) || k.termine.some(t => t.datum >= heute))
        .sort((x, y) => y[1].geholt - x[1].geholt)
        .slice(0, SPEICHER_MAX)) {
        speicher.kalender[schluessel] = k;
    }
    return { speicher, fehler };
}
