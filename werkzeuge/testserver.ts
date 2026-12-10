// Testserver für die Firmware: der echte Server des Adapters ohne ioBroker, Displays und Identität in einer Datei.
//   npm run testserver -- <Arbeitsordner> [--port 8096] [--annehmen]
// Befehle kommen zeilenweise über die benannte Pipe <Arbeitsordner>/befehle:
//   koppeln          neuer Kopplungsschlüssel nach <Arbeitsordner>/schluessel.local.txt (nur für den Besitzer lesbar)
//   annehmen | ablehnen   wartende Kopplung mit Schlüssel
//   wartende         Displays, die per mDNS gefunden haben und auf ihren Code warten
//   code <id> <code> Code vom Display eingeben, wie im Gerätemanager
//   entfernen <id>   Display entfernen, die Verbindung wird getrennt
//   liste            gekoppelte Displays und ihr Zustand
//   setze <dp> <json>  Datenpunkt im Speicher setzen, als käme die Änderung aus ioBroker
//   befehl <id> <json> Befehl an das Display, etwa {"helligkeit":30}
//   firmware <id> <datei.myz>  Firmware anbieten
//   anzeige          Einstellungen der Anzeige aus der Datei neu lesen
//   messwerte        zuletzt gemeldete Werte der Displays
//   ende
// In der Datei: anzeige.<id> (Einstellungen wie native.anzeige), datenpunkte.<dp> = {val, info}, quellen (ort, feeds, sender).
// Der Schlüssel wird nie ausgegeben: Er enthält das Einmalgeheimnis und die Adressen im Heimnetz.
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { automatischeAdressen } from '../src/basis/heimnetz';
import { neueAdapterId } from '../src/basis/kodierung';
import { erzeugeIdentitaet, fingerabdruck, type Identitaet } from '../src/basis/zertifikat';
import type { DisplayDaten, Displayablage, Displaystand, Displaywerte } from '../src/displays/ablage';
import type { Kopplungsanfrage } from '../src/displays/anmeldetypen';
import { schluesselText } from '../src/displays/kopplungsschluessel';
import { starteServer } from '../src/displays/server';
import { Firmwareverteilung } from '../src/firmware/verteilung';
import { einstellungenAus } from '../src/inhalte/einstellungen';
import type { Datenpunktinfo } from '../src/inhalte/format';
import type { DisplayMesswerte, Sender, VomDisplay } from '../src/inhalte/typen';
import { type Datenquelle, Verteiler } from '../src/inhalte/verteiler';
import { httpAbruf } from '../src/quellen/abruf';
import { Quellen } from '../src/quellen/quellen';
import type { Feed } from '../src/quellen/rss';
import type { Ort } from '../src/quellen/wetter';

interface Datei {
    adapterId: string;
    identitaet: Identitaet;
    displays: Record<string, DisplayDaten>;
    anzeige?: Record<string, unknown>;
    datenpunkte?: Record<string, { val: unknown; info?: Datenpunktinfo }>;
    quellen?: { ort?: Ort; feeds?: Feed[]; sender?: Sender[] };
}

const [ordner, ...rest] = process.argv.slice(2);
if (!ordner) {
    console.log('Aufruf: npm run testserver -- <Arbeitsordner> [--port 8096] [--annehmen]');
    process.exit(1);
}
const portStelle = rest.indexOf('--port');
const port = portStelle >= 0 ? Number(rest[portStelle + 1]) : 8096;
const selbstAnnehmen = rest.includes('--annehmen');
const dateiPfad = path.join(ordner, 'testserver.local.json');
const pipe = path.join(ordner, 'befehle');

const zeit = (): string => new Date().toLocaleTimeString('de-DE');
const sag = (t: string): void => console.log(`${zeit()} ${t}`);

let datei: Datei;
if (existsSync(dateiPfad)) {
    datei = JSON.parse(readFileSync(dateiPfad, 'utf8')) as Datei;
} else {
    const adapterId = neueAdapterId();
    datei = { adapterId, identitaet: erzeugeIdentitaet('myzel-displays', adapterId), displays: {} };
}
const sichere = (): void => writeFileSync(dateiPfad, `${JSON.stringify(datei, null, 2)}\n`, { mode: 0o600 });
sichere();

const werte = new Map<string, Displaywerte>();
const ablage: Displayablage = {
    stand: id =>
        Promise.resolve<Displaystand>(datei.displays[id] ? { art: 'da', daten: datei.displays[id] } : { art: 'fehlt' }),
    alle: () => Promise.resolve(Object.keys(datei.displays)),
    lege: (id, daten) => {
        datei.displays[id] = daten;
        sichere();
        return Promise.resolve();
    },
    aendere: (id, daten) => {
        if (datei.displays[id]) {
            datei.displays[id] = { ...datei.displays[id], ...daten };
            sichere();
        }
        return Promise.resolve();
    },
    entferne: id => {
        delete datei.displays[id];
        werte.delete(id);
        sichere();
        return Promise.resolve();
    },
    schreibe: (id, w) => {
        const alt = werte.get(id);
        werte.set(id, { ...alt, ...w });
        if (w.online !== undefined && w.online !== alt?.online) {
            sag(`Display ${id} ${w.online ? 'online' : 'offline'}`);
        }
        return Promise.resolve();
    },
    anzeige: id => Promise.resolve(datei.anzeige?.[id]),
    setzeAnzeige: (id, a) => {
        datei.anzeige = { ...datei.anzeige, [id]: a };
        sichere();
        return Promise.resolve();
    },
};

// Datenpunkte im Speicher; Schreiben vom Display wird nach 300 ms wie von einem Gerät bestätigt
const punkte = (): Record<string, { val: unknown; ts?: number; info?: Datenpunktinfo }> => (datei.datenpunkte ??= {});
// eslint-disable-next-line prefer-const -- wird unten gesetzt, die Abrufe brauchen ihn vorher
let verteiler: Verteiler | undefined;
const daten: Datenquelle = {
    lies: dp =>
        Promise.resolve(punkte()[dp] ? { val: punkte()[dp].val, ts: punkte()[dp].ts ?? Date.now() } : undefined),
    info: dp =>
        Promise.resolve(
            punkte()[dp] ? (punkte()[dp].info ?? { name: dp.split('.').pop() ?? dp, schreibbar: true }) : undefined,
        ),
    abonniere: () => Promise.resolve(),
    kuendige: () => Promise.resolve(),
    schreibe: (dp, wert) => {
        sag(`schreibt ${dp} = ${JSON.stringify(wert)}`);
        setTimeout(() => setze(dp, wert), 300);
        return Promise.resolve();
    },
};
function setze(dp: string, val: unknown): void {
    const p = punkte();
    p[dp] = { ...p[dp], val, ts: Date.now() };
    sichere();
    verteiler?.zustandGeaendert(dp, { val, ts: Date.now() });
}
const gemeldet = new Map<string, DisplayMesswerte>();
const firmware = new Firmwareverteilung({
    log: {
        debug: () => undefined,
        info: t => sag(t),
        warn: t => sag(`Warnung: ${t}`),
        error: t => sag(`Fehler: ${t}`),
    },
    fortschritt: (id, stand, prozent) => sag(`Update ${id}: ${stand} ${prozent} %`),
});
const q = datei.quellen ?? {};
const quellen = new Quellen({
    abruf: httpAbruf('ioBroker.myzel-displays/testserver'),
    log: {
        debug: () => undefined,
        info: t => sag(t),
        warn: t => sag(`Warnung: ${t}`),
        error: t => sag(`Fehler: ${t}`),
    },
    zeitzone: () => 'Europe/Berlin',
    einstellungen: {
        ort: q.ort ?? { name: 'Musterstadt', lat: 51.1634, lon: 10.4477 },
        livehubUrl: '',
        livehubZugang: '',
        feeds: q.feeds ?? [{ url: 'https://www.tagesschau.de/index~rss2.xml', name: 'tagesschau', anzahl: 5 }],
        sender: q.sender ?? [
            { name: '1LIVE', url: 'https://wdr-1live-live.icecastssl.wdr.de/wdr/1live/live/mp3/128/stream.mp3' },
        ],
        abfallKalender: [],
        abfallTonnen: [],
    },
    geaendert: art => verteiler?.quelleGeaendert(art),
    tafelnNoetig: () => verteiler?.tafelnInBenutzung() ?? [],
});
verteiler = new Verteiler({
    daten,
    log: {
        debug: () => undefined,
        info: t => sag(t),
        warn: t => sag(`Warnung: ${t}`),
        error: t => sag(`Fehler: ${t}`),
    },
    quellen: () => quellen.stand,
    einstellungen: id => Promise.resolve(einstellungenAus(datei.anzeige?.[id])),
    entschluessele: t => t,
    messwerte: (id, w) => gemeldet.set(id, { ...gemeldet.get(id), ...w }),
    update: (id, n, ziel) => firmware.nachricht(id, n, ziel),
    ereignis: (id, inhalt, s) => sag(`Ereignis ${id}: ${inhalt} ${JSON.stringify(s)}`),
    // Adressen fremder Geräte nicht ausgeben: nur Zahl, Art und Werte
    ble: (id, g) =>
        sag(
            `Bluetooth von ${id}: ${g.length} Sensoren; ${g.map(x => `${x.typ} ${JSON.stringify(x.werte)}`).join('; ')}`,
        ),
});
quellen.starte();

const server = starteServer({
    adapterId: datei.adapterId,
    identitaet: datei.identitaet,
    ablage,
    port,
    log: {
        debug: () => undefined,
        info: t => sag(t),
        warn: t => sag(`Warnung: ${t}`),
        error: t => sag(`Fehler: ${t}`),
    },
    zustand: laeuft => sag(laeuft ? `Server läuft auf Port ${port}, Adapter ${datei.adapterId}` : 'Server steht'),
    ankuendigen: true,
    beobachter: {
        angemeldet: (id, ziel) => {
            sag(`Display ${id} bekommt Aufbau und Inhalte`);
            void verteiler?.angemeldet(id, ziel);
        },
        nachricht: (id, n) => verteiler?.nachricht(id, n as unknown as VomDisplay),
        getrennt: (id, ziel) => verteiler?.getrennt(id, ziel),
    },
});

let wartend: Kopplungsanfrage | undefined;

async function koppeln(): Promise<void> {
    const { geheimnis } = server.kopplung.starte();
    const adressen = automatischeAdressen(port);
    const text = schluesselText({
        adapterId: datei.adapterId,
        fingerabdruck: fingerabdruck(datei.identitaet.zertifikat),
        geheimnis,
        adressen,
    });
    writeFileSync(path.join(ordner, 'schluessel.local.txt'), `${text}\n`, { mode: 0o600 });
    sag(`Kopplungsschlüssel geschrieben (${adressen.length} Adressen, ${text.length} Zeichen), gilt 10 min`);
    const anfrage = await server.kopplung.warte(10 * 60_000);
    if (!anfrage) {
        sag('Keine Kopplungsanfrage');
        return;
    }
    const n = anfrage.nachricht;
    sag(
        `Kopplungsanfrage: Display ${n.display}, ${n.geraet.modell} ${n.geraet.firmware}, ${n.geraet.breite}×${n.geraet.hoehe}${
            datei.displays[n.display] ? ', ersetzt eine bestehende Kopplung' : ''
        }`,
    );
    wartend = anfrage;
    if (selbstAnnehmen) {
        await annehmen();
    }
}

async function annehmen(): Promise<void> {
    if (!wartend) {
        sag('Keine wartende Kopplung');
        return;
    }
    const id = await server.dienst.kopplungAnnehmen(wartend);
    wartend = undefined;
    sag(id ? `Display ${id} gekoppelt` : 'Kopplung nicht mehr möglich');
}

async function befehl(zeile: string): Promise<void> {
    const [b, arg] = zeile.trim().split(/\s+/);
    switch (b) {
        case 'koppeln':
            return koppeln();
        case 'annehmen':
            return annehmen();
        case 'ablehnen':
            if (wartend) {
                server.kopplung.ablehnen(wartend);
                wartend = undefined;
                sag('Kopplung abgelehnt');
            }
            return;
        case 'wartende':
            for (const a of server.codekopplung.wartende()) {
                sag(`wartet: ${a.nachricht.display}, ${a.nachricht.geraet.modell} ${a.nachricht.geraet.firmware}`);
            }
            return;
        case 'code': {
            const [, id, ...ziffern] = zeile.trim().split(/\s+/);
            const e = server.codekopplung.pruefe(id, ziffern.join(''));
            if (e.art === 'ok') {
                const gekoppelt = await server.dienst.koppleMitCode(e.anfrage);
                sag(gekoppelt ? `Display ${gekoppelt} mit Code gekoppelt` : 'Display nicht mehr verbunden');
            } else {
                sag(e.art === 'fehlt' ? `Display ${id} wartet nicht` : `Code falsch, noch ${e.uebrig} Versuche`);
            }
            return;
        }
        case 'entfernen':
            await server.dienst.entferne(arg);
            sag(`Display ${arg} entfernt`);
            return;
        case 'liste':
            for (const [id, d] of Object.entries(datei.displays)) {
                const w = werte.get(id);
                sag(
                    `${id}: ${d.geraet.modell} ${d.geraet.firmware}, ${w?.online ? 'online' : 'offline'}, gekoppelt ${new Date(d.gekoppeltAm).toLocaleString('de-DE')}`,
                );
            }
            return;
        case 'setze': {
            const [, dp, ...json] = zeile.trim().split(/\s+/);
            setze(dp, JSON.parse(json.join(' ')) as unknown);
            return;
        }
        case 'befehl': {
            const [, id, ...json] = zeile.trim().split(/\s+/);
            const r = await verteiler?.befehl(id, JSON.parse(json.join(' ')) as object);
            sag(`Befehl an ${id}: ${r?.ok ? 'ausgeführt' : `nicht ausgeführt (${r?.text ?? ''})`}`);
            return;
        }
        case 'firmware': {
            const [, id, pfad] = zeile.trim().split(/\s+/);
            const angebot = firmware.biete(id, readFileSync(pfad));
            const r = await verteiler?.befehl(id, { update: angebot });
            sag(`Firmware ${angebot.version} an ${id}: ${r?.ok ? 'angenommen' : `abgelehnt (${r?.text ?? ''})`}`);
            return;
        }
        case 'anzeige':
            datei = { ...(JSON.parse(readFileSync(dateiPfad, 'utf8')) as Datei) };
            for (const id of verteiler?.verbunden() ?? []) {
                await verteiler?.einstellungenGeaendert(id);
            }
            sag('Einstellungen neu gelesen');
            return;
        case 'messwerte':
            for (const [id, w] of gemeldet) {
                sag(`${id}: ${JSON.stringify(w)}`);
            }
            return;
        case 'ende':
            quellen.beende();
            await server.beende();
            process.exit(0);
            return;
        case undefined:
        case '':
            return;
        default:
            sag(`Unbekannter Befehl: ${b}`);
    }
}

// Die Pipe wird nach jedem Schreiber neu geöffnet
if (!existsSync(pipe)) {
    execFileSync('mkfifo', ['-m', '600', pipe]);
}
function lies(): void {
    const zeilen = createInterface({ input: createReadStream(pipe) });
    zeilen.on('line', z => {
        befehl(z).catch((e: Error) => sag(`Fehler: ${e.message}`));
    });
    zeilen.on('close', lies);
}
lies();
process.on('SIGINT', () => {
    void server.beende().then(() => process.exit(0));
});
