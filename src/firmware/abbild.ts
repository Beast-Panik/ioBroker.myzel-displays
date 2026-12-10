import { createHash } from 'node:crypto';

// Firmware-Abbild MYZ2, erzeugt mit tools/signieren.py im Firmware-Repo. Die Signatur prüft das Display mit dem
// eingebauten öffentlichen Schlüssel; der Adapter liest nur Modell und Version und hält sich aus dem Vertrauen heraus.
//
//  0  "MYZ2"
//  4  u16 Länge des Kopfs samt Signatur
//  6  Modell, 16 Byte, mit Nullen aufgefüllt
// 22  Version, 20 Byte, mit Nullen aufgefüllt
// 42  u32 Länge der Firmware
// 46  SHA-256 der Firmware, 32 Byte
// 78  u16 Länge der Signatur
// 80  Signatur (ECDSA P-256, DER) über SHA-256 der Bytes 6 bis 77 (Modell, Version, Länge, Prüfsumme)
//     danach die Firmware
// Zahlen in Little Endian.

export interface Abbild {
    modell: string;
    version: string;
    groesse: number;
    sha256: string;
}

const KOPF_FEST = 80;

const textAus = (b: Buffer): string => {
    const ende = b.indexOf(0);
    return b.subarray(0, ende < 0 ? b.length : ende).toString('latin1');
};

export function leseAbbild(daten: Buffer): Abbild {
    if (daten.length < KOPF_FEST + 8 || daten.subarray(0, 4).toString('latin1') !== 'MYZ2') {
        throw new Error('kein Myzel-Firmware-Abbild (MYZ2)');
    }
    const kopf = daten.readUInt16LE(4);
    const sig = daten.readUInt16LE(78);
    const fw = daten.readUInt32LE(42);
    if (kopf !== KOPF_FEST + sig || sig < 8 || sig > 72 || kopf + fw !== daten.length) {
        throw new Error('Abbild unvollständig oder beschädigt');
    }
    const modell = textAus(daten.subarray(6, 22));
    const version = textAus(daten.subarray(22, 42));
    if (!/^[a-z0-9-]{1,16}$/.test(modell) || !/^[0-9A-Za-z.+-]{1,20}$/.test(version)) {
        throw new Error('Modell oder Version im Abbild ungültig');
    }
    const soll = daten.subarray(46, 78);
    const ist = createHash('sha256').update(daten.subarray(kopf)).digest();
    if (!ist.equals(soll)) {
        throw new Error('Prüfsumme der Firmware passt nicht');
    }
    return { modell, version, groesse: daten.length, sha256: createHash('sha256').update(daten).digest('base64url') };
}

// 0.10.0 > 0.9.3; Zusätze hinter + oder - zählen nicht
export function vergleicheVersion(a: string, b: string): number {
    const teile = (v: string): number[] =>
        v
            .split(/[+-]/)[0]
            .split('.')
            .map(t => Number.parseInt(t, 10) || 0);
    const x = teile(a);
    const y = teile(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const d = (x[i] ?? 0) - (y[i] ?? 0);
        if (d !== 0) {
            return Math.sign(d);
        }
    }
    return 0;
}
