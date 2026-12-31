import type { Protokoll } from '../basis/grenzen';
import type { VomDisplay } from '../inhalte/typen';
import type { Ziel } from '../inhalte/verteiler';
import { type Abbild, leseAbbild } from './abbild';

// Firmware über die bestehende TLS-Verbindung (KONZEPT-DISPLAYS.md 0.3): Der Adapter bietet ein Abbild an, das Display
// holt es in Teilen (hole → teil), prüft Signatur, Modell und Version, schreibt es in den freien Platz und startet neu.

// Klein genug, dass ein Display mit wenig freiem internem Speicher jedes Teil annehmen kann. Bei 16 KB (so viel fragt
// das Tab5 an) riss dort die Verbindung zum Funkchip ab, und es startete mitten im Laden neu.
export const TEIL_MAX = 4 * 1024;
// So lange darf ein verbundenes Display beim Laden schweigen
const STILLSTAND_MS = 60_000;

interface Lieferung {
    daten: Buffer;
    abbild: Abbild;
    seit: number;
    zuletzt: number;
    // Verbindung, über die geladen wird; undefined: noch nichts angefragt
    ziel?: Ziel;
    // alles ausgeliefert: Das Display prüft und schreibt, eine Trennung ist dann kein Abbruch
    ganz: boolean;
    uhr?: NodeJS.Timeout;
}

export interface Updatestand {
    stand: 'laedt' | 'fertig' | 'fehler';
    prozent: number;
    text?: string;
    // englische Fassung für den Admin, wenn der Text vom Adapter stammt
    en?: string;
}

export interface VerteilungOptionen {
    log: Protokoll;
    // Stand und Fortschritt für die Datenpunkte update.*
    fortschritt: (id: string, stand: string, prozent: number) => void;
    stillstandMs?: number;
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
        this.abbrechen(id);
        const l: Lieferung = { daten, abbild, seit: jetzt, zuletzt: jetzt, ganz: false };
        this.lieferungen.set(id, l);
        this.ueberwache(id, l);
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
            l.ziel = ziel;
            // Base64 braucht 4/3 der Bytes; dazu der Rahmen der Nachricht
            const laenge = Math.min(n.laenge, TEIL_MAX, Math.floor(((ziel.max - 256) * 3) / 4));
            const teil = l.daten.subarray(n.ab, n.ab + laenge);
            ziel.sende({ t: 'teil', ab: n.ab, daten: teil.toString('base64url') });
            l.ganz = n.ab + teil.length >= l.daten.length;
            this.ueberwache(id, l);
            return;
        }
        // Nachzügler eines schon abgebrochenen Updates
        if (n.t === 'update' && (l || n.stand !== 'laedt')) {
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
                this.abbrechen(id);
            }
        }
    }

    // Verbindung beendet; zählt nur, wenn gerade über sie geladen wird
    public getrennt(id: string, ziel: Ziel): void {
        const l = this.lieferungen.get(id);
        if (l && l.ziel === ziel && !l.ganz) {
            this.gescheitert(id, l, 'Verbindung beim Laden abgerissen', 'connection lost while loading');
        }
    }

    // Display meldet sich (wieder): Ein begonnenes Update läuft nicht weiter, das Display fängt immer von vorn an
    public angemeldet(id: string, ziel: Ziel): void {
        const l = this.lieferungen.get(id);
        if (!l || l.ziel === ziel) {
            return;
        }
        if (!l.ganz) {
            this.gescheitert(id, l, 'Display hat sich beim Laden neu verbunden', 'display reconnected while loading');
        } else if (ziel.geraet.firmware === l.abbild.version) {
            this.nachricht(id, { t: 'update', stand: 'fertig' }, ziel);
        } else {
            const v = ziel.geraet.firmware;
            this.gescheitert(id, l, `Display läuft weiter mit ${v}`, `display is still running ${v}`);
        }
    }

    public abbrechen(id: string): void {
        clearTimeout(this.lieferungen.get(id)?.uhr);
        this.lieferungen.delete(id);
    }

    public beende(): void {
        [...this.lieferungen.keys()].forEach(id => this.abbrechen(id));
    }

    private ueberwache(id: string, l: Lieferung): void {
        clearTimeout(l.uhr);
        if (!l.ganz) {
            l.uhr = setTimeout(
                () => this.gescheitert(id, l, 'Display lädt nicht weiter', 'display stopped loading'),
                this.o.stillstandMs ?? STILLSTAND_MS,
            );
        }
    }

    private gescheitert(id: string, l: Lieferung, de: string, en: string): void {
        const prozent = this.staende.get(id)?.prozent ?? 0;
        this.abbrechen(id);
        const text = `${de}, bitte erneut starten`;
        this.staende.set(id, { stand: 'fehler', prozent, text, en: `${en}, please start again` });
        this.o.fortschritt(id, `Fehler: ${text}`, prozent);
        this.o.log.warn(`Display ${id}: Firmware ${l.abbild.version} bei ${prozent} % abgebrochen: ${de}`);
    }
}
