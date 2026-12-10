import type { Kopplung as BasisKopplung, Kopplungsanfrage as BasisKopplungsanfrage } from '../basis/kopplung';

// Anmeldung eines Displays; die allgemeinen Teile stehen in basis/anmeldung.ts.
export interface Geraet {
    modell: string;
    firmware: string;
    breite: number;
    hoehe: number;
    // Raster der Kachelseiten; ältere Firmware nennt es nicht
    raster?: { spalten: number; zeilen: number };
}

export interface Hallo {
    t: 'hallo';
    v: number;
    display: string;
    zugang: string;
    geraet: Geraet;
    max: number;
}

export interface Koppeln {
    t: 'koppeln';
    v: number;
    geheimnis: string;
    display: string;
    geraet: Geraet;
    max: number;
}

export type Kopplung = BasisKopplung<Koppeln>;
export type Kopplungsanfrage = BasisKopplungsanfrage<Koppeln>;

export const GEGENSTELLE = { name: 'Display', genitiv: 'des Displays' };

// Pfad des WebSocket; die App nutzt /v1 an einem anderen Port
export const PFAD = '/display';
export const VERSIONEN = [1];
