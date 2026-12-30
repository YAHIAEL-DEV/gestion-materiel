import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { app } from '../src/app.js';
import { migrate, pool } from '../src/db.js';

const PASSWORD = 'motdepasse';
let hash;
let admin;
let technician;
let user;

async function login(name, role) {
  await pool.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
    [name, `${name}@test.ma`, hash, role],
  );
  const agent = request.agent(app);
  agent.id = (await agent.post('/api/auth/login').send({ email: `${name}@test.ma`, password: PASSWORD }).expect(200)).body.id;
  return agent;
}

const laptop = (serial = 'SN-1') => ({
  name: 'Dell Latitude', category: 'ordinateur', serial_number: serial, location: 'Salle 1', purchase_date: '2026-01-15',
});
const addItem = async (serial) => (await admin.post('/api/equipment').send(laptop(serial)).expect(201)).body.id;
const statusOf = async (id) => (await admin.get(`/api/equipment/${id}`).expect(200)).body.status;
const assign = (equipmentId, userId) => admin.post('/api/assignments').send({ equipment_id: equipmentId, user_id: userId });
const inHours = (hours) => new Date(Date.now() + hours * 3600_000).toISOString();
const reserve = (agent, equipmentId, from, to) =>
  agent.post('/api/reservations').send({ equipment_id: equipmentId, starts_at: inHours(from), ends_at: inHours(to) });
const report = (agent, equipmentId) =>
  agent.post('/api/incidents').send({ equipment_id: equipmentId, description: 'Ne démarre plus' });
const binary = (res, done) => {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk)).on('end', () => done(null, Buffer.concat(chunks)));
};

before(async () => {
  if (!process.env.DATABASE_URL?.includes('test')) throw new Error('DATABASE_URL doit viser une base de test.');
  await migrate();
  hash = await bcrypt.hash(PASSWORD, 4);
});
beforeEach(async () => {
  await pool.query('TRUNCATE users, equipment RESTART IDENTITY CASCADE');
  admin = await login('admin', 'admin');
  technician = await login('tech', 'technicien');
  user = await login('sara', 'utilisateur');
});
after(() => pool.end());

test('GDMI-6 : connexion, session et déconnexion', async () => {
  await request(app).post('/api/auth/login').send({ email: 'sara@test.ma', password: 'faux' }).expect(401);
  assert.equal((await user.get('/api/auth/me')).body.role, 'utilisateur');
  await user.post('/api/auth/logout').expect(204);
  assert.equal((await user.get('/api/auth/me')).body, null);
  await user.get('/api/equipment').expect(401);
});

test('GDMI-7 : créer un compte, refuser un doublon, désactiver', async () => {
  const account = { name: 'Omar', email: 'Omar@test.ma', password: PASSWORD, role: 'utilisateur' };
  const { body } = await admin.post('/api/users').send(account).expect(201);
  assert.equal(body.email, 'omar@test.ma');
  assert.equal(body.password_hash, undefined);
  await admin.post('/api/users').send(account).expect(409);
  await admin.post('/api/users').send({ ...account, email: 'faux' }).expect(400);
  await admin.post('/api/users').send({ ...account, email: 'x@test.ma', password: 'court' }).expect(400);
  assert.equal((await admin.get('/api/users').expect(200)).body.length, 4);

  await admin.patch(`/api/users/${user.id}`).send({ role: 'utilisateur', active: false }).expect(200);
  await user.get('/api/equipment').expect(401);
  await request(app).post('/api/auth/login').send({ email: 'sara@test.ma', password: PASSWORD }).expect(401);
  await admin.patch(`/api/users/${admin.id}`).send({ role: 'utilisateur', active: true }).expect(409);
  await admin.patch('/api/users/999').send({ role: 'admin', active: true }).expect(404);
});

test('GDMI-8 : chaque rôle est contrôlé par le serveur', async () => {
  const id = await addItem();
  await request(app).get('/api/equipment').expect(401);
  for (const agent of [user, technician]) {
    await agent.get('/api/users').expect(403);
    await agent.post('/api/equipment').send(laptop('SN-2')).expect(403);
    await agent.delete(`/api/equipment/${id}`).expect(403);
    await agent.post('/api/assignments').send({ equipment_id: id, user_id: user.id }).expect(403);
  }
  await user.patch(`/api/equipment/${id}/condition`).send({ condition: 'hors_service' }).expect(403);
  await user.get('/api/reports/stats').expect(403);
});

test('GDMI-9 : ajouter un matériel, refuser un numéro de série en double', async () => {
  const id = await addItem();
  assert.equal(await statusOf(id), 'disponible');
  await admin.post('/api/equipment').send(laptop()).expect(409);
  await admin.post('/api/equipment').send({ ...laptop('SN-2'), name: ' ' }).expect(400);
  await admin.post('/api/equipment').send({ ...laptop('SN-2'), category: 'voiture' }).expect(400);
  await admin.post('/api/equipment').send({ ...laptop('SN-2'), purchase_date: '2026-02-30' }).expect(400);
});

test('GDMI-10 : modifier, supprimer, et garder un matériel qui a un historique', async () => {
  const id = await addItem();
  const { body } = await admin.put(`/api/equipment/${id}`).send({ ...laptop(), location: 'Salle 9' }).expect(200);
  assert.equal(body.location, 'Salle 9');
  await admin.put('/api/equipment/999').send(laptop('SN-9')).expect(404);
  await admin.delete(`/api/equipment/${id}`).expect(204);
  await admin.delete(`/api/equipment/${id}`).expect(404);

  const used = await addItem('SN-2');
  await assign(used, user.id).expect(201);
  await admin.delete(`/api/equipment/${used}`).expect(409);
});

test('GDMI-11 et GDMI-12 : liste, détails, recherche et filtres', async () => {
  const id = await addItem();
  await admin.post('/api/equipment').send({ ...laptop('EP-7'), name: 'Projecteur Epson', category: 'projecteur' }).expect(201);
  const names = async (query) => (await user.get(`/api/equipment?${query}`).expect(200)).body.map((row) => row.name);
  assert.equal((await names('')).length, 2);
  assert.deepEqual(await names('q=epson'), ['Projecteur Epson']);
  assert.deepEqual(await names('q=sn-1'), ['Dell Latitude']);
  assert.deepEqual(await names('q=%25'), []);
  assert.deepEqual(await names('category=projecteur&status=disponible'), ['Projecteur Epson']);
  assert.deepEqual(await names('status=en_panne'), []);
  await user.get('/api/equipment?status=perdu').expect(400);
  assert.equal((await user.get(`/api/equipment/${id}`)).body.serial_number, 'SN-1');
  await user.get('/api/equipment/abc').expect(404);
});

test('GDMI-13, GDMI-14 et GDMI-15 : affecter, rendre, consulter l\'historique', async () => {
  const id = await addItem();
  const { body } = await assign(id, user.id).expect(201);
  assert.equal(await statusOf(id), 'affecte');
  await assign(id, technician.id).expect(409);
  await admin.post(`/api/assignments/${body.id}/return`).send({ note: 'Bon état' }).expect(200);
  await admin.post(`/api/assignments/${body.id}/return`).expect(409);
  assert.equal(await statusOf(id), 'disponible');
  await assign(id, 999).expect(404);
  await assign(999, user.id).expect(404);
  await assign(id, technician.id).expect(201);

  assert.equal((await admin.get('/api/assignments')).body.length, 2);
  const mine = (await user.get('/api/assignments')).body;
  assert.deepEqual(mine.map((row) => row.return_note), ['Bon état']);
  assert.equal((await technician.get(`/api/equipment/${id}`)).body.assignments.length, 2);
  assert.equal((await user.get(`/api/equipment/${id}`)).body.assignments.length, 0);
});

test('GDMI-16 et GDMI-17 : signaler, prendre en charge, intervenir, résoudre', async () => {
  const id = await addItem();
  await user.post('/api/incidents').send({ equipment_id: id, description: '' }).expect(400);
  const incident = (await report(user, id).expect(201)).body.id;
  assert.equal(await statusOf(id), 'en_panne');
  await report(user, id).expect(409);
  const step = (agent, status) => agent.patch(`/api/incidents/${incident}/status`).send({ status });
  await step(user, 'en_cours').expect(403);
  await step(technician, 'resolu').expect(409);
  await technician.post(`/api/incidents/${incident}/interventions`).send({ note: 'Trop tôt' }).expect(409);
  await step(technician, 'en_cours').expect(200);
  assert.equal(await statusOf(id), 'en_maintenance');
  await technician.post(`/api/incidents/${incident}/interventions`).send({ note: 'Batterie remplacée' }).expect(201);
  await step(technician, 'resolu').expect(200);
  assert.equal(await statusOf(id), 'disponible');

  const [row] = (await user.get('/api/incidents')).body;
  assert.equal(row.technician_name, 'tech');
  assert.deepEqual(row.interventions.map((item) => item.note), ['Batterie remplacée']);
});

test('GDMI-18 : changer l\'état, sauf pendant une panne', async () => {
  const id = await addItem();
  const set = (condition) => technician.patch(`/api/equipment/${id}/condition`).send({ condition });
  await set('hors_service').expect(200);
  assert.equal(await statusOf(id), 'hors_service');
  await report(user, id).expect(409);
  await assign(id, user.id).expect(409);
  await set('operationnel').expect(200);
  await set('en_panne').expect(400);
  await report(user, id).expect(201);
  await set('operationnel').expect(409);
});

test('Réservation : un chevauchement est refusé, deux périodes qui se suivent passent', async () => {
  const id = await addItem();
  const { body } = await reserve(user, id, 24, 26).expect(201);
  await reserve(technician, id, 25, 27).expect(409);
  const next = { equipment_id: id, starts_at: body.ends_at, ends_at: inHours(28) };
  const after = (await technician.post('/api/reservations').send(next).expect(201)).body.id;
  await technician.delete(`/api/reservations/${after}`).expect(204);
  await reserve(user, id, -2, 1).expect(400);
  assert.equal((await user.get(`/api/equipment/${id}`)).body.reservations.length, 1);
  await assign(id, technician.id).expect(409);
  await technician.delete(`/api/reservations/${body.id}`).expect(404);
  await user.delete(`/api/reservations/${body.id}`).expect(204);
  await reserve(technician, id, 25, 27).expect(201);
  assert.equal((await user.get('/api/reservations')).body.length, 1);
  assert.equal((await admin.get('/api/reservations')).body.length, 3);
});

test('Réservation : dix demandes simultanées, une seule passe', async () => {
  const id = await addItem();
  const start = inHours(24);
  const end = inHours(26);
  const answers = await Promise.all(Array.from({ length: 10 }, () =>
    user.post('/api/reservations').send({ equipment_id: id, starts_at: start, ends_at: end })));
  assert.equal(answers.filter((answer) => answer.status === 201).length, 1);
  assert.equal(answers.filter((answer) => answer.status === 409).length, 9);
});

test('GDMI-19 : les indicateurs correspondent aux données', async () => {
  const assigned = await addItem();
  await addItem('SN-2');
  await assign(assigned, user.id).expect(201);
  await report(user, await addItem('SN-3')).expect(201);
  const { body } = await technician.get('/api/reports/stats').expect(200);
  assert.deepEqual(body.by_status, { affecte: 1, disponible: 1, en_panne: 1 });
  assert.deepEqual(body.by_category, [{ category: 'ordinateur', count: 3 }]);
  assert.equal(body.open_incidents, 1);
  assert.equal(body.repair_hours, null);
});

test('GDMI-20 : exporter en PDF et en Excel', async () => {
  await addItem();
  const pdf = await admin.get('/api/reports/equipment.pdf').buffer().parse(binary).expect(200);
  assert.equal(pdf.body.subarray(0, 4).toString(), '%PDF');
  const xlsx = await admin.get('/api/reports/equipment.xlsx').buffer().parse(binary).expect(200);
  assert.equal(xlsx.body.subarray(0, 2).toString(), 'PK');
  await admin.get('/api/reports/equipment.pdf?status=perdu').expect(400);
});

test('une adresse inconnue répond 404 et un JSON abîmé 400', async () => {
  await request(app).get('/api/rien').expect(404);
  await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{').expect(400);
  await request(app).get('/api/health').expect(200);
});
