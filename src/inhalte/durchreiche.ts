// Bluetooth-Durchreiche für Etikettendrucker (KONZEPT-DISPLAYS.md 15.3). Andere Adapter (etwa needalabel) sprechen
// über sendTo ein Tab5 an, das sich als GATT-Client mit dem Drucker verbindet. Myzel kennt keine Druckerprotokolle,
// es reicht Bytes durch und meldet zurück, was der Drucker meldet. Adressen verlassen das Tab5 nie.
//
// Freigaben: nur Instanzen aus den Einstellungen, nur Displays mit eingeschalteter Durchreiche, nur Geräte mit
// erlaubtem Namensanfang aus einer Suche dieses Displays, die höchstens 120 s alt ist (das Tab5 prüft das auch).
import type { Protokoll } from '../basis/grenzen';
import type { Anzeigeeinstellungen } from './einstellungen';
import type { Befehl, BleMerkmalwahl, BleVerbunden, VomDisplay } from './typen';

export const FUND_GUELTIG_MS = 120_000;
export const SENDUNG_MAX = 4096;

export interface DurchreicheOptionen {
    befehl: (id: string, b: Omit<Befehl, 't' | 'n'>) => Promise<{ ok: boolean; text?: string }>;
    // Einstellungen eines verbundenen Displays, sonst undefined
    anzeige: (id: string) => Anzeigeeinstellungen | undefined;
    verbunden: () => string[];
    // Rückmeldung an die Instanz, die den Kanal geöffnet hat (bleEmpfang, bleGetrennt)
    melde: (instanz: string, befehl: 'bleEmpfang' | 'bleGetrennt', nachricht: object) => void;
    freigaben: () => { instanzen: string[]; namen: string[] };
    log: Protokoll;
    // Fristen, für Tests kürzer
    fristen?: Partial<typeof FRISTEN>;
}

const FRISTEN = { sucheZusatzMs: 15_000, verbindenMs: 40_000, sendenMs: 30_000 };

export interface Antwort {
    ok: boolean;
    text?: string;
    [feld: string]: unknown;
}

interface Kanal {
    nr: number;
    display: string;
    instanz: string;
    verbunden?: (v: BleVerbunden | undefined) => void;
    sendung?: { nr: number; fertig: (r: Antwort) => void; frist: NodeJS.Timeout };
    nummer: number;
    // Rückmeldungen, bis die Instanz den Kanal mit der Antwort auf bleVerbinden kennt
    halten?: { befehl: 'bleEmpfang' | 'bleGetrennt'; nachricht: object }[];
}

const HALTEN_MAX = 64;

const UUID =
    /^([0-9a-fA-F]{4}|[0-9a-fA-F]{8}|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
const ASCII = /^[ -~]+$/;
const B64URL = /^[A-Za-z0-9_-]+$/;

// "S1-, B1-" → ['S1-', 'B1-']
export function namensanfaenge(text: string): string[] {
    return text
        .split(/[,;\n]/)
        .map(s => s.trim())
        .filter(s => s.length > 0 && s.length <= 20 && ASCII.test(s))
        .slice(0, 4);
}

// "needalabel.0, needalabel.1" → ['needalabel.0', 'needalabel.1']
export function instanzen(text: string): string[] {
    return text
        .split(/[,;\s]+/)
        .map(s => s.trim().replace(/^system\.adapter\./, ''))
        .filter(s => /^[a-z0-9_-]+\.\d+$/.test(s));
}

// Länge in Bytes eines base64url-Texts ohne Füllzeichen; -1, wenn er ungültig ist
export function b64urlLaenge(s: string): number {
    if (!B64URL.test(s) || s.length % 4 === 1) {
        return -1;
    }
    return Math.floor((s.length * 3) / 4);
}

function wahlAus(m: Record<string, unknown>): BleMerkmalwahl | string {
    const w: BleMerkmalwahl = {};
    for (const f of ['dienst', 'schreiben', 'melden'] as const) {
        const v = m[f];
        if (v === undefined) {
            continue;
        }
        if (typeof v !== 'string' || !UUID.test(v)) {
            return `${f} ist keine UUID`;
        }
        w[f] = v;
    }
    if ((w.schreiben || w.melden) && !w.dienst) {
        return 'schreiben und melden nur zusammen mit dienst';
    }
    if (w.dienst && !w.schreiben) {
        return 'zu dienst gehört schreiben';
    }
    if (m.bevorzugt !== undefined) {
        if (!Array.isArray(m.bevorzugt) || m.bevorzugt.length > 4) {
            return 'bevorzugt: höchstens 4 Einträge';
        }
        w.bevorzugt = [];
        for (const b of m.bevorzugt as unknown[]) {
            const e = (b ?? {}) as Record<string, unknown>;
            if (
                typeof e.dienst !== 'string' ||
                typeof e.merkmal !== 'string' ||
                !UUID.test(e.dienst) ||
                !UUID.test(e.merkmal)
            ) {
                return 'bevorzugt: dienst und merkmal als UUID';
            }
            w.bevorzugt.push({ dienst: e.dienst, merkmal: e.merkmal });
        }
    }
    return w;
}

export class Durchreiche {
    private readonly fristen: typeof FRISTEN;
    // Ergebnis einer Suche: Geräte, Fehlertext des Displays oder undefined (keine Antwort)
    private readonly suchen = new Map<string, { fertig: (g?: { name: string; rssi: number }[] | string) => void }>();
    // letzte Suche je Display: Name → Zeit
    private readonly funde = new Map<string, Map<string, number>>();
    private readonly kanaele = new Map<number, Kanal>();
    private naechster = 1;

    public constructor(private readonly o: DurchreicheOptionen) {
        this.fristen = { ...FRISTEN, ...o.fristen };
    }

    // sendTo von einer anderen Instanz; von ist obj.from (system.adapter.needalabel.0)
    public async anfrage(von: string, befehl: string, nachricht: unknown): Promise<Antwort> {
        const instanz = von.replace(/^system\.adapter\./, '');
        const f = this.o.freigaben();
        if (!f.instanzen.includes(instanz)) {
            this.o.log.warn(
                `Bluetooth-Durchreiche: ${instanz} ist nicht freigegeben (Einstellungen, Reiter Bluetooth)`,
            );
            return { ok: false, text: `${instanz} ist für die Bluetooth-Durchreiche nicht freigegeben` };
        }
        const m = (typeof nachricht === 'object' && nachricht !== null ? nachricht : {}) as Record<string, unknown>;
        switch (befehl) {
            case 'bleDisplays':
                return this.displays();
            case 'bleGeraete':
                return this.geraete(m, f.namen);
            case 'bleVerbinden':
                return this.verbinden(instanz, m, f.namen);
            case 'bleSenden':
                return this.senden(instanz, m);
            case 'bleTrennen':
                return this.trennen(instanz, m);
            default:
                return { ok: false, text: 'unbekannter Befehl' };
        }
    }

    // Nachrichten des Displays zur Durchreiche
    public nachricht(id: string, n: VomDisplay): void {
        switch (n.t) {
            case 'bleGeraete': {
                if (n.text) {
                    this.suchen.get(id)?.fertig(n.text);
                    break;
                }
                const jetzt = Date.now();
                this.funde.set(id, new Map(n.geraete.map(g => [g.name, jetzt])));
                this.suchen.get(id)?.fertig(n.geraete);
                break;
            }
            case 'bleVerbunden': {
                const k = this.kanaele.get(n.kanal);
                if (k?.display === id) {
                    const { t: _t, ...v } = n;
                    k.verbunden?.(v);
                }
                break;
            }
            case 'bleGesendet': {
                const k = this.kanaele.get(n.kanal);
                if (k?.display === id && k.sendung?.nr === n.nr) {
                    const s = k.sendung;
                    clearTimeout(s.frist);
                    k.sendung = undefined;
                    s.fertig({ ok: n.ok, text: n.text, bytes: n.bytes });
                }
                break;
            }
            case 'bleEmpfang': {
                const k = this.kanaele.get(n.kanal);
                if (k?.display === id) {
                    this.meldeKanal(k, 'bleEmpfang', { kanal: k.nr, daten: n.daten });
                }
                break;
            }
            case 'bleGetrennt': {
                const k = this.kanaele.get(n.kanal);
                if (k?.display === id) {
                    this.schliesse(k, n.grund, n.bytes);
                }
                break;
            }
            default:
                break;
        }
    }

    // Das Display hat die Verbindung zum Adapter verloren: es trennt selbst, hier nur aufräumen
    public displayGetrennt(id: string): void {
        this.suchen.get(id)?.fertig(undefined);
        this.funde.delete(id);
        for (const k of [...this.kanaele.values()]) {
            if (k.display === id) {
                k.verbunden?.(undefined);
                this.schliesse(k, 'Display getrennt');
            }
        }
    }

    public beende(): void {
        for (const s of this.suchen.values()) {
            s.fertig(undefined);
        }
        for (const k of [...this.kanaele.values()]) {
            k.verbunden?.(undefined);
            this.schliesse(k, 'Adapter beendet');
        }
    }

    private pruefeDisplay(id: unknown): string | Anzeigeeinstellungen {
        if (typeof id !== 'string' || !id) {
            return 'display fehlt';
        }
        const a = this.o.anzeige(id);
        if (!a) {
            return 'Display nicht verbunden';
        }
        if (!a.ble || !a.bleDurchreiche) {
            return 'Bluetooth-Durchreiche ist an diesem Display aus';
        }
        return a;
    }

    private displays(): Antwort {
        const displays = this.o.verbunden().filter(id => {
            const a = this.o.anzeige(id);
            return a?.ble && a.bleDurchreiche;
        });
        return { ok: true, displays };
    }

    private async geraete(m: Record<string, unknown>, namen: string[]): Promise<Antwort> {
        const a = this.pruefeDisplay(m.display);
        if (typeof a === 'string') {
            return { ok: false, text: a };
        }
        const id = m.display as string;
        if (namen.length === 0) {
            return { ok: false, text: 'Keine Namensanfänge freigegeben (Einstellungen, Reiter Bluetooth)' };
        }
        if (this.suchen.has(id)) {
            return { ok: false, text: 'Suche läuft schon' };
        }
        const sek = typeof m.sek === 'number' && Number.isInteger(m.sek) ? Math.min(10, Math.max(2, m.sek)) : 5;
        let frist: NodeJS.Timeout | undefined;
        const ergebnis = new Promise<{ name: string; rssi: number }[] | string | undefined>(fertig => {
            frist = setTimeout(() => fertig(undefined), sek * 1000 + this.fristen.sucheZusatzMs);
            this.suchen.set(id, { fertig });
        });
        try {
            const r = await this.o.befehl(id, { bleGeraete: { namen, sek } });
            if (!r.ok) {
                return { ok: false, text: r.text };
            }
            const geraete = await ergebnis;
            if (typeof geraete === 'string') {
                return { ok: false, text: geraete };
            }
            return geraete ? { ok: true, geraete } : { ok: false, text: 'keine Antwort' };
        } finally {
            clearTimeout(frist);
            this.suchen.delete(id);
        }
    }

    private async verbinden(instanz: string, m: Record<string, unknown>, namen: string[]): Promise<Antwort> {
        const a = this.pruefeDisplay(m.display);
        if (typeof a === 'string') {
            return { ok: false, text: a };
        }
        const id = m.display as string;
        const name = m.name;
        if (typeof name !== 'string' || !name || name.length > 32 || !ASCII.test(name)) {
            return { ok: false, text: 'name fehlt oder ist ungültig' };
        }
        if (!namen.some(n => name.startsWith(n))) {
            return { ok: false, text: 'Namensanfang nicht freigegeben' };
        }
        const zeit = this.funde.get(id)?.get(name);
        if (zeit === undefined || Date.now() - zeit > FUND_GUELTIG_MS) {
            return { ok: false, text: 'Gerät nicht kürzlich gefunden, bitte neu suchen' };
        }
        const wahl = wahlAus(m);
        if (typeof wahl === 'string') {
            return { ok: false, text: wahl };
        }
        const abstand = m.abstand_ms;
        if (
            abstand !== undefined &&
            (typeof abstand !== 'number' || !Number.isInteger(abstand) || abstand < 0 || abstand > 50)
        ) {
            return { ok: false, text: 'abstand_ms: ganze Zahl von 0 bis 50' };
        }
        if ([...this.kanaele.values()].some(k => k.display === id)) {
            return { ok: false, text: 'An diesem Display besteht schon eine Verbindung' };
        }
        const k: Kanal = { nr: this.naechster++, display: id, instanz, nummer: 0, halten: [] };
        this.kanaele.set(k.nr, k);
        let frist: NodeJS.Timeout | undefined;
        const ergebnis = new Promise<BleVerbunden | undefined>(fertig => {
            frist = setTimeout(() => fertig(undefined), this.fristen.verbindenMs);
            k.verbunden = fertig;
        });
        try {
            const r = await this.o.befehl(id, {
                bleVerbinden: { kanal: k.nr, name, ...wahl, ...(abstand ? { abstand_ms: abstand } : {}) },
            });
            if (!r.ok) {
                this.kanaele.delete(k.nr);
                return { ok: false, text: r.text };
            }
            const v = await ergebnis;
            if (!v?.ok) {
                this.kanaele.delete(k.nr);
                if (!v) {
                    // ohne Antwort ist unklar, ob das Display verbunden hat: sicherheitshalber trennen
                    void this.o.befehl(id, { bleTrennen: { kanal: k.nr } });
                }
                return {
                    ok: false,
                    text: v?.text ?? 'keine Antwort',
                    ...(v?.gefunden ? { gefunden: v.gefunden } : {}),
                };
            }
            this.o.log.info(`Bluetooth-Durchreiche: Kanal ${k.nr} für ${instanz} über ${id} verbunden, MTU ${v.mtu}`);
            // Gehaltene Rückmeldungen erst nach der Antwort, die gleich im Anschluss an die Instanz geht. Kommen
            // „verbunden“ und die ersten Meldungen in einem Paket, sähe die Instanz sonst einen unbekannten Kanal.
            setImmediate(() => {
                const h = k.halten ?? [];
                k.halten = undefined;
                for (const m of h) {
                    this.o.melde(k.instanz, m.befehl, m.nachricht);
                }
            });
            const { kanal: _k, ok: _ok, text: _text, ...rest } = v;
            return { ok: true, kanal: k.nr, ...rest };
        } finally {
            clearTimeout(frist);
            k.verbunden = undefined;
        }
    }

    private kanalVon(instanz: string, m: Record<string, unknown>): Kanal | string {
        const k = typeof m.kanal === 'number' ? this.kanaele.get(m.kanal) : undefined;
        if (!k || k.instanz !== instanz) {
            return 'Kanal unbekannt';
        }
        if (k.verbunden) {
            return 'Kanal verbindet noch';
        }
        return k;
    }

    private async senden(instanz: string, m: Record<string, unknown>): Promise<Antwort> {
        const k = this.kanalVon(instanz, m);
        if (typeof k === 'string') {
            return { ok: false, text: k };
        }
        if (k.sendung) {
            return { ok: false, text: 'Vorige Sendung läuft noch' };
        }
        const daten = m.daten;
        const laenge = typeof daten === 'string' ? b64urlLaenge(daten) : -1;
        if (typeof daten !== 'string' || laenge < 1 || laenge > SENDUNG_MAX) {
            return { ok: false, text: 'daten: base64url ohne Füllzeichen, 1 bis 4096 Bytes' };
        }
        const nr = ++k.nummer;
        const ergebnis = new Promise<Antwort>(fertig => {
            const frist = setTimeout(() => {
                k.sendung = undefined;
                fertig({ ok: false, text: 'keine Antwort' });
                // unklarer Stand beim Drucker: trennen, statt weiter zu schreiben
                void this.o.befehl(k.display, { bleTrennen: { kanal: k.nr } });
            }, this.fristen.sendenMs);
            k.sendung = { nr, fertig, frist };
        });
        const r = await this.o.befehl(k.display, { bleSenden: { kanal: k.nr, nr, daten } });
        // k.sendung ändert sich in den Rückrufen; TypeScript sieht das nicht
        const offen = k.sendung as Kanal['sendung'];
        if (!r.ok && offen?.nr === nr) {
            clearTimeout(offen.frist);
            k.sendung = undefined;
            return { ok: false, text: r.text };
        }
        return ergebnis;
    }

    private async trennen(instanz: string, m: Record<string, unknown>): Promise<Antwort> {
        const k = this.kanalVon(instanz, m);
        if (typeof k === 'string') {
            return { ok: false, text: k };
        }
        const r = await this.o.befehl(k.display, { bleTrennen: { kanal: k.nr } });
        return r.ok ? { ok: true } : { ok: false, text: r.text };
    }

    private schliesse(k: Kanal, grund: string, bytes?: number): void {
        if (!this.kanaele.delete(k.nr)) {
            return;
        }
        if (k.sendung) {
            clearTimeout(k.sendung.frist);
            k.sendung.fertig({ ok: false, text: `getrennt: ${grund}` });
            k.sendung = undefined;
        }
        this.o.log.info(
            `Bluetooth-Durchreiche: Kanal ${k.nr} getrennt (${grund})${bytes !== undefined ? `, ${bytes} Bytes gesendet` : ''}`,
        );
        this.meldeKanal(k, 'bleGetrennt', { kanal: k.nr, grund, ...(bytes !== undefined ? { bytes } : {}) });
    }

    private meldeKanal(k: Kanal, befehl: 'bleEmpfang' | 'bleGetrennt', nachricht: object): void {
        if (!k.halten) {
            this.o.melde(k.instanz, befehl, nachricht);
        } else if (k.halten.length < HALTEN_MAX) {
            k.halten.push({ befehl, nachricht });
        }
    }
}
