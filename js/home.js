import { gridHtml, normalizeCatalog } from './render.js';
import { applyBrand } from './brand.js';
import { loadCatalog } from './load.js';
import { initThemeToggle } from './theme.js';

initThemeToggle(document.getElementById('theme-toggle'));

const state = document.getElementById('state');
const grid = document.getElementById('grid');

async function main() {
  const { raw, url } = await loadCatalog(document.baseURI);
  const catalog = normalizeCatalog(raw);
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
