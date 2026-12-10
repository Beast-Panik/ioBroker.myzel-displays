// Ankündigung per mDNS als _myzel-displays._tcp (KONZEPT-DISPLAYS.md, Abschnitt 4.1). Ungekoppelte Displays finden so
// den Adapter für die Kopplung mit Code; gekoppelte finden ihn nach einem Adresswechsel wieder. Vertrauen entsteht nicht
// hierüber: Beim Koppeln prüft der Code, danach der gepinnte Fingerabdruck.
// Läuft ioBroker in Docker ohne Host-Netz, erreicht die Ankündigung das Heimnetz nicht; dann bleibt der Schlüssel.
import { Bonjour } from 'bonjour-service';
import type { Protokoll } from '../basis/grenzen';

export const DIENSTTYP = 'myzel-displays';

export interface Ankuendigung {
    beende(): Promise<void>;
}

export function kuendigeAn(adapterId: string, port: number, log: Protokoll): Ankuendigung | undefined {
    let bonjour: Bonjour;
    try {
        bonjour = new Bonjour({}, (fehler: Error) => log.warn(`mDNS: ${fehler.message}`));
        const dienst = bonjour.publish({
            name: `Myzel Displays ${adapterId.slice(0, 6)}`,
            type: DIENSTTYP,
            protocol: 'tcp',
            port,
            txt: { v: '1', a: adapterId },
        });
        dienst.on('error', (fehler: Error) => log.warn(`mDNS-Ankündigung: ${fehler.message}`));
        log.info(`Displays finden den Adapter per mDNS (_${DIENSTTYP}._tcp)`);
    } catch (fehler) {
        log.warn(`mDNS-Ankündigung nicht möglich: ${(fehler as Error).message}`);
        return undefined;
    }
    return {
        beende: () =>
            new Promise(resolve => {
                bonjour.unpublishAll(() => {
                    bonjour.destroy();
                    resolve();
                });
            }),
    };
}
