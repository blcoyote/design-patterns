import type { BlueprintDefinition } from "@/types/blueprint";

export const blueprint: BlueprintDefinition = {
  slug: "checkout",
  name: "Checkout",
  order: 2,
  summary:
    "A checkout spanning order, inventory, payment and shipping services: see which patterns hold a distributed transaction together.",
  intro:
    "A checkout that spans four services. The order service orchestrates a saga over inventory, payment and shipping, and reaches them through its sidecar. The edge is also a strangler facade: it sends checkout to the new order service while some routes still go to a legacy monolith. Status reads come from a CQRS read model fed by events. Follow a request through the happy path, a declined card, a status query and a legacy route.",
  viewBox: "0 60 1000 560",
  participants: [
    {
      id: "client",
      label: "Client",
      role: "Outside actor",
      description: "A browser or mobile app that checks out and asks for order status.",
      x: 60,
      y: 300,
      width: 90,
    },
    {
      id: "edge",
      label: "Edge",
      role: "Strangler facade + gateway",
      description:
        "The public entry point: authenticates, then routes each request to the new service, the read side or the legacy monolith.",
      x: 230,
      y: 300,
      width: 150,
      patterns: ["api-gateway", "strangler-fig"],
    },
    {
      id: "legacy",
      label: "Legacy monolith",
      role: "Outside actor",
      description:
        "The old system that still serves some routes, such as invoices. It is never edited during the migration.",
      x: 230,
      y: 120,
      width: 120,
    },
    {
      id: "orders",
      label: "Order service",
      role: "Saga orchestrator",
      description:
        "Runs the checkout as a saga: calls inventory, payment and shipping in order, and undoes the completed steps if one fails.",
      x: 430,
      y: 300,
      width: 130,
      patterns: ["saga", "command"],
    },
    {
      id: "sidecar",
      label: "Sidecar",
      role: "Out-of-process helper",
      description:
        "Runs next to the order service and handles its outbound calls: identity, retries, circuit breaking and metrics, so the app has none of that code.",
      x: 630,
      y: 300,
      width: 120,
      patterns: ["sidecar", "retry", "circuit-breaker"],
    },
    {
      id: "inventory",
      label: "Inventory service",
      role: "Service",
      description: "Reports stock and holds it for an order; the hold can be released.",
      x: 880,
      y: 200,
      width: 120,
    },
    {
      id: "payment",
      label: "Payment service",
      role: "Service",
      description: "Charges the customer's card.",
      x: 880,
      y: 300,
      width: 120,
    },
    {
      id: "shipping",
      label: "Shipping service",
      role: "Service",
      description: "Books delivery of the order.",
      x: 880,
      y: 400,
      width: 120,
    },
    {
      id: "outbox",
      label: "Outbox",
      role: "Async adapter",
      description:
        "Holds events in the order service's database until a relay publishes them, decoupled from the request.",
      x: 430,
      y: 440,
      width: 110,
      patterns: ["outbox", "pub-sub"],
    },
    {
      id: "broker",
      label: "Message broker",
      role: "Outside actor",
      description: "Carries order events to the read side.",
      x: 630,
      y: 560,
      width: 120,
    },
    {
      id: "readModel",
      label: "Read model",
      role: "Read side (CQRS)",
      description:
        "A denormalised order-status view, kept up to date from events and queried without touching the write side.",
      x: 230,
      y: 560,
      width: 120,
      patterns: ["inbox", "projection"],
    },
  ],
  relations: [
    {
      id: "client-edge",
      from: "client",
      to: "edge",
      type: "calls",
      description: "The client sends an HTTP request.",
    },
    {
      id: "edge-orders",
      from: "edge",
      to: "orders",
      type: "calls",
      description: "The edge routes checkout to the new order service.",
    },
    {
      id: "edge-legacy",
      from: "edge",
      to: "legacy",
      type: "calls",
      description: "The edge still routes some features, such as invoices, to the legacy monolith.",
    },
    {
      id: "edge-readModel",
      from: "edge",
      to: "readModel",
      type: "calls",
      label: "status queries",
      description: "The edge routes status queries to the read side, not to the order service.",
    },
    {
      id: "orders-sidecar",
      from: "orders",
      to: "sidecar",
      type: "calls",
      description: "Every outbound call of the order service goes through its sidecar.",
    },
    {
      id: "sidecar-inventory",
      from: "sidecar",
      to: "inventory",
      type: "calls",
      description: "The sidecar forwards calls to the inventory service.",
    },
    {
      id: "sidecar-payment",
      from: "sidecar",
      to: "payment",
      type: "calls",
      description: "The sidecar forwards calls to the payment service.",
    },
    {
      id: "sidecar-shipping",
      from: "sidecar",
      to: "shipping",
      type: "calls",
      description: "The sidecar forwards calls to the shipping service.",
    },
    {
      id: "orders-outbox",
      from: "orders",
      to: "outbox",
      type: "calls",
      label: "outbox row",
      description: "The order service stages an outbox row in the same transaction as the order.",
    },
    {
      id: "outbox-broker",
      from: "outbox",
      to: "broker",
      type: "notifies",
      description: "The outbox relay publishes stored events to the broker.",
    },
    {
      id: "broker-readModel",
      from: "broker",
      to: "readModel",
      type: "notifies",
      description: "The broker delivers events to the read side's inbox consumer.",
    },
  ],
  flows: [
    {
      id: "checkout",
      title: "POST /checkout",
      summary:
        "A client checks out: the edge authenticates and routes to the new order service, which checks stock through its sidecar, runs a saga over inventory, payment and shipping, stores the order with an outbox row in one transaction, answers 201, and later publishes the event that updates the read model.",
      steps: [
        {
          title: "Request reaches the edge",
          description:
            "The client sends POST /checkout. The edge (an API Gateway) authenticates the caller and looks up the route before anything reaches a service.",
          highlight: ["client", "edge", "client-edge"],
          packets: [{ relation: "client-edge", label: "POST /checkout" }],
          ref: { kind: "pattern", slug: "api-gateway", region: "gateway" },
          caption:
            "From the API Gateway example (profile and order lookups for users): in Checkout the same authenticate-then-route role fronts the checkout request.",
        },
        {
          title: "Strangler facade routes to the new service",
          description:
            "The edge is also a strangler facade. Its routing table sends /checkout to the new order service instead of the legacy monolith, which never sees the request.",
          highlight: ["edge", "orders", "edge-orders"],
          packets: [{ relation: "edge-orders", label: "POST /checkout" }],
          ref: { kind: "pattern", slug: "strangler-fig", region: "facade" },
          caption:
            "From the Strangler Fig example (products, orders and invoices moving from a legacy system to a modern one): in Checkout the facade sends checkout to the order service and, as the last flow shows, invoices to the monolith.",
        },
        {
          title: "Sidecar adds identity, retries and metrics",
          description:
            "The order service first checks stock with a GET to inventory. It sends the call to its sidecar, which adds the client identity header, retries a 503 and records metrics. The app has none of that code. Retrying is safe here only because a GET is idempotent.",
          highlight: ["orders", "sidecar", "inventory", "orders-sidecar", "sidecar-inventory"],
          packets: [
            { relation: "orders-sidecar", label: "GET /stock" },
            { relation: "sidecar-inventory", label: "GET + identity", after: 0 },
            { relation: "sidecar-inventory", label: "503", reverse: true, after: 1 },
            { relation: "sidecar-inventory", label: "retry", after: 2 },
            { relation: "sidecar-inventory", label: "200", reverse: true, after: 3 },
            { relation: "orders-sidecar", label: "200", reverse: true, after: 4 },
          ],
          ref: { kind: "pattern", slug: "sidecar", region: "sidecar" },
          caption:
            "From the Sidecar example (an order service checking stock with inventory): the same role here; the sidecar sits beside the order service and handles every outbound call.",
        },
        {
          title: "Saga step 1: reserve stock",
          description:
            "The order service orchestrates the saga. It calls inventory to reserve the stock, through the sidecar, and only once reserve has succeeded does it queue release as the compensation. The sidecar must not blindly retry this call: a GET is always safe to repeat, but a reserve only is if inventory treats it as idempotent. The example's does, keying the hold by order id, so a repeat adds no second hold.",
          highlight: ["orders", "sidecar", "inventory", "orders-sidecar", "sidecar-inventory"],
          packets: [
            { relation: "orders-sidecar", label: "reserve" },
            { relation: "sidecar-inventory", label: "reserve", after: 0 },
            { relation: "sidecar-inventory", label: "reserved", reverse: true, after: 1 },
            { relation: "orders-sidecar", label: "reserved", reverse: true, after: 2 },
          ],
          ref: { kind: "pattern", slug: "saga", region: "runSteps" },
          caption:
            "From the Saga example (an orchestrator placing an order across inventory, payment and shipping): the same scenario. The example calls the services directly; here the calls pass through the sidecar.",
        },
        {
          title: "Saga step 2: charge the card",
          description:
            "Next the orchestrator charges the customer through the payment service. The charge succeeds, so, as with reserve, refund is queued as this step's compensation only now.",
          highlight: ["orders", "sidecar", "payment", "orders-sidecar", "sidecar-payment"],
          packets: [
            { relation: "orders-sidecar", label: "charge" },
            { relation: "sidecar-payment", label: "charge", after: 0 },
            { relation: "sidecar-payment", label: "charged", reverse: true, after: 1 },
            { relation: "orders-sidecar", label: "charged", reverse: true, after: 2 },
          ],
          ref: { kind: "pattern", slug: "saga", region: "charge" },
          caption:
            "From the Saga example (same scenario: charging the order's amount): the example's charge either succeeds or throws \"card declined\"; here it succeeds.",
        },
        {
          title: "Saga step 3: book the shipment",
          description:
            "The last step books delivery through the shipping service. It succeeds, so the saga has no step left to undo.",
          highlight: ["orders", "sidecar", "shipping", "orders-sidecar", "sidecar-shipping"],
          packets: [
            { relation: "orders-sidecar", label: "ship" },
            { relation: "sidecar-shipping", label: "ship", after: 0 },
            { relation: "sidecar-shipping", label: "shipped", reverse: true, after: 1 },
            { relation: "orders-sidecar", label: "shipped", reverse: true, after: 2 },
          ],
          ref: { kind: "pattern", slug: "saga", region: "ship" },
          caption:
            "From the Saga example (same scenario: shipping the order): the example's carrier can reject the package; here it books it.",
        },
        {
          title: "Order saved with an outbox row",
          description:
            "The saga is complete. The order service saves the order and stages an OrderPlaced outbox row in its own database, in one transaction, so either both are saved or neither is. No broker call happens yet.",
          highlight: ["orders", "outbox", "orders-outbox"],
          packets: [{ relation: "orders-outbox", label: "OrderPlaced row" }],
          ref: { kind: "pattern", slug: "outbox", region: "placeOrder" },
          caption: "From the Outbox example (same scenario: placing an order).",
        },
        {
          title: "201 Created returns to the client",
          description:
            "With the transaction committed, the answer travels back through the edge. The client does not wait for the read side to catch up.",
          highlight: ["orders", "edge", "client", "edge-orders", "client-edge"],
          packets: [
            { relation: "edge-orders", label: "OrderId", reverse: true },
            { relation: "client-edge", label: "201 Created", reverse: true, after: 0 },
          ],
        },
        {
          title: "Outbox relay publishes to the broker",
          description:
            "Later, a relay publishes the stored OrderPlaced event to the message broker (publish-subscribe), then marks the row published.",
          highlight: ["outbox", "broker", "outbox-broker"],
          packets: [{ relation: "outbox-broker", label: "OrderPlaced" }],
          ref: { kind: "pattern", slug: "outbox", region: "relayPublish" },
          caption: "From the Outbox example (same scenario: placing an order).",
        },
        {
          title: "Read model's inbox drops a duplicate",
          description:
            "The broker may deliver the same event twice. The read side records each message id in an inbox and ignores one it has already processed, so the event is handled once. The id is written in the same transaction as the view update of the next step, so a crash cannot record one without the other.",
          highlight: ["broker", "readModel", "broker-readModel"],
          packets: [
            { relation: "broker-readModel", label: "OrderPlaced" },
            { relation: "broker-readModel", label: "OrderPlaced (duplicate)", after: 0 },
          ],
          ref: { kind: "pattern", slug: "inbox", region: "inboxCheck" },
          caption:
            "From the Inbox example (the shipping service consuming OrderPlaced): the same check, here run by the read model's projector instead of shipping.",
        },
        {
          title: "Projection updates the status view",
          description:
            "The first delivery is folded into the denormalised view that status queries read. The view also keeps a checkpoint, the position of the last event it applied. That only guards against replays if events are applied one at a time in position order, as in the example; with unordered delivery the inbox's per-message check is what prevents duplicates.",
          highlight: ["readModel"],
          ref: { kind: "pattern", slug: "projection", region: "viewApply" },
          caption:
            "From the Projection example (per-customer order counts and totals built from order events): the same fold-events-into-a-view idea; here the row would be one order's status.",
        },
      ],
    },
    {
      id: "payment-declined",
      title: "POST /checkout (card declined)",
      summary:
        "The card is declined: the saga undoes the stock reservation in reverse order, shipping is never called, nothing reaches the outbox, the client gets an error. Separately, if the payment service itself keeps failing, a circuit breaker in the sidecar trips.",
      steps: [
        {
          title: "Request reaches the order service",
          description:
            "The client sends POST /checkout. The edge authenticates it and the strangler facade routes it to the new order service, as in the happy path.",
          highlight: ["client", "edge", "orders", "client-edge", "edge-orders"],
          packets: [
            { relation: "client-edge", label: "POST /checkout" },
            { relation: "edge-orders", label: "POST /checkout", after: 0 },
          ],
          ref: { kind: "pattern", slug: "strangler-fig", region: "facade" },
          caption:
            "From the Strangler Fig example (products, orders and invoices moving from a legacy system to a modern one): in Checkout the facade routes checkout to the order service.",
        },
        {
          title: "Reserve succeeds, release is queued",
          description:
            "The saga reserves the stock through the sidecar. Reserve succeeded, so the orchestrator queues release as its compensation, ready in case a later step fails.",
          highlight: ["orders", "sidecar", "inventory", "orders-sidecar", "sidecar-inventory"],
          packets: [
            { relation: "orders-sidecar", label: "reserve" },
            { relation: "sidecar-inventory", label: "reserve", after: 0 },
            { relation: "sidecar-inventory", label: "reserved", reverse: true, after: 1 },
            { relation: "orders-sidecar", label: "reserved", reverse: true, after: 2 },
          ],
          ref: { kind: "pattern", slug: "saga", region: "runSteps" },
          caption:
            "From the Saga example (an orchestrator placing an order across inventory, payment and shipping): the same scenario, with the calls passing through the sidecar.",
        },
        {
          title: "Payment declines the card",
          description:
            "The orchestrator charges the card and payment answers with an error: card declined. The charge failed, so no refund is queued: there is nothing to refund.",
          highlight: ["orders", "sidecar", "payment", "orders-sidecar", "sidecar-payment"],
          packets: [
            { relation: "orders-sidecar", label: "charge" },
            { relation: "sidecar-payment", label: "charge", after: 0 },
            { relation: "sidecar-payment", label: "card declined", reverse: true, after: 1 },
            { relation: "orders-sidecar", label: "card declined", reverse: true, after: 2 },
          ],
          ref: { kind: "pattern", slug: "saga", region: "charge" },
          caption:
            'From the Saga example (same scenario: the demo fails the charge with "card declined"): the example\'s failure is thrown inside charge, here it comes back as an error through the sidecar.',
        },
        {
          title: "Saga compensates: release the stock",
          description:
            "The orchestrator undoes only the steps that completed, in reverse order. Only reserve had completed, so it calls release on inventory through the sidecar. Shipping is never called.",
          highlight: ["orders", "sidecar", "inventory", "orders-sidecar", "sidecar-inventory"],
          packets: [
            { relation: "orders-sidecar", label: "release" },
            { relation: "sidecar-inventory", label: "release", after: 0 },
            { relation: "sidecar-inventory", label: "released", reverse: true, after: 1 },
            { relation: "orders-sidecar", label: "released", reverse: true, after: 2 },
          ],
          ref: { kind: "pattern", slug: "saga", region: "compensate" },
          caption:
            "From the Saga example (same scenario: a declined card rolls back the reservation): the example runs the compensations in reverse order; here the release call goes through the sidecar.",
        },
        {
          title: "Error returns to the client",
          description:
            "The order was rolled back, so nothing is saved and no OrderPlaced row is staged in the outbox: there is no event for an order that was not placed. The order service answers 402 Payment Required, a failure the customer can fix with another card, and the edge passes it on.",
          highlight: ["orders", "edge", "client", "edge-orders", "client-edge"],
          packets: [
            { relation: "edge-orders", label: "rolled back", reverse: true },
            { relation: "client-edge", label: "402 Payment Required", reverse: true, after: 0 },
          ],
        },
        {
          title: "Payment outages open the circuit breaker",
          description:
            "A declined card is a valid answer and must not count as a failure. If the payment service itself keeps failing, with timeouts or server errors, a circuit breaker in the sidecar trips. While it is open and its cooldown has not elapsed, a later charge fails fast: the sidecar answers at once and payment is never called.",
          highlight: ["orders", "sidecar", "orders-sidecar"],
          packets: [
            { relation: "orders-sidecar", label: "charge" },
            { relation: "orders-sidecar", label: "circuit open", reverse: true, after: 0 },
          ],
          ref: { kind: "pattern", slug: "circuit-breaker", region: "openCheck" },
          caption:
            "From the Circuit Breaker example (a remote service that starts failing under load): the example guards a generic service; here the sidecar would enforce it for payment. Meshes call this outlier detection or circuit breaking.",
        },
      ],
    },
    {
      id: "order-status",
      title: "GET /orders/:id/status",
      summary:
        "A client asks for an order's status: the edge routes the query to the CQRS read side, a query handler reads the denormalised view, and a read right after checkout may still be stale.",
      steps: [
        {
          title: "Edge routes the query to the read side",
          description:
            "The client sends GET /orders/:id/status. The edge matches the route and sends it to the read side, not to the order service: the route table decides which backend a request reaches.",
          highlight: ["client", "edge", "client-edge"],
          packets: [{ relation: "client-edge", label: "GET /orders/:id/status" }],
          ref: { kind: "pattern", slug: "api-gateway", region: "routes" },
          caption:
            "From the API Gateway example (a route table for profile, orders and home pages): in Checkout the table maps the status route to the read side.",
        },
        {
          title: "Query handler reads the view",
          description:
            "A query handler looks the order up in the denormalised read model. There is no write model, no saga and no call to another service: the view is already shaped for display.",
          highlight: ["edge", "readModel", "edge-readModel"],
          packets: [{ relation: "edge-readModel", label: "status?" }],
          ref: { kind: "architecture", slug: "cqrs", region: "queryHandler" },
          caption:
            "From the CQRS example (an order summary read from a separate read store): the same query side; here the store is the read model fed by checkout events.",
        },
        {
          title: "200 OK returns the status",
          description:
            "The status travels back from the read model through the edge to the client.",
          highlight: ["readModel", "edge", "client", "edge-readModel", "client-edge"],
          packets: [
            { relation: "edge-readModel", label: "OrderStatus", reverse: true },
            { relation: "client-edge", label: "200 OK", reverse: true, after: 0 },
          ],
        },
        {
          title: "Reads can lag behind writes",
          description:
            "The read model is updated asynchronously from events. A status read right after checkout can find nothing, or a stale view, until the projector has caught up. That is the price of the separate read side: eventual consistency.",
          highlight: ["edge", "readModel", "edge-readModel"],
          packets: [
            { relation: "edge-readModel", label: "status?" },
            { relation: "edge-readModel", label: "not yet", reverse: true, after: 0 },
          ],
          ref: { kind: "architecture", slug: "cqrs", region: "eventualConsistency" },
          caption:
            "From the CQRS example (a query right after a command, before the projector runs): the same lag; here it is the time between the order being saved and the status view being updated.",
        },
      ],
    },
    {
      id: "legacy-invoice",
      title: "GET /invoices/:id",
      summary:
        "A client asks for an invoice: the facade still routes invoices to the legacy monolith, and moving them to a new service later takes one routing change.",
      steps: [
        {
          title: "Request reaches the edge",
          description: "The client sends GET /invoices/:id to the same public entry point.",
          highlight: ["client", "edge", "client-edge"],
          packets: [{ relation: "client-edge", label: "GET /invoices/:id" }],
        },
        {
          title: "Facade routes invoices to the monolith",
          description:
            "The facade has not migrated invoices yet, so it forwards the request to the legacy monolith. The monolith is never edited: the facade is the only thing that changed.",
          highlight: ["edge", "legacy", "edge-legacy"],
          packets: [{ relation: "edge-legacy", label: "GET /invoices/:id" }],
          ref: { kind: "pattern", slug: "strangler-fig", region: "legacy" },
          caption:
            "From the Strangler Fig example (a legacy monolith serving products, orders and invoices): the same role; here the monolith still serves invoices.",
        },
        {
          title: "Reply returns to the client",
          description:
            "The monolith answers and the reply passes back through the edge. The client cannot tell which system served it.",
          highlight: ["legacy", "edge", "client", "edge-legacy", "client-edge"],
          packets: [
            { relation: "edge-legacy", label: "invoice", reverse: true },
            { relation: "client-edge", label: "200 OK", reverse: true, after: 0 },
          ],
        },
        {
          title: "Migrating moves the route, then legacy retires",
          description:
            "Once the invoice data is copied to the new service, one routing change in the facade moves invoices there. When no feature routes to the monolith any more, it can be retired.",
          highlight: ["edge", "legacy", "edge-legacy"],
          ref: { kind: "pattern", slug: "strangler-fig", region: "facade" },
          caption:
            "From the Strangler Fig example (products, orders and invoices migrating one by one): in Checkout invoices are the feature still routed to legacy. The example's facade also refuses to retire the monolith while any feature still routes to it.",
        },
      ],
    },
  ],
  relatedArchitectures: [
    {
      slug: "microservices",
      why: "The structure used here: separate services that each own their data, coordinated by a saga instead of one transaction.",
    },
    {
      slug: "cqrs",
      why: "The status read side: queries go to a separate model fed by events, at the cost of eventual consistency.",
    },
    {
      slug: "event-driven",
      why: "A choreographed saga, where services react to each other's events with no orchestrator, is the alternative to the orchestrator used here.",
    },
    {
      slug: "event-sourcing",
      why: "The order service could store the saga's progress as an event log instead of a row.",
    },
  ],
  placementNote:
    "Orchestration versus choreography moves the saga logic: with choreography there is no orchestrator and each service reacts to events. A library instead of a sidecar moves retry and circuit breaking into each service. With no legacy system, the strangler facade is just a gateway.",
};
