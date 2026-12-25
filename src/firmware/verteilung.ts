import type { Protokoll } from '../basis/grenzen';
import type { VomDisplay } from '../inhalte/typen';
import type { Ziel } from '../inhalte/verteiler';
import { type Abbild, leseAbbild } from './abbild';

// Firmware über die bestehende TLS-Verbindung (KONZEPT-DISPLAYS.md 0.3): Der Adapter bietet ein Abbild an, das Display
// holt es in Teilen (hole → teil), prüft Signatur, Modell und Version, schreibt es in den freien Platz und startet neu.

export const TEIL_MAX = 16 * 1024;

interface Lieferung {
    daten: Buffer;
    abbild: Abbild;
    seit: number;
    zuletzt: number;
}

export interface Updatestand {
    stand: 'laedt' | 'fertig' | 'fehler';
    prozent: number;
    text?: string;
}

export interface VerteilungOptionen {
    log: Protokoll;
    // Stand und Fortschritt für die Datenpunkte update.*
    fortschritt: (id: string, stand: string, prozent: number) => void;
}

export class Firmwareverteilung {
    private readonly lieferungen = new Map<string, Lieferung>();
    private readonly staende = new Map<string, Updatestand>();

    public constructor(private readonly o: VerteilungOptionen) {}

    public laeuft(id: string): boolean {
        const l = this.lieferungen.get(id);
        return l !== undefined && Date.now() - l.zuletzt < 120_000;
    }

    // Verlauf des letzten Updates, für den Dialog im Admin
    public stand(id: string): Updatestand | undefined {
        return this.staende.get(id);
    }

    // Gibt den Befehl für das Display zurück; die Daten bleiben bis zum Ende oder 2 min ohne Anfrage bereit
    public biete(id: string, daten: Buffer): { version: string; groesse: number; sha256: string } {
        const abbild = leseAbbild(daten);
        const jetzt = Date.now();
        this.lieferungen.set(id, { daten, abbild, seit: jetzt, zuletzt: jetzt });
        this.staende.set(id, { stand: 'laedt', prozent: 0 });
        this.o.fortschritt(id, `angeboten: ${abbild.version}`, 0);
        return { version: abbild.version, groesse: abbild.groesse, sha256: abbild.sha256 };
    }

    public nachricht(id: string, n: VomDisplay, ziel: Ziel): void {
        const l = this.lieferungen.get(id);
        if (n.t === 'hole') {
            if (!l || n.ab >= l.daten.length) {
                ziel.sende({ t: 'teil', ab: n.ab, daten: '' });
                return;
            }
            l.zuletzt = Date.now();
            // Base64 braucht 4/3 der Bytes; dazu der Rahmen der Nachricht
            const laenge = Math.min(n.laenge, TEIL_MAX, Math.floor(((ziel.max - 256) * 3) / 4));
            const teil = l.daten.subarray(n.ab, n.ab + laenge);
            ziel.sende({ t: 'teil', ab: n.ab, daten: teil.toString('base64url') });
            return;
        }
        if (n.t === 'update') {
            const prozent = n.prozent ?? (n.stand === 'fertig' ? 100 : 0);
            const text =
                n.stand === 'laedt'
                    ? 'lädt'
                    : n.stand === 'fertig'
                      ? 'geschrieben, startet neu'
                      : `Fehler: ${n.text ?? ''}`;
            this.staende.set(id, { stand: n.stand, prozent, text: n.text });
            this.o.fortschritt(id, text, prozent);
            if (n.stand !== 'laedt') {
                if (l) {
                    const s = Math.round((Date.now() - l.seit) / 1000);
                    this.o.log.info(`Display ${id}: Firmware ${l.abbild.version} ${text} (${s} s)`);
                }
                this.lieferungen.delete(id);
            }
        }
    }

    public abbrechen(id: string): void {
        this.lieferungen.delete(id);
    }
}
