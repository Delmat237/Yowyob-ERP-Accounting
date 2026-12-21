// Fait comprendre l'alias « @/ » du projet au lanceur de tests de Node, sans dépendance ajoutée.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve as join } from "node:path";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (!specifier.startsWith("@/")) return nextResolve(specifier, context);
    const base = join(import.meta.dirname, "../../..", specifier.slice(2));
    const file = [`${base}.ts`, `${base}/index.ts`, base].find(existsSync) ?? base;
    return nextResolve(pathToFileURL(file).href, context);
  },
});
