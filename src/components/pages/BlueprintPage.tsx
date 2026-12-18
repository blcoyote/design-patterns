import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { CodeBlock } from "@/components/content/CodeBlock";
import { CrossReferenceBox } from "@/components/content/CrossReferenceBox";
import { Seo } from "@/components/content/Seo";
import { Panel, PanelHeading, Section } from "@/components/content/Section";
import { Diagram } from "@/components/viz/Diagram";
import { StepPlayer } from "@/components/viz/StepPlayer";
import { getBlueprint } from "@/blueprints/registry";
import { useCodeLanguage } from "@/hooks/useCodeLanguage";
import { useStepPlayer } from "@/hooks/useStepPlayer";
import { buildCodeSources, parseLanguages } from "@/lib/codeLanguages";
import { resolveArchitecture, resolvePattern, resolveSubject } from "@/lib/crossRefs";
import { stepDuration } from "@/lib/packetTiming";
import { blueprintSeoPage } from "@/lib/seoPages";
import { alpha } from "@/theme/alpha";
import type { BlueprintDefinition, BlueprintFlow } from "@/types/blueprint";
import type { Participant } from "@/types/pattern";
import { NotFound } from "./NotFound";

const COLOR = "var(--color-blueprint)";

/** A zone's pattern badges, each linking to the pattern page. */
function PatternChips({ slugs }: { slugs: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {slugs.map((slug) => {
        const resolved = resolvePattern(slug);
        if (!resolved) return null;
        return (
          <Link
            key={slug}
            to={resolved.href}
            className="rounded-full px-3 py-1 text-xs font-medium transition hover:bg-surface-raised"
            style={{
              color: resolved.color,
              boxShadow: `inset 0 0 0 1px ${alpha(resolved.color, 33)}`,
            }}
          >
            {resolved.name}
          </Link>
        );
      })}
    </div>
  );
}

/** A zone lists its patterns; outside actors list none. */
const isZone = (p: Participant) => (p.patterns?.length ?? 0) > 0;

/** Diagram + step player on the left, "At this step" + borrowed code on the right, for one flow. */
function FlowExplorer({
  blueprint,
  flow,
}: {
  blueprint: BlueprintDefinition;
  flow?: BlueprintFlow;
}) {
  const steps = useMemo(() => flow?.steps ?? [], [flow]);
  const durationOf = useCallback(
    (index: number, speed: number) => stepDuration(steps[index], speed),
    [steps],
  );
  const player = useStepPlayer(steps.length, durationOf);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const zoneIds = new Set(blueprint.participants.filter(isZone).map((p) => p.id));
  const [preferredLang, setPreferredLang] = useCodeLanguage();
  const step = steps[player.index] ?? null;

  // clicking a zone overrides the step's own highlight in the "At this step" panel
  const activeIds = selectedId ? [selectedId] : (step?.highlight ?? []);
  const activeZones = blueprint.participants.filter((p) => activeIds.includes(p.id) && isZone(p));

  const subject = step?.ref ? resolveSubject(step.ref) : undefined;
  const parsed = subject ? parseLanguages(subject.def) : [];
  const active = parsed.find((p) => p.lang === preferredLang) ?? parsed[0];

  return (
    <section
      aria-label="Interactive blueprint"
      className="grid grid-cols-1 gap-6 items-start xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]"
    >
      <div className="min-w-0 space-y-5 rounded-panel bg-card p-3 shadow-card ring-1 ring-card-outline sm:p-6">
        <div className="overflow-x-auto overflow-y-hidden rounded-card bg-diagram-canvas ring-1 ring-diagram-canvas-outline">
          <div className="min-w-140">
            <Diagram
              participants={blueprint.participants}
              relations={blueprint.relations}
              color={COLOR}
              viewBox={blueprint.viewBox}
              highlight={step?.highlight}
              packets={step?.packets}
              notes={step?.notes}
              selectedId={selectedId}
              // only zones have details to show; clicking an edge or outside actor clears the selection
              onSelect={(id) => setSelectedId(id && zoneIds.has(id) ? id : null)}
              animationKey={`${flow?.id}:${player.index}`}
              packetSpeed={player.speed}
              ariaLabel={`${blueprint.name} diagram`}
            />
          </div>
        </div>
        <p className="text-center text-xs text-fg-subtle md:hidden">
          Swipe the diagram sideways to see all of it
        </p>
        {flow && <StepPlayer steps={steps} player={player} color={COLOR} />}
      </div>

      <div className="min-w-0 space-y-4">
        <div className="min-h-44 rounded-card bg-card p-5 shadow-card ring-1 ring-card-outline">
          <p className="text-xs font-mono uppercase tracking-wider text-blueprint-fg">
            {selectedId ? "Selected zone" : "At this step"}
          </p>
          {activeZones.length === 0 ? (
            <p className="mt-2 text-fg-muted">
              {flow
                ? "No zone is highlighted in this step."
                : "Click any zone in the diagram to see which patterns it is built with."}
            </p>
          ) : (
            <ul className="mt-3 space-y-4">
              {activeZones.map((z) => (
                <li key={z.id}>
                  <h3 className="text-lg font-semibold text-fg">{z.label}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-fg-soft">{z.description}</p>
                  {z.patterns && z.patterns.length > 0 && (
                    <div className="mt-2">
                      <PatternChips slugs={z.patterns} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {selectedId && (
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="mt-3 text-xs text-fg-subtle underline hover:text-fg"
            >
              Back to the step
            </button>
          )}
        </div>

        {subject && active && step?.ref && (
          <>
            <div className="space-y-2 rounded-card bg-card p-5 shadow-card ring-1 ring-card-outline">
              {step.caption && (
                <p className="text-sm leading-relaxed text-fg-soft">{step.caption}</p>
              )}
              <Link
                to={subject.href}
                className="inline-block text-sm font-medium hover:underline"
                style={{ color: subject.color }}
              >
                Open {subject.name} →
              </Link>
            </div>
            <CodeBlock
              sources={buildCodeSources(parsed, step.ref.region)}
              active={active.lang}
              onActiveChange={setPreferredLang}
              color={COLOR}
            />
          </>
        )}
      </div>
    </section>
  );
}

/** Tabs, one per flow; arrow keys move between them like the code-language tabs. */
function FlowTabs({
  flows,
  activeId,
  onChange,
}: {
  flows: BlueprintFlow[];
  activeId: string;
  onChange: (id: string) => void;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = flows.findIndex((f) => f.id === activeId);
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % flows.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + flows.length) % flows.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = flows.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onChange(flows[next].id);
    refs.current[flows[next].id]?.focus();
  };
  return (
    <div role="tablist" aria-label="Flow" onKeyDown={onKeyDown} className="flex flex-wrap gap-2">
      {flows.map((f) => {
        const selected = f.id === activeId;
        return (
          <button
            key={f.id}
            ref={(el) => {
              refs.current[f.id] = el;
            }}
            role="tab"
            type="button"
            id={`flow-tab-${f.id}`}
            aria-selected={selected}
            aria-controls="flow-panel"
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(f.id)}
            className={`rounded-control px-4 py-2 font-mono text-sm ring-1 transition focus-visible:outline-2 focus-visible:outline-focus ${
              selected
                ? "bg-blueprint/10 text-blueprint-fg ring-blueprint/40"
                : "text-fg-soft ring-control-outline hover:bg-surface-raised hover:text-fg"
            }`}
          >
            {f.title}
          </button>
        );
      })}
    </div>
  );
}

export function BlueprintPage() {
  const { slug } = useParams();
  const blueprint = getBlueprint(slug);
  const [flowId, setFlowId] = useState<string | null>(null);
  if (!blueprint) return <NotFound />;

  const flow = blueprint.flows.find((f) => f.id === flowId) ?? blueprint.flows[0];
  const zones = blueprint.participants.filter(isZone);
  const related = blueprint.relatedArchitectures.flatMap((r) => {
    const resolved = resolveArchitecture(r.slug);
    return resolved ? [{ ...resolved, why: r.why }] : [];
  });

  return (
    <article className="space-y-8">
      <Seo page={blueprintSeoPage(blueprint)} />
      <header className="max-w-4xl">
        <span className="inline-flex items-center gap-2 rounded-full bg-blueprint/10 px-3 py-1 text-xs font-medium text-blueprint-fg ring-1 ring-blueprint/30">
          <span className="size-1.5 rounded-full bg-blueprint" />
          Blueprint
        </span>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-fg sm:text-5xl">
          {blueprint.name}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-fg-soft">{blueprint.intro}</p>
      </header>

      {/* keyed so step, selection and player state reset when the flow changes */}
      {flow ? (
        <>
          <FlowTabs flows={blueprint.flows} activeId={flow.id} onChange={setFlowId} />
          <div
            id="flow-panel"
            role="tabpanel"
            aria-labelledby={`flow-tab-${flow.id}`}
            className="space-y-8"
          >
            <p className="-mt-6 text-sm text-fg-muted">{flow.summary}</p>
            <FlowExplorer key={`${blueprint.slug}:${flow.id}`} blueprint={blueprint} flow={flow} />
          </div>
        </>
      ) : (
        <FlowExplorer key={blueprint.slug} blueprint={blueprint} flow={flow} />
      )}

      <Section title="Zone map">
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {zones.map((z) => (
            <li key={z.id} className="rounded-card p-4 ring-1 ring-card-outline">
              <h3 className="font-semibold text-fg">{z.label}</h3>
              <p className="mt-1 text-xs text-fg-muted">{z.role}</p>
              {z.patterns && z.patterns.length > 0 && (
                <div className="mt-3">
                  <PatternChips slugs={z.patterns} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <CrossReferenceBox title={`Built on and compared with`} architectures={related} />

      <Panel className="p-4 sm:p-6">
        <PanelHeading>Where placement shifts</PanelHeading>
        <p className="mt-3 leading-relaxed text-fg-soft">{blueprint.placementNote}</p>
      </Panel>
    </article>
  );
}
