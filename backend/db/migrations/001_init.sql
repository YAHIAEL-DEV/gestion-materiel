-- btree_gist permet de comparer un matériel (=) et une période (&&) dans la même contrainte.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'technicien', 'utilisateur')),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE equipment (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL
    CHECK (category IN ('ordinateur', 'ecran', 'imprimante', 'reseau', 'projecteur', 'autre')),
  serial_number TEXT NOT NULL UNIQUE,
  location TEXT NOT NULL,
  purchase_date DATE,
  condition TEXT NOT NULL DEFAULT 'operationnel'
    CHECK (condition IN ('operationnel', 'en_panne', 'en_maintenance', 'hors_service')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE assignments (
  id SERIAL PRIMARY KEY,
  equipment_id INTEGER NOT NULL REFERENCES equipment(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  returned_at TIMESTAMPTZ,
  return_note TEXT NOT NULL DEFAULT ''
);
-- Un matériel ne peut avoir qu'une affectation ouverte.
CREATE UNIQUE INDEX one_open_assignment ON assignments (equipment_id) WHERE returned_at IS NULL;

CREATE TABLE reservations (
  id SERIAL PRIMARY KEY,
  equipment_id INTEGER NOT NULL REFERENCES equipment(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  cancelled BOOLEAN NOT NULL DEFAULT false,
  CHECK (ends_at > starts_at),
  -- La base refuse deux réservations actives qui se chevauchent sur le même matériel.
  CONSTRAINT no_overlap EXCLUDE USING gist (
    equipment_id WITH =, tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (NOT cancelled)
);

CREATE TABLE incidents (
  id SERIAL PRIMARY KEY,
  equipment_id INTEGER NOT NULL REFERENCES equipment(id),
  reporter_id INTEGER NOT NULL REFERENCES users(id),
  technician_id INTEGER REFERENCES users(id),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ouvert' CHECK (status IN ('ouvert', 'en_cours', 'resolu')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
-- Une seule panne non résolue par matériel.
CREATE UNIQUE INDEX one_open_incident ON incidents (equipment_id) WHERE status <> 'resolu';

CREATE TABLE interventions (
  id SERIAL PRIMARY KEY,
  incident_id INTEGER NOT NULL REFERENCES incidents(id),
  technician_id INTEGER NOT NULL REFERENCES users(id),
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- L'état affiché est calculé : il ne peut pas contredire les affectations.
CREATE VIEW equipment_view AS
SELECT e.*,
       CASE WHEN e.condition <> 'operationnel' THEN e.condition
            WHEN a.id IS NOT NULL THEN 'affecte'
            ELSE 'disponible' END AS status,
       a.id AS assignment_id, a.user_id AS holder_id, u.name AS holder_name
FROM equipment e
LEFT JOIN assignments a ON a.equipment_id = e.id AND a.returned_at IS NULL
LEFT JOIN users u ON u.id = a.user_id;
