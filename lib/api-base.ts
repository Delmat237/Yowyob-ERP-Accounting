/**
 * Base unique des appels au backend accounting.
 *
 * Front et API partagent une seule origine par environnement : le front à la racine de
 * `accounting-dev.yowyob.com` / `accounting.yowyob.com`, l'API sous `/api`. La base vaut donc
 * `/api`, un chemin RELATIF identique dans les deux environnements : `NEXT_PUBLIC_API_URL` est
 * figée dans l'image au build, une valeur absolue obligerait à reconstruire pour promouvoir.
 *
 * Les endpoints du backend portent déjà le préfixe `/api` (`/api/accounting/...`,
 * `/api/kernel/...`, `/api/legal-documents/...`, et tous les services générés de `src/lib2`).
 * {@link joinApiPath} évite donc le doublon `/api/api/...` : un chemin qui commence par `/api`
 * est rattaché à la racine de la base, les autres à la base elle-même.
 *
 * Rien de secret ne doit transiter par une variable `NEXT_PUBLIC_*` : elle part dans le navigateur.
 */

const DEFAULT_API_BASE_URL = "/api";

function trimTrailingSlashes(value: string): string {
  return value.replace(/\/+$/, "");
}

/** Base configurée (sans `/` final), `/api` par défaut. */
export const API_BASE_URL = trimTrailingSlashes(
  process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_BASE_URL,
);

/** Retire le segment `/api` final d'une base : racine à laquelle rattacher un chemin `/api/...`. */
export function apiRootOf(base: string): string {
  return trimTrailingSlashes(base).replace(/\/api$/, "");
}

/**
 * Racine de l'API (base sans son `/api` final) : `""` pour la base par défaut, soit la même
 * origine. Sert de `BASE` aux clients générés, dont les chemins commencent par `/api`.
 */
export const API_ROOT_URL = apiRootOf(API_BASE_URL);

/** Joint une base et un chemin d'endpoint sans produire `/api/api/...`. */
export function joinApiPath(base: string, path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const carriesApiPrefix = normalizedPath === "/api" || normalizedPath.startsWith("/api/");
  return `${carriesApiPrefix ? apiRootOf(base) : trimTrailingSlashes(base)}${normalizedPath}`;
}

/** URL d'un endpoint du backend accounting, relative à l'origine courante par défaut. */
export function apiUrl(path: string): string {
  return joinApiPath(API_BASE_URL, path);
}
