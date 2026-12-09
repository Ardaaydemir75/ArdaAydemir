// Hier praten we met de Express-API. Alle adressen beginnen met /api:
// de proxy van Angular stuurt ze door naar http://localhost:3000.
// Dit is de enige plek in de app die fetch gebruikt.
export async function api(path: string, options: RequestInit = {}) {
  const response = await fetch('/api' + path, options);

  // 204 No Content: de server stuurt niets terug
  if (response.status === 204) {
    return null;
  }

  const data = await response.json();

  // Bij een fout stuurt onze API altijd { "error": "..." }
  if (!response.ok) {
    throw new Error(data.error ?? 'Er liep iets mis');
  }

  return data;
}

// Hetzelfde, maar met een JSON-body (voor POST, PUT en PATCH)
export function sendJson(method: string, path: string, body: object) {
  return api(path, {
    method: method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// Maakt van { search: 'jan', status: '' } de tekst ?search=jan (lege waarden laten we weg)
export function queryString(params: Record<string, string | number | null | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== '') {
      query.set(key, String(value));
    }
  }
  const text = query.toString();
  return text ? '?' + text : '';
}
