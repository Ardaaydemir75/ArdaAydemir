// Hulpmiddelen voor HTTP-fouten en het controleren van invoer.

// Een fout met een HTTP-statuscode. De errorhandler in server.js zet die om in een JSON-antwoord.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (message) => new HttpError(400, message);
export const notFound = (message = 'Niet gevonden') => new HttpError(404, message);
export const forbidden = (message = 'Je hebt hier geen toegang toe') => new HttpError(403, message);

// Vertrouw nooit zomaar wat de client stuurt: elk veld wordt gecontroleerd.

export function text(body, field, { required = true, max = 200 } = {}) {
  const value = body?.[field];
  if (value === undefined || value === null || value === '') {
    if (required) throw badRequest(`${field} is verplicht`);
    return null;
  }
  if (typeof value !== 'string') throw badRequest(`${field} moet tekst zijn`);
  const trimmed = value.trim();
  if (required && trimmed === '') throw badRequest(`${field} is verplicht`);
  if (trimmed.length > max) throw badRequest(`${field} mag maximaal ${max} tekens lang zijn`);
  return trimmed === '' ? null : trimmed;
}

export function emailAddress(body, field = 'email') {
  const value = text(body, field, { max: 254 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw badRequest(`${field} is geen geldig e-mailadres`);
  return value.toLowerCase();
}

export function date(body, field, { required = true } = {}) {
  const value = text(body, field, { required, max: 10 });
  if (value === null) return null;
  // JJJJ-MM-DD én een datum die echt bestaat (geen 2026-02-31)
  const parsed = new Date(value + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw badRequest(`${field} moet een datum zijn in de vorm JJJJ-MM-DD`);
  }
  return value;
}

export function oneOf(body, field, options) {
  const value = body?.[field];
  if (!options.includes(value)) throw badRequest(`${field} moet een van deze waarden zijn: ${options.join(', ')}`);
  return value;
}

export function id(value, name = 'id') {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) throw badRequest(`${name} moet een positief geheel getal zijn`);
  return number;
}

export function password(body, field = 'password') {
  const value = body?.[field];
  if (typeof value !== 'string' || value.length < 8) throw badRequest(`${field} moet minstens 8 tekens lang zijn`);
  if (value.length > 72) throw badRequest(`${field} mag maximaal 72 tekens lang zijn`); // limiet van bcrypt
  return value;
}

// Paginatie: ?limit=25&offset=0. Nooit meer dan 100 rijen per keer.
export function paging(query) {
  const limit = Math.min(Math.max(Number(query.limit) || 25, 1), 100);
  const offset = Math.max(Number(query.offset) || 0, 0);
  return { limit, offset };
}
