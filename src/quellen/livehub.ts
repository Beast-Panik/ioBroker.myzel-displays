import type { Abfahrt, Tafel, Verkehrsmittel } from '../inhalte/typen';
import { type Abrufer, httpFehler } from './abruf';

// Fahrplan über Livehub (Gerätezugang ld_…, nur lesen), wie bisher in der Firmware (data.cpp, fetchBoard)

export interface Tafeleintrag {
    id: string;
    name: string;
    halt: string;
}

export function mittelAus(mode: unknown, linie: string): Verkehrsmittel {
    switch (mode) {
        case 'suburban':
            return 'sbahn';
        case 'replacement':
            return 'sev';
        case 'subway':
            return 'ubahn';
        case 'tram':
            return 'tram';
        case 'regional':
            return 'regio';
        case 'longdistance':
            return 'fern';
        case 'bus':
        case 'ondemand':
            return 'bus';
    }
    const l = linie.toUpperCase().replace(/ /g, '');
    if (/^S\d/.test(l)) {
        return 'sbahn';
    }
    if (/^U\d/.test(l)) {
        return 'ubahn';
    }
    if (/^R[EB]\d/.test(l)) {
        return 'regio';
    }
    if (/^(ICE|IC|EC)/.test(l)) {
        return 'fern';
    }
    if (l.startsWith('SEV')) {
        return 'sev';
    }
    if (/^(SB|NE|E|O)?\d+$/.test(l)) {
        return 'bus';
    }
    return 'sonst';
}

const kopf = (zugang: string): Record<string, string> => ({ authorization: `Bearer ${zugang}` });
const text = (w: unknown, max: number): string => (typeof w === 'string' ? w.slice(0, max) : '');

// Tafelliste des Kontos: [{"id": 3, "name": "…", "stops": ["…", …]}, …]
export async function holeKatalog(abruf: Abrufer, basis: string, zugang: string): Promise<Tafeleintrag[]> {
    const a = await abruf(`${basis}/v1/device/displays`, kopf(zugang));
    if (a.status !== 200) {
        throw new Error(httpFehler(a.status));
    }
    const liste = JSON.parse(a.text) as unknown;
    if (!Array.isArray(liste)) {
        throw new Error('Antwort unerwartet');
    }
    return liste
        .map(e => e as Record<string, unknown>)
        .filter(e => typeof e.id === 'number' || (typeof e.id === 'string' && /^\d+$/.test(e.id)))
        .map(e => ({
            id: String(e.id),
            name: text(e.name, 60),
            halt: (Array.isArray(e.stops) ? e.stops : [])
                .filter(s => typeof s === 'string')
                .join(' · ')
                .slice(0, 80),
        }));
}

// Eine Tafel. ts ist die erwartete Abfahrt in Sekunden; delay fehlt ohne Echtzeit und zählt wie an der Anzeige
// (Planzeit auf die Minute abgeschnitten, Prognose gerundet). undefined: Tafel in Livehub gelöscht.
export async function holeTafel(abruf: Abrufer, basis: string, zugang: string, id: string): Promise<Tafel | undefined> {
    const a = await abruf(`${basis}/v1/device/displays/${encodeURIComponent(id)}`, kopf(zugang));
    if (a.status === 404) {
        return undefined;
    }
    if (a.status !== 200) {
        throw new Error(httpFehler(a.status));
    }
    const d = JSON.parse(a.text) as Record<string, unknown>;
    const halte = (Array.isArray(d.stops) ? d.stops : []) as Record<string, unknown>[];
    const fehler = halte.map(h => text(h.error, 120)).filter(Boolean);
    const tafel: Tafel = {
        art: 'tafel',
        name: text(d.name, 60),
        halt: text(halte[0]?.name, 80),
        abfahrten: [],
    };
    // eine Haltestelle ohne Antwort: die übrigen zeigen trotzdem ihre Abfahrten
    if (fehler.length > 0 && fehler.length === halte.length) {
        tafel.fehler = fehler[0];
    }
    if (d.active === false) {
        tafel.fehler = 'Ruhezeit';
    }
    for (const e of (Array.isArray(d.departures) ? d.departures : []) as Record<string, unknown>[]) {
        const ts = typeof e.ts === 'number' && Number.isFinite(e.ts) ? Math.round(e.ts) : 0;
        if (ts < 1577836800 || tafel.abfahrten.length >= 40) {
            continue;
        }
        const linie = text(e.line, 16);
        const verspaetung = typeof e.delay === 'number' && Number.isInteger(e.delay) ? e.delay : null;
        const abfahrt: Abfahrt = {
            linie,
            mittel: mittelAus(e.mode, linie),
            ziel: text(e.direction, 80),
            ts,
            plan: verspaetung === null ? ts : Math.floor((ts + 30) / 60) * 60 - verspaetung * 60,
            verspaetung,
            echtzeit: e.realtime === true,
            faellt: e.cancelled === true,
        };
        tafel.abfahrten.push(abfahrt);
    }
    return tafel;
}
