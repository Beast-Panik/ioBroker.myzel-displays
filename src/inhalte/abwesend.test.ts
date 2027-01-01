import { expect } from 'chai';
import displayAnAdapter from '../../protokoll/v1/display-an-adapter.schema.json';
import { adapterPruefer, displayPruefer, NACH_ANMELDUNG } from '../displays/dienst';
import { Abwesend } from './abwesend';
import type { AbwesendVomDisplay } from './typen';

const vomAdapter = adapterPruefer();
const vomDisplay = displayPruefer();
const A = 'tab5-a00000';
const B = 'tab5-b00000';
// gehen vor der Anmeldung eigene Wege
const ANMELDUNG = ['anfrage', 'aufdecken', 'hallo', 'koppeln'];
const START = 1_800_000_000_000;

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function aufbau(code = '4711', antwortMs = 1000) {
    const z = { jetzt: START, gesperrt: false, knopf: true, folgt: true };
    const geschrieben: boolean[] = [];
    const gesendet: [string, Record<string, unknown>][] = [];
    const a = new Abwesend({
        log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
        code,
        gesperrt: () => z.gesperrt,
        knopf: () => z.knopf,
        sende: (id, n) => {
            expect(vomAdapter.pruefe(n)).to.deep.equal([]);
            gesendet.push([id, n as Record<string, unknown>]);
            return true;
        },
        // Nachbau von myzel-app
        schreibe: an => {
            geschrieben.push(an);
            if (z.folgt) {
                a.setze(an ? z.jetzt + 60_000 : 0);
            }
            return Promise.resolve();
        },
        jetzt: () => z.jetzt,
        antwortMs,
    });
    a.setze(0);
    a.angemeldet(A, { modell: 'tab5', firmware: '0.17.0' });
    const von = async (n: Omit<AbwesendVomDisplay, 't'>, id = A): Promise<Record<string, unknown>> => {
        const nachricht: AbwesendVomDisplay = { t: 'abwesend', ...n };
        expect(vomDisplay.pruefe(nachricht)).to.deep.equal([]);
        await a.nachricht(id, nachricht);
        return gesendet.at(-1)?.[1] ?? {};
    };
    return { a, z, geschrieben, gesendet, von };
}

describe('Abwesend', () => {
    it('stellt mit Gehzeit um und bricht in der Gehzeit ohne Code ab', async () => {
        const { a, z, geschrieben, von } = aufbau();
        expect(await von({ an: true })).to.include({ da: true, stand: 'gehen', rest: 60_000, code: true });
        z.jetzt += 59_000;
        expect(a.stand).to.equal('gehen');
        expect(await von({ an: false })).to.include({ stand: 'aus' });
        expect(geschrieben).to.deep.equal([true, false]);
        a.beende();
    });

    it('verlangt nach der Gehzeit den Code, auch wenn das Display noch zählt', async () => {
        const { a, z, geschrieben, von } = aufbau();
        await von({ an: true });
        z.jetzt += 60_000;
        expect(await von({ an: false })).to.include({ stand: 'an', antwort: 'code' });
        expect(await von({ an: false, code: '0000' })).to.include({ stand: 'an', antwort: 'falsch' });
        expect(geschrieben).to.deep.equal([true]);
        expect(await von({ an: false, code: '4711' })).to.include({ stand: 'aus' });
        expect(geschrieben).to.deep.equal([true, false]);
        a.beende();
    });

    it('sperrt nach fünf falschen Codes für alle Displays, auch den richtigen', async () => {
        const { a, z, geschrieben, von } = aufbau();
        a.angemeldet(B, { modell: 'tab5', firmware: '0.17.0' });
        a.setze(START - 1);
        for (let i = 0; i < 4; i++) {
            expect(await von({ an: false, code: '1111' })).to.include({ antwort: 'falsch' });
        }
        expect(await von({ an: false, code: '1111' }, B)).to.include({ antwort: 'warten', sek: 30 });
        z.jetzt += 10_000;
        expect(await von({ an: false, code: '4711' })).to.include({ antwort: 'warten', sek: 20 });
        expect(geschrieben).to.deep.equal([]);
        z.jetzt += 20_000;
        expect(await von({ an: false, code: '4711' })).to.include({ stand: 'aus' });
        a.beende();
    });

    it('schaltet ohne eingestellten Code, bei Sperre und ohne Knopf nicht', async () => {
        const ohne = aufbau('');
        ohne.a.setze(START - 1);
        const n = await ohne.von({ an: false });
        expect(n).to.include({ stand: 'an', code: false });
        expect(n.text).to.contain('Kein Sperrcode');
        const { a, z, geschrieben, von } = aufbau();
        z.gesperrt = true;
        expect((await von({ an: true })).text).to.equal('Displays sind gesperrt');
        z.gesperrt = false;
        z.knopf = false;
        a.melde(A);
        expect(await von({ an: true })).to.include({ da: false });
        expect([...ohne.geschrieben, ...geschrieben]).to.deep.equal([]);
    });

    it('meldet allen Displays den Stand, aber nur ab Firmware 0.17.0', () => {
        const { a, gesendet } = aufbau();
        a.angemeldet(B, { modell: 'tab5', firmware: '0.16.0' });
        a.angemeldet('echo-c00000', { modell: 'echo', firmware: '1.0.0' });
        gesendet.length = 0;
        a.setze(START + 30_000);
        expect(gesendet.map(([id, n]) => [id, n.rest])).to.deep.equal([[A, 30_000]]);
        a.setze(undefined);
        expect(gesendet.at(-1)![1]).to.include({ da: false, stand: 'aus' });
    });

    it('sagt es, wenn myzel-app nicht umstellt', async () => {
        const { a, z, gesendet, von } = aufbau('4711', 10);
        z.folgt = false;
        await von({ an: true });
        await new Promise(r => setTimeout(r, 30));
        expect(gesendet.at(-1)![1]).to.include({ stand: 'aus', text: 'ioBroker hat nicht umgestellt' });
        a.beende();
    });

    it('der Server lässt jede Nachricht des Schemas durch, außer denen zur Anmeldung', () => {
        const alle = displayAnAdapter.oneOf.map(x => x.$ref.replace('#/$defs/', ''));
        expect(alle.filter(t => !NACH_ANMELDUNG.has(t)).sort()).to.deep.equal(ANMELDUNG);
    });
});
