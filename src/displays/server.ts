import { Anmeldung } from '../basis/anmeldung';
import type { Grenzen, Protokoll } from '../basis/grenzen';
import { Heimnetz } from '../basis/heimnetz';
import { Kern } from '../basis/kern';
import { Kopplung } from '../basis/kopplung';
import { Sperrliste, sperrbereich } from '../basis/schutz';
import { fingerabdruck, type Identitaet } from '../basis/zertifikat';
import type { Displayablage } from './ablage';
import { GEGENSTELLE, type Koppeln, PFAD, VERSIONEN } from './anmeldetypen';
import { kuendigeAn } from './ankuendigung';
import { Codekopplung } from './codekopplung';
import { Dienst, type Sitzungsbeobachter, displayPruefer } from './dienst';

export interface ServerOptionen {
    adapterId: string;
    identitaet: Identitaet;
    ablage: Displayablage;
    port: number;
    log: Protokoll;
    zustand: (laeuft: boolean) => void;
    zeitzone?: () => string;
    grenzen?: Grenzen;
    versionen?: number[];
    // Per mDNS als _myzel-displays._tcp ankündigen, damit ungekoppelte Displays den Adapter finden (nicht in Tests)
    ankuendigen?: boolean;
    wartendeGeaendert?: () => void;
    beobachter?: Sitzungsbeobachter;
}

export interface Server {
    kopplung: Kopplung<Koppeln>;
    codekopplung: Codekopplung;
    dienst: Dienst;
    heimnetz: Heimnetz;
    beende(): Promise<void>;
}

export const ortszeit = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function starteServer(o: ServerOptionen): Server {
    const pruefer = displayPruefer(o.versionen ?? VERSIONEN);
    const sperrliste = new Sperrliste(o.grenzen);
    const kopplung = new Kopplung<Koppeln>(o.grenzen);
    const fehlversuch = (adresse: string): void => {
        if (sperrliste.fehlversuch(adresse, Date.now())) {
            o.log.warn(`Adresse ${sperrbereich(adresse)} nach wiederholten Fehlversuchen gesperrt`);
        }
    };
    const dienst = new Dienst({
        adapterId: o.adapterId,
        ablage: o.ablage,
        kopplung,
        log: o.log,
        zeitzone: o.zeitzone ?? ortszeit,
        grenzen: o.grenzen,
        beobachter: o.beobachter,
        versionen: o.versionen,
    });
    const codekopplung = new Codekopplung({
        adapterId: o.adapterId,
        fingerabdruck: Buffer.from(fingerabdruck(o.identitaet.zertifikat), 'base64url'),
        pruefer,
        log: o.log,
        geaendert: o.wartendeGeaendert,
    });
    const anmeldung = new Anmeldung({
        pruefer,
        kopplung,
        fehlversuch,
        ziel: dienst,
        log: o.log,
        gegenstelle: GEGENSTELLE,
        weitere: { anfrage: (v, n) => codekopplung.behandle(v, n) },
    });
    const kern = new Kern({
        identitaet: o.identitaet,
        log: o.log,
        gesperrt: adresse => sperrliste.gesperrt(adresse, Date.now()),
        fehlversuch,
        verbunden: v => anmeldung.begruesse(v),
        grenzen: o.grenzen,
        pfad: PFAD,
        tls: '1.2',
    });
    const heimnetz = new Heimnetz({
        port: o.port,
        fuer: 'Displays',
        nimm: (strom, herkunft) => kern.nimm(strom, herkunft),
        log: o.log,
        zustand: o.zustand,
    });
    heimnetz.starte();
    const mdns = o.ankuendigen ? kuendigeAn(o.adapterId, o.port, o.log) : undefined;
    return {
        kopplung,
        codekopplung,
        dienst,
        heimnetz,
        beende: async () => {
            kopplung.brichAb();
            await mdns?.beende();
            heimnetz.beende();
            await kern.beende();
        },
    };
}
