import type { ArchitectureDefinition } from "@/types/architecture";
import tsExample from "./example.ts?raw";
import csExample from "./example.cs?raw";
import pyExample from "./example.py?raw";
import goExample from "./example.go?raw";
import { MultiProcessMonolithVisualization } from "./Visualization";

export const architecture: ArchitectureDefinition = {
  slug: "multi-process-monolith",
  name: "Multi-Process Monolith",
  paradigm: "both",
  order: 21,
  summary:
    "One codebase and one build, started as several process types (an API, a worker), each with its own composition root over the same core.",
  intent:
    "Build and ship one artifact, but run it in more than one role. A small entry point picks the role (from a command or an APP_ROLE setting) and calls that role's composition root. The root wires the role's adapters to the shared core and starts nothing else.",
  problem:
    "A request handler that does slow work (sending email, generating PDFs, calling partners) holds the request open and fails it when that work fails. Splitting the work into a separate worker codebase duplicates the domain model, entities and validation. The two copies then drift, and a change has to be released twice in step.",
  solution:
    "Keep one codebase. The API role accepts the request, does the fast part and enqueues a job. The worker role consumes jobs and calls the same core. Both roles are driving adapters on the same ports, as in the Hexagonal view: here OrdersHttpHandler and ReceiptJobConsumer, over the shared Order, OrderRepository and use cases. The difference between the roles is only which adapters their composition root (startApi or startWorker) wires up.",
  analogy:
    "A restaurant with one recipe book and one kitchen staff contract: the front counter takes orders, the back kitchen cooks them. Same book, same rules, different stations, and you can hire more cooks without hiring more cashiers.",
  whenToUse: [
    "Part of a request's work can finish after the response, such as sending a receipt.",
    "An API and its background jobs share domain logic: the same entities, rules and repositories.",
    "You want to scale or restart the worker separately from the API without keeping a second codebase.",
    "The team already runs a monolith or a modular monolith and wants background work without splitting it into services.",
  ],
  pros: [
    "One domain model, so the API and the worker cannot drift apart on what an order is.",
    "One build and one version, so the job format and the code that handles it change together.",
    "Each role scales and restarts on its own: you can run two API instances and five workers from the same image.",
    "A worker crash does not take the API down, and a slow job never holds a request open.",
    "The core is written and tested once, whichever role runs it.",
  ],
  cons: [
    "Every deploy ships, and usually restarts, both roles, even when only one of them changed.",
    "During a rolling deploy an old worker may get a job written by a new API instance, so job payloads must stay backward compatible.",
    "Each composition root must avoid starting the other role's dependencies: the API opens no consumer, the worker binds no port. Nothing but the roots keeps them apart.",
    "The enqueue is a second write next to the business write. Without an outbox, a crash between the two keeps the order but loses its job, as it would in this example's PlaceOrderService.",
  ],
  realWorld: [
    "Heroku's Procfile declares process types such as web and worker, each a different command run from the same build.",
    "Rails with Sidekiq, Django with Celery and Laravel's queue workers: the worker is the same application started with a different command.",
    "ASP.NET Core: a worker host built on BackgroundService, in a project that references the same class library as the web API (or hosted inside the API process, the in-process variant).",
    "Go projects with cmd/api and cmd/worker: two main packages, two binaries, one internal core.",
    "One container image deployed as two Kubernetes Deployments that differ only in their command or an APP_ROLE environment variable.",
  ],
  concepts: [
    {
      term: "Process type / role",
      description:
        "A way of starting the same build, here api or worker. Each role runs as its own process (or many of them), with its own scaling and restarts.",
    },
    {
      term: "Composition root (per role)",
      description:
        "The one place where a role's object graph is built. startApi wires PlaceOrderService and OrdersHttpHandler; startWorker wires SendReceiptService and ReceiptJobConsumer. Neither creates the other's adapters.",
    },
    {
      term: "Driving adapter",
      description:
        "Code that turns something from outside into a use-case call. OrdersHttpHandler turns an HTTP request into PlaceOrderService.place; ReceiptJobConsumer turns a queued job into SendReceiptService.send.",
    },
    {
      term: "Shared core",
      description:
        "The Order entity, the ports (OrderRepository, JobQueue, Mailer) and both use cases. Both roles load the same code, so they agree on every rule.",
    },
    {
      term: "Job",
      description:
        'A message such as { type: "send-receipt", orderId: "order-1" } that the API enqueues and the worker consumes. Its payload is a contract between versions, because old workers may read jobs written by a newer API during a deploy.',
    },
    {
      term: "Role switch (entry point)",
      description:
        "The few lines that read the role (a command-line argument or APP_ROLE) and call one composition root. In this single-file example it is a comment, and main calls both roots in turn.",
    },
  ],
  variants: [
    {
      name: "Separate binaries, shared module",
      description:
        "Go's cmd/api and cmd/worker, or two .NET projects that reference one class library. Two artifacts are built, but they share one core and one version.",
    },
    {
      name: "In-process worker",
      description:
        "A background thread or hosted service inside the API process consumes the jobs. It is simpler to run, but the two roles can no longer scale, restart or fail independently.",
    },
    {
      name: "Twelve-Factor process types",
      description:
        "The Twelve-Factor App states the same idea as an operations rule: scale out by running more processes of each type (web, worker) from one codebase and one build.",
    },
  ],

  commonlyUsedWith: {
    designPatterns: [
      {
        slug: "dependency-injection",
        why: "startApi and startWorker are each a Composition Root: they build the role's object graph and hand every service its repository, queue or mailer through the constructor. Splitting into process types is having two such roots over one set of classes.",
      },
      {
        slug: "adapter",
        why: "OrdersHttpHandler and ReceiptJobConsumer are both adapters onto the same core: one translates an HTTP body into PlaceOrderService.place, the other translates a queued send-receipt job into SendReceiptService.send.",
      },
      {
        slug: "outbox",
        why: "PlaceOrderService saves the order and then enqueues the job as two separate writes, and a comment in the code says so. An outbox would write the job into the same transaction as the order and let a relay enqueue it, so a crash in between can no longer lose the job.",
      },
      {
        slug: "inbox",
        why: "Real queues deliver at least once, so a worker may receive the same send-receipt job twice and send two receipts. This example's in-memory queue never redelivers and has no guard. An inbox, or a handler that skips orders already receipted, stops a redelivered job from running twice once its first run was recorded. Neither covers a crash after the mail is sent but before the status is saved: only a mail provider that accepts a stable idempotency key, such as the order id, prevents that second receipt.",
      },
      {
        slug: "retry",
        why: "Because the receipt is sent by the worker, a failing mail server fails a job, not the user's request, and the worker can retry it later. This example has no retry: if SendReceiptService fails on an unknown order, drain does not handle the failure and stops.",
      },
      {
        slug: "repository",
        why: "The core reaches order storage only through OrderRepository, which both roles share: PlaceOrderService saves through it in the API, and SendReceiptService loads and saves through it in the worker.",
      },
    ],
    architectures: [
      {
        slug: "hexagonal",
        why: "The API and the worker are two driving adapters on one hexagon. OrdersHttpHandler and ReceiptJobConsumer call into the same core, which reaches storage, the queue and mail only through ports it owns; each role's composition root decides which adapters are plugged in.",
      },
      {
        slug: "modular-monolith",
        why: "A modular monolith often runs as several process types over the same modules: one deployable, started once as the web API and again as a worker. This example has a single module; the Modular Monolith page shows how to split the core into modules with their own APIs and data.",
      },
      {
        slug: "event-driven",
        why: "The job queue is an asynchronous channel between the roles: the API enqueues and returns, and the worker reacts later. Unlike the Event-Driven page's EventBroker, this JobQueue has no topics and one kind of consumer, and a job is a command for the worker (send a receipt), not a fact other consumers may react to.",
      },
    ],
  },

  // Diagram (viewBox 1000 × 480, x/y are box centres). API process on the left, worker
  // process on the right, shared core between them; client and queue below, outside them.
  viewBox: "0 0 1000 480",
  participants: [
    {
      id: "client",
      label: "HTTP Client",
      role: "Client",
      kind: "client",
      x: 110,
      y: 410,
      description:
        "Stands in for a caller of the API. In the usage code it posts ada@example.com's order with two lines (1500 and 1050 cents) to the handler and gets a 202 Accepted back.",
      code: "usage",
    },
    {
      id: "apiRoot",
      label: "startApi",
      role: "API composition root",
      kind: "object",
      x: 110,
      y: 80,
      width: 160,
      description:
        "The API role's composition root. It creates PlaceOrderService with the repository and the queue, wraps it in an OrdersHttpHandler and returns the handler. It creates no consumer and never touches the mailer.",
      patterns: ["dependency-injection"],
    },
    {
      id: "httpAdapter",
      label: "OrdersHttpHandler",
      role: "Driving adapter (HTTP)",
      kind: "class",
      x: 110,
      y: 270,
      width: 160,
      description:
        "Turns an HTTP request into a use-case call. post calls PlaceOrderService.place, logs the 202 and the enqueued job, and returns status 202 with the order id: the order is stored, the receipt comes later.",
      patterns: ["adapter"],
    },
    {
      id: "placeOrder",
      label: "PlaceOrderService",
      role: "Use case (shared core)",
      kind: "class",
      x: 400,
      y: 270,
      width: 160,
      description:
        "The fast part of the request, run by the API role. place asks the repository for the next id, builds the Order, saves it, enqueues a send-receipt job and returns the job. Save and enqueue are two writes, not one transaction.",
    },
    {
      id: "queue",
      label: "JobQueue",
      role: "Job queue",
      kind: "interface",
      x: 500,
      y: 416,
      description:
        "The port between the roles: enqueue adds a job, dequeue takes the oldest one, or returns nothing when the queue is empty. Here an in-memory first-in-first-out list; in production an external broker, because two processes do not share memory.",
      code: "ports",
    },
    {
      id: "workerRoot",
      label: "startWorker",
      role: "Worker composition root",
      kind: "object",
      x: 890,
      y: 80,
      width: 160,
      description:
        "The worker role's composition root. It creates SendReceiptService with the repository and the mailer, and a ReceiptJobConsumer with the queue and that service, and returns the consumer. It binds no HTTP port and creates no handler.",
      patterns: ["dependency-injection"],
    },
    {
      id: "queueAdapter",
      label: "ReceiptJobConsumer",
      role: "Driving adapter (queue)",
      kind: "class",
      x: 890,
      y: 270,
      width: 160,
      description:
        "Turns queued jobs into use-case calls. drain dequeues until the queue is empty, passes each send-receipt job's order id to SendReceiptService.send and logs that the order was receipted.",
      patterns: ["adapter"],
    },
    {
      id: "sendReceipt",
      label: "SendReceiptService",
      role: "Use case (shared core)",
      kind: "class",
      x: 600,
      y: 270,
      width: 160,
      description:
        "The slow part, run by the worker role after the response. send loads the order (and fails on an unknown id), mails the receipt with the total, marks the order receipted and saves it.",
    },
    {
      id: "orders",
      label: "OrderRepository",
      role: "Driven port (shared core)",
      kind: "interface",
      x: 400,
      y: 80,
      width: 160,
      description:
        "Order storage as the core sees it: nextId, save and get. Both use cases depend on this one port. Here it is in memory with an id counter (order-1, order-2, …); in production it is a database both processes connect to.",
      code: "ports",
      patterns: ["repository"],
    },
    {
      id: "mailer",
      label: "Mailer",
      role: "Driven port",
      kind: "interface",
      x: 600,
      y: 80,
      description:
        "The port the worker sends mail through. The console mailer here prints the mail line with a [worker] prefix, because only the worker root uses a mailer.",
      code: "ports",
    },
  ],
  relations: [
    {
      id: "post",
      from: "client",
      to: "httpAdapter",
      type: "calls",
      label: "POST /orders",
      description:
        "The usage code calls post with the order's email and lines, as an HTTP request would.",
      code: "usage",
    },
    {
      id: "createHandler",
      from: "apiRoot",
      to: "httpAdapter",
      type: "creates",
      description:
        "startApi creates the OrdersHttpHandler around a new PlaceOrderService and returns it. This is the only driving adapter the API role has.",
      code: "apiRoot",
    },
    {
      id: "place",
      from: "httpAdapter",
      to: "placeOrder",
      type: "calls",
      label: "place()",
      description: "post calls place with the email and lines, and gets the enqueued job back.",
      code: "httpAdapter",
    },
    {
      id: "saveNew",
      from: "placeOrder",
      to: "orders",
      type: "calls",
      bend: -30,
      label: "nextId() / save()",
      description: "place asks the repository for the next id, then saves the new order.",
      code: "placeOrder",
    },
    {
      id: "enqueue",
      from: "placeOrder",
      to: "queue",
      type: "calls",
      label: "enqueue()",
      description:
        'After the save, place enqueues { type: "send-receipt", orderId } as a second, separate write.',
      code: "placeOrder",
    },
    {
      id: "createConsumer",
      from: "workerRoot",
      to: "queueAdapter",
      type: "creates",
      description:
        "startWorker creates the ReceiptJobConsumer with the queue and a new SendReceiptService, and returns it. This is the only driving adapter the worker role has.",
      code: "workerRoot",
    },
    {
      id: "dequeue",
      from: "queueAdapter",
      to: "queue",
      type: "calls",
      bend: -20,
      label: "dequeue()",
      description: "drain takes the oldest job, and stops when dequeue returns nothing.",
      code: "queueAdapter",
    },
    {
      id: "send",
      from: "queueAdapter",
      to: "sendReceipt",
      type: "calls",
      label: "send()",
      description: "For a send-receipt job, drain calls send with the job's order id.",
      code: "queueAdapter",
    },
    {
      id: "loadSave",
      from: "sendReceipt",
      to: "orders",
      type: "calls",
      bend: 15,
      label: "get() / save()",
      description: "send loads the order by id, and saves it again once it is marked receipted.",
      code: "sendReceipt",
    },
    {
      id: "mail",
      from: "sendReceipt",
      to: "mailer",
      type: "calls",
      bend: 20,
      label: "send()",
      description:
        "send mails the receipt, with the order id and total in cents, to the order's email.",
      code: "sendReceipt",
    },
  ],

  steps: [
    {
      title: "One codebase, two process types",
      description:
        "Every box here is in one codebase and one build. In production the same artifact is started twice: as the api role, which calls startApi and listens on a port, and as the worker role, which calls startWorker and drains the queue in a loop. A role switch on APP_ROLE picks the root. This single file cannot start two processes, so its usage code creates one in-memory infra and calls both roots in turn.",
      highlight: [
        "client",
        "apiRoot",
        "httpAdapter",
        "placeOrder",
        "queue",
        "workerRoot",
        "queueAdapter",
        "sendReceipt",
        "orders",
        "mailer",
      ],
      code: "usage",
    },
    {
      title: "The API root wires only the API",
      description:
        "startApi creates PlaceOrderService with the repository and the queue, and wraps it in an OrdersHttpHandler, which it returns. It creates no consumer and never touches the mailer, so the API process's object graph holds only what requests need. The worker's classes are still part of the build; this root just never creates them.",
      highlight: ["apiRoot", "createHandler", "httpAdapter", "placeOrder", "orders", "queue"],
      packets: [{ relation: "createHandler" }],
      notes: { apiRoot: "no consumer" },
      code: "apiRoot",
    },
    {
      title: "POST /orders",
      description:
        "The handler's post calls place. place asks the repository for the next id (order-1), saves the order, enqueues a send-receipt job and returns the job. There is no outbox, so save and enqueue are two separate writes. The handler then logs the 202 and the enqueued job and returns 202 Accepted: the receipt is not sent yet.",
      highlight: [
        "client",
        "post",
        "httpAdapter",
        "place",
        "placeOrder",
        "saveNew",
        "orders",
        "enqueue",
        "queue",
      ],
      packets: [
        { relation: "post", label: "POST /orders" }, // 0
        { relation: "place", label: "place()", after: 0 },
        { relation: "saveNew", label: "nextId()", after: 1 },
        { relation: "saveNew", label: "order-1", reverse: true, after: 2 },
        { relation: "saveNew", label: "save(order-1)", after: 3 },
        { relation: "enqueue", label: "send-receipt", after: 4 },
        { relation: "place", label: "job", reverse: true, after: 5 },
        { relation: "post", label: "202", reverse: true, after: 6 },
      ],
      notes: { queue: "1 job", client: "202" },
      code: "placeOrder",
    },
    {
      title: "The worker root wires only the worker",
      description:
        "startWorker creates SendReceiptService with the repository and the mailer, and a ReceiptJobConsumer with the queue and that service, and returns the consumer. It binds no HTTP port and creates no OrdersHttpHandler.",
      highlight: [
        "workerRoot",
        "createConsumer",
        "queueAdapter",
        "sendReceipt",
        "orders",
        "mailer",
        "queue",
      ],
      packets: [{ relation: "createConsumer" }],
      notes: { workerRoot: "no HTTP port" },
      code: "workerRoot",
    },
    {
      title: "The worker consumes the job",
      description:
        "drain dequeues the send-receipt job and calls send(order-1). send loads the order, mails the receipt to ada@example.com (total 2550 cents), marks the order receipted and saves it. drain logs that order-1 was receipted, and its next dequeue finds the queue empty, so it returns.",
      highlight: [
        "queueAdapter",
        "dequeue",
        "queue",
        "send",
        "sendReceipt",
        "loadSave",
        "orders",
        "mail",
        "mailer",
      ],
      packets: [
        { relation: "dequeue", label: "dequeue()" }, // 0
        { relation: "dequeue", label: "send-receipt", reverse: true, after: 0 },
        { relation: "send", label: "send(order-1)", after: 1 },
        { relation: "loadSave", label: "get(order-1)", after: 2 },
        { relation: "loadSave", label: "order", reverse: true, after: 3 },
        { relation: "mail", label: "receipt", after: 4 },
        { relation: "loadSave", label: "save(order-1)", after: 5 },
        { relation: "dequeue", label: "dequeue()", after: 6 },
        { relation: "dequeue", label: "empty", reverse: true, after: 7 },
      ],
      notes: { queue: "0 jobs" },
      code: "sendReceipt",
    },
    {
      title: "Same core, scaled separately",
      description:
        "Both roles use the same Order class, OrderRepository port and use cases, so they agree on the rules: what an order is and what receipted means. Sharing classes does not share state, though. The roles agree on order-1's state only because both read and write it through the repository: the worker saved it as receipted, and the usage code reads it back from there. In production, where the roles run as separate processes over an external database, you can run two API instances and five workers from one image and restart the workers without touching the API.",
      highlight: ["placeOrder", "sendReceipt", "orders"],
      code: "order",
    },
  ],

  code: tsExample,
  csharp: csExample,
  python: pyExample,
  go: goExample,
  Visualization: MultiProcessMonolithVisualization,
};
