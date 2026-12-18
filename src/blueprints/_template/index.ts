/**
 * TEMPLATE — copy this folder to `src/blueprints/<your-slug>/` and fill it in.
 * Folders starting with "_" are ignored by the registry, so this file never shows up on the site.
 * See README.md → "Adding a blueprint" for details.
 *
 * A blueprint has no code of its own: the diagram is zones and arrows, and each flow step's `ref`
 * points at a region that already exists in a pattern's or architecture's example. Re-read that
 * example before writing a `caption`: it must name the borrowed example's real scenario.
 */
import type { BlueprintDefinition } from "@/types/blueprint";

export const blueprint: BlueprintDefinition = {
  slug: "my-blueprint", // must match the folder name; used in the URL
  name: "My Blueprint",
  order: 99, // position in the blueprint index
  summary: "One line shown on the index card.",
  intro: "What application this is and what the reader will learn from it.",
  participants: [
    // A zone lists the patterns it is built with; each slug must resolve to a pattern.
    {
      id: "client",
      label: "Client",
      role: "Outside actor",
      description: "Whoever calls the application.",
      kind: "client",
      x: 120,
      y: 230,
    },
    {
      id: "storage",
      label: "Storage",
      role: "Persistence zone",
      description: "Where data is read and written.",
      x: 480,
      y: 230,
      patterns: ["repository"],
    },
  ],
  relations: [
    {
      id: "client-storage",
      from: "client",
      to: "storage",
      type: "calls",
      label: "request",
      description: "The client asks storage for data.",
    },
  ],
  flows: [
    {
      id: "main",
      title: "Main request",
      summary: "One request traced through the zones.",
      steps: [
        {
          title: "Request arrives",
          description: "What happens in this step, in terms of the blueprint's own scenario.",
          highlight: ["client", "client-storage", "storage"],
          packets: [{ relation: "client-storage" }],
          // `ref` is the borrowed code; `caption` says what that example is really about.
          ref: { kind: "pattern", slug: "strategy", region: "fastest" },
          caption: "From the Strategy example (route planning): here this would be …",
        },
      ],
    },
  ],
  relatedArchitectures: [{ slug: "cqrs", why: "One line on how it relates to this blueprint." }],
  placementNote: "Why pattern placement would shift under another structure.",
};
