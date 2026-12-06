#!/usr/bin/env node
// Publie dans le catalogue un projet exporté par TurboMédia Studio.
//
//   node scripts/add-project.mjs <dossier-export> [options]
//
// <dossier-export> : le dossier `export/` produit par le studio (contient sequence.json et assets/).
// Options : --id <id>  --title <t>  --subtitle <t>  --year <a>  --description <t>  --tags "a, b"
//           --cover <chemin>   --update-player   (remplace vendor/turbomedia-player.js par celui de l'export)

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildEntry, EXPORT_EXCLUDED, isValidId, slugify, upsertProject } from './catalog-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = ['catalogue.json', 'hinoia-catalog.json'].map((f) => join(root, f)).find(existsSync) ?? join(root, 'catalogue.json');

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    id: { type: 'string' },
    title: { type: 'string' },
    subtitle: { type: 'string' },
    year: { type: 'string' },
    description: { type: 'string' },
    tags: { type: 'string' },
    cover: { type: 'string' },
    'update-player': { type: 'boolean', default: false },
  },
});

function fail(message) {
  console.error(`Erreur : ${message}`);
  process.exit(1);
}

const source = positionals[0] ? resolve(positionals[0]) : null;
if (!source) fail('indiquez le dossier d’export du studio.\n  Usage : node scripts/add-project.mjs <dossier-export> [--id mon-projet] [--title …]');
const sequenceFile = join(source, 'sequence.json');
if (!existsSync(sequenceFile)) fail(`« sequence.json » introuvable dans ${source} (est-ce bien le dossier d’export du studio ?).`);

const project = JSON.parse(readFileSync(sequenceFile, 'utf8'));
const id = opts.id ?? slugify(opts.title ?? project.title ?? basename(dirname(source)));
if (!isValidId(id)) fail(`identifiant « ${id} » invalide (lettres minuscules, chiffres et tirets) — précisez --id.`);

// 1. Fichiers du projet : sequence.json, assets/, polices… (la page de démo et le lecteur du studio restent hors du dossier).
const target = join(root, 'projects', id);
rmSync(target, { recursive: true, force: true }); // republier = remplacer proprement (pas d'assets orphelins)
mkdirSync(target, { recursive: true });
cpSync(source, target, { recursive: true, filter: (path) => !EXPORT_EXCLUDED.has(basename(path)) || dirname(path) !== source });

// 2. Lecteur partagé : gardé tel quel, sauf demande explicite (un export plus ancien a un lecteur plus ancien).
const exportedPlayer = join(source, 'turbomedia-player.js');
if (opts['update-player']) {
  if (!existsSync(exportedPlayer)) fail('--update-player : aucun turbomedia-player.js dans l’export.');
  copyFileSync(exportedPlayer, join(root, 'vendor', 'turbomedia-player.js'));
  console.log('Lecteur mis à jour : vendor/turbomedia-player.js');
}

// 3. Entrée du catalogue.
const catalog = existsSync(catalogPath) ? JSON.parse(readFileSync(catalogPath, 'utf8')) : { title: 'HINOIA', projects: [] };
const existing = (catalog.projects ?? []).find((p) => p.id === id);
const entry = buildEntry(
  project,
  id,
  {
    title: opts.title,
    subtitle: opts.subtitle,
    year: opts.year,
    description: opts.description,
    tags: opts.tags ? opts.tags.split(',').map((t) => t.trim()).filter(Boolean) : undefined,
    cover: opts.cover,
  },
  existing,
);
writeFileSync(catalogPath, `${JSON.stringify(upsertProject(catalog, entry), null, 2)}\n`);

console.log(`${existing ? 'Projet mis à jour' : 'Projet ajouté'} : « ${entry.title} » → projects/${id}/`);
if (!entry.cover) console.log('Aucune couverture trouvée : ajoutez une image au projet dans le studio, ou passez --cover <chemin>.');
