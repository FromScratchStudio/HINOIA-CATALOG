import { CATALOG_FILE, gridHtml, normalizeCatalog } from './render.js';
import { applyBrand } from './brand.js';
import { initThemeToggle } from './theme.js';

initThemeToggle(document.getElementById('theme-toggle'));

const state = document.getElementById('state');
const grid = document.getElementById('grid');

async function main() {
  const url = new URL(CATALOG_FILE, document.baseURI).href;
  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(
      location.protocol === 'file:'
        ? 'Ouvrez le site via un serveur (npm start) : le navigateur bloque la lecture des fichiers JSON en ouverture directe.'
        : 'Catalogue inaccessible.',
    );
  }
  if (!response.ok) throw new Error(`Catalogue introuvable (${CATALOG_FILE}, code ${response.status}).`);
  const catalog = normalizeCatalog(await response.json());
  for (const warning of catalog.warnings) console.warn(`[hinoia-catalog] ${warning}`);

  applyBrand(catalog, url);
  document.getElementById('catalog-title').textContent = catalog.title;
  if (catalog.tagline) {
    const tagline = document.getElementById('catalog-tagline');
    tagline.textContent = catalog.tagline;
    tagline.hidden = false;
  }
  document.title = `${catalog.title} — Catalogue`;

  if (catalog.projects.length === 0) {
    state.textContent = 'Aucun projet publié pour l’instant.';
    return;
  }
  grid.innerHTML = gridHtml(catalog, url);
  grid.hidden = false;
  state.hidden = true;
}

main().catch((error) => {
  state.textContent = error.message;
  state.classList.add('state--error');
});
