import { expect } from 'chai';
import { type DisplayEinstellungen, KACHELN_MAX, einstellungenAus, leereQuelle, vorgabe } from './einstellungen';
import { seiteAus, seiteEinsetzen, seitenText, seitenVon, vorlageSpeichern, vorlagenAus } from './seiten';

const beispiel = (): DisplayEinstellungen => {
    const e = vorgabe();
    e.seitentitel = ['Wohnzimmer', '', 'Abfall'];
    e.kacheln = [
        { seite: 1, x: 1, y: 1, b: 2, h: 2, quelle: leereQuelle('wetter') },
        { seite: 3, x: 1, y: 1, b: 4, h: 2, quelle: { ...leereQuelle('abfall'), tafel: 'gelb' } },
        { seite: 1, x: 3, y: 1, b: 2, h: 1, quelle: { ...leereQuelle('schalter'), titel: 'Lampe', dp: 'a.on' } },
        { seite: 2, x: 1, y: 1, b: 1, h: 1, quelle: { ...leereQuelle('thermostat'), dp2: 'h.s', tafel: 'regler' } },
    ];
    return e;
};

describe('Seiten kopieren und Vorlagen', () => {
    it('listet die Kachelseiten eines Displays', () => {
        const s = seitenVon(beispiel());
        expect(s.map(x => [x.nr, x.titel, x.kacheln])).to.deep.equal([
            [1, 'Wohnzimmer', 2],
            [2, '', 1],
            [3, 'Abfall', 1],
        ]);
        expect(seitenText(s[0])).to.deep.equal({
            de: 'Seite 1 „Wohnzimmer“ (2 Kacheln)',
            en: 'Page 1 "Wohnzimmer" (2 tiles)',
        });
        expect(seitenText(s[1]).de).to.equal('Seite 2 (1 Kachel)');
        expect(seitenVon(vorgabe())).to.deep.equal([]);
    });

    it('löst eine Seite heraus und setzt sie als neue Seite oder an Stelle einer anderen ein', () => {
        const v = seiteAus(beispiel(), 1);
        expect(v.titel).to.equal('Wohnzimmer');
        expect(v.kacheln.map(k => k.quelle.art)).to.deep.equal(['wetter', 'schalter']);
        expect(v.kacheln[0]).to.not.have.property('seite');

        const ziel = vorgabe();
        ziel.seitentitel = ['Küche'];
        ziel.kacheln = [{ seite: 1, x: 1, y: 1, b: 4, h: 6, quelle: leereQuelle('nachrichten') }];
        const neu = seiteEinsetzen(ziel, v, 'neu');
        if ('fehler' in neu) {
            throw new Error(neu.fehler.de);
        }
        expect(neu.nr).to.equal(2);
        expect(neu.ersetzt).to.equal(0);
        expect(neu.e.seitentitel).to.deep.equal(['Küche', 'Wohnzimmer']);
        expect(neu.e.kacheln.map(k => [k.seite, k.quelle.art])).to.deep.equal([
            [1, 'nachrichten'],
            [2, 'wetter'],
            [2, 'schalter'],
        ]);
        // das Ziel selbst bleibt unverändert, die Kopie hängt nicht an der Vorlage
        expect(ziel.kacheln).to.have.length(1);
        neu.e.kacheln[1].quelle.titel = 'geändert';
        expect(v.kacheln[0].quelle.titel).to.equal('');

        const ersetzt = seiteEinsetzen(ziel, v, 1);
        if ('fehler' in ersetzt) {
            throw new Error(ersetzt.fehler.de);
        }
        expect(ersetzt.ersetzt).to.equal(1);
        expect(ersetzt.e.seitentitel).to.deep.equal(['Wohnzimmer']);
        expect(ersetzt.e.kacheln.map(k => k.quelle.art)).to.deep.equal(['wetter', 'schalter']);

        // weiter hinten: dazwischen bleiben Seiten ohne Titel
        const hinten = seiteEinsetzen(ziel, v, 4);
        expect(hinten).to.deep.include({ nr: 4 });
        expect('e' in hinten && hinten.e.seitentitel).to.deep.equal(['Küche', '', '', 'Wohnzimmer']);
        // so übersteht es das Einlesen der Einstellungen
        expect('e' in hinten && einstellungenAus(hinten.e)).to.deep.equal('e' in hinten && hinten.e);
    });

    it('lehnt Seiten über den Grenzen ab', () => {
        const v = seiteAus(beispiel(), 1);
        const voll = vorgabe();
        voll.seitentitel = Array.from({ length: 8 }, (_, i) => `S${i + 1}`);
        expect(seiteEinsetzen(voll, v, 'neu'))
            .to.have.nested.property('fehler.de')
            .that.include('höchstens 8');
        expect(seiteEinsetzen(voll, v, 9)).to.have.property('fehler');
        expect(seiteEinsetzen(voll, v, 8)).to.not.have.property('fehler');
        expect(seiteEinsetzen(voll, seiteAus(voll, 1), 2)).to.have.nested.property(
            'fehler.en',
            'The page has no tiles.',
        );
        const viele = vorgabe();
        viele.kacheln = Array.from({ length: KACHELN_MAX - 1 }, () => ({
            seite: 1,
            x: 1,
            y: 1,
            b: 1,
            h: 1,
            quelle: leereQuelle('wetter'),
        }));
        expect(seiteEinsetzen(viele, v, 'neu'))
            .to.have.nested.property('fehler.de')
            .that.include('höchstens 48');
        // die volle Seite ersetzen geht
        expect(seiteEinsetzen(viele, v, 1)).to.not.have.property('fehler');
    });

    it('speichert Vorlagen unter einem Namen und liest sie geprüft', () => {
        const v = seiteAus(beispiel(), 2, 'Heizung');
        let r = vorlageSpeichern([], v);
        if ('fehler' in r) {
            throw new Error(r.fehler.de);
        }
        expect(r.ersetzt).to.equal(false);
        r = vorlageSpeichern(r.vorlagen, { ...seiteAus(beispiel(), 1), name: ' Heizung ' });
        if ('fehler' in r) {
            throw new Error(r.fehler.de);
        }
        expect(r.ersetzt).to.equal(true);
        expect(r.vorlagen.map(x => [x.name, x.kacheln.length])).to.deep.equal([['Heizung', 2]]);
        expect(vorlageSpeichern([], { ...v, name: '  ' })).to.deep.equal({
            fehler: { de: 'Die Vorlage braucht einen Namen.', en: 'The template needs a name.' },
        });

        // gespeichert und wieder gelesen; Unbrauchbares fällt weg oder wird zur Vorgabe
        const gelesen = vorlagenAus(JSON.parse(JSON.stringify([...r.vorlagen, { titel: 'ohne Namen' }, 'quatsch'])));
        expect(gelesen).to.deep.equal(r.vorlagen);
        const roh = vorlagenAus([{ name: 'x', kacheln: [{ x: 99, quelle: { art: 'gibtsnicht', dp: 'a b' } }] }]);
        expect(roh[0].kacheln[0]).to.deep.include({ x: 1, y: 1, b: 1, h: 1 });
        expect(roh[0].kacheln[0].quelle).to.deep.include({ art: 'leer', dp: '' });
        expect(vorlagenAus(undefined)).to.deep.equal([]);
    });
});
