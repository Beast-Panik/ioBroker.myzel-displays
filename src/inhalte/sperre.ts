import { createHash, randomBytes } from 'node:crypto';
import type { Protokoll } from '../basis/grenzen';
import type { SperreVomDisplay } from './typen';

// Sperrmodus (KONZEPT-DISPLAYS.md 16): Es gibt eine Sperre für alle Displays. Gesperrt zeigen sie ein blinkendes
// Warnschild und nehmen nur den Code an. Der Stand steht hier und übersteht Neustarts; jede Sperre hat eine Nummer. Den
// Code prüft das Display selbst, auch ohne ioBroker. Meldet eines die Nummer als mit Code aufgehoben, sind alle frei;
// eine alte Nummer hebt keine neuere Sperre auf.

export const CODE = /^\d{4}$/;
const ANTWORT_MS = 10_000;

// nr der laufenden Sperre, 0 = nicht gesperrt
export interface Sperrstand {
    nr: number;
}

export interface SperreOptionen {
    code: string;
    log: Protokoll;
    lade: () => Promise<unknown>;
    speichere: (stand: Sperrstand) => Promise<void>;
    displays: () => Promise<string[]>;
    // false, wenn das Display nicht verbunden ist
    sende: (id: string, nachricht: object) => boolean;
    // Datenpunkte: bestaetigt = das Display hat umgesetzt
    zeige: (id: string, gesperrt: boolean, bestaetigt: boolean) => void;
    zeigeAlle: (gesperrt: boolean) => void;
    ereignis: (id: string, ereignis: 'entsperrt' | 'fehlversuche') => void;
    antwortMs?: number;
}

const HOECHSTE_NUMMER = 2147483647;

export function sperrstandAus(roh: unknown): Sperrstand {
    const nr = (typeof roh === 'object' && roh !== null ? (roh as Record<string, unknown>).nr : 0) ?? 0;
    return { nr: typeof nr === 'number' && Number.isInteger(nr) && nr > 0 && nr <= HOECHSTE_NUMMER ? nr : 0 };
}

export class Sperre {
    private nr = 0; // 0 = nicht gesperrt
    private letzte = 0;
    private readonly fristen = new Map<string, NodeJS.Timeout>();
    private readonly salz = randomBytes(8).toString('hex');
    private readonly hash: string;
    // Änderungen nacheinander, damit sich Schalten und Aufheben nicht überholen
    private kette: Promise<void> = Promise.resolve();

    public constructor(private readonly o: SperreOptionen) {
        this.hash = createHash('sha256').update(`${this.salz}${o.code}`).digest('hex');
    }

    public get codeGesetzt(): boolean {
        return CODE.test(this.o.code);
    }

    public get gesperrt(): boolean {
        return this.nr > 0;
    }

    public starte(): Promise<void> {
        return this.nacheinander(async () => {
            this.nr = this.letzte = sperrstandAus(await this.o.lade()).nr;
            if (this.gesperrt && !this.codeGesetzt) {
                this.o.log.warn('Sperrmodus aufgehoben: In den Einstellungen steht kein gültiger Code (4 Ziffern)');
                await this.setze(0);
            }
            this.o.zeigeAlle(this.gesperrt);
            for (const id of await this.o.displays()) {
                this.o.zeige(id, this.gesperrt, false);
            }
        });
    }

    // Schalter aus ioBroker, immer für alle Displays
    public schalte(an: boolean): Promise<void> {
        return this.nacheinander(async () => {
            if (an && !this.codeGesetzt) {
                this.o.log.warn(
                    'Nicht gesperrt: Erst in den Einstellungen der Instanz einen Code mit 4 Ziffern festlegen',
                );
                this.o.zeigeAlle(this.gesperrt);
                return;
            }
            await this.setze(an ? this.neueNummer() : 0);
            this.o.zeigeAlle(an);
            for (const id of await this.o.displays()) {
                this.uebertrage(id);
            }
            this.o.log.info(`Sperrmodus ${an ? 'an' : 'aus'}, für alle Displays`);
        });
    }

    // Nach der Anmeldung immer den Stand schicken, auch „aus“: Das Display kann eine alte Sperre gespeichert haben
    public angemeldet(id: string): Promise<void> {
        return this.nacheinander(() => {
            this.uebertrage(id);
            return Promise.resolve();
        });
    }

    public entfernt(id: string): void {
        this.fristAus(id);
    }

    public nachricht(id: string, n: SperreVomDisplay): Promise<void> {
        return this.nacheinander(async () => {
            if (n.stand === 'fehlversuche') {
                this.o.log.warn(`Display ${id}: Code fünfmal falsch eingegeben, Eingabe für 30 s gesperrt`);
                this.o.ereignis(id, 'fehlversuche');
                return;
            }
            if (n.stand === 'aus') {
                if (!this.gesperrt) {
                    this.o.zeige(id, false, true);
                }
                return;
            }
            if (!this.gesperrt || n.nr !== this.nr) {
                return; // gehört zu einer älteren Sperre
            }
            this.fristAus(id);
            if (n.stand === 'gesperrt') {
                this.o.zeige(id, true, true);
                return;
            }
            await this.setze(0);
            this.o.log.info(`Sperrmodus mit Code aufgehoben an ${id}, alle Displays sind frei`);
            this.o.zeigeAlle(false);
            this.o.zeige(id, false, true);
            for (const d of await this.o.displays()) {
                if (d !== id) {
                    this.uebertrage(d);
                }
            }
            this.o.ereignis(id, 'entsperrt');
        });
    }

    public beende(): void {
        for (const frist of this.fristen.values()) {
            clearTimeout(frist);
        }
        this.fristen.clear();
    }

    private async setze(nr: number): Promise<void> {
        this.nr = nr;
        await this.o.speichere({ nr });
    }

    private uebertrage(id: string): void {
        this.fristAus(id);
        const nr = this.nr;
        const an = this.gesperrt;
        this.o.zeige(id, an, false);
        if (!this.o.sende(id, an ? { t: 'sperre', an, nr, salz: this.salz, hash: this.hash } : { t: 'sperre', an })) {
            return; // bekommt den Stand bei der nächsten Anmeldung
        }
        if (an) {
            this.fristen.set(
                id,
                setTimeout(() => {
                    this.fristen.delete(id);
                    this.o.log.warn(
                        `Display ${id} hat die Sperre nicht bestätigt; der Sperrmodus braucht Tab5-Firmware 0.12.0 oder neuer`,
                    );
                }, this.o.antwortMs ?? ANTWORT_MS),
            );
        }
    }

    private fristAus(id: string): void {
        clearTimeout(this.fristen.get(id));
        this.fristen.delete(id);
    }

    // Zeit in Sekunden, damit auch nach verlorenem Speicher keine alte Nummer wiederkommt
    private neueNummer(): number {
        this.letzte = Math.min(HOECHSTE_NUMMER, Math.max(this.letzte + 1, Math.floor(Date.now() / 1000)));
        return this.letzte;
    }

    private nacheinander(tu: () => Promise<void>): Promise<void> {
        this.kette = this.kette.then(tu).catch((e: Error) => this.o.log.warn(`Sperrmodus: ${e.message}`));
        return this.kette;
    }
}
