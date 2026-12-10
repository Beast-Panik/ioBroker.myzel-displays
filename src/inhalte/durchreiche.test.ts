import { expect } from 'chai';
import { adapterPruefer, displayPruefer } from '../displays/dienst';
import { b64urlLaenge, Durchreiche, instanzen, namensanfaenge } from './durchreiche';
import { type Anzeigeeinstellungen, vorgabe } from './einstellungen';
import type { Befehl, VomDisplay } from './typen';

const pruefer = adapterPruefer();
const DISPLAY = 'tab5-e30d86';
const NEEDALABEL = 'system.adapter.needalabel.0';

const still = { debug: (): void => {}, info: (): void => {}, warn: (): void => {}, error: (): void => {} };
const naechsterSchritt = (): Promise<void> => new Promise(r => setImmediate(r));

interface Aufbau {
    d: Durchreiche;
    befehle: Omit<Befehl, 't' | 'n'>[];
    gemeldet: { instanz: string; befehl: string; nachricht: object }[];
    vomDisplay: (n: VomDisplay) => void;
    quittung: (q: { ok: boolean; text?: string }) => void;
}

function aufbau(einstellung: Partial<Anzeigeeinstellungen> = { ble: true, bleDurchreiche: true }): Aufbau {
    const anzeige = { ...vorgabe().anzeige, ...einstellung };
    const befehle: Omit<Befehl, 't' | 'n'>[] = [];
    const gemeldet: { instanz: string; befehl: string; nachricht: object }[] = [];
    let quittung: { ok: boolean; text?: string } = { ok: true };
    const d = new Durchreiche({
        befehl: (_id, b) => {
            befehle.push(b);
            expect(pruefer.pruefe({ t: 'befehl', n: 1, ...b })).to.deep.equal([]);
            return Promise.resolve(quittung);
        },
        anzeige: id => (id === DISPLAY ? anzeige : undefined),
        verbunden: () => [DISPLAY],
        melde: (instanz, befehl, nachricht) => gemeldet.push({ instanz, befehl, nachricht }),
        freigaben: () => ({ instanzen: ['needalabel.0'], namen: ['S1-', 'B1-'] }),
        log: still,
        fristen: { sucheZusatzMs: 50, verbindenMs: 50, sendenMs: 50 },
    });
    const vomDisplay = (n: VomDisplay): void => {
        expect(displayPruefer().pruefe(n)).to.deep.equal([]);
        d.nachricht(DISPLAY, n);
    };
    return {
        d,
        befehle,
        gemeldet,
        vomDisplay,
        quittung: q => {
            quittung = q;
        },
    };
}

// sucht und verbindet; gibt den Kanal zurück
async function verbunden(a: Aufbau): Promise<number> {
    const suche = a.d.anfrage(NEEDALABEL, 'bleGeraete', { display: DISPLAY, sek: 3 });
    await naechsterSchritt();
    expect(a.befehle.at(-1)).to.deep.equal({ bleGeraete: { namen: ['S1-', 'B1-'], sek: 3 } });
    a.vomDisplay({ t: 'bleGeraete', geraete: [{ name: 'S1-TEST', rssi: -60 }] });
    expect(await suche).to.deep.equal({ ok: true, geraete: [{ name: 'S1-TEST', rssi: -60 }] });
    const v = a.d.anfrage(NEEDALABEL, 'bleVerbinden', {
        display: DISPLAY,
        name: 'S1-TEST',
        dienst: '49535343-fe7d-4ae5-8fa9-9fafd205e455',
        schreiben: '49535343-8841-43f4-a8d4-ecbe34729bb3',
        melden: '49535343-1e4d-4bd9-ba61-23c647249616',
        abstand_ms: 10,
    });
    await naechsterSchritt();
    const b = a.befehle.at(-1)?.bleVerbinden;
    expect(b).to.include({ name: 'S1-TEST', schreiben: '49535343-8841-43f4-a8d4-ecbe34729bb3', abstand_ms: 10 });
    a.vomDisplay({
        t: 'bleVerbunden',
        kanal: b!.kanal,
        ok: true,
        text: 'verbunden',
        mtu: 244,
        dienst: '49535343-fe7d-4ae5-8fa9-9fafd205e455',
        schreiben: '49535343-8841-43f4-a8d4-ecbe34729bb3',
        melden: '49535343-1e4d-4bd9-ba61-23c647249616',
        meldungenAn: true,
    });
    const r = await v;
    expect(r).to.deep.include({ ok: true, kanal: b!.kanal, mtu: 244, meldungenAn: true });
    await naechsterSchritt();
    return b!.kanal;
}

describe('Bluetooth-Durchreiche', () => {
    it('liest Freigaben aus den Einstellungen', () => {
        expect(namensanfaenge(' S1-, B1- ,,; ')).to.deep.equal(['S1-', 'B1-']);
        expect(namensanfaenge('a,b,c,d,e')).to.have.length(4);
        expect(instanzen('needalabel.0, system.adapter.needalabel.1 kaputt')).to.deep.equal([
            'needalabel.0',
            'needalabel.1',
        ]);
        expect(b64urlLaenge('3QABAQAAfd0')).to.equal(8);
        expect(b64urlLaenge('AQ==')).to.equal(-1);
        expect(b64urlLaenge('A')).to.equal(-1);
    });

    it('lehnt nicht freigegebene Instanzen, ausgeschaltete Displays und fremde Namen ab', async () => {
        const a = aufbau();
        expect(await a.d.anfrage('system.adapter.fremd.0', 'bleGeraete', { display: DISPLAY })).to.deep.include({
            ok: false,
        });
        expect(await aufbau({ ble: true }).d.anfrage(NEEDALABEL, 'bleGeraete', { display: DISPLAY })).to.deep.equal({
            ok: false,
            text: 'Bluetooth-Durchreiche ist an diesem Display aus',
        });
        expect(await a.d.anfrage(NEEDALABEL, 'bleGeraete', { display: 'fremd-000000' })).to.deep.equal({
            ok: false,
            text: 'Display nicht verbunden',
        });
        expect(await a.d.anfrage(NEEDALABEL, 'bleVerbinden', { display: DISPLAY, name: 'HANDY-1' })).to.deep.equal({
            ok: false,
            text: 'Namensanfang nicht freigegeben',
        });
        expect(await a.d.anfrage(NEEDALABEL, 'bleVerbinden', { display: DISPLAY, name: 'S1-TEST' })).to.deep.equal({
            ok: false,
            text: 'Gerät nicht kürzlich gefunden, bitte neu suchen',
        });
        expect(a.befehle).to.deep.equal([]);
        expect(
            pruefer.pruefe({ t: 'befehl', n: 1, bleVerbinden: { kanal: 1, name: 'B1-1', abstand_ms: 51 } }),
        ).to.not.deep.equal([]);
        expect(await a.d.anfrage(NEEDALABEL, 'bleDisplays', {})).to.deep.equal({ ok: true, displays: [DISPLAY] });
    });

    it('sucht, verbindet, sendet, reicht Meldungen weiter und trennt', async () => {
        const a = aufbau();
        const kanal = await verbunden(a);
        // eine Sendung zur Zeit
        const s = a.d.anfrage(NEEDALABEL, 'bleSenden', { kanal, daten: '3QABAQAAfd0' });
        await naechsterSchritt();
        expect(a.befehle.at(-1)).to.deep.equal({ bleSenden: { kanal, nr: 1, daten: '3QABAQAAfd0' } });
        expect(await a.d.anfrage(NEEDALABEL, 'bleSenden', { kanal, daten: '3QABAQAAfd0' })).to.deep.equal({
            ok: false,
            text: 'Vorige Sendung läuft noch',
        });
        // nur die Instanz, die verbunden hat
        expect(
            await a.d.anfrage('system.adapter.needalabel.1', 'bleSenden', { kanal, daten: '3QABAQAAfd0' }),
        ).to.deep.include({ ok: false });
        a.vomDisplay({ t: 'bleEmpfang', kanal, daten: ['3QABgQABAFDd'] });
        a.vomDisplay({ t: 'bleGesendet', kanal, nr: 1, ok: true, text: 'angenommen', bytes: 8 });
        expect(await s).to.deep.equal({ ok: true, text: 'angenommen', bytes: 8 });
        expect(a.gemeldet).to.deep.equal([
            { instanz: 'needalabel.0', befehl: 'bleEmpfang', nachricht: { kanal, daten: ['3QABgQABAFDd'] } },
        ]);
        // zu groß oder kein base64url
        expect(await a.d.anfrage(NEEDALABEL, 'bleSenden', { kanal, daten: 'A'.repeat(5464) })).to.deep.include({
            ok: false,
        });
        expect(await a.d.anfrage(NEEDALABEL, 'bleSenden', { kanal, daten: 'AQ==' })).to.deep.include({ ok: false });
        // eine Verbindung je Display
        expect(await a.d.anfrage(NEEDALABEL, 'bleVerbinden', { display: DISPLAY, name: 'S1-TEST' })).to.deep.equal({
            ok: false,
            text: 'An diesem Display besteht schon eine Verbindung',
        });
        expect(await a.d.anfrage(NEEDALABEL, 'bleTrennen', { kanal })).to.deep.equal({ ok: true });
        expect(a.befehle.at(-1)).to.deep.equal({ bleTrennen: { kanal } });
        a.vomDisplay({ t: 'bleGetrennt', kanal, grund: 'auf Wunsch', bytes: 8 });
        expect(a.gemeldet.at(-1)).to.deep.equal({
            instanz: 'needalabel.0',
            befehl: 'bleGetrennt',
            nachricht: { kanal, grund: 'auf Wunsch', bytes: 8 },
        });
        expect(await a.d.anfrage(NEEDALABEL, 'bleSenden', { kanal, daten: '3QABAQAAfd0' })).to.deep.equal({
            ok: false,
            text: 'Kanal unbekannt',
        });
    });

    it('räumt auf, wenn das Display wegfällt, und trennt nach einer Sendung ohne Antwort', async () => {
        const a = aufbau();
        let kanal = await verbunden(a);
        const s = a.d.anfrage(NEEDALABEL, 'bleSenden', { kanal, daten: '3QABAQAAfd0' });
        await naechsterSchritt();
        a.d.displayGetrennt(DISPLAY);
        expect(await s).to.deep.equal({ ok: false, text: 'getrennt: Display getrennt' });
        expect(a.gemeldet.at(-1)).to.deep.equal({
            instanz: 'needalabel.0',
            befehl: 'bleGetrennt',
            nachricht: { kanal, grund: 'Display getrennt' },
        });
        // nach dem Wegfall gilt die alte Suche nicht mehr
        expect(await a.d.anfrage(NEEDALABEL, 'bleVerbinden', { display: DISPLAY, name: 'S1-TEST' })).to.deep.include({
            text: 'Gerät nicht kürzlich gefunden, bitte neu suchen',
        });
        kanal = await verbunden(a);
        expect(await a.d.anfrage(NEEDALABEL, 'bleSenden', { kanal, daten: '3QABAQAAfd0' })).to.deep.equal({
            ok: false,
            text: 'keine Antwort',
        });
        expect(a.befehle.at(-1)).to.deep.equal({ bleTrennen: { kanal } });
        a.d.beende();
    });

    it('gibt Ablehnungen des Displays weiter', async () => {
        const a = aufbau();
        a.quittung({ ok: false, text: 'Bluetooth ist belegt' });
        expect(await a.d.anfrage(NEEDALABEL, 'bleGeraete', { display: DISPLAY })).to.deep.equal({
            ok: false,
            text: 'Bluetooth ist belegt',
        });
    });

    it('meldet frühe Meldungen erst nach der Antwort auf bleVerbinden, in derselben Reihenfolge', async () => {
        const a = aufbau();
        const suche = a.d.anfrage(NEEDALABEL, 'bleGeraete', { display: DISPLAY });
        await naechsterSchritt();
        a.vomDisplay({ t: 'bleGeraete', geraete: [{ name: 'B1-TEST', rssi: -50 }] });
        await suche;
        const v = a.d.anfrage(NEEDALABEL, 'bleVerbinden', { display: DISPLAY, name: 'B1-TEST' });
        await naechsterSchritt();
        const kanal = a.befehle.at(-1)!.bleVerbinden!.kanal;
        // „verbunden“, Meldung und Trennung in einem Paket
        a.vomDisplay({ t: 'bleVerbunden', kanal, ok: true, text: 'verbunden', mtu: 23 });
        a.vomDisplay({ t: 'bleEmpfang', kanal, daten: ['AQ'] });
        a.vomDisplay({ t: 'bleGetrennt', kanal, grund: 'Gerät hat getrennt', bytes: 0 });
        expect(await v).to.deep.include({ ok: true, kanal });
        expect(a.gemeldet).to.deep.equal([]);
        await naechsterSchritt();
        expect(a.gemeldet.map(g => g.befehl)).to.deep.equal(['bleEmpfang', 'bleGetrennt']);
    });

    it('gibt einen Fehler der Suche weiter', async () => {
        const a = aufbau();
        const suche = a.d.anfrage(NEEDALABEL, 'bleGeraete', { display: DISPLAY });
        await naechsterSchritt();
        a.vomDisplay({ t: 'bleGeraete', text: 'Suche startet nicht', geraete: [] });
        expect(await suche).to.deep.equal({ ok: false, text: 'Suche startet nicht' });
    });

    it('Schema: Nachrichten des Displays ohne Adressen', () => {
        const p = displayPruefer();
        expect(
            p.pruefe({ t: 'bleGeraete', geraete: [{ name: 'S1-TEST', rssi: -60, mac: 'aabbccddeeff' }] }),
        ).to.not.deep.equal([]);
        expect(p.pruefe({ t: 'bleEmpfang', kanal: 1, daten: [] })).to.not.deep.equal([]);
        expect(p.pruefe({ t: 'bleGetrennt', kanal: 0, grund: 'x', bytes: 0 })).to.not.deep.equal([]);
        expect(
            pruefer.pruefe({ t: 'befehl', n: 1, bleSenden: { kanal: 1, nr: 1, daten: 'A'.repeat(5463) } }),
        ).to.not.deep.equal([]);
        expect(pruefer.pruefe({ t: 'befehl', n: 1, bleGeraete: { namen: [] } })).to.not.deep.equal([]);
    });
});
