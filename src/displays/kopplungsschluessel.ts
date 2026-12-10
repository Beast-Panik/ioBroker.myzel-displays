// Kopplungsschlüssel, den der Admin anzeigt und den man auf der Einrichtungsseite des Displays einträgt (KONZEPT-DISPLAYS.md,
// Abschnitt 6). Die Seite läuft im eigenen, verschlüsselten WLAN des Displays; der Schlüssel geht nie offen durchs Heimnetz.
export interface Schluesselangaben {
    adapterId: string;
    fingerabdruck: string;
    geheimnis: string;
    adressen: string[];
}

// Format des Schlüssels, unabhängig von der Protokollversion
export const SCHLUESSELFORMAT = 1;

export function schluesselText(s: Schluesselangaben): string {
    const teile = [
        ['v', String(SCHLUESSELFORMAT)],
        ['a', s.adapterId],
        ['f', s.fingerabdruck],
        ['g', s.geheimnis],
        ...s.adressen.map(h => ['h', h]),
    ];
    return `myzeldisplay://koppeln?${teile.map(([k, w]) => `${k}=${encodeURIComponent(w)}`).join('&')}`;
}
