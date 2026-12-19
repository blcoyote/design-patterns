from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from typing import Protocol


# [order]
# Domain entity, part of the shared core. Both process types load this same
# class, so the API and the worker can never disagree about what an order is.
@dataclass(frozen=True)
class OrderLine:
    sku: str
    price_cents: int


class Order:
    def __init__(self, id: str, email: str, lines: list[OrderLine]) -> None:
        self.id = id
        self.email = email
        self.lines = lines
        self.status = "placed"

    def total_cents(self) -> int:
        total = 0
        for line in self.lines:
            total += line.price_cents
        return total

    def mark_receipted(self) -> None:
        self.status = "receipted"
# [/order]


# [ports]
# Driven ports, owned by the core. The job payload is a contract between
# versions: an old worker may read a job written by a new API during a deploy.
@dataclass(frozen=True)
class Job:
    type: str
    order_id: str


class OrderRepository(Protocol):
    def next_id(self) -> str: ...

    def save(self, order: Order) -> None: ...

    def get(self, id: str) -> Order | None: ...


class JobQueue(Protocol):
    def enqueue(self, job: Job) -> None: ...

    def dequeue(self) -> Job | None: ...


class Mailer(Protocol):
    def send(self, to: str, text: str) -> None: ...
# [/ports]


# [placeOrder]
# Use case run by the API role: the fast part of the request.
class PlaceOrderService:
    def __init__(self, orders: OrderRepository, queue: JobQueue) -> None:
        self._orders = orders
        self._queue = queue

    def place(self, email: str, lines: list[OrderLine]) -> Job:
        order = Order(self._orders.next_id(), email, lines)
        self._orders.save(order)
        # Two writes, not one transaction: a crash between save and enqueue loses
        # the job. A real system writes the job to an outbox in the same transaction.
        job = Job("send-receipt", order.id)
        self._queue.enqueue(job)
        return job
# [/placeOrder]


# [sendReceipt]
# Use case run by the worker role: the slow part, done after the response.
class SendReceiptService:
    def __init__(self, orders: OrderRepository, mailer: Mailer) -> None:
        self._orders = orders
        self._mailer = mailer

    def send(self, order_id: str) -> None:
        order = self._orders.get(order_id)
        if order is None:
            raise LookupError(f"unknown order {order_id}")
        self._mailer.send(order.email, f"receipt for {order.id}, total {order.total_cents()} cents")
        order.mark_receipted()
        self._orders.save(order)
# [/sendReceipt]


# [infra]
# In-memory stand-ins. In production these are external (Postgres, Redis,
# SQS), because two processes do not share memory.
class InMemoryOrderRepository:
    def __init__(self) -> None:
        self._orders: dict[str, Order] = {}
        self._next_number = 1  # a counter, like a database sequence; never a timestamp

    def next_id(self) -> str:
        id = f"order-{self._next_number}"
        self._next_number += 1
        return id

    def save(self, order: Order) -> None:
        self._orders[order.id] = order

    def get(self, id: str) -> Order | None:
        return self._orders.get(id)


class InMemoryJobQueue:
    def __init__(self) -> None:
        self._jobs: deque[Job] = deque()

    def enqueue(self, job: Job) -> None:
        self._jobs.append(job)

    def dequeue(self) -> Job | None:
        return self._jobs.popleft() if self._jobs else None  # FIFO: oldest job first


# Only the worker root wires a Mailer, so it logs as the worker.
class ConsoleMailer:
    def send(self, to: str, text: str) -> None:
        print(f"[worker] mail to {to}: {text}")


@dataclass(frozen=True)
class Infra:
    orders: OrderRepository
    queue: JobQueue
    mailer: Mailer
# [/infra]


# [httpAdapter]
# Driving adapter #1: turns an HTTP request into a use-case call.
@dataclass(frozen=True)
class PostOrderBody:
    email: str
    lines: list[OrderLine]


@dataclass(frozen=True)
class HttpResponse:
    status: int
    order_id: str


class OrdersHttpHandler:
    def __init__(self, place_order: PlaceOrderService) -> None:
        self._place_order = place_order

    def post(self, body: PostOrderBody) -> HttpResponse:
        job = self._place_order.place(body.email, body.lines)
        # 202 Accepted: the order is stored, the receipt is sent later by the worker.
        print(f"[api] POST /orders -> 202 {job.order_id}")
        print(f"[api] enqueued {job.type} for {job.order_id}")
        return HttpResponse(202, job.order_id)
# [/httpAdapter]


# [queueAdapter]
# Driving adapter #2: turns queued jobs into use-case calls.
class ReceiptJobConsumer:
    def __init__(self, queue: JobQueue, send_receipt: SendReceiptService) -> None:
        self._queue = queue
        self._send_receipt = send_receipt

    def drain(self) -> None:
        job = self._queue.dequeue()
        while job is not None:
            if job.type == "send-receipt":
                self._send_receipt.send(job.order_id)
                print(f"[worker] {job.order_id} receipted")
            job = self._queue.dequeue()
# [/queueAdapter]


# [apiRoot]
# The API's composition root. It wires repo + queue into PlaceOrderService and
# the HTTP handler. It creates no consumer and never touches the mailer.
def start_api(infra: Infra) -> OrdersHttpHandler:
    place_order = PlaceOrderService(infra.orders, infra.queue)
    return OrdersHttpHandler(place_order)
# [/apiRoot]


# [workerRoot]
# The worker's composition root. It wires repo + queue + mailer into
# SendReceiptService and the consumer. It binds no HTTP port.
def start_worker(infra: Infra) -> ReceiptJobConsumer:
    send_receipt = SendReceiptService(infra.orders, infra.mailer)
    return ReceiptJobConsumer(infra.queue, send_receipt)
# [/workerRoot]


# [usage]
# In production the same build runs as two processes, and each one calls one root:
#   match APP_ROLE:
#       case "api":    start_api(external_infra)     # then listen on a port
#       case "worker": start_worker(external_infra)  # then drain in a loop
# This single file stands in for both deployments, so one in-memory infra is
# created here and passed to both roots.
infra = Infra(
    orders=InMemoryOrderRepository(),
    queue=InMemoryJobQueue(),
    mailer=ConsoleMailer(),
)

api = start_api(infra)
api.post(
    PostOrderBody(
        email="ada@example.com",
        lines=[OrderLine("sku-1", 1500), OrderLine("sku-2", 1050)],
    )
)

worker = start_worker(infra)
worker.drain()

order = infra.orders.get("order-1")
print(f"order-1 status: {order.status if order else 'unknown'}")
# [/usage]
