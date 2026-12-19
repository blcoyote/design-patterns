using System;
using System.Collections.Generic;

// [usage]
// In production the same build runs as two processes, and each one calls one root:
//   switch (APP_ROLE) {
//     case "api":    ApiRoot.Start(externalInfra);    break; // then listen on a port
//     case "worker": WorkerRoot.Start(externalInfra); break; // then drain in a loop
//   }
// This single file stands in for both deployments, so one in-memory infra is
// created here and passed to both roots.
var infra = new Infra(new InMemoryOrderRepository(), new InMemoryJobQueue(), new ConsoleMailer());

var api = ApiRoot.Start(infra);
api.Post(new PostOrderBody("ada@example.com", new List<OrderLine>
{
    new("sku-1", 1500),
    new("sku-2", 1050),
}));

var worker = WorkerRoot.Start(infra);
worker.Drain();

var order = infra.Orders.Get("order-1");
Console.WriteLine($"order-1 status: {(order is not null ? order.Status : "unknown")}");
// [/usage]

// [order]
// Domain entity, part of the shared core. Both process types load this same
// class, so the API and the worker can never disagree about what an order is.
record OrderLine(string Sku, int PriceCents);

class Order
{
    public string Status { get; private set; } = "placed";
    public string Id { get; }
    public string Email { get; }
    public IReadOnlyList<OrderLine> Lines { get; }

    public Order(string id, string email, IReadOnlyList<OrderLine> lines)
    {
        Id = id;
        Email = email;
        Lines = lines;
    }

    public int TotalCents()
    {
        var total = 0;
        foreach (var line in Lines) total += line.PriceCents;
        return total;
    }

    public void MarkReceipted()
    {
        Status = "receipted";
    }
}
// [/order]

// [ports]
// Driven ports, owned by the core. The job payload is a contract between
// versions: an old worker may read a job written by a new API during a deploy.
record Job(string Type, string OrderId);

interface IOrderRepository
{
    string NextId();
    void Save(Order order);
    Order? Get(string id);
}

interface IJobQueue
{
    void Enqueue(Job job);
    Job? Dequeue();
}

interface IMailer
{
    void Send(string to, string text);
}
// [/ports]

// [placeOrder]
// Use case run by the API role: the fast part of the request.
class PlaceOrderService
{
    private readonly IOrderRepository _orders;
    private readonly IJobQueue _queue;

    public PlaceOrderService(IOrderRepository orders, IJobQueue queue)
    {
        _orders = orders;
        _queue = queue;
    }

    public Job Place(string email, IReadOnlyList<OrderLine> lines)
    {
        var order = new Order(_orders.NextId(), email, lines);
        _orders.Save(order);
        // Two writes, not one transaction: a crash between save and enqueue loses
        // the job. A real system writes the job to an outbox in the same transaction.
        var job = new Job("send-receipt", order.Id);
        _queue.Enqueue(job);
        return job;
    }
}
// [/placeOrder]

// [sendReceipt]
// Use case run by the worker role: the slow part, done after the response.
class SendReceiptService
{
    private readonly IOrderRepository _orders;
    private readonly IMailer _mailer;

    public SendReceiptService(IOrderRepository orders, IMailer mailer)
    {
        _orders = orders;
        _mailer = mailer;
    }

    public void Send(string orderId)
    {
        var order = _orders.Get(orderId) ?? throw new InvalidOperationException($"unknown order {orderId}");
        _mailer.Send(order.Email, $"receipt for {order.Id}, total {order.TotalCents()} cents");
        order.MarkReceipted();
        _orders.Save(order);
    }
}
// [/sendReceipt]

// [infra]
// In-memory stand-ins. In production these are external (Postgres, Redis,
// SQS), because two processes do not share memory.
class InMemoryOrderRepository : IOrderRepository
{
    private readonly Dictionary<string, Order> _orders = new();
    private int _nextNumber = 1; // a counter, like a database sequence; never a timestamp

    public string NextId()
    {
        return $"order-{_nextNumber++}";
    }

    public void Save(Order order)
    {
        _orders[order.Id] = order;
    }

    public Order? Get(string id)
    {
        return _orders.TryGetValue(id, out var order) ? order : null;
    }
}

class InMemoryJobQueue : IJobQueue
{
    private readonly Queue<Job> _jobs = new();

    public void Enqueue(Job job)
    {
        _jobs.Enqueue(job);
    }

    public Job? Dequeue()
    {
        return _jobs.TryDequeue(out var job) ? job : null; // FIFO: oldest job first
    }
}

// Only the worker root wires a Mailer, so it logs as the worker.
class ConsoleMailer : IMailer
{
    public void Send(string to, string text)
    {
        Console.WriteLine($"[worker] mail to {to}: {text}");
    }
}

record Infra(IOrderRepository Orders, IJobQueue Queue, IMailer Mailer);
// [/infra]

// [httpAdapter]
// Driving adapter #1: turns an HTTP request into a use-case call.
record PostOrderBody(string Email, IReadOnlyList<OrderLine> Lines);

record HttpResponse(int Status, string OrderId);

class OrdersHttpHandler
{
    private readonly PlaceOrderService _placeOrder;

    public OrdersHttpHandler(PlaceOrderService placeOrder)
    {
        _placeOrder = placeOrder;
    }

    public HttpResponse Post(PostOrderBody body)
    {
        var job = _placeOrder.Place(body.Email, body.Lines);
        // 202 Accepted: the order is stored, the receipt is sent later by the worker.
        Console.WriteLine($"[api] POST /orders -> 202 {job.OrderId}");
        Console.WriteLine($"[api] enqueued {job.Type} for {job.OrderId}");
        return new HttpResponse(202, job.OrderId);
    }
}
// [/httpAdapter]

// [queueAdapter]
// Driving adapter #2: turns queued jobs into use-case calls.
class ReceiptJobConsumer
{
    private readonly IJobQueue _queue;
    private readonly SendReceiptService _sendReceipt;

    public ReceiptJobConsumer(IJobQueue queue, SendReceiptService sendReceipt)
    {
        _queue = queue;
        _sendReceipt = sendReceipt;
    }

    public void Drain()
    {
        var job = _queue.Dequeue();
        while (job is not null)
        {
            if (job.Type == "send-receipt")
            {
                _sendReceipt.Send(job.OrderId);
                Console.WriteLine($"[worker] {job.OrderId} receipted");
            }
            job = _queue.Dequeue();
        }
    }
}
// [/queueAdapter]

// [apiRoot]
// The API's composition root. It wires repo + queue into PlaceOrderService and
// the HTTP handler. It creates no consumer and never touches the mailer.
static class ApiRoot
{
    public static OrdersHttpHandler Start(Infra infra)
    {
        var placeOrder = new PlaceOrderService(infra.Orders, infra.Queue);
        return new OrdersHttpHandler(placeOrder);
    }
}
// [/apiRoot]

// [workerRoot]
// The worker's composition root. It wires repo + queue + mailer into
// SendReceiptService and the consumer. It binds no HTTP port.
static class WorkerRoot
{
    public static ReceiptJobConsumer Start(Infra infra)
    {
        var sendReceipt = new SendReceiptService(infra.Orders, infra.Mailer);
        return new ReceiptJobConsumer(infra.Queue, sendReceipt);
    }
}
// [/workerRoot]
