import type { Protokoll } from '../basis/grenzen';
import type { Geraet } from '../displays/anmeldetypen';
import { istSprechgeraet } from '../displays/steuerung';
import { vergleicheVersion } from '../firmware/abbild';
import { CODE } from './sperre';
import type { AbwesendVomDisplay } from './typen';

// Abwesend-Knopf auf der Startseite (KONZEPT-DISPLAYS.md 21). Den Alarm führt der Adapter myzel-app: alarm.abwesend stellt
// ihn mit einer Minute zum Gehen, alarm.scharfAb sagt, ab wann er scharf ist (0 = anwesend). In der Gehzeit bricht ein
// Tipp ab, danach geht es nur mit dem Code des Sperrmodus. Den Code prüft der Adapter, nicht das Display.

const AB_FIRMWARE = '0.17.0';
const FEHL_MAX = 5;
const WARTE_MS = 30_000;
// So lange hat myzel-app Zeit, eine Änderung zu übernehmen
const ANTWORT_MS = 5_000;
// länger als die Gehzeit von myzel-app; begrenzt einen unsinnigen Zeitpunkt
const REST_MAX = 3_600_000;

export type Abwesendstand = 'aus' | 'gehen' | 'an';

export interface AbwesendOptionen {
    log: Protokoll;
    code: string;
    gesperrt: () => boolean;
    // Knopf an diesem Display gewünscht
    knopf: (id: string) => boolean;
    sende: (id: string, nachricht: object) => boolean;
    schreibe: (an: boolean) => Promise<void>;
    jetzt?: () => number;
    antwortMs?: number;
}

export class Abwesend {
    private readonly da = new Set<string>();
    // undefined: myzel-app fehlt oder kennt alarm.abwesend nicht
    private ab?: number;
    private fehl = 0;
    private warteBis = 0;
    private frist?: NodeJS.Timeout;

    public constructor(private readonly o: AbwesendOptionen) {}

    public get stand(): Abwesendstand {
        if (!this.ab) {
            return 'aus';
        }
        return this.ab > this.jetzt() ? 'gehen' : 'an';
    }

    // alarm.scharfAb, undefined = nicht vorhanden
    public setze(ab: number | undefined): void {
        this.ab = ab === undefined || !Number.isFinite(ab) ? undefined : Math.max(0, ab);
        this.fristAus();
        for (const id of this.da) {
            this.melde(id);
        }
    }

    public angemeldet(id: string, g: Pick<Geraet, 'modell' | 'firmware'>): void {
        if (istSprechgeraet(g.modell) || vergleicheVersion(g.firmware, AB_FIRMWARE) < 0) {
            this.da.delete(id);
            return;
        }
        this.da.add(id);
        this.melde(id);
    }

    public getrennt(id: string): void {
        this.da.delete(id);
    }

    // auch nach geänderten Einstellungen
    public melde(id: string, antwort: { antwort?: 'code' | 'falsch' | 'warten'; text?: string } = {}): void {
        if (!this.da.has(id)) {
            return;
        }
        const { stand } = this;
        const warten = Math.ceil((this.warteBis - this.jetzt()) / 1000);
        this.o.sende(id, {
            t: 'abwesend',
            da: this.ab !== undefined && this.o.knopf(id),
            stand,
            ...(stand === 'gehen' ? { rest: Math.min(REST_MAX, Math.round(this.ab! - this.jetzt())) } : {}),
            code: CODE.test(this.o.code),
            ...(antwort.antwort === 'warten' ? { sek: Math.max(1, warten) } : {}),
            ...antwort,
        });
    }

    public async nachricht(id: string, n: AbwesendVomDisplay): Promise<void> {
        if (!this.da.has(id) || this.ab === undefined || !this.o.knopf(id)) {
            return;
        }
        if (this.o.gesperrt()) {
            this.melde(id, { text: 'Displays sind gesperrt' });
            return;
        }
        const { stand } = this;
        if (n.an === (stand !== 'aus')) {
            this.melde(id); // das Display war nicht auf dem neuesten Stand
            return;
        }
        if (stand === 'an' && !this.codeStimmt(id, n.code)) {
            return;
        }
        this.fristAus();
        this.frist = setTimeout(() => {
            this.o.log.warn('Abwesend: myzel-app hat die Änderung nicht übernommen');
            this.melde(id, { text: 'ioBroker hat nicht umgestellt' });
        }, this.o.antwortMs ?? ANTWORT_MS);
        this.o.log.info(`Abwesend ${n.an ? 'eingeschaltet' : 'ausgeschaltet'} an ${id}`);
        try {
            await this.o.schreibe(n.an);
        } catch (e) {
            this.fristAus();
            this.o.log.warn(`Abwesend: nicht umgestellt: ${(e as Error).message}`);
            this.melde(id, { text: 'ioBroker hat nicht umgestellt' });
        }
    }

    public beende(): void {
        this.fristAus();
        this.da.clear();
    }

    // Die Fehlversuche zählen für alle Displays zusammen, sonst hätte man an jedem fünf
    private codeStimmt(id: string, code: string | undefined): boolean {
        if (!CODE.test(this.o.code)) {
            this.melde(id, { text: 'Kein Sperrcode eingestellt, bitte in der App ausschalten' });
            return false;
        }
        if (this.warteBis > this.jetzt()) {
            this.melde(id, { antwort: 'warten' });
            return false;
        }
        if (code === undefined) {
            this.melde(id, { antwort: 'code' });
            return false;
        }
        if (code === this.o.code) {
            this.fehl = 0;
            return true;
        }
        if (++this.fehl >= FEHL_MAX) {
            this.fehl = 0;
            this.warteBis = this.jetzt() + WARTE_MS;
            this.o.log.warn(`Abwesend: Code an ${id} fünfmal falsch eingegeben, Eingabe für 30 s gesperrt`);
            this.melde(id, { antwort: 'warten' });
        } else {
            this.melde(id, { antwort: 'falsch' });
        }
        return false;
    }

    private jetzt(): number {
        return this.o.jetzt?.() ?? Date.now();
    }

    private fristAus(): void {
        clearTimeout(this.frist);
        this.frist = undefined;
    }
}
