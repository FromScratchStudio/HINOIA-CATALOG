// Lecture d'un JSON du catalogue. Version « hors serveur » : `offline-data.js` (généré par `npm run build:static`)
// pose `window.HINOIA_OFFLINE` = { <chemin relatif>: contenu } ; on y puise avant de tenter un `fetch`.

/** `key` : chemin relatif au catalogue tel qu'écrit dans hinoia-catalog.json ; `url` : son adresse complète. */
export async function loadJson(key, url, what) {
  const embedded = globalThis.HINOIA_OFFLINE?.[key];
  if (embedded !== undefined) return embedded;
  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(
      location.protocol === 'file:'
        ? 'Ouvrez le site via un serveur (npm start), ou utilisez la version statique (npm run build:static) : le navigateur bloque la lecture des fichiers JSON en ouverture directe.'
        : `${what} inaccessible.`,
    );
  }
  if (!response.ok) throw new Error(`${what} introuvable (code ${response.status}).`);
  return response.json();
}

/** Vrai dans la version statique, où les données sont embarquées dans la page. */
export const isOffline = () => globalThis.HINOIA_OFFLINE !== undefined;
