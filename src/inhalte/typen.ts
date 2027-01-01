// Inhalte und Nachrichten nach dem Aufbau wie in protokoll/v1; die Schemas prüfen sie in den Tests.

export type Himmel =
    | 'unbekannt'
    | 'klar'
    | 'heiter'
    | 'bewoelkt'
    | 'nebel'
    | 'wind'
    | 'regen'
    | 'schneeregen'
    | 'schnee'
    | 'hagel'
    | 'gewitter';

export type Verkehrsmittel = 'sbahn' | 'bus' | 'ubahn' | 'tram' | 'regio' | 'fern' | 'sev' | 'sonst';

export interface Stunde {
    z: number;
    t: number | null;
    r: number | null;
    h: Himmel;
    tag: boolean;
}

export interface Wetter {
    art: 'wetter';
    ort: string;
    temp: number | null;
    himmel: Himmel;
    tag: boolean;
    max: number | null;
    min: number | null;
    regen: number | null;
    stunden: Stunde[];
    zeit: number;
    fehler?: string;
}

export interface Abfahrt {
    linie: string;
    mittel: Verkehrsmittel;
    ziel: string;
    ts: number;
    plan: number;
    verspaetung?: number | null;
    echtzeit: boolean;
    faellt: boolean;
}

export interface Tafel {
    art: 'tafel';
    name: string;
    halt: string;
    fehler?: string;
    abfahrten: Abfahrt[];
}

export interface Messzeile {
    name: string;
    wert: string;
    zusatz?: string;
    erreichbar?: boolean | null;
    zeit?: number | null;
}

export interface Messwerte {
    art: 'messwerte';
    titel: string;
    zeilen: Messzeile[];
}

export interface Sonne {
    art: 'sonne';
    titel?: string;
    lat: number;
    lon: number;
    // fehlt: Auf- und Untergang wie bisher
    ansicht?: 'kurve' | 'ring';
}

// Phase, Auf- und Untergang rechnet das Display selbst
export interface Mond {
    art: 'mond';
    titel?: string;
    lat: number;
    lon: number;
    ansicht: 'phase' | 'woche' | 'monat' | 'bahn' | 'himmel';
}

export interface Sender {
    name: string;
    url: string;
}

export interface Radio {
    art: 'radio';
    sender: Sender[];
}

export interface Text {
    art: 'text';
    titel: string;
    wert: string;
    info?: string;
}

export interface Schalter {
    art: 'schalter';
    titel: string;
    an: boolean | null;
    schreibbar: boolean;
    erreichbar?: boolean | null;
    info?: string;
}

export interface Licht {
    art: 'licht';
    titel: string;
    an: boolean | null;
    hell: number | null;
    // Weißton 0 (warm) bis 100 (kalt), dazu die Farbtemperatur in Kelvin, wenn bekannt
    weiss?: number | null;
    kelvin?: number | null;
    // Farbe als #rrggbb
    farbe?: string | null;
    schreibbar: boolean;
    erreichbar?: boolean | null;
}

export interface Thermostat {
    art: 'thermostat';
    titel: string;
    ist: number | null;
    soll: number | null;
    min: number;
    max: number;
    schritt: number;
    einheit: string;
    schreibbar: boolean;
    // auf der Kachel ein Regler statt − und +
    regler?: boolean;
}

export interface Rollladen {
    art: 'rollladen';
    titel: string;
    // 0 = geschlossen, 100 = offen
    position: number | null;
    stopp: boolean;
    schreibbar: boolean;
}

export interface Nachrichten {
    art: 'nachrichten';
    titel: string;
    meldungen: Meldung[];
    fehler?: string;
}

export interface Meldung {
    quelle: string;
    titel: string;
    // Wettersymbol vor dem Titel (Laufschrift mit Wetter); ältere Firmware zeigt nur den Text
    h?: Himmel;
}

export interface Ticker {
    art: 'ticker';
    // Was die Laufschrift zeigt, für Hinweise am Display („Wetter: …“); fehlt bei reinen Nachrichten
    titel?: string;
    meldungen: Meldung[];
    fehler?: string;
}

// Wetter eines Tages für die Laufschrift: Höchst- und Tiefstwert, höchstes Regenrisiko, Symbol für den Tag
export interface Tagwetter {
    datum: string;
    name: string;
    max: number | null;
    min: number | null;
    regen: number | null;
    h: Himmel;
}

export interface Abfall {
    art: 'abfall';
    titel: string;
    // nach Tagen sortiert; eine Tonne für die Einzelansicht, sonst alle
    tonnen: { name: string; farbe: string; tage: number | null; datum?: string }[];
    fehler?: string;
}

// Grundriss, schon gedreht; alle Maße in Zentimetern, Linien als x, y, x, y, …
export interface Grundriss {
    // sprechen: derselbe Plan zum Auswählen der Räume, die zuhören (ab Tab5 0.16)
    art: 'grundriss' | 'sprechen';
    titel: string;
    breite: number;
    hoehe: number;
    aussen: number[];
    // inhalt: Kennung des Raums (Inhalt raum), seine Karte öffnet sich beim Antippen
    raeume: { inhalt: string; name: string; umriss: number[]; mitte: number[] }[];
    // je x, y, Breite, Höhe
    tueren: number[][];
    fenster: number[][];
    fehler?: string;
}

// Zustand eines Raums und die Inhalte auf seiner Karte
export interface Raum {
    art: 'raum';
    titel: string;
    wert?: string;
    zusatz?: string;
    // brennt mindestens ein Licht; null: kein Licht im Raum oder unbekannt
    licht: boolean | null;
    // erkennt mindestens ein Präsenzmelder jemanden; null: keiner im Raum oder unbekannt
    belegt: boolean | null;
    // meldet mindestens ein Bewegungsmelder Bewegung; null: keiner im Raum oder unbekannt
    bewegung: boolean | null;
    geraete: string[];
}

export type Inhalt =
    | Abfall
    | Grundriss
    | Raum
    | Wetter
    | Tafel
    | Messwerte
    | Sonne
    | Mond
    | Radio
    | Text
    | Schalter
    | Licht
    | Thermostat
    | Rollladen
    | Nachrichten
    | Ticker;

export interface Kachelplatz {
    x: number;
    y: number;
    b: number;
    h: number;
    inhalt: string;
}

export interface Anzeige {
    helligkeit: number;
    akkuDimmen: boolean;
    akkuHelligkeit: number;
    zeitplan: string[] | null;
    wachSek: number;
    startNachSek?: number;
    sensoren?: {
        bewegungWeckt?: boolean;
        geraeusch?: boolean;
        ble?: boolean;
        // Bluetooth-Durchreiche für Etikettendrucker; nur mit ble
        bleDurchreiche?: boolean;
    };
}

export interface Stand {
    t: 'stand';
    start: (string | null)[];
    ticker: string | null;
    seiten: { titel: string; kacheln: Kachelplatz[] }[];
    anzeige: Anzeige;
}

export interface Befehl {
    t: 'befehl';
    n?: number;
    helligkeit?: number;
    an?: boolean;
    seite?: number;
    meldung?: { titel: string; text: string; dauer?: number } | null;
    neustart?: true;
    // wie Antippen: Bildschirm für wachSek an, auch außerhalb des Zeitplans
    wecken?: true;
    radio?: { sender?: number; lautstaerke?: number };
    // einmal abspielen; das Radio pausiert und läuft danach weiter
    durchsage?: { url: string; lautstaerke?: number };
    update?: { version: string; groesse: number; sha256: string };
    // Bluetooth-Sensoren so viele Sekunden suchen; ab Tab5 0.10.13
    bleSuche?: number;
    // Bluetooth-Probe (KONZEPT-DISPLAYS.md 15.2); Ergebnis als bleProbe
    bleProbe?: BleProbeAuftrag;
    // Bluetooth-Durchreiche (KONZEPT-DISPLAYS.md 15.3)
    bleGeraete?: { namen: string[]; sek?: number };
    bleVerbinden?: { kanal: number; name: string; abstand_ms?: number } & BleMerkmalwahl;
    bleSenden?: { kanal: number; nr: number; daten: string };
    bleTrennen?: { kanal: number };
}

// Wahl der Merkmale: ausdrücklich, sonst das erste vorhandene aus bevorzugt, sonst Regel 2
export interface BleMerkmalwahl {
    dienst?: string;
    schreiben?: string;
    melden?: string;
    bevorzugt?: { dienst: string; merkmal: string }[];
}

export interface BleVerbunden {
    kanal: number;
    ok: boolean;
    text: string;
    mtu?: number;
    dienst?: string;
    schreiben?: string;
    melden?: string;
    meldungenAn?: boolean;
    gefunden?: string;
}

// Auftrag der Bluetooth-Probe: Gerät per Namensanfang, Datenblöcke in base64url (je höchstens 512 Bytes)
export interface BleProbeAuftrag {
    name: string;
    dienst?: string;
    schreiben?: string;
    melden?: string;
    bevorzugt?: { dienst: string; merkmal: string }[];
    daten?: string[];
    warten_ms?: number;
    abstand_ms?: number;
}

// Ergebnis der Bluetooth-Probe; ohne Adresse des Geräts
export interface BleProbeErgebnis {
    ok: boolean;
    text: string;
    name?: string;
    rssi?: number;
    mtu: number;
    ms: { suche: number; verbinden: number; dienste: number; senden: number; gesamt: number };
    bytes: number;
    dienst?: string;
    schreiben?: string;
    melden?: string;
    meldungenAn?: boolean;
    meldungen: string[];
    meldungenVerworfen?: number;
    gefunden?: string;
    intern: { vorher: number; tief: number };
    radio: boolean;
}

// Vom Display nach der Anmeldung
export interface Ereignis {
    t: 'ereignis';
    n: number;
    inhalt: string;
    setze: Setze;
}

// Genau eines der Felder
export interface Setze {
    an?: boolean;
    hell?: number;
    weiss?: number;
    farbe?: string;
    soll?: number;
    position?: number;
    stopp?: true;
}

// Warum das Display zuletzt gestartet ist, einmal je Start; ab Tab5 0.14.2
export interface Neustart {
    grund: string;
    // gewollter Neustart
    zweck?: string;
    // Task, der den Neustart ausgelöst hat, und die Laufzeit dabei
    task?: string;
    ende?: number;
    // Laufzeit, als die Hauptschleife zuletzt lief
    schleife?: number;
    // freier interner Speicher kurz davor und der kleinste seit dem Start, KB
    frei?: number;
    tief?: number;
    // Prozent, wenn gerade ein Update lief
    update?: number;
}

export interface DisplayMesswerte {
    neustart?: Neustart;
    rssi?: number;
    akku?: number | null;
    laden?: boolean;
    netzteil?: boolean;
    spannung?: number | null;
    strom?: number | null;
    chiptemp?: number | null;
    laufzeit?: number;
    speicher?: number;
    bewegt?: number;
    lage?: string;
    geraeusch?: number;
    an?: boolean;
    helligkeit?: number;
    // am Display eingestellt (Regler auf der Gerätekarte), einmal nach dem Loslassen; ab Tab5 0.10.7
    hellAmDisplay?: number;
    // ebenso, im Akkubetrieb mit „dunkler“: die Helligkeit für den Akku
    akkuHellAmDisplay?: number;
    seite?: number;
    radio?: { sender: number; lautstaerke?: number; titel?: string };
}

// Bluetooth-Proxy: Werte von Sensoren in der Nähe
export const BLE_WERTE = [
    'temperatur',
    'feuchte',
    'batterie',
    'spannung',
    'druck',
    'helligkeit',
    'co2',
    'bewegung',
    'oeffnung',
    'taste',
] as const;
export type BleWert = (typeof BLE_WERTE)[number];
export interface BleGeraet {
    mac: string;
    name?: string;
    rssi: number;
    typ: 'bthome' | 'pvvx' | 'xiaomi';
    werte: Partial<Record<BleWert, number>>;
}

// Ergebnis einer Bluetooth-Suche: wie der Proxy die Daten eines Geräts lesen kann
export type BleFormat =
    | 'bthome'
    | 'pvvx'
    | 'atc'
    | 'xiaomi'
    | 'bthome-verschluesselt'
    | 'xiaomi-verschluesselt'
    | 'xiaomi-ohne-werte'
    | 'qingping'
    | 'unlesbar';
export interface BleFund {
    mac: string;
    name?: string;
    rssi: number;
    format: BleFormat;
    produkt?: number;
}

// Sperrmodus: gesperrt und aus bestätigen den Stand, entsperrt = richtiger Code, fehlversuche = fünfmal falsch
export interface SperreVomDisplay {
    t: 'sperre';
    stand: 'gesperrt' | 'aus' | 'entsperrt' | 'fehlversuche';
    nr: number;
}

// Abwesend-Knopf: code nur zum Ausschalten nach der Gehzeit
export interface AbwesendVomDisplay {
    t: 'abwesend';
    an: boolean;
    code?: string;
}

export type SprechenVomDisplay =
    // an: Empfänger, fehlt = alle anderen
    | { t: 'sprechStart'; n: number; an?: string[] }
    // 100 ms Ton, IMA-ADPCM mit 16 kHz, Base64url
    | { t: 'sprechTon'; n: number; i: number; d: string }
    | { t: 'sprechEnde'; n: number };

export type VomDisplay =
    | Ereignis
    | { t: 'ble'; geraete: BleGeraet[] }
    | { t: 'bleSuche'; sek: number; geraete: BleFund[] }
    | ({ t: 'bleProbe' } & BleProbeErgebnis)
    | { t: 'bleGeraete'; geraete: { name: string; rssi: number }[]; text?: string }
    | ({ t: 'bleVerbunden' } & BleVerbunden)
    | { t: 'bleGesendet'; kanal: number; nr: number; ok: boolean; text: string; bytes: number }
    | { t: 'bleEmpfang'; kanal: number; daten: string[] }
    | { t: 'bleGetrennt'; kanal: number; grund: string; bytes: number }
    | SperreVomDisplay
    | AbwesendVomDisplay
    | SprechenVomDisplay
    | { t: 'messwerte'; werte: DisplayMesswerte }
    | { t: 'hole'; ab: number; laenge: number }
    | { t: 'update'; stand: 'laedt' | 'fertig' | 'fehler'; prozent?: number; text?: string }
    | { t: 'quittung'; n: number; ok: boolean; text?: string };
