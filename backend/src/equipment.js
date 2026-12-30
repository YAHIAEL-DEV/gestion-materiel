import { Router } from 'express';
import { requireRole } from './auth.js';
import { pool, transaction } from './db.js';
import { AppError, CATEGORIES, STATUSES, isDate, oneOf, text, toId } from './rules.js';

export const equipmentRouter = Router();
equipmentRouter.use(requireRole());

export async function searchEquipment({ q = '', category = '', status = '' }) {
  if (category) oneOf(category, CATEGORIES, 'catégorie');
  if (status) oneOf(status, STATUSES, 'état');
  const { rows } = await pool.query(
    `SELECT * FROM equipment_view
     WHERE ($1 = '' OR strpos(lower(concat_ws(' ', name, serial_number, location)), lower($1)) > 0)
       AND ($2 = '' OR category = $2)
       AND ($3 = '' OR status = $3)
     ORDER BY name, id`,
    [String(q).trim(), category, status],
  );
  return rows;
}

// Verrouille le matériel : deux actions sur le même matériel passent l'une après l'autre.
export async function lockEquipment(client, id) {
  const { rows } = await client.query('SELECT * FROM equipment WHERE id = $1 FOR UPDATE', [toId(id)]);
  if (!rows[0]) throw new AppError(404, 'Matériel introuvable.');
  return rows[0];
}

function readEquipment(body) {
  const purchaseDate = body.purchase_date || null;
  if (purchaseDate && !isDate(purchaseDate)) throw new AppError(400, "La date d'achat n'est pas valide.");
  return [
    text(body.name, 'nom', 100),
    oneOf(body.category, CATEGORIES, 'catégorie'),
    text(body.serial_number, 'numéro de série', 100),
    text(body.location, 'emplacement', 100),
    purchaseDate,
  ];
}

async function save(sql, values) {
  try {
    return (await pool.query(sql, values)).rows[0];
  } catch (error) {
    if (error.code === '23505') throw new AppError(409, 'Ce numéro de série existe déjà.');
    throw error;
  }
}

equipmentRouter.get('/', async (req, res) => res.json(await searchEquipment(req.query)));

equipmentRouter.get('/:id', async (req, res) => {
  const id = toId(req.params.id);
  const { rows } = await pool.query('SELECT * FROM equipment_view WHERE id = $1', [id]);
  if (!rows[0]) throw new AppError(404, 'Matériel introuvable.');
  const [assignments, reservations] = await Promise.all([
    pool.query(
      `SELECT a.*, u.name AS user_name FROM assignments a JOIN users u ON u.id = a.user_id
       WHERE a.equipment_id = $1 ORDER BY a.assigned_at DESC, a.id DESC`,
      [id],
    ),
    pool.query(
      `SELECT id, starts_at, ends_at FROM reservations
       WHERE equipment_id = $1 AND NOT cancelled AND ends_at > now() ORDER BY starts_at`,
      [id],
    ),
  ]);
  // L'historique nominatif est réservé au personnel.
  const isStaff = req.user.role !== 'utilisateur';
  res.json({ ...rows[0], assignments: isStaff ? assignments.rows : [], reservations: reservations.rows });
});

equipmentRouter.post('/', requireRole('admin'), async (req, res) => {
  const created = await save(
    `INSERT INTO equipment (name, category, serial_number, location, purchase_date)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    readEquipment(req.body),
  );
  res.status(201).json(created);
});

equipmentRouter.put('/:id', requireRole('admin'), async (req, res) => {
  const updated = await save(
    `UPDATE equipment SET name = $1, category = $2, serial_number = $3, location = $4, purchase_date = $5
     WHERE id = $6 RETURNING *`,
    [...readEquipment(req.body), toId(req.params.id)],
  );
  if (!updated) throw new AppError(404, 'Matériel introuvable.');
  res.json(updated);
});

equipmentRouter.delete('/:id', requireRole('admin'), async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM equipment WHERE id = $1', [toId(req.params.id)]);
    if (!rowCount) throw new AppError(404, 'Matériel introuvable.');
  } catch (error) {
    if (error.code === '23503') {
      throw new AppError(409, 'Ce matériel a un historique. Passez-le en « Hors service » au lieu de le supprimer.');
    }
    throw error;
  }
  res.status(204).end();
});

// Changement d'état manuel. Une panne en cours se traite depuis la page Pannes.
equipmentRouter.patch('/:id/condition', requireRole('admin', 'technicien'), async (req, res) => {
  const condition = oneOf(req.body.condition, ['operationnel', 'en_maintenance', 'hors_service'], 'état');
  const updated = await transaction(async (client) => {
    const item = await lockEquipment(client, req.params.id);
    const open = await client.query(
      `SELECT 1 FROM incidents WHERE equipment_id = $1 AND status <> 'resolu'`,
      [item.id],
    );
    if (open.rowCount) throw new AppError(409, "Une panne est en cours. Traitez-la d'abord dans la page Pannes.");
    return (await client.query('UPDATE equipment SET condition = $2 WHERE id = $1 RETURNING *', [item.id, condition])).rows[0];
  });
  res.json(updated);
});
