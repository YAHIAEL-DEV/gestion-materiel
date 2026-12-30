import { Router } from 'express';
import PDFDocument from 'pdfkit';
import writeXlsxFile from 'write-excel-file/node';
import { requireRole } from './auth.js';
import { pool } from './db.js';
import { searchEquipment } from './equipment.js';

export const reportsRouter = Router();
reportsRouter.use(requireRole('admin', 'technicien'));

const STATUS_LABELS = {
  disponible: 'Disponible',
  affecte: 'Affecté',
  en_panne: 'En panne',
  en_maintenance: 'En maintenance',
  hors_service: 'Hors service',
};
const CATEGORY_LABELS = {
  ordinateur: 'Ordinateur',
  ecran: 'Écran',
  imprimante: 'Imprimante',
  reseau: 'Réseau',
  projecteur: 'Projecteur',
  autre: 'Autre',
};
const COLUMNS = [
  { title: 'Matériel', width: 145, value: (row) => row.name },
  { title: 'Catégorie', width: 75, value: (row) => CATEGORY_LABELS[row.category] },
  { title: 'N° de série', width: 95, value: (row) => row.serial_number },
  { title: 'Emplacement', width: 90, value: (row) => row.location },
  { title: 'État', width: 80, value: (row) => STATUS_LABELS[row.status] },
  { title: 'Affecté à', width: 90, value: (row) => row.holder_name ?? '' },
];

reportsRouter.get('/stats', async (_req, res) => {
  const [byStatus, byCategory, totals] = await Promise.all([
    pool.query('SELECT status, count(*)::int AS count FROM equipment_view GROUP BY status'),
    pool.query('SELECT category, count(*)::int AS count FROM equipment GROUP BY category ORDER BY count DESC, category'),
    pool.query(
      `SELECT (SELECT count(*)::int FROM equipment) AS equipment,
              (SELECT count(*)::int FROM incidents WHERE status <> 'resolu') AS open_incidents,
              (SELECT count(*)::int FROM reservations WHERE NOT cancelled AND ends_at > now()) AS reservations,
              (SELECT round(extract(epoch FROM avg(resolved_at - created_at)) / 3600, 1)::float
               FROM incidents WHERE status = 'resolu') AS repair_hours`,
    ),
  ]);
  res.json({
    ...totals.rows[0],
    by_status: Object.fromEntries(byStatus.rows.map((row) => [row.status, row.count])),
    by_category: byCategory.rows,
  });
});

reportsRouter.get('/equipment.xlsx', async (req, res) => {
  const rows = await searchEquipment(req.query);
  const data = [
    COLUMNS.map((column) => ({ value: column.title, fontWeight: 'bold' })),
    ...rows.map((row) => COLUMNS.map((column) => ({ type: String, value: column.value(row) }))),
  ];
  const file = await writeXlsxFile(data, { columns: COLUMNS.map(() => ({ width: 24 })) }).toBuffer();
  res.attachment('materiel.xlsx').send(file);
});

reportsRouter.get('/equipment.pdf', async (req, res) => {
  const rows = await searchEquipment(req.query);
  res.attachment('materiel.pdf');
  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: 'État du matériel informatique' } });
  doc.pipe(res);
  doc.fontSize(16).text('État du matériel informatique');
  doc.fontSize(9).text(`${rows.length} matériel(s), le ${new Date().toLocaleDateString('fr-FR')}`).moveDown();
  doc.fontSize(8).table({
    // La hauteur minimale évite que pdfkit coupe les accents des majuscules.
    defaultStyle: { padding: 2, borderColor: '#9fb2b8', align: { x: 'left', y: 'center' } },
    rowStyles: { minHeight: 20 },
    columnStyles: COLUMNS.map((column) => column.width * 0.89),
    data: [COLUMNS.map((column) => column.title), ...rows.map((row) => COLUMNS.map((column) => column.value(row)))],
  });
  doc.end();
});
