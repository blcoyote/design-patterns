# Spec: Multi-Process Monolith architecture page

Beads issue: `blcoyote-ideal-train-wq1`

> **Implemented.** The page in `src/architectures/both/multi-process-monolith/` is the source of truth. Where it differs from this spec: the diagram uses a 1000 × 480 viewBox with the client and JobQueue below the process regions; step 3 also shows `nextId()`; step 5 ends with a final `dequeue()` that finds the queue empty; OrderRepository and Mailer carry no step badges (they would cover the incoming arrowheads); the enqueue log line is printed by the HTTP handler.

## Goal

Add an architecture page that answers "how do I build an API and a background worker from the same codebase?". The page teaches one codebase that is started as different **process types** (roles). Each role has its own **composition root**, which wires only that role's driving adapters onto a **shared application core**.

## Identity

| Field      | Value                                                                   |
| ---------- | ----------------------------------------------------------------------- |
| Folder     | `src/architectures/both/multi-process-monolith/` (copy of `_template/`) |
| `slug`     | `multi-process-monolith`                                                |
| `name`     | `Multi-Process Monolith`                                                |
| `paradigm` | `both`                                                                  |
| `order`    | `21` (after `ecs`)                                                      |

`summary`: "One codebase and one build, started as several process types (an API, a worker), each with its own composition root over the same core."

## Prose content (index.ts)

- **intent:** Build and ship one artifact, but run it in more than one role. A small entry point picks the role (from a command or an `APP_ROLE` setting) and calls that role's composition root. The root wires the role's adapters to the shared core and starts nothing else.
- **problem:** A request handler that does slow work (sending email, generating PDFs, calling partners) holds the request open and fails it when that work fails. Splitting the work into a separate worker _codebase_ duplicates the domain model, entities and validation. The two copies then drift, and a change has to be released twice in step.
- **solution:** Keep one codebase. The API role accepts the request, does the fast part and enqueues a job. The worker role consumes jobs and calls the same core. Both roles are driving adapters on the same ports (the Hexagonal view). The difference between them is only which adapters their composition root starts.
- **analogy:** A restaurant with one recipe book and one kitchen staff contract: the front counter takes orders, the back kitchen cooks them. Same book, same rules, different stations, and you can hire more cooks without hiring more cashiers.
- **whenToUse:** request work that can finish after the response; API and background jobs that share domain logic; wanting to scale or restart the worker separately without a second codebase; teams already on a monolith or modular monolith.
- **pros:** one domain model, so no drift; one build and one version, so the job format and its handler change together; each role scales and restarts on its own; a worker crash does not take the API down; the core is testable once.
- **cons:** every deploy ships and restarts both roles; during a rolling deploy, old workers may get jobs written by new API instances, so job payloads must stay backward compatible; each root must avoid starting the other role's dependencies (the API opens no consumers, the worker binds no port); the enqueue is a second write next to the business write, so without an **outbox** a crash between them loses the job.
- **realWorld:** Heroku/Procfile `web` + `worker`; Rails + Sidekiq, Django + Celery, Laravel queues; ASP.NET Core with an `IHostedService`/`BackgroundService` host from the same solution; Go binaries with `cmd/api` and `cmd/worker`; one container image deployed as two Kubernetes Deployments with different `command`s.
- **concepts:** Process type / role; Composition root (per role); Driving adapter (HTTP vs queue consumer); Shared core; Job (a message whose payload is a contract between versions); Role switch (entry point).
- **variants:**
  - _Separate binaries, shared module_: Go's `cmd/api` and `cmd/worker`, or two .NET projects referencing one class library. Two artifacts, one core.
  - _In-process worker_: background thread or hosted service inside the API process. Simpler, but the two roles can no longer scale or fail independently.
  - _Twelve-Factor process types_: the same idea stated as an ops rule.

## Cross-references

`commonlyUsedWith.designPatterns`:

| slug                   | why (gist)                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| `dependency-injection` | Each role's startup code is a Composition Root; the split is two of them.                   |
| `adapter`              | The HTTP handler and the queue consumer are both adapters onto the same use-case ports.     |
| `outbox`               | Makes "save the order and enqueue the job" atomic; the example skips it and says so.        |
| `inbox`                | The worker may receive a job twice; an inbox or idempotent handler makes reprocessing safe. |
| `retry`                | Failed jobs are retried by the worker instead of failing a user's request.                  |

`commonlyUsedWith.architectures` (declare on **both** sides, so these files change too):

| slug               | why on this page                                                              | why to add on the other page                                                         |
| ------------------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `hexagonal`        | API and worker are two driving adapters on one hexagon.                       | A second process type is just another driving adapter with its own composition root. |
| `modular-monolith` | A modular monolith often runs as several process types over the same modules. | The single deployable can still be started as more than one process type.            |
| `event-driven`     | The job queue is an asynchronous channel between the roles.                   | Producer and consumer of an event can live in one codebase as two process types.     |

## Example scenario (all four languages)

Customer `ada@example.com` places order `order-1` with two lines: `sku-1` at 1500 cents and `sku-2` at 1050 cents. The API returns `202 Accepted` and enqueues a `send-receipt` job. The worker consumes the job, sends the receipt through the mailer and marks the order `receipted`.

Money is kept in integer cents and printed as an integer, so culture-based number formatting (C#) and rounding are not an issue. Ids come from a counter (`order-1`), not timestamps.

A single-file example cannot start two OS processes. `main` stands in for two deployments: it calls `startApi()` and then `startWorker()`, which share an in-memory store and queue. A comment states that in production each process reads its role from `APP_ROLE` and the store and queue are external (Postgres, Redis, SQS), because in-memory structures are not shared across processes.

### Regions (identical ids in all four files)

| id             | contains                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------- |
| `order`        | `Order` entity (id, email, lines, `totalCents`, `status`: `placed` → `receipted`).                            |
| `ports`        | `OrderRepository`, `JobQueue` (`enqueue`, `dequeue`), `Mailer` interfaces. Core-owned.                        |
| `placeOrder`   | `PlaceOrderService`: build order, save, enqueue `{ type: "send-receipt", orderId }`. Comment: no outbox here. |
| `sendReceipt`  | `SendReceiptService`: load order, send mail, set `receipted`, save.                                           |
| `infra`        | In-memory `OrderRepository`, `JobQueue`, console `Mailer`. Comment: external in production.                   |
| `httpAdapter`  | `OrdersHttpHandler.post(body)` → calls `PlaceOrderService`, returns `{ status: 202, orderId }`.               |
| `queueAdapter` | `ReceiptJobConsumer.drain()` → dequeues jobs, dispatches `send-receipt` to `SendReceiptService`.              |
| `apiRoot`      | `startApi(infra)`: wires repo + queue → `PlaceOrderService` → `OrdersHttpHandler`. No consumer, no mailer.    |
| `workerRoot`   | `startWorker(infra)`: wires repo + mailer → `SendReceiptService` → `ReceiptJobConsumer`. No HTTP handler.     |
| `usage`        | Role switch comment + `main`: start API, POST the order, start worker, drain, print status.                   |

Layout follows CLAUDE.md: TS usage at the bottom; C# top-level statements at the top; Python imports first, usage at the bottom, no `asyncio` (TS stays synchronous); Go `package main`, usage in `func main()`.

### Expected output (identical in every language)

```
[api] POST /orders -> 202 order-1
[api] enqueued send-receipt for order-1
[worker] mail to ada@example.com: receipt for order-1, total 2550 cents
[worker] order-1 receipted
order-1 status: receipted
```

Parity traps to watch: the queue is FIFO and `drain` takes a snapshot length or loops until empty, the same way in every language. The Python store uses a `dict`. No virtual methods in C#.

## Diagram

Default `Diagram` with a custom `Visualization.tsx` that draws two dashed process outlines ("API process", "Worker process") and a "Shared core" region using `BoundedContextUnderlay`, modelled on `modular-monolith/Visualization.tsx`. Core participants sit in a region that **both** process outlines overlap or point at. The point is that the same code is loaded by both processes.

Participants (viewBox 800 × 460; positions are a starting point, tune in `/#/dev/layout`):

| id             | label              | role                      | kind        | patterns               |
| -------------- | ------------------ | ------------------------- | ----------- | ---------------------- |
| `client`       | HTTP Client        | Client                    | `client`    |                        |
| `apiRoot`      | startApi           | API composition root      | `object`    | `dependency-injection` |
| `httpAdapter`  | OrdersHttpHandler  | Driving adapter (HTTP)    | `class`     | `adapter`              |
| `placeOrder`   | PlaceOrderService  | Use case (shared core)    | `class`     |                        |
| `queue`        | JobQueue           | Job queue                 | `interface` |                        |
| `workerRoot`   | startWorker        | Worker composition root   | `object`    | `dependency-injection` |
| `queueAdapter` | ReceiptJobConsumer | Driving adapter (queue)   | `class`     | `adapter`              |
| `sendReceipt`  | SendReceiptService | Use case (shared core)    | `class`     |                        |
| `orders`       | OrderRepository    | Driven port (shared core) | `interface` | `repository`           |
| `mailer`       | Mailer             | Driven port               | `interface` |                        |

`queue` and `mailer` participants map to regions via `code` (`ports`). `repository` must then be listed in `designPatterns` as well (validate.ts requires every `participant.patterns` slug there). Add it: "The core reaches order storage only through OrderRepository, which both roles share."

Relations: `client→httpAdapter` (calls `POST /orders`), `apiRoot→httpAdapter` (creates), `httpAdapter→placeOrder` (calls), `placeOrder→orders` (calls `save`), `placeOrder→queue` (calls `enqueue`), `workerRoot→queueAdapter` (creates), `queueAdapter→queue` (calls `dequeue`), `queueAdapter→sendReceipt` (calls), `sendReceipt→orders` (calls `get`/`save`), `sendReceipt→mailer` (calls `send`). Each one is used by at least one step.

## Steps

Packets are chained with `after` in code order, with a return hop for every call that returns a value. Note values must match the run.

1. **One codebase, two process types.** Highlight everything. Describe the role switch: the same build starts as `api` or `worker`. `code: usage`.
2. **The API root wires only the API.** Highlight `apiRoot`, `httpAdapter`, `placeOrder`, `orders`, `queue`; packet on `apiRoot→httpAdapter`. Notes: `apiRoot: "no consumer"`. `code: apiRoot`.
3. **POST /orders.** client → httpAdapter → placeOrder → orders (`save`) → queue (`enqueue`), then 202 returns to the client. Notes: `orders: "order-1 placed"`, `queue: "1 job"`, `client: "202"`. `code: placeOrder`.
4. **The worker root wires only the worker.** Highlight `workerRoot`, `queueAdapter`, `sendReceipt`, `orders`, `mailer`; packet on `workerRoot→queueAdapter`. Notes: `workerRoot: "no HTTP port"`. `code: workerRoot`.
5. **The worker consumes the job.** queueAdapter → queue (`dequeue`, return job) → sendReceipt → orders (`get`, return) → mailer (`send`) → orders (`save`). Notes: `queue: "0 jobs"`, `mailer: "ada@example.com"`, `orders: "order-1 receipted"`. `code: sendReceipt`.
6. **Same core, scaled separately.** Highlight `placeOrder`, `sendReceipt`, `orders`. Text: both roles loaded the same core code; you can run 2 API instances and 5 workers from one image. No packets. `code: order`.

## Acceptance

- Page renders at `/#/architecture/multi-process-monolith`; steps and all four tabs click through in the `dev-alt` preview (port 5180) without overflow at 320/768/1280px.
- The four examples print exactly the expected output above (C# run in a scratch console project).
- `hexagonal`, `modular-monolith` and `event-driven` list this page back in `commonlyUsedWith.architectures`.
- `pnpm test`, `pnpm exec tsc -b`, `pnpm lint`, the Python and Go loops from CLAUDE.md, and the standalone TS type-check of `example.ts` all pass.
- `.claude/rules/review-checklist.md` is run before a PR.

## Out of scope

- A comparison page (e.g. "Multi-process monolith vs microservices"); file a separate issue if wanted.
- Outbox/inbox mechanics inside this example; they are linked, not reimplemented.
