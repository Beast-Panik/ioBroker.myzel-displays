import { ARTEN, type Art, RASTER_VORGABE, SEITEN_MAX } from '../inhalte/einstellungen';
import { type Plan, gedreht } from '../inhalte/grundriss';
import { ART_NAMEN } from './anzeigeformular';

// Vorschau der Kachelseiten im Formular „Anzeige einrichten“: ein SVG je Aufruf, Seiten nebeneinander im Seitenformat
// des Displays. Maße und Farben wie in der Firmware (ui.cpp, Kachelseiten im Material Design), geteilt durch 4.
// Überlappende Kacheln sind rot umrandet, Kacheln außerhalb des Rasters werden unter den Seiten genannt; das Display
// lässt sie weg.

const MASS = 4; // Display-Pixel je Vorschau-Pixel
const DISPLAY = { breite: 720, hoehe: 1280, rand: 24, luecke: 16, oben: 150, unten: 72, radius: 28 };
const ABSTAND = 16; // zwischen zwei Seiten
// Farbschema der Firmware (material.h): dunkles Schema aus dem Orange der Startseite
const FARBE = {
    grund: '#1A120D', // SURFACE
    flaeche: '#271E19', // SURF_C
    linie: '#52443C', // OUTLINE_VAR
    text: '#F0DFD7', // ON_SURFACE
    leise: '#D7C2B8', // ON_SURF_VAR
    umriss: '#A08D84', // OUTLINE
    akzent: '#FFB68A', // PRIMARY
    fehler: '#FFB4AB', // ERROR
    fehlerGrund: '#93000A',
};

interface VKachel {
    nr: number;
    seite: number;
    x: number;
    y: number;
    b: number;
    h: number;
    art: Art;
    titel: string;
    drehung: string;
}

const ganz = (v: unknown, min: number, max: number, vorgabe: number): number => {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : vorgabe;
};

const xml = (s: string): string =>
    s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c] ?? c);

// Auf ungefähr `max` Zeichen kürzen; die Vorschau misst keine Schrift, die Zeichenbreite ist geschätzt
const kurz = (s: string, max: number): string => (s.length <= max ? s : `${s.slice(0, Math.max(1, max - 1))}…`);

export interface VorschauEingabe {
    kacheln?: unknown;
    seitentitel?: unknown;
    spalten?: unknown;
    zeilen?: unknown;
}

export function vorschauSvg(e: VorschauEingabe, plan?: Plan): string {
    const spalten = ganz(e.spalten, 1, 12, RASTER_VORGABE.spalten);
    const zeilen = ganz(e.zeilen, 1, 16, RASTER_VORGABE.zeilen);
    const titel = (typeof e.seitentitel === 'string' ? e.seitentitel : '').split(',').map(t => t.trim());
    const kacheln: VKachel[] = [];
    (Array.isArray(e.kacheln) ? e.kacheln : []).forEach((k: unknown, i) => {
        const o = (k && typeof k === 'object' ? k : {}) as Record<string, unknown>;
        const art = ARTEN.includes(o.art as Art) ? (o.art as Art) : 'leer';
        if (art === 'leer') {
            return;
        }
        const voll = art === 'sprechen'; // immer die ganze Seite
        kacheln.push({
            nr: i + 1,
            seite: ganz(o.seite, 1, SEITEN_MAX, 1),
            x: voll ? 1 : ganz(o.x, 1, 12, 1),
            y: voll ? 1 : ganz(o.y, 1, 16, 1),
            b: voll ? spalten : ganz(o.b, 1, 12, 1),
            h: voll ? zeilen : ganz(o.h, 1, 16, 1),
            art,
            titel: typeof o.titel === 'string' ? o.titel.trim() : '',
            drehung: typeof o.drehung === 'string' ? o.drehung : '0',
        });
    });

    const w = DISPLAY.breite / MASS;
    const h = DISPLAY.hoehe / MASS;
    const rand = DISPLAY.rand / MASS;
    const luecke = DISPLAY.luecke / MASS;
    const oben = DISPLAY.oben / MASS;
    const unten = DISPLAY.unten / MASS;
    const zw = (w - 2 * rand - (spalten - 1) * luecke) / spalten;
    const zh = (h - oben - unten - (zeilen - 1) * luecke) / zeilen;

    const innen = kacheln.filter(k => k.x <= spalten && k.y <= zeilen);
    const aussen = kacheln.filter(k => k.x > spalten || k.y > zeilen);
    const seiten = Math.max(1, ...innen.map(k => k.seite));

    // Belegung je Zelle: wo zwei Kacheln eine Zelle teilen, sind beide rot
    const belegt = new Map<string, number[]>();
    for (const k of innen) {
        for (let x = k.x; x < Math.min(k.x + k.b, spalten + 1); x++) {
            for (let y = k.y; y < Math.min(k.y + k.h, zeilen + 1); y++) {
                const schluessel = `${k.seite}/${x}/${y}`;
                belegt.set(schluessel, [...(belegt.get(schluessel) ?? []), k.nr]);
            }
        }
    }
    const ueberlappt = new Set<number>();
    for (const nrn of belegt.values()) {
        if (nrn.length > 1) {
            nrn.forEach(n => ueberlappt.add(n));
        }
    }

    const fuss = aussen.length + (ueberlappt.size ? 1 : 0);
    const breite = seiten * w + (seiten - 1) * ABSTAND;
    const hoehe = h + (fuss ? 8 + fuss * 14 : 0);
    const teile: string[] = [];
    for (let s = 1; s <= seiten; s++) {
        const ox = (s - 1) * (w + ABSTAND);
        const name = titel[s - 1] || `Seite ${s + 1}`;
        teile.push(
            `<g transform="translate(${ox} 0)">`,
            `<rect width="${w}" height="${h}" rx="10" fill="${FARBE.grund}" stroke="${FARBE.linie}"/>`,
            `<text x="${rand}" y="15" font-size="11.5" fill="${FARBE.text}">${xml(kurz(name, 18))}</text>`,
            `<text x="${w - rand}" y="15" font-size="9" text-anchor="end" fill="${FARBE.leise}">12:00</text>`,
            `<text x="${rand}" y="26" font-size="5.5" fill="${FARBE.leise}">Mittwoch, 9. Dezember</text>`,
        );
        // leeres Raster dünn andeuten
        for (let x = 0; x < spalten; x++) {
            for (let y = 0; y < zeilen; y++) {
                teile.push(
                    `<rect x="${f(rand + x * (zw + luecke))}" y="${f(oben + y * (zh + luecke))}" width="${f(zw)}" height="${f(zh)}" rx="${DISPLAY.radius / MASS}" fill="none" stroke="${FARBE.linie}" stroke-dasharray="2 2" stroke-width="0.5"/>`,
                );
            }
        }
        for (const k of innen.filter(k => k.seite === s)) {
            const b = Math.min(k.b, spalten - k.x + 1);
            const hk = Math.min(k.h, zeilen - k.y + 1);
            const x0 = rand + (k.x - 1) * (zw + luecke);
            const y0 = oben + (k.y - 1) * (zh + luecke);
            const kw = b * zw + (b - 1) * luecke;
            const kh = hk * zh + (hk - 1) * luecke;
            const rot = ueberlappt.has(k.nr);
            const zeichen = Math.floor((kw - 10) / 4.2);
            teile.push(
                `<rect x="${f(x0)}" y="${f(y0)}" width="${f(kw)}" height="${f(kh)}" rx="${DISPLAY.radius / MASS}" fill="${rot ? FARBE.fehlerGrund : FARBE.flaeche}" fill-opacity="${rot ? 0.6 : 1}"${rot ? ` stroke="${FARBE.fehler}" stroke-width="1.5"` : ''}/>`,
                `<text x="${f(x0 + 5)}" y="${f(y0 + 11)}" font-size="6.5" fill="${FARBE.akzent}">${xml(kurz(`${k.nr} · ${ART_NAMEN[k.art].de}`, zeichen))}</text>`,
            );
            if ((k.art === 'grundriss' || k.art === 'sprechen') && plan) {
                const ph = k.art === 'sprechen' ? (kh - 19) * 0.45 : kh - 19;
                teile.push(planSvg(gedreht(plan, k.drehung), x0 + 4, y0 + 15, kw - 8, ph));
                if (k.art === 'sprechen') {
                    teile.push(
                        `<circle cx="${f(x0 + kw / 2)}" cy="${f(y0 + kh * 0.75)}" r="${f(kw * 0.18)}" fill="${FARBE.akzent}"/>`,
                    );
                }
            } else if (k.titel && kh >= 24) {
                teile.push(
                    `<text x="${f(x0 + 5)}" y="${f(y0 + 22)}" font-size="8" fill="${FARBE.text}">${xml(kurz(k.titel, Math.floor((kw - 10) / 4.6)))}</text>`,
                );
            }
        }
        // Seitenpunkte wie am Display: die gezeigte Seite als Pille, die anderen als Punkt (die Startseite zählt mit)
        const punkte = seiten + 1;
        const breiten = Array.from({ length: punkte }, (_, i) => (i === s ? 7 : 2.5));
        let px = w / 2 - (breiten.reduce((a, b) => a + b, 0) + (punkte - 1) * 3) / 2;
        for (let i = 0; i < punkte; i++) {
            teile.push(
                i === s
                    ? `<rect x="${f(px)}" y="${f(h - 10.25)}" width="7" height="2.5" rx="1.25" fill="${FARBE.akzent}"/>`
                    : `<circle cx="${f(px + 1.25)}" cy="${f(h - 9)}" r="1.25" fill="${FARBE.umriss}" fill-opacity="0.6"/>`,
            );
            px += breiten[i] + 3;
        }
        teile.push('</g>');
    }
    let y = h + 8;
    if (ueberlappt.size) {
        y += 12;
        teile.push(
            `<text x="0" y="${y}" font-size="9" fill="${FARBE.fehler}">Überlappen sich: ${xml([...ueberlappt].sort((a, b) => a - b).join(', '))}</text>`,
        );
    }
    for (const k of aussen) {
        y += 12;
        teile.push(
            `<text x="0" y="${y}" font-size="9" fill="${FARBE.fehler}">Kachel ${k.nr} liegt außerhalb des Rasters (${spalten} × ${zeilen}) und wird nicht angezeigt</text>`,
        );
    }
    // Ohne Angabe des Zeichensatzes liest der Browser die Bildadresse als Latin-1: Umlaute zerfallen
    const svg =
        '<?xml version="1.0" encoding="UTF-8"?>' +
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${breite + 4} ${hoehe + 4}" width="${breite + 4}" height="${hoehe + 4}" ` +
        `font-family="Roboto, 'Segoe UI', system-ui, sans-serif">${teile.join('')}</svg>`;
    // Alles außerhalb von ASCII als Zeichenreferenz: dann ist das Bild unabhängig vom Zeichensatz, den der Browser annimmt
    const ascii = svg.replace(/[\u0080-\u{10ffff}]/gu, c => `&#${c.codePointAt(0)};`);
    return `data:image/svg+xml;charset=utf-8;base64,${Buffer.from(ascii, 'utf8').toString('base64')}`;
}

// Plan, eingepasst und mittig wie am Display
function planSvg(p: Plan, x: number, y: number, b: number, h: number): string {
    const m = Math.min(b / p.breite, h / p.hoehe);
    if (m <= 0) {
        return '';
    }
    const ox = x + (b - p.breite * m) / 2;
    const oy = y + (h - p.hoehe * m) / 2;
    const punkte = (l: [number, number][]): string => l.map(([a, c]) => `${f(ox + a * m)},${f(oy + c * m)}`).join(' ');
    return [
        `<polygon points="${punkte(p.aussen)}" fill="${FARBE.linie}"/>`,
        ...p.raeume.map(r => `<polygon points="${punkte(r.umriss)}" fill="${FARBE.grund}"/>`),
        ...p.raeume.map(
            r =>
                `<text x="${f(ox + r.mitte[0] * m)}" y="${f(oy + r.mitte[1] * m + 2)}" font-size="5.5" text-anchor="middle" fill="${FARBE.leise}">${xml(kurz(r.name, 14))}</text>`,
        ),
    ].join('');
}

function f(n: number): string {
    return (Math.round(n * 10) / 10).toString();
}
