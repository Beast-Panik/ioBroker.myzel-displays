import WebSocket from 'ws';

// Mitglieder der Zigbee-Gruppen. ioBroker kennt sie nicht, die Oberfläche von Zigbee2MQTT schickt sie beim Verbinden.
// Es wird nur gelesen und nie ein Kennwort oder Token benutzt.

/** Objekt-ID einer Gruppe zu den Objekt-IDs ihrer Geräte */
export type Gruppen = Map<string, string[]>;

const WARTE_MS = 6000;
const MAX_BYTES = 16 * 1024 * 1024;

/**
 * Adresse der Oberfläche aus den Einstellungen des Adapters zigbee2mqtt; undefined: nichts Brauchbares eingetragen.
 *
 * @param native Einstellungen der Instanz
 */
export function oberflaeche(native: Record<string, unknown>): string | undefined {
    const s = (w: unknown): string => (typeof w === 'string' || typeof w === 'number' ? String(w).trim() : '');
    const ws = native.connectionType === 'ws' && native.wsTokenEnabled !== true;
    const [schema, server, port] = ws
        ? [s(native.wsScheme) === 'wss' ? 'wss' : 'ws', s(native.wsServerIP), s(native.wsServerPort)]
        : [s(native.webUIScheme) === 'https' ? 'wss' : 'ws', s(native.webUIServer), s(native.webUIPort)];
    if (!/^[\w.-]+$|^\[[\da-f:]+\]$/i.test(server) || !/^\d{1,5}$/.test(port)) {
        return undefined;
    }
    return `${schema}://${server}:${port}/api`;
}

/**
 * Macht aus der Nachricht bridge/groups die Zuordnung in Objekt-IDs; undefined: andere Nachricht.
 *
 * @param text Nachricht der Oberfläche
 * @param instanz etwa zigbee2mqtt.0
 */
export function gruppenAus(text: string, instanz: string): Gruppen | undefined {
    let n: { topic?: unknown; payload?: unknown } | null;
    try {
        n = JSON.parse(text) as typeof n;
    } catch {
        return undefined;
    }
    if (n?.topic !== 'bridge/groups' || !Array.isArray(n.payload)) {
        return undefined;
    }
    const r: Gruppen = new Map();
    for (const g of n.payload as ({ id?: unknown; members?: unknown } | null)[]) {
        if (typeof g?.id === 'number' && Array.isArray(g.members)) {
            r.set(
                `${instanz}.group_${g.id}`,
                (g.members as ({ ieee_address?: unknown } | null)[])
                    .map(m => m?.ieee_address)
                    .filter((a): a is string => typeof a === 'string')
                    .map(a => `${instanz}.${a}`),
            );
        }
    }
    return r;
}

/**
 * Liest die Gruppen einmal; undefined, wenn die Oberfläche nicht antwortet oder eine Anmeldung verlangt.
 *
 * @param adresse aus oberflaeche()
 * @param instanz etwa zigbee2mqtt.0
 * @param warteMs längste Wartezeit
 */
export function gruppenLesen(adresse: string, instanz: string, warteMs = WARTE_MS): Promise<Gruppen | undefined> {
    return new Promise(resolve => {
        const ws = new WebSocket(adresse, { handshakeTimeout: warteMs, maxPayload: MAX_BYTES });
        const uhr = setTimeout(() => ws.terminate(), warteMs);
        const fertig = (g?: Gruppen): void => {
            clearTimeout(uhr);
            resolve(g);
            ws.terminate();
        };
        ws.on('error', () => fertig());
        ws.on('close', () => fertig());
        ws.on('message', (d: Buffer) => {
            const g = gruppenAus(d.toString(), instanz);
            if (g) {
                fertig(g);
            }
        });
    });
}
