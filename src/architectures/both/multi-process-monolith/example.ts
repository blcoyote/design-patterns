// [order]
// Domain entity, part of the shared core. Both process types load this same
// class, so the API and the worker can never disagree about what an order is.
interface OrderLine {
  sku: string;
  priceCents: number;
}

class Order {
  status = "placed";

  constructor(
    readonly id: string,
    readonly email: string,
    readonly lines: OrderLine[],
  ) {}

  totalCents(): number {
    let total = 0;
    for (const line of this.lines) total += line.priceCents;
    return total;
  }

  markReceipted(): void {
    this.status = "receipted";
  }
}
// [/order]

// [ports]
// Driven ports, owned by the core. The job payload is a contract between
// versions: an old worker may read a job written by a new API during a deploy.
interface Job {
  type: string;
  orderId: string;
}

interface OrderRepository {
  nextId(): string;
  save(order: Order): void;
  get(id: string): Order | undefined;
}

interface JobQueue {
  enqueue(job: Job): void;
  dequeue(): Job | undefined;
}

interface Mailer {
  send(to: string, text: string): void;
}
// [/ports]

// [placeOrder]
// Use case run by the API role: the fast part of the request.
class PlaceOrderService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly queue: JobQueue,
  ) {}

  place(email: string, lines: OrderLine[]): Job {
    const order = new Order(this.orders.nextId(), email, lines);
    this.orders.save(order);
    // Two writes, not one transaction: a crash between save and enqueue loses
    // the job. A real system writes the job to an outbox in the same transaction.
    const job: Job = { type: "send-receipt", orderId: order.id };
    this.queue.enqueue(job);
    return job;
  }
}
// [/placeOrder]

// [sendReceipt]
// Use case run by the worker role: the slow part, done after the response.
class SendReceiptService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly mailer: Mailer,
  ) {}

  send(orderId: string): void {
    const order = this.orders.get(orderId);
    if (!order) throw new Error(`unknown order ${orderId}`);
    this.mailer.send(order.email, `receipt for ${order.id}, total ${order.totalCents()} cents`);
    order.markReceipted();
    this.orders.save(order);
  }
}
// [/sendReceipt]

// [infra]
// In-memory stand-ins. In production these are external (Postgres, Redis,
// SQS), because two processes do not share memory.
class InMemoryOrderRepository implements OrderRepository {
  private readonly orders = new Map<string, Order>();
  private nextNumber = 1; // a counter, like a database sequence; never a timestamp

  nextId(): string {
    return `order-${this.nextNumber++}`;
  }

  save(order: Order): void {
    this.orders.set(order.id, order);
  }

  get(id: string): Order | undefined {
    return this.orders.get(id);
  }
}

class InMemoryJobQueue implements JobQueue {
  private readonly jobs: Job[] = [];

  enqueue(job: Job): void {
    this.jobs.push(job);
  }

  dequeue(): Job | undefined {
    return this.jobs.shift(); // FIFO: oldest job first
  }
}

// Only the worker root wires a Mailer, so it logs as the worker.
class ConsoleMailer implements Mailer {
  send(to: string, text: string): void {
    console.log(`[worker] mail to ${to}: ${text}`);
  }
}

interface Infra {
  orders: OrderRepository;
  queue: JobQueue;
  mailer: Mailer;
}
// [/infra]

// [httpAdapter]
// Driving adapter #1: turns an HTTP request into a use-case call.
interface PostOrderBody {
  email: string;
  lines: OrderLine[];
}

interface HttpResponse {
  status: number;
  orderId: string;
}

class OrdersHttpHandler {
  constructor(private readonly placeOrder: PlaceOrderService) {}

  post(body: PostOrderBody): HttpResponse {
    const job = this.placeOrder.place(body.email, body.lines);
    // 202 Accepted: the order is stored, the receipt is sent later by the worker.
    console.log(`[api] POST /orders -> 202 ${job.orderId}`);
    console.log(`[api] enqueued ${job.type} for ${job.orderId}`);
    return { status: 202, orderId: job.orderId };
  }
}
// [/httpAdapter]

// [queueAdapter]
// Driving adapter #2: turns queued jobs into use-case calls.
class ReceiptJobConsumer {
  constructor(
    private readonly queue: JobQueue,
    private readonly sendReceipt: SendReceiptService,
  ) {}

  drain(): void {
    let job = this.queue.dequeue();
    while (job !== undefined) {
      if (job.type === "send-receipt") {
        this.sendReceipt.send(job.orderId);
        console.log(`[worker] ${job.orderId} receipted`);
      }
      job = this.queue.dequeue();
    }
  }
}
// [/queueAdapter]

// [apiRoot]
// The API's composition root. It wires repo + queue into PlaceOrderService and
// the HTTP handler. It creates no consumer and never touches the mailer.
function startApi(infra: Infra): OrdersHttpHandler {
  const placeOrder = new PlaceOrderService(infra.orders, infra.queue);
  return new OrdersHttpHandler(placeOrder);
}
// [/apiRoot]

// [workerRoot]
// The worker's composition root. It wires repo + queue + mailer into
// SendReceiptService and the consumer. It binds no HTTP port.
function startWorker(infra: Infra): ReceiptJobConsumer {
  const sendReceipt = new SendReceiptService(infra.orders, infra.mailer);
  return new ReceiptJobConsumer(infra.queue, sendReceipt);
}
// [/workerRoot]

// [usage]
// In production the same build runs as two processes, and each one calls one root:
//   switch (APP_ROLE) {
//     case "api":    startApi(externalInfra);    break; // then listen on a port
//     case "worker": startWorker(externalInfra); break; // then drain in a loop
//   }
// This single file stands in for both deployments, so one in-memory infra is
// created here and passed to both roots.
const infra: Infra = {
  orders: new InMemoryOrderRepository(),
  queue: new InMemoryJobQueue(),
  mailer: new ConsoleMailer(),
};

const api = startApi(infra);
api.post({
  email: "ada@example.com",
  lines: [
    { sku: "sku-1", priceCents: 1500 },
    { sku: "sku-2", priceCents: 1050 },
  ],
});

const worker = startWorker(infra);
worker.drain();

const order = infra.orders.get("order-1");
console.log(`order-1 status: ${order ? order.status : "unknown"}`);
// [/usage]
