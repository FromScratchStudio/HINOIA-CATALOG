import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildEntry, isValidId, pickCover, slugify, upsertProject } from '../scripts/catalog-lib.mjs';

test('slugify : accents, ponctuation, bords', () => {
  assert.equal(slugify('Les Ombres d’été !'), 'les-ombres-d-ete');
  assert.equal(slugify('  --Hinoia 2027--  '), 'hinoia-2027');
  assert.equal(isValidId('les-ombres'), true);
  assert.equal(isValidId('../etc'), false);
  assert.equal(isValidId(''), false);
});

test('pickCover : couverture du studio, sinon première image, sinon rien ; URL absolue conservée', () => {
  const assets = [{ id: 'v', type: 'video', src: 'assets/v.mp4' }, { id: 'i', type: 'image', src: 'assets/i.png' }, { id: 'c', type: 'image', src: 'assets/c.png' }];
  assert.equal(pickCover({ assets, cover: { assetId: 'c' } }, 'p'), 'projects/p/assets/c.png');
  assert.equal(pickCover({ assets }, 'p'), 'projects/p/assets/i.png');
  assert.equal(pickCover({ assets: [assets[0]] }, 'p'), undefined);
  assert.equal(pickCover({ assets: [{ id: 'x', type: 'image', src: 'https://cdn.fr/x.png' }] }, 'p'), 'https://cdn.fr/x.png');
});

test('buildEntry : republier conserve les saisies à la main (titre compris) ; la couverture du studio, elle, suit', () => {
  const existing = { id: 'p', title: 'Ancien', subtitle: 'BD', year: '2026', description: 'Texte', tags: ['a'], player: { mode: 'continuous' }, cover: 'x.png' };
  const assets = [{ id: 'i', type: 'image', src: 'assets/i.png' }];
  const entry = buildEntry({ title: 'Nouveau', assets, cover: { assetId: 'i' } }, 'p', {}, existing);
  assert.equal(entry.title, 'Ancien');
  assert.equal(entry.cover, 'projects/p/assets/i.png');
  assert.equal(buildEntry({ title: 'Nouveau', assets }, 'p', {}, existing).cover, 'x.png'); // pas de couverture choisie : on garde la nôtre
  assert.equal(buildEntry({ title: 'Nouveau', assets }, 'p').title, 'Nouveau'); // première publication
  assert.equal(buildEntry({ title: 'Nouveau' }, 'p', { title: 'Imposé' }, existing).title, 'Imposé');
  assert.equal(entry.subtitle, 'BD');
  assert.deepEqual(entry.player, { mode: 'continuous' });
  assert.equal(entry.path, 'projects/p/sequence.json');
  assert.equal(buildEntry({ title: 'T' }, 'p', { subtitle: 'Nouveau' }, existing).subtitle, 'Nouveau');
});

test('buildEntry : n’écrit pas de champs vides', () => {
  assert.deepEqual(Object.keys(buildEntry({ title: 'T' }, 'p')).sort(), ['id', 'path', 'title']);
});

test('upsertProject : ajoute en fin, remplace à sa place, sans modifier l’original', () => {
  const catalog = { title: 'H', projects: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }] };
  assert.deepEqual(upsertProject(catalog, { id: 'c', title: 'C' }).projects.map((p) => p.id), ['a', 'b', 'c']);
  assert.deepEqual(upsertProject(catalog, { id: 'a', title: 'A2' }).projects.map((p) => p.title), ['A2', 'B']);
  assert.equal(catalog.projects.length, 2);
  assert.deepEqual(upsertProject({}, { id: 'a' }).projects, [{ id: 'a' }]);
});
