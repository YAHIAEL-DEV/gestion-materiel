import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { requireRole } from './auth.js';
import { pool } from './db.js';
import { AppError, ROLES, oneOf, text, toId } from './rules.js';

const FIELDS = 'id, name, email, role, active';

export const usersRouter = Router();
usersRouter.use(requireRole('admin'));

async function hashPassword(password) {
  // bcrypt ignore ce qui dépasse 72 octets.
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new AppError(400, 'Le mot de passe doit contenir entre 8 et 72 caractères.');
  }
  return bcrypt.hash(password, 10);
}

usersRouter.get('/', async (_req, res) => {
  const { rows } = await pool.query(`SELECT ${FIELDS} FROM users ORDER BY name`);
  res.json(rows);
});

usersRouter.post('/', async (req, res) => {
  const name = text(req.body.name, 'nom', 100);
  const email = text(req.body.email, 'e-mail', 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) throw new AppError(400, "L'e-mail n'est pas valide.");
  const role = oneOf(req.body.role, ROLES, 'rôle');
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING RETURNING ${FIELDS}`,
    [name, email, await hashPassword(req.body.password), role],
  );
  if (!rows[0]) throw new AppError(409, 'Un compte existe déjà avec cet e-mail.');
  res.status(201).json(rows[0]);
});

// Un compte se désactive au lieu de se supprimer : l'historique reste complet.
usersRouter.patch('/:id', async (req, res) => {
  const id = toId(req.params.id);
  const role = oneOf(req.body.role, ROLES, 'rôle');
  const active = oneOf(req.body.active, [true, false], 'compte actif');
  if (id === req.user.id) throw new AppError(409, 'Vous ne pouvez pas modifier votre propre accès.');
  const { rows } = await pool.query(
    `UPDATE users SET role = $2, active = $3 WHERE id = $1 RETURNING ${FIELDS}`,
    [id, role, active],
  );
  if (!rows[0]) throw new AppError(404, 'Compte introuvable.');
  res.json(rows[0]);
});
