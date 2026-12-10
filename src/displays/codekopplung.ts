// Kopplung mit Code (KONZEPT-DISPLAYS.md, Abschnitt 6): Ein ungekoppeltes Display findet den Adapter per mDNS und
// meldet sich mit anfrage. Beide tauschen Zufallszahlen aus, das Display mit Zusage vorab. Daraus und aus dem
// Fingerabdruck, den das Display im TLS-Handschlag gesehen hat, ergibt sich ein sechsstelliger Code. Das Display zeigt
// ihn, im Admin wird er eingegeben. Sitzt jemand dazwischen, sieht das Display einen anderen Fingerabdruck und damit
// einen anderen Code; vorab festlegen kann er ihn nicht, weil die Zahl des Displays erst nach der des Adapters
// aufgedeckt wird. Er hat also eine Chance von eins zu einer Million je Versuch.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Protokoll } from '../basis/grenzen';
import { SCHLIESSCODE, type Verbindung } from '../basis/kern';
import type { Nachrichtenpruefer } from '../basis/schema';
import type { Geraet } from './anmeldetypen';

export const CODE_KONTEXT = 'myzel-displays/kopplung/v1';

export interface Anfrage {
    t: 'anfrage';
    v: number;
    display: string;
    geraet: Geraet;
    max: number;
    zusage: string;
}

export interface Codeanfrage {
    verbindung: Verbindung;
    nachricht: Anfrage;
    code?: string;
    fehlversuche: number;
    seit: number;
}

export interface CodekopplungOptionen {
    adapterId: string;
    // SHA-256 des eigenen Zertifikats (DER), roh
    fingerabdruck: Buffer;
    pruefer: Nachrichtenpruefer;
    log: Protokoll;
    // Wartende Anfragen haben sich geändert (für den Gerätemanager)
    geaendert?: () => void;
    hoechstens?: number;
    jeAdresse?: number;
    versuche?: number;
}

export function kopplungscode(fingerabdruck: Buffer, nAdapter: Buffer, nDisplay: Buffer, display: string): string {
    const h = createHash('sha256')
        .update(CODE_KONTEXT)
        .update(Buffer.from([0]))
        .update(fingerabdruck)
        .update(nAdapter)
        .update(nDisplay)
        .update(display, 'utf8')
        .digest();
    return String(h.readUInt32BE(0) % 1_000_000).padStart(6, '0');
}

export type Codepruefung = { art: 'ok'; anfrage: Codeanfrage } | { art: 'falsch'; uebrig: number } | { art: 'fehlt' };

export class Codekopplung {
    private readonly anfragen = new Map<string, Codeanfrage>();
    private readonly hoechstens: number;
    private readonly jeAdresse: number;
    private readonly versuche: number;

    public constructor(private readonly o: CodekopplungOptionen) {
        this.hoechstens = o.hoechstens ?? 8;
        this.jeAdresse = o.jeAdresse ?? 2;
        this.versuche = o.versuche ?? 3;
    }

    // Erste Nachricht anfrage, schon gegen das Schema geprüft
    public behandle(v: Verbindung, roh: Record<string, unknown>): void {
        const nachricht = roh as unknown as Anfrage;
        const offen = [...this.anfragen.values()];
        const vonDort = offen.filter(
            a => a.verbindung.herkunft.adresse === v.herkunft.adresse && a.nachricht.display !== nachricht.display,
        );
        if (offen.length >= this.hoechstens || vonDort.length >= this.jeAdresse) {
            v.sendeFehler('zuviel');
            v.schliesse(SCHLIESSCODE.zuviel, 'zu viele Kopplungsanfragen');
            this.o.log.warn(`Kopplungsanfrage von ${v.herkunft.adresse} abgewiesen: zu viele offen`);
            return;
        }
        const nAdapter = randomBytes(16);
        const anfrage: Codeanfrage = { verbindung: v, nachricht, fehlversuche: 0, seit: Date.now() };
        v.empfaenger = text => this.aufdecken(anfrage, nAdapter, text);
        v.beiTrennung(() => {
            if (this.anfragen.get(nachricht.display) === anfrage) {
                this.anfragen.delete(nachricht.display);
                this.o.geaendert?.();
            }
        });
        v.sende({ t: 'kopplung', adapter: this.o.adapterId, n: nAdapter.toString('base64url') });
    }

    public wartende(): Codeanfrage[] {
        return [...this.anfragen.values()].filter(a => a.code && a.verbindung.offen);
    }

    // Eingabe im Admin; Leerzeichen sind erlaubt, weil das Display den Code in Dreiergruppen zeigt
    public pruefe(display: string, eingabe: string): Codepruefung {
        const anfrage = this.anfragen.get(display);
        if (!anfrage?.code || !anfrage.verbindung.offen) {
            return { art: 'fehlt' };
        }
        const code = eingabe.replace(/\s+/g, '');
        if (/^\d{6}$/.test(code) && timingSafeEqual(Buffer.from(code), Buffer.from(anfrage.code))) {
            this.anfragen.delete(display);
            this.o.geaendert?.();
            return { art: 'ok', anfrage };
        }
        anfrage.fehlversuche++;
        const uebrig = this.versuche - anfrage.fehlversuche;
        this.o.log.warn(`Kopplung von Display ${display}: Code falsch eingegeben`);
        if (uebrig <= 0) {
            // Mit neuer Anfrage zeigt das Display einen neuen Code
            this.anfragen.delete(display);
            anfrage.verbindung.sendeFehler('abgelehnt');
            anfrage.verbindung.schliesse(SCHLIESSCODE.abgelehnt, 'Code falsch');
            this.o.geaendert?.();
        }
        return { art: 'falsch', uebrig: Math.max(0, uebrig) };
    }

    public ablehnen(display: string): void {
        const anfrage = this.anfragen.get(display);
        if (!anfrage) {
            return;
        }
        this.anfragen.delete(display);
        anfrage.verbindung.sendeFehler('abgelehnt');
        anfrage.verbindung.schliesse(SCHLIESSCODE.abgelehnt, 'abgelehnt');
        this.o.geaendert?.();
    }

    private aufdecken(anfrage: Codeanfrage, nAdapter: Buffer, text: string | undefined): void {
        const v = anfrage.verbindung;
        const ablehnen = (grund: string): void => {
            v.sendeFehler('ungueltig', { text: grund });
            v.schliesse(SCHLIESSCODE.ungueltig, 'ungueltig');
            this.o.log.warn(`Kopplungsanfrage von ${v.herkunft.adresse} abgewiesen: ${grund}`);
        };
        if (anfrage.code) {
            ablehnen('weitere Nachricht vor Abschluss der Kopplung');
            return;
        }
        const gelesen = this.o.pruefer.lies(text, Date.now());
        if (gelesen.art !== 'nachricht' || gelesen.nachricht.t !== 'aufdecken') {
            ablehnen(gelesen.art === 'ungueltig' ? gelesen.grund : 'aufdecken erwartet');
            return;
        }
        const nDisplay = Buffer.from((gelesen.nachricht as unknown as { n: string }).n, 'base64url');
        const zusage = createHash('sha256').update(nDisplay).digest();
        if (!timingSafeEqual(zusage, Buffer.from(anfrage.nachricht.zusage, 'base64url'))) {
            ablehnen('Zahl passt nicht zur Zusage');
            return;
        }
        const id = anfrage.nachricht.display;
        anfrage.code = kopplungscode(this.o.fingerabdruck, nAdapter, nDisplay, id);
        v.fristErfuellt();
        const alt = this.anfragen.get(id);
        if (alt && alt !== anfrage) {
            alt.verbindung.schliesse(SCHLIESSCODE.ersetzt, 'ersetzt');
        }
        this.anfragen.set(id, anfrage);
        this.o.log.info(
            `Display ${id} (${v.herkunft.adresse}) möchte gekoppelt werden: Code vom Display im Gerätemanager eingeben`,
        );
        this.o.geaendert?.();
    }
}
