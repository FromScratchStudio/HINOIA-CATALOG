// Identité du catalogue (nom + logo) lue dans hinoia-catalog.json et appliquée à la page.
import { resolveUrl } from './render.js';

/** Applique `title`, `logo` et `logoFollowsTheme` du catalogue normalisé ; `catalogUrl` sert à résoudre le chemin du logo. */
export function applyBrand(catalog, catalogUrl) {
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
