import { expect } from 'chai';
import { ausFormular, formular } from '../admin/anzeigeformular';
import { adapterPruefer } from '../displays/dienst';
import { leereQuelle, vorgabe } from '../inhalte/einstellungen';
import { type Quellstand, abfallInhalt } from '../inhalte/verteiler';
import {
    type Abfallspeicher,
    alleTermine,
    datumKurz,
    heuteIn,
    kennungVon,
    leererSpeicher,
    leseKalender,
    naechsterTermin,
    rechnerVon,
    speicherAuffrischen,
    speicherAus,
    speicherSchluessel,
    tonneneinstellungenAus,
    tonnenAus,
    tonnenVorschlag,
    vorbelegung,
} from './abfall';
import type { Abrufer } from './abruf';
import { Quellen } from './quellen';

// Nur erfundene Kalender und Beispieladressen
const termin = (datum: string, text: string): string =>
    `BEGIN:VEVENT\r\nUID:${datum}-${text.length}\r\nDTSTART;VALUE=DATE:${datum}\r\nDURATION:P1D\r\nSUMMARY:${text}\r\nEND:VEVENT\r\n`;
const kalender = (...termine: string[]): string =>
    `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:test\r\n${termine.join('')}END:VCALENDAR\r\n`;

const K2026 = kalender(
    termin('20261209', 'Graue Restmülltonne'),
    termin('20261210', 'Gelbe Tonne + Sack'),
    termin('20261215', 'Braune Biotonne + Restmüll-Container 14-tägl.'),
    termin('20261223', 'Graue Restmülltonne'),
    termin('20261222', 'Blaue Papiertonne'),
);
const K2027 = kalender(
    termin('20270105', 'Graue Restmülltonne'),
    termin('20270107', 'Gelbe Tonne + Sack'),
    termin('20270112', 'Blaue Papiertonne'),
);
const URL26 = 'https://abfall.example/kalender.ics?jahr=2026';
const URL27 = 'https://abfall.example/kalender.ics?jahr=2027';

const abruf =
    (antworten: Record<string, string | number>): Abrufer =>
    url => {
        const a = antworten[url];
        if (a === undefined) {
            return Promise.reject(new Error('fetch failed'));
        }
        return Promise.resolve(typeof a === 'number' ? { status: a, text: '' } : { status: 200, text: a });
    };

describe('Abfallkalender', () => {
    it('liest iCalendar mit gefalteten Zeilen, Datum mit und ohne Uhrzeit und Escapes', () => {
        const ics = kalender(
            termin('20261210', 'Gelbe Tonne + Sack'),
            'BEGIN:VEVENT\r\nDTSTART:20261211T063000Z\r\nSUMMARY:Papier\\, Pappe\r\n  und Kartons\r\nEND:VEVENT\r\n',
            'BEGIN:VEVENT\r\nSUMMARY:ohne Datum\r\nEND:VEVENT\r\n',
        );
        expect(leseKalender(ics)).to.deep.equal([
            { datum: '2026-12-10', text: 'Gelbe Tonne + Sack' },
            { datum: '2026-12-11', text: 'Papier, Pappe und Kartons' },
        ]);
        expect(() => leseKalender('<html>Fehler</html>')).to.throw('iCalendar');
    });

    it('belegt Tonnen nach Stichworten vor', () => {
        expect(vorbelegung('Braune Biotonne + Restmüll-Container 14-tägl.')).to.deep.equal({
            name: 'Bio',
            farbe: '#8b5a2b',
        });
        expect(vorbelegung('Graue Restmülltonne').name).to.equal('Rest');
        expect(vorbelegung('Gelbe Tonne + Sack').name).to.equal('Gelb');
        expect(vorbelegung('Blaue Papiertonne').name).to.equal('Papier');
        expect(vorbelegung('Altkleider')).to.deep.equal({ name: 'Altkleider', farbe: '#808080' });
        expect(kennungVon('Grünschnitt & Laub')).to.equal('gruenschnitt_laub');
    });

    it('macht ohne Tabelle aus jeder Terminart eine Tonne', () => {
        const tonnen = tonnenAus(leseKalender(K2026), []);
        expect(tonnen.map(t => t.kennung)).to.deep.equal(['rest', 'gelb', 'bio', 'papier']);
        expect(tonnen[0].termine).to.deep.equal(['2026-12-09', '2026-12-23']);
    });

    it('ordnet Termine nach enthaltenem Text zu, auch mehreren Tonnen', () => {
        const einstellungen = tonneneinstellungenAus([
            { text: 'restmüll', name: 'Restmüll', farbe: '#333333', anzeigen: true },
            { text: 'Bio', name: '', farbe: 'rot' },
            { text: 'Papier', name: 'Papier', farbe: '#0000ff', anzeigen: false },
            { text: '', name: 'leer' },
        ]);
        expect(einstellungen).to.have.length(3);
        const tonnen = tonnenAus(leseKalender(K2026), einstellungen);
        expect(tonnen.map(t => [t.kennung, t.farbe])).to.deep.equal([
            ['restmuell', '#333333'],
            ['bio', '#8b5a2b'],
        ]);
        expect(tonnen[0].termine).to.deep.equal(['2026-12-09', '2026-12-15', '2026-12-23']);
    });

    it('schlägt Tonnen vor und behält bearbeitete Zeilen', () => {
        const bisher = [{ text: 'Gelbe Tonne + Sack', name: 'Wertstoffe', farbe: '#ffee00', anzeigen: false }];
        const v = tonnenVorschlag(leseKalender(K2026), bisher);
        expect(v.map(t => t.name)).to.deep.equal(['Rest', 'Wertstoffe', 'Bio', 'Papier']);
        expect(v[1]).to.deep.equal(bisher[0]);
    });

    it('rechnet Tage, Datum und Mitternacht in der Zeitzone', () => {
        const t = { kennung: 'rest', name: 'Rest', farbe: '#6e6e6e', termine: ['2026-12-09', '2026-12-23'] };
        expect(naechsterTermin(t, '2026-12-09')).to.deep.equal({ datum: '2026-12-09', tage: 0 });
        expect(naechsterTermin(t, '2026-12-10')).to.deep.equal({ datum: '2026-12-23', tage: 13 });
        expect(naechsterTermin(t, '2026-12-24')).to.equal(null);
        expect(datumKurz('2026-12-09')).to.equal('Mi 9.12.');
        expect(datumKurz('2027-01-05')).to.equal('Di 5.1.');
        // 23:30 in Berlin ist schon der nächste Tag, wenn es in UTC noch 22:30 ist
        const h = heuteIn('Europe/Berlin', Date.parse('2026-12-09T22:30:00Z'));
        expect(h).to.deep.equal({ heute: '2026-12-09', bisMitternacht: 30 * 60_000 });
        expect(heuteIn('Europe/Berlin', Date.parse('2026-12-09T23:30:00Z')).heute).to.equal('2026-12-10');
    });

    it('führt Kalender zusammen und behält Termine bei Ausfällen und entfernten Adressen', async () => {
        const heute = '2026-12-09';
        // erst nur 2026
        let r = await speicherAuffrischen(abruf({ [URL26]: K2026 }), [URL26], leererSpeicher(), heute, 1);
        expect(r.fehler).to.deep.equal([]);
        expect(alleTermine(r.speicher)).to.have.length(5);
        // ein Jahr später kommt 2027 dazu: die Termine ergänzen sich
        r = await speicherAuffrischen(abruf({ [URL26]: K2026, [URL27]: K2027 }), [URL26, URL27], r.speicher, heute, 2);
        expect(alleTermine(r.speicher)).to.have.length(8);
        // die Seite fällt aus: gespeicherte Termine bleiben, der Fehler nennt nur den Rechner
        r = await speicherAuffrischen(abruf({ [URL27]: 503 }), [URL26, URL27], r.speicher, heute, 3);
        expect(r.fehler).to.deep.equal(['abfall.example: fetch failed', 'abfall.example: HTTP 503']);
        expect(alleTermine(r.speicher)).to.have.length(8);
        // Adresse von 2026 entfernt: ihre kommenden Termine bleiben
        r = await speicherAuffrischen(abruf({ [URL27]: K2027 }), [URL27], r.speicher, heute, 4);
        expect(alleTermine(r.speicher)).to.have.length(8);
        // ... bis keiner mehr in der Zukunft liegt
        r = await speicherAuffrischen(abruf({ [URL27]: K2027 }), [URL27], r.speicher, '2027-01-01', 5);
        expect(alleTermine(r.speicher).map(t => t.datum)).to.deep.equal(['2027-01-05', '2027-01-07', '2027-01-12']);
        // doppelte Termine aus zwei Kalendern zählen einmal
        const doppelt: Abfallspeicher = {
            kalender: {
                a: { geholt: 1, termine: [{ datum: '2027-01-05', text: 'Rest' }] },
                b: { geholt: 2, termine: [{ datum: '2027-01-05', text: 'Rest' }] },
            },
        };
        expect(alleTermine(doppelt)).to.have.length(1);
        expect(speicherSchluessel(URL26)).to.match(/^[0-9a-f]{16}$/);
        expect(rechnerVon('kein Link')).to.equal('Adresse ungültig');
    });

    it('liest den Speicher nachsichtig', () => {
        expect(speicherAus(undefined)).to.deep.equal({ kalender: {} });
        expect(
            speicherAus({
                kalender: {
                    a: {
                        geholt: 5,
                        termine: [
                            { datum: '2026-12-09', text: 'Rest' },
                            { datum: 'x', text: 1 },
                        ],
                    },
                },
            }),
        ).to.deep.equal({ kalender: { a: { geholt: 5, termine: [{ datum: '2026-12-09', text: 'Rest' }] } } });
    });

    it('lädt in den Quellen, speichert, rechnet um Mitternacht neu und lässt den Speicher löschen', async () => {
        let gespeichert: unknown;
        const geaendert: string[] = [];
        const quellen = new Quellen({
            abruf: abruf({ [URL26]: K2026, [URL27]: K2027 }),
            log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
            zeitzone: () => 'Europe/Berlin',
            einstellungen: {
                livehubUrl: '',
                livehubZugang: '',
                feeds: [],
                sender: [],
                abfallKalender: [URL26, URL27],
                abfallTonnen: [],
            },
            geaendert: art => geaendert.push(art),
            tafelnNoetig: () => [],
            abfallSpeicher: {
                lies: () => Promise.resolve(gespeichert),
                schreibe: s => {
                    gespeichert = JSON.parse(JSON.stringify(s));
                    return Promise.resolve();
                },
            },
        });
        quellen.starte();
        for (let i = 0; i < 50 && !quellen.stand.abfall; i++) {
            await new Promise(r => setTimeout(r, 5));
        }
        expect(quellen.stand.abfall?.tonnen.map(t => t.kennung)).to.deep.equal(['rest', 'gelb', 'bio', 'papier']);
        expect(alleTermine(speicherAus(gespeichert))).to.have.length(8);
        expect(geaendert).to.include('abfall');
        await quellen.abfallLoeschen();
        expect(gespeichert).to.deep.equal({ kalender: {} });
        expect(quellen.stand.abfall).to.equal(undefined);
        for (let i = 0; i < 50 && !quellen.stand.abfall; i++) {
            await new Promise(r => setTimeout(r, 5));
        }
        expect(quellen.stand.abfall?.tonnen).to.have.length(4);
        quellen.beende();
    });

    it('baut Inhalte für eine Tonne und für alle, gültig nach Schema', () => {
        const pruefer = adapterPruefer();
        const stand = {
            abfall: { heute: '2026-12-09', tonnen: tonnenAus(leseKalender(K2026 + K2027), []) },
        } as Quellstand;
        const alle = abfallInhalt(leereQuelle('abfall'), stand);
        expect(alle.titel).to.equal('Abfall');
        expect(alle.tonnen.map(t => [t.name, t.tage, t.datum])).to.deep.equal([
            ['Rest', 0, 'Mi 9.12.'],
            ['Gelb', 1, 'Do 10.12.'],
            ['Bio', 6, 'Di 15.12.'],
            ['Papier', 13, 'Di 22.12.'],
        ]);
        expect(pruefer.pruefe({ t: 'aenderung', inhalte: { x: alle } })).to.deep.equal([]);
        const q = leereQuelle('abfall');
        q.tafel = 'papier';
        const eine = abfallInhalt(q, stand);
        expect(eine).to.deep.equal({
            art: 'abfall',
            titel: 'Papier',
            tonnen: [{ name: 'Papier', farbe: '#1e6fd9', tage: 13, datum: 'Di 22.12.' }],
        });
        q.tafel = 'weg';
        expect(abfallInhalt(q, stand).fehler).to.equal('Tonne nicht mehr im Kalender');
        const fehler = abfallInhalt(leereQuelle('abfall'), { abfallFehler: 'abfall.example: HTTP 404' } as Quellstand);
        expect(fehler).to.deep.equal({
            art: 'abfall',
            titel: 'Abfall',
            tonnen: [],
            fehler: 'abfall.example: HTTP 404',
        });
        expect(pruefer.pruefe({ t: 'aenderung', inhalte: { x: fehler } })).to.deep.equal([]);
        const spaeter = abfallInhalt(leereQuelle('abfall'), {
            ...stand,
            abfall: { ...stand.abfall!, heute: '2027-02-01' },
        });
        expect(spaeter.tonnen.every(t => t.tage === null)).to.equal(true);
        expect(pruefer.pruefe({ t: 'aenderung', inhalte: { x: spaeter } })).to.deep.equal([]);
    });

    it('wählt die Tonne im Formular für Startseite und Kacheln', () => {
        const e = vorgabe();
        e.start[1] = { ...leereQuelle('abfall'), tafel: 'gelb' };
        e.kacheln = [{ seite: 1, x: 1, y: 1, b: 2, h: 2, quelle: { ...leereQuelle('abfall'), tafel: '' } }];
        const tonnen = [
            { kennung: 'gelb', name: 'Gelb' },
            { kennung: 'rest', name: 'Rest' },
        ];
        const { data } = formular(e, [], undefined, undefined, tonnen);
        expect(data.p1_tonne).to.equal('gelb');
        const zurueck = ausFormular(data, e, t => t);
        expect(zurueck.start[1]).to.deep.include({ art: 'abfall', tafel: 'gelb' });
        expect(zurueck.kacheln[0].quelle).to.deep.include({ art: 'abfall', tafel: '' });
    });
});
