import type { Himmel, Stunde, Tagwetter, Wetter } from '../inhalte/typen';
import { type Abrufer, httpFehler } from './abruf';

// Wetter vom Deutschen Wetterdienst über Bright Sky (https://brightsky.dev): aktuelle Beobachtung und stündliche Werte
// von heute bis übermorgen, wie bisher in der Firmware (data.cpp, fetchWeather). Dazu Tageswerte für die Laufschrift.

export interface Ort {
    name: string;
    lat: number;
    lon: number;
}

const BRIGHTSKY = 'https://api.brightsky.dev';
const STUNDEN_MAX = 48;
export const TAGE = 3;
const TAG_NAMEN = ['Heute', 'Morgen', 'Übermorgen'];
// Für das Tagessymbol zählen die Stunden von 7 bis 20 Uhr, heute nur die noch kommenden
const TAG_VON = 7;
const TAG_BIS = 21;
const NIEDERSCHLAG: Himmel[] = ['gewitter', 'hagel', 'schnee', 'schneeregen', 'regen'];

// Niederschlag aus condition hat Vorrang: Bright Sky meldet bei Regen oft nur icon cloudy.
export function himmelAus(icon: unknown, condition: unknown): { himmel: Himmel; tag: boolean } {
    const i = typeof icon === 'string' ? icon : '';
    const c = typeof condition === 'string' ? condition : '';
    const tag = !i.endsWith('-night');
    const ist = (n: string): boolean => c === n || i === n;
    const himmel: Himmel = ist('thunderstorm')
        ? 'gewitter'
        : ist('hail')
          ? 'hagel'
          : ist('snow')
            ? 'schnee'
            : ist('sleet')
              ? 'schneeregen'
              : ist('rain')
                ? 'regen'
                : ist('fog')
                  ? 'nebel'
                  : i === 'wind'
                    ? 'wind'
                    : i === 'cloudy'
                      ? 'bewoelkt'
                      : i.startsWith('partly-cloudy')
                        ? 'heiter'
                        : i.startsWith('clear')
                          ? 'klar'
                          : 'unbekannt';
    return { himmel, tag };
}

const zahl = (w: unknown): number | null => (typeof w === 'number' && Number.isFinite(w) ? w : null);
const runde = (w: number | null, stellen = 1): number | null =>
    w === null ? null : Math.round(w * 10 ** stellen) / 10 ** stellen;

// Datum im Format JJJJ-MM-TT in der Zeitzone
export function ortsdatum(ms: number, zone: string): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date(ms));
}

// Stunde (0 bis 23) eines Zeitpunkts in der Zeitzone
function ortsstunde(ms: number, zone: string): number {
    const h = Number(
        new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(new Date(ms)),
    );
    return Number.isFinite(h) ? h : 12;
}

// Symbol für einen Tag aus seinen Stunden: Niederschlag, sobald er zwei Stunden lang zu erwarten ist (Gewitter schon
// ab einer), sonst die häufigste Bewölkung; bei Gleichstand die stärkere Erscheinung
export function tagesHimmel(stunden: Himmel[]): Himmel {
    const zahl = (h: Himmel): number => stunden.filter(x => x === h).length;
    if (zahl('gewitter') >= 1) {
        return 'gewitter';
    }
    const nass = NIEDERSCHLAG.filter(h => h !== 'gewitter');
    if (nass.reduce((n, h) => n + zahl(h), 0) >= 2) {
        return nass.reduce((best, h) => (zahl(h) > zahl(best) ? h : best));
    }
    const trocken: Himmel[] = ['nebel', 'wind', 'bewoelkt', 'heiter', 'klar'];
    const best = trocken.reduce((b, h) => (zahl(h) > zahl(b) ? h : b));
    return zahl(best) > 0 ? best : 'unbekannt';
}

// Beschriftung der Tage ab heute; vergangene Tage fallen weg (nach Mitternacht ohne neuen Abruf)
export function tageBeschriften(tage: Tagwetter[], heute: string): Tagwetter[] {
    const ab = tage.filter(t => t.datum >= heute).slice(0, TAGE);
    if (ab.length === 0) {
        return [];
    }
    const versatz = Math.round(
        (Date.parse(`${ab[0].datum}T12:00:00Z`) - Date.parse(`${heute}T12:00:00Z`)) / 86_400_000,
    );
    return ab.map((t, i) => ({ ...t, name: TAG_NAMEN[i + versatz] ?? t.datum }));
}

export async function holeWetter(abruf: Abrufer, ort: Ort, zone: string, jetzt = Date.now()): Promise<Wetter> {
    return (await holeWetterMitTagen(abruf, ort, zone, jetzt)).wetter;
}

export async function holeWetterMitTagen(
    abruf: Abrufer,
    ort: Ort,
    zone: string,
    jetzt = Date.now(),
): Promise<{ wetter: Wetter; tage: Tagwetter[] }> {
    const wo = `lat=${ort.lat.toFixed(4)}&lon=${ort.lon.toFixed(4)}&tz=${encodeURIComponent(zone)}`;
    const aktuell = await abruf(`${BRIGHTSKY}/current_weather?${wo}`);
    if (aktuell.status !== 200) {
        throw new Error(httpFehler(aktuell.status));
    }
    const a = (JSON.parse(aktuell.text) as { weather?: Record<string, unknown> }).weather ?? {};
    const heute = ortsdatum(jetzt, zone);
    // last_date zählt nur mit 0 Uhr: für den ganzen Übermorgen einen Tag weiter
    const bis = ortsdatum(jetzt + TAGE * 86_400_000, zone);
    const verlauf = await abruf(`${BRIGHTSKY}/weather?${wo}&date=${heute}&last_date=${bis}`);
    if (verlauf.status !== 200) {
        throw new Error(httpFehler(verlauf.status));
    }
    const eintraege = (JSON.parse(verlauf.text) as { weather?: Record<string, unknown>[] }).weather ?? [];
    let max: number | null = null;
    let min: number | null = null;
    let regen: number | null = null;
    const stunden: Stunde[] = [];
    const tageRoh = new Map<string, { t: number[]; r: number[]; tag: Himmel[]; rest: Himmel[] }>();
    for (const e of eintraege) {
        const z = typeof e.timestamp === 'string' ? Date.parse(e.timestamp) : NaN;
        if (!Number.isFinite(z)) {
            continue;
        }
        const t = zahl(e.temperature);
        const r = zahl(e.precipitation_probability);
        const datum = ortsdatum(z, zone);
        if (datum >= heute) {
            const d = tageRoh.get(datum) ?? { t: [], r: [], tag: [], rest: [] };
            tageRoh.set(datum, d);
            const kommt = z + 3_600_000 > jetzt;
            if (t !== null) {
                d.t.push(t);
            }
            if (r !== null && (datum !== heute || kommt)) {
                d.r.push(r);
            }
            const std = ortsstunde(z, zone);
            if (datum !== heute || kommt) {
                const h = himmelAus(e.icon, e.condition).himmel;
                (std >= TAG_VON && std < TAG_BIS ? d.tag : d.rest).push(h);
            }
        }
        if (datum === heute) {
            if (t !== null) {
                max = max === null ? t : Math.max(max, t);
                min = min === null ? t : Math.min(min, t);
            }
            // Regenrisiko nur für den Rest des Tages
            if (r !== null && z + 3_600_000 > jetzt) {
                regen = regen === null ? r : Math.max(regen, r);
            }
        }
        if (z + 3_600_000 > jetzt && stunden.length < STUNDEN_MAX) {
            const { himmel, tag } = himmelAus(e.icon, e.condition);
            stunden.push({
                z: Math.round(z / 1000),
                t: runde(t),
                r: r === null ? null : Math.max(0, Math.min(100, Math.round(r))),
                h: himmel,
                tag,
            });
        }
    }
    let temp = zahl(a.temperature);
    if (temp === null) {
        // keine Beobachtung in der Nähe: Vorhersage der laufenden Stunde
        temp = stunden.find(s => s.z * 1000 <= jetzt && s.z * 1000 + 3_600_000 > jetzt)?.t ?? null;
    }
    if (temp === null || stunden.length === 0) {
        throw new Error('Antwort unvollständig');
    }
    const tage: Tagwetter[] = [...tageRoh.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(0, TAGE)
        .map(([datum, d]) => ({
            datum,
            name: '',
            max: d.t.length > 0 ? Math.round(Math.max(...d.t)) : null,
            min: d.t.length > 0 ? Math.round(Math.min(...d.t)) : null,
            regen: d.r.length > 0 ? Math.max(0, Math.min(100, Math.round(Math.max(...d.r)))) : null,
            h: tagesHimmel(d.tag.length > 0 ? d.tag : d.rest),
        }));
    return {
        wetter: {
            art: 'wetter',
            ort: ort.name.slice(0, 60),
            temp: runde(temp),
            ...himmelAus(a.icon, a.condition),
            max: runde(max),
            min: runde(min),
            regen: regen === null ? null : Math.round(regen),
            stunden,
            zeit: jetzt,
        },
        tage: tageBeschriften(tage, heute),
    };
}
