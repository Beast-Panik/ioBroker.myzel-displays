import { expect } from 'chai';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mitgelieferteAbbilder, neuereFuer } from './mitgeliefert';

// Kopf wie tools/signieren.py: MYZ2, Kopflänge, Modell, Version, Länge, SHA-256 der Firmware, Signaturlänge
function abbild(modell: string, version: string, firmware = Buffer.from('firmware')): Buffer {
    const sig = 64;
    const kopf = Buffer.alloc(80 + sig);
    kopf.write('MYZ2', 0, 'latin1');
    kopf.writeUInt16LE(80 + sig, 4);
    kopf.write(modell, 6, 'latin1');
    kopf.write(version, 22, 'latin1');
    kopf.writeUInt32LE(firmware.length, 42);
    createHash('sha256').update(firmware).digest().copy(kopf, 46);
    kopf.writeUInt16LE(sig, 78);
    return Buffer.concat([kopf, firmware]);
}

describe('Mitgelieferte Firmware', () => {
    let ordner = '';
    beforeEach(async () => {
        ordner = await mkdtemp(join(tmpdir(), 'myzel-fw-'));
    });
    afterEach(async () => {
        await rm(ordner, { recursive: true, force: true });
    });

    it('liest die Abbilder, neueste je Modell zuerst, und überspringt kaputte', async () => {
        await writeFile(join(ordner, 'myzel-tab5-0.10.6.myz'), abbild('tab5', '0.10.6'));
        await writeFile(join(ordner, 'myzel-tab5-0.9.0.myz'), abbild('tab5', '0.9.0'));
        await writeFile(join(ordner, 'myzel-core2-0.8.0.myz'), abbild('core2', '0.8.0'));
        await writeFile(join(ordner, 'myzel-tab5-kaputt.myz'), Buffer.from('MYZ2 kaputt'));
        await writeFile(join(ordner, 'liesmich.txt'), 'kein Abbild');
        const warnungen: string[] = [];
        const liste = await mitgelieferteAbbilder(ordner, t => warnungen.push(t));
        expect(liste.map(m => `${m.abbild.modell} ${m.abbild.version}`)).to.deep.equal([
            'core2 0.8.0',
            'tab5 0.10.6',
            'tab5 0.9.0',
        ]);
        expect(warnungen).to.have.length(1);
        expect((await liste[1].lies()).length).to.equal(liste[1].abbild.groesse);
    });

    it('meldet ein Update nur, wenn es neuer ist', async () => {
        await writeFile(join(ordner, 'myzel-tab5-0.10.6.myz'), abbild('tab5', '0.10.6'));
        const liste = await mitgelieferteAbbilder(ordner);
        expect(neuereFuer(liste, 'tab5', '0.10.5')?.abbild.version).to.equal('0.10.6');
        expect(neuereFuer(liste, 'tab5', '0.10.6')).to.equal(undefined);
        expect(neuereFuer(liste, 'tab5', '0.11.0')).to.equal(undefined);
        expect(neuereFuer(liste, 'core2', '0.1.0')).to.equal(undefined);
    });

    it('ohne Ordner gibt es keine', async () => {
        expect(await mitgelieferteAbbilder(join(ordner, 'fehlt'))).to.deep.equal([]);
    });
});
