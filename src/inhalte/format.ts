// Werte aus ioBroker für die Anzeige: Der Adapter rechnet, das Display zeigt (KONZEPT-DISPLAYS.md, Abschnitt 3).

export interface Datenpunktinfo {
    name: string;
    // Name des Geräts, zu dem der Datenpunkt gehört (Bluetooth-Sensoren des Proxys); für Zeilen ohne eigenen Namen
    geraet?: string;
    typ?: string;
    einheit?: string;
    min?: number;
    max?: number;
    texte?: Record<string, string>;
    schreibbar: boolean;
}

const zahlFormat = (stellen: number): Intl.NumberFormat =>
    new Intl.NumberFormat('de-DE', {
        minimumFractionDigits: stellen,
        maximumFractionDigits: stellen,
        useGrouping: false,
    });

export function zahlText(v: number): string {
    return zahlFormat(Number.isInteger(v) || Math.abs(v) >= 100 ? 0 : 1).format(v);
}

export function mitEinheit(wert: string, einheit: string | undefined): string {
    const e = (einheit ?? '').trim();
    if (!e) {
        return wert;
    }
    // wie bisher am Knoten: 6,6° und 71 %
    if (e === '°C' || e === '°') {
        return `${wert}°`;
    }
    return `${wert} ${e}`;
}

export function formatiere(val: unknown, info: Datenpunktinfo | undefined, max = 40): string {
    if (val === null || val === undefined || val === '') {
        return '–';
    }
    const texte = info?.texte;
    const schluessel =
        typeof val === 'string'
            ? val
            : typeof val === 'number' || typeof val === 'boolean'
              ? String(val)
              : JSON.stringify(val);
    if (texte && Object.hasOwn(texte, schluessel)) {
        return texte[schluessel].slice(0, max);
    }
    if (typeof val === 'boolean') {
        return val ? 'an' : 'aus';
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
        return mitEinheit(zahlText(val), info?.einheit).slice(0, max);
    }
    const s = typeof val === 'string' ? val : JSON.stringify(val);
    return s.replace(/\s+/g, ' ').trim().slice(0, max);
}

// true, 1, "true", "on" gelten als an
export function alsJaNein(val: unknown): boolean | null {
    if (typeof val === 'boolean') {
        return val;
    }
    if (typeof val === 'number') {
        return val !== 0;
    }
    if (typeof val === 'string') {
        const s = val.trim().toLowerCase();
        if (['true', 'on', 'an', '1', 'ein', 'ja'].includes(s)) {
            return true;
        }
        if (['false', 'off', 'aus', '0', 'nein'].includes(s)) {
            return false;
        }
    }
    return null;
}

// Helligkeit auf 0 bis 100, nach min und max des Datenpunkts (Vorgabe 0 bis 100)
export function aufProzent(val: unknown, info: Datenpunktinfo | undefined): number | null {
    const v = typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
    if (!Number.isFinite(v)) {
        return null;
    }
    const min = info?.min ?? 0;
    const max = info?.max ?? 100;
    if (max <= min) {
        return null;
    }
    return Math.max(0, Math.min(100, Math.round(((v - min) / (max - min)) * 100)));
}

export function ausProzent(p: number, info: Datenpunktinfo | undefined): number {
    const min = info?.min ?? 0;
    const max = info?.max ?? 100;
    const v = min + (p / 100) * (max - min);
    return max - min > 2 ? Math.round(v) : Math.round(v * 100) / 100;
}

// Weißton: Datenpunkte in Kelvin (Vorgabe), in Mired (Einheit mired oder Werte unter 1000) oder in Prozent (0 bis 100,
// 0 = warm). Am Display immer 0 (warm) bis 100 (kalt).
const KELVIN_VORGABE = { min: 2700, max: 6500 };

type Weissart = 'kelvin' | 'mired' | 'prozent';

function weissart(info: Datenpunktinfo | undefined): Weissart {
    const e = info?.einheit?.toLowerCase() ?? '';
    if (e === 'mired' || e === 'mireds') {
        return 'mired';
    }
    if (e === 'k' || e === 'kelvin') {
        return 'kelvin';
    }
    if (e === '%' || (info?.max !== undefined && info.max <= 100)) {
        return 'prozent';
    }
    if (info?.max !== undefined && info.max < 1000) {
        return 'mired';
    }
    return 'kelvin';
}

function kelvinGrenzen(info: Datenpunktinfo | undefined, art: Weissart): { min: number; max: number } {
    if (art === 'mired') {
        // Mired 153 bis 500 sind etwa 6500 bis 2000 K
        const lo = info?.min ?? 153;
        const hi = info?.max ?? 370;
        return { min: Math.round(1e6 / Math.max(hi, 1)), max: Math.round(1e6 / Math.max(lo, 1)) };
    }
    if (art === 'kelvin' && info?.min !== undefined && info.max !== undefined && info.max > info.min) {
        return { min: info.min, max: info.max };
    }
    return KELVIN_VORGABE;
}

export function weissAus(
    val: unknown,
    info: Datenpunktinfo | undefined,
): { weiss: number; kelvin: number | null } | null {
    const v = typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
    if (!Number.isFinite(v)) {
        return null;
    }
    const art = weissart(info);
    if (art === 'prozent') {
        const p = aufProzent(v, info);
        return p === null ? null : { weiss: p, kelvin: null };
    }
    const g = kelvinGrenzen(info, art);
    const k = art === 'mired' ? 1e6 / Math.max(v, 1) : v;
    const weiss = Math.max(0, Math.min(100, Math.round(((k - g.min) / (g.max - g.min)) * 100)));
    return { weiss, kelvin: Math.round(k / 10) * 10 };
}

export function weissZu(weiss: number, info: Datenpunktinfo | undefined): number {
    const art = weissart(info);
    if (art === 'prozent') {
        return ausProzent(weiss, info);
    }
    const g = kelvinGrenzen(info, art);
    const k = g.min + (weiss / 100) * (g.max - g.min);
    return art === 'mired' ? Math.round(1e6 / k) : Math.round(k);
}

// Farbe: Text (#rrggbb, rrggbb, #rgb), Farbton in Grad (Zahl bis 360) oder 24-Bit-Zahl. Am Display immer #rrggbb.
function hsvZuRgb(h: number, s: number, v: number): [number, number, number] {
    const f = (n: number): number => {
        const k = (n + h / 60) % 6;
        return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
    };
    return [f(5), f(3), f(1)];
}

function rgbZuFarbton(r: number, g: number, b: number): number {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    if (d === 0) {
        return 0;
    }
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return Math.round((h * 60 + 360) % 360);
}

const hex = (r: number, g: number, b: number): string =>
    `#${[r, g, b].map(x => x.toString(16).padStart(2, '0')).join('')}`;

export function farbeAus(val: unknown, info: Datenpunktinfo | undefined): string | null {
    if (typeof val === 'string') {
        const t = val.trim().replace(/^#/, '');
        if (/^[0-9a-f]{6}$/i.test(t)) {
            return `#${t.toLowerCase()}`;
        }
        if (/^[0-9a-f]{3}$/i.test(t)) {
            return `#${[...t]
                .map(c => c + c)
                .join('')
                .toLowerCase()}`;
        }
        return null;
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
        if (info?.typ !== 'string' && (info?.max ?? 0) > 0 && (info?.max ?? 0) <= 360) {
            return hex(...hsvZuRgb(((val % 360) + 360) % 360, 1, 1));
        }
        const n = Math.max(0, Math.min(0xffffff, Math.round(val)));
        return hex((n >> 16) & 255, (n >> 8) & 255, n & 255);
    }
    return null;
}

export function farbeZu(farbe: string, info: Datenpunktinfo | undefined): string | number {
    const n = parseInt(farbe.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    if (info?.typ === 'number') {
        return (info.max ?? 0) > 0 && (info.max ?? 0) <= 360 ? rgbZuFarbton(r, g, b) : n;
    }
    return farbe.toLowerCase();
}
