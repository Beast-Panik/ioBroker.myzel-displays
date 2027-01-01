import type { ActionContext } from '@iobroker/dm-utils';
import { expect } from 'chai';
import { createHash } from 'node:crypto';
import { Firmwareverteilung } from '../firmware/verteilung';
import { type Betrieb, Verwaltung } from './geraete';

function abbild(version: string): Buffer {
    const firmware = Buffer.from('firmware');
    const kopf = Buffer.alloc(144);
    kopf.write('MYZ2', 0, 'latin1');
    kopf.writeUInt16LE(144, 4);
    kopf.write('tab5', 6, 'latin1');
    kopf.write(version, 22, 'latin1');
    kopf.writeUInt32LE(firmware.length, 42);
    createHash('sha256').update(firmware).digest().copy(kopf, 46);
    kopf.writeUInt16LE(64, 78);
    return Buffer.concat([kopf, firmware]);
}

// Display, das nach dem Schreiben mit der Version `danach` wiederkommt
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function aufbau(danach: string, melde: 'fertig' | 'fehler' = 'fertig') {
    const geraet = { modell: 'tab5', firmware: '0.11.0', breite: 720, hoehe: 1280 };
    const log = { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined };
    const firmware = new Firmwareverteilung({ log, fortschritt: () => undefined });
    const daten = abbild('0.12.0');
    const meldungen: string[] = [];
    const z = { verbunden: true, offen: 0 };
    const kopf = { modell: 'tab5', version: '0.12.0', groesse: 8, sha256: '' };
    const betrieb = {
        ablage: {
            alle: () => Promise.resolve(['a']),
            stand: () => Promise.resolve({ art: 'da', daten: { geraet: { ...geraet } } }),
        },
        codekopplung: { wartende: () => [] },
        dienst: { verbunden: () => z.verbunden },
        firmware,
        lies: () => Promise.resolve(daten),
        mitgeliefert: () =>
            Promise.resolve([{ datei: 'myzel-tab5-0.12.0.myz', abbild: kopf, lies: () => Promise.resolve(daten) }]),
        verteiler: {
            befehl: () => {
                const sende = (n: object): void =>
                    firmware.nachricht('a', { t: 'update', ...n } as never, undefined as never);
                setTimeout(() => sende({ stand: 'laedt', prozent: 40 }), 5);
                setTimeout(() => sende({ stand: melde, text: 'Signatur' }), 15);
                if (melde === 'fertig') {
                    setTimeout(() => (z.verbunden = false), 20);
                    setTimeout(() => {
                        geraet.firmware = danach;
                        z.verbunden = true;
                    }, 40);
                }
                return Promise.resolve({ ok: true });
            },
        },
    } as unknown as Betrieb;
    const ctx = {
        showMessage: (t: { de: string }) => {
            meldungen.push(t.de);
            return Promise.resolve();
        },
        showConfirmation: () => Promise.resolve(true),
        showForm: () => Promise.resolve({ quelle: 'mit:myzel-tab5-0.12.0.myz' }),
        openProgress: () => {
            z.offen++;
            return Promise.resolve({
                update: () => Promise.resolve(),
                close: () => {
                    z.offen--;
                    return Promise.resolve();
                },
            });
        },
    } as unknown as ActionContext;
    const v = new Verwaltung({ namespace: 'm.0', log, betrieb: () => betrieb, taktMs: 2, updateMs: 1000 });
    return { v, ctx, z, meldungen, geraet };
}

describe('Firmware im Gerätemanager', () => {
    it('wartet auf die neue Version und lädt dann die Karten neu', async () => {
        const { v, ctx, z, meldungen } = aufbau('0.12.0');
        expect(await v.firmware('a', ctx)).to.deep.equal({ refresh: 'devices' });
        expect(meldungen).to.deep.equal([]);
        expect(z.offen).to.equal(0);
        expect((await v.geraete())[0].model).to.contain('0.12.0');
    });

    it('sagt, wenn das Display ablehnt oder mit der alten Version zurückkommt', async () => {
        const fehler = aufbau('', 'fehler');
        await fehler.v.firmware('a', fehler.ctx);
        expect(fehler.meldungen).to.deep.equal(['Update abgebrochen: Signatur']);
        expect(fehler.z.offen).to.equal(0);
        const zurueck = aufbau('0.11.0');
        await zurueck.v.firmware('a', zurueck.ctx);
        expect(zurueck.meldungen).to.deep.equal(['Das Display läuft wieder mit 0.11.0.']);
    });

    it('bindet die Karte an den Datenpunkt der Firmware', async () => {
        const [karte] = await aufbau('').v.geraete();
        const m = karte.model as { stateId: string; mapping: Record<string, unknown> };
        expect(m.stateId).to.equal('m.0.displays.a.info.firmware');
        expect(m.mapping['0.12.0']).to.equal('tab5, Firmware 0.12.0, 720×1280');
        expect(karte.update?.available).to.have.property('stateId', m.stateId);
    });

    it('bietet für ein Sprechgerät nur an, was es kann', async () => {
        const { v, geraet } = aufbau('');
        const ids = async (): Promise<string[]> => (await v.geraete())[0].actions!.map(a => a.id);
        expect(await ids()).to.include.members(['einrichten', 'seiten', 'bluetooth']);
        Object.assign(geraet, { modell: 'echo', firmware: '0.1.0', breite: 1, hoehe: 1 });
        expect(await ids()).to.deep.equal(['umbenennen', 'neustart', 'firmware', 'entfernen']);
        expect((await v.geraete())[0].model).to.equal('Myzel Echo, Firmware 0.1.0');
    });
});
