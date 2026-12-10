// Testfälle für den Schlüssel-Parser der Firmware (lib/myzel-link/pruefung im Tab5-Projekt): je Zeile "ok" oder "nein" und ein Schlüssel.
import { randomBytes } from 'node:crypto';
import { neueAdapterId, neuesGeheimnis } from '../src/basis/kodierung';
import { schluesselText } from '../src/displays/kopplungsschluessel';

const fp = randomBytes(32).toString('base64url');
const g = neuesGeheimnis();
const a = neueAdapterId();
const s = (adressen: string[]): string => schluesselText({ adapterId: a, fingerabdruck: fp, geheimnis: g, adressen });
const gut = s(['myzel.example:8096']);
const faelle: [string, string][] = [
    ['ok', gut],
    ['ok', `  ${gut}\n`],
    ['ok', s(['[fd00::1]:8096', 'iobroker.example:8096', 'iobroker:1', 'a.b.c:65535'])],
    ['nein', s(['a:1', 'b:2', 'c:3', 'd:4', 'e:5'])],
    ['nein', s([])],
    ['nein', s(['ohne-port'])],
    ['nein', s(['host:0'])],
    ['nein', s(['host:65536'])],
    ['nein', s(['[zz::1]:1'])],
    ['nein', s(['host name:1'])],
    ['nein', gut.replace('myzeldisplay:', 'myzelapp:')],
    ['nein', gut.replace('v=1', 'v=2')],
    ['nein', `${gut}&g=${g}`],
    ['nein', `${gut}&x=1`],
    ['nein', gut.replace(/&f=[^&]*/, `&f=${fp.slice(1)}`)],
    ['nein', gut.replace(/&g=[^&]*/, `&g=${g}A`)],
    ['nein', gut.replace(/&a=[^&]*/, `&a=${a.toUpperCase()}`)],
    ['nein', gut.replace('%3A', '%3')],
    ['nein', `${gut}&h`],
    ['nein', 'Hallo'],
    ['nein', ''],
];
for (const [e, t] of faelle) {
    console.log(`${e} ${t.replace(/\n/g, ' ')}`);
}
