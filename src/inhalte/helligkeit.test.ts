import { expect } from 'chai';
import { einstellungenAus, mitHelligkeit } from './einstellungen';

describe('Helligkeit vom Display', () => {
    const gespeichert = einstellungenAus({ anzeige: { helligkeit: 60, akkuHelligkeit: 30 } });

    it('übernimmt einen neuen Wert und lässt den Rest stehen', () => {
        const neu = mitHelligkeit(gespeichert, { helligkeit: 35.4 });
        expect(neu?.anzeige.helligkeit).to.equal(35);
        expect(neu?.anzeige.akkuHelligkeit).to.equal(30);
        expect({ ...neu, anzeige: undefined }).to.deep.equal({ ...gespeichert, anzeige: undefined });
    });

    it('im Akkubetrieb die Helligkeit für den Akku', () => {
        const neu = mitHelligkeit(gespeichert, { akkuHelligkeit: 20 });
        expect(neu?.anzeige.akkuHelligkeit).to.equal(20);
        expect(neu?.anzeige.helligkeit).to.equal(60);
    });

    it('beide Werte in einem Schritt (Umstellung auf die neue Kurve)', () => {
        const neu = mitHelligkeit(gespeichert, { helligkeit: 78, akkuHelligkeit: 55 });
        expect(neu?.anzeige).to.include({ helligkeit: 78, akkuHelligkeit: 55 });
    });

    it('nichts zu tun, wenn die Werte schon gespeichert sind', () => {
        expect(mitHelligkeit(gespeichert, { helligkeit: 60, akkuHelligkeit: 30 })).to.equal(undefined);
        expect(mitHelligkeit(gespeichert, {})).to.equal(undefined);
    });

    it('verwirft unbrauchbare Werte einzeln', () => {
        for (const w of [-1, 101, Number.NaN, '50', undefined, null]) {
            expect(mitHelligkeit(gespeichert, { helligkeit: w })).to.equal(undefined);
        }
        expect(mitHelligkeit(gespeichert, { helligkeit: 101, akkuHelligkeit: 40 })?.anzeige).to.include({
            helligkeit: 60,
            akkuHelligkeit: 40,
        });
    });
});
