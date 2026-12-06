// Lecture des JSON du site (catalogue, séquences de projet).
//  · En HTTP : `fetch` sur le .json.
//  · En file:// (double-clic, sans serveur) : le navigateur interdit de lire un .json ; on charge à la place le fichier
//    « jumeau » du même nom en .js (catalogue.js, sequence.js), qui contient `window.__HINOIA_DATA__ = <le JSON>;`.
//    `npm run pack` les génère ; TurboMedia Studio peut aussi exporter directement sequence.js.
import { CATALOG_FILES } from './render.js';

const SLOT = '__HINOIA_DATA__';

export class NotFoundError extends Error {}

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
export async function loadJson(url, what) {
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
export async function loadCatalog(base) {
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
