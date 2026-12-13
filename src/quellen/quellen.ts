import type { Protokoll } from '../basis/grenzen';
import type { Sender, Tafel } from '../inhalte/typen';
import type { Quellstand } from '../inhalte/verteiler';
import { type Abrufer, fehlerText } from './abruf';
import {
    type Abfallspeicher,
    type Tonneneinstellung,
    alleTermine,
    heuteIn,
    leererSpeicher,
    speicherAuffrischen,
    speicherAus,
    tonnenAus,
} from './abfall';
import { holeKatalog, holeTafel } from './livehub';
import { type Feed, holeFeed } from './rss';
import { type Ort, holeWetterMitTagen, tageBeschriften } from './wetter';

// Ruft Wetter, Fahrplan, Nachrichten und den Abfallkalender in festen Abständen ab und hält das Ergebnis für den Verteiler bereit.

export interface Quelleneinstellungen {
    ort?: Ort;
    livehubUrl: string;
    livehubZugang: string;
    feeds: Feed[];
    sender: Sender[];
    // Abfallkalender (iCalendar), etwa je Jahr eine Adresse; die Termine ergänzen sich
    abfallKalender: string[];
    abfallTonnen: Tonneneinstellung[];
}

export type Quellart = 'wetter' | 'tafel' | 'ticker' | 'abfall';

export interface QuellenOptionen {
    abruf: Abrufer;
    log: Protokoll;
    zeitzone: () => string;
    einstellungen: Quelleneinstellungen;
    geaendert: (art: Quellart) => void;
    // Datenpunkte unter quellen.*, die auch Skripte nutzen können (N5)
    veroeffentliche?: (art: Quellart, stand: Quellstand) => void;
    tafelnNoetig: () => string[];
    // Kalenderspeicher des Abfallkalenders (Datenpunkt), überdauert Neustarts und Ausfälle der Kalenderseite
    abfallSpeicher?: { lies: () => Promise<unknown>; schreibe: (s: Abfallspeicher) => Promise<void> };
    takt?: Partial<
        Record<'wetter' | 'katalog' | 'tafeln' | 'ticker' | 'wiederholen' | 'abfall' | 'abfallWiederholen', number>
    >;
}

const TAKT = {
    wetter: 15 * 60_000,
    katalog: 15 * 60_000,
    tafeln: 30_000,
    ticker: 15 * 60_000,
    wiederholen: 2 * 60_000,
    // Abfallkalender: zweimal am Tag laden, nach einem Fehler halbstündlich; die Tage rechnet er um Mitternacht neu
    abfall: 12 * 3_600_000,
    abfallWiederholen: 30 * 60_000,
};

export class Quellen {
    public readonly stand: Quellstand;
    private readonly timer = new Map<string, NodeJS.Timeout>();
    private readonly takt: typeof TAKT;
    private beendet = false;
    private katalogGeholt = 0;
    private abfallGeholt = 0;
    private abfallSpeicher?: Abfallspeicher;

    public constructor(private readonly o: QuellenOptionen) {
        this.takt = { ...TAKT, ...o.takt };
        const e = o.einstellungen;
        this.stand = {
            ort: e.ort,
            livehub: Boolean(e.livehubUrl && e.livehubZugang),
            katalog: [],
            tafeln: new Map(),
            ticker: [],
            sender: e.sender,
        };
    }

    public starte(): void {
        if (this.stand.ort) {
            this.plane('wetter', 0, () => this.wetter());
        }
        if (this.stand.livehub) {
            this.plane('tafeln', 0, () => this.tafeln());
        }
        if (this.o.einstellungen.feeds.length > 0) {
            this.plane('ticker', 0, () => this.ticker());
        }
        if (this.o.einstellungen.abfallKalender.length > 0) {
            this.plane('abfall', 0, () => this.abfall());
        }
    }

    // Ein Display braucht Tafeln, die noch nicht geholt sind: nicht bis zum nächsten Takt warten
    public tafelnJetzt(): void {
        if (this.stand.livehub && this.o.tafelnNoetig().some(id => !this.stand.tafeln.has(id))) {
            this.plane('tafeln', 0, () => this.tafeln());
        }
    }

    public beende(): void {
        this.beendet = true;
        for (const t of this.timer.values()) {
            clearTimeout(t);
        }
        this.timer.clear();
    }

    private plane(name: string, ms: number, lauf: () => Promise<number>): void {
        if (this.beendet) {
            return;
        }
        clearTimeout(this.timer.get(name));
        this.timer.set(
            name,
            setTimeout(() => {
                void lauf()
                    .catch((e: unknown) => {
                        this.o.log.warn(`Abruf ${name}: ${fehlerText(e)}`);
                        return this.takt.wiederholen;
                    })
                    .then(naechster => this.plane(name, naechster, lauf));
            }, ms),
        );
    }

    private async wetter(): Promise<number> {
        const ort = this.stand.ort;
        if (!ort) {
            return this.takt.wetter;
        }
        // Kurz nach Mitternacht neu holen: die Laufschrift nennt die Tage „Heute“, „Morgen“ und „Übermorgen“
        const { heute, bisMitternacht } = heuteIn(this.o.zeitzone());
        try {
            const r = await holeWetterMitTagen(this.o.abruf, ort, this.o.zeitzone());
            this.stand.wetter = r.wetter;
            this.stand.wetterTage = r.tage;
            this.stand.wetterFehler = undefined;
            return Math.min(this.takt.wetter, bisMitternacht + 5_000);
        } catch (e) {
            this.stand.wetterFehler = fehlerText(e);
            // Ein Fehler löscht ein Ergebnis erst, wenn es älter als eine Stunde ist
            if (this.stand.wetter && Date.now() - this.stand.wetter.zeit > 3_600_000) {
                this.stand.wetter = undefined;
            }
            // Tageswerte gelten weiter, solange ihre Tage nicht vorbei sind
            this.stand.wetterTage = tageBeschriften(this.stand.wetterTage ?? [], heute);
            this.o.log.debug(`Wetter: ${this.stand.wetterFehler}`);
            return Math.min(this.takt.wiederholen, bisMitternacht + 5_000);
        } finally {
            this.o.geaendert('wetter');
            this.o.veroeffentliche?.('wetter', this.stand);
        }
    }

    private async tafeln(): Promise<number> {
        const { livehubUrl: basis, livehubZugang: zugang } = this.o.einstellungen;
        let fehler: string | undefined;
        if (Date.now() - this.katalogGeholt > this.takt.katalog) {
            try {
                this.stand.katalog = await holeKatalog(this.o.abruf, basis, zugang);
                this.katalogGeholt = Date.now();
            } catch (e) {
                fehler = fehlerText(e);
                this.o.log.debug(`Livehub-Tafelliste: ${fehler}`);
            }
        }
        const noetig = this.o.tafelnNoetig();
        for (const id of [...this.stand.tafeln.keys()]) {
            if (!noetig.includes(id)) {
                this.stand.tafeln.delete(id);
            }
        }
        for (const id of noetig) {
            try {
                const t: Tafel | undefined = await holeTafel(this.o.abruf, basis, zugang, id);
                this.stand.tafeln.set(id, t ?? { fehler: 'Tafel in Livehub gelöscht' });
                if (!t) {
                    this.katalogGeholt = 0;
                }
            } catch (e) {
                fehler = fehlerText(e);
                this.stand.tafeln.set(id, { fehler });
            }
        }
        this.o.geaendert('tafel');
        this.o.veroeffentliche?.('tafel', this.stand);
        return fehler ? this.takt.wiederholen : this.takt.tafeln;
    }

    private async ticker(): Promise<number> {
        const meldungen = [];
        const fehler: string[] = [];
        for (const feed of this.o.einstellungen.feeds) {
            try {
                meldungen.push(...(await holeFeed(this.o.abruf, feed)));
            } catch (e) {
                fehler.push(`${feed.name || new URL(feed.url).hostname}: ${fehlerText(e)}`);
            }
        }
        // Ein ausgefallener Feed lässt die anderen stehen
        if (meldungen.length > 0 || fehler.length === this.o.einstellungen.feeds.length) {
            this.stand.ticker = meldungen.slice(0, 30);
        }
        this.stand.tickerFehler = fehler.length > 0 ? fehler.join('; ').slice(0, 120) : undefined;
        this.o.geaendert('ticker');
        this.o.veroeffentliche?.('ticker', this.stand);
        return fehler.length > 0 ? this.takt.wiederholen : this.takt.ticker;
    }

    // Kalenderspeicher leeren und alle Kalender neu laden, etwa nach falschen Terminen
    public async abfallLoeschen(): Promise<void> {
        this.abfallSpeicher = leererSpeicher();
        this.abfallGeholt = 0;
        this.stand.abfall = undefined;
        await this.o.abfallSpeicher?.schreibe(this.abfallSpeicher);
        if (this.o.einstellungen.abfallKalender.length > 0) {
            this.plane('abfall', 0, () => this.abfall());
        } else {
            this.o.geaendert('abfall');
            this.o.veroeffentliche?.('abfall', this.stand);
        }
    }

    private async abfall(): Promise<number> {
        const { heute, bisMitternacht } = heuteIn(this.o.zeitzone());
        if (!this.abfallSpeicher) {
            this.abfallSpeicher = speicherAus(await this.o.abfallSpeicher?.lies().catch(() => undefined));
        }
        let fehler = false;
        if (!this.abfallGeholt || Date.now() - this.abfallGeholt >= this.takt.abfall) {
            const r = await speicherAuffrischen(
                this.o.abruf,
                this.o.einstellungen.abfallKalender,
                this.abfallSpeicher,
                heute,
            );
            this.abfallSpeicher = r.speicher;
            fehler = r.fehler.length > 0;
            this.abfallGeholt = fehler ? this.abfallGeholt : Date.now();
            this.stand.abfallFehler = fehler ? r.fehler.join('; ').slice(0, 120) : undefined;
            if (fehler) {
                this.o.log.debug(`Abfallkalender: ${this.stand.abfallFehler}`);
            }
            await this.o.abfallSpeicher?.schreibe(this.abfallSpeicher);
        }
        const termine = alleTermine(this.abfallSpeicher);
        this.stand.abfall =
            termine.length > 0 ? { heute, tonnen: tonnenAus(termine, this.o.einstellungen.abfallTonnen) } : undefined;
        this.o.geaendert('abfall');
        this.o.veroeffentliche?.('abfall', this.stand);
        return Math.min(fehler ? this.takt.abfallWiederholen : this.takt.abfall, bisMitternacht + 5_000);
    }
}
