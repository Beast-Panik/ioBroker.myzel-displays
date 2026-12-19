import { expect } from 'chai';
import { ausFormular, formular } from '../admin/anzeigeformular';
import { bleWerte, fundBeschreiben, macText } from '../displays/ble';
import { adapterPruefer, displayPruefer } from '../displays/dienst';
import { befehlAus, datenpunkteAus, meldungAus } from '../displays/steuerung';
import {
    type DisplayEinstellungen,
    einstellungenAus,
    halbstunden,
    leereQuelle,
    vorgabe,
    wochenplan,
} from './einstellungen';
import {
    type Datenpunktinfo,
    aufProzent,
    ausProzent,
    farbeAus,
    farbeZu,
    formatiere,
    weissAus,
    weissZu,
} from './format';
import { type Datenquelle, type Quellstand, Verteiler, type Zustand } from './verteiler';

const pruefer = adapterPruefer();

class Speicher implements Datenquelle {
    public readonly werte = new Map<string, Zustand>();
    public readonly infos = new Map<string, Datenpunktinfo>();
    public readonly geschrieben: [string, unknown][] = [];
    public abonniert = new Set<string>();
    public lies(dp: string): Promise<Zustand | undefined> {
        return Promise.resolve(this.werte.get(dp));
    }
    public info(dp: string): Promise<Datenpunktinfo | undefined> {
        return Promise.resolve(this.infos.get(dp));
    }
    public abonniere(dps: string[]): Promise<void> {
        dps.forEach(d => this.abonniert.add(d));
        return Promise.resolve();
    }
    public kuendige(dps: string[]): Promise<void> {
        dps.forEach(d => this.abonniert.delete(d));
        return Promise.resolve();
    }
    public schreibe(dp: string, wert: boolean | number | string): Promise<void> {
        this.geschrieben.push([dp, wert]);
        return Promise.resolve();
    }
}

const still = { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined };
const warte = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function aufbau(e: DisplayEinstellungen, quellen: Partial<Quellstand> = {}) {
    const daten = new Speicher();
    const gesendet: Record<string, unknown>[] = [];
    const messwerte: unknown[] = [];
    const bles: unknown[] = [];
    const stand: Quellstand = {
        ort: { name: 'Musterstadt', lat: 51.16, lon: 10.45 },
        livehub: true,
        katalog: [{ id: '7', name: 'Bahnhof', halt: 'Musterstadt Bf' }],
        tafeln: new Map(),
        ticker: [{ quelle: 'tagesschau', titel: 'Schlagzeile' }],
        sender: [{ name: '1LIVE', url: 'https://example.org/1live.mp3' }],
        ...quellen,
    };
    const v = new Verteiler({
        daten,
        log: still,
        quellen: () => stand,
        einstellungen: () => Promise.resolve(e),
        entschluessele: t => `klar:${t}`,
        messwerte: (_id, w) => messwerte.push(w),
        ble: (_id, g) => bles.push(g),
        verzoegerungMs: 5,
    });
    const ziel = {
        sende: (n: object) => {
            const fehler = pruefer.pruefe(n);
            expect(fehler, JSON.stringify(n).slice(0, 300)).to.deep.equal([]);
            gesendet.push(n as Record<string, unknown>);
        },
        max: 65536,
        geraet: { modell: 'tab5', firmware: '0.8.0', breite: 720, hoehe: 1280, raster: { spalten: 4, zeilen: 6 } },
    };
    return { v, daten, gesendet, messwerte, bles, stand, ziel };
}

const inhalte = (gesendet: Record<string, unknown>[]): Record<string, unknown> =>
    Object.assign({}, ...gesendet.filter(n => n.t === 'aenderung').map(n => n.inhalte as object)) as Record<
        string,
        unknown
    >;

describe('Verteiler', () => {
    it('schickt Aufbau und Inhalte der Vorgabe, alles nach Schema', async () => {
        const e = vorgabe();
        const { v, gesendet, ziel, stand } = aufbau(e);
        stand.tafeln.set('7', {
            art: 'tafel',
            name: 'Bahnhof',
            halt: 'Musterstadt Bf',
            abfahrten: [
                {
                    linie: 'S1',
                    mittel: 'sbahn',
                    ziel: 'Dortmund',
                    ts: 1_800_000_000,
                    plan: 1_800_000_000,
                    echtzeit: true,
                    faellt: false,
                },
            ],
        });
        await v.angemeldet('tab5-e30d86', ziel);
        expect(gesendet[0]).to.include({ t: 'stand', ticker: 'ticker' });
        expect(gesendet[0].start).to.deep.equal(['p0', null, 'p2', 'p3', 'p4', 'p5', 'p6']);
        expect(gesendet[0].anzeige).to.include({ wachSek: 30, startNachSek: 60 });
        const i = inhalte(gesendet);
        expect(i.p0).to.equal(null); // noch kein Wetter
        expect(i.p2).to.deep.include({ art: 'sonne', lat: 51.16 });
        expect(i.p3).to.deep.include({ art: 'tafel', name: 'Bahnhof' });
        expect(i.p4).to.deep.include({ art: 'tafel', fehler: 'Tafel nicht gefunden' });
        expect(i.p6).to.deep.include({ art: 'radio' });
        expect(i.ticker).to.deep.include({ art: 'ticker' });
        expect(v.tafelnInBenutzung()).to.deep.equal(['7']);
    });

    it('schickt Sonne und Mond mit Ansicht, nach Schema', async () => {
        const e = vorgabe();
        e.start[1] = { ...leereQuelle('mond'), tafel: 'bahn' };
        e.start[2] = { ...leereQuelle('sonne'), tafel: 'kurve' };
        e.start[3] = leereQuelle('mond');
        const { v, gesendet, ziel } = aufbau(e);
        await v.angemeldet('tab5-e30d86', ziel);
        const i = inhalte(gesendet);
        expect(i.p1).to.deep.equal({ art: 'mond', lat: 51.16, lon: 10.45, ansicht: 'bahn' });
        expect(i.p2).to.deep.equal({ art: 'sonne', lat: 51.16, lon: 10.45, ansicht: 'kurve' });
        expect(i.p3).to.deep.include({ art: 'mond', ansicht: 'phase' });
    });

    it('rechnet Messwerte, Schalter und Licht und sendet nur Änderungen', async () => {
        const e = vorgabe();
        e.start[1] = { ...leereQuelle('messwerte'), titel: 'Draußen' };
        e.start[1].zeilen[0] = {
            name: 'Aussen',
            dp: 'zigbee.0.a.temperature',
            dp2: 'zigbee.0.a.humidity',
            erreichbar: 'zigbee.0.a.available',
        };
        e.kacheln = [
            { seite: 1, x: 1, y: 1, b: 2, h: 1, quelle: { ...leereQuelle('schalter'), dp: 'hue.0.steckdose.on' } },
            {
                seite: 1,
                x: 3,
                y: 1,
                b: 2,
                h: 2,
                quelle: { ...leereQuelle('licht'), titel: 'Decke', dp: 'hue.0.decke.on', dp2: 'hue.0.decke.level' },
            },
            { seite: 2, x: 9, y: 1, b: 1, h: 1, quelle: leereQuelle('text') },
        ];
        const { v, daten, gesendet, ziel } = aufbau(e);
        daten.werte.set('zigbee.0.a.temperature', { val: 6.63, ts: 1 });
        daten.infos.set('zigbee.0.a.temperature', { name: 'Temperatur', einheit: '°C', schreibbar: false });
        daten.werte.set('zigbee.0.a.humidity', { val: 71, ts: 1 });
        daten.infos.set('zigbee.0.a.humidity', { name: 'Feuchte', einheit: '%', schreibbar: false });
        daten.werte.set('zigbee.0.a.available', { val: true, ts: 1 });
        daten.infos.set('zigbee.0.a.available', { name: 'erreichbar', schreibbar: false });
        daten.werte.set('hue.0.steckdose.on', { val: false, ts: 1 });
        daten.infos.set('hue.0.steckdose.on', { name: 'Steckdose', typ: 'boolean', schreibbar: true });
        daten.werte.set('hue.0.decke.on', { val: true, ts: 1 });
        daten.infos.set('hue.0.decke.on', { name: 'Decke an', typ: 'boolean', schreibbar: true });
        daten.werte.set('hue.0.decke.level', { val: 127, ts: 1 });
        daten.infos.set('hue.0.decke.level', { name: 'Helligkeit', typ: 'number', min: 0, max: 254, schreibbar: true });
        await v.angemeldet('tab5-e30d86', ziel);
        const stand = gesendet[0] as { seiten: { kacheln: unknown[] }[] };
        expect(stand.seiten).to.have.length(1); // Kachel außerhalb des Rasters fällt weg
        expect(stand.seiten[0].kacheln).to.deep.equal([
            { x: 0, y: 0, b: 2, h: 1, inhalt: 'k0' },
            { x: 2, y: 0, b: 2, h: 2, inhalt: 'k1' },
        ]);
        const i = inhalte(gesendet);
        expect(i.p1).to.deep.equal({
            art: 'messwerte',
            titel: 'Draußen',
            zeilen: [{ name: 'Aussen', wert: '6,6°', zusatz: '71 %', erreichbar: true, zeit: 1 }],
        });
        expect(i.k0).to.deep.equal({ art: 'schalter', titel: 'Steckdose', an: false, schreibbar: true });
        expect(i.k1).to.deep.equal({ art: 'licht', titel: 'Decke', an: true, hell: 50, schreibbar: true });
        expect(daten.abonniert.size).to.equal(6);

        gesendet.length = 0;
        v.zustandGeaendert('zigbee.0.a.humidity', { val: 71, ts: 2 }); // gleicher Text: nichts
        v.zustandGeaendert('hue.0.steckdose.on', { val: true, ts: 3 });
        await warte(30);
        expect(gesendet).to.deep.equal([
            { t: 'aenderung', inhalte: { k0: { art: 'schalter', titel: 'Steckdose', an: true, schreibbar: true } } },
        ]);
    });

    it('nimmt für Zeilen ohne eigenen Namen den Namen des Bluetooth-Sensors und folgt dem Umbenennen', async () => {
        const dp = 'myzel-displays.0.ble.a4c1380000aa.temperatur';
        const e = vorgabe();
        e.start[1] = { ...leereQuelle('messwerte'), titel: 'Smart Home' };
        e.start[1].zeilen[0] = { name: '', dp, dp2: '', erreichbar: '' };
        e.start[1].zeilen[1] = { name: 'Eigener', dp, dp2: '', erreichbar: '' };
        const { v, daten, gesendet, ziel } = aufbau(e);
        daten.werte.set(dp, { val: 21.5, ts: 1 });
        daten.infos.set(dp, { name: 'Temperatur', geraet: 'Balkon', einheit: '°C', schreibbar: false });
        await v.angemeldet('tab5-e30d86', ziel);
        const zeilen = (i: Record<string, unknown>): string[] =>
            (i.p1 as { zeilen: { name: string }[] }).zeilen.map(z => z.name);
        expect(zeilen(inhalte(gesendet))).to.deep.equal(['Balkon', 'Eigener']);

        gesendet.length = 0;
        daten.infos.set(dp, { name: 'Temperatur', geraet: 'Terrasse', einheit: '°C', schreibbar: false });
        v.geraetGeaendert('myzel-displays.0.ble.a4c1380000bb.'); // anderer Sensor: nichts
        await warte(30);
        expect(gesendet).to.deep.equal([]);
        v.geraetGeaendert('myzel-displays.0.ble.a4c1380000aa.');
        await warte(30);
        expect(zeilen(inhalte(gesendet))).to.deep.equal(['Terrasse', 'Eigener']);
    });

    it('zeigt in der Laufschrift Nachrichten, Wetter oder beides', async () => {
        const tage = [
            { datum: '2026-12-13', name: 'Heute', max: 7, min: -2, regen: 60, h: 'regen' as const },
            { datum: '2026-12-14', name: 'Morgen', max: 5, min: 1, regen: null, h: 'heiter' as const },
        ];
        const e = vorgabe();
        e.tickerQuelle = 'wetter';
        const a = aufbau(e, { wetterTage: tage });
        await a.v.angemeldet('tab5-e30d86', a.ziel);
        expect(inhalte(a.gesendet).ticker).to.deep.equal({
            art: 'ticker',
            titel: 'Wetter',
            meldungen: [
                { quelle: 'Heute', titel: '7° / −2° · Regen 60 %', h: 'regen' },
                { quelle: 'Morgen', titel: '5° / 1°', h: 'heiter' },
            ],
        });
        // neues Wetter geht an die Laufschrift
        a.gesendet.length = 0;
        a.stand.wetterTage = [tage[1]];
        a.v.quelleGeaendert('wetter');
        await warte(30);
        expect((inhalte(a.gesendet).ticker as { meldungen: unknown[] }).meldungen).to.have.length(1);

        e.tickerQuelle = 'beides';
        const b = aufbau(e, { wetterTage: tage });
        await b.v.angemeldet('tab5-e30d86', b.ziel);
        const t = inhalte(b.gesendet).ticker as { titel: string; meldungen: { quelle: string }[] };
        expect(t.titel).to.equal('Wetter und Nachrichten');
        expect(t.meldungen.map(m => m.quelle)).to.deep.equal(['Heute', 'Morgen', 'tagesschau']);

        e.tickerQuelle = 'wetter';
        const c = aufbau(e, { wetterFehler: 'HTTP 503' });
        await c.v.angemeldet('tab5-e30d86', c.ziel);
        expect(inhalte(c.gesendet).ticker).to.deep.equal({
            art: 'ticker',
            titel: 'Wetter',
            meldungen: [],
            fehler: 'HTTP 503',
        });

        // reine Nachrichten wie bisher, ohne Titel; Wetter ändert sie nicht
        e.tickerQuelle = 'nachrichten';
        const d = aufbau(e, { wetterTage: tage });
        await d.v.angemeldet('tab5-e30d86', d.ziel);
        expect(inhalte(d.gesendet).ticker).to.deep.equal({
            art: 'ticker',
            meldungen: [{ quelle: 'tagesschau', titel: 'Schlagzeile' }],
        });
        d.gesendet.length = 0;
        d.v.quelleGeaendert('wetter');
        await warte(30);
        expect(inhalte(d.gesendet)).to.not.have.property('ticker');
    });

    it('zeigt in Nachrichten-Kacheln alle Quellen oder nur die gewählte', async () => {
        const e = vorgabe();
        e.kacheln = [
            { seite: 1, x: 1, y: 1, b: 4, h: 2, quelle: leereQuelle('nachrichten') },
            { seite: 1, x: 1, y: 3, b: 4, h: 2, quelle: { ...leereQuelle('nachrichten'), tafel: 'heise' } },
            { seite: 1, x: 1, y: 5, b: 4, h: 2, quelle: { ...leereQuelle('nachrichten'), tafel: 'fehlt' } },
        ];
        const { v, gesendet, ziel } = aufbau(e, {
            ticker: [
                { quelle: 'tagesschau', titel: 'Eins' },
                { quelle: 'heise', titel: 'Zwei' },
                { quelle: 'tagesschau', titel: 'Drei' },
            ],
        });
        await v.angemeldet('tab5-e30d86', ziel);
        const i = inhalte(gesendet);
        expect((i.k0 as { meldungen: unknown[] }).meldungen).to.have.length(3);
        expect(i.k1).to.deep.equal({
            art: 'nachrichten',
            titel: 'heise',
            meldungen: [{ quelle: 'heise', titel: 'Zwei' }],
        });
        expect(i.k2).to.deep.include({ meldungen: [], fehler: 'Keine Meldungen von fehlt' });
    });

    it('schreibt Ereignisse nur auf eigene, beschreibbare Datenpunkte und quittiert', async () => {
        const e = vorgabe();
        e.start[1] = { ...leereQuelle('schalter'), dp: 'hue.0.steckdose.on' };
        e.kacheln = [
            { seite: 1, x: 1, y: 1, b: 1, h: 1, quelle: { ...leereQuelle('licht'), dp: 'a.on', dp2: 'a.level' } },
        ];
        const { v, daten, gesendet, ziel } = aufbau(e);
        daten.infos.set('hue.0.steckdose.on', { name: 'Steckdose', typ: 'boolean', schreibbar: true });
        daten.infos.set('a.on', { name: 'Licht', typ: 'boolean', schreibbar: false });
        daten.infos.set('a.level', { name: 'Stufe', typ: 'number', min: 0, max: 254, schreibbar: true });
        await v.angemeldet('tab5-e30d86', ziel);
        gesendet.length = 0;
        v.nachricht('tab5-e30d86', { t: 'ereignis', n: 1, inhalt: 'p1', setze: { an: true } });
        v.nachricht('tab5-e30d86', { t: 'ereignis', n: 2, inhalt: 'k0', setze: { an: true } });
        v.nachricht('tab5-e30d86', { t: 'ereignis', n: 3, inhalt: 'k0', setze: { hell: 50 } });
        v.nachricht('tab5-e30d86', { t: 'ereignis', n: 4, inhalt: 'p0', setze: { an: true } });
        await warte(10);
        gesendet.sort((a, b) => (a.n as number) - (b.n as number));
        expect(gesendet).to.deep.equal([
            { t: 'quittung', n: 1, ok: true },
            { t: 'quittung', n: 2, ok: false, text: 'nur lesbar' },
            { t: 'quittung', n: 3, ok: true },
            { t: 'quittung', n: 4, ok: false, text: 'nicht steuerbar' },
        ]);
        expect(daten.geschrieben).to.deep.equal([
            ['hue.0.steckdose.on', true],
            ['a.level', 127],
        ]);
    });

    it('rechnet Weißton, Farbe, Thermostat, Rollladen und Nachrichten und schreibt sie zurück', async () => {
        const e = vorgabe();
        const k = (
            x: number,
            quelle: DisplayEinstellungen['kacheln'][number]['quelle'],
        ): DisplayEinstellungen['kacheln'][number] => ({
            seite: 1,
            x,
            y: 1,
            b: 1,
            h: 1,
            quelle,
        });
        e.kacheln = [
            k(1, { ...leereQuelle('licht'), dp: 'l.on', dp2: 'l.hell', dp3: 'l.ct', dp4: 'l.rgb' }),
            k(2, { ...leereQuelle('thermostat'), dp: 'h.ist', dp2: 'h.soll' }),
            k(3, { ...leereQuelle('rollladen'), titel: 'Küche', dp: 'r.pos', dp2: 'r.stopp' }),
            k(4, leereQuelle('nachrichten')),
            { ...k(1, { ...leereQuelle('thermostat'), titel: 'Flur', dp2: 'h.soll', tafel: 'regler' }), y: 2 },
        ];
        const { v, daten, gesendet, ziel } = aufbau(e);
        const setze = (dp: string, val: unknown, info: Partial<Datenpunktinfo>): void => {
            daten.werte.set(dp, { val, ts: 1 });
            daten.infos.set(dp, { name: dp, schreibbar: true, ...info });
        };
        setze('l.on', true, { typ: 'boolean' });
        setze('l.hell', 100, { typ: 'number' });
        setze('l.ct', 4600, { typ: 'number', einheit: 'K', min: 2700, max: 6500 });
        setze('l.rgb', '#FF8000', { typ: 'string' });
        setze('h.ist', 20.6, { typ: 'number', einheit: '°C', schreibbar: false });
        setze('h.soll', 21, { typ: 'number', einheit: '°C', min: 5, max: 30, name: 'Heizung Bad' });
        setze('r.pos', 30, { typ: 'number', min: 0, max: 100 });
        setze('r.stopp', false, { typ: 'boolean' });
        await v.angemeldet('tab5-e30d86', ziel);
        const i = inhalte(gesendet);
        expect(i.k0).to.deep.equal({
            art: 'licht',
            titel: 'l.on',
            an: true,
            hell: 100,
            weiss: 50,
            kelvin: 4600,
            farbe: '#ff8000',
            schreibbar: true,
        });
        expect(i.k1).to.deep.equal({
            art: 'thermostat',
            titel: 'Heizung Bad',
            ist: 20.6,
            soll: 21,
            min: 5,
            max: 30,
            schritt: 0.5,
            einheit: '°C',
            schreibbar: true,
        });
        expect(i.k4).to.deep.include({ art: 'thermostat', titel: 'Flur', ist: null, soll: 21, regler: true });
        expect(i.k2).to.deep.equal({ art: 'rollladen', titel: 'Küche', position: 30, stopp: true, schreibbar: true });
        expect(i.k3).to.deep.equal({
            art: 'nachrichten',
            titel: 'Nachrichten',
            meldungen: [{ quelle: 'tagesschau', titel: 'Schlagzeile' }],
        });
        gesendet.length = 0;
        const setzen = [
            { inhalt: 'k0', setze: { weiss: 0 } },
            { inhalt: 'k0', setze: { farbe: '#00ff00' } },
            { inhalt: 'k1', setze: { soll: 35 } },
            { inhalt: 'k2', setze: { position: 100 } },
            { inhalt: 'k2', setze: { stopp: true as const } },
            { inhalt: 'k1', setze: { position: 10 } },
            { inhalt: 'k3', setze: { an: true } },
        ];
        setzen.forEach((x, n) => v.nachricht('tab5-e30d86', { t: 'ereignis', n: n + 1, ...x }));
        await warte(10);
        gesendet.sort((a, b) => (a.n as number) - (b.n as number));
        expect(gesendet.map(g => [g.ok, g.text])).to.deep.equal([
            [true, undefined],
            [true, undefined],
            [true, undefined],
            [true, undefined],
            [true, undefined],
            [false, 'Feld nicht beschreibbar'],
            [false, 'nicht steuerbar'],
        ]);
        expect(daten.geschrieben).to.deep.equal([
            ['l.ct', 2700],
            ['l.rgb', '#00ff00'],
            ['h.soll', 30],
            ['r.pos', 100],
            ['r.stopp', true],
        ]);
    });

    it('schickt Befehle und wartet auf die Quittung', async () => {
        const { v, gesendet, ziel } = aufbau(vorgabe());
        await v.angemeldet('tab5-e30d86', ziel);
        const antwort = v.befehl('tab5-e30d86', { helligkeit: 40 });
        const b = gesendet.at(-1) as { t: string; n: number };
        expect(b).to.deep.equal({ t: 'befehl', n: 1, helligkeit: 40 });
        v.nachricht('tab5-e30d86', { t: 'quittung', n: b.n, ok: true });
        expect(await antwort).to.deep.equal({ ok: true, text: undefined });
        expect(await v.befehl('fremd-000000', { an: true })).to.deep.include({ ok: false });
    });

    it('weckt über den Bewegungsmelder und gibt BLE-Werte nur mit eingeschaltetem Proxy weiter', async () => {
        const e = vorgabe();
        e.anzeige.weckDp = 'hm.0.flur.bewegung';
        e.anzeige.kameraSensor = true;
        e.anzeige.ble = true;
        const { v, gesendet, ziel, daten, bles } = aufbau(e);
        await v.angemeldet('tab5-e30d86', ziel);
        expect((gesendet[0].anzeige as Record<string, unknown>).sensoren).to.deep.equal({
            bewegungWeckt: true,
            kamera: true,
            anwesenheitWeckt: true,
            autoHelligkeit: false,
            geraeusch: false,
            ble: true,
            bleDurchreiche: false,
        });
        await warte(20);
        expect(daten.abonniert.has('hm.0.flur.bewegung')).to.equal(true);
        gesendet.length = 0;
        v.zustandGeaendert('hm.0.flur.bewegung', { val: false, ts: 1 });
        expect(gesendet).to.have.length(0);
        v.zustandGeaendert('hm.0.flur.bewegung', { val: true, ts: 2 });
        const b = gesendet.at(-1) as { t: string; n: number };
        expect(b).to.deep.include({ t: 'befehl', wecken: true });
        v.nachricht('tab5-e30d86', { t: 'quittung', n: b.n, ok: true });
        const geraet = { mac: 'a4c1380a1b2c', rssi: -70, typ: 'pvvx' as const, werte: { temperatur: 21.4 } };
        v.nachricht('tab5-e30d86', { t: 'ble', geraete: [geraet] });
        expect(bles).to.deep.equal([[geraet]]);
        e.anzeige.ble = false;
        e.anzeige.zeitplan = false;
        await v.einstellungenGeaendert('tab5-e30d86');
        v.nachricht('tab5-e30d86', { t: 'ble', geraete: [geraet] });
        expect(bles).to.have.length(1);
        gesendet.length = 0;
        v.zustandGeaendert('hm.0.flur.bewegung', { val: true, ts: 3 });
        expect(gesendet.filter(n => n.t === 'befehl')).to.have.length(0);
    });

    it('schickt bei geänderten Einstellungen einen neuen Aufbau, bei gleichen nichts', async () => {
        let e = vorgabe();
        const daten = aufbau(e);
        const v = new Verteiler({
            daten: daten.daten,
            log: still,
            quellen: () => daten.stand,
            einstellungen: () => Promise.resolve(structuredClone(e)),
            entschluessele: t => t,
            messwerte: () => undefined,
            verzoegerungMs: 5,
        });
        await v.angemeldet('tab5-e30d86', daten.ziel);
        daten.gesendet.length = 0;
        await v.einstellungenGeaendert('tab5-e30d86');
        expect(daten.gesendet).to.have.length(0);
        e = { ...e, ticker: false };
        await v.einstellungenGeaendert('tab5-e30d86');
        expect(daten.gesendet[0]).to.include({ t: 'stand', ticker: null });
    });
});

describe('Einstellungen der Anzeige', () => {
    it('liest Unbrauchbares als Vorgabe', () => {
        const e = einstellungenAus({
            start: [{ art: 'gibtsnicht' }, { art: 'text', dp: 'a b' }],
            anzeige: { helligkeit: 300, werktagVon: '25:00', startNachSek: -5 },
        });
        expect(e.start[0].art).to.equal('wetter');
        expect(e.start[1]).to.deep.include({ art: 'text', dp: '' });
        expect(e.anzeige.helligkeit).to.equal(60);
        expect(e.anzeige.werktagVon).to.equal('06:00');
        expect(e.anzeige.startNachSek).to.equal(60);
        expect(e.tickerQuelle).to.equal('nachrichten');
        expect(einstellungenAus({ tickerQuelle: 'wetter' }).tickerQuelle).to.equal('wetter');
        expect(einstellungenAus({ tickerQuelle: 'quatsch' }).tickerQuelle).to.equal('nachrichten');
        // gespeichert vor 0.1.5: ohne das Feld gilt die Vorgabe
        expect(einstellungenAus({ anzeige: { helligkeit: 40 } }).anzeige.startNachSek).to.equal(60);
        expect(einstellungenAus({ anzeige: { startNachSek: 0 } }).anzeige.startNachSek).to.equal(0);
    });

    it('rechnet den Zeitplan in halbe Stunden', () => {
        expect(halbstunden('06:00', '23:00')).to.equal(
            (((1n << 46n) - 1n) & ~((1n << 12n) - 1n)).toString(16).padStart(12, '0'),
        );
        expect(halbstunden('22:00', '06:00')).to.equal(
            (((1n << 12n) - 1n) | (((1n << 48n) - 1n) & ~((1n << 44n) - 1n))).toString(16).padStart(12, '0'),
        );
        expect(wochenplan({ ...vorgabe().anzeige, zeitplan: false })).to.equal(null);
        expect(wochenplan(vorgabe().anzeige)).to.have.length(7);
    });

    it('übersteht den Weg durch das Formular', () => {
        const e = vorgabe();
        e.start[1] = { ...leereQuelle('messwerte'), titel: 'Smart Home' };
        e.start[1].zeilen[0] = { name: 'Aussen', dp: 'a.t', dp2: 'a.h', erreichbar: 'a.e' };
        e.seitentitel = ['Licht'];
        e.kacheln = [
            {
                seite: 1,
                x: 2,
                y: 3,
                b: 2,
                h: 1,
                quelle: { ...leereQuelle('licht'), titel: 'Decke', dp: 'l.on', dp2: 'l.hell', dp3: 'l.ct', dp4: 'l.f' },
            },
            { seite: 2, x: 1, y: 1, b: 2, h: 2, quelle: { ...leereQuelle('thermostat'), dp: 'h.i', dp2: 'h.s' } },
            { seite: 2, x: 3, y: 1, b: 2, h: 3, quelle: { ...leereQuelle('nachrichten'), tafel: 'tagesschau' } },
            { seite: 2, x: 1, y: 3, b: 2, h: 1, quelle: { ...leereQuelle('abfall'), titel: 'Gelb', tafel: 'gelb' } },
            {
                seite: 3,
                x: 1,
                y: 1,
                b: 4,
                h: 1,
                quelle: {
                    ...leereQuelle('messwerte'),
                    titel: 'Bad',
                    zeilen: [
                        { name: 'Bad', dp: 'm.t', dp2: 'm.h', erreichbar: '' },
                        ...leereQuelle('messwerte').zeilen.slice(1),
                    ],
                },
            },
        ];
        e.start[3] = { ...leereQuelle('licht'), dp: 's.on', dp3: 's.ct' };
        e.anzeige.kameraPasswort = 'verschluesselt';
        e.anzeige.startNachSek = 0;
        const { data, schema } = formular(e, [], undefined, undefined, [], ['tagesschau', 'heise']);
        expect(data.kameraPasswort).to.equal('');
        // Kacheln im Akkordeon: nur die Felder der eigenen Art, Kopf mit Nummer wie in der Vorschau
        const kacheln = data.kacheln as Record<string, unknown>[];
        expect(kacheln[0]).to.deep.include({
            kopf: '1 · Licht „Decke“ · Seite 1, Spalte 2, Zeile 3',
            licht_dp3: 'l.ct',
        });
        expect(kacheln[1]).to.deep.include({ thermostat_dp: 'h.i', thermostat_dp2: 'h.s', bedienung: 'knoepfe' });
        expect(kacheln[2]).to.deep.include({ feed: 'tagesschau' });
        const akkordeon = JSON.stringify(schema);
        expect(akkordeon).to.include('"type":"accordion"').and.include('"value":"heise"');
        // Felder anderer Arten zählen nicht, auch wenn sie noch gefüllt sind
        const mitResten = structuredClone(data);
        (mitResten.kacheln as Record<string, unknown>[])[1].licht_dp = 'rest';
        const zurueck = einstellungenAus(ausFormular(mitResten, e, t => `v(${t})`));
        expect(zurueck).to.deep.equal(e);
        const mitKennwort = ausFormular({ ...data, kameraPasswort: 'neu' }, e, t => `v(${t})`);
        expect(mitKennwort.anzeige.kameraPasswort).to.equal('v(neu)');
        // Regler statt Knöpfen: hin und zurück
        const mitRegler = structuredClone(data);
        (mitRegler.kacheln as Record<string, unknown>[])[1].bedienung = 'regler';
        const regler = einstellungenAus(ausFormular(mitRegler, e, t => t));
        expect(regler.kacheln[1].quelle.tafel).to.equal('regler');
        expect((formular(regler, []).data.kacheln as Record<string, unknown>[])[1].bedienung).to.equal('regler');
    });

    it('wählt Ansichten für Sonne und Mond, Mond nur auf der Startseite', () => {
        const e = vorgabe();
        const { data, schema } = formular(e, []);
        expect(data).to.include({ p2_sonne: 'zeiten', p1_mond: 'phase' });
        const json = JSON.stringify(schema);
        expect(json).to.include('"p2_sonne"').and.include('"p1_mond"').and.include('"value":"himmel"');
        // Kacheln bieten den Mond nicht an
        const kachelArt = JSON.stringify((schema as unknown as { items: Record<string, unknown> }).items._seiten);
        expect(kachelArt).not.to.include('"value":"mond"');
        const geaendert = { ...data, p1_art: 'mond', p1_mond: 'woche', p2_sonne: 'ring' };
        const zurueck = einstellungenAus(ausFormular(geaendert, e, t => t));
        expect(zurueck.start[1]).to.deep.include({ art: 'mond', tafel: 'woche' });
        expect(zurueck.start[2]).to.deep.include({ art: 'sonne', tafel: 'ring' });
        const wieder = formular(zurueck, []).data;
        expect(wieder).to.include({ p1_mond: 'woche', p2_sonne: 'ring' });
        // Auf- und Untergang bleibt ohne Angabe
        const bisher = einstellungenAus(ausFormular({ ...data, p2_sonne: 'zeiten' }, e, t => t));
        expect(bisher.start[2].tafel).to.equal('');
    });
});

describe('Formate und Befehle', () => {
    it('formatiert Werte wie die Anzeige', () => {
        expect(formatiere(6.63, { name: '', einheit: '°C', schreibbar: false })).to.equal('6,6°');
        expect(formatiere(1234.5, { name: '', einheit: 'W', schreibbar: false })).to.equal('1235 W');
        expect(formatiere(true, { name: '', schreibbar: false })).to.equal('an');
        expect(formatiere(1, { name: '', texte: { 1: 'offen' }, schreibbar: false })).to.equal('offen');
        expect(formatiere(null, undefined)).to.equal('–');
        expect(aufProzent(127, { name: '', min: 0, max: 254, schreibbar: true })).to.equal(50);
        expect(ausProzent(100, { name: '', min: 0, max: 254, schreibbar: true })).to.equal(254);
        expect(ausProzent(50, { name: '', min: 0, max: 1, schreibbar: true })).to.equal(0.5);
    });

    it('rechnet Weißton in Kelvin, Mired und Prozent', () => {
        const kelvin: Datenpunktinfo = { name: '', einheit: 'K', min: 2000, max: 6000, schreibbar: true };
        expect(weissAus(4000, kelvin)).to.deep.equal({ weiss: 50, kelvin: 4000 });
        expect(weissZu(100, kelvin)).to.equal(6000);
        const mired: Datenpunktinfo = { name: '', einheit: 'mired', min: 153, max: 500, schreibbar: true };
        expect(weissAus(500, mired)).to.deep.equal({ weiss: 0, kelvin: 2000 });
        expect(weissZu(100, mired)).to.equal(153);
        const prozent: Datenpunktinfo = { name: '', min: 0, max: 100, schreibbar: true };
        expect(weissAus(25, prozent)).to.deep.equal({ weiss: 25, kelvin: null });
        expect(weissZu(25, prozent)).to.equal(25);
        expect(weissAus(5000, undefined)?.weiss).to.equal(61); // Vorgabe 2700 bis 6500 K
        expect(weissAus('kaputt', kelvin)).to.equal(null);
    });

    it('rechnet Farben aus Text, Farbton und Zahl', () => {
        const text: Datenpunktinfo = { name: '', typ: 'string', schreibbar: true };
        const farbton: Datenpunktinfo = { name: '', typ: 'number', min: 0, max: 360, schreibbar: true };
        const zahl: Datenpunktinfo = { name: '', typ: 'number', schreibbar: true };
        expect(farbeAus('#AbC', text)).to.equal('#aabbcc');
        expect(farbeAus('ff0000', text)).to.equal('#ff0000');
        expect(farbeAus('rot', text)).to.equal(null);
        expect(farbeAus(120, farbton)).to.equal('#00ff00');
        expect(farbeAus(0x0000ff, zahl)).to.equal('#0000ff');
        expect(farbeZu('#00ff00', farbton)).to.equal(120);
        expect(farbeZu('#0000ff', zahl)).to.equal(255);
        expect(farbeZu('#FF0000', text)).to.equal('#ff0000');
    });

    it('legt Werte von Bluetooth-Sensoren nur für gültige Adressen und bekannte Werte an', () => {
        const g = {
            mac: 'a4c1380a1b2c',
            rssi: -70,
            typ: 'bthome' as const,
            werte: { temperatur: 21.4, feuchte: NaN, unbekannt: 3 } as Record<string, number>,
        };
        expect(bleWerte('tab5-e30d86', g, 5)).to.deep.equal({
            rssi: -70,
            display: 'tab5-e30d86',
            zuletzt: 5,
            temperatur: 21.4,
        });
        expect(bleWerte('tab5-e30d86', { ...g, mac: '../x' }, 5)).to.equal(undefined);
    });

    it('macht aus geschriebenen Datenpunkten Befehle', () => {
        expect(befehlAus('anzeige.helligkeit', 140)).to.deep.equal({ helligkeit: 100 });
        expect(befehlAus('anzeige.helligkeit', 'x')).to.equal(undefined);
        expect(befehlAus('radio.sender', -1)).to.deep.equal({ radio: { sender: -1 } });
        expect(befehlAus('radio.durchsage', 'https://example.org/gong.mp3')).to.deep.equal({
            durchsage: { url: 'https://example.org/gong.mp3' },
        });
        expect(befehlAus('radio.durchsage', '{"url":"http://example.org/a.mp3","lautstaerke":140}')).to.deep.equal({
            durchsage: { url: 'http://example.org/a.mp3', lautstaerke: 100 },
        });
        expect(befehlAus('radio.durchsage', 'file:///etc/passwd')).to.equal(undefined);
        expect(befehlAus('radio.durchsage', '{kaputt')).to.equal(undefined);
        expect(befehlAus('anzeige.neustart', true)).to.deep.equal({ neustart: true });
        expect(befehlAus('info.firmware', '1')).to.equal(undefined);
        expect(meldungAus('Hallo')).to.deep.equal({ titel: 'Meldung', text: 'Hallo' });
        expect(meldungAus('{"titel":"Post","text":"Paket da","dauer":30}')).to.deep.equal({
            titel: 'Post',
            text: 'Paket da',
            dauer: 30,
        });
        expect(meldungAus('')).to.equal(null);
        expect(datenpunkteAus({ rssi: -50, akku: null, bewegt: 1_800_000_000, radio: { sender: 1 } })).to.deep.equal({
            'messwerte.rssi': -50,
            'messwerte.akku': null,
            'messwerte.bewegt': 1_800_000_000_000,
            'radio.sender': 1,
            'radio.titel': '',
        });
    });
});

describe('Bluetooth-Suche', () => {
    const ergebnis = {
        t: 'bleSuche' as const,
        sek: 30,
        geraete: [
            {
                mac: 'a4c1380a0b0c',
                name: 'LYWSD03MMC',
                rssi: -48,
                format: 'xiaomi-verschluesselt' as const,
                produkt: 0x055b,
            },
            { mac: '3c2ef5000001', rssi: -70, format: 'bthome' as const },
        ],
    };

    it('schickt den Befehl, wartet auf das Ergebnis und prüft es nach Schema', async () => {
        const e = vorgabe();
        e.anzeige.ble = true;
        const { v, gesendet, ziel } = aufbau(e);
        await v.angemeldet('tab5-e30d86', ziel);
        const suche = v.bleSuche('tab5-e30d86', 30);
        await new Promise(r => setImmediate(r));
        const b = gesendet.at(-1) as { t: string; n: number };
        expect(b).to.deep.equal({ t: 'befehl', n: b.n, bleSuche: 30 });
        expect(await v.bleSuche('tab5-e30d86', 30)).to.deep.include({ ok: false, text: 'Suche läuft schon' });
        v.nachricht('tab5-e30d86', { t: 'quittung', n: b.n, ok: true });
        await new Promise(r => setImmediate(r));
        expect(displayPruefer().pruefe(ergebnis)).to.deep.equal([]);
        v.nachricht('tab5-e30d86', ergebnis);
        expect(await suche).to.deep.equal({ ok: true, geraete: ergebnis.geraete });
        // danach ist eine neue Suche möglich
        const zweite = v.bleSuche('tab5-e30d86', 30);
        await new Promise(r => setImmediate(r));
        const b2 = gesendet.at(-1) as { n: number };
        v.nachricht('tab5-e30d86', { t: 'quittung', n: b2.n, ok: false, text: 'Bluetooth startet noch' });
        expect(await zweite).to.deep.equal({ ok: false, text: 'Bluetooth startet noch' });
        v.beende();
    });

    it('sucht nur mit eingeschaltetem Proxy und nur bei verbundenen Displays', async () => {
        const { v, ziel } = aufbau(vorgabe());
        await v.angemeldet('tab5-e30d86', ziel);
        expect(await v.bleSuche('tab5-e30d86', 30)).to.deep.equal({ ok: false, text: 'Bluetooth-Proxy ist aus' });
        expect(await v.bleSuche('fremd-000000', 30)).to.deep.include({ ok: false });
        v.beende();
    });

    it('lehnt kaputte Ergebnisse nach Schema ab', () => {
        const p = displayPruefer();
        expect(p.pruefe({ ...ergebnis, geraete: [{ mac: 'xx', rssi: 0, format: 'bthome' }] })).to.not.deep.equal([]);
        expect(
            p.pruefe({ ...ergebnis, geraete: [{ mac: 'a4c1380a0b0c', rssi: -40, format: 'handy' }] }),
        ).to.not.deep.equal([]);
        expect(
            p.pruefe({
                t: 'ble',
                geraete: [{ mac: 'a4c1380a0b0c', rssi: -40, typ: 'xiaomi', werte: { temperatur: 21.5 } }],
            }),
        ).to.deep.equal([]);
    });

    it('beschreibt Funde mit Modell und dem, was zu tun ist', () => {
        const x = fundBeschreiben(ergebnis.geraete[0], 'myzel-displays.0');
        expect(x.titel).to.equal('LYWSD03MMC');
        expect(x.lesbar).to.equal(false);
        expect(x.zeile.de).to.equal('A4:C1:38:0A:0B:0C · -48 dBm · Xiaomi verschlüsselt');
        expect(x.hinweis.de).to.include('pvvx');
        const b = fundBeschreiben(ergebnis.geraete[1], 'myzel-displays.0');
        expect(b).to.deep.include({ titel: 'Sensor', lesbar: true });
        expect(b.hinweis.de).to.equal('Wird gemeldet unter myzel-displays.0.ble.3c2ef5000001');
        const u = fundBeschreiben(
            { mac: 'a4c1380a0b0c', name: 'Bad', rssi: -60, format: 'xiaomi-verschluesselt', produkt: 0x1234 },
            'm.0',
        );
        expect(u.titel).to.equal('Bad · Xiaomi 0x1234');
        expect(u.hinweis.de).to.include('ohne Schlüssel');
        expect(macText('a4c1380a0b0c')).to.equal('A4:C1:38:0A:0B:0C');
        const r = fundBeschreiben(
            { mac: '2c1900000001', rssi: -90, format: 'xiaomi-ohne-werte', produkt: 0x5196 },
            'm.0',
        );
        expect(r.hinweis.de).to.include('vermutlich kein Sensor');
        const t = fundBeschreiben(
            { mac: 'a4c1380a0b0c', rssi: -50, format: 'xiaomi-ohne-werte', produkt: 0x01aa },
            'm.0',
        );
        expect(t.hinweis.de).to.include('länger suchen');
    });
});

describe('Bluetooth-Probe', () => {
    const auftrag = { name: 'S1-', daten: ['EBQAAA'], warten_ms: 1500 };
    const ergebnis = {
        t: 'bleProbe' as const,
        ok: true,
        text: 'fertig',
        name: 'S1-TEST',
        rssi: -61,
        mtu: 247,
        ms: { suche: 820, verbinden: 640, dienste: 310, senden: 4, gesamt: 3400 },
        bytes: 4,
        dienst: '0000ffe0-0000-1000-8000-00805f9b34fb',
        schreiben: '0000ffe1-0000-1000-8000-00805f9b34fb',
        melden: '0000ffe1-0000-1000-8000-00805f9b34fb',
        meldungenAn: true,
        meldungen: ['AQID'],
        intern: { vorher: 140_000, tief: 118_000 },
        radio: false,
    };

    it('schickt den Befehl nach Schema, wartet auf das Ergebnis und gibt es ohne t zurück', async () => {
        const e = vorgabe();
        e.anzeige.ble = true;
        e.anzeige.bleDurchreiche = true;
        const { v, gesendet, ziel } = aufbau(e);
        await v.angemeldet('tab5-e30d86', ziel);
        const probe = v.bleProbe('tab5-e30d86', auftrag);
        await new Promise(r => setImmediate(r));
        const b = gesendet.at(-1) as { t: string; n: number };
        expect(b).to.deep.equal({ t: 'befehl', n: b.n, bleProbe: auftrag });
        expect(pruefer.pruefe(b)).to.deep.equal([]);
        expect(await v.bleProbe('tab5-e30d86', auftrag)).to.deep.include({
            ok: false,
            text: 'Bluetooth-Probe läuft schon',
        });
        v.nachricht('tab5-e30d86', { t: 'quittung', n: b.n, ok: true });
        await new Promise(r => setImmediate(r));
        expect(displayPruefer().pruefe(ergebnis)).to.deep.equal([]);
        v.nachricht('tab5-e30d86', ergebnis);
        const { t: _t, ...ohneT } = ergebnis;
        expect(await probe).to.deep.equal({ ok: true, text: 'fertig', ergebnis: ohneT });
        // abgelehnt vom Display
        const zweite = v.bleProbe('tab5-e30d86', auftrag);
        await new Promise(r => setImmediate(r));
        const b2 = gesendet.at(-1) as { n: number };
        v.nachricht('tab5-e30d86', { t: 'quittung', n: b2.n, ok: false, text: 'Bluetooth ist belegt' });
        expect(await zweite).to.deep.equal({ ok: false, text: 'Bluetooth ist belegt' });
        v.beende();
    });

    it('nur mit eingeschaltetem Proxy und nur bei verbundenen Displays', async () => {
        const { v, ziel } = aufbau(vorgabe());
        await v.angemeldet('tab5-e30d86', ziel);
        expect(await v.bleProbe('tab5-e30d86', auftrag)).to.deep.equal({ ok: false, text: 'Bluetooth-Proxy ist aus' });
        expect(await v.bleProbe('fremd-000000', auftrag)).to.deep.include({ ok: false });
        v.beende();
        const e = vorgabe();
        e.anzeige.ble = true;
        const b = aufbau(e);
        await b.v.angemeldet('tab5-e30d86', b.ziel);
        expect(await b.v.bleProbe('tab5-e30d86', auftrag)).to.deep.equal({
            ok: false,
            text: 'Bluetooth-Durchreiche ist an diesem Display aus',
        });
        b.v.beende();
    });

    it('Schema: Aufträge ohne Adressen, Grenzen für Blöcke und Ergebnis', () => {
        const befehl = (p: object): object => ({ t: 'befehl', n: 1, bleProbe: p });
        expect(pruefer.pruefe(befehl({ name: 'S1-' }))).to.deep.equal([]);
        expect(pruefer.pruefe(befehl({ name: 'S1-', bevorzugt: [{ dienst: 'ffe0', merkmal: 'ffe1' }] }))).to.deep.equal(
            [],
        );
        expect(pruefer.pruefe(befehl({ name: '' }))).to.not.deep.equal([]);
        expect(pruefer.pruefe(befehl({ name: 'S1-', mac: 'aabbccddeeff' }))).to.not.deep.equal([]);
        expect(pruefer.pruefe(befehl({ name: 'S1-', daten: ['A'.repeat(684)] }))).to.not.deep.equal([]);
        expect(pruefer.pruefe(befehl({ name: 'S1-', daten: Array(9).fill('AQID') }))).to.not.deep.equal([]);
        expect(pruefer.pruefe(befehl({ name: 'S1-', daten: ['AQ=='] }))).to.not.deep.equal([]);
        expect(pruefer.pruefe(befehl({ name: 'S1-', warten_ms: 5001 }))).to.not.deep.equal([]);
        expect(pruefer.pruefe(befehl({ name: 'S1-', dienst: 'kein-uuid' }))).to.not.deep.equal([]);
        const p = displayPruefer();
        expect(p.pruefe({ ...ergebnis, mac: 'aabbccddeeff' })).to.not.deep.equal([]);
        expect(p.pruefe({ ...ergebnis, meldungen: Array(17).fill('AQID') })).to.not.deep.equal([]);
        expect(p.pruefe({ ...ergebnis, bytes: 4097 })).to.not.deep.equal([]);
    });
});
