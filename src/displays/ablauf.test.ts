import { expect } from 'chai';
import { createHash, randomBytes } from 'node:crypto';
import { Displaygeraet, liesSchluessel } from '../../werkzeuge/displaygeraet';
import { GRENZEN, type Protokoll } from '../basis/grenzen';
import { SCHLIESSCODE } from '../basis/kern';
import { neueAdapterId } from '../basis/kodierung';
import { erzeugeIdentitaet, fingerabdruck } from '../basis/zertifikat';
import type { DisplayDaten, Displayablage, Displaystand, Displaywerte } from './ablage';
import type { Geraet } from './anmeldetypen';
import { kopplungscode } from './codekopplung';
import { adapterPruefer } from './dienst';
import { schluesselText } from './kopplungsschluessel';
import { type Server, starteServer } from './server';

class Speicherablage implements Displayablage {
    public readonly daten = new Map<string, DisplayDaten>();
    public readonly werte = new Map<string, Displaywerte>();
    public readonly kaputt = new Set<string>();

    public stand(id: string): Promise<Displaystand> {
        const d = this.daten.get(id);
        const stand: Displaystand = !d
            ? { art: 'fehlt' }
            : this.kaputt.has(id)
              ? { art: 'beschaedigt' }
              : { art: 'da', daten: d };
        return Promise.resolve(stand);
    }
    public alle(): Promise<string[]> {
        return Promise.resolve([...this.daten.keys()]);
    }
    public lege(id: string, daten: DisplayDaten): Promise<void> {
        this.daten.set(id, daten);
        return Promise.resolve();
    }
    public aendere(id: string, daten: Partial<DisplayDaten>): Promise<void> {
        const alt = this.daten.get(id);
        if (alt) {
            this.daten.set(id, { ...alt, ...daten });
        }
        return Promise.resolve();
    }
    public entferne(id: string): Promise<void> {
        this.daten.delete(id);
        this.werte.delete(id);
        return Promise.resolve();
    }
    public schreibe(id: string, werte: Displaywerte): Promise<void> {
        this.werte.set(id, { ...this.werte.get(id), ...werte });
        return Promise.resolve();
    }
}

const ID = 'tab5-e30d86';
const GERAET: Geraet = { modell: 'tab5', firmware: '0.8.0', breite: 720, hoehe: 1280 };
const adapterId = neueAdapterId();
const identitaet = erzeugeIdentitaet('myzel-displays', adapterId);
const fp = fingerabdruck(identitaet.zertifikat);
const pruefer = adapterPruefer();

async function bis(bedingung: () => boolean, fristMs = 3000): Promise<void> {
    const ende = Date.now() + fristMs;
    while (!bedingung()) {
        if (Date.now() > ende) {
            throw new Error('Bedingung nicht erfüllt');
        }
        await new Promise(r => setTimeout(r, 10));
    }
}

// Jede Nachricht an das Display muss dessen Schema erfüllen
async function erhalte(g: Displaygeraet): Promise<Record<string, unknown>> {
    const n = (await g.naechste()) as Record<string, unknown>;
    expect(pruefer.pruefe(n), JSON.stringify(n)).to.deep.equal([]);
    return n;
}

describe('Ablauf mit einem Display über TLS', function () {
    this.timeout(10_000);
    let server: Server;
    let ablage: Speicherablage;
    let log: string[];
    let adresse: string;

    beforeEach(async () => {
        ablage = new Speicherablage();
        log = [];
        const protokoll: Protokoll = {
            debug: () => undefined,
            info: t => log.push(`info ${t}`),
            warn: t => log.push(`warn ${t}`),
            error: t => log.push(`error ${t}`),
        };
        server = starteServer({
            adapterId,
            identitaet,
            ablage,
            port: 0,
            log: protokoll,
            zustand: () => undefined,
            zeitzone: () => 'Europe/Berlin',
            grenzen: { ...GRENZEN, anmeldungenStoss: 50 },
        });
        await bis(() => server.heimnetz.port !== undefined);
        adresse = `127.0.0.1:${server.heimnetz.port}`;
    });

    afterEach(async () => {
        await server.beende();
    });

    async function koppele(id = ID): Promise<{ g: Displaygeraet; zugang: string }> {
        const { geheimnis } = server.kopplung.starte();
        const s = liesSchluessel(schluesselText({ adapterId, fingerabdruck: fp, geheimnis, adressen: [adresse] }));
        const g = await Displaygeraet.verbinde(s.adressen[0], s.fingerabdruck);
        g.sende({ t: 'koppeln', v: 1, geheimnis: s.geheimnis, display: id, geraet: GERAET, max: 16384 });
        const anfrage = await server.kopplung.warte(2000);
        expect(anfrage?.nachricht.display).to.equal(id);
        expect(await server.dienst.kopplungAnnehmen(anfrage!)).to.equal(id);
        const gekoppelt = await erhalte(g);
        expect(gekoppelt).to.include({ t: 'gekoppelt', display: id });
        expect(await erhalte(g)).to.include({ t: 'willkommen', v: 1, adapter: adapterId, zeitzone: 'Europe/Berlin' });
        return { g, zugang: gekoppelt.zugang as string };
    }

    const hallo = (zugang: string, id = ID, v = 1): object => ({
        t: 'hallo',
        v,
        display: id,
        zugang,
        geraet: GERAET,
        max: 16384,
    });

    it('koppelt über den Schlüssel und meldet sich danach mit dem Zugang an', async () => {
        const { g, zugang } = await koppele();
        expect(ablage.daten.get(ID)?.geraet).to.deep.equal(GERAET);
        expect(ablage.daten.get(ID)?.zugangHash)
            .to.match(/^[0-9a-f]{64}$/)
            .and.not.contain(zugang);
        await bis(() => ablage.werte.get(ID)?.online === true);
        expect(ablage.werte.get(ID)?.adresse).to.equal('127.0.0.1');
        g.schliesse();
        await bis(() => ablage.werte.get(ID)?.online === false);

        const neu = await Displaygeraet.verbinde(adresse, fp);
        neu.sende(hallo(zugang));
        expect(await erhalte(neu)).to.include({ t: 'willkommen', v: 1 });
        await bis(() => ablage.werte.get(ID)?.online === true);
        neu.schliesse();
    });

    it('übernimmt eine neue Firmware aus hallo', async () => {
        const { g, zugang } = await koppele();
        g.schliesse();
        const neu = await Displaygeraet.verbinde(adresse, fp);
        neu.sende({ ...hallo(zugang), geraet: { ...GERAET, firmware: '0.9.0' } });
        await erhalte(neu);
        expect(ablage.daten.get(ID)?.geraet.firmware).to.equal('0.9.0');
        neu.schliesse();
    });

    it('lehnt falschen Zugang und unbekannte Displays ab, ohne den Grund zu verraten', async () => {
        const { g } = await koppele();
        g.schliesse();
        for (const [id, zugang] of [
            [ID, 'A'.repeat(43)],
            ['tab5-000001', 'A'.repeat(43)],
        ]) {
            const d = await Displaygeraet.verbinde(adresse, fp);
            d.sende(hallo(zugang, id));
            expect(await erhalte(d)).to.deep.equal({ t: 'fehler', code: 'zugang' });
            expect((await d.geschlossen).code).to.equal(SCHLIESSCODE.zugang);
        }
        expect(log.join('\n'))
            .to.contain(`Zugang des Displays ${ID} falsch`)
            .and.contain('Display tab5-000001 unbekannt');
    });

    it('verbindet sich nicht mit einem fremden Zertifikat', async () => {
        const fremd = fingerabdruck(erzeugeIdentitaet('myzel-displays', neueAdapterId()).zertifikat);
        let fehler: Error | undefined;
        await Displaygeraet.verbinde(adresse, fremd).catch((e: Error) => (fehler = e));
        expect(fehler?.message).to.contain('Fingerabdruck passt nicht');
    });

    it('lehnt ein falsches Einmalgeheimnis ab', async () => {
        server.kopplung.starte();
        const g = await Displaygeraet.verbinde(adresse, fp);
        g.sende({ t: 'koppeln', v: 1, geheimnis: 'B'.repeat(22), display: ID, geraet: GERAET, max: 16384 });
        expect(await erhalte(g)).to.deep.equal({ t: 'fehler', code: 'zugang' });
        expect((await g.geschlossen).code).to.equal(SCHLIESSCODE.zugang);
        expect(ablage.daten.size).to.equal(0);
    });

    it('nennt bei unbekannter Protokollversion die unterstützten', async () => {
        const g = await Displaygeraet.verbinde(adresse, fp);
        g.sende(hallo('A'.repeat(43), ID, 2));
        expect(await erhalte(g)).to.deep.equal({ t: 'fehler', code: 'version', unterstuetzt: [1] });
        expect((await g.geschlossen).code).to.equal(SCHLIESSCODE.version);
    });

    it('ersetzt eine bestehende Verbindung desselben Displays', async () => {
        const { g, zugang } = await koppele();
        const zweite = await Displaygeraet.verbinde(adresse, fp);
        zweite.sende(hallo(zugang));
        await erhalte(zweite);
        expect((await g.geschlossen).code).to.equal(SCHLIESSCODE.ersetzt);
        expect(ablage.werte.get(ID)?.online).to.equal(true);
        zweite.schliesse();
    });

    it('trennt beim Entfernen, danach gilt der Zugang nicht mehr', async () => {
        const { g, zugang } = await koppele();
        await server.dienst.entferne(ID);
        expect((await g.geschlossen).code).to.equal(SCHLIESSCODE.entfernt);
        expect(ablage.daten.has(ID)).to.equal(false);
        const neu = await Displaygeraet.verbinde(adresse, fp);
        neu.sende(hallo(zugang));
        expect(await erhalte(neu)).to.deep.equal({ t: 'fehler', code: 'zugang' });
    });

    it('trennt, wenn das Objekt von Hand gelöscht wird, und behält die Kopplung bei beschädigtem', async () => {
        const { g, zugang } = await koppele();
        ablage.kaputt.add(ID);
        await server.dienst.objektGeaendert(ID);
        expect((await g.geschlossen).code).to.equal(SCHLIESSCODE.intern);
        ablage.kaputt.delete(ID);
        const neu = await Displaygeraet.verbinde(adresse, fp);
        neu.sende(hallo(zugang));
        await erhalte(neu);
        ablage.daten.delete(ID);
        await server.dienst.objektGeaendert(ID);
        expect((await neu.geschlossen).code).to.equal(SCHLIESSCODE.entfernt);
    });

    it('beantwortet Nachrichten nach der Anmeldung in Version 1 als ungültig und trennt nach dreien', async () => {
        const { g } = await koppele();
        for (let i = 0; i < GRENZEN.ungueltigeNachrichten; i++) {
            g.sende({ t: 'messwert' });
            expect(await erhalte(g)).to.include({ t: 'fehler', code: 'ungueltig' });
        }
        expect((await g.geschlossen).code).to.equal(SCHLIESSCODE.ungueltig);
    });

    it('ersetzt eine Kopplung, wenn dasselbe Display neu gekoppelt wird', async () => {
        const erste = await koppele();
        const zweite = await koppele();
        expect((await erste.g.geschlossen).code).to.equal(SCHLIESSCODE.ersetzt);
        expect(zweite.zugang).to.not.equal(erste.zugang);
        expect(log.join('\n')).to.contain('bisherige Kopplung ersetzt');
        zweite.g.schliesse();
        const alt = await Displaygeraet.verbinde(adresse, fp);
        alt.sende(hallo(erste.zugang));
        expect(await erhalte(alt)).to.deep.equal({ t: 'fehler', code: 'zugang' });
    });
});

describe('Kopplung mit Code', function () {
    this.timeout(10_000);
    let server: Server;
    let ablage: Speicherablage;
    let adresse: string;

    beforeEach(async () => {
        ablage = new Speicherablage();
        server = starteServer({
            adapterId,
            identitaet,
            ablage,
            port: 0,
            log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
            zustand: () => undefined,
            zeitzone: () => 'Europe/Berlin',
            grenzen: { ...GRENZEN, anmeldungenStoss: 50 },
        });
        await bis(() => server.heimnetz.port !== undefined);
        adresse = `127.0.0.1:${server.heimnetz.port}`;
    });

    afterEach(async () => {
        await server.beende();
    });

    // Wie die Firmware: Zusage, Zahl des Adapters, Aufdecken, Code aus dem gesehenen Fingerabdruck
    async function frage(id = ID): Promise<{ g: Displaygeraet; code: string }> {
        const g = await Displaygeraet.verbinde(adresse, undefined);
        const nDisplay = randomBytes(16);
        const zusage = createHash('sha256').update(nDisplay).digest('base64url');
        g.sende({ t: 'anfrage', v: 1, display: id, geraet: GERAET, max: 16384, zusage });
        const kopplung = await erhalte(g);
        expect(kopplung).to.include({ t: 'kopplung', adapter: adapterId });
        g.sende({ t: 'aufdecken', n: nDisplay.toString('base64url') });
        const code = kopplungscode(
            Buffer.from(g.gesehen, 'base64url'),
            Buffer.from(kopplung.n as string, 'base64url'),
            nDisplay,
            id,
        );
        await bis(() => server.codekopplung.wartende().some(a => a.nachricht.display === id));
        return { g, code };
    }

    it('koppelt mit dem Code vom Display und meldet sich danach mit dem Zugang an', async () => {
        const { g, code } = await frage();
        expect(code).to.match(/^\d{6}$/);
        const e = server.codekopplung.pruefe(ID, `${code.slice(0, 3)} ${code.slice(3)}`);
        if (e.art !== 'ok') {
            throw new Error(`Code nicht angenommen: ${e.art}`);
        }
        expect(await server.dienst.koppleMitCode(e.anfrage)).to.equal(ID);
        const gekoppelt = await erhalte(g);
        expect(gekoppelt).to.include({ t: 'gekoppelt', display: ID });
        expect(await erhalte(g)).to.include({ t: 'willkommen', adapter: adapterId });
        expect(server.codekopplung.wartende()).to.have.length(0);
        g.schliesse();
        const neu = await Displaygeraet.verbinde(adresse, g.gesehen);
        neu.sende({ t: 'hallo', v: 1, display: ID, zugang: gekoppelt.zugang, geraet: GERAET, max: 16384 });
        expect(await erhalte(neu)).to.include({ t: 'willkommen' });
        neu.schliesse();
    });

    it('lehnt nach drei falschen Codes ab', async () => {
        const { g, code } = await frage();
        const falsch = String((Number(code) + 1) % 1_000_000).padStart(6, '0');
        expect(server.codekopplung.pruefe(ID, falsch)).to.deep.equal({ art: 'falsch', uebrig: 2 });
        expect(server.codekopplung.pruefe(ID, 'abc')).to.deep.equal({ art: 'falsch', uebrig: 1 });
        expect(server.codekopplung.pruefe(ID, falsch)).to.deep.equal({ art: 'falsch', uebrig: 0 });
        expect(await erhalte(g)).to.deep.equal({ t: 'fehler', code: 'abgelehnt' });
        expect((await g.geschlossen).code).to.equal(SCHLIESSCODE.abgelehnt);
        expect(server.codekopplung.pruefe(ID, code).art).to.equal('fehlt');
        expect(ablage.daten.size).to.equal(0);
    });

    it('weist eine Zahl ab, die nicht zur Zusage passt', async () => {
        const g = await Displaygeraet.verbinde(adresse, undefined);
        const zusage = createHash('sha256').update(randomBytes(16)).digest('base64url');
        g.sende({ t: 'anfrage', v: 1, display: ID, geraet: GERAET, max: 16384, zusage });
        await erhalte(g);
        g.sende({ t: 'aufdecken', n: randomBytes(16).toString('base64url') });
        expect(await erhalte(g)).to.include({ t: 'fehler', code: 'ungueltig' });
        expect(server.codekopplung.wartende()).to.have.length(0);
    });

    it('ersetzt eine wartende Anfrage desselben Displays und vergisst getrennte', async () => {
        const erste = await frage();
        const zweite = await frage();
        expect((await erste.g.geschlossen).code).to.equal(SCHLIESSCODE.ersetzt);
        expect(server.codekopplung.pruefe(ID, erste.code).art).to.not.equal('ok');
        zweite.g.schliesse();
        await bis(() => server.codekopplung.wartende().length === 0);
    });

    it('ein Mitleser mit eigenem Zertifikat sieht einen anderen Code', () => {
        const nA = randomBytes(16);
        const nD = randomBytes(16);
        const echt = kopplungscode(Buffer.from(fp, 'base64url'), nA, nD, ID);
        const fremd = kopplungscode(randomBytes(32), nA, nD, ID);
        expect(fremd).to.not.equal(echt);
    });
});

describe('Kopplungsschlüssel', () => {
    const geheimnis = 'C'.repeat(22);
    const gueltig = schluesselText({ adapterId, fingerabdruck: fp, geheimnis, adressen: ['127.0.0.1:8096'] });

    it('liest, was der Admin anzeigt', () => {
        expect(liesSchluessel(gueltig)).to.deep.equal({
            adapterId,
            fingerabdruck: fp,
            geheimnis,
            adressen: ['127.0.0.1:8096'],
        });
    });

    for (const [fall, text] of [
        ['fremdes Schema', gueltig.replace('myzeldisplay:', 'myzelapp:')],
        ['anderes Format', gueltig.replace('v=1', 'v=2')],
        ['ohne Adresse', gueltig.replace(/&h=[^&]*/, '')],
        ['doppeltes Geheimnis', `${gueltig}&g=${geheimnis}`],
        ['unbekanntes Feld', `${gueltig}&x=1`],
        ['kaputt', 'Hallo'],
    ]) {
        it(`lehnt ab: ${fall}`, () => {
            expect(() => liesSchluessel(text)).to.throw();
        });
    }
});
