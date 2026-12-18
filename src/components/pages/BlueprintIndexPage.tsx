import { Link } from "react-router-dom";
import { blueprints } from "@/blueprints/registry";
import { Seo } from "@/components/content/Seo";
import { blueprintIndexSeoPage } from "@/lib/seoPages";

/** Lists every blueprint as a card. */
export function BlueprintIndexPage() {
  return (
    <div className="space-y-12">
      <Seo page={blueprintIndexSeoPage} />
      <section className="max-w-3xl">
        <p className="font-mono text-sm text-fg-subtle">// patterns in a real application</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-fg sm:text-6xl">Blueprints</h1>
        <p className="mt-5 text-lg leading-relaxed text-fg-soft">
          A blueprint is an annotated example application. It shows which design and architectural
          patterns sit where, and traces a request through them step by step.
        </p>
      </section>

      <section>
        {blueprints.length === 0 ? (
          <p className="text-fg-muted">No blueprints yet. Check back soon.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {blueprints.map((b) => (
              <li key={b.slug}>
                <Link
                  to={`/blueprints/${b.slug}`}
                  className="group flex h-full flex-col rounded-card bg-card p-5 shadow-card ring-1 ring-card-outline transition hover:bg-surface hover:shadow-raised hover:ring-line-bold"
                >
                  <span className="text-sm font-semibold text-blueprint-fg">{b.name}</span>
                  <span className="mt-2 flex-1 text-sm leading-relaxed text-fg-muted">
                    {b.summary}
                  </span>
                  <span className="mt-4 text-xs font-mono text-fg-subtle transition group-hover:translate-x-1 group-hover:text-fg">
                    Explore →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
