import { expect } from 'chai';
import { createHash } from 'node:crypto';
import { adapterPruefer, displayPruefer } from '../displays/dienst';
import { Sperre, type Sperrstand, sperrstandAus } from './sperre';

interface An {
    t: string;
    an: boolean;
    nr: number;
    salz: string;
    hash: string;
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function aufbau(code = '4711', gespeichert: unknown = {}, verbunden = ['a', 'b']) {
    const gesendet: [string, An][] = [];
    const punkte: Record<string, [boolean, boolean]> = {};
    const ereignisse: string[] = [];
    const warnungen: string[] = [];
    const z = { stand: gespeichert, alle: undefined as boolean | undefined, displays: ['a', 'b'], verbunden };
    const s = new Sperre({
        code,
        log: { debug: () => undefined, info: () => undefined, warn: t => warnungen.push(t), error: () => undefined },
        lade: () => Promise.resolve(z.stand),
        speichere: (st: Sperrstand) => {
            z.stand = JSON.parse(JSON.stringify(st)) as unknown;
            return Promise.resolve();
        },
        displays: () => Promise.resolve(z.displays),
        sende: (id, n) => {
            if (!z.verbunden.includes(id)) {
                return false;
            }
            expect(adapterPruefer().pruefe(n)).to.deep.equal([]);
            gesendet.push([id, n as An]);
            return true;
        },
        zeige: (id, g, b) => (punkte[id] = [g, b]),
        zeigeAlle: g => (z.alle = g),
        ereignis: (id, e) => ereignisse.push(`${id}:${e}`),
        antwortMs: 5,
    });
    return { s, z, gesendet, punkte, ereignisse, warnungen };
}

describe('Sperrmodus', () => {
    it('sperrt alle Displays und schickt den Code nur als Hash', async () => {
        const { s, z, gesendet, punkte } = aufbau();
        await s.starte();
        await s.schalte(true);
        expect(gesendet.map(g => g[0])).to.deep.equal(['a', 'b']);
        const n = gesendet[0][1];
        expect(n.hash).to.equal(createHash('sha256').update(`${n.salz}4711`).digest('hex'));
        expect(JSON.stringify(n)).not.to.contain('"4711"');
        expect(z.alle).to.equal(true);
        expect(punkte.a).to.deep.equal([true, false]);
        await s.nachricht('a', { t: 'sperre', stand: 'gesperrt', nr: n.nr });
        expect(punkte.a).to.deep.equal([true, true]);
        s.beende();
    });

    it('hebt mit dem Code an einem Display alle Sperren auf', async () => {
        const { s, z, gesendet, punkte, ereignisse } = aufbau();
        await s.starte();
        await s.schalte(true);
        const nr = gesendet[0][1].nr;
        gesendet.length = 0;
        await s.nachricht('a', { t: 'sperre', stand: 'entsperrt', nr });
        expect(gesendet).to.deep.equal([['b', { t: 'sperre', an: false }]]);
        expect(z.alle).to.equal(false);
        expect(z.stand).to.deep.equal({ nr: 0 });
        expect(punkte.a).to.deep.equal([false, true]);
        await s.nachricht('b', { t: 'sperre', stand: 'aus', nr: 0 });
        expect(punkte.b).to.deep.equal([false, true]);
        expect(ereignisse).to.deep.equal(['a:entsperrt']);
        s.beende();
    });

    it('eine alte Nummer hebt keine neue Sperre auf', async () => {
        const { s, gesendet } = aufbau();
        await s.starte();
        await s.schalte(true);
        const alt = gesendet[0][1].nr;
        await s.schalte(false);
        await s.schalte(true);
        await s.nachricht('a', { t: 'sperre', stand: 'entsperrt', nr: alt });
        expect(s.gesperrt).to.equal(true);
        s.beende();
    });

    it('sperrt nicht ohne gültigen Code', async () => {
        for (const code of ['', '123', '12345', 'abcd']) {
            const { s, z, gesendet, punkte, warnungen } = aufbau(code);
            await s.starte();
            await s.schalte(true);
            expect(gesendet).to.deep.equal([]);
            expect(z.alle).to.equal(false);
            expect(punkte.a[0]).to.equal(false);
            expect(warnungen).to.have.length(1);
        }
    });

    it('übersteht einen Neustart, auch für neu gekoppelte Displays; ohne Code wird aufgehoben', async () => {
        const eins = aufbau('4711', { nr: 5 });
        await eins.s.starte();
        expect(eins.z.alle).to.equal(true);
        await eins.s.angemeldet('b');
        expect(eins.gesendet[0][1].nr).to.equal(5);
        eins.s.beende();
        const zwei = aufbau('', { nr: 5 });
        await zwei.s.starte();
        expect(zwei.s.gesperrt).to.equal(false);
        expect(zwei.z.stand).to.deep.equal({ nr: 0 });
    });

    it('nicht verbundene Displays bekommen den Stand bei der Anmeldung', async () => {
        const { s, z, gesendet, punkte, warnungen } = aufbau('4711', {}, []);
        await s.starte();
        await s.schalte(true);
        expect(gesendet).to.deep.equal([]);
        expect(punkte.a).to.deep.equal([true, false]);
        z.verbunden = ['a'];
        await s.angemeldet('a');
        expect(gesendet[0][1].an).to.equal(true);
        await new Promise(r => setTimeout(r, 20)); // alte Firmware antwortet nicht
        expect(warnungen[0]).to.contain('0.12.0');
        s.beende();
    });

    it('meldet Fehlversuche, ohne aufzuheben', async () => {
        const { s, ereignisse } = aufbau('4711', { nr: 7 });
        await s.starte();
        await s.nachricht('a', { t: 'sperre', stand: 'fehlversuche', nr: 7 });
        expect(ereignisse).to.deep.equal(['a:fehlversuche']);
        expect(s.gesperrt).to.equal(true);
    });

    it('liest nur brauchbare gespeicherte Stände und prüft Nachrichten des Displays', () => {
        for (const roh of [null, {}, { nr: 'x' }, { nr: -1 }, { nr: 1.5 }]) {
            expect(sperrstandAus(roh)).to.deep.equal({ nr: 0 });
        }
        expect(sperrstandAus({ nr: 3 })).to.deep.equal({ nr: 3 });
        const p = displayPruefer();
        expect(p.pruefe({ t: 'sperre', stand: 'aus', nr: 0 })).to.deep.equal([]);
        expect(p.pruefe({ t: 'sperre', stand: 'entsperrt', nr: 5, code: '4711' })).not.to.deep.equal([]);
    });
});
