import { expect } from 'chai';
import { adapterPruefer, displayPruefer } from '../displays/dienst';
import { einstellungenAus, nachts } from './einstellungen';
import { type Plan, raumVon } from './grundriss';
import { Sprechen } from './sprechen';
import type { SprechenVomDisplay } from './typen';

const PAKET = 'A'.repeat(1072);
// einmal übersetzen, das dauert
const vomAdapter = adapterPruefer();
const vomDisplay = displayPruefer();

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function aufbau(z = { gesperrt: false }, fristen = {}) {
    const gesendet: [string, Record<string, unknown>][] = [];
    const s = new Sprechen({
        log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
        displays: () => Promise.resolve(['a', 'b', 'c'].map(x => ({ id: `tab5-${x}00000`, name: x.toUpperCase() }))),
        sende: (id, n) => {
            expect(vomAdapter.pruefe(n)).to.deep.equal([]);
            gesendet.push([id[5], n as Record<string, unknown>]);
            return true;
        },
        gesperrt: () => z.gesperrt,
        laut: () => 70,
        raum: name => (name === 'A' ? 'r0' : undefined),
        ...fristen,
    });
    const von = (id: string, n: SprechenVomDisplay): void => {
        expect(vomDisplay.pruefe(n)).to.deep.equal([]);
        s.nachricht(`tab5-${id}00000`, n);
    };
    const staende = (): string[] => gesendet.splice(0).map(([id, n]) => `${id}:${String(n.stand ?? n.t)}`);
    return { s, von, gesendet, staende };
}
const tab5 = (firmware: string): { modell: string; firmware: string } => ({ modell: 'tab5', firmware });
const warte = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));

describe('Sprechen', () => {
    it('reicht den Ton an alle anderen Displays weiter', async () => {
        const { s, von, gesendet, staende } = aufbau();
        for (const x of ['a', 'b', 'c']) {
            await s.angemeldet(`tab5-${x}00000`, tab5(x === 'c' ? '0.15.0' : '0.16.0'));
        }
        const bereit = gesendet.at(-1)![1];
        expect((bereit.displays as { da: boolean }[]).map(d => d.da)).to.deep.equal([true, true, false]);
        staende();
        von('a', { t: 'sprechStart', n: 1 });
        von('a', { t: 'sprechTon', n: 1, i: 0, d: PAKET });
        von('b', { t: 'sprechTon', n: 1, i: 0, d: PAKET }); // spricht nicht
        von('a', { t: 'sprechEnde', n: 1 });
        von('a', { t: 'sprechTon', n: 1, i: 1, d: PAKET }); // zu spät
        expect(staende()).to.deep.equal(['b:start', 'a:frei', 'b:sprechTon', 'b:ende']);
    });

    it('lässt ein Sprechgerät mit eigener Versionszählung mitsprechen', async () => {
        const { s, von, staende } = aufbau();
        await s.angemeldet('tab5-a00000', tab5('0.16.0'));
        await s.angemeldet('tab5-b00000', { modell: 'echo', firmware: '0.1.0' });
        staende();
        von('b', { t: 'sprechStart', n: 1 });
        expect(staende()).to.deep.equal(['a:start', 'b:frei']);
    });

    it('kennt den Raum eines Displays und die Nacht', async () => {
        const { s, gesendet } = aufbau();
        await s.angemeldet('tab5-a00000', tab5('0.16.0'));
        const displays = gesendet.at(-1)![1].displays as { raum?: string }[];
        expect(displays.map(d => d.raum)).to.deep.equal(['r0', undefined, undefined]);
        const r = (id: string, name: string): Plan['raeume'][0] => ({ id, name, umriss: [], mitte: [0, 0] });
        const plan = {
            breite: 1,
            hoehe: 1,
            aussen: [],
            tueren: [],
            fenster: [],
            raeume: [r('bf', 'Badflur'), r('b', 'Bad')],
        };
        expect(raumVon(plan, 'bad')).to.equal('r1');
        expect(raumVon(plan, 'Küche')).to.equal(undefined);
        expect(raumVon(undefined, 'Bad')).to.equal(undefined);
        const a = einstellungenAus({}).anzeige;
        const um = (h: number, m = 0): Date => new Date(2027, 0, 4, h, m); // ein Montag
        const ohne = { ...a, zeitplan: false };
        expect([um(6, 59), um(7), um(21, 59), um(22)].map(t => nachts(ohne, t))).to.deep.equal([
            true,
            false,
            false,
            true,
        ]);
        const mit = { ...a, zeitplan: true, werktagVon: '06:00', werktagBis: '23:30' };
        expect([um(5, 59), um(6), um(23), um(23, 30)].map(t => nachts(mit, t))).to.deep.equal([
            true,
            false,
            false,
            true,
        ]);
    });

    it('lässt nur einen sprechen, gewählte Ziele und keine gesperrten Displays', async () => {
        const z = { gesperrt: false };
        const { s, von, gesendet, staende } = aufbau(z);
        for (const x of ['a', 'b', 'c']) {
            await s.angemeldet(`tab5-${x}00000`, tab5('0.16.0'));
        }
        staende();
        von('a', { t: 'sprechStart', n: 1, an: ['tab5-c00000'] });
        von('b', { t: 'sprechStart', n: 7 });
        expect(gesendet.at(-1)![1].text).to.equal('Es spricht gerade A');
        expect(staende()).to.deep.equal(['c:start', 'a:frei', 'b:besetzt']);
        await s.getrennt('tab5-c00000'); // letzter Zuhörer weg
        expect(staende().slice(0, 1)).to.deep.equal(['a:ende']);
        von('b', { t: 'sprechStart', n: 8, an: ['tab5-c00000'] });
        expect(staende()).to.deep.equal(['b:besetzt']);
        z.gesperrt = true;
        von('b', { t: 'sprechStart', n: 9 });
        expect(staende()).to.deep.equal(['b:besetzt']);
    });

    it('beendet ohne Ton, nach der Höchstdauer und wenn der Sprecher verschwindet', async () => {
        const { s, von, staende } = aufbau(undefined, { stilleMs: 40, hoechstMs: 90 });
        await s.angemeldet('tab5-a00000', tab5('0.16.0'));
        await s.angemeldet('tab5-b00000', tab5('0.16.0'));
        staende();
        von('a', { t: 'sprechStart', n: 1 });
        await warte(60);
        expect(staende()).to.deep.equal(['b:start', 'a:frei', 'b:ende', 'a:ende']);
        von('a', { t: 'sprechStart', n: 2 });
        for (let i = 0; i < 8; i++) {
            von('a', { t: 'sprechTon', n: 2, i, d: PAKET });
            await warte(15);
        }
        const mitTon = staende();
        expect(mitTon.slice(-2)).to.deep.equal(['b:ende', 'a:ende']);
        expect(mitTon.length).to.be.greaterThan(6);
        von('a', { t: 'sprechStart', n: 3 });
        staende();
        await s.getrennt('tab5-a00000');
        expect(staende()[0]).to.equal('b:ende');
    });
});
