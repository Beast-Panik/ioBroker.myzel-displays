import { expect } from 'chai';
import { vorschauSvg } from './vorschau';

const svg = (d: string): string =>
    Buffer.from(d.split(',')[1], 'base64')
        .toString('utf8')
        .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)));

describe('Vorschau der Kachelseiten', () => {
    it('zeichnet je Seite ein Feld und nennt die Kacheln mit Nummer und Art', () => {
        const bild = vorschauSvg({
            kacheln: [
                { seite: 1, x: 1, y: 1, b: 2, h: 2, art: 'wetter', titel: '' },
                { seite: 2, x: 1, y: 1, b: 4, h: 1, art: 'licht', titel: 'Decke <oben>' },
            ],
            seitentitel: 'Wohnzimmer, Flur',
            spalten: 4,
            zeilen: 6,
        });
        expect(bild).to.match(/^data:image\/svg\+xml;charset=utf-8;base64,/);
        const s = svg(bild);
        expect(s).to.contain('Wohnzimmer').and.contain('Flur');
        expect(Buffer.from(bild.split(',')[1], 'base64').toString('latin1')).to.match(/^[ -~]*$/);
        expect(s).to.contain('1 · Wetter').and.contain('2 · Licht');
        expect(s).to.contain('Decke &lt;oben&gt;');
        expect(s).not.to.contain('Überlappen');
        expect(s.match(/translate\(/g)).to.have.length(2);
    });

    it('markiert Überlappungen und Kacheln außerhalb des Rasters', () => {
        const s = svg(
            vorschauSvg({
                kacheln: [
                    { seite: 1, x: 1, y: 1, b: 2, h: 2, art: 'text' },
                    { seite: 1, x: 2, y: 2, b: 1, h: 1, art: 'schalter' },
                    { seite: 1, x: 5, y: 1, b: 1, h: 1, art: 'sonne' },
                    { seite: 1, x: 1, y: 6, b: 1, h: 1, art: 'leer' },
                ],
                spalten: 4,
                zeilen: 6,
            }),
        );
        expect(s).to.contain('Überlappen sich: 1, 2');
        expect(s).to.contain('Kachel 3 liegt außerhalb');
        expect(s).not.to.contain('4 –');
    });

    it('verträgt fehlende und unsinnige Eingaben', () => {
        const s = svg(vorschauSvg({ kacheln: 'x', seitentitel: 5, spalten: 'a' }));
        expect(s).to.contain('Seite 2');
        expect(svg(vorschauSvg({}))).to.contain('<svg');
    });
});
