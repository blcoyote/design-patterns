import { BoundedContextUnderlay } from "@/components/viz/BoundedContextUnderlay";
import { Diagram } from "@/components/viz/Diagram";
import type { VisualizationProps } from "@/types/pattern";

/**
 * Multi-Process Monolith draws one dashed region per process type (API on the left, worker on
 * the right) and a shared-core region between them that both processes load. The client and the
 * job queue sit outside every region: the client is external, and the queue is infrastructure
 * between the processes. Regions are derived from the participants' positions, so they follow
 * the boxes in the dev layout editor.
 */
export function MultiProcessMonolithVisualization({
  pattern,
  color,
  step,
  stepIndex,
  selectedId,
  onSelect,
  speed,
}: VisualizationProps) {
  const underlay = (
    <BoundedContextUnderlay
      participants={pattern.participants}
      regions={[
        { label: "API process", members: ["apiRoot", "httpAdapter"] },
        {
          label: "Shared core · loaded by both processes",
          members: ["orders", "mailer", "placeOrder", "sendReceipt"],
        },
        { label: "Worker process", members: ["workerRoot", "queueAdapter"] },
      ]}
      color={color}
    />
  );

  return (
    <Diagram
      participants={pattern.participants}
      relations={pattern.relations}
      color={color}
      viewBox={pattern.viewBox}
      highlight={step?.highlight}
      packets={step?.packets}
      notes={step?.notes}
      selectedId={selectedId}
      onSelect={onSelect}
      packetSpeed={speed}
      animationKey={stepIndex}
      underlay={underlay}
      ariaLabel={`${pattern.name} diagram`}
    />
  );
}
