// Ausgehende Abrufe des Adapters (KONZEPT-DISPLAYS.md, N5): nur zu den eingestellten Diensten, mit Frist und Größengrenze.

export type Abrufer = (url: string, kopf?: Record<string, string>) => Promise<{ status: number; text: string }>;

const FRIST_MS = 15_000;
const GROESSTE = 4 * 1024 * 1024;

export const httpAbruf =
    (kennung: string): Abrufer =>
    async (url, kopf = {}) => {
        const antwort = await fetch(url, {
            headers: { 'user-agent': kennung, accept: 'application/json, application/xml, text/xml, */*', ...kopf },
            signal: AbortSignal.timeout(FRIST_MS),
            redirect: 'follow',
        });
        const laenge = Number(antwort.headers.get('content-length') ?? 0);
        if (laenge > GROESSTE) {
            throw new Error('Antwort zu groß');
        }
        const text = await antwort.text();
        if (text.length > GROESSTE) {
            throw new Error('Antwort zu groß');
        }
        return { status: antwort.status, text };
    };

export function fehlerText(e: unknown): string {
    const f = e as { name?: string; message?: string; cause?: { code?: string } };
    if (f?.name === 'TimeoutError' || f?.name === 'AbortError') {
        return 'keine Antwort';
    }
    if (f?.cause?.code === 'ENOTFOUND' || f?.cause?.code === 'EAI_AGAIN') {
        return 'Name nicht auflösbar';
    }
    if (f?.cause?.code === 'ECONNREFUSED') {
        return 'Verbindung abgelehnt';
    }
    return (f?.message ?? String(e)).slice(0, 100);
}

export const httpFehler = (status: number): string =>
    status === 401 || status === 403 ? 'Zugang abgelehnt' : status === 404 ? 'nicht gefunden' : `HTTP ${status}`;
