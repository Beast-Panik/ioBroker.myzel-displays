import type { Protokoll } from '../basis/grenzen';
import type { Geraet } from '../displays/anmeldetypen';
import { istSprechgeraet } from '../displays/steuerung';
import { vergleicheVersion } from '../firmware/abbild';
import type { SprechenVomDisplay } from './typen';

// Sprechen von Display zu Display (KONZEPT-DISPLAYS.md 19). Der Adapter reicht den Ton nur weiter: Er speichert nichts und
// kann kein Mikrofon einschalten. Es spricht immer nur ein Display, die anderen warten.

// Ältere Firmware der Displays kennt die Nachrichten nicht
const AB_FIRMWARE = '0.16.0';
const HOECHST_MS = 60_000;
const STILLE_MS = 3_000;
export const LAUT = 70;
export const LAUT_NACHTS = 35;

export interface SprechenOptionen {
    log: Protokoll;
    // gekoppelte Displays mit ihrem Namen
    displays: () => Promise<{ id: string; name: string }[]>;
    sende: (id: string, nachricht: object) => boolean;
    // Raum im Grundriss, in dem ein Display dieses Namens steht
    raum: (name: string) => string | undefined;
    gesperrt: () => boolean;
    // Lautstärke beim Empfänger, 0 bis 100
    laut: (id: string) => number;
    hoechstMs?: number;
    stilleMs?: number;
}

interface Gespraech {
    von: string;
    n: number;
    an: Set<string>;
    ende: NodeJS.Timeout;
    stille: NodeJS.Timeout;
}

export class Sprechen {
    private readonly da = new Set<string>();
    private namen = new Map<string, string>();
    private laufend?: Gespraech;

    public constructor(private readonly o: SprechenOptionen) {}

    public async angemeldet(id: string, g: Pick<Geraet, 'modell' | 'firmware'>): Promise<void> {
        if (istSprechgeraet(g.modell) || vergleicheVersion(g.firmware, AB_FIRMWARE) >= 0) {
            this.da.add(id);
        } else {
            this.da.delete(id);
        }
        await this.melde();
    }

    public async getrennt(id: string): Promise<void> {
        if (!this.da.delete(id)) {
            return;
        }
        const g = this.laufend;
        if (g?.von === id) {
            this.beende();
        } else if (g?.an.delete(id) && g.an.size === 0) {
            this.beende('Niemand hört mehr zu');
        }
        await this.melde();
    }

    public nachricht(id: string, n: SprechenVomDisplay): void {
        if (n.t === 'sprechStart') {
            this.starte(id, n.n, n.an);
            return;
        }
        const g = this.laufend;
        if (!g || g.von !== id || g.n !== n.n) {
            return; // Rest eines schon beendeten Gesprächs
        }
        if (n.t === 'sprechEnde') {
            this.beende();
            return;
        }
        g.stille.refresh();
        for (const e of g.an) {
            this.o.sende(e, { t: 'sprechTon', i: n.i, d: n.d });
        }
    }

    // text: Der Adapter beendet von sich aus, dann erfährt es auch der Sprecher
    public beende(text?: string): void {
        const g = this.laufend;
        if (!g) {
            return;
        }
        this.laufend = undefined;
        clearTimeout(g.ende);
        clearTimeout(g.stille);
        for (const e of g.an) {
            this.o.sende(e, { t: 'sprechen', stand: 'ende' });
        }
        if (text !== undefined) {
            this.o.sende(g.von, { t: 'sprechen', stand: 'ende', n: g.n, text });
        }
    }

    private starte(id: string, n: number, an?: string[]): void {
        const ab = (text: string): void => void this.o.sende(id, { t: 'sprechen', stand: 'besetzt', n, text });
        if (this.o.gesperrt()) {
            ab('Displays sind gesperrt');
            return;
        }
        if (this.laufend && this.laufend.von !== id) {
            ab(`Es spricht gerade ${this.name(this.laufend.von)}`);
            return;
        }
        this.beende();
        // An sich selbst nur, wenn es ausdrücklich gewünscht ist (Probe)
        const ziele = new Set([...this.da].filter(d => (an ? an.includes(d) : d !== id)));
        if (ziele.size === 0) {
            ab('Kein Display erreichbar');
            return;
        }
        this.laufend = {
            von: id,
            n,
            an: ziele,
            ende: setTimeout(() => this.beende('Höchstens eine Minute'), this.o.hoechstMs ?? HOECHST_MS),
            stille: setTimeout(() => this.beende('Kein Ton angekommen'), this.o.stilleMs ?? STILLE_MS),
        };
        for (const e of ziele) {
            this.o.sende(e, { t: 'sprechen', stand: 'start', von: this.name(id), laut: this.o.laut(e) });
        }
        this.o.sende(id, { t: 'sprechen', stand: 'frei', n });
        this.o.log.debug(`Sprechen: ${id} an ${[...ziele].join(', ')}`);
    }

    private name(id: string): string {
        return (this.namen.get(id) ?? id).slice(0, 40);
    }

    // Wer erreichbar ist und wo, geht an alle Displays, die sprechen können; auch nach dem Umbenennen
    public async melde(): Promise<void> {
        const alle = await this.o.displays();
        this.namen = new Map(alle.map(d => [d.id, d.name]));
        const displays = alle
            .slice(0, 32)
            .map(d => ({ id: d.id, name: this.name(d.id), da: this.da.has(d.id), raum: this.o.raum(d.name) }));
        for (const id of this.da) {
            this.o.sende(id, { t: 'sprechen', stand: 'bereit', displays });
        }
    }
}
