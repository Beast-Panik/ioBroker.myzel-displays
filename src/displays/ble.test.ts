import { expect } from 'chai';
import { BleAblage, automatischerName, macAus } from './ble';
import type { BleGeraet } from '../inhalte/typen';

// Objektbaum im Speicher, wie ihn der Adapter sieht (IDs ohne Namensraum)
class Baum {
    public readonly namespace = 'myzel-displays.0';
    public readonly objekte = new Map<string, ioBroker.Object>();
    public readonly zustaende = new Map<string, ioBroker.State>();

    public getObjectAsync(id: string): Promise<ioBroker.Object | undefined> {
        return Promise.resolve(this.objekte.get(id));
    }
    public setObjectNotExistsAsync(id: string, obj: ioBroker.SettableObject): Promise<void> {
        if (!this.objekte.has(id)) {
            this.objekte.set(id, structuredClone({ ...obj, _id: `${this.namespace}.${id}` }) as ioBroker.Object);
        }
        return Promise.resolve();
    }
    public extendObjectAsync(id: string, obj: ioBroker.PartialObject): Promise<void> {
        const alt = this.objekte.get(id);
        if (alt) {
            alt.common = { ...alt.common, ...(obj.common ?? {}) } as ioBroker.Object['common'];
            alt.native = { ...alt.native, ...(obj.native ?? {}) };
        }
        return Promise.resolve();
    }
    public setStateChangedAsync(id: string, val: ioBroker.StateValue, ack: boolean): Promise<void> {
        this.zustaende.set(id, { val, ack, ts: 1, lc: 1, from: '', q: 0 });
        return Promise.resolve();
    }
    public getStateAsync(id: string): Promise<ioBroker.State | undefined> {
        return Promise.resolve(this.zustaende.get(id));
    }
    public getObjectViewAsync(
        _design: 'system',
        art: 'device' | 'state',
    ): Promise<{ rows: { id: string; value: ioBroker.Object }[] }> {
        const rows = [...this.objekte.entries()]
            .filter(([id, o]) => id.startsWith('ble.') && o.type === art)
            .map(([id, value]) => ({ id: `${this.namespace}.${id}`, value }));
        return Promise.resolve({ rows });
    }
    public name(mac: string): unknown {
        return this.objekte.get(`ble.${mac}`)?.common.name;
    }
}

// Erfundene Adressen, keine echten Sensoren
const MAC = 'a4c1380000aa';
const MAC2 = 'a4c1380000bb';
const geraet = (name?: string, mac = MAC): BleGeraet => ({
    mac,
    ...(name ? { name } : {}),
    rssi: -60,
    typ: 'xiaomi',
    werte: { temperatur: 21.5, feuchte: 48 },
});

describe('Namen der Bluetooth-Sensoren', () => {
    it('liest MAC-Adressen in allen üblichen Schreibweisen', () => {
        expect(macAus('A4:C1:38:00:00:AA')).to.equal(MAC);
        expect(macAus(' a4-c1-38-00-00-aa ')).to.equal(MAC);
        expect(macAus('a4c1380000aa')).to.equal(MAC);
        expect(macAus('a4c1380000a')).to.equal(undefined);
        expect(macAus('../a4c1380000aa')).to.equal(undefined);
        expect(macAus(7)).to.equal(undefined);
    });

    it('benennt neue Sensoren automatisch und folgt dem gesendeten Namen, solange es keinen eigenen gibt', async () => {
        const baum = new Baum();
        const ble = new BleAblage(baum);
        await ble.melde('tab5-e30d86', [geraet()]);
        expect(baum.name(MAC)).to.equal(`Xiaomi ${MAC}`);
        await ble.melde('tab5-e30d86', [geraet('MJ_HT_V1')]);
        expect(baum.name(MAC)).to.equal('MJ_HT_V1');
        expect(await ble.name(MAC)).to.deep.equal({ name: 'MJ_HT_V1', eigen: '', automatisch: 'MJ_HT_V1' });
    });

    it('überschreibt eigene Namen nie und kehrt mit leerem Namen zum automatischen zurück', async () => {
        const baum = new Baum();
        const geaendert: string[] = [];
        const ble = new BleAblage(baum, mac => geaendert.push(mac));
        await ble.melde('tab5-e30d86', [geraet()]);
        expect(await ble.setzeName(MAC, '  Balkon ')).to.equal('Balkon');
        await ble.melde('tab5-e30d86', [geraet('MJ_HT_V1')]);
        expect(baum.name(MAC)).to.equal('Balkon');
        expect(await ble.setzeName(MAC, '')).to.equal('MJ_HT_V1');
        expect(baum.name(MAC)).to.equal('MJ_HT_V1');
        expect(geaendert).to.deep.equal([MAC, MAC]);
    });

    it('behandelt ältere Objekte als automatisch benannt und merkt sich Umbenennen im Objektbaum', async () => {
        const baum = new Baum();
        baum.objekte.set(`ble.${MAC}`, {
            _id: `myzel-displays.0.ble.${MAC}`,
            type: 'device',
            common: { name: 'MJ_HT_V1' },
            native: { typ: 'xiaomi' },
        });
        const geaendert: string[] = [];
        const ble = new BleAblage(baum, mac => geaendert.push(mac));
        expect((await ble.name(MAC))?.eigen).to.equal('');
        // im Objektbaum umbenannt
        const obj = baum.objekte.get(`ble.${MAC}`)!;
        obj.common.name = 'Küche';
        ble.objektGeaendert(MAC, obj);
        await Promise.resolve();
        expect(obj.native.name).to.equal('Küche');
        expect(geaendert).to.deep.equal([MAC]);
        await ble.melde('tab5-e30d86', [geraet('MJ_HT_V1')]);
        expect(baum.name(MAC)).to.equal('Küche');
        // eigene Änderungen des Adapters gelten nicht als Umbenennen
        ble.objektGeaendert(MAC, baum.objekte.get(`ble.${MAC}`));
        expect(geaendert).to.deep.equal([MAC]);
    });

    it('übernimmt die Tabelle nur bei Änderung, Namen aus dem Gerätemanager bleiben', async () => {
        const baum = new Baum();
        const tabelle = [
            { mac: 'A4:C1:38:00:00:AA', name: 'Balkon' },
            { mac: 'A4:C1:38:00:00:BB', name: 'Bad' },
            { mac: 'kaputt', name: 'x' },
            { mac: '', name: '' },
        ];
        let ble = new BleAblage(baum);
        expect(await ble.tabelleUebernehmen(tabelle)).to.deep.equal({ gesetzt: 2, ungueltig: 1 });
        expect(baum.name(MAC)).to.equal('Balkon');
        expect(baum.name(MAC2)).to.equal('Bad'); // noch nie gehört, schon benannt
        await ble.setzeName(MAC, 'Terrasse'); // im Suchergebnis

        ble = new BleAblage(baum); // Neustart mit derselben Tabelle
        expect(await ble.tabelleUebernehmen(tabelle)).to.deep.equal({ gesetzt: 0, ungueltig: 1 });
        expect(baum.name(MAC)).to.equal('Terrasse');

        tabelle[0].name = 'Garten'; // in der Tabelle geändert
        ble = new BleAblage(baum);
        expect((await ble.tabelleUebernehmen(tabelle)).gesetzt).to.equal(1);
        expect(baum.name(MAC)).to.equal('Garten');

        tabelle[0].name = ''; // in der Tabelle geleert: wieder automatisch
        ble = new BleAblage(baum);
        expect((await ble.tabelleUebernehmen(tabelle)).gesetzt).to.equal(1);
        expect(baum.name(MAC)).to.equal(automatischerName(MAC));
        ble = new BleAblage(baum);
        expect((await ble.tabelleUebernehmen(tabelle)).gesetzt).to.equal(0);

        // Ein später gehörter Sensor behält den Namen aus der Tabelle und bekommt seinen Typ
        await ble.melde('tab5-e30d86', [geraet('MJ_HT_V1', MAC2)]);
        expect(baum.name(MAC2)).to.equal('Bad');
        expect(baum.objekte.get(`ble.${MAC2}`)?.native.typ).to.equal('xiaomi');
    });

    it('listet die Sensoren mit ihren Datenpunkten und letzten Werten', async () => {
        const baum = new Baum();
        const ble = new BleAblage(baum);
        await ble.melde('tab5-e30d86', [geraet(), geraet(undefined, MAC2)]);
        await ble.setzeName(MAC2, 'Bad');
        const alle = await ble.alle();
        expect(alle.map(s => [s.mac, s.name, s.eigen])).to.deep.equal([
            [MAC2, 'Bad', 'Bad'],
            [MAC, automatischerName(MAC, 'xiaomi'), ''],
        ]);
        expect(alle[0].felder).to.include.members(['temperatur', 'feuchte', 'rssi', 'display', 'zuletzt']);
        expect(await ble.zuletzt(MAC)).to.deep.include({ temperatur: 21.5, feuchte: 48, display: 'tab5-e30d86' });
    });
});
