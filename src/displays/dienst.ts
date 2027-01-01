import adapterAnDisplay from '../../protokoll/v1/adapter-an-display.schema.json';
import displayAnAdapter from '../../protokoll/v1/display-an-adapter.schema.json';
import gemeinsam from '../../protokoll/v1/gemeinsam.schema.json';
import type { Anmeldeziel, Zugangspruefung } from '../basis/anmeldung';
import { GRENZEN, type Grenzen, type Protokoll } from '../basis/grenzen';
import { SCHLIESSCODE, type Verbindung } from '../basis/kern';
import { neuerZugang, passtZuHash, sha256 } from '../basis/kodierung';
import { type Nachricht, Nachrichtenpruefer } from '../basis/schema';
import type { Displayablage, DisplayDaten } from './ablage';
import { type Geraet, type Hallo, type Kopplung, type Kopplungsanfrage, VERSIONEN } from './anmeldetypen';
import type { Codeanfrage } from './codekopplung';

// Nach der Anmeldung: was das Display sendet und wann es kommt und geht (inhalte/verteiler.ts)
export interface Sitzungsbeobachter {
    angemeldet(id: string, ziel: Sitzungsziel): void;
    nachricht(id: string, nachricht: Nachricht): void;
    getrennt(id: string, ziel: Sitzungsziel): void;
}

export interface Sitzungsziel {
    sende(nachricht: object): void;
    max: number;
    geraet: Geraet;
}

// Nachrichten, die nach der Anmeldung erlaubt sind
export const NACH_ANMELDUNG = new Set([
    'ereignis',
    'messwerte',
    'hole',
    'update',
    'quittung',
    'ble',
    'bleSuche',
    'bleProbe',
    'bleGeraete',
    'bleVerbunden',
    'bleGesendet',
    'bleEmpfang',
    'bleGetrennt',
    'sperre',
    'sprechStart',
    'sprechTon',
    'sprechEnde',
    'abwesend',
]);

export const displayPruefer = (versionen: number[] = VERSIONEN): Nachrichtenpruefer =>
    new Nachrichtenpruefer(displayAnAdapter, [gemeinsam], versionen);

// Für Tests und den Simulator: was der Adapter sendet, muss das Display annehmen.
export const adapterPruefer = (versionen: number[] = VERSIONEN): Nachrichtenpruefer =>
    new Nachrichtenpruefer(adapterAnDisplay, [gemeinsam], versionen);

export interface DienstOptionen {
    adapterId: string;
    ablage: Displayablage;
    kopplung: Kopplung;
    log: Protokoll;
    zeitzone: () => string;
    grenzen?: Grenzen;
    beobachter?: Sitzungsbeobachter;
    versionen?: number[];
}

interface Sitzung {
    verbindung: Verbindung;
    version: number;
    // Größte Nachricht, die das Display annimmt
    max: number;
}

type Lage = { art: 'ok'; daten: DisplayDaten } | { art: Exclude<Zugangspruefung, 'ok'> };

export class Dienst implements Anmeldeziel<Hallo> {
    private readonly sitzungen = new Map<string, Sitzung>();
    private readonly anmeldungen = new Map<string, { marken: number; zeit: number; gemeldet: boolean }>();
    private readonly grenzen: Grenzen;
    private readonly pruefer: Nachrichtenpruefer;

    public constructor(private readonly o: DienstOptionen) {
        this.grenzen = o.grenzen ?? GRENZEN;
        this.pruefer = displayPruefer(o.versionen);
    }

    public verbunden(id: string): boolean {
        return this.sitzungen.get(id)?.verbindung.offen === true;
    }

    public kennung(hallo: Hallo): string {
        return hallo.display;
    }

    public async pruefeZugang(id: string, zugang: string): Promise<Zugangspruefung> {
        return (await this.lageFuer(id, zugang)).art;
    }

    public async angemeldet(v: Verbindung, hallo: Hallo): Promise<void> {
        const id = hallo.display;
        if (!this.darfAnmelden(id, Date.now())) {
            v.sendeFehler('zuviel');
            v.schliesse(SCHLIESSCODE.zuviel, 'zu viele Anmeldungen');
            return;
        }
        // Noch einmal: Seit pruefeZugang kann das Objekt entfernt, beschädigt oder sein Zugang geändert worden sein.
        const lage = await this.lageFuer(id, hallo.zugang);
        if (lage.art === 'beschaedigt') {
            v.sendeFehler('intern');
            v.schliesse(SCHLIESSCODE.intern, 'Objekt beschädigt');
            return;
        }
        if (lage.art !== 'ok') {
            v.sendeFehler('zugang');
            v.schliesse(SCHLIESSCODE.zugang, 'zugang');
            return;
        }
        const g = lage.daten.geraet;
        const neu = hallo.geraet;
        if (
            g.modell !== neu.modell ||
            g.firmware !== neu.firmware ||
            g.breite !== neu.breite ||
            g.hoehe !== neu.hoehe
        ) {
            await this.o.ablage.aendere(id, { geraet: neu });
        }
        await this.oeffne(v, id, hallo.v, hallo.max, neu);
    }

    // Die ID schlägt das Display vor; bestätigt hat sie der Admin. Ist sie schon gekoppelt, ersetzt die neue Kopplung
    // die alte, und eine bestehende Verbindung wird getrennt.
    public async kopplungAnnehmen(anfrage: Kopplungsanfrage): Promise<string | undefined> {
        if (!this.o.kopplung.abschliessen(anfrage)) {
            return undefined;
        }
        return this.koppleEin(anfrage.verbindung, anfrage.nachricht, anfrage.version);
    }

    // Code im Admin richtig eingegeben (Codekopplung.pruefe)
    public async koppleMitCode(anfrage: Codeanfrage): Promise<string | undefined> {
        if (!anfrage.verbindung.offen) {
            return undefined;
        }
        return this.koppleEin(anfrage.verbindung, anfrage.nachricht, anfrage.nachricht.v);
    }

    private async koppleEin(
        v: Verbindung,
        n: { display: string; geraet: Geraet; max: number },
        version: number,
    ): Promise<string> {
        const { display: id, geraet, max } = n;
        const zugang = neuerZugang();
        const ersetzt = (await this.o.ablage.stand(id)).art !== 'fehlt';
        await this.o.ablage.lege(id, { zugangHash: sha256(zugang).toString('hex'), gekoppeltAm: Date.now(), geraet });
        this.o.log.info(`Display ${id} gekoppelt${ersetzt ? ', bisherige Kopplung ersetzt' : ''}`);
        if (v.offen) {
            v.sende({ t: 'gekoppelt', display: id, zugang });
            await this.oeffne(v, id, version, max, geraet);
        }
        return id;
    }

    public async entferne(id: string): Promise<void> {
        const sitzung = this.sitzungen.get(id);
        this.sitzungen.delete(id);
        sitzung?.verbindung.schliesse(SCHLIESSCODE.entfernt, 'entfernt');
        await this.o.ablage.entferne(id);
        this.o.log.info(`Display ${id} entfernt`);
    }

    // Objekt geändert oder gelöscht, etwa von Hand: Eine Verbindung bleibt nur, solange das Objekt stimmt.
    public async objektGeaendert(id: string): Promise<void> {
        const sitzung = this.sitzungen.get(id);
        if (!sitzung) {
            return;
        }
        const stand = await this.o.ablage.stand(id);
        if (stand.art === 'fehlt') {
            this.o.log.info(`Display ${id} entfernt, Verbindung beendet`);
            sitzung.verbindung.schliesse(SCHLIESSCODE.entfernt, 'entfernt');
        } else if (stand.art === 'beschaedigt') {
            // 1011 statt 4008: Das Display behält seine Kopplung und meldet sich wieder, sobald das Objekt stimmt.
            sitzung.verbindung.schliesse(SCHLIESSCODE.intern, 'Objekt beschädigt');
        }
    }

    private async oeffne(v: Verbindung, id: string, version: number, max: number, geraet: Geraet): Promise<void> {
        const alt = this.sitzungen.get(id);
        if (alt && alt.verbindung !== v) {
            this.o.log.info(`Display ${id}: neue Verbindung ersetzt die bisherige`);
            alt.verbindung.schliesse(SCHLIESSCODE.ersetzt, 'ersetzt');
        }
        const sitzung: Sitzung = { verbindung: v, version, max };
        const ziel: Sitzungsziel = { sende: n => v.sende(n), max, geraet };
        this.sitzungen.set(id, sitzung);
        v.beiTrennung(() => {
            this.o.beobachter?.getrennt(id, ziel);
            if (this.sitzungen.get(id) === sitzung) {
                this.sitzungen.delete(id);
                void this.o.ablage.schreibe(id, { online: false }).catch(() => undefined);
            }
        });
        let ungueltig = 0;
        v.empfaenger = text => {
            const gelesen = this.pruefer.lies(text, Date.now());
            if (gelesen.art === 'nachricht' && NACH_ANMELDUNG.has(gelesen.nachricht.t)) {
                this.o.beobachter?.nachricht(id, gelesen.nachricht);
                return;
            }
            ungueltig++;
            const grund = gelesen.art === 'ungueltig' ? gelesen.grund : 'nach der Anmeldung nicht vorgesehen';
            this.o.log.debug(`Display ${id}: Nachricht ungültig (${grund})`);
            v.sendeFehler('ungueltig', { text: grund.slice(0, 200) });
            if (ungueltig >= this.grenzen.ungueltigeNachrichten) {
                v.schliesse(SCHLIESSCODE.ungueltig, 'ungueltig');
            }
        };
        v.sende({
            t: 'willkommen',
            v: version,
            adapter: this.o.adapterId,
            zeit: Date.now(),
            zeitzone: this.o.zeitzone(),
        });
        await this.o.ablage.schreibe(id, { online: true, adresse: v.herkunft.adresse, zuletzt: Date.now() });
        this.o.log.debug(`Display ${id} angemeldet von ${v.herkunft.adresse}`);
        if (v.offen) {
            this.o.beobachter?.angemeldet(id, ziel);
        }
    }

    private async lageFuer(id: string, zugang: string): Promise<Lage> {
        const stand = await this.o.ablage.stand(id);
        if (stand.art === 'fehlt') {
            return { art: 'unbekannt' };
        }
        if (stand.art === 'beschaedigt') {
            return { art: 'beschaedigt' };
        }
        return passtZuHash(zugang, Buffer.from(stand.daten.zugangHash, 'hex'))
            ? { art: 'ok', daten: stand.daten }
            : { art: 'falsch' };
    }

    // Eimer je Display: anmeldungenStoss sofort, danach eine je anmeldungAbstandMs
    private darfAnmelden(id: string, jetzt: number): boolean {
        const g = this.grenzen;
        const alt = this.anmeldungen.get(id);
        const marken = alt
            ? Math.min(g.anmeldungenStoss, alt.marken + (jetzt - alt.zeit) / g.anmeldungAbstandMs)
            : g.anmeldungenStoss;
        if (marken < 1) {
            this.anmeldungen.set(id, { marken, zeit: jetzt, gemeldet: true });
            if (!alt?.gemeldet) {
                this.o.log.warn(`Display ${id} meldet sich zu oft an, vorerst abgewiesen`);
            }
            return false;
        }
        this.anmeldungen.set(id, { marken: marken - 1, zeit: jetzt, gemeldet: false });
        return true;
    }
}
