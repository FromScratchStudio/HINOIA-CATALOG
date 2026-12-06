#!/usr/bin/env node
// Prépare la version statique « sans serveur » dans un dossier autonome (par défaut `dist/`).
//   npm run pack [-- --out dossier]
//
// Le dossier est un espace de travail durable :
//   · le site (pages, css, lecteur, js) est rafraîchi à chaque exécution ;
//   · `catalogue.json` et `projects/` ne sont jamais écrasés (copiés depuis le dépôt seulement s'ils n'existent pas) :
//     déposez-y vos exports `projects/<id>/` (sequence.json + assets/) et ajoutez-les à catalogue.json ;
//   · pour chaque JSON (catalogue.json, projects/*/sequence.json et tout chemin listé dans le catalogue), un fichier
//     jumeau .js est écrit à côté s'il manque ou s'il est plus ancien — c'est lui que le navigateur lit en file://.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG_FILES = ['catalogue.json', 'hinoia-catalog.json'];
const SLOT = '__HINOIA_DATA__'; // doit rester identique à js/load.js

/** Concatène des modules ES simples (imports/exports nommés, sans import dynamique) en un script classique. */
export function bundle(files, baseDir = root) {
  const body = files
    .map((file) =>
      readFileSync(join(baseDir, file), 'utf8')
        .replace(/^import\s[\s\S]*?from\s+['"][^'"]+['"];?[ \t]*\r?\n/gm, '')
        .replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|class)\b)/gm, ''),
    )
    .join('\n');
  return `(() => {\n'use strict';\n${body}\n})();\n`;
}

/** Écrit `<fichier>.js` à côté de `<fichier>.json` s'il manque ou est plus ancien. Retourne `true` s'il a été écrit. */
export function writeSidecar(jsonPath) {
  const sidecar = jsonPath.replace(/\.json$/i, '.js');
  if (existsSync(sidecar) && statSync(sidecar).mtimeMs >= statSync(jsonPath).mtimeMs) return false;
  const data = JSON.parse(readFileSync(jsonPath, 'utf8')); // valide aussi le JSON
  writeFileSync(sidecar, `window.${SLOT} = ${JSON.stringify(data)};\n`);
  return true;
}

function main() {
  const { values } = parseArgs({ options: { out: { type: 'string', default: 'dist' } } });
  const out = resolve(root, values.out);
  if (!relative(root, out) || !relative(out, root).startsWith('..')) throw new Error('--out doit être un dossier distinct, hors de la racine du site.');
  mkdirSync(join(out, 'js'), { recursive: true });

  // 1. Le site.
  cpSync(join(root, 'css'), join(out, 'css'), { recursive: true });
  cpSync(join(root, 'vendor'), join(out, 'vendor'), { recursive: true });
  cpSync(join(root, 'assets'), join(out, 'assets'), { recursive: true, force: false }); // ne remplace pas votre logo
  const shared = ['js/render.js', 'js/theme.js', 'js/load.js', 'js/brand.js'];
  for (const [page, script] of [['index.html', 'home'], ['project.html', 'project']]) {
    writeFileSync(join(out, 'js', `${script}.bundle.js`), bundle([...shared, `js/${script}.js`]));
    const html = readFileSync(join(root, page), 'utf8');
    const tag = `<script type="module" src="js/${script}.js"></script>`;
    if (!html.includes(tag)) throw new Error(`${page} : balise ${tag} introuvable.`);
    writeFileSync(join(out, page), html.replace(tag, `<script src="js/${script}.bundle.js" defer></script>`));
  }
  rmSync(join(out, 'offline-data.js'), { force: true }); // ancienne version

  // 2. Le contenu : amorcé une fois depuis le dépôt, jamais écrasé ensuite.
  const catalogFile = CATALOG_FILES.find((f) => existsSync(join(out, f)));
  if (!catalogFile) {
    const source = CATALOG_FILES.find((f) => existsSync(join(root, f)));
    if (source) cpSync(join(root, source), join(out, 'catalogue.json'));
    else writeFileSync(join(out, 'catalogue.json'), JSON.stringify({ title: 'HINOIA', projects: [] }, null, 2) + '\n');
  }
  if (!existsSync(join(out, 'projects')) && existsSync(join(root, 'projects'))) cpSync(join(root, 'projects'), join(out, 'projects'), { recursive: true });

  // 3. Les jumeaux .js.
  const catalogPath = join(out, CATALOG_FILES.find((f) => existsSync(join(out, f))));
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
  const listed = new Set();
  for (const project of catalog.projects ?? []) {
    if (typeof project?.path !== 'string' || /^[a-z][a-z0-9+.-]*:/i.test(project.path) || !/\.json$/i.test(project.path)) continue; // URL absolue : ignorée
    const file = resolve(dirname(catalogPath), project.path);
    if (!existsSync(file)) console.warn(`⚠ Projet « ${project.id} » : ${project.path} est introuvable.`);
    else listed.add(file);
  }
  const unlisted = [];
  const projectsDir = join(out, 'projects');
  if (existsSync(projectsDir)) {
    for (const entry of readdirSync(projectsDir, { withFileTypes: true })) {
      const file = join(projectsDir, entry.name, 'sequence.json');
      if (entry.isDirectory() && existsSync(file) && !listed.has(resolve(file))) {
        listed.add(resolve(file));
        unlisted.push(entry.name);
      }
    }
  }
  let written = 0;
  for (const file of [catalogPath, ...listed]) {
    try {
      if (writeSidecar(file)) written++;
    } catch (error) {
      console.warn(`⚠ ${relative(out, file)} ignoré : ${error.message}`);
    }
  }

  console.log(`Version statique prête : ${out}`);
  console.log(`  ${listed.size} projet(s), ${written} fichier(s) .js écrit(s) ou mis à jour.`);
  for (const name of unlisted) console.log(`  ℹ projects/${name}/ n'est pas dans le catalogue : ajoutez-le à ${relative(out, catalogPath)} pour l'afficher.`);
  console.log(`Ouvrez ${join(out, 'index.html')} (double-clic) ou déposez le dossier sur un hébergement.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
