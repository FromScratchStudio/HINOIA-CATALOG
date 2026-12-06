(() => {
'use strict';
// Fonctions pures du catalogue (aucun accès au DOM) : normalisation du JSON et génération du HTML.
// Testées avec `node --test` (voir test/render.test.js).

/** Noms acceptés pour le catalogue, par ordre de préférence. */
const CATALOG_FILES = ['catalogue.json', 'hinoia-catalog.json'];
const DEFAULT_LOGO = 'assets/hinoia-logo.png';

/** Options du player que le catalogue peut régler par projet (`player` dans catalogue.json). */
const PLAYER_OPTION_KEYS = ['mode', 'loop', 'controls', 'startOverlay', 'keyboard', 'clickToAdvance', 'deformBackend', 'preload', 'splashMinMs'];

const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Résout un chemin du catalogue (relatif au fichier JSON qui le contient). */
function resolveUrl(path, base) {
  return new URL(path, base).href;
}

/**
 * Normalise le contenu de catalogue.json. Une entrée sans `id`, `title` ou `path` est écartée (avec un
 * avertissement) plutôt que de faire échouer tout le site ; un `id` en double ne garde que la première.
 */
function normalizeCatalog(raw) {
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

const findProject = (catalog, id) => catalog.projects.find((p) => p.id === id);

/** Projets voisins dans l'ordre du catalogue (circulaire) ; `null` s'il n'y en a pas d'autre. */
function neighbours(catalog, id) {
  const index = catalog.projects.findIndex((p) => p.id === id);
  if (index < 0 || catalog.projects.length < 2) return { previous: null, next: null };
  const { length } = catalog.projects;
  return { previous: catalog.projects[(index - 1 + length) % length], next: catalog.projects[(index + 1) % length] };
}

const projectHref = (id, sequence) => `project.html?id=${encodeURIComponent(id)}${sequence > 0 ? `&seq=${sequence + 1}` : ''}`;

/** Ligne de contexte sous un titre : « sous-titre · année ». */
const projectMeta = (project) => [project.subtitle, project.year].filter(Boolean).join(' · ');

/** Une carte de la grille d'accueil : couverture cliquable + titre. */
function cardHtml(project, baseUrl, index = 0) {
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

function gridHtml(catalog, baseUrl) {
  return catalog.projects.map((project, index) => cardHtml(project, baseUrl, index)).join('\n');
}

/** « 1:05 » ou « 12 s » à partir de millisecondes. */
function formatDuration(ms) {
  const seconds = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Liste des séquences d'un projet (boutons) ; `active` : index de celle qui joue. */
function sequenceListHtml(sequences, active = 0) {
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
function playerOptions(project, theme, sequence) {
  const options = { mode: 'step', startOverlay: true, ...project.player, theme };
  if (Number.isInteger(sequence) && sequence > 0) options.sequence = sequence;
  return options;
}

/** Numéro de séquence (1, 2…) lu dans l'URL (`?seq=2`) → index 0-based borné au nombre de séquences. */
function sequenceFromQuery(value, count) {
  const n = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(n) || n < 2 || count < 1) return 0;
  return Math.min(n, count) - 1;
}

// Thème clair/sombre, mémorisé (même clé que le site HINOIA principal). Sombre par défaut.
// L'application initiale se fait par le script en ligne du <head> de chaque page (aucun flash).

const KEY = 'hinoia-theme';

const getTheme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // stockage indisponible : le thème reste appliqué pour cette visite
  }
  document.dispatchEvent(new CustomEvent('hinoia-theme', { detail: theme }));
}

/** Branche le bouton de bascule (libellé et `aria-pressed` suivent le thème). */
function initThemeToggle(button) {
  const refresh = () => {
    const light = getTheme() === 'light';
    button.setAttribute('aria-pressed', String(light));
    button.textContent = light ? 'Sombre' : 'Clair';
    button.title = light ? 'Passer en thème sombre' : 'Passer en thème clair';
  };
  button.addEventListener('click', () => setTheme(getTheme() === 'light' ? 'dark' : 'light'));
  document.addEventListener('hinoia-theme', refresh);
  refresh();
}

// Lecture des JSON du site (catalogue, séquences de projet).
//  · En HTTP : `fetch` sur le .json.
//  · En file:// (double-clic, sans serveur) : le navigateur interdit de lire un .json ; on charge à la place le fichier
//    « jumeau » du même nom en .js (catalogue.js, sequence.js), qui contient `window.__HINOIA_DATA__ = <le JSON>;`.
//    `npm run pack` les génère ; TurboMedia Studio peut aussi exporter directement sequence.js.

const SLOT = '__HINOIA_DATA__';

class NotFoundError extends Error {}

const sidecarUrl = (url) => url.replace(/\.json(?=$|[?#])/i, '.js');

let queue = Promise.resolve(); // le jumeau écrit dans une variable globale unique : un chargement à la fois
function loadScript(src) {
  const run = () =>
    new Promise((resolve, reject) => {
      delete globalThis[SLOT];
      const script = document.createElement('script');
      script.src = src;
      const done = (settle) => {
        script.remove();
        settle();
      };
      script.onload = () => {
        const data = globalThis[SLOT];
        delete globalThis[SLOT];
        done(() => (data === undefined ? reject(new NotFoundError()) : resolve(data)));
      };
      script.onerror = () => done(() => reject(new NotFoundError()));
      document.head.append(script);
    });
  return (queue = queue.then(run, run));
}

/** Lit le JSON à `url` (ou son jumeau .js en file://). Lève `NotFoundError` si le fichier n'existe pas. */
async function loadJson(url, what) {
  if (location.protocol === 'file:') {
    try {
      return await loadScript(sidecarUrl(url));
    } catch {
      const name = sidecarUrl(url).split('/').pop();
      throw new NotFoundError(`${what} : fichier « ${name} » introuvable. Générez-le avec « npm run pack » (voir le README).`);
    }
  }
  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(`${what} inaccessible.`);
  }
  if (response.status === 404) throw new NotFoundError(`${what} introuvable (${url.split('/').pop()}, code 404).`);
  if (!response.ok) throw new Error(`${what} illisible (code ${response.status}).`);
  return response.json();
}

/** Cherche le catalogue (`catalogue.json`, sinon l'ancien nom `hinoia-catalog.json`) à côté de la page. */
async function loadCatalog(base) {
  let failure;
  for (const file of CATALOG_FILES) {
    const url = new URL(file, base).href;
    try {
      return { raw: await loadJson(url, 'Catalogue'), url };
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error;
      failure ??= error;
    }
  }
  throw failure;
}

// Identité du catalogue (nom + logo) lue dans catalogue.json et appliquée à la page.

/** Applique `title`, `logo` et `logoFollowsTheme` du catalogue normalisé ; `catalogUrl` sert à résoudre le chemin du logo. */
function applyBrand(catalog, catalogUrl) {
  const root = document.documentElement;
  const logoUrl = resolveUrl(catalog.logo, catalogUrl);
  if (catalog.logoFollowsTheme) delete root.dataset.logo;
  else root.dataset.logo = 'fixed';
  root.style.setProperty('--logo-url', `url("${logoUrl}")`);

  for (const img of document.querySelectorAll('.wordmark__logo')) {
    img.src = logoUrl;
    img.hidden = false;
  }
  const icon = document.querySelector('link[rel="icon"]');
  if (icon) icon.href = logoUrl;
  for (const link of document.querySelectorAll('.wordmark')) link.setAttribute('aria-label', `${catalog.title} — accueil`);
  for (const el of document.querySelectorAll('.site-footer')) el.textContent = catalog.title;
}


initThemeToggle(document.getElementById('theme-toggle'));

const $ = (id) => document.getElementById(id);
const state = $('state');

/** Lecteur turbomédia (script `vendor/turbomedia-player.js`, chargé en `defer` avant ce module). */
function turboMedia() {
  if (!window.TurboMedia) throw new Error('Le lecteur turbomédia n’a pas pu être chargé (vendor/turbomedia-player.js).');
  return window.TurboMedia;
}

async function main() {
  const params = new URLSearchParams(location.search);
  const { raw, url: catalogUrl } = await loadCatalog(document.baseURI);
  const catalog = normalizeCatalog(raw);
  applyBrand(catalog, catalogUrl);
  const project = findProject(catalog, params.get('id') ?? '');
  if (!project) throw new Error('Projet introuvable.');

  const sequenceUrl = resolveUrl(project.path, catalogUrl);
  // Une seule lecture du projet pour la mise en page et la liste des séquences ; le lecteur la relit
  // ensuite depuis le cache HTTP (il affiche son propre écran de chargement pendant ce temps).
  const data = await loadJson(sequenceUrl, 'Projet');
  const sequences = Array.isArray(data.sequences) ? data.sequences : [];
  const initial = sequenceFromQuery(params.get('seq'), sequences.length);

  document.title = `${project.title} — ${catalog.title}`;
  $('project-meta').textContent = projectMeta(project) || 'Projet';
  $('project-title').textContent = project.title;
  if (project.description) {
    $('project-description').textContent = project.description;
    $('project-description').hidden = false;
  }
  if (project.tags.length > 0) {
    $('project-tags').innerHTML = project.tags.map((tag) => `<li>${escapeHtml(tag)}</li>`).join('');
    $('project-tags').hidden = false;
  }
  const { width, height } = data.stage ?? {};
  if (width > 0 && height > 0) $('stage-wrap').style.setProperty('--ratio', String(width / height));

  state.hidden = true;
  $('project').hidden = false;

  // En file:// le projet est déjà en mémoire (aucune lecture de fichier) ; `baseUrl` résout ses assets.
  const options = playerOptions(project, getTheme(), initial);
  const player = location.protocol === 'file:'
    ? await turboMedia().mount($('stage'), data, { ...options, baseUrl: sequenceUrl })
    : await turboMedia().mount($('stage'), sequenceUrl, options);

  // Le thème du site habille aussi le lecteur (bandes, contrôles, écran de chargement).
  document.addEventListener('hinoia-theme', (event) => player.setTheme(event.detail));

  if (sequences.length > 0) {
    const list = $('seq-list');
    list.innerHTML = sequenceListHtml(sequences, initial);
    $('sequences').hidden = false;
    const show = (index) => {
      for (const button of list.querySelectorAll('.seq')) {
        if (Number(button.dataset.index) === index) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      }
      history.replaceState(null, '', projectHref(project.id, index));
    };
    list.addEventListener('click', (event) => {
      const button = event.target.closest('.seq');
      if (!button) return;
      player.goToSequence(Number(button.dataset.index));
      player.play(); // le clic est un geste de l'utilisateur : le son est autorisé
      $('stage-wrap').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    // La liste suit le lecteur (clic sur « suivant », fin d'une séquence en lecture continue…).
    player.on('sequencechange', (s) => show(s.sequenceIndex));
  }

  const { previous, next } = neighbours(catalog, project.id);
  if (previous && next) {
    const link = (el, other, label) => {
      el.href = projectHref(other.id);
      el.innerHTML = `<span class="neighbours__label">${label}</span><span class="neighbours__title">${escapeHtml(other.title)}</span>`;
    };
    link($('neighbour-prev'), previous, '← Précédent');
    link($('neighbour-next'), next, 'Suivant →');
    $('neighbours').hidden = false;
  }
}

main().catch((error) => {
  state.hidden = false;
  state.textContent = error.message;
  state.classList.add('state--error');
});

})();
