import { resolveArchitecture, resolvePattern, resolveSubject } from "@/lib/crossRefs";
import type { BlueprintDefinition } from "@/types/blueprint";
import { validateBlueprint, validateBlueprintSet } from "./validate";

/**
 * Every folder in src/blueprints/<slug> with an index.ts exporting `blueprint` is picked up
 * automatically, one level deep. Folders starting with "_" (the template) are skipped.
 */
const modules = import.meta.glob<{ blueprint: BlueprintDefinition }>(["./*/index.ts", "!./_*/**"], {
  eager: true,
});

export const blueprints: BlueprintDefinition[] = Object.values(modules)
  .map((m) => m.blueprint)
  .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

const bySlug = new Map(blueprints.map((b) => [b.slug, b]));

export function getBlueprint(slug: string | undefined): BlueprintDefinition | undefined {
  return slug ? bySlug.get(slug) : undefined;
}

if (import.meta.env.DEV) {
  const errors = validateBlueprintSet(blueprints);
  if (errors.length) console.warn(`[blueprints]\n  ${errors.join("\n  ")}`);
  for (const b of blueprints) {
    const errs = validateBlueprint(b, { resolveSubject, resolvePattern, resolveArchitecture });
    if (errs.length) console.warn(`[blueprints] ${b.slug}:\n  ${errs.join("\n  ")}`);
  }
}
