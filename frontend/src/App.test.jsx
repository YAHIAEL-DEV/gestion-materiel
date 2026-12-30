import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App.jsx';
import { formatDate } from './api.js';

const admin = { id: 1, name: 'Nadia', role: 'admin' };
const technician = { id: 2, name: 'Karim', role: 'technicien' };
const employee = { id: 3, name: 'Sara', role: 'utilisateur' };
const laptop = {
  id: 5, name: 'Dell Latitude', category: 'ordinateur', serial_number: 'DL-1', location: 'Salle 1', purchase_date: '2025-09-10',
  condition: 'operationnel', status: 'disponible', assignment_id: null, holder_name: null, assignments: [], reservations: [],
};
const LIST = 'GET /api/equipment?q=&category=&status=';

// Chaque route donne [statut, réponse], ou une fonction qui renvoie ce couple.
function open(path, user, routes = {}) {
  const all = { 'GET /api/auth/me': [200, user], [LIST]: [200, [laptop]], ...routes };
  const fetchMock = vi.fn(async (url, { method }) => {
    const answer = all[`${method} ${url}`] ?? [404, { error: `Route inconnue : ${method} ${url}` }];
    const [status, body] = typeof answer === 'function' ? answer() : answer;
    return { status, ok: status < 400, json: async () => body };
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  return (method, url) => fetchMock.mock.calls
    .filter(([calledUrl, options]) => calledUrl === url && options.method === method)
    .map(([, options]) => options.body && JSON.parse(options.body));
}
const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = (name) => fireEvent.submit(screen.getByRole('button', { name }).closest('form'));
const click = async (name) => fireEvent.click(await screen.findByRole('button', { name }));
const alertText = async () => (await screen.findByRole('alert')).textContent;
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test('une date sans heure garde le même jour', () => {
  expect(formatDate('2025-09-10')).toBe('10/09/2025');
});

test('connexion : une erreur, puis une réussite, puis la déconnexion', async () => {
  let attempts = 0;
  const calls = open('/', null, {
    'POST /api/auth/login': () => (attempts++ ? [200, employee] : [401, { error: 'E-mail ou mot de passe incorrect.' }]),
    'POST /api/auth/logout': [204, null],
  });
  await screen.findByRole('button', { name: 'Se connecter' });
  fill('E-mail', 'sara@test.ma');
  submit('Se connecter');
  expect(await alertText()).toMatch(/incorrect/);
  submit('Se connecter');
  await screen.findByRole('link', { name: 'Dell Latitude' });
  await click('Se déconnecter');
  await screen.findByRole('button', { name: 'Se connecter' });
  expect(calls('POST', '/api/auth/login')[0].email).toBe('sara@test.ma');
});

test('un utilisateur ne voit pas les pages du personnel', async () => {
  open('/comptes', employee);
  await screen.findByRole('heading', { name: 'Matériel' });
  for (const name of ['Comptes', 'Tableau de bord']) expect(screen.queryByRole('link', { name })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Ajouter un matériel' })).toBeNull();
});

test('matériel : les filtres sont envoyés et une liste vide est expliquée', async () => {
  open('/', employee, { 'GET /api/equipment?q=epson&category=&status=': [200, []] });
  await screen.findByRole('link', { name: 'Dell Latitude' });
  fill('Rechercher', 'epson');
  expect(await screen.findByText(/Aucun matériel ne correspond/)).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Dell Latitude' })).toBeNull();
});

test('matériel : un doublon est refusé, puis le matériel est ajouté', async () => {
  let attempts = 0;
  const calls = open('/', admin, {
    'POST /api/equipment': () => (attempts++ ? [201, laptop] : [409, { error: 'Ce numéro de série existe déjà.' }]),
  });
  await click('Ajouter un matériel');
  fill('Nom', 'Dell Latitude');
  submit('Ajouter');
  expect(await alertText()).toMatch(/existe déjà/);
  submit('Ajouter');
  await screen.findByRole('button', { name: 'Ajouter un matériel' });
  expect(calls('POST', '/api/equipment')[0].name).toBe('Dell Latitude');
});

test('fiche : modifier, affecter et réserver', async () => {
  const calls = open('/materiel/5', admin, {
    'GET /api/equipment/5': [200, laptop],
    'GET /api/users': [200, [{ ...employee, active: true }, { ...technician, active: false }]],
    'PUT /api/equipment/5': [200, laptop],
    'POST /api/assignments': [201, {}],
    'POST /api/reservations': [409, { error: 'Ce matériel est déjà réservé sur cette période.' }],
  });
  await screen.findByText("Ce matériel n'a jamais été affecté.");
  await click('Modifier');
  fill('Emplacement', 'Salle 9');
  submit('Enregistrer');
  await screen.findByRole('button', { name: 'Modifier' });
  expect(calls('PUT', '/api/equipment/5')[0].location).toBe('Salle 9');

  await screen.findByRole('option', { name: 'Sara' });
  expect(screen.queryByRole('option', { name: 'Karim' })).toBeNull();
  submit('Affecter');
  await waitFor(() => expect(calls('POST', '/api/assignments')).toEqual([{ equipment_id: 5, user_id: 3 }]));

  fill('Début', '2027-02-01T09:00');
  submit('Réserver');
  expect(await alertText()).toMatch(/déjà réservé/);
  expect(calls('POST', '/api/reservations')[0]).toEqual({
    equipment_id: 5, starts_at: new Date('2027-02-01T09:00').toISOString(), ends_at: '',
  });
});

test('fiche : la suppression demande une confirmation et explique un refus', async () => {
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
  vi.stubGlobal('confirm', confirm);
  let attempts = 0;
  const calls = open('/materiel/5', admin, {
    'GET /api/equipment/5': [200, laptop],
    'GET /api/users': [500, null],
    'DELETE /api/equipment/5': () => (attempts++ ? [204, null] : [409, { error: 'Ce matériel a un historique.' }]),
  });
  await screen.findByText(/Le serveur ne répond pas/);
  await click('Supprimer');
  expect(calls('DELETE', '/api/equipment/5')).toHaveLength(0);
  await click('Supprimer');
  await screen.findByText('Ce matériel a un historique.');
  await click('Supprimer');
  await screen.findByRole('heading', { name: 'Matériel' });
});

test('fiche : enregistrer un retour et voir l\'historique', async () => {
  const assigned = {
    ...laptop, status: 'affecte', assignment_id: 8, holder_name: 'Sara', purchase_date: null,
    assignments: [
      { id: 8, user_name: 'Sara', assigned_at: '2026-12-01T10:00:00Z', returned_at: null, return_note: '' },
      { id: 7, user_name: 'Omar', assigned_at: '2026-10-01T10:00:00Z', returned_at: '2026-11-01T10:00:00Z', return_note: 'Bon état' },
    ],
  };
  const calls = open('/materiel/5', admin, {
    'GET /api/equipment/5': [200, assigned], 'GET /api/users': [200, []], 'POST /api/assignments/8/return': [200, {}],
  });
  await screen.findByText('(Bon état)');
  expect(screen.getByRole('button', { name: 'Réserver' }).disabled).toBe(true);
  fill('Remarque', 'Chargeur manquant');
  submit('Valider le retour');
  await waitFor(() => expect(calls('POST', '/api/assignments/8/return')).toEqual([{ note: 'Chargeur manquant' }]));
});

test('fiche : le technicien change l\'état, l\'utilisateur signale une panne', async () => {
  const broken = { ...laptop, condition: 'hors_service', status: 'hors_service' };
  const calls = open('/materiel/5', technician, {
    'GET /api/equipment/5': () => [200, calls('PATCH', '/api/equipment/5/condition').length ? broken : laptop],
    'PATCH /api/equipment/5/condition': [200, {}],
    'POST /api/incidents': [201, {}],
  });
  await click('Mettre en maintenance');
  await click('Remettre en service');
  await waitFor(() => expect(calls('PATCH', '/api/equipment/5/condition'))
    .toEqual([{ condition: 'en_maintenance' }, { condition: 'operationnel' }]));
  fill('Description', 'Écran noir');
  submit('Signaler');
  await waitFor(() => expect(calls('POST', '/api/incidents')).toEqual([{ equipment_id: 5, description: 'Écran noir' }]));
});

test('fiche : un matériel introuvable affiche un message', async () => {
  open('/materiel/99', employee, { 'GET /api/equipment/99': [404, { error: 'Matériel introuvable.' }] });
  expect(await alertText()).toBe('Matériel introuvable.');
});

test('affectations : seules mes réservations actives sont annulables', async () => {
  const row = { equipment_name: 'Projecteur', user_name: 'Sara', user_id: 3, starts_at: '2030-01-01T09:00:00Z', ends_at: '2030-01-01T10:00:00Z', cancelled: false };
  const calls = open('/affectations', employee, {
    'GET /api/assignments': [200, [
      { id: 1, equipment_name: 'HP', serial_number: 'H1', user_name: 'Sara', assigned_at: '2026-12-01T10:00:00Z', returned_at: null, return_note: '' },
      { id: 2, equipment_name: 'LG', serial_number: 'L1', user_name: 'Sara', assigned_at: '2026-11-01T10:00:00Z', returned_at: '2026-11-05T10:00:00Z', return_note: 'OK' },
    ]],
    'GET /api/reservations': [200, [
      { ...row, id: 1 }, { ...row, id: 2, user_id: 9 }, { ...row, id: 3, cancelled: true },
      { ...row, id: 4, starts_at: '2020-01-01T09:00:00Z', ends_at: '2020-01-01T10:00:00Z' },
    ]],
    'DELETE /api/reservations/1': [204, null],
  });
  await screen.findByText('Terminée');
  expect(screen.getAllByRole('button', { name: 'Annuler' })).toHaveLength(1);
  await click('Annuler');
  await waitFor(() => expect(calls('GET', '/api/reservations')).toHaveLength(2));
});

test('pannes : prendre en charge, ajouter une intervention, résoudre', async () => {
  const incident = {
    id: 4, equipment_name: 'Imprimante', description: 'Bourrage', reporter_name: 'Sara', technician_name: null,
    created_at: '2026-12-01T10:00:00Z', resolved_at: null, status: 'ouvert', interventions: [],
  };
  const done = {
    ...incident, id: 3, status: 'resolu', technician_name: 'Karim', resolved_at: '2026-12-02T10:00:00Z',
    interventions: [{ id: 1, note: 'Rouleau changé', created_at: '2026-12-02T10:00:00Z' }],
  };
  const calls = open('/pannes', technician, {
    'GET /api/incidents': () => [200, [{ ...incident, status: calls('PATCH', '/api/incidents/4/status').length ? 'en_cours' : 'ouvert' }, done]],
    'PATCH /api/incidents/4/status': [200, {}],
    'POST /api/incidents/4/interventions': [201, {}],
  });
  await screen.findByText(/Rouleau changé/);
  await click('Prendre en charge');
  await screen.findByLabelText('Intervention');
  fill('Intervention', 'Nettoyage');
  submit('Ajouter');
  await waitFor(() => expect(screen.getByLabelText('Intervention').value).toBe(''));
  await click('Marquer comme résolue');
  await waitFor(() => expect(calls('PATCH', '/api/incidents/4/status')).toEqual([{ status: 'en_cours' }, { status: 'resolu' }]));
  expect(calls('POST', '/api/incidents/4/interventions')).toEqual([{ note: 'Nettoyage' }]);
});

test("pannes : résoudre enregistre l'intervention déjà écrite", async () => {
  const incident = {
    id: 4, equipment_name: 'Imprimante', description: 'Bourrage', reporter_name: 'Sara', technician_name: 'Karim',
    created_at: '2026-12-01T10:00:00Z', resolved_at: null, status: 'en_cours', interventions: [],
  };
  const calls = open('/pannes', technician, {
    'GET /api/incidents': [200, [incident]],
    'PATCH /api/incidents/4/status': [200, {}],
    'POST /api/incidents/4/interventions': [201, {}],
  });
  await screen.findByLabelText('Intervention');
  fill('Intervention', 'Câble remplacé');
  await click('Marquer comme résolue');
  await waitFor(() => expect(calls('PATCH', '/api/incidents/4/status')).toEqual([{ status: 'resolu' }]));
  expect(calls('POST', '/api/incidents/4/interventions')).toEqual([{ note: 'Câble remplacé' }]);
});

test('comptes : créer, changer un rôle, désactiver', async () => {
  const calls = open('/comptes', admin, {
    'GET /api/users': [200, [{ ...admin, active: true }, { ...employee, active: true }]],
    'POST /api/users': [201, {}],
    'PATCH /api/users/3': [200, {}],
  });
  await screen.findByText('Votre compte');
  await click('Créer un compte');
  fill('Nom', 'Omar');
  submit('Créer');
  await screen.findByRole('button', { name: 'Créer un compte' });
  expect(calls('POST', '/api/users')[0]).toMatchObject({ name: 'Omar', role: 'utilisateur' });
  fill('Rôle de Sara', 'technicien');
  await click('Désactiver');
  await waitFor(() => expect(calls('PATCH', '/api/users/3'))
    .toEqual([{ role: 'technicien', active: true }, { role: 'utilisateur', active: false }]));
});

test('tableau de bord : indicateurs, exports et panne du serveur', async () => {
  open('/tableau-de-bord', technician, {
    'GET /api/reports/stats': [200, {
      equipment: 9, open_incidents: 1, reservations: 2, repair_hours: 24.5, by_status: { disponible: 6 }, by_category: [{ category: 'ecran', count: 2 }],
    }],
  });
  await screen.findByText('24,5 h');
  expect(screen.getByRole('link', { name: 'Exporter en PDF' }).getAttribute('href')).toBe('/api/reports/equipment.pdf');
  cleanup();
  open('/tableau-de-bord', technician, { 'GET /api/reports/stats': [500, null] });
  expect(await alertText()).toMatch(/Le serveur ne répond pas/);
});
