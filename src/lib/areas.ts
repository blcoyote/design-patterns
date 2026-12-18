export type Area = "patterns" | "architecture" | "compare" | "blueprints";

/** Which of the four top-level areas a route belongs to. Replaces the old boolean
 * `inArchitectureArea` now that there are several areas instead of two. */
export function areaOf(pathname: string): Area {
  if (pathname.startsWith("/architecture")) return "architecture";
  if (pathname.startsWith("/compare")) return "compare";
  if (pathname.startsWith("/blueprints")) return "blueprints";
  return "patterns";
}
