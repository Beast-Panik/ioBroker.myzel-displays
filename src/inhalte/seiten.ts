import { type DisplayEinstellungen, type Kachel, KACHELN_MAX, SEITEN_MAX, einstellungenAus } from './einstellungen';

// Eine Kachelseite ohne Display: Titel und Kacheln ohne Seitennummer. So wandert eine Seite auf andere Displays
// oder liegt als Vorlage im Adapter. Die Datenpunkte bleiben dieselben; anpassen lässt sich die Kopie danach.
export interface Seitenvorlage {
    // Name in der Liste der Vorlagen; bei einer Kopie leer
    name: string;
    titel: string;
    kacheln: Omit<Kachel, 'seite'>[];
}

export const VORLAGEN_MAX = 30;

export interface Zweisprachig {
    de: string;
    en: string;
}

export const kachelnText = (n: number): Zweisprachig => ({
    de: n === 1 ? '1 Kachel' : `${n} Kacheln`,
    en: n === 1 ? '1 tile' : `${n} tiles`,
});

export interface Seiteninfo {
    nr: number;
    titel: string;
    kacheln: number;
}

// Kachelseiten eines Displays, auch leere mit Titel
export function seitenVon(e: DisplayEinstellungen): Seiteninfo[] {
    const n = Math.max(e.seitentitel.length, ...e.kacheln.map(k => k.seite), 0);
    return Array.from({ length: n }, (_, i) => ({
        nr: i + 1,
        titel: e.seitentitel[i] ?? '',
        kacheln: e.kacheln.filter(k => k.seite === i + 1).length,
    }));
}

// Text für Auswahllisten, etwa „Seite 2 „Küche“ (5 Kacheln)“
export function seitenText(s: Seiteninfo): Zweisprachig {
    const k = kachelnText(s.kacheln);
    return {
        de: `Seite ${s.nr}${s.titel ? ` „${s.titel}“` : ''} (${k.de})`,
        en: `Page ${s.nr}${s.titel ? ` "${s.titel}"` : ''} (${k.en})`,
    };
}

export function seiteAus(e: DisplayEinstellungen, nr: number, name = ''): Seitenvorlage {
    return {
        name,
        titel: e.seitentitel[nr - 1] ?? '',
        kacheln: e.kacheln.filter(k => k.seite === nr).map(({ seite: _seite, ...k }) => structuredClone(k)),
    };
}

export type Einsetzen = { e: DisplayEinstellungen; nr: number; ersetzt: number } | { fehler: Zweisprachig };

// Seite einsetzen: `ziel` ist die Seitennummer, die ersetzt wird, oder „neu“ für eine neue Seite am Ende.
// Die Kacheln anderer Seiten bleiben, wie sie sind; geordnet wird nach Seiten, damit die Liste im Admin stimmt.
export function seiteEinsetzen(e: DisplayEinstellungen, v: Seitenvorlage, ziel: number | 'neu'): Einsetzen {
    const nr = ziel === 'neu' ? seitenVon(e).length + 1 : ziel;
    if (!Number.isInteger(nr) || nr < 1 || nr > SEITEN_MAX) {
        return {
            fehler: {
                de: `Ein Display hat höchstens ${SEITEN_MAX} Kachelseiten.`,
                en: `A display has at most ${SEITEN_MAX} tile pages.`,
            },
        };
    }
    if (v.kacheln.length === 0) {
        return { fehler: { de: 'Die Seite hat keine Kacheln.', en: 'The page has no tiles.' } };
    }
    const rest = e.kacheln.filter(k => k.seite !== nr);
    if (rest.length + v.kacheln.length > KACHELN_MAX) {
        const n = rest.length + v.kacheln.length;
        return {
            fehler: {
                de: `Ein Display hat höchstens ${KACHELN_MAX} Kacheln; mit dieser Seite wären es ${n}.`,
                en: `A display has at most ${KACHELN_MAX} tiles; with this page it would have ${n}.`,
            },
        };
    }
    const neu = structuredClone(e);
    neu.kacheln = [...rest, ...v.kacheln.map(k => ({ ...structuredClone(k), seite: nr }))].sort(
        (a, b) => a.seite - b.seite,
    );
    while (neu.seitentitel.length < nr) {
        neu.seitentitel.push('');
    }
    neu.seitentitel[nr - 1] = v.titel;
    return { e: neu, nr, ersetzt: e.kacheln.length - rest.length };
}

// Gespeicherte Vorlagen lesen; Kacheln prüft dieselbe Regel wie die Einstellungen eines Displays
export function vorlagenAus(w: unknown): Seitenvorlage[] {
    const liste = Array.isArray(w) ? w.slice(0, VORLAGEN_MAX) : [];
    return liste.flatMap(roh => {
        const o = typeof roh === 'object' && roh !== null ? (roh as Record<string, unknown>) : {};
        const name = typeof o.name === 'string' ? o.name.trim().slice(0, 40) : '';
        const kacheln = Array.isArray(o.kacheln) ? o.kacheln : [];
        if (!name) {
            return [];
        }
        const e = einstellungenAus({
            seitentitel: [o.titel],
            kacheln: kacheln.map(k => ({ ...(typeof k === 'object' && k !== null ? k : {}), seite: 1 })),
        });
        return [{ ...seiteAus(e, 1, name), name }];
    });
}

// Vorlage speichern; gleicher Name ersetzt die alte
export function vorlageSpeichern(
    vorlagen: Seitenvorlage[],
    v: Seitenvorlage,
): { vorlagen: Seitenvorlage[]; ersetzt: boolean } | { fehler: Zweisprachig } {
    const name = v.name.trim().slice(0, 40);
    if (!name) {
        return { fehler: { de: 'Die Vorlage braucht einen Namen.', en: 'The template needs a name.' } };
    }
    if (v.kacheln.length === 0) {
        return { fehler: { de: 'Die Seite hat keine Kacheln.', en: 'The page has no tiles.' } };
    }
    const ersetzt = vorlagen.some(x => x.name === name);
    const rest = vorlagen.filter(x => x.name !== name);
    if (rest.length >= VORLAGEN_MAX) {
        return {
            fehler: {
                de: `Höchstens ${VORLAGEN_MAX} Vorlagen; erst eine löschen.`,
                en: `At most ${VORLAGEN_MAX} templates; delete one first.`,
            },
        };
    }
    return { vorlagen: [...rest, { ...structuredClone(v), name }], ersetzt };
}
