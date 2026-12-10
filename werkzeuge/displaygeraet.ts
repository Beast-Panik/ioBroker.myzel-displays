// Ein Display in Node, für Tests und den Simulator: dieselben Schritte wie die Firmware des Tab5. TLS 1.2 mit
// ECDHE-ECDSA, AES-GCM und P-256 wie mbedTLS auf dem ESP32-P4; vertraut wird nur dem Fingerabdruck aus dem Schlüssel,
// geprüft im Handschlag, bevor ein Byte Nutzdaten fließt.
import { createHash } from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';
import WebSocket from 'ws';
import { PFAD } from '../src/displays/anmeldetypen';
import { SCHLUESSELFORMAT } from '../src/displays/kopplungsschluessel';

export interface Schluessel {
    adapterId: string;
    fingerabdruck: string;
    geheimnis: string;
    adressen: string[];
}

// Streng wie die Firmware: genau ein v, a, f, g und ein bis vier h, sonst nichts
export function liesSchluessel(text: string): Schluessel {
    let url: URL;
    try {
        url = new URL(text.trim());
    } catch {
        throw new Error('kein gültiger Schlüssel');
    }
    if (url.protocol !== 'myzeldisplay:' || url.host !== 'koppeln') {
        throw new Error('kein Kopplungsschlüssel für Displays');
    }
    const p = url.searchParams;
    const einzeln = (k: string, muster: RegExp): string => {
        const werte = p.getAll(k);
        if (werte.length !== 1 || !muster.test(werte[0])) {
            throw new Error(`Feld ${k} fehlt oder ist ungültig`);
        }
        return werte[0];
    };
    if (einzeln('v', /^\d+$/) !== String(SCHLUESSELFORMAT)) {
        throw new Error('Schlüsselformat nicht unterstützt');
    }
    const adressen = p.getAll('h');
    if (
        adressen.length < 1 ||
        adressen.length > 4 ||
        adressen.some(h => !/^(\[[0-9a-fA-F:]+\]|[A-Za-z0-9.-]+):\d{1,5}$/.test(h))
    ) {
        throw new Error('Feld h fehlt oder ist ungültig');
    }
    if ([...p.keys()].some(k => !['v', 'a', 'f', 'g', 'h'].includes(k))) {
        throw new Error('unbekanntes Feld im Schlüssel');
    }
    return {
        adapterId: einzeln('a', /^[a-z2-7]{26}$/),
        fingerabdruck: einzeln('f', /^[A-Za-z0-9_-]{43}$/),
        geheimnis: einzeln('g', /^[A-Za-z0-9_-]{22}$/),
        adressen,
    };
}

export interface Schliessung {
    code: number;
    grund: string;
}

export class Displaygeraet {
    private readonly eingang: object[] = [];
    private wartender?: (n: object) => void;
    public readonly geschlossen: Promise<Schliessung>;
    // Fingerabdruck des Zertifikats, das im Handschlag kam (Base64url)
    public gesehen = '';

    private constructor(private readonly ws: WebSocket) {
        ws.on('message', (daten, binaer) => {
            if (binaer || !Buffer.isBuffer(daten)) {
                return;
            }
            const n = JSON.parse(daten.toString('utf8')) as object;
            const w = this.wartender;
            this.wartender = undefined;
            if (w) {
                w(n);
            } else {
                this.eingang.push(n);
            }
        });
        this.geschlossen = new Promise(resolve =>
            ws.once('close', (code, grund) => resolve({ code, grund: grund.toString('utf8') })),
        );
    }

    // Wirft bei falschem Fingerabdruck, bevor eine Nachricht gesendet ist. checkServerIdentity hilft hier nicht: Bei
    // einem selbst signierten Zertifikat ruft Node es ohne rejectUnauthorized gar nicht auf.
    // fingerabdruck undefined: jedes Zertifikat annehmen, wie die Firmware beim Koppeln mit Code.
    public static verbinde(adresse: string, fingerabdruck: string | undefined): Promise<Displaygeraet> {
        let gesehen = '';
        const teile = /^\[?([^\]]+)\]?:(\d+)$/.exec(adresse);
        if (!teile) {
            return Promise.reject(new Error(`Adresse ${adresse} ungültig`));
        }
        const [, host, port] = teile;
        return new Promise((resolve, reject) => {
            const ws = new WebSocket(`wss://${adresse}${PFAD}`, {
                perMessageDeflate: false,
                handshakeTimeout: 5000,
                createConnection: () => {
                    const socket = tls.connect({
                        host,
                        port: Number(port),
                        servername: net.isIP(host) ? '' : host,
                        rejectUnauthorized: false,
                        maxVersion: 'TLSv1.2',
                        ciphers: 'ECDHE-ECDSA-AES128-GCM-SHA256',
                        ecdhCurve: 'P-256',
                    });
                    socket.once('secureConnect', () => {
                        const zertifikat = socket.getPeerX509Certificate();
                        const ist = zertifikat && createHash('sha256').update(zertifikat.raw).digest('base64url');
                        gesehen = ist ?? '';
                        if (fingerabdruck !== undefined && ist !== fingerabdruck) {
                            socket.destroy(new Error('Fingerabdruck passt nicht'));
                        }
                    });
                    return socket;
                },
            });
            ws.once('open', () => {
                const g = new Displaygeraet(ws);
                g.gesehen = gesehen;
                resolve(g);
            });
            ws.once('error', reject);
        });
    }

    public sende(nachricht: object): void {
        this.ws.send(JSON.stringify(nachricht));
    }

    public naechste(fristMs = 5000): Promise<object> {
        const n = this.eingang.shift();
        if (n) {
            return Promise.resolve(n);
        }
        return new Promise((resolve, reject) => {
            const frist = setTimeout(() => {
                this.wartender = undefined;
                reject(new Error('keine Nachricht innerhalb der Frist'));
            }, fristMs);
            this.wartender = m => {
                clearTimeout(frist);
                resolve(m);
            };
        });
    }

    public schliesse(): void {
        this.ws.close(1000);
    }
}
