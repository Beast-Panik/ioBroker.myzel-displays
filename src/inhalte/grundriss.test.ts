import { expect } from 'chai';
import { ausFormular, formular } from '../admin/anzeigeformular';
import { vorschauSvg } from '../admin/vorschau';
import { adapterPruefer } from '../displays/dienst';
import { einstellungenAus, vorgabe } from './einstellungen';
import {
    type Geraetezeile,
    type Raummitglied,
    gedreht,
    geraetErkennen,
    gruppenInstanzen,
    istBewegung,
    istPraesenz,
    planAus,
    raumPassend,
    raumgeraeteAus,
    vorschlag,
} from './grundriss';
import { Verteiler } from './verteiler';

// Erfundene Wohnung: links Wohnzimmer, rechts Bad, 6 × 4 m
const PLAN = {
    version: 1,
    einheit: 'm',
    breite: 6,
    hoehe: 4,
    raeume: [
        { id: 'wohnzimmer', name: 'Wohnzimmer', umriss: [[0.2, 0.2], [3.9, 0.2], [3.9, 3.8], [0.2, 3.8]] }, // prettier-ignore
        { id: 'bad', name: 'Bad', umriss: [[4, 0.2], [5.8, 0.2], [5.8, 3.8], [4, 3.8]], beschriftung: [5, 1] }, // prettier-ignore
    ],
    waende: { aussenkante: [[0, 0], [6, 0], [6, 4], [0, 4]] }, // prettier-ignore
    tueren: [{ id: 'bad', oeffnung: { x: 3.9, y: 1, breite: 0.1, hoehe: 0.8 } }],
    fenster: [{ id: 'w', oeffnung: { x: 0, y: 1, breite: 0.2, hoehe: 2 } }],
};
const text = JSON.stringify(PLAN);
const plan = planAus(text).plan!;
const z = (id: string, rolle: string, typ = 'number', schreibbar = true): Raummitglied['zustaende'][number] => ({
    id,
    rolle,
    typ,
    schreibbar,
});
const LAMPE: Raummitglied = {
    id: 'zigbee2mqtt.0.lampe',
    name: 'Lampe',
    zustaende: [
        z('zigbee2mqtt.0.lampe.state_toggle', 'button', 'boolean'),
        z('zigbee2mqtt.0.lampe.state', 'switch', 'boolean'),
        z('zigbee2mqtt.0.lampe.brightness', 'level.dimmer'),
        z('zigbee2mqtt.0.lampe.colortemp', 'level.color.temperature'),
    ],
};
const DOSE: Raummitglied = {
    id: 'shelly.0.dose',
    name: 'Dose',
    zustaende: [
        z('shelly.0.dose.Cloud.enabled', 'switch.enable', 'boolean'),
        z('shelly.0.dose.Relay0.Switch', 'switch', 'boolean'),
        z('shelly.0.dose.Relay0.temperatureC', 'value.temperature', 'number', false),
    ],
};
const HEIZUNG: Raummitglied = {
    id: 'bshb.0.raum',
    name: 'Heizung',
    zustaende: [
        z('bshb.0.raum.setpoint', 'level.temperature'),
        z('bshb.0.raum.summerMode', 'switch', 'boolean'),
        z('bshb.0.raum.ist', 'value.temperature'),
    ],
};
const FUEHLER: Raummitglied = {
    id: 'zigbee2mqtt.0.fuehler',
    name: 'Fühler',
    zustaende: [
        z('zigbee2mqtt.0.fuehler.temperature', 'value.temperature', 'number', false),
        z('zigbee2mqtt.0.fuehler.humidity', 'value.humidity', 'number', false),
    ],
};

describe('Grundriss', () => {
    const kachel = (drehung: string): unknown => ({
        seite: 1,
        x: 1,
        y: 1,
        b: 4,
        h: 3,
        quelle: { art: 'grundriss', tafel: drehung },
    });

    it('liest den Plan und nennt Fehler', () => {
        expect(plan.raeume.map(r => r.name)).to.deep.equal(['Wohnzimmer', 'Bad']);
        expect(plan.raeume[1].mitte).to.deep.equal([5, 1]);
        expect(planAus(`\uFEFF${text}`).plan).to.deep.equal(plan);
        expect(planAus('')).to.deep.equal({});
        expect(planAus('{').fehler).to.contain('JSON');
        expect(planAus(JSON.stringify({ ...PLAN, einheit: 'mm' })).fehler).to.contain('Metern');
        expect(planAus(JSON.stringify({ ...PLAN, waende: {} })).fehler).to.contain('aussenkante');
        expect(planAus(JSON.stringify({ ...PLAN, raeume: [PLAN.raeume[0], PLAN.raeume[0]] })).fehler).to.contain(
            'Raum 2',
        );
        expect(planAus(JSON.stringify({ ...PLAN, breite: 1e9 })).fehler).to.contain('breite');
        expect(planAus('null').fehler).to.be.a('string');
    });

    it('dreht in alle vier Richtungen', () => {
        const r = gedreht(plan, '90');
        expect([r.breite, r.hoehe]).to.deep.equal([4, 6]);
        // Fenster links kommt nach oben, das Bad rechts nach unten
        expect(r.fenster[0].y).to.equal(0);
        expect(r.raeume[1].mitte).to.deep.equal([3, 5]);
        expect(gedreht(plan, '180').raeume[1].mitte).to.deep.equal([1, 3]);
        expect(gedreht(plan, '270').raeume[1].mitte).to.deep.equal([1, 1]);
        expect(gedreht(gedreht(plan, '90'), '270').raeume[1].mitte).to.deep.equal([5, 1]);
        expect(gedreht(plan, 'quatsch')).to.deep.equal(plan);
    });

    it('erkennt Geräte an ihren Rollen', () => {
        expect(geraetErkennen(LAMPE)).to.deep.include({
            art: 'licht',
            dp: 'zigbee2mqtt.0.lampe.state',
            dp2: 'zigbee2mqtt.0.lampe.brightness',
            dp3: 'zigbee2mqtt.0.lampe.colortemp',
        });
        expect(geraetErkennen(DOSE)).to.deep.include({ art: 'schalter', dp: 'shelly.0.dose.Relay0.Switch' });
        expect(geraetErkennen(HEIZUNG)).to.deep.include({ art: 'thermostat', dp: 'bshb.0.raum.ist' });
        expect(geraetErkennen(FUEHLER)?.art).to.equal('messwerte');
        expect(geraetErkennen({ ...DOSE, id: 'alexa2.0.dose' })).to.equal(undefined);
        expect(geraetErkennen({ ...FUEHLER, id: 'myzel-displays.0.displays.x' })).to.equal(undefined);
        expect(geraetErkennen({ ...FUEHLER, id: 'myzel-displays.0.ble.x' })?.art).to.equal('messwerte');
    });

    it('ordnet Räume zu und lässt vorhandene Zeilen stehen', () => {
        expect(raumPassend({ id: 'bad', name: 'Bad' }, ['Küche', 'Badezimmer'])).to.equal('Badezimmer');
        expect(raumPassend({ id: 'buero', name: 'Büro' }, ['buero'])).to.equal('buero');
        expect(raumPassend({ id: 'flur', name: 'Flur' }, ['Küche'])).to.equal(undefined);
        const raeume = [{ name: 'Badezimmer', geraete: [DOSE, LAMPE, FUEHLER] }];
        const eins = vorschlag(plan, raeume, []);
        expect(eins.zeilen.map(x => x.art)).to.deep.equal(['messwerte', 'licht', 'schalter']);
        expect(eins.ohneRaum).to.deep.equal(['Wohnzimmer']);
        const eigene = eins.zeilen.map((x): Geraetezeile => ({ ...x, titel: 'meins' }));
        const zwei = vorschlag(plan, raeume, eigene);
        expect([zwei.neu, zwei.zeilen]).to.deep.equal([0, eigene]);
    });

    it('nimmt Gruppen statt ihrer Mitglieder', () => {
        const kopie = (id: string): Raummitglied => ({
            id,
            name: id,
            zustaende: LAMPE.zustaende.map(x => ({ ...x, id: x.id.replace(LAMPE.id, id) })),
        });
        const [gruppe, a, b, c] = ['group_3', '0xa', '0xb', '0xc'].map(x => kopie(`zigbee2mqtt.0.${x}`));
        // die Lampe a steht in einem anderen Raum als ihre Gruppe
        const raeume = [
            { name: 'Wohnzimmer', geraete: [gruppe, b, c] },
            { name: 'Bad', geraete: [a, FUEHLER] },
        ];
        expect(gruppenInstanzen(raeume)).to.deep.equal(['zigbee2mqtt.0']);
        expect(gruppenInstanzen([{ geraete: [a] }])).to.deep.equal([]);
        const mitglieder = new Map([['zigbee2mqtt.0.group_3', [a.id, b.id]]]);
        const dps = (r: { zeilen: Geraetezeile[] }): string[] => r.zeilen.map(x => x.dp);
        const r = vorschlag(plan, raeume, [], new Map([['zigbee2mqtt.0', mitglieder]]));
        expect(dps(r)).to.deep.equal([gruppe, c, FUEHLER].map(x => x.zustaende[x === FUEHLER ? 0 : 1].id));
        expect([r.inGruppen, r.unklar]).to.deep.equal([2, 0]);
        // Gruppe steht in keinem Raum: die Lampen bleiben einzeln
        const einzeln = vorschlag(plan, [{ name: 'Bad', geraete: [a] }], [], new Map([['zigbee2mqtt.0', mitglieder]]));
        expect(einzeln.neu).to.equal(1);
        // Gruppen nicht lesbar: lieber weglassen als doppelt, Fühler kommen trotzdem
        const ohne = vorschlag(plan, raeume, [], new Map([['zigbee2mqtt.0', undefined]]));
        expect(dps(ohne)).to.deep.equal([gruppe.zustaende[1].id, FUEHLER.zustaende[0].id]);
        expect(ohne.unklar).to.equal(3);
        // von Hand eingetragene Lampen bleiben
        const hand = vorschlag(plan, raeume, r.zeilen, new Map([['zigbee2mqtt.0', mitglieder]]));
        expect([hand.neu, hand.zeilen]).to.deep.equal([0, r.zeilen]);
    });

    it('begrenzt die Geräte je Raum', () => {
        const viele = Array.from({ length: 20 }, (_, i) => ({ raum: 'bad', art: 'schalter', dp: `a.0.${i}` }));
        expect(raumgeraeteAus(viele)).to.have.length(12);
        expect(raumgeraeteAus([{ raum: 'bad', art: 'wetter', dp: 'a' }, null, { art: 'licht' }])).to.deep.equal([]);
        expect(raumgeraeteAus('x')).to.deep.equal([]);
    });

    it('bleibt im Formular erhalten und steht in der Vorschau', () => {
        const e = { ...vorgabe(), kacheln: [kachel('270')] };
        const { data } = formular(einstellungenAus(e), []);
        const neu = einstellungenAus(ausFormular(data, einstellungenAus(e), t => t));
        expect(neu.kacheln[0].quelle).to.include({ art: 'grundriss', tafel: '270' });
        const svg = (p?: typeof plan): string =>
            Buffer.from(vorschauSvg({ kacheln: data.kacheln }, p).split(',')[1], 'base64').toString();
        expect(svg(plan)).to.contain('<polygon').and.contain('Wohnzimmer');
        expect(svg()).not.to.contain('<polygon');
    });

    // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
    const starte = async (kacheln: unknown[], mitPlan = true, melder: unknown[] = []) => {
        const pruefer = adapterPruefer();
        const inhalte: Record<string, Record<string, unknown>> = {};
        const pakete: number[] = [];
        const abos = new Set<string>();
        const geschrieben: unknown[] = [];
        const quittungen: unknown[] = [];
        const werte: Record<string, unknown> = { 'l.an': false, 'l.hell': 40, 't.ist': 21.44, 't.feuchte': 48 };
        const v = new Verteiler({
            daten: {
                lies: dp => Promise.resolve({ val: werte[dp], ts: 1 }),
                info: dp =>
                    Promise.resolve({
                        name: dp,
                        schreibbar: dp.startsWith('l.'),
                        einheit: dp === 't.ist' ? '°C' : '%',
                    }),
                abonniere: d => Promise.resolve(void d.forEach(x => abos.add(x))),
                kuendige: d => Promise.resolve(void d.forEach(x => abos.delete(x))),
                schreibe: (dp, w) => Promise.resolve(void geschrieben.push([dp, w])),
            },
            log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
            quellen: () => ({ livehub: false, katalog: [], tafeln: new Map(), ticker: [], sender: [] }),
            einstellungen: () => Promise.resolve(einstellungenAus({ ...vorgabe(), kacheln })),
            entschluessele: t => t,
            messwerte: () => undefined,
            verzoegerungMs: 2,
            grundriss: {
                ...(mitPlan ? { plan } : {}),
                geraete: raumgeraeteAus([
                    ...melder,
                    { raum: 'wohnzimmer', art: 'licht', titel: 'Decke', dp: 'l.an', dp2: 'l.hell' },
                    { raum: 'wohnzimmer', art: 'messwerte', titel: 'Klima', dp: 't.ist', dp2: 't.feuchte' },
                ]),
            },
        });
        await v.angemeldet('x', {
            sende: (n: object) => {
                expect(pruefer.pruefe(n), JSON.stringify(n).slice(0, 300)).to.deep.equal([]);
                const a = n as { t: string; inhalte?: typeof inhalte };
                if (a.t === 'aenderung') {
                    pakete.push(Object.keys(a.inhalte!).length);
                    Object.assign(inhalte, a.inhalte);
                } else if (a.t === 'quittung') {
                    quittungen.push(n);
                }
            },
            max: 65536,
            geraet: { modell: 'tab5', firmware: '0.13.0', breite: 720, hoehe: 1280 },
        });
        return { v, inhalte, abos, geschrieben, werte, quittungen, pakete };
    };
    const warte = (): Promise<void> => new Promise(r => setTimeout(r, 25));

    it('schickt Plan, Räume und Geräte und schaltet aus der Raumkarte', async () => {
        const a = await starte([kachel('90')]);
        expect(a.inhalte.k0).to.deep.include({ art: 'grundriss', breite: 400, hoehe: 600 });
        expect(a.inhalte.r0).to.deep.equal({
            art: 'raum',
            titel: 'Wohnzimmer',
            wert: '21,4°',
            zusatz: '48 %',
            licht: false,
            belegt: null,
            bewegung: null,
            geraete: ['r0g0', 'r0g1'],
        });
        expect(a.inhalte.r1).to.deep.include({ licht: null, geraete: [] });
        expect(a.inhalte.r0g0).to.deep.include({ art: 'licht', titel: 'Decke', hell: 40 });
        a.v.nachricht('x', { t: 'ereignis', n: 1, inhalt: 'r0g0', setze: { an: true } });
        await warte();
        expect(a.geschrieben).to.deep.equal([['l.an', true]]);
        a.v.zustandGeaendert('l.an', { val: true, ts: 2 });
        await warte();
        expect(a.inhalte.r0.licht).to.equal(true);
        a.v.nachricht('x', { t: 'ereignis', n: 2, inhalt: 'r0', setze: { an: true } });
        await warte();
        expect(a.quittungen[1]).to.deep.include({ ok: false });
        a.v.beende();
    });

    it('meldet Bewegung unabhängig vom Licht', async () => {
        for (const dp of ['a.0.x.occupancy', 'a.0.x.motion', 'a.0.x.pir_detection', 'a.0.Bewegung']) {
            expect([istBewegung(dp), istPraesenz(dp)], dp).to.deep.equal([true, false]);
        }
        for (const dp of ['', 'a.0.x.presence', 'a.0.x.occupancy_1', 'a.0.x.opened', 'a.0.x.pir_detection_interval']) {
            expect(istBewegung(dp), dp).to.equal(false);
        }
        const a = await starte([kachel('0')], true, [
            { raum: 'wohnzimmer', art: 'messwerte', titel: 'Bewegung', dp: 'm.pir_detection' },
            { raum: 'wohnzimmer', art: 'messwerte', titel: 'Anwesend', dp: 'm.presence' },
        ]);
        for (const [dp, val, bewegung, belegt] of [
            ['l.an', true, null, null],
            ['m.presence', true, null, true],
            ['m.pir_detection', true, true, true],
            ['m.presence', false, true, false],
            ['m.pir_detection', false, false, false],
        ] as const) {
            a.v.zustandGeaendert(dp, { val, ts: 3 });
            await warte();
            expect(a.inhalte.r0, `${dp} ${val}`).to.deep.include({ bewegung, belegt, wert: '21,4°' });
        }
        a.v.beende();
    });

    it('meldet belegte Räume', async () => {
        for (const dp of ['a.0.x.presence', 'a.0.x.occupancy_3', 'a.0.Anwesend']) {
            expect(istPraesenz(dp), dp).to.equal(true);
        }
        for (const dp of [
            '',
            'a.0.x.opened',
            'a.0.x.occupancy',
            'a.0.x.motion',
            'a.0.x.pir_detection',
            'a.0.x.presence_delay_1',
        ]) {
            expect(istPraesenz(dp), dp).to.equal(false);
        }
        const melder = (titel: string, dp: string, dp2 = ''): object => ({
            raum: 'wohnzimmer',
            art: 'messwerte',
            titel,
            dp,
            dp2,
        });
        const a = await starte([kachel('0')], true, [
            melder('Bewegung', 'm.occupancy'),
            melder('Zonen', 'm.occupancy_1', 'm.occupancy_2'),
            melder('Klima', 't.ist', 't.feuchte'),
        ]);
        // unbekannt, solange kein Melder etwas gesagt hat; ein Melder ist nie die Temperatur des Raums
        expect(a.inhalte.r0).to.deep.include({ belegt: null, wert: '21,4°' });
        for (const [dp, val, soll] of [
            ['m.occupancy', true, null],
            ['m.occupancy_1', false, false],
            ['m.occupancy_2', true, true],
            ['m.occupancy_1', true, true],
            ['m.occupancy_2', false, true],
            ['m.occupancy_1', false, false],
        ] as const) {
            a.v.zustandGeaendert(dp, { val, ts: 3 });
            await warte();
            expect(a.inhalte.r0.belegt, `${dp} ${val}`).to.equal(soll);
        }
        a.v.beende();
    });

    it('ändert ohne Grundriss-Kachel nichts', async () => {
        const a = await starte([]);
        expect(Object.keys(a.inhalte).filter(k => k.startsWith('r') || k.startsWith('k'))).to.deep.equal([]);
        expect([...a.abos]).to.deep.equal([]);
        a.v.beende();
    });

    it('nennt den Grund, wenn der Plan fehlt', async () => {
        const a = await starte([kachel('0')], false);
        expect(a.inhalte.k0.fehler).to.contain('Kein Grundriss');
        a.v.beende();
    });
});
