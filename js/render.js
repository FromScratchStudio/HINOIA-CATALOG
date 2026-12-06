// Fonctions pures du catalogue (aucun accès au DOM) : normalisation du JSON et génération du HTML.
// Testées avec `node --test` (voir test/render.test.js).

/** Noms acceptés pour le catalogue, par ordre de préférence. */
export const CATALOG_FILES = ['catalogue.json', 'hinoia-catalog.json'];
export const DEFAULT_LOGO = 'assets/hinoia-logo.png';

/** Options du player que le catalogue peut régler par projet (`player` dans catalogue.json). */
export const PLAYER_OPTION_KEYS = ['mode', 'loop', 'controls', 'startOverlay', 'keyboard', 'clickToAdvance', 'deformBackend', 'preload', 'splashMinMs'];

const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Résout un chemin du catalogue (relatif au fichier JSON qui le contient). */
export function resolveUrl(path, base) {
  return new URL(path, base).href;
}

/**
 * Normalise le contenu de catalogue.json. Une entrée sans `id`, `title` ou `path` est écartée (avec un
 * avertissement) plutôt que de faire échouer tout le site ; un `id` en double ne garde que la première.
 */
export function normalizeCatalog(raw) {
  const warnings = [];
  const source = raw && typeof raw === 'object' ? raw : {};
  const seen = new Set();
  const projects = [];
  (Array.isArray(source.projects) ? source.projects : []).forEach((entry, index) => {
    const id = text(entry?.id);
    const title = text(entry?.title);
    const path = text(entry?.path);
    if (!id || !title || !path) return void warnings.push(`Projet n°${index + 1} ignoré : « id », « title » et « path » sont requis.`);
    if (seen.has(id)) return void warnings.push(`Projet « ${id} » en double ignoré.`);
    seen.add(id);
    const player = {};
    for (const key of PLAYER_OPTION_KEYS) if (entry.player && key in entry.player) player[key] = entry.player[key];
    projects.push({
      id,
      title,
      path,
      subtitle: text(entry.subtitle),
      description: text(entry.description),
      year: entry.year === undefined || entry.year === null ? undefined : String(entry.year),
      cover: text(entry.cover),
      tags: Array.isArray(entry.tags) ? entry.tags.map(text).filter(Boolean) : [],
      player,
    });
  });
  return {
    title: text(source.title) ?? 'HINOIA',
    tagline: text(source.tagline),
    // Logo : chemin relatif au catalogue ou URL. `logoFollowsTheme` (défaut : true) l'inverse en thème sombre
    // (logo noir sur transparent) ; à mettre sur false pour un logo en couleurs, identique dans les deux thèmes.
    logo: text(source.logo) ?? DEFAULT_LOGO,
    logoFollowsTheme: source.logoFollowsTheme !== false,
    projects,
    warnings,
  };
}

export const findProject = (catalog, id) => catalog.projects.find((p) => p.id === id);

/** Projets voisins dans l'ordre du catalogue (circulaire) ; `null` s'il n'y en a pas d'autre. */
export function neighbours(catalog, id) {
  const index = catalog.projects.findIndex((p) => p.id === id);
  if (index < 0 || catalog.projects.length < 2) return { previous: null, next: null };
  const { length } = catalog.projects;
  return { previous: catalog.projects[(index - 1 + length) % length], next: catalog.projects[(index + 1) % length] };
}

export const projectHref = (id, sequence) => `project.html?id=${encodeURIComponent(id)}${sequence > 0 ? `&seq=${sequence + 1}` : ''}`;

/** Ligne de contexte sous un titre : « sous-titre · année ». */
export const projectMeta = (project) => [project.subtitle, project.year].filter(Boolean).join(' · ');

/** Une carte de la grille d'accueil : couverture cliquable + titre. */
export function cardHtml(project, baseUrl, index = 0) {
  const meta = projectMeta(project);
  const cover = project.cover
    ? `<img src="${escapeHtml(resolveUrl(project.cover, baseUrl))}" alt="" loading="lazy" decoding="async" />`
    : '<span class="card__placeholder" aria-hidden="true"></span>';
  return `<li class="card" style="--i:${index}">
  <a class="card__link" href="${projectHref(project.id)}">
    <span class="card__cover">${cover}</span>
    <span class="card__meta">
      <span class="card__title">${escapeHtml(project.title)}</span>
      ${meta ? `<span class="card__sub">${escapeHtml(meta)}</span>` : ''}
    </span>
  </a>
</li>`;
}

export function gridHtml(catalog, baseUrl) {
  return catalog.projects.map((project, index) => cardHtml(project, baseUrl, index)).join('\n');
}

/** « 1:05 » ou « 12 s » à partir de millisecondes. */
export function formatDuration(ms) {
  const seconds = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Liste des séquences d'un projet (boutons) ; `active` : index de celle qui joue. */
export function sequenceListHtml(sequences, active = 0) {
  return sequences
    .map((sequence, index) => {
      const name = text(sequence?.name) ?? `Séquence ${index + 1}`;
      return `<li><button type="button" class="seq" data-index="${index}"${index === active ? ' aria-current="true"' : ''}>
  <span class="seq__n">${String(index + 1).padStart(2, '0')}</span>
  <span class="seq__name">${escapeHtml(name)}</span>
  <span class="seq__time">${formatDuration(sequence?.duration)}</span>
</button></li>`;
    })
    .join('\n');
}

/** Options à passer au player : réglages du projet (liste blanche) + thème du site. */
export function playerOptions(project, theme, sequence) {
  const options = { mode: 'step', startOverlay: true, ...project.player, theme };
  if (Number.isInteger(sequence) && sequence > 0) options.sequence = sequence;
  return options;
}

/** Numéro de séquence (1, 2…) lu dans l'URL (`?seq=2`) → index 0-based borné au nombre de séquences. */
export function sequenceFromQuery(value, count) {
  const n = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(n) || n < 2 || count < 1) return 0;
  return Math.min(n, count) - 1;
}
