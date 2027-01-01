import type { Sperrstand } from '../inhalte/sperre';
import type { Geraet } from './anmeldetypen';
import { datenpunkteFuer, istSprechgeraet } from './steuerung';

export interface DisplayDaten {
    zugangHash: string;
    gekoppeltAm: number;
    geraet: Geraet;
}

export type Displaystand = { art: 'da'; daten: DisplayDaten } | { art: 'fehlt' } | { art: 'beschaedigt' };

export interface Displaywerte {
    online?: boolean;
    adresse?: string;
    zuletzt?: number;
}

// Eigene Schnittstelle, damit die Abläufe ohne ioBroker testbar sind.
export interface Displayablage {
    // Nur ein fehlendes Objekt hebt die Kopplung auf; ein beschädigtes sperrt die Anmeldung, bis es repariert ist.
    stand(id: string): Promise<Displaystand>;
    alle(): Promise<string[]>;
    lege(id: string, daten: DisplayDaten): Promise<void>;
    aendere(id: string, daten: Partial<DisplayDaten>): Promise<void>;
    entferne(id: string): Promise<void>;
    schreibe(id: string, werte: Displaywerte): Promise<void>;
    // Einstellungen der Anzeige (native.anzeige), roh
    anzeige?(id: string): Promise<unknown>;
    setzeAnzeige?(id: string, anzeige: unknown): Promise<void>;
    // Name des Displays (common.name des Geräteobjekts), Vorgabe die Kennung
    name?(id: string): Promise<string>;
    setzeName?(id: string, name: string): Promise<void>;
    // Seitenvorlagen für alle Displays (native.seiten des Ordners vorlagen), roh
    vorlagen?(): Promise<unknown>;
    setzeVorlagen?(vorlagen: unknown): Promise<void>;
}

export const NAME_LAENGE = 40;

// common.name kann Text oder übersetzt sein; ohne brauchbaren Namen gilt die Kennung
export function nameAus(name: unknown, id: string): string {
    const roh =
        typeof name === 'string'
            ? name
            : typeof name === 'object' && name !== null
              ? ((name as Record<string, unknown>).de ?? (name as Record<string, unknown>).en)
              : undefined;
    const text =
        typeof roh === 'string'
            ? [...roh]
                  .filter(z => (z.codePointAt(0) ?? 0) >= 0x20 && z !== '\u007f')
                  .join('')
                  .trim()
            : '';
    return text ? text.slice(0, NAME_LAENGE) : id;
}

const ID = /^[a-z0-9]{2,12}-[0-9a-f]{6}$/;
const istText = (w: unknown): w is string => typeof w === 'string';
const istZahl = (w: unknown): w is number => typeof w === 'number' && Number.isFinite(w);

export const displayIdAus = (namespace: string, objektId: string): string | undefined => {
    const praefix = `${namespace}.displays.`;
    const rest = objektId.startsWith(praefix) ? objektId.slice(praefix.length) : '';
    return ID.test(rest) ? rest : undefined;
};

// Andere Adapter und Skripte können Objekte ändern; gelesen wird nur, was vollständig und stimmig ist.
export function displaystandAus(objekt: { type?: string; native?: unknown } | null | undefined): Displaystand {
    if (!objekt) {
        return { art: 'fehlt' };
    }
    const n = (typeof objekt.native === 'object' && objekt.native !== null ? objekt.native : {}) as Record<
        string,
        unknown
    >;
    const g = (typeof n.geraet === 'object' && n.geraet !== null ? n.geraet : {}) as Record<string, unknown>;
    const gueltig =
        objekt.type === 'device' &&
        istText(n.zugangHash) &&
        /^[0-9a-f]{64}$/.test(n.zugangHash) &&
        istZahl(n.gekoppeltAm) &&
        istText(g.modell) &&
        istText(g.firmware) &&
        istZahl(g.breite) &&
        istZahl(g.hoehe);
    if (!gueltig) {
        return { art: 'beschaedigt' };
    }
    return {
        art: 'da',
        daten: {
            zugangHash: n.zugangHash as string,
            gekoppeltAm: n.gekoppeltAm as number,
            geraet: {
                modell: g.modell as string,
                firmware: g.firmware as string,
                breite: g.breite as number,
                hoehe: g.hoehe as number,
            },
        },
    };
}

const DATENPUNKTE: Record<keyof Displaywerte | 'modell' | 'firmware' | 'aufloesung', ioBroker.StateCommon> = {
    online: {
        name: { de: 'Verbunden', en: 'Connected' },
        type: 'boolean',
        role: 'indicator.reachable',
        read: true,
        write: false,
    },
    adresse: { name: { de: 'Adresse', en: 'Address' }, type: 'string', role: 'info.ip', read: true, write: false },
    zuletzt: {
        name: { de: 'Zuletzt verbunden', en: 'Last connected' },
        type: 'number',
        role: 'date',
        read: true,
        write: false,
    },
    modell: { name: { de: 'Modell', en: 'Model' }, type: 'string', role: 'info.name', read: true, write: false },
    firmware: {
        name: { de: 'Firmware', en: 'Firmware' },
        type: 'string',
        role: 'info.firmware',
        read: true,
        write: false,
    },
    aufloesung: {
        name: { de: 'Auflösung', en: 'Resolution' },
        type: 'string',
        role: 'info.display',
        read: true,
        write: false,
    },
};

// online liegt direkt unter dem Display, alles andere unter info
const pfad = (id: string, name: string): string => `displays.${id}.${name === 'online' ? '' : 'info.'}${name}`;

export class IoBrokerAblage implements Displayablage {
    private readonly beschaedigt = new Set<string>();

    public constructor(private readonly adapter: ioBroker.Adapter) {}

    public async stand(id: string): Promise<Displaystand> {
        const stand = displaystandAus(await this.adapter.getObjectAsync(`displays.${id}`));
        if (stand.art === 'beschaedigt') {
            if (!this.beschaedigt.has(id)) {
                this.beschaedigt.add(id);
                this.adapter.log.warn(
                    `Objekt des Displays ${id} ist beschädigt: Es kann sich nicht anmelden, bleibt aber gekoppelt. ` +
                        'Objekt reparieren oder, um es zu entkoppeln, löschen.',
                );
            }
        } else if (this.beschaedigt.delete(id) && stand.art === 'da') {
            this.adapter.log.info(`Objekt des Displays ${id} ist wieder lesbar`);
        }
        return stand;
    }

    public async alle(): Promise<string[]> {
        const praefix = `${this.adapter.namespace}.displays.`;
        const ansicht = await this.adapter.getObjectViewAsync('system', 'device', {
            startkey: praefix,
            endkey: `${praefix}香`,
        });
        return ansicht.rows.map(r => displayIdAus(this.adapter.namespace, r.id)).filter(id => id !== undefined);
    }

    public async lege(id: string, daten: DisplayDaten): Promise<void> {
        await this.adapter.setObjectNotExistsAsync('displays', {
            type: 'folder',
            common: { name: { de: 'Displays', en: 'Displays' } },
            native: {},
        });
        // Beim erneuten Koppeln bleiben Name und Einstellungen der Anzeige
        const alt = await this.adapter.getObjectAsync(`displays.${id}`);
        const anzeige = (alt?.native as Record<string, unknown> | undefined)?.anzeige;
        await this.adapter.setObjectAsync(`displays.${id}`, {
            type: 'device',
            common: {
                name: alt?.type === 'device' ? alt.common.name : id,
                statusStates: { onlineId: `${this.adapter.namespace}.displays.${id}.online` },
            },
            native: anzeige === undefined ? daten : { ...daten, anzeige },
        });
        await this.steuerungAnlegen(id, daten.geraet.modell);
        await this.geraetSchreiben(id, daten.geraet);
    }

    // Auch für Displays, die vor diesen Datenpunkten gekoppelt wurden oder denen Objekte fehlen
    public async steuerungAnlegen(id: string, modell: string): Promise<void> {
        const { kanaele, punkte } = datenpunkteFuer(modell);
        await this.adapter.setObjectNotExistsAsync(`displays.${id}.info`, {
            type: 'channel',
            common: { name: { de: 'Angaben', en: 'Information' } },
            native: {},
        });
        for (const [name, common] of Object.entries(DATENPUNKTE)) {
            await this.adapter.setObjectNotExistsAsync(pfad(id, name), { type: 'state', common, native: {} });
        }
        for (const [kanal, name] of kanaele) {
            await this.adapter.setObjectNotExistsAsync(`displays.${id}.${kanal}`, {
                type: 'channel',
                common: { name },
                native: {},
            });
        }
        // Datenpunkte der früheren Kamerafunktion (bis 0.1.26) bekämen nie wieder einen Wert
        for (const name of ['anwesend', 'raumhelligkeit']) {
            const alt = `displays.${id}.messwerte.${name}`;
            if (await this.adapter.getObjectAsync(alt)) {
                await this.adapter.delObjectAsync(alt);
            }
        }
        for (const [name, common] of punkte) {
            await this.adapter.setObjectNotExistsAsync(`displays.${id}.${name}`, { type: 'state', common, native: {} });
        }
    }

    public async anzeige(id: string): Promise<unknown> {
        const o = await this.adapter.getObjectAsync(`displays.${id}`);
        return (o?.native as Record<string, unknown> | undefined)?.anzeige;
    }

    public async name(id: string): Promise<string> {
        const o = await this.adapter.getObjectAsync(`displays.${id}`);
        return nameAus(o?.type === 'device' ? o.common.name : undefined, id);
    }

    public async setzeName(id: string, name: string): Promise<void> {
        const o = await this.adapter.getObjectAsync(`displays.${id}`);
        if (o?.type !== 'device') {
            throw new Error('Display nicht gefunden');
        }
        await this.adapter.setObjectAsync(`displays.${id}`, { ...o, common: { ...o.common, name: nameAus(name, id) } });
    }

    // Ganz ersetzen statt extendObject: Das führt native tief zusammen und ließe gelöschte Kacheln stehen
    public async setzeAnzeige(id: string, anzeige: unknown): Promise<void> {
        const o = await this.adapter.getObjectAsync(`displays.${id}`);
        if (o?.type !== 'device') {
            throw new Error('Display nicht gefunden');
        }
        await this.adapter.setObjectAsync(`displays.${id}`, { ...o, native: { ...o.native, anzeige } });
    }

    public async vorlagen(): Promise<unknown> {
        const o = await this.adapter.getObjectAsync('vorlagen');
        return (o?.native as Record<string, unknown> | undefined)?.seiten;
    }

    public async setzeVorlagen(vorlagen: unknown): Promise<void> {
        await this.adapter.setObjectAsync('vorlagen', {
            type: 'folder',
            common: { name: { de: 'Seitenvorlagen', en: 'Page templates' } },
            native: { seiten: vorlagen },
        });
    }

    // Sperrmodus: Schalter für alle Displays, letztes Ereignis; der Stand selbst liegt in native des Kanals
    public async sperreAnlegen(): Promise<void> {
        await this.adapter.setObjectNotExistsAsync('sperre', {
            type: 'channel',
            common: { name: { de: 'Sperrmodus', en: 'Lock mode' } },
            native: {},
        });
        await this.adapter.setObjectNotExistsAsync('sperre.alle', {
            type: 'state',
            common: {
                name: { de: 'Alle Displays sperren', en: 'Lock all displays' },
                type: 'boolean',
                role: 'switch.lock',
                read: true,
                write: true,
            },
            native: {},
        });
        await this.adapter.setObjectNotExistsAsync('sperre.ereignis', {
            type: 'state',
            common: {
                name: {
                    de: 'Letztes Ereignis (JSON): entsperrt oder fehlversuche',
                    en: 'Last event (JSON): entsperrt (unlocked) or fehlversuche (failed attempts)',
                },
                type: 'string',
                role: 'json',
                read: true,
                write: false,
            },
            native: {},
        });
    }

    public async sperrstand(): Promise<unknown> {
        return (await this.adapter.getObjectAsync('sperre'))?.native;
    }

    // Ganz ersetzen wie bei setzeAnzeige, sonst blieben aufgehobene Sperren stehen
    public async setzeSperrstand(stand: Sperrstand): Promise<void> {
        const o = await this.adapter.getObjectAsync('sperre');
        if (o?.type !== 'channel') {
            throw new Error('Objekt sperre fehlt');
        }
        await this.adapter.setObjectAsync('sperre', { ...o, native: { ...stand } });
    }

    public async schreibeWerte(id: string, werte: Record<string, ioBroker.StateValue>): Promise<void> {
        for (const [name, wert] of Object.entries(werte)) {
            await this.adapter.setStateChangedAsync(`displays.${id}.${name}`, wert, true);
        }
    }

    public async aendere(id: string, daten: Partial<DisplayDaten>): Promise<void> {
        const objekt = await this.adapter.getObjectAsync(`displays.${id}`);
        if (objekt?.type !== 'device') {
            return;
        }
        await this.adapter.setObjectAsync(`displays.${id}`, { ...objekt, native: { ...objekt.native, ...daten } });
        if (daten.geraet) {
            await this.geraetSchreiben(id, daten.geraet);
        }
    }

    public async entferne(id: string): Promise<void> {
        this.beschaedigt.delete(id);
        await this.adapter.delObjectAsync(`displays.${id}`, { recursive: true });
    }

    public async schreibe(id: string, werte: Displaywerte): Promise<void> {
        for (const [name, wert] of Object.entries(werte)) {
            if (wert !== undefined) {
                await this.adapter.setStateAsync(pfad(id, name), wert as ioBroker.StateValue, true);
            }
        }
    }

    private async geraetSchreiben(id: string, g: DisplayDaten['geraet']): Promise<void> {
        await this.adapter.setStateAsync(pfad(id, 'modell'), g.modell, true);
        await this.adapter.setStateAsync(pfad(id, 'firmware'), g.firmware, true);
        await this.adapter.setStateAsync(
            pfad(id, 'aufloesung'),
            istSprechgeraet(g.modell) ? '' : `${g.breite}x${g.hoehe}`,
            true,
        );
    }
}
