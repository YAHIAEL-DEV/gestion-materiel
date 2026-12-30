import { Router } from 'express';
import { requireRole } from './auth.js';
import { pool, transaction } from './db.js';
import { lockEquipment } from './equipment.js';
import { AppError, oneOf, text, toId } from './rules.js';

export const incidentsRouter = Router();
incidentsRouter.use(requireRole());

incidentsRouter.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT i.*, e.name AS equipment_name, r.name AS reporter_name, t.name AS technician_name,
            coalesce((SELECT json_agg(json_build_object('id', v.id, 'note', v.note, 'created_at', v.created_at) ORDER BY v.id)
                      FROM interventions v WHERE v.incident_id = i.id), '[]') AS interventions
     FROM incidents i
     JOIN equipment e ON e.id = i.equipment_id
     JOIN users r ON r.id = i.reporter_id
     LEFT JOIN users t ON t.id = i.technician_id
     WHERE $2 <> 'utilisateur' OR i.reporter_id = $1
     ORDER BY i.status = 'resolu', i.created_at DESC, i.id DESC`,
    [req.user.id, req.user.role],
  );
  res.json(rows);
});

incidentsRouter.post('/', async (req, res) => {
  const description = text(req.body.description, 'description');
  const created = await transaction(async (client) => {
    const item = await lockEquipment(client, req.body.equipment_id);
    if (item.condition === 'hors_service') throw new AppError(409, 'Ce matériel est hors service.');
    const open = await client.query(
      `SELECT 1 FROM incidents WHERE equipment_id = $1 AND status <> 'resolu'`,
      [item.id],
    );
    if (open.rowCount) throw new AppError(409, 'Une panne est déjà signalée pour ce matériel.');
    await client.query(`UPDATE equipment SET condition = 'en_panne' WHERE id = $1`, [item.id]);
    return (await client.query(
      'INSERT INTO incidents (equipment_id, reporter_id, description) VALUES ($1, $2, $3) RETURNING *',
      [item.id, req.user.id, description],
    )).rows[0];
  });
  res.status(201).json(created);
});

// ouvert -> en_cours -> resolu. L'état du matériel suit dans la même transaction.
const STEPS = {
  en_cours: { from: 'ouvert', condition: 'en_maintenance' },
  resolu: { from: 'en_cours', condition: 'operationnel' },
};

incidentsRouter.patch('/:id/status', requireRole('technicien', 'admin'), async (req, res) => {
  const status = oneOf(req.body.status, Object.keys(STEPS), 'statut');
  const step = STEPS[status];
  const updated = await transaction(async (client) => {
    const { rows } = await client.query(
      `UPDATE incidents SET status = $2,
         technician_id = coalesce(technician_id, $3),
         resolved_at = CASE WHEN $2 = 'resolu' THEN now() END
       WHERE id = $1 AND status = $4 RETURNING *`,
      [toId(req.params.id), status, req.user.id, step.from],
    );
    if (!rows[0]) throw new AppError(409, 'Cette étape n\'est pas possible pour cette panne.');
    await client.query('UPDATE equipment SET condition = $2 WHERE id = $1', [rows[0].equipment_id, step.condition]);
    return rows[0];
  });
  res.json(updated);
});

incidentsRouter.post('/:id/interventions', requireRole('technicien', 'admin'), async (req, res) => {
  const { rows } = await pool.query(
    `INSERT INTO interventions (incident_id, technician_id, note)
     SELECT id, $2, $3 FROM incidents WHERE id = $1 AND status = 'en_cours' RETURNING *`,
    [toId(req.params.id), req.user.id, text(req.body.note, 'intervention')],
  );
  if (!rows[0]) throw new AppError(409, "Prenez d'abord cette panne en charge.");
  res.status(201).json(rows[0]);
});
