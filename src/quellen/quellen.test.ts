import { expect } from 'chai';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { adapterPruefer } from '../displays/dienst';
import { leseAbbild, vergleicheVersion } from '../firmware/abbild';
import type { Ziel } from '../inhalte/verteiler';
import { Firmwareverteilung, TEIL_MAX } from '../firmware/verteilung';
import type { Abrufer } from './abruf';
import { holeKatalog, holeTafel, mittelAus } from './livehub';
import { bereinige, leseFeed } from './rss';
import { himmelAus, holeWetter, holeWetterMitTagen, tageBeschriften, tagesHimmel } from './wetter';

const pruefer = adapterPruefer();
const pruefeInhalt = (inhalt: unknown): void => {
    expect(pruefer.pruefe({ t: 'aenderung', inhalte: { x: inhalt } })).to.deep.equal([]);
};

const abruf =
    (antworten: Record<string, unknown>): Abrufer =>
    url => {
        const pfad =
            Object.keys(antworten).find(p => url.endsWith(p)) ??
            Object.keys(antworten).find(p => url.includes(`${p}?`) || (p.endsWith('?') && url.includes(p)));
        if (!pfad) {
            return Promise.resolve({ status: 404, text: '' });
        }
        const a = antworten[pfad];
        return Promise.resolve({ status: 200, text: typeof a === 'string' ? a : JSON.stringify(a) });
    };

describe('Wetter von Bright Sky', () => {
    it('deutet Symbole wie die Firmware', () => {
        expect(himmelAus('cloudy', 'rain')).to.deep.equal({ himmel: 'regen', tag: true });
        expect(himmelAus('partly-cloudy-night', 'dry')).to.deep.equal({ himmel: 'heiter', tag: false });
        expect(himmelAus('clear-day', null)).to.deep.equal({ himmel: 'klar', tag: true });
    });

    it('rechnet Tageswerte und Stunden ab jetzt', async () => {
        const jetzt = Date.parse('2026-12-09T10:20:00+01:00');
        const stunden = Array.from({ length: 72 }, (_, h) => ({
            timestamp: new Date(Date.parse('2026-12-09T00:00:00+01:00') + h * 3_600_000).toISOString(),
            temperature: h < 24 ? 2 + (h % 12) : 5,
            precipitation_probability: h === 20 ? 80 : h === 5 ? 99 : 10,
            icon: 'cloudy',
            condition: 'dry',
        }));
        const w = await holeWetter(
            abruf({
                current_weather: { weather: { temperature: 6.63, icon: 'cloudy', condition: 'rain' } },
                '/weather?': { weather: stunden },
            }),
            { name: 'Musterstadt', lat: 51.16, lon: 10.45 },
            'Europe/Berlin',
            jetzt,
        );
        expect(w).to.deep.include({ temp: 6.6, himmel: 'regen', max: 13, min: 2, regen: 80 });
        expect(w.stunden[0].z * 1000).to.equal(Date.parse('2026-12-09T10:00:00+01:00'));
        expect(w.stunden).to.have.length(48);
        pruefeInhalt(w);
    });

    it('rechnet Wetter heute bis übermorgen für die Laufschrift', async () => {
        const jetzt = Date.parse('2026-12-09T10:20:00+01:00');
        const urls: string[] = [];
        const stunden = Array.from({ length: 73 }, (_, h) => ({
            timestamp: new Date(Date.parse('2026-12-09T00:00:00+01:00') + h * 3_600_000).toISOString(),
            temperature: h < 24 ? 2 + (h % 12) : h < 48 ? -3 + (h % 5) : 8,
            // heute nachts um 5 Uhr 99 % (vorbei), morgen zwei Regenstunden am Tag, übermorgen trocken
            precipitation_probability: h === 5 ? 99 : h === 20 ? 80 : 10,
            icon: h === 5 || h === 34 || h === 35 ? 'rain' : h >= 48 ? 'clear-day' : 'cloudy',
            condition: h === 34 || h === 35 ? 'rain' : 'dry',
        }));
        const holen = abruf({
            current_weather: { weather: { temperature: 6.63, icon: 'cloudy', condition: 'dry' } },
            '/weather?': { weather: stunden },
        });
        const r = await holeWetterMitTagen(
            url => {
                urls.push(url);
                return holen(url);
            },
            { name: 'Musterstadt', lat: 51.16, lon: 10.45 },
            'Europe/Berlin',
            jetzt,
        );
        expect(urls[1]).to.include('date=2026-12-09&last_date=2026-12-12');
        expect(r.tage).to.deep.equal([
            { datum: '2026-12-09', name: 'Heute', max: 13, min: 2, regen: 80, h: 'bewoelkt' },
            { datum: '2026-12-10', name: 'Morgen', max: 1, min: -3, regen: 10, h: 'regen' },
            { datum: '2026-12-11', name: 'Übermorgen', max: 8, min: 8, regen: 10, h: 'klar' },
        ]);
        expect(r.wetter).to.deep.include({ max: 13, min: 2, regen: 80 });
        pruefeInhalt(r.wetter);
    });

    it('wählt das Tagessymbol und beschriftet nach Mitternacht neu', () => {
        expect(tagesHimmel(['klar', 'klar', 'regen', 'heiter'])).to.equal('klar');
        expect(tagesHimmel(['klar', 'regen', 'regen', 'heiter'])).to.equal('regen');
        expect(tagesHimmel(['bewoelkt', 'gewitter', 'bewoelkt'])).to.equal('gewitter');
        expect(tagesHimmel(['schnee', 'regen', 'schnee', 'klar'])).to.equal('schnee');
        expect(tagesHimmel(['heiter', 'bewoelkt'])).to.equal('bewoelkt');
        expect(tagesHimmel([])).to.equal('unbekannt');
        const tage = ['2026-12-09', '2026-12-10', '2026-12-11'].map(datum => ({
            datum,
            name: '',
            max: 1,
            min: 0,
            regen: null,
            h: 'klar' as const,
        }));
        expect(tageBeschriften(tage, '2026-12-10').map(t => [t.datum, t.name])).to.deep.equal([
            ['2026-12-10', 'Heute'],
            ['2026-12-11', 'Morgen'],
        ]);
        expect(tageBeschriften(tage, '2026-12-12')).to.deep.equal([]);
    });
});

describe('Livehub', () => {
    it('liest Tafelliste und Abfahrten', async () => {
        const a = abruf({
            '/v1/device/displays/7': {
                name: 'Bahnhof',
                active: true,
                stops: [{ name: 'Musterstadt Bf' }, { name: 'Musterstadt Süd', error: 'keine Antwort' }],
                departures: [
                    {
                        line: 'S1',
                        mode: 'suburban',
                        direction: 'Dortmund',
                        ts: 1_800_000_090,
                        delay: 2,
                        realtime: true,
                    },
                    { line: '784', direction: 'Langenfeld', ts: 1_800_000_600, cancelled: true },
                ],
            },
            '/v1/device/displays': [
                { id: 7, name: 'Bahnhof', stops: ['Musterstadt Bf', 'Musterstadt Süd'] },
                { id: 'x' },
            ],
        });
        expect(await holeKatalog(a, 'https://l', 'ld_x')).to.deep.equal([
            { id: '7', name: 'Bahnhof', halt: 'Musterstadt Bf · Musterstadt Süd' },
        ]);
        const t = await holeTafel(a, 'https://l', 'ld_x', '7');
        expect(t?.fehler).to.equal(undefined);
        expect(t?.abfahrten[0]).to.deep.include({ mittel: 'sbahn', plan: 1_800_000_120 - 120, verspaetung: 2 });
        expect(t?.abfahrten[1]).to.deep.include({ mittel: 'bus', faellt: true, plan: 1_800_000_600 });
        pruefeInhalt(t);
        expect(await holeTafel(a, 'https://l', 'ld_x', '8')).to.equal(undefined);
        expect(mittelAus(undefined, 'RE 4')).to.equal('regio');
    });
});

describe('RSS', () => {
    it('liest RSS und Atom', () => {
        const rss = `<?xml version="1.0"?><rss><channel><title>tagesschau.de</title>
            <item><title><![CDATA[Erste &amp; <b>wichtige</b> Meldung]]></title></item>
            <item><title>Zweite &quot;Meldung&quot;</title></item><item><title>Dritte</title></item></channel></rss>`;
        expect(leseFeed(rss, { url: '', name: '', anzahl: 2 })).to.deep.equal([
            { quelle: 'tagesschau.de', titel: 'Erste & wichtige Meldung' },
            { quelle: 'tagesschau.de', titel: 'Zweite "Meldung"' },
        ]);
        const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>Blog</title><entry><title type="html">Eintrag</title></entry></feed>`;
        expect(leseFeed(atom, { url: '', name: 'Mein Blog', anzahl: 5 })).to.deep.equal([
            { quelle: 'Mein Blog', titel: 'Eintrag' },
        ]);
        expect(bereinige('a&nbsp;b &#8222;c&#8220;')).to.equal('a b „c“');
    });
});

describe('Firmware-Abbild', () => {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const abbild = (modell: string, version: string, firmware: Buffer): Buffer => {
        const kopf = Buffer.alloc(80);
        kopf.write('MYZ2', 0, 'latin1');
        kopf.write(modell, 6, 'latin1');
        kopf.write(version, 22, 'latin1');
        kopf.writeUInt32LE(firmware.length, 42);
        createHash('sha256').update(firmware).digest().copy(kopf, 46);
        const signatur = sign('sha256', kopf.subarray(6, 78), privateKey);
        kopf.writeUInt16LE(signatur.length, 78);
        kopf.writeUInt16LE(80 + signatur.length, 4);
        return Buffer.concat([kopf, signatur, firmware]);
    };

    it('liest Modell und Version und erkennt Beschädigung', () => {
        const fw = Buffer.alloc(40_000, 7);
        const a = leseAbbild(abbild('tab5', '0.8.0', fw));
        expect(a).to.deep.include({ modell: 'tab5', version: '0.8.0' });
        const kaputt = abbild('tab5', '0.8.0', fw);
        kaputt[kaputt.length - 1] ^= 1;
        expect(() => leseAbbild(kaputt)).to.throw('Prüfsumme');
        expect(() => leseAbbild(Buffer.alloc(200))).to.throw('MYZ2');
        expect(vergleicheVersion('0.10.0', '0.9.3')).to.equal(1);
        expect(vergleicheVersion('0.8.0', '0.8.0+t2')).to.equal(0);
    });

    it('liefert das Abbild in Teilen', () => {
        const fw = Buffer.alloc(40_000, 7);
        const daten = abbild('tab5', '0.8.0', fw);
        const stand: string[] = [];
        const v = new Firmwareverteilung({
            log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
            fortschritt: (_id, s, p) => stand.push(`${s} ${p}`),
        });
        const angebot = v.biete('tab5-e30d86', daten);
        expect(pruefer.pruefe({ t: 'befehl', n: 1, update: angebot })).to.deep.equal([]);
        const teile: Buffer[] = [];
        const ziel = {
            max: 65536,
            geraet: { modell: 'tab5', firmware: '0.7.0', breite: 720, hoehe: 1280 },
            sende: (n: object) => {
                expect(pruefer.pruefe(n)).to.deep.equal([]);
                teile.push(Buffer.from((n as { daten: string }).daten, 'base64url'));
            },
        };
        for (let ab = 0; ab < daten.length; ab += TEIL_MAX) {
            v.nachricht('tab5-e30d86', { t: 'hole', ab, laenge: 32768 }, ziel);
        }
        expect(Buffer.concat(teile).equals(daten)).to.equal(true);
        v.nachricht('tab5-e30d86', { t: 'update', stand: 'fertig' }, ziel);
        expect(stand).to.deep.equal(['angeboten: 0.8.0 0', 'geschrieben, startet neu 100']);
        expect(v.laeuft('tab5-e30d86')).to.equal(false);
    });

    it('meldet abgebrochene Updates', async () => {
        const daten = abbild('tab5', '0.8.0', Buffer.alloc(40_000, 7));
        const id = 'tab5-e30d86';
        const starte = (): { v: Firmwareverteilung; stand: string[] } => {
            const stand: string[] = [];
            const v = new Firmwareverteilung({
                log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
                fortschritt: (_id, s, p) => stand.push(`${s} ${p}`),
                stillstandMs: 30,
            });
            v.biete(id, daten);
            return { v, stand };
        };
        const neuesZiel = (firmware = '0.7.0'): Ziel => ({
            max: 65536,
            geraet: { modell: 'tab5', firmware, breite: 720, hoehe: 1280 },
            sende: () => undefined,
        });
        const lade = (v: Firmwareverteilung, ziel: Ziel, bis = daten.length): void => {
            for (let ab = 0; ab < bis; ab += TEIL_MAX) {
                v.nachricht(id, { t: 'hole', ab, laenge: TEIL_MAX }, ziel);
            }
        };

        // mitten im Laden getrennt; ein Nachzügler ändert daran nichts, ein neuer Versuch schon
        let { v, stand } = starte();
        const alt = neuesZiel();
        lade(v, alt, TEIL_MAX);
        v.nachricht(id, { t: 'update', stand: 'laedt', prozent: 40 }, alt);
        v.getrennt(id, neuesZiel());
        expect(v.stand(id)?.stand).to.equal('laedt');
        v.getrennt(id, alt);
        v.nachricht(id, { t: 'update', stand: 'laedt', prozent: 45 }, alt);
        expect(stand.at(-1)).to.equal('Fehler: Verbindung beim Laden abgerissen, bitte erneut starten 40');
        v.biete(id, daten);
        // die alte Verbindung endet erst jetzt endgültig und stört den neuen Versuch nicht
        v.getrennt(id, alt);
        expect(v.stand(id)?.stand).to.equal('laedt');

        // neue Verbindung, bevor die alte als beendet gilt (Display neu gestartet)
        lade(v, alt, TEIL_MAX);
        v.angemeldet(id, neuesZiel());
        expect(v.stand(id)).to.include({ stand: 'fehler' });
        v.beende();

        // alles geladen: Trennung beim Schreiben ist kein Abbruch, es zählt die Version danach
        ({ v, stand } = starte());
        lade(v, alt);
        v.getrennt(id, alt);
        await new Promise(r => setTimeout(r, 60));
        expect(v.stand(id)?.stand).to.equal('laedt');
        v.angemeldet(id, neuesZiel('0.8.0'));
        expect(v.stand(id)?.stand).to.equal('fertig');
        ({ v, stand } = starte());
        lade(v, alt);
        v.angemeldet(id, neuesZiel('0.7.0'));
        expect(stand.at(-1)).to.contain('Display läuft weiter mit 0.7.0');

        // verbunden, aber es kommt nichts mehr
        ({ v, stand } = starte());
        lade(v, alt, TEIL_MAX);
        await new Promise(r => setTimeout(r, 60));
        expect(stand.at(-1)).to.contain('Display lädt nicht weiter');
        expect(v.laeuft(id)).to.equal(false);
    });
});
