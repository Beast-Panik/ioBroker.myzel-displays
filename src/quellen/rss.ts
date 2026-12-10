import { XMLParser } from 'fast-xml-parser';
import type { Meldung } from '../inhalte/typen';
import { type Abrufer, httpFehler } from './abruf';

// Schlagzeilen aus RSS 2.0, RSS 1.0 (RDF) und Atom für die Laufschrift

export interface Feed {
    url: string;
    name: string;
    anzahl: number;
}

const parser = new XMLParser({
    ignoreAttributes: true,
    processEntities: true,
    htmlEntities: true,
    // keine externen Verweise auflösen; fast-xml-parser lädt nichts nach
    isArray: name => name === 'item' || name === 'entry',
});

const ENTITAETEN: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function bereinige(w: unknown, max = 200): string {
    let s = typeof w === 'string' ? w : typeof w === 'number' ? String(w) : '';
    s = s
        .replace(/<[^>]*>/g, ' ')
        .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
        .replace(/&(\w+);/g, (m, n: string) => ENTITAETEN[n] ?? m)
        .replace(/\s+/g, ' ')
        .trim();
    return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

const titelVon = (w: unknown): string =>
    bereinige(typeof w === 'object' && w !== null ? (w as Record<string, unknown>)['#text'] : w);

export function leseFeed(xml: string, feed: Feed): Meldung[] {
    const d = parser.parse(xml) as Record<string, Record<string, unknown> | undefined>;
    const kanal = (d.rss?.channel ?? d['rdf:RDF'] ?? d.feed) as Record<string, unknown> | undefined;
    if (!kanal) {
        throw new Error('kein RSS oder Atom');
    }
    const eintraege = ((kanal.item ?? kanal.entry ?? d['rdf:RDF']?.item ?? []) as Record<string, unknown>[]).slice(
        0,
        feed.anzahl,
    );
    const quelle = bereinige(feed.name, 40) || titelVon(kanal.title).slice(0, 40);
    return eintraege.map(e => ({ quelle, titel: titelVon(e.title) })).filter(m => m.titel.length > 0);
}

export async function holeFeed(abruf: Abrufer, feed: Feed): Promise<Meldung[]> {
    const a = await abruf(feed.url);
    if (a.status !== 200) {
        throw new Error(httpFehler(a.status));
    }
    return leseFeed(a.text, feed);
}
