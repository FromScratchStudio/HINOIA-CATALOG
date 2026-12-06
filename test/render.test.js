import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  cardHtml, formatDuration, neighbours, normalizeCatalog, playerOptions, projectHref, resolveUrl, sequenceFromQuery, sequenceListHtml,
} from '../js/render.js';

const entry = (id, extra = {}) => ({ id, title: `Projet ${id}`, path: `projects/${id}/sequence.json`, ...extra });

test('normalizeCatalog : écarte les entrées incomplètes ou en double sans casser le site', () => {
  const catalog = normalizeCatalog({ projects: [entry('a'), { id: 'b' }, entry('a'), entry('c', { year: 2026, tags: ['BD', '', 7] })] });
  assert.deepEqual(catalog.projects.map((p) => p.id), ['a', 'c']);
  assert.equal(catalog.warnings.length, 2);
  assert.equal(catalog.projects[1].year, '2026');
  assert.deepEqual(catalog.projects[1].tags, ['BD']);
});

test('normalizeCatalog : titre par défaut, JSON invalide toléré', () => {
  assert.equal(normalizeCatalog({}).title, 'HINOIA');
  assert.deepEqual(normalizeCatalog(null).projects, []);
});

test('normalizeCatalog : logo et nom personnalisables, valeurs par défaut sûres', () => {
  const d = normalizeCatalog({});
  assert.equal(d.logo, 'assets/hinoia-logo.png');
  assert.equal(d.logoFollowsTheme, true);
  const c = normalizeCatalog({ title: 'Mon studio', logo: 'assets/mien.svg', logoFollowsTheme: false });
  assert.deepEqual([c.title, c.logo, c.logoFollowsTheme], ['Mon studio', 'assets/mien.svg', false]);
});

test('normalizeCatalog : seules les options de player connues sont gardées', () => {
  const [p] = normalizeCatalog({ projects: [entry('a', { player: { mode: 'continuous', loop: true, evil: 1, theme: 'light' } })] }).projects;
  assert.deepEqual(p.player, { mode: 'continuous', loop: true });
});

test('cardHtml : couverture résolue depuis le catalogue, texte échappé, lien vers la page projet', () => {
  const html = cardHtml(normalizeCatalog({ projects: [entry('a', { title: 'Les <Ombres>', cover: 'projects/a/assets/c.jpg', subtitle: 'BD', year: 2026 })] }).projects[0], 'https://site.fr/hinoia-catalog.json');
  assert.match(html, /src="https:\/\/site\.fr\/projects\/a\/assets\/c\.jpg"/);
  assert.match(html, /Les &lt;Ombres&gt;/);
  assert.match(html, /href="project\.html\?id=a"/);
  assert.match(html, /BD · 2026/);
});

test('cardHtml : sans couverture, un placeholder aux couleurs du site', () => {
  const html = cardHtml(normalizeCatalog({ projects: [entry('a')] }).projects[0], 'https://site.fr/x.json');
  assert.match(html, /card__placeholder/);
  assert.doesNotMatch(html, /<img/);
});

test('neighbours : circulaire, vide pour un projet seul', () => {
  const catalog = normalizeCatalog({ projects: [entry('a'), entry('b'), entry('c')] });
  assert.deepEqual([neighbours(catalog, 'a').previous.id, neighbours(catalog, 'a').next.id], ['c', 'b']);
  assert.deepEqual(neighbours(normalizeCatalog({ projects: [entry('a')] }), 'a'), { previous: null, next: null });
});

test('séquences : durée lisible, liste avec la séquence active, numéro d’URL borné', () => {
  assert.equal(formatDuration(4000), '4 s');
  assert.equal(formatDuration(65_000), '1:05');
  const html = sequenceListHtml([{ name: 'Titre', duration: 4000 }, { duration: 125_000 }], 1);
  assert.match(html, /data-index="0">/);
  assert.match(html, /data-index="1" aria-current="true"/);
  assert.match(html, /Séquence 2/);
  assert.equal(sequenceFromQuery('3', 5), 2);
  assert.equal(sequenceFromQuery('9', 5), 4);
  assert.equal(sequenceFromQuery('abc', 5), 0);
  assert.equal(sequenceFromQuery('1', 5), 0);
  assert.equal(projectHref('a b', 2), 'project.html?id=a%20b&seq=3');
});

test('playerOptions : réglages du projet + thème du site ; le thème du site prime', () => {
  const [p] = normalizeCatalog({ projects: [entry('a', { player: { mode: 'continuous', loop: true } })] }).projects;
  assert.deepEqual(playerOptions(p, 'light', 0), { mode: 'continuous', startOverlay: true, loop: true, theme: 'light' });
  assert.equal(playerOptions(p, 'dark', 2).sequence, 2);
  assert.equal(resolveUrl('a/b.json', 'https://x.fr/c/d.json'), 'https://x.fr/c/a/b.json');
});
