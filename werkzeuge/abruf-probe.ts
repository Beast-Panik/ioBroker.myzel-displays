// Echte Abrufe von Bright Sky und RSS, ohne Display (npx ts-node werkzeuge/abruf-probe.ts)
import { httpAbruf } from '../src/quellen/abruf';
import { holeFeed } from '../src/quellen/rss';
import { holeWetter } from '../src/quellen/wetter';

void (async () => {
    const abruf = httpAbruf('ioBroker.myzel-displays/probe');
    const w = await holeWetter(abruf, { name: 'Musterstadt', lat: 51.1634, lon: 10.4477 }, 'Europe/Berlin');
    console.log(
        `Wetter: ${w.temp}° ${w.himmel}, max ${w.max} min ${w.min}, Regen ${w.regen} %, ${w.stunden.length} Stunden, ${JSON.stringify(w).length} Byte`,
    );
    const m = await holeFeed(abruf, { url: 'https://www.tagesschau.de/index~rss2.xml', name: 'tagesschau', anzahl: 5 });
    console.log(`RSS: ${m.length} Meldungen, erste: ${m[0]?.titel}`);
})();
