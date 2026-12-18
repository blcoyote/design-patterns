import type { BlueprintDefinition } from "@/types/blueprint";

export const blueprint: BlueprintDefinition = {
  slug: "order-api",
  name: "Order API",
  order: 1,
  summary:
    "An HTTP service that takes and serves orders, built hexagonally: see which patterns usually sit where.",
  intro:
    "An HTTP service that takes and serves orders, built hexagonally: driving adapters on the left call the core, and the core talks to driven adapters on the right. Follow a request from the client through the zones and see which patterns usually sit where. Placement shifts under other structures such as layered or vertical slice.",
  viewBox: "0 0 1000 560",
  participants: [
    {
      id: "client",
      label: "Client",
      role: "Outside actor",
      description: "A browser or mobile app that sends HTTP requests to the API.",
      x: 70,
      y: 280,
      width: 100,
    },
    {
      id: "edge",
      label: "Edge",
      role: "Driving adapter",
      description:
        "The public entry point: routes, authenticates and shapes traffic per client type.",
      x: 215,
      y: 280,
      width: 110,
      patterns: ["api-gateway", "backend-for-frontend"],
    },
    {
      id: "pipeline",
      label: "Pipeline",
      role: "Driving adapter",
      description:
        "Cross-cutting steps around every request: logging, auth checks, validation, timing.",
      x: 215,
      y: 130,
      width: 110,
      patterns: ["middleware", "decorator"],
    },
    {
      id: "controller",
      label: "Controller",
      role: "Driving adapter",
      description: "Translates an HTTP request into a command or query for the application.",
      x: 360,
      y: 130,
      width: 110,
      patterns: ["command", "adapter"],
    },
    {
      id: "application",
      label: "Application",
      role: "Core",
      description:
        "Orchestrates a use case: wires dependencies, coordinates the transaction, calls the domain.",
      x: 500,
      y: 280,
      width: 130,
      patterns: ["mediator", "unit-of-work", "dependency-injection"],
    },
    {
      id: "domain",
      label: "Domain",
      role: "Core",
      description:
        "Order rules and state: money, status transitions, pricing, construction of orders.",
      x: 500,
      y: 450,
      width: 130,
      patterns: ["value-object", "state", "strategy", "factory-method", "builder"],
    },
    {
      id: "persistence",
      label: "Persistence",
      role: "Driven adapter",
      description: "Stores and reads orders: repositories, caches, read models.",
      x: 700,
      y: 130,
      width: 130,
      patterns: ["repository", "unit-of-work", "cache-aside", "projection", "object-pool"],
    },
    {
      id: "outbound",
      label: "Outbound",
      role: "Driven adapter",
      description:
        "Calls other services safely: payment and shipping behind a translating, fault-tolerant client.",
      x: 700,
      y: 280,
      width: 130,
      patterns: ["retry", "circuit-breaker", "bulkhead", "anti-corruption-layer", "adapter"],
    },
    {
      id: "async",
      label: "Async",
      role: "Driven adapter",
      description: "Publishes and consumes events reliably, decoupled from the request.",
      x: 700,
      y: 450,
      width: 130,
      patterns: ["outbox", "pub-sub", "inbox", "observer"],
    },
    {
      id: "payment",
      label: "Payment service",
      role: "Outside actor",
      description: "External service that charges the customer.",
      x: 910,
      y: 220,
      width: 120,
    },
    {
      id: "shipping",
      label: "Shipping service",
      role: "Outside actor",
      description: "External service that books delivery; also consumes order events.",
      x: 910,
      y: 340,
      width: 120,
    },
    {
      id: "broker",
      label: "Message broker",
      role: "Outside actor",
      description: "Carries order events between services.",
      x: 910,
      y: 490,
      width: 120,
    },
  ],
  relations: [
    {
      id: "client-edge",
      from: "client",
      to: "edge",
      type: "calls",
      label: "HTTP",
      description: "The client sends an HTTP request.",
    },
    {
      id: "edge-pipeline",
      from: "edge",
      to: "pipeline",
      type: "calls",
      description: "The edge forwards the request into the middleware pipeline.",
    },
    {
      id: "pipeline-controller",
      from: "pipeline",
      to: "controller",
      type: "calls",
      description: "After the cross-cutting steps, the request reaches the controller.",
    },
    {
      id: "controller-application",
      from: "controller",
      to: "application",
      type: "calls",
      description: "The controller sends a command or query to the application.",
      bend: 30,
    },
    {
      id: "application-domain",
      from: "application",
      to: "domain",
      type: "calls",
      description: "The application runs the use case on domain objects.",
    },
    {
      id: "application-persistence",
      from: "application",
      to: "persistence",
      type: "calls",
      description: "The application loads and saves orders through persistence.",
      bend: -30,
    },
    {
      id: "application-outbound",
      from: "application",
      to: "outbound",
      type: "calls",
      description: "The application calls payment and shipping through the outbound adapter.",
    },
    {
      id: "outbound-payment",
      from: "outbound",
      to: "payment",
      type: "calls",
      description: "The outbound adapter calls the payment service.",
    },
    {
      id: "outbound-shipping",
      from: "outbound",
      to: "shipping",
      type: "calls",
      description: "The outbound adapter calls the shipping service.",
    },
    {
      id: "application-async",
      from: "application",
      to: "async",
      type: "calls",
      label: "outbox row",
      description:
        "The unit of work stages an outbox row for the async adapter in the same transaction as the order.",
    },
    {
      id: "async-broker",
      from: "async",
      to: "broker",
      type: "notifies",
      label: "outbox relay",
      description: "The outbox relay publishes stored events to the broker.",
    },
    {
      id: "broker-shipping",
      from: "broker",
      to: "shipping",
      type: "notifies",
      label: "inbox consumer",
      description: "The broker delivers events to the shipping service's inbox consumer.",
      bend: -30,
    },
  ],
  flows: [
    {
      id: "place-order",
      title: "POST /orders",
      summary:
        "A client places an order: through the edge and middleware, mapped to a command, run by the core, saved with an outbox row in one transaction, answered with 201, then published asynchronously to the shipping service.",
      steps: [
        {
          title: "Request reaches the edge",
          description:
            "The client sends POST /orders. The edge (an API Gateway) matches the route and checks the caller's token before anything reaches the service.",
          highlight: ["client", "edge", "client-edge"],
          packets: [{ relation: "client-edge", label: "POST /orders" }],
          ref: { kind: "pattern", slug: "api-gateway", region: "gateway" },
          caption:
            "From the API Gateway example (profile and order lookups for users): in the Order API the same route-and-authenticate role fronts order placement.",
        },
        {
          title: "Middleware chain wraps the handler",
          description:
            "The edge forwards the request into the pipeline. Each middleware (logging, validation, timing) runs before the next one and can short-circuit the request; only then is the handler reached.",
          highlight: ["edge", "pipeline", "edge-pipeline"],
          packets: [{ relation: "edge-pipeline", label: "request" }],
          ref: { kind: "pattern", slug: "middleware", region: "pipeline" },
          caption:
            "From the Middleware example (a report endpoint with logging, auth and cache): in the Order API the chain wraps the order controller.",
        },
        {
          title: "Controller builds a PlaceOrder command",
          description:
            "The controller adapts the JSON body (a DTO) into a PlaceOrder command: an object that carries the whole request as data, in domain terms. HTTP details stop here.",
          highlight: ["pipeline", "controller", "pipeline-controller"],
          packets: [{ relation: "pipeline-controller", label: "request" }],
          ref: { kind: "pattern", slug: "command", region: "command" },
          caption:
            "From the Command example (a remote control for a light): in the Order API the command is PlaceOrder, and mapping the DTO to it is an Adapter's job.",
        },
        {
          title: "Mediator dispatches to the handler",
          description:
            "The controller sends the command to the application, which acts as a mediator: it finds the one handler for PlaceOrder and calls it, so the controller never knows the handler. Dependency injection composed the handler with its repository and unit of work at startup.",
          highlight: ["controller", "application", "controller-application"],
          packets: [{ relation: "controller-application", label: "PlaceOrder" }],
          ref: { kind: "pattern", slug: "mediator", region: "notify" },
          caption:
            "From the Mediator example (a dialog with form widgets): in the Order API the mediator routes a command to its handler.",
        },
        {
          title: "Domain builds the order",
          description:
            "The handler asks the domain to construct the Order. A factory method or builder assembles it from the command, and prices and totals are Money value objects: immutable, compared by value.",
          highlight: ["application", "domain", "application-domain"],
          packets: [{ relation: "application-domain", label: "create Order" }],
          ref: { kind: "pattern", slug: "value-object", region: "moneyCreate" },
          caption:
            "From the Value Object example (money amounts on an order): the same kind of Money value object, here used to price the new order.",
        },
        {
          title: "Pricing strategy and state change",
          description:
            "A pricing strategy chosen for the customer calculates the order total, and the order's state moves from Draft to Placed. Rules live in the domain, not in the controller.",
          highlight: ["domain", "application-domain"],
          packets: [
            { relation: "application-domain", label: "place()" },
            { relation: "application-domain", label: "Order (Placed)", reverse: true, after: 0 },
          ],
          ref: { kind: "pattern", slug: "strategy", region: "routeStrategy" },
          caption:
            "From the Strategy example (route planning): in the Order API the interchangeable algorithm is pricing. The Draft to Placed change is the State pattern.",
        },
        {
          title: "Repository saves the order in a unit of work",
          description:
            "The handler hands the Order to the repository, which registers it with the unit of work. Commit writes all tracked changes in one database transaction.",
          highlight: ["application", "persistence", "application-persistence"],
          packets: [{ relation: "application-persistence", label: "save + commit" }],
          ref: { kind: "pattern", slug: "unit-of-work", region: "commit" },
          caption:
            "From the Unit of Work example (an order, a customer and a cart tracked together): the commit step is the same idea for the new order.",
        },
        {
          title: "Outbox row written in the same transaction",
          description:
            "The OrderPlaced event is not published yet. It is stored as an outbox row in the same transaction as the order, so either both are saved or neither is.",
          highlight: ["application", "async", "application-async"],
          packets: [{ relation: "application-async", label: "OrderPlaced row" }],
          ref: { kind: "pattern", slug: "outbox", region: "placeOrder" },
          caption: "From the Outbox example (same scenario: placing an order).",
        },
        {
          title: "201 Created returns to the client",
          description:
            "With the transaction committed, the result travels back up the same path: persistence, application, controller (which maps it to a response DTO), pipeline and edge. The client does not wait for shipping.",
          highlight: [
            "persistence",
            "application",
            "controller",
            "pipeline",
            "edge",
            "client",
            "application-persistence",
            "controller-application",
            "pipeline-controller",
            "edge-pipeline",
            "client-edge",
          ],
          packets: [
            { relation: "application-persistence", label: "saved", reverse: true },
            { relation: "controller-application", label: "OrderId", reverse: true, after: 0 },
            { relation: "pipeline-controller", label: "201", reverse: true, after: 1 },
            { relation: "edge-pipeline", label: "201", reverse: true, after: 2 },
            { relation: "client-edge", label: "201 Created", reverse: true, after: 3 },
          ],
        },
        {
          title: "Outbox relay publishes to the broker",
          description:
            "Later, a relay polls unpublished outbox rows and publishes each OrderPlaced event to the message broker (publish-subscribe), then marks the row published.",
          highlight: ["async", "broker", "async-broker"],
          packets: [{ relation: "async-broker", label: "OrderPlaced" }],
          ref: { kind: "pattern", slug: "outbox", region: "relayPublish" },
          caption: "From the Outbox example (same scenario: placing an order).",
        },
        {
          title: "Shipping's inbox drops a duplicate",
          description:
            "The broker may deliver the same event twice. The shipping service records each message id in an inbox table and ignores one it has already processed, so a shipment is booked once.",
          highlight: ["broker", "shipping", "broker-shipping"],
          packets: [
            { relation: "broker-shipping", label: "OrderPlaced" },
            { relation: "broker-shipping", label: "OrderPlaced (duplicate)", after: 0 },
          ],
          ref: { kind: "pattern", slug: "inbox", region: "inboxCheck" },
          caption: "From the Inbox example (same scenario: shipping consumes OrderPlaced).",
        },
      ],
    },
  ],
  relatedArchitectures: [
    {
      slug: "hexagonal",
      why: "The structure used here: driving adapters, a core, and driven adapters behind ports.",
    },
    {
      slug: "layered",
      why: "A layered version would stack controller, service and data layers, moving several patterns between them.",
    },
    {
      slug: "vertical-slice",
      why: "A vertical-slice version would group each use case end to end, so patterns attach per slice.",
    },
  ],
  placementNote:
    "Placement shifts under other structures: patterns are tools, not fixed slots, and the same pattern can sit in a different zone under layered or vertical-slice designs.",
};
