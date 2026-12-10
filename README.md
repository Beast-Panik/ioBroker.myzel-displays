# ioBroker.myzel-displays

Adapter, der die Myzel-Displays mit Inhalten aus ioBroker versorgt und sie verwaltet. Zuerst nur das M5Stack Tab5. Nur für den Eigenbetrieb, nicht im offiziellen ioBroker-Repository. Fertige Stände samt `build/` liegen auf GitHub unter `Beast-Panik/ioBroker.myzel-displays`; von dort installiert ioBroker den Adapter.

Konzept und Entscheidungen: KONZEPT-DISPLAYS.md, Abschnitt 0 (Neuausrichtung vom 9. 12. 2026), Grundsätze in KONZEPT.md.

## Stand

0.1.0: Erste funktionsfähige Version. Displays koppeln (Code oder Schlüssel), Startseite und Kachelseiten im Material Design einrichten, Radio und Durchsagen, Sensoren der Displays, Firmware-Updates über WLAN. Eingerichtet werden die Displays in der Geräteverwaltung des Admin (Instanz `myzel-displays.0`, Zahnrad auf der Karte des Displays), nicht in den Instanz-Einstellungen.

0.0.1: Gerüst aus `@iobroker/create-adapter` 3.1.5 mit den Einstellungen des App-Adapters, noch ohne Funktion.

## Entwickeln

```bash
npm ci
npm run check
npm run lint
npm run build
```

Auf GitHub übertragen: `dev/adapter-auf-github.sh main myzel-displays` im Wurzelordner des Repositorys.
