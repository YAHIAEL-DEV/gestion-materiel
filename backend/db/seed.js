import bcrypt from 'bcryptjs';
import { migrate, pool, transaction } from '../src/db.js';

const EQUIPMENT = [
  ['Dell Latitude 5440', 'ordinateur', 'DL-5440-001', 'Salle 1', '2025-09-10'],
  ['Dell Latitude 5440', 'ordinateur', 'DL-5440-002', 'Salle 1', '2025-09-10'],
  ['HP ProBook 450', 'ordinateur', 'HP-450-001', 'Administration', '2024-03-05'],
  ['Écran Samsung 24"', 'ecran', 'SA-24-001', 'Salle 2', '2025-01-20'],
  ['Écran LG 27"', 'ecran', 'LG-27-001', 'Administration', '2025-01-20'],
  ['Imprimante HP LaserJet', 'imprimante', 'HP-LJ-001', 'Accueil', '2023-11-15'],
  ['Switch Cisco 24 ports', 'reseau', 'CS-24-001', 'Local technique', '2022-06-01'],
  ['Projecteur Epson', 'projecteur', 'EP-PJ-001', 'Salle 3', '2024-10-08'],
  ['Projecteur BenQ', 'projecteur', 'BQ-PJ-001', 'Réserve', '2019-02-12'],
];

// Données fictives. Ne fait rien si la base contient déjà des comptes.
await migrate();
await transaction(async (client) => {
  if ((await client.query('SELECT 1 FROM users LIMIT 1')).rowCount) return;
  const hash = await bcrypt.hash(process.env.DEMO_PASSWORD || 'demo1234', 10);
  await client.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES
       ('Admin Démo', 'admin@demo.ma', $1, 'admin'),
       ('Technicien Démo', 'technicien@demo.ma', $1, 'technicien'),
       ('Employé Démo', 'employe@demo.ma', $1, 'utilisateur'),
       ('Salma Démo', 'salma@demo.ma', $1, 'utilisateur')`,
    [hash],
  );
  for (const item of EQUIPMENT) {
    await client.query(
      'INSERT INTO equipment (name, category, serial_number, location, purchase_date) VALUES ($1, $2, $3, $4, $5)',
      item,
    );
  }
  // La base vient d'être créée : les identifiants suivent l'ordre des listes ci-dessus.
  await client.query(`
    INSERT INTO assignments (equipment_id, user_id, assigned_at, returned_at, return_note) VALUES
      (3, 4, now() - interval '40 days', now() - interval '12 days', 'Bon état'),
      (3, 3, now() - interval '10 days', NULL, '');
    INSERT INTO incidents (equipment_id, reporter_id, technician_id, description, status, created_at, resolved_at) VALUES
      (8, 3, 2, 'Image floue', 'resolu', now() - interval '6 days', now() - interval '5 days'),
      (6, 4, NULL, 'Bourrage papier à chaque impression', 'ouvert', now() - interval '1 day', NULL);
    INSERT INTO interventions (incident_id, technician_id, note, created_at) VALUES
      (1, 2, 'Objectif nettoyé et mise au point refaite', now() - interval '5 days');
    UPDATE equipment SET condition = 'en_panne' WHERE id = 6;
    UPDATE equipment SET condition = 'hors_service' WHERE id = 9;`);
});
await pool.end();
console.log('Données de démonstration prêtes.');
