export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const ROLES = ['admin', 'technicien', 'utilisateur'];
export const CATEGORIES = ['ordinateur', 'ecran', 'imprimante', 'reseau', 'projecteur', 'autre'];
export const STATUSES = ['disponible', 'affecte', 'en_panne', 'en_maintenance', 'hors_service'];

export function text(value, label, max = 500) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean) throw new AppError(400, `Champ obligatoire : ${label}.`);
  if (clean.length > max) throw new AppError(400, `Champ trop long : ${label} (${max} caractères au maximum).`);
  return clean;
}

export function oneOf(value, allowed, label) {
  if (!allowed.includes(value)) throw new AppError(400, `Valeur non valide : ${label}.`);
  return value;
}

// Un identifiant absent ou mal écrit devient 0 : la recherche ne trouve rien.
export function toId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : 0;
}

export function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export function period(startsAt, endsAt, now = new Date()) {
  const start = new Date(startsAt ?? Number.NaN);
  const end = new Date(endsAt ?? Number.NaN);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new AppError(400, "La période n'est pas valide.");
  }
  if (start < now) throw new AppError(400, 'Le début doit être dans le futur.');
  if (end <= start) throw new AppError(400, 'La fin doit être après le début.');
  if (end - start > 30 * 24 * 3600 * 1000) throw new AppError(400, 'Une réservation dure 30 jours au maximum.');
  return { start, end };
}
