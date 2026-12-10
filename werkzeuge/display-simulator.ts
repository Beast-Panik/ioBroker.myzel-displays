// Display-Simulator: koppelt sich wie ein Tab5 mit dem Adapter und bleibt verbunden, bis man ihn beendet.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Displaygeraet, liesSchluessel } from './displaygeraet';

const HILFE = `Aufruf:
  npm run simulator -- koppeln '<Kopplungsschlüssel aus dem Admin>' [--id tab5-000001]
  npm run simulator -- anmelden

Der Zugang landet in display-simulator.local.json (nicht im Repository).`;

// Der Schlüssel gilt 10 Minuten; so lange darf die Bestätigung dauern
const GRENZE_MS = 10 * 60_000;
const DATEI = path.join(__dirname, '..', 'display-simulator.local.json');
const GERAET = { modell: 'tab5', firmware: '0.0.0-simulator', breite: 720, hoehe: 1280 };

interface Gespeichert {
    display: string;
    zugang: string;
    adresse: string;
    fingerabdruck: string;
}

function zeige(n: object): void {
    // Den Zugang nie ausgeben
    const sicher = { ...n } as Record<string, unknown>;
    if ('zugang' in sicher) {
        sicher.zugang = '…';
    }
    console.log(`← ${JSON.stringify(sicher)}`);
}

async function bleibe(g: Displaygeraet): Promise<void> {
    void g.geschlossen.then(s => {
        console.log(`Verbindung beendet: ${s.code} ${s.grund}`);
        process.exit(0);
    });
    process.on('SIGINT', () => g.schliesse());
    for (;;) {
        zeige(await g.naechste(24 * 60 * 60_000));
    }
}

async function koppeln(text: string, id: string): Promise<void> {
    const s = liesSchluessel(text);
    // Wie die Firmware: die Adressen der Reihe nach
    let g: Displaygeraet | undefined;
    let adresse = '';
    for (const a of s.adressen) {
        try {
            g = await Displaygeraet.verbinde(a, s.fingerabdruck);
            adresse = a;
            break;
        } catch (fehler) {
            console.log(`${a}: ${(fehler as Error).message}`);
        }
    }
    if (!g) {
        throw new Error('keine Adresse erreichbar');
    }
    g.sende({ t: 'koppeln', v: 1, geheimnis: s.geheimnis, display: id, geraet: GERAET, max: 16384 });
    console.log(`Display ${id}: Warte auf Bestätigung im Admin`);
    const antwort = (await g.naechste(GRENZE_MS)) as Record<string, unknown>;
    zeige(antwort);
    if (antwort.t !== 'gekoppelt' || typeof antwort.zugang !== 'string') {
        throw new Error('nicht gekoppelt');
    }
    const gespeichert: Gespeichert = { display: id, zugang: antwort.zugang, adresse, fingerabdruck: s.fingerabdruck };
    writeFileSync(DATEI, `${JSON.stringify(gespeichert, null, 4)}\n`, { mode: 0o600 });
    console.log(`Gekoppelt, Zugang in ${path.basename(DATEI)}`);
    await bleibe(g);
}

async function anmelden(): Promise<void> {
    if (!existsSync(DATEI)) {
        throw new Error('noch nicht gekoppelt');
    }
    const s = JSON.parse(readFileSync(DATEI, 'utf8')) as Gespeichert;
    const g = await Displaygeraet.verbinde(s.adresse, s.fingerabdruck);
    g.sende({ t: 'hallo', v: 1, display: s.display, zugang: s.zugang, geraet: GERAET, max: 16384 });
    await bleibe(g);
}

async function main(): Promise<void> {
    const [befehl, ...rest] = process.argv.slice(2);
    const idStelle = rest.indexOf('--id');
    const id = idStelle >= 0 ? rest[idStelle + 1] : 'tab5-000001';
    if (befehl === 'koppeln' && rest[0]) {
        await koppeln(rest[0], id);
    } else if (befehl === 'anmelden') {
        await anmelden();
    } else {
        console.log(HILFE);
    }
}

main().catch((fehler: Error) => {
    console.error(fehler.message);
    process.exit(1);
});
