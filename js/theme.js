// Thème clair/sombre, mémorisé (même clé que le site HINOIA principal). Sombre par défaut.
// L'application initiale se fait par le script en ligne du <head> de chaque page (aucun flash).

const KEY = 'hinoia-theme';

export const getTheme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // stockage indisponible : le thème reste appliqué pour cette visite
  }
  document.dispatchEvent(new CustomEvent('hinoia-theme', { detail: theme }));
}

/** Branche le bouton de bascule (libellé et `aria-pressed` suivent le thème). */
export function initThemeToggle(button) {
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
