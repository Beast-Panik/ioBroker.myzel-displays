import type { Himmel, Stunde, Wetter } from '../inhalte/typen';
import { type Abrufer, httpFehler } from './abruf';

// Wetter vom Deutschen Wetterdienst über Bright Sky (https://brightsky.dev): aktuelle Beobachtung und stündliche Werte
// von heute bis übermorgen, wie bisher in der Firmware (data.cpp, fetchWeather).

export interface Ort {
    name: string;
    lat: number;
    lon: number;
}

const BRIGHTSKY = 'https://api.brightsky.dev';
const STUNDEN_MAX = 48;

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

export async function holeWetter(abruf: Abrufer, ort: Ort, zone: string, jetzt = Date.now()): Promise<Wetter> {
    const wo = `lat=${ort.lat.toFixed(4)}&lon=${ort.lon.toFixed(4)}&tz=${encodeURIComponent(zone)}`;
    const aktuell = await abruf(`${BRIGHTSKY}/current_weather?${wo}`);
    if (aktuell.status !== 200) {
        throw new Error(httpFehler(aktuell.status));
    }
    const a = (JSON.parse(aktuell.text) as { weather?: Record<string, unknown> }).weather ?? {};
    const heute = ortsdatum(jetzt, zone);
    const bis = ortsdatum(jetzt + 2 * 86_400_000, zone);
    const verlauf = await abruf(`${BRIGHTSKY}/weather?${wo}&date=${heute}&last_date=${bis}`);
    if (verlauf.status !== 200) {
        throw new Error(httpFehler(verlauf.status));
    }
    const eintraege = (JSON.parse(verlauf.text) as { weather?: Record<string, unknown>[] }).weather ?? [];
    let max: number | null = null;
    let min: number | null = null;
    let regen: number | null = null;
    const stunden: Stunde[] = [];
    for (const e of eintraege) {
        const z = typeof e.timestamp === 'string' ? Date.parse(e.timestamp) : NaN;
        if (!Number.isFinite(z)) {
            continue;
        }
        const t = zahl(e.temperature);
        const r = zahl(e.precipitation_probability);
        if (ortsdatum(z, zone) === heute) {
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
    return {
        art: 'wetter',
        ort: ort.name.slice(0, 60),
        temp: runde(temp),
        ...himmelAus(a.icon, a.condition),
        max: runde(max),
        min: runde(min),
        regen: regen === null ? null : Math.round(regen),
        stunden,
        zeit: jetzt,
    };
}
