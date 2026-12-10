import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type Abbild, leseAbbild, vergleicheVersion } from './abbild';

// Firmware, die mit dem Adapter von GitHub kommt (Ordner firmware im Paket). Der Nutzer kann im Admin nichts
// hochladen; neue Firmware erreicht ihn deshalb mit dem nächsten Adapter-Update.
export interface Mitgeliefert {
    datei: string;
    abbild: Abbild;
    lies: () => Promise<Buffer>;
}

const MUSTER = /^[a-z0-9]{2,12}-[a-z0-9._-]{1,40}\.myz$/;

/** Alle gültigen Abbilder im Ordner, je Modell die neueste zuerst. Ein kaputtes Abbild fällt weg. */
export async function mitgelieferteAbbilder(
    ordner: string,
    warnung: (text: string) => void = () => {},
): Promise<Mitgeliefert[]> {
    let namen: string[];
    try {
        namen = await readdir(ordner);
    } catch {
        return [];
    }
    const liste: Mitgeliefert[] = [];
    for (const datei of namen.filter(n => MUSTER.test(n)).sort()) {
        const pfad = join(ordner, datei);
        try {
            const abbild = leseAbbild(await readFile(pfad));
            liste.push({ datei, abbild, lies: () => readFile(pfad) });
        } catch (e) {
            warnung(`Mitgelieferte Firmware ${datei} übersprungen: ${(e as Error).message}`);
        }
    }
    return liste.sort((a, b) =>
        a.abbild.modell === b.abbild.modell
            ? vergleicheVersion(b.abbild.version, a.abbild.version)
            : a.abbild.modell.localeCompare(b.abbild.modell),
    );
}

/** Die neueste mitgelieferte Firmware für ein Modell, wenn sie neuer ist als die laufende. */
export function neuereFuer(liste: Mitgeliefert[], modell: string, laeuft: string): Mitgeliefert | undefined {
    const neueste = liste.find(m => m.abbild.modell === modell);
    return neueste && vergleicheVersion(neueste.abbild.version, laeuft) > 0 ? neueste : undefined;
}
