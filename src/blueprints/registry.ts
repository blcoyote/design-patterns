import type { BlueprintDefinition } from "@/types/blueprint";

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
