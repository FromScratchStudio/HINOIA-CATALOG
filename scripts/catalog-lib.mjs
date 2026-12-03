// Logique pure de la publication d'un projet (testée dans test/catalog-lib.test.js).

/** Identifiant d'URL sûr à partir d'un titre : « Les Ombres d'été » → « les-ombres-d-ete ». */
export function slugify(title) {
  return String(title ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Un `id` doit pouvoir servir de nom de dossier et de paramètre d'URL. */
export const isValidId = (id) => /^[a-z0-9][a-z0-9-]*$/.test(id ?? '');

/**
 * Couverture du projet : celle définie dans le studio (`cover.assetId`), sinon la première image
 * (`explicitOnly` : seulement celle définie dans le studio). Renvoie le chemin RELATIF AU CATALOGUE (`projects/<id>/assets/…`), ou `undefined` (placeholder).
 * Une couverture hébergée ailleurs (URL absolue) est gardée telle quelle.
 */
export function pickCover(project, id, explicitOnly = false) {
  const assets = Array.isArray(project?.assets) ? project.assets : [];
  const chosen = assets.find((a) => a.id === project?.cover?.assetId) ?? (explicitOnly ? undefined : assets.find((a) => a.type === 'image'));
  if (!chosen?.src) return undefined;
  return /^(https?:)?\/\//i.test(chosen.src) ? chosen.src : `projects/${id}/${chosen.src}`;
}

/**
 * Entrée du catalogue pour un projet publié. Les champs passés en option l'emportent ; sinon ceux déjà
 * présents dans l'entrée existante sont CONSERVÉS (republier n'écrase jamais une saisie à la main, titre
 * compris). Seule exception : une couverture choisie dans le studio (`cover.assetId`) suit le projet.
 * À la première publication, titre et couverture viennent du projet (couverture : sinon la première image).
 */
export function buildEntry(project, id, options = {}, existing = {}) {
  const entry = {
    id,
    title: options.title ?? existing.title ?? project?.title ?? id,
    subtitle: options.subtitle ?? existing.subtitle,
    year: options.year ?? existing.year,
    description: options.description ?? existing.description,
    tags: options.tags ?? existing.tags,
    cover: options.cover ?? pickCover(project, id, true) ?? existing.cover ?? pickCover(project, id),
    path: `projects/${id}/sequence.json`,
    player: options.player ?? existing.player,
  };
  return Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)));
}

/** Ajoute l'entrée (en fin de liste) ou remplace celle de même `id` (à sa place). Ne modifie pas `catalog`. */
export function upsertProject(catalog, entry) {
  const projects = Array.isArray(catalog?.projects) ? [...catalog.projects] : [];
  const index = projects.findIndex((p) => p.id === entry.id);
  if (index >= 0) projects[index] = entry;
  else projects.push(entry);
  return { ...catalog, projects };
}

/** Fichiers d'un export du studio à ne pas recopier dans le projet (page de démo, lecteur partagé dans vendor/). */
export const EXPORT_EXCLUDED = new Set(['index.html', 'turbomedia-player.js']);
