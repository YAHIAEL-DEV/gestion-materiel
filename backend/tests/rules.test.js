import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDate, oneOf, period, text, toId } from '../src/rules.js';

const now = new Date('2027-01-04T08:00:00Z');

test('isDate refuse les dates impossibles', () => {
  assert.equal(isDate('2026-02-28'), true);
  assert.equal(isDate('2026-02-30'), false);
  assert.equal(isDate('28/02/2026'), false);
  assert.equal(isDate(undefined), false);
});

test('toId transforme une valeur non valide en 0', () => {
  assert.deepEqual(['7', 7, 'abc', -1, 1.5, 2 ** 40, null].map(toId), [7, 7, 0, 0, 0, 0, 0]);
});

test('text nettoie, exige une valeur et limite la longueur', () => {
  assert.equal(text('  Salle 1 ', 'lieu'), 'Salle 1');
  for (const value of ['  ', null, 12, 'x'.repeat(501)]) assert.throws(() => text(value, 'lieu'), { status: 400 });
});

test('oneOf refuse une valeur hors liste', () => {
  assert.throws(() => oneOf('chef', ['admin'], 'rôle'), { status: 400 });
});

test('period accepte une période future et refuse le reste', () => {
  assert.equal(period('2027-01-05T09:00Z', '2027-01-05T10:00Z', now).end.toISOString(), '2027-01-05T10:00:00.000Z');
  const wrong = [
    ['x', 'y'], [undefined, undefined],
    ['2027-01-03T09:00Z', '2027-01-05T10:00Z'],
    ['2027-01-05T10:00Z', '2027-01-05T10:00Z'],
    ['2027-01-05T10:00Z', '2027-03-05T10:00Z'],
  ];
  for (const [start, end] of wrong) assert.throws(() => period(start, end, now), { status: 400 });
});
