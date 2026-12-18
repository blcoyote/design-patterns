import { motion } from "motion/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ExplorableCard } from "@/components/content/ExplorableCard";
import { AreaTeaserCard } from "@/components/content/AreaTeaserCard";
import { FilterChip } from "@/components/content/FilterChip";
import { UsedBadge } from "@/components/content/UsedInThisSite";
import { Seo } from "@/components/content/Seo";
import { homeSeoPage } from "@/lib/seoPages";
import { alpha } from "@/theme/alpha";
import { blueprints } from "@/blueprints/registry";
import { comparisons } from "@/comparisons/registry";
import { categories, categoryOrder } from "@/patterns/categories";
import { patterns } from "@/patterns/registry";
import { usedSlugs } from "@/lib/selfUsage";
import type { Category } from "@/types/pattern";

const USED_IN_SITE = "used-in-site";

export function HomePage() {
  const [filter, setFilter] = useState<Category | "all" | typeof USED_IN_SITE>("all");
  const used = usedSlugs();
  const shown =
    filter === "all"
      ? patterns
      : filter === USED_IN_SITE
        ? patterns.filter((p) => used.has(p.slug))
        : patterns.filter((p) => p.category === filter);

  return (
    <div className="space-y-12">
      <Seo page={homeSeoPage} />
      <section className="grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="font-mono text-sm text-fg-subtle">// learn by watching objects talk</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight text-fg sm:text-6xl">
            The top design patterns,{" "}
            <span className="bg-linear-to-r from-cat-creational-fg via-cat-structural-fg to-cat-behavioral-fg bg-clip-text text-transparent">
              animated
            </span>
            .
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-fg-soft">
            Each pattern comes with an interactive diagram. Press play to watch the messages flow,
            step through the scenario, and click any class or arrow to see its role — and the exact
            lines of code (TypeScript, C#, Python or Go) that implement it.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to={`/patterns/${patterns[0]?.slug ?? ""}`}
              className="rounded-control bg-inverse px-5 py-2.5 text-sm font-semibold text-on-inverse transition hover:bg-inverse-hover"
            >
              Start with {patterns[0]?.name}
            </Link>
            {/* A button, not href="#catalogue": with hash routing that hash is a route (→ 404). */}
            <button
              type="button"
              onClick={() => document.getElementById("catalogue")?.scrollIntoView()}
              className="rounded-control px-5 py-2.5 text-sm font-semibold text-fg-body ring-1 ring-control-outline hover:bg-surface"
            >
              Browse all
            </button>
          </div>
        </div>
        <HeroGraphic />
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <AreaTeaserCard
          to="/architecture"
          variant="architecture"
          eyebrow="// explore bigger systems"
          title="Explore"
          highlight="architectural patterns"
          description="See how approaches like Layered, Hexagonal, DDD, and CQRS shape whole systems—and how they use design patterns."
        />

        {comparisons.length > 0 && (
          <AreaTeaserCard
            to="/compare"
            variant="comparison"
            eyebrow="// compare similar patterns"
            title="Which pattern"
            highlight="fits my problem?"
            description="See how similar patterns differ, then try a short scenario to find the best fit."
          />
        )}

        {blueprints.length > 0 && (
          <AreaTeaserCard
            to="/blueprints"
            variant="blueprint"
            eyebrow="// patterns in a real application"
            title="See patterns in"
            highlight="example applications"
            description="Annotated blueprints show which design and architectural patterns sit where, and trace a request through them."
          />
        )}
      </div>

      <section id="catalogue" className="scroll-mt-20">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter by category"
        >
          <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
            All <span className="text-fg-subtle">{patterns.length}</span>
          </FilterChip>
          {categoryOrder.map((c) => (
            <FilterChip key={c} active={filter === c} onClick={() => setFilter(c)}>
              <span className={`size-2 rounded-full ${categories[c].dot}`} />
              {categories[c].label}{" "}
              <span className="text-fg-subtle">
                {patterns.filter((p) => p.category === c).length}
              </span>
            </FilterChip>
          ))}
          {used.size > 0 && (
            <FilterChip active={filter === USED_IN_SITE} onClick={() => setFilter(USED_IN_SITE)}>
              <UsedBadge />
              Used in this site{" "}
              <span className="text-fg-subtle">
                {patterns.filter((p) => used.has(p.slug)).length}
              </span>
            </FilterChip>
          )}
        </div>
        {filter !== "all" && filter !== USED_IN_SITE && (
          <p className="mt-3 text-sm text-fg-muted">{categories[filter].description}</p>
        )}
        {filter === USED_IN_SITE && (
          <p className="mt-3 text-sm text-fg-muted">
            Patterns this site's own code uses on itself — see each page's "Used in this site" box.
          </p>
        )}

        <motion.ul layout className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((p, i) => {
            const cat = categories[p.category];
            return (
              <ExplorableCard
                key={p.slug}
                to={`/patterns/${p.slug}`}
                label={cat.label}
                labelClass={`text-xs font-medium ${cat.text}`}
                used={used.has(p.slug)}
                name={p.name}
                summary={p.summary}
                index={i}
                footer={
                  <>
                    <span>{p.participants.length} participants</span>
                    <span>·</span>
                    <span>{p.steps.length} steps</span>
                  </>
                }
              />
            );
          })}
        </motion.ul>
      </section>
    </div>
  );
}

/** Each message takes TRAVEL seconds along its edge, then waits PAUSE before the next trip. */
const TRAVEL = 1.8;
const PAUSE = 0.6;
const CYCLE = TRAVEL + PAUSE;
/** Messages on consecutive edges leave this far apart. */
const STAGGER = 0.6;
/**
 * A box's glow over one CYCLE, starting when the message heading for it sets off: dark while
 * the message travels, lighting up as it reaches the box (about two thirds of TRAVEL in, given
 * the ease-in-out), brightest as it arrives, then fading out quickly (in about a third of a
 * second) and staying dark until the next one.
 */
const GLOW_TIMES = [0, 0.48, 0.72, 0.86, 1];
const GLOW_OPACITY = [0, 0, 1, 0, 0];

/** Decorative animated graph: one hub per category exchanging messages. */
function HeroGraphic() {
  const positions = [
    { x: 80, y: 70 },
    { x: 320, y: 70 },
    { x: 320, y: 230 },
    { x: 80, y: 230 },
  ];
  const nodes = categoryOrder.map((c, i) => ({
    ...categories[c],
    ...positions[i % positions.length],
  }));
  const edges = nodes.map((_, i) => [i, (i + 1) % nodes.length] as const);

  return (
    <svg viewBox="0 0 400 300" className="mx-auto w-full max-w-md" aria-hidden>
      <defs>
        <filter id="hero-box-glow" x="-30%" y="-60%" width="160%" height="220%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      {edges.map(([a, b], i) => {
        const A = nodes[a];
        const B = nodes[b];
        return (
          <g key={i}>
            <line
              x1={A.x}
              y1={A.y}
              x2={B.x}
              y2={B.y}
              stroke="var(--color-diagram-node-stroke)"
              strokeWidth="1.5"
            />
            <motion.circle
              r="5"
              fill={A.color}
              animate={{
                cx: [A.x, B.x],
                cy: [A.y, B.y],
                opacity: [0, 1, 1, 0],
              }}
              transition={{
                duration: TRAVEL,
                repeat: Infinity,
                delay: i * STAGGER,
                repeatDelay: PAUSE,
                ease: "easeInOut",
              }}
            />
          </g>
        );
      })}
      {nodes.map((n, i) => {
        // The message arriving here travels on the edge from the previous box, so the box
        // lights up on that edge's schedule.
        const glow = {
          duration: CYCLE,
          repeat: Infinity,
          delay: ((i - 1 + nodes.length) % nodes.length) * STAGGER,
          times: GLOW_TIMES,
          ease: "easeInOut",
        } as const;
        const box = { x: -58, y: -24, width: 116, height: 48, rx: 12 };
        return (
          <g key={n.id} transform={`translate(${n.x} ${n.y})`}>
            {/* Soft halo around the box, behind it. */}
            <motion.rect
              {...box}
              fill="none"
              stroke={n.color}
              strokeWidth="6"
              filter="url(#hero-box-glow)"
              initial={{ opacity: 0 }}
              animate={{ opacity: GLOW_OPACITY }}
              transition={glow}
            />
            <rect {...box} fill="var(--color-diagram-node)" />
            {/* The box itself lights up: its fill takes on the category colour. */}
            <motion.rect
              {...box}
              fill={alpha(n.color, 22)}
              initial={{ opacity: 0 }}
              animate={{ opacity: GLOW_OPACITY }}
              transition={glow}
            />
            <motion.rect
              {...box}
              fill="none"
              stroke={n.color}
              strokeWidth="1.5"
              initial={{ strokeOpacity: 0.4 }}
              animate={{
                strokeOpacity: [0.4, 0.4, 1, 0.4, 0.4],
                strokeWidth: [1.5, 1.5, 2.5, 1.5, 1.5],
              }}
              transition={glow}
            />
            <text
              y="5"
              textAnchor="middle"
              className="text-[13px] font-semibold"
              fill="var(--color-diagram-text)"
            >
              {n.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
