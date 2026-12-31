import { expect } from 'chai';
import type { AddressInfo } from 'node:net';
import { type WebSocket, WebSocketServer } from 'ws';
import { gruppenAus, gruppenLesen, oberflaeche } from './zigbee-gruppen';

const NACHRICHT = JSON.stringify({
    topic: 'bridge/groups',
    payload: [{ id: 3, friendly_name: 'Lampe', members: [{ ieee_address: '0xa', endpoint: 1 }, {}, null] }, null, {}],
});

describe('Zigbee-Gruppen', () => {
    it('baut die Adresse aus den Einstellungen', () => {
        const ui = { connectionType: 'exmqtt', webUIScheme: 'http', webUIServer: 'zigbee.test', webUIPort: 8080 };
        expect(oberflaeche(ui)).to.equal('ws://zigbee.test:8080/api');
        expect(oberflaeche({ ...ui, webUIScheme: 'https' })).to.equal('wss://zigbee.test:8080/api');
        const ws = { ...ui, connectionType: 'ws', wsScheme: 'ws', wsServerIP: 'z2m.test', wsServerPort: 8081 };
        expect(oberflaeche(ws)).to.equal('ws://z2m.test:8081/api');
        // mit Token nie über diesen Weg, nur die offene Oberfläche
        expect(oberflaeche({ ...ws, wsTokenEnabled: true })).to.equal('ws://zigbee.test:8080/api');
        expect(oberflaeche({})).to.equal(undefined);
        expect(oberflaeche({ ...ui, webUIServer: 'a/b@c' })).to.equal(undefined);
    });

    it('liest nur die Gruppenliste', () => {
        expect([...gruppenAus(NACHRICHT, 'zigbee2mqtt.0')!]).to.deep.equal([
            ['zigbee2mqtt.0.group_3', ['zigbee2mqtt.0.0xa']],
        ]);
        expect(gruppenAus('{"topic":"bridge/info","payload":{}}', 'z')).to.equal(undefined);
        expect(gruppenAus('quatsch', 'z')).to.equal(undefined);
        expect(gruppenAus('null', 'z')).to.equal(undefined);
    });

    const mitServer = async (tu: (ws: WebSocket) => void): Promise<unknown> => {
        const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
        await new Promise(r => server.once('listening', r));
        server.on('connection', tu);
        try {
            const { port } = server.address() as AddressInfo;
            return await gruppenLesen(`ws://127.0.0.1:${port}/api`, 'zigbee2mqtt.0', 300);
        } finally {
            server.close();
        }
    };

    it('fragt die Oberfläche und gibt bei Fehlern auf', async () => {
        const g = await mitServer(ws => {
            ws.send('{"topic":"bridge/state","payload":"online"}');
            ws.send(NACHRICHT);
        });
        expect((g as Map<string, string[]>).size).to.equal(1);
        expect(await mitServer(ws => ws.close(4401, 'Unauthorized'))).to.equal(undefined);
        expect(await mitServer(() => undefined)).to.equal(undefined);
        expect(await gruppenLesen('ws://127.0.0.1:1/api', 'z', 300)).to.equal(undefined);
    });
});
