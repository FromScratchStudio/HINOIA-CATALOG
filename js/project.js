import {
  CATALOG_FILE,
  escapeHtml,
  findProject,
  neighbours,
  normalizeCatalog,
  playerOptions,
  projectHref,
  projectMeta,
  resolveUrl,
  sequenceFromQuery,
  sequenceListHtml,
} from './render.js';
import { applyBrand } from './brand.js';
import { getTheme, initThemeToggle } from './theme.js';

initThemeToggle(document.getElementById('theme-toggle'));

const $ = (id) => document.getElementById(id);
const state = $('state');

async function fetchJson(url, what) {
  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(
      location.protocol === 'file:'
        ? 'Ouvrez le site via un serveur (npm start) : le navigateur bloque la lecture des fichiers JSON en ouverture directe.'
        : `${what} inaccessible.`,
    );
  }
  if (!response.ok) throw new Error(`${what} introuvable (code ${response.status}).`);
  return response.json();
}

/** Lecteur turbomédia (script `vendor/turbomedia-player.js`, chargé en `defer` avant ce module). */
function turboMedia() {
  if (!window.TurboMedia) throw new Error('Le lecteur turbomédia n’a pas pu être chargé (vendor/turbomedia-player.js).');
  return window.TurboMedia;
}

async function main() {
  const catalogUrl = new URL(CATALOG_FILE, document.baseURI).href;
  const params = new URLSearchParams(location.search);
  const catalog = normalizeCatalog(await fetchJson(catalogUrl, 'Catalogue'));
  applyBrand(catalog, catalogUrl);
  const project = findProject(catalog, params.get('id') ?? '');
  if (!project) throw new Error('Projet introuvable.');

  const sequenceUrl = resolveUrl(project.path, catalogUrl);
  // Une seule lecture du projet pour la mise en page et la liste des séquences ; le lecteur la relit
  // ensuite depuis le cache HTTP (il affiche son propre écran de chargement pendant ce temps).
  const data = await fetchJson(sequenceUrl, 'Projet');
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

  const player = await turboMedia().mount($('stage'), sequenceUrl, playerOptions(project, getTheme(), initial));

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
