import type { PatternRef } from "./architecture";
import type { CodeRef } from "./comparison";
import type { Participant, Relation, Step } from "./pattern";

/** One frame of a blueprint flow. Same as a pattern Step, but code comes from another subject. */
export interface BlueprintStep extends Omit<Step, "code"> {
  /** Code region shown while this step is active, borrowed from a pattern's or architecture's example. */
  ref?: CodeRef;
  /** Says which scenario the borrowed example uses and what it stands for here,
   * e.g. "From the Strategy example (route planning): in the Order API this would be pricing." */
  caption?: string;
}

/** One request traced through the blueprint, e.g. "POST /orders". */
export interface BlueprintFlow {
  id: string;
  title: string;
  summary: string;
  steps: BlueprintStep[];
}

/**
 * An annotated example application showing which patterns sit where. There is no blueprint-specific
 * code: the diagram is zones and arrows, and flow steps borrow code regions from existing examples.
 */
export interface BlueprintDefinition {
  slug: string;
  name: string;
  /** Sort order within the blueprint index. */
  order: number;
  /** One line for cards. */
  summary: string;
  intro: string;
  /** Zones and outside actors. A zone lists its patterns in `patterns` (rendered as "Built with" chips). */
  participants: Participant[];
  relations: Relation[];
  flows: BlueprintFlow[];
  viewBox?: string;
  /** Architectures this blueprint is built on or compares against, with a one-line why. */
  relatedArchitectures: PatternRef[];
  /** Why pattern placement would shift under another structure. */
  placementNote: string;
}
