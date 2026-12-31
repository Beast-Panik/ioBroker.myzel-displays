import type { Datenpunktinfo } from './inhalte/format';
import type { Raummitglied } from './inhalte/grundriss';
import { type Gruppen, gruppenLesen, oberflaeche } from './zigbee-gruppen';
import type { Datenquelle, Zustand } from './inhalte/verteiler';

// Fremde Datenpunkte für die Inhalte der Displays

const nameAus = (name: unknown): string => {
    if (typeof name === 'string') {
        return name;
    }
    if (typeof name === 'object' && name !== null) {
        const n = name as Record<string, unknown>;
        const text = n.de ?? n.en ?? Object.values(n)[0];
        return typeof text === 'string' ? text : '';
    }
    return '';
};

// common.states als Objekt oder als "0:aus;1:an"
const texteAus = (states: unknown): Record<string, string> | undefined => {
    if (typeof states === 'string') {
        const t: Record<string, string> = {};
        for (const teil of states.split(';')) {
            const i = teil.indexOf(':');
            if (i > 0) {
                t[teil.slice(0, i)] = teil.slice(i + 1);
            }
        }
        return Object.keys(t).length > 0 ? t : undefined;
    }
    if (typeof states === 'object' && states !== null && !Array.isArray(states)) {
        const t: Record<string, string> = {};
        for (const [k, v] of Object.entries(states as Record<string, unknown>)) {
            if (typeof v === 'string') {
                t[k] = v;
            }
        }
        return Object.keys(t).length > 0 ? t : undefined;
    }
    return undefined;
};

const zahl = (w: unknown): number | undefined => (typeof w === 'number' && Number.isFinite(w) ? w : undefined);

export class IoBrokerDaten implements Datenquelle {
    public constructor(private readonly adapter: ioBroker.Adapter) {}

    public async lies(dp: string): Promise<Zustand | undefined> {
        const s = await this.adapter.getForeignStateAsync(dp);
        return s ? { val: s.val, ts: s.ts } : undefined;
    }

    public async info(dp: string): Promise<Datenpunktinfo | undefined> {
        const o = await this.adapter.getForeignObjectAsync(dp);
        if (o?.type !== 'state') {
            return undefined;
        }
        const c = o.common;
        // Bluetooth-Sensoren des Proxys: Name des Sensors für Zeilen ohne eigenen Namen
        const ble = dp.startsWith(`${this.adapter.namespace}.ble.`)
            ? /^(.+\.ble\.[0-9a-f]{12})\.[a-z0-9]+$/.exec(dp)
            : null;
        const geraet = ble ? nameAus((await this.adapter.getForeignObjectAsync(ble[1]))?.common?.name) : '';
        return {
            name: nameAus(c.name).slice(0, 40),
            ...(geraet ? { geraet: geraet.slice(0, 40) } : {}),
            typ: c.type,
            einheit: c.unit,
            min: zahl(c.min),
            max: zahl(c.max),
            texte: texteAus(c.states),
            schreibbar: c.write !== false,
        };
    }

    public async abonniere(dps: string[]): Promise<void> {
        for (const dp of dps) {
            await this.adapter.subscribeForeignStatesAsync(dp);
        }
    }

    public async kuendige(dps: string[]): Promise<void> {
        for (const dp of dps) {
            await this.adapter.unsubscribeForeignStatesAsync(dp);
        }
    }

    public async schreibe(dp: string, wert: boolean | number | string): Promise<void> {
        await this.adapter.setForeignStateAsync(dp, wert, false);
    }
}

/**
 * Räume aus ioBroker (enum.rooms) mit ihren Geräten; Kanäle und Datenpunkte eines Geräts zählen nicht noch einmal.
 *
 * @param adapter Adapter
 */
export async function raeumeLesen(adapter: ioBroker.Adapter): Promise<{ name: string; geraete: Raummitglied[] }[]> {
    const enums = (await adapter.getEnumsAsync('rooms'))['enum.rooms'] ?? {};
    const raeume = [];
    for (const [id, e] of Object.entries(enums)) {
        const alle = [...new Set(e.common.members ?? [])];
        const geraete: Raummitglied[] = [];
        for (const m of alle.filter(x => !alle.some(y => x.startsWith(`${y}.`)))) {
            const o = await adapter.getForeignObjectAsync(m);
            if (!o) {
                continue;
            }
            const zustaende = (
                await adapter.getObjectViewAsync('system', 'state', { startkey: `${m}.`, endkey: `${m}.\u9999` })
            ).rows.map(r => r.value);
            geraete.push({
                id: m,
                name: nameAus(o.common?.name) || m,
                zustaende: [...(o.type === 'state' ? [o] : []), ...zustaende].map(z => ({
                    id: z._id,
                    rolle: z.common.role,
                    typ: z.common.type,
                    schreibbar: z.common.write !== false,
                })),
            });
        }
        raeume.push({ name: nameAus(e.common.name) || id.slice('enum.rooms.'.length), geraete });
    }
    return raeume;
}

/**
 * Gruppen der genannten zigbee2mqtt-Instanzen; undefined je Instanz, wenn sie nicht lesbar sind.
 *
 * @param adapter Adapter
 * @param instanzen etwa zigbee2mqtt.0
 */
export async function zigbeeGruppen(
    adapter: ioBroker.Adapter,
    instanzen: string[],
): Promise<Map<string, Gruppen | undefined>> {
    return new Map(
        await Promise.all(
            instanzen.map(async (i): Promise<[string, Gruppen | undefined]> => {
                const o = await adapter.getForeignObjectAsync(`system.adapter.${i}`);
                const adresse = oberflaeche(o?.native ?? {});
                return [i, adresse ? await gruppenLesen(adresse, i) : undefined];
            }),
        ),
    );
}
