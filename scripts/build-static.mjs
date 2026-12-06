#!/usr/bin/env node
// Version statique « sans serveur » : génère un dossier autonome (par défaut `dist/`) qui s'ouvre par double-clic
// sur index.html (file://) comme sur n'importe quel hébergement de fichiers.
//   npm run build:static [-- --out dossier]
// Les navigateurs interdisent en file:// les modules ES et la lecture de JSON : on regroupe donc le JavaScript en
// scripts classiques (un par page) et on embarque le catalogue et les séquences dans `offline-data.js`.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { values } = parseArgs({ options: { out: { type: 'string', default: 'dist' } } });
const out = resolve(root, values.out);
if (!relative(root, out) || !relative(out, root).startsWith('..')) throw new Error('--out doit être un dossier distinct, hors de la racine du site.');

/** Concatène des modules ES simples (imports/exports nommés, sans import dynamique) en un script classique. */
export function bundle(files) {
  const body = files
    .map((file) =>
      readFileSync(join(root, file), 'utf8')
        .replace(/^import\s[\s\S]*?from\s+['"][^'"]+['"];?[ \t]*\r?\n/gm, '')
        .replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|class)\b)/gm, ''),
    )
    .join('\n');
  return `(() => {\n'use strict';\n${body}\n})();\n`;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'js'), { recursive: true });
for (const entry of ['css', 'assets', 'vendor', 'projects']) if (existsSync(join(root, entry))) cpSync(join(root, entry), join(out, entry), { recursive: true });

// Catalogue + séquences embarqués (clés = chemins écrits dans hinoia-catalog.json).
const catalogRaw = JSON.parse(readFileSync(join(root, 'hinoia-catalog.json'), 'utf8'));
const data = { 'hinoia-catalog.json': catalogRaw };
for (const project of catalogRaw.projects ?? []) {
  if (typeof project?.path !== 'string' || /^[a-z]+:/i.test(project.path)) continue; // URL absolue : laissée telle quelle
  try {
    data[project.path] = JSON.parse(readFileSync(join(root, project.path), 'utf8'));
  } catch (error) {
    console.warn(`Projet « ${project.id} » : ${project.path} illisible (${error.message}).`);
  }
}
writeFileSync(join(out, 'offline-data.js'), `window.HINOIA_OFFLINE = ${JSON.stringify(data).replace(/</g, '\u003c')};\n`);

const shared = ['js/render.js', 'js/theme.js', 'js/load.js', 'js/brand.js'];
for (const [page, script] of [['index.html', 'home'], ['project.html', 'project']]) {
  writeFileSync(join(out, 'js', `${script}.bundle.js`), bundle([...shared, `js/${script}.js`]));
  const html = readFileSync(join(root, page), 'utf8');
  const tag = `<script type="module" src="js/${script}.js"></script>`;
  if (!html.includes(tag)) throw new Error(`${page} : balise ${tag} introuvable.`);
  writeFileSync(join(out, page), html.replace(tag, `<script src="offline-data.js" defer></script>\n<script src="js/${script}.bundle.js" defer></script>`));
}
console.log(`Version statique générée dans ${out}\nOuvrez ${join(out, 'index.html')} ou déposez le dossier sur n'importe quel hébergement.`);
