// @pattern facade: the only module that imports both registries — pages ask it one question instead of combining two registries themselves
import { architectures, getArchitecture } from "@/architectures/registry";
import { blueprints } from "@/blueprints/registry";
import { paradigms } from "@/architectures/paradigms";
import { categories } from "@/patterns/categories";
import { getPattern, patterns } from "@/patterns/registry";
import type { ArchitectureDefinition } from "@/types/architecture";
import type { BlueprintDefinition } from "@/types/blueprint";
import type { SubjectRef } from "@/types/comparison";
import type { ExplorableDefinition } from "@/types/pattern";

/**
 * The only module allowed to import both `patterns/registry` and `architectures/registry`.
 * Keeping the cross-reference logic here (instead of in either registry) is what lets
 * `patterns/registry` stay free of architecture imports.
 */

export interface ResolvedLink {
  slug: string;
  name: string;
  href: string;
  color: string;
}

export interface ResolvedRef extends ResolvedLink {
  why: string;
}

/** Design patterns an architecture is commonly built with, resolved to link-ready data. */
export function designPatternsUsedBy(architecture: ArchitectureDefinition): ResolvedRef[] {
  return architecture.commonlyUsedWith.designPatterns
    .map((ref) => {
      const resolved = resolvePattern(ref.slug);
      return resolved ? { ...resolved, why: ref.why } : undefined;
    })
    .filter((r) => r !== undefined);
}

/** Sibling architectures an architecture is commonly used with, resolved to link-ready data. */
export function architecturesUsedBy(architecture: ArchitectureDefinition): ResolvedRef[] {
  return architecture.commonlyUsedWith.architectures
    .map((ref) => {
      const resolved = resolveArchitecture(ref.slug);
      return resolved ? { ...resolved, why: ref.why } : undefined;
    })
    .filter((r) => r !== undefined);
}

/**
 * Reverse index: which architectures declare `designSlug` in their `commonlyUsedWith.designPatterns`,
 * and why. Design patterns never declare their own architecture links — this is derived.
 */
export function architecturesUsing(designSlug: string): ResolvedRef[] {
  return architectures
    .flatMap((a) =>
      a.commonlyUsedWith.designPatterns
        .filter((ref) => ref.slug === designSlug)
        .map((ref) => ({ architecture: a, why: ref.why })),
    )
    .map(({ architecture, why }) => ({ ...resolveArchitecture(architecture.slug)!, why }));
}

// @pattern adapter: resolvePattern and resolveArchitecture turn two different definition shapes into one ResolvedLink
/** Resolves a design-pattern slug to the shape `DetailPanel`'s "Built with" chips and
 * `CrossReferenceBox` need. Returns `undefined` for an unknown slug. */
export function resolvePattern(slug: string): ResolvedLink | undefined {
  const pattern = getPattern(slug);
  if (!pattern) return undefined;
  return {
    slug: pattern.slug,
    name: pattern.name,
    href: `/patterns/${pattern.slug}`,
    color: categories[pattern.category].color,
  };
}

/** Resolves an architecture slug the same way `resolvePattern` resolves a design pattern. */
export function resolveArchitecture(slug: string): ResolvedLink | undefined {
  const architecture = getArchitecture(slug);
  if (!architecture) return undefined;
  return {
    slug: architecture.slug,
    name: architecture.name,
    href: `/architecture/${architecture.slug}`,
    color: paradigms[architecture.paradigm].color,
  };
}

/** All design-pattern slugs referenced by at least one architecture — used to decide whether
 * `PatternPage` should render a `CrossReferenceBox` at all. */
export function patternsReferencedByArchitectures(): Set<string> {
  return new Set(patterns.map((p) => p.slug).filter((slug) => architecturesUsing(slug).length > 0));
}

export interface ResolvedSubject extends ResolvedLink {
  def: ExplorableDefinition;
}

// @pattern facade: resolveSubject hides the pattern-vs-architecture branch behind one call, so
// `comparisons/registry.ts` and `comparisons/validate.ts` never import either registry directly
/** Resolves a comparison subject (pattern or architecture) to its definition plus link-ready data. */
export function resolveSubject(ref: SubjectRef): ResolvedSubject | undefined {
  if (ref.kind === "pattern") {
    const pattern = getPattern(ref.slug);
    return pattern ? { ...resolvePattern(ref.slug)!, def: pattern } : undefined;
  }
  const architecture = getArchitecture(ref.slug);
  return architecture ? { ...resolveArchitecture(ref.slug)!, def: architecture } : undefined;
}

/** Resolves a blueprint slug to link-ready data. */
export function resolveBlueprint(slug: string): ResolvedLink | undefined {
  const blueprint = blueprints.find((b) => b.slug === slug);
  return blueprint && toLink(blueprint);
}

function toLink(b: BlueprintDefinition): ResolvedLink {
  return {
    slug: b.slug,
    name: b.name,
    href: `/blueprints/${b.slug}`,
    color: "var(--color-blueprint)",
  };
}

/** Pure seam: blueprints that mention a pattern/architecture in a zone's `patterns`, a flow step `ref`,
 * or (architectures only) `relatedArchitectures`. Blueprints declare, subjects never do. */
export function blueprintsReferencing(
  list: BlueprintDefinition[],
  kind: SubjectRef["kind"],
  slug: string,
): BlueprintDefinition[] {
  return list.filter(
    (b) =>
      (kind === "pattern" && b.participants.some((p) => p.patterns?.includes(slug))) ||
      (kind === "architecture" && b.relatedArchitectures.some((r) => r.slug === slug)) ||
      b.flows.some((f) => f.steps.some((s) => s.ref?.kind === kind && s.ref.slug === slug)),
  );
}

function blueprintRefs(kind: SubjectRef["kind"], slug: string): ResolvedRef[] {
  return blueprintsReferencing(blueprints, kind, slug).map((b) => {
    const zones = b.participants.filter((p) => p.patterns?.includes(slug)).map((p) => p.label);
    const related = kind === "architecture" && b.relatedArchitectures.find((r) => r.slug === slug);
    const why = related ? related.why : zones.length ? `Used in: ${zones.join(", ")}` : b.summary;
    return { ...toLink(b), why };
  });
}

/** Blueprints that use a design pattern (derived; patterns never declare this). */
export const blueprintsUsing = (patternSlug: string) => blueprintRefs("pattern", patternSlug);

/** Blueprints built on or referencing an architecture (derived). */
export const blueprintsUsingArchitecture = (slug: string) => blueprintRefs("architecture", slug);
