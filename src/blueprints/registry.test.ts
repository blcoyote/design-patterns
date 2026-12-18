import { describe, expect, it } from "vitest";
import { resolveArchitecture, resolvePattern, resolveSubject } from "@/lib/crossRefs";
import type { BlueprintDefinition } from "@/types/blueprint";
import { blueprints, getBlueprint } from "./registry";
import { validateBlueprint, validateBlueprintSet, type BlueprintResolvers } from "./validate";

const resolvers: BlueprintResolvers = { resolveSubject, resolvePattern, resolveArchitecture };

const modules = import.meta.glob<{ blueprint: BlueprintDefinition }>(
  ["./**/index.ts", "!./_*/**"],
  {
    eager: true,
  },
);

describe("blueprint registry", () => {
  it("every blueprint lives at ./<slug>/index.ts", () => {
    expect(blueprints.length).toBeGreaterThan(0);
    expect(Object.keys(modules).length).toBe(blueprints.length);
    for (const [path, mod] of Object.entries(modules)) {
      expect(path).toBe(`./${mod.blueprint.slug}/index.ts`);
    }
  });

  it("all registered blueprints are valid", () => {
    expect(validateBlueprintSet(blueprints)).toEqual([]);
    for (const b of blueprints) expect(validateBlueprint(b, resolvers)).toEqual([]);
  });

  it("getBlueprint returns undefined for unknown slugs", () => {
    expect(getBlueprint("does-not-exist")).toBeUndefined();
    expect(getBlueprint(undefined)).toBeUndefined();
  });
});

describe("validateBlueprint", () => {
  const zone = (id: string, patterns?: string[]) => ({
    id,
    label: id,
    role: "Zone",
    description: "d",
    x: 0,
    y: 0,
    patterns,
  });
  const valid: BlueprintDefinition = {
    slug: "demo",
    name: "Demo",
    order: 1,
    summary: "s",
    intro: "i",
    participants: [zone("a", ["strategy"]), zone("b")],
    relations: [{ id: "a-b", from: "a", to: "b", type: "calls", description: "d" }],
    flows: [
      {
        id: "f",
        title: "t",
        summary: "s",
        steps: [
          {
            title: "t",
            description: "d",
            highlight: ["a", "a-b"],
            packets: [{ relation: "a-b" }, { relation: "a-b", reverse: true, after: 0 }],
            ref: { kind: "pattern", slug: "strategy", region: "holds" },
          },
        ],
      },
    ],
    relatedArchitectures: [{ slug: "hexagonal", why: "w" }],
    placementNote: "n",
  };
  const errorsOf = (b: BlueprintDefinition) => validateBlueprint(b, resolvers).join("\n");
  const withStep = (step: Partial<BlueprintDefinition["flows"][0]["steps"][0]>) => ({
    ...valid,
    flows: [{ ...valid.flows[0], steps: [{ ...valid.flows[0].steps[0], ...step }] }],
  });

  it("passes a valid fixture", () => {
    expect(validateBlueprint(valid, resolvers)).toEqual([]);
  });

  it("flags duplicate participant ids", () => {
    expect(errorsOf({ ...valid, participants: [zone("a"), zone("a")] })).toContain(
      "duplicate participant",
    );
  });

  it("flags duplicate relation ids and ids shared with a participant", () => {
    const rel = valid.relations[0];
    expect(errorsOf({ ...valid, relations: [rel, rel] })).toContain("duplicate relation");
    expect(errorsOf({ ...valid, relations: [{ ...rel, id: rel.from }] })).toContain(
      "also a participant",
    );
  });

  it("flags relations to unknown participants", () => {
    const bad = { ...valid, relations: [{ ...valid.relations[0], to: "zzz" }] };
    expect(errorsOf(bad)).toContain('"zzz"');
  });

  it("flags unknown participant patterns", () => {
    expect(errorsOf({ ...valid, participants: [zone("a", ["nope"]), zone("b")] })).toContain(
      '"nope"',
    );
  });

  it("flags unknown highlight ids", () => {
    expect(errorsOf(withStep({ highlight: ["ghost"] }))).toContain('highlight "ghost"');
  });

  it("flags unknown packet relations and bad `after`", () => {
    expect(errorsOf(withStep({ packets: [{ relation: "ghost" }] }))).toContain('"ghost"');
    expect(errorsOf(withStep({ packets: [{ relation: "a-b", after: 0 }] }))).toContain("after");
    const fractional = { packets: [{ relation: "a-b" }, { relation: "a-b", after: 0.5 }] };
    expect(errorsOf(withStep(fractional))).toContain("after");
  });

  it("flags empty flows and duplicate flow ids", () => {
    const f = valid.flows[0];
    expect(errorsOf({ ...valid, flows: [{ ...f, steps: [] }] })).toContain("no steps");
    expect(errorsOf({ ...valid, flows: [f, f] })).toContain("duplicate flow");
  });

  it("flags refs that do not resolve or name a missing region", () => {
    expect(errorsOf(withStep({ ref: { kind: "pattern", slug: "nope", region: "x" } }))).toContain(
      '"nope"',
    );
    expect(
      errorsOf(withStep({ ref: { kind: "pattern", slug: "strategy", region: "no-such" } })),
    ).toContain("no-such");
  });

  it("flags unknown related architectures", () => {
    expect(errorsOf({ ...valid, relatedArchitectures: [{ slug: "nope", why: "w" }] })).toContain(
      '"nope"',
    );
  });
});

describe("validateBlueprintSet", () => {
  it("flags duplicate slugs", () => {
    const b = { slug: "x" } as BlueprintDefinition;
    expect(validateBlueprintSet([b, b])).toHaveLength(1);
  });
});
