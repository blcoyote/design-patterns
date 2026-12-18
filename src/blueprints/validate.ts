import { parseCode } from "@/lib/codeRegions";
import type { BlueprintDefinition } from "@/types/blueprint";
import type { SubjectRef } from "@/types/comparison";
import type { ExplorableDefinition } from "@/types/pattern";

/** What `validateBlueprint` needs from `lib/crossRefs`, passed in so this module never imports
 * `patterns/registry` or `architectures/registry` directly. */
export interface BlueprintResolvers {
  resolveSubject: (ref: SubjectRef) => { def: ExplorableDefinition } | undefined;
  resolvePattern: (slug: string) => unknown;
  resolveArchitecture: (slug: string) => unknown;
}

/** Cross-blueprint rules (the folder-matches-slug rule is checked in the registry test). */
export function validateBlueprintSet(all: BlueprintDefinition[]): string[] {
  const seen = new Set<string>();
  const errors: string[] = [];
  for (const b of all) {
    if (seen.has(b.slug)) errors.push(`duplicate blueprint slug "${b.slug}"`);
    seen.add(b.slug);
  }
  return errors;
}

/** Returns a list of authoring mistakes in a blueprint definition (empty if valid). */
export function validateBlueprint(b: BlueprintDefinition, r: BlueprintResolvers): string[] {
  const errors: string[] = [];
  const participantIds = new Set<string>();
  for (const p of b.participants) {
    if (participantIds.has(p.id)) errors.push(`duplicate participant id "${p.id}"`);
    participantIds.add(p.id);
    for (const slug of p.patterns ?? []) {
      if (!r.resolvePattern(slug))
        errors.push(`participant "${p.id}": pattern "${slug}" does not resolve`);
    }
  }

  const relationIds = new Set<string>();
  for (const rel of b.relations) {
    if (relationIds.has(rel.id)) errors.push(`duplicate relation id "${rel.id}"`);
    if (participantIds.has(rel.id)) errors.push(`relation id "${rel.id}" is also a participant id`);
    relationIds.add(rel.id);
  }
  for (const rel of b.relations) {
    for (const end of [rel.from, rel.to]) {
      if (!participantIds.has(end))
        errors.push(`relation "${rel.id}": "${end}" is not a participant`);
    }
  }

  const flowIds = new Set<string>();
  for (const flow of b.flows) {
    if (flowIds.has(flow.id)) errors.push(`duplicate flow id "${flow.id}"`);
    flowIds.add(flow.id);
    if (flow.steps.length === 0) errors.push(`flow "${flow.id}" has no steps`);

    flow.steps.forEach((step, i) => {
      const where = `flow "${flow.id}" step ${i}`;
      for (const id of step.highlight) {
        if (!participantIds.has(id) && !relationIds.has(id))
          errors.push(`${where}: highlight "${id}" is not a participant or relation`);
      }
      (step.packets ?? []).forEach((pk, j) => {
        if (!relationIds.has(pk.relation))
          errors.push(`${where}: packet ${j} relation "${pk.relation}" does not exist`);
        if (
          pk.after !== undefined &&
          !(Number.isInteger(pk.after) && pk.after >= 0 && pk.after < j)
        )
          errors.push(
            `${where}: packet ${j} has invalid after ${pk.after} (must be an earlier packet)`,
          );
      });
      if (step.ref) {
        const resolved = r.resolveSubject(step.ref);
        if (!resolved) {
          errors.push(`${where}: ref ${step.ref.kind} "${step.ref.slug}" does not resolve`);
          return;
        }
        const { def } = resolved;
        const { region } = step.ref;
        const langs = { typescript: def.code, csharp: def.csharp, python: def.python, go: def.go };
        for (const [lang, src] of Object.entries(langs)) {
          if (src && !parseCode(src).regions[region])
            errors.push(`${where}: unknown ${lang} region "${region}" in "${step.ref.slug}"`);
        }
      }
    });
  }

  for (const a of b.relatedArchitectures) {
    if (!r.resolveArchitecture(a.slug))
      errors.push(`relatedArchitectures: "${a.slug}" does not resolve`);
  }
  return errors;
}
