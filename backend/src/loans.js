import { Router } from 'express';
import { requireRole } from './auth.js';
import { pool, transaction } from './db.js';
import { lockEquipment } from './equipment.js';
import { AppError, period, toId } from './rules.js';

async function checkFree(client, item) {
  if (item.condition !== 'operationnel') throw new AppError(409, "Ce matériel n'est pas en état de marche.");
  const { rowCount } = await client.query(
    'SELECT 1 FROM assignments WHERE equipment_id = $1 AND returned_at IS NULL',
    [item.id],
  );
  if (rowCount) throw new AppError(409, 'Ce matériel est déjà affecté.');
}

export const assignmentsRouter = Router();

// Un utilisateur voit ses affectations, le personnel voit tout.
assignmentsRouter.get('/', requireRole(), async (req, res) => {
  const { rows } = await pool.query(
    `SELECT a.*, e.name AS equipment_name, e.serial_number, u.name AS user_name
     FROM assignments a JOIN equipment e ON e.id = a.equipment_id JOIN users u ON u.id = a.user_id
     WHERE $2 <> 'utilisateur' OR a.user_id = $1
     ORDER BY a.assigned_at DESC, a.id DESC`,
    [req.user.id, req.user.role],
  );
  res.json(rows);
});

assignmentsRouter.post('/', requireRole('admin'), async (req, res) => {
  const created = await transaction(async (client) => {
    const item = await lockEquipment(client, req.body.equipment_id);
    await checkFree(client, item);
    const user = (await client.query('SELECT id FROM users WHERE id = $1 AND active', [toId(req.body.user_id)])).rows[0];
    if (!user) throw new AppError(404, 'Employé introuvable ou compte désactivé.');
    const booked = await client.query(
      `SELECT 1 FROM reservations
       WHERE equipment_id = $1 AND user_id <> $2 AND NOT cancelled AND ends_at > now()`,
      [item.id, user.id],
    );
    if (booked.rowCount) throw new AppError(409, 'Ce matériel est réservé par une autre personne.');
    return (await client.query(
      'INSERT INTO assignments (equipment_id, user_id) VALUES ($1, $2) RETURNING *',
      [item.id, user.id],
    )).rows[0];
  });
  res.status(201).json(created);
});

assignmentsRouter.post('/:id/return', requireRole('admin'), async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE assignments SET returned_at = now(), return_note = $2
     WHERE id = $1 AND returned_at IS NULL RETURNING *`,
    [toId(req.params.id), String(req.body.note ?? '').trim().slice(0, 500)],
  );
  if (!rows[0]) throw new AppError(409, 'Affectation introuvable ou matériel déjà rendu.');
  res.json(rows[0]);
});

export const reservationsRouter = Router();
reservationsRouter.use(requireRole());

reservationsRouter.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT r.*, e.name AS equipment_name, u.name AS user_name
     FROM reservations r JOIN equipment e ON e.id = r.equipment_id JOIN users u ON u.id = r.user_id
     WHERE $2 <> 'utilisateur' OR r.user_id = $1
     ORDER BY r.starts_at DESC, r.id DESC`,
    [req.user.id, req.user.role],
  );
  res.json(rows);
});

reservationsRouter.post('/', async (req, res) => {
  const { start, end } = period(req.body.starts_at, req.body.ends_at);
  const created = await transaction(async (client) => {
    const item = await lockEquipment(client, req.body.equipment_id);
    await checkFree(client, item);
    try {
      return (await client.query(
        'INSERT INTO reservations (equipment_id, user_id, starts_at, ends_at) VALUES ($1, $2, $3, $4) RETURNING *',
        [item.id, req.user.id, start, end],
      )).rows[0];
    } catch (error) {
      // 23P01 : la contrainte no_overlap a trouvé un chevauchement.
      if (error.code === '23P01') throw new AppError(409, 'Ce matériel est déjà réservé sur cette période.');
      throw error;
    }
  });
  res.status(201).json(created);
});

reservationsRouter.delete('/:id', async (req, res) => {
  const { rowCount } = await pool.query(
    `UPDATE reservations SET cancelled = true
     WHERE id = $1 AND NOT cancelled AND ends_at > now() AND (user_id = $2 OR $3 = 'admin')`,
    [toId(req.params.id), req.user.id, req.user.role],
  );
  if (!rowCount) throw new AppError(404, 'Réservation introuvable ou déjà terminée.');
  res.status(204).end();
});
