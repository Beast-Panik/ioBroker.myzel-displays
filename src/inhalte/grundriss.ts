import { type Quelle, leereQuelle, quelleAus } from './einstellungen';
import type { Grundriss } from './typen';

// Grundriss der Wohnung: Der Plan steht als JSON in den Instanzeinstellungen (Meter, x nach rechts, y nach unten) und
// bleibt damit in ioBroker. Hier wird er geprüft, in Vierteldrehungen gedreht und mit den Geräten der Räume verbunden.

export type Punkt = [number, number];
export interface Rechteck {
    x: number;
    y: number;
    b: number;
    h: number;
}
export interface Planraum {
    id: string;
    name: string;
    umriss: Punkt[];
    mitte: Punkt;
}
export interface Plan {
    breite: number;
    hoehe: number;
    aussen: Punkt[];
    raeume: Planraum[];
    tueren: Rechteck[];
    fenster: Rechteck[];
}
export interface Raumgeraet {
    raum: string;
    quelle: Quelle;
}

export const DREHUNGEN = ['0', '90', '180', '270'] as const;
export const RAEUME_MAX = 16;
export const GERAETE_JE_RAUM = 12;
export const RAUM_ARTEN = ['licht', 'schalter', 'thermostat', 'rollladen', 'messwerte'] as const;
export type RaumArt = (typeof RAUM_ARTEN)[number];
const PUNKTE_MAX = 64;
const METER_MAX = 200;

const objekt = (w: unknown): Record<string, unknown> =>
    typeof w === 'object' && w !== null && !Array.isArray(w) ? (w as Record<string, unknown>) : {};
const liste = (w: unknown): unknown[] => (Array.isArray(w) ? w : []);
const mass = (w: unknown): number | undefined =>
    typeof w === 'number' && Number.isFinite(w) && w >= -1 && w <= METER_MAX ? w : undefined;
const punkt = (w: unknown): Punkt | undefined => {
    const [x, y] = liste(w).map(mass);
    return x !== undefined && y !== undefined ? [x, y] : undefined;
};
const linie = (w: unknown): Punkt[] | undefined => {
    const p = liste(w).map(punkt);
    return p.length >= 3 && p.length <= PUNKTE_MAX && p.every(x => x !== undefined) ? p : undefined;
};
const rechteck = (w: unknown): Rechteck | undefined => {
    const o = objekt(w);
    const [x, y, b, h] = [o.x, o.y, o.breite, o.hoehe].map(mass);
    return x !== undefined && y !== undefined && b !== undefined && h !== undefined && b > 0 && h > 0
        ? { x, y, b, h }
        : undefined;
};
const da = <T>(w: T | undefined): w is T => w !== undefined;

/**
 * Liest den Plan; leerer Text ist kein Plan und kein Fehler.
 *
 * @param text JSON aus den Einstellungen
 */
export function planAus(text: unknown): { plan?: Plan; fehler?: string } {
    if (typeof text !== 'string' || !text.trim()) {
        return {};
    }
    let roh: unknown;
    try {
        roh = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
        return { fehler: 'Der Grundriss ist kein gültiges JSON' };
    }
    const o = objekt(roh);
    if (o.einheit !== undefined && o.einheit !== 'm') {
        return { fehler: 'Der Grundriss muss in Metern angegeben sein (einheit "m")' };
    }
    const breite = mass(o.breite);
    const hoehe = mass(o.hoehe);
    if (!breite || !hoehe || breite < 1 || hoehe < 1) {
        return { fehler: 'Dem Grundriss fehlen breite und hoehe' };
    }
    const aussen = linie(objekt(o.waende).aussenkante);
    if (!aussen) {
        return { fehler: 'Dem Grundriss fehlt waende.aussenkante' };
    }
    const raeume: Planraum[] = [];
    for (const r of liste(o.raeume).map(objekt)) {
        const umriss = linie(r.umriss);
        const id = typeof r.id === 'string' ? r.id.trim().slice(0, 40) : '';
        if (!umriss || !id || raeume.some(x => x.id === id)) {
            return { fehler: `Raum ${raeume.length + 1} im Grundriss braucht eine eigene id und einen umriss` };
        }
        const xs = umriss.map(p => p[0]);
        const ys = umriss.map(p => p[1]);
        raeume.push({
            id,
            name: (typeof r.name === 'string' && r.name.trim() ? r.name.trim() : id).slice(0, 40),
            umriss,
            mitte: punkt(r.beschriftung) ?? [
                (Math.min(...xs) + Math.max(...xs)) / 2,
                (Math.min(...ys) + Math.max(...ys)) / 2,
            ],
        });
    }
    if (raeume.length === 0 || raeume.length > RAEUME_MAX) {
        return { fehler: `Der Grundriss braucht 1 bis ${RAEUME_MAX} Räume` };
    }
    return {
        plan: {
            breite,
            hoehe,
            aussen,
            raeume,
            tueren: liste(o.tueren)
                .map(t => rechteck(objekt(t).oeffnung))
                .filter(da)
                .slice(0, 48),
            fenster: liste(o.fenster)
                .map(f => rechteck(objekt(f).oeffnung))
                .filter(da)
                .slice(0, 48),
        },
    };
}

/**
 * Dreht den Plan im Uhrzeigersinn.
 *
 * @param p Plan
 * @param grad 0, 90, 180 oder 270; anderes gilt als 0
 */
export function gedreht(p: Plan, grad: string): Plan {
    let r = p;
    for (let i = Math.max(0, DREHUNGEN.indexOf(grad as (typeof DREHUNGEN)[number])); i > 0; i--) {
        const h = r.hoehe;
        const pt = ([x, y]: Punkt): Punkt => [h - y, x];
        const re = (a: Rechteck): Rechteck => ({ x: h - a.y - a.h, y: a.x, b: a.h, h: a.b });
        r = {
            breite: h,
            hoehe: r.breite,
            aussen: r.aussen.map(pt),
            raeume: r.raeume.map(x => ({ ...x, umriss: x.umriss.map(pt), mitte: pt(x.mitte) })),
            tueren: r.tueren.map(re),
            fenster: r.fenster.map(re),
        };
    }
    return r;
}

const cm = (m: number): number => Math.max(0, Math.round(m * 100));
const flach = (p: Punkt[]): number[] => p.flatMap(([x, y]) => [cm(x), cm(y)]);
const feld = (r: Rechteck): number[] => [cm(r.x), cm(r.y), cm(r.b), cm(r.h)];

// Kennung eines Raums und seiner Geräte auf dem Display, nach der Reihenfolge im Plan
export const raumId = (raum: number): string => `r${raum}`;
export const geraetId = (raum: number, geraet: number): string => `r${raum}g${geraet}`;

// Inhalt für das Display, schon gedreht, in Zentimetern; sprechen zeigt denselben Plan
export function grundrissInhalt(plan: Plan, q: Quelle): Grundriss {
    const p = gedreht(plan, q.tafel);
    return {
        art: q.art === 'sprechen' ? 'sprechen' : 'grundriss',
        titel: (q.titel || (q.art === 'sprechen' ? 'Sprechen' : 'Grundriss')).slice(0, 40),
        breite: cm(p.breite),
        hoehe: cm(p.hoehe),
        aussen: flach(p.aussen),
        raeume: p.raeume.map((r, i) => ({
            inhalt: raumId(i),
            name: r.name,
            umriss: flach(r.umriss),
            mitte: [cm(r.mitte[0]), cm(r.mitte[1])],
        })),
        tueren: p.tueren.map(feld),
        fenster: p.fenster.map(feld),
    };
}

// Zeilen der Einstellungen (raum, art, titel, dp bis dp4) in Quellen; unbrauchbare fallen weg
export function raumgeraeteAus(w: unknown): Raumgeraet[] {
    const je = new Map<string, number>();
    const r: Raumgeraet[] = [];
    for (const o of liste(w).map(objekt)) {
        const raum = typeof o.raum === 'string' ? o.raum : '';
        if (!raum || !RAUM_ARTEN.includes(o.art as RaumArt)) {
            continue;
        }
        const quelle = quelleAus({ art: o.art, titel: o.titel, dp: o.dp, dp2: o.dp2, dp3: o.dp3, dp4: o.dp4 });
        if (!quelle.dp && !quelle.dp2) {
            continue;
        }
        const n = je.get(raum) ?? 0;
        if (n >= GERAETE_JE_RAUM) {
            continue;
        }
        je.set(raum, n + 1);
        if (quelle.art === 'messwerte') {
            const m = leereQuelle('messwerte');
            m.titel = quelle.titel;
            m.zeilen[0] = { name: quelle.titel, dp: quelle.dp, dp2: quelle.dp2, erreichbar: '' };
            r.push({ raum, quelle: m });
        } else {
            r.push({ raum, quelle });
        }
    }
    return r;
}

const PRAESENZ = /\.(presence|occupancy_\d+|anwesen(d|heit))$/i;

// Datenpunkt eines Präsenzmelders (auch je Zone), nach dem Namen; bloße Bewegung (occupancy, motion, PIR) zählt nicht
export const istPraesenz = (dp: string): boolean => PRAESENZ.test(dp);

// Datenpunkt eines Bewegungsmelders, nach dem Namen
export const istBewegung = (dp: string): boolean => /\.(occupancy|motion|pir_detection|bewegung)$/i.test(dp);

// ---------- Vorschlag aus den Räumen von ioBroker ----------

export interface Objektkurz {
    id: string;
    rolle: string;
    typ: string;
    schreibbar: boolean;
}
export interface Raummitglied {
    id: string;
    name: string;
    zustaende: Objektkurz[];
}
export interface Geraetezeile {
    // Überschrift im Admin: Raum und Name
    zeile?: string;
    raum: string;
    art: RaumArt;
    titel: string;
    dp: string;
    dp2: string;
    dp3: string;
    dp4: string;
}

// Diese Adapter führen dieselben Geräte noch einmal oder haben Schalter, die nichts im Raum schalten
const AUSGELASSEN = /^(alexa2|awtrix[^.]*|needalabel|info|admin)\.|^myzel-displays\.\d+\.displays\./;

// Was ein Gerät im Raum ist, nach den Rollen seiner Datenpunkte
export function geraetErkennen(m: Raummitglied): Omit<Geraetezeile, 'raum'> | undefined {
    if (AUSGELASSEN.test(m.id)) {
        return undefined;
    }
    const nach = (test: (z: Objektkurz) => boolean): string => m.zustaende.find(test)?.id ?? '';
    const rolle = (...r: string[]): string => nach(z => r.includes(z.rolle));
    const zeile = (art: RaumArt, dp: string, dp2 = '', dp3 = '', dp4 = ''): Omit<Geraetezeile, 'raum'> => ({
        art,
        titel: m.name.slice(0, 40),
        dp,
        dp2,
        dp3,
        dp4,
    });
    const letzter = (id: string): string => id.slice(id.lastIndexOf('.') + 1);
    const schalter = nach(
        z =>
            z.schreibbar &&
            (z.typ === 'boolean' || z.typ === 'mixed') &&
            /^switch(\.(light|power))?$/.test(z.rolle) &&
            /^(state|switch|on|power|on_off)$/i.test(letzter(z.id)),
    );
    const dimmer = rolle('level.dimmer');
    if (schalter && dimmer) {
        return zeile(
            'licht',
            schalter,
            dimmer,
            rolle('level.color.temperature'),
            rolle('level.color.rgb', 'level.color.hue'),
        );
    }
    const soll = nach(z => z.schreibbar && z.rolle === 'level.temperature');
    const ist = rolle('value.temperature');
    if (soll) {
        return zeile('thermostat', ist, soll);
    }
    const rollladen = nach(z => z.schreibbar && /^level\.(blind|curtain)$/.test(z.rolle));
    if (rollladen) {
        return zeile(
            'rollladen',
            rollladen,
            nach(z => z.schreibbar && /^button\.stop/.test(z.rolle)),
        );
    }
    if (schalter) {
        const licht = m.zustaende.some(z => z.rolle === 'switch.light');
        return zeile(licht ? 'licht' : 'schalter', schalter);
    }
    const feuchte = rolle('value.humidity');
    return ist && feuchte ? zeile('messwerte', ist, feuchte) : undefined;
}

const schlicht = (s: string): string =>
    s
        .toLowerCase()
        .replace(/ä/g, 'ae')
        .replace(/ö/g, 'oe')
        .replace(/ü/g, 'ue')
        .replace(/ß/g, 'ss')
        .replace(/[^a-z0-9]/g, '');

// „Bad“ im Plan und „Badezimmer“ in ioBroker sind derselbe Raum; gleiche Namen gehen vor
export function raumPassend(raum: { id: string; name: string }, namen: string[]): string | undefined {
    const r = [schlicht(raum.name), schlicht(raum.id)];
    return (
        namen.find(n => r.includes(schlicht(n))) ??
        namen.find(n => {
            const s = schlicht(n);
            return s.length >= 3 && r.some(x => x.length >= 3 && (s.startsWith(x) || x.startsWith(s)));
        })
    );
}

// Kennung des Raums, in dem ein Display steht: Sein Name ist der des Raums („Bad“ passt auch zu „Badezimmer“)
export function raumVon(plan: Plan | undefined, name: string): string | undefined {
    const gleich = (plan?.raeume ?? []).findIndex(r => schlicht(r.name) === schlicht(name));
    const i = gleich >= 0 ? gleich : (plan?.raeume ?? []).findIndex(r => raumPassend(r, [name]) !== undefined);
    return i >= 0 ? raumId(i) : undefined;
}

const REIHENFOLGE: Record<RaumArt, number> = { messwerte: 0, thermostat: 1, licht: 2, rollladen: 3, schalter: 4 };

const ZIGBEE = /^(zigbee2mqtt\.\d+)\.(group_\d+)?/;

/**
 * Instanzen von zigbee2mqtt, von denen eine Gruppe in einem Raum steht: Nur dort sind die Mitglieder wichtig.
 *
 * @param raeume Räume in ioBroker mit ihren Geräten
 */
export function gruppenInstanzen(raeume: { geraete: Raummitglied[] }[]): string[] {
    const r = new Set<string>();
    for (const g of raeume.flatMap(x => x.geraete)) {
        const m = ZIGBEE.exec(g.id);
        if (m?.[2]) {
            r.add(m[1]);
        }
    }
    return [...r];
}

/**
 * Ergänzt die Zeilen um Geräte aus den Räumen von ioBroker; vorhandene Zeilen bleiben unverändert. Was in einer Gruppe
 * steckt, die selbst auf einer Raumkarte steht, kommt nicht noch einzeln dazu.
 *
 * @param plan Plan mit den Räumen
 * @param raeume Räume in ioBroker mit ihren Geräten
 * @param vorhanden Zeilen aus dem Formular
 * @param gruppen Mitglieder der Zigbee-Gruppen je Instanz; undefined: nicht lesbar, dann bleiben deren einzelne Lichter weg
 */
export function vorschlag(
    plan: Plan,
    raeume: { name: string; geraete: Raummitglied[] }[],
    vorhanden: Geraetezeile[],
    gruppen: Map<string, Map<string, string[]> | undefined> = new Map(),
): { zeilen: Geraetezeile[]; neu: number; ohneRaum: string[]; inGruppen: number; unklar: number } {
    const zeilen = [...vorhanden];
    const ohneRaum: string[] = [];
    let inGruppen = 0;
    let unklar = 0;
    // Gruppen, die auf einer Karte stehen oder gleich dazukommen
    const gezeigt = new Set<string>();
    for (const r of plan.raeume) {
        const name = raumPassend(
            r,
            raeume.map(x => x.name),
        );
        for (const g of raeume.find(x => x.name === name)?.geraete ?? []) {
            gezeigt.add(g.id);
        }
    }
    for (const z of vorhanden) {
        gezeigt.add(z.dp.slice(0, z.dp.lastIndexOf('.')));
    }
    const mitglieder = new Set<string>();
    for (const g of gruppen.values()) {
        for (const [id, m] of g ?? []) {
            if (gezeigt.has(id)) {
                m.forEach(x => mitglieder.add(x));
            }
        }
    }
    let neu = 0;
    for (const r of plan.raeume) {
        const name = raumPassend(
            r,
            raeume.map(x => x.name),
        );
        const quelle = raeume.find(x => x.name === name);
        if (!quelle) {
            ohneRaum.push(r.name);
            continue;
        }
        const gefunden = quelle.geraete
            .map(m => {
                const g = geraetErkennen(m);
                const z = ZIGBEE.exec(m.id);
                const steht = zeilen.some(x => g?.dp && x.dp === g.dp);
                if (!g || !z || z[2] || steht) {
                    return g;
                }
                if (mitglieder.has(m.id)) {
                    inGruppen++;
                    return undefined;
                }
                if (g.art === 'licht' && gruppen.has(z[1]) && !gruppen.get(z[1])) {
                    unklar++;
                    return undefined;
                }
                return g;
            })
            .filter(da)
            .sort((a, b) => REIHENFOLGE[a.art] - REIHENFOLGE[b.art]);
        for (const g of gefunden) {
            const imRaum = zeilen.filter(z => z.raum === r.id);
            if (imRaum.length >= GERAETE_JE_RAUM) {
                break;
            }
            if (!imRaum.some(z => (g.dp && z.dp === g.dp) || (g.dp2 && z.dp2 === g.dp2))) {
                zeilen.push({ zeile: `${r.id} · ${g.titel}`, raum: r.id, ...g });
                neu++;
            }
        }
    }
    return { zeilen, neu, ohneRaum, inGruppen, unklar };
}
