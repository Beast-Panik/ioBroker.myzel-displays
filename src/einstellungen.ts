import gemeinsam from '../protokoll/v1/gemeinsam.schema.json';
import { erstellePruefer } from './basis/schema';

const schema = {
    type: 'object',
    required: ['port', 'adressen'],
    properties: {
        port: { type: 'integer', minimum: 1024, maximum: 65535 },
        adressen: {
            type: 'array',
            maxItems: 4,
            uniqueItems: true,
            items: { $ref: `${gemeinsam.$id}#/$defs/adresse` },
        },
        ortName: { type: 'string', maxLength: 60 },
        lat: {},
        lon: {},
        livehubUrl: { type: 'string', maxLength: 200 },
        livehubZugang: { type: 'string', maxLength: 400 },
        feeds: {
            type: 'array',
            maxItems: 3,
            items: {
                type: 'object',
                required: ['url'],
                properties: {
                    url: { type: 'string', maxLength: 300 },
                    name: { type: 'string', maxLength: 40 },
                    anzahl: {},
                },
            },
        },
        abfallKalender: {
            type: 'array',
            maxItems: 4,
            items: { type: 'object', properties: { url: { type: 'string', maxLength: 500 } } },
        },
        abfallTonnen: {
            type: 'array',
            maxItems: 12,
            items: {
                type: 'object',
                properties: {
                    text: { type: 'string', maxLength: 100 },
                    name: { type: 'string', maxLength: 30 },
                    farbe: { type: 'string', maxLength: 30 },
                    anzeigen: {},
                },
            },
        },
        bleNamen: {
            type: 'array',
            maxItems: 64,
            items: {
                type: 'object',
                properties: {
                    mac: { type: 'string', maxLength: 40 },
                    name: { type: 'string', maxLength: 60 },
                    info: { type: 'string', maxLength: 300 },
                },
            },
        },
        // ungeprüft: Ein unbrauchbarer Code verhindert nur das Sperren, nicht den Start (sperre.ts)
        sperrCode: {},
        // ungeprüft: Ein unbrauchbarer Plan lässt nur den Grundriss weg (inhalte/grundriss.ts)
        grundrissPlan: {},
        grundrissGeraete: {},
        bleDurchreicheInstanzen: { type: 'string', maxLength: 200 },
        bleDurchreicheNamen: { type: 'string', maxLength: 120 },
        sender: {
            type: 'array',
            maxItems: 10,
            items: {
                type: 'object',
                required: ['url'],
                properties: { name: { type: 'string', maxLength: 40 }, url: { type: 'string', maxLength: 300 } },
            },
        },
    },
};

export const pruefeEinstellungen = erstellePruefer(schema, [gemeinsam]);
