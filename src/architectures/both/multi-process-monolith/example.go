package main

import "fmt"

// [order]
// Domain entity, part of the shared core. Both process types load this same
// type, so the API and the worker can never disagree about what an order is.
type OrderLine struct {
	Sku        string
	PriceCents int
}

type Order struct {
	ID     string
	Email  string
	Lines  []OrderLine
	Status string
}

func NewOrder(id, email string, lines []OrderLine) *Order {
	return &Order{ID: id, Email: email, Lines: lines, Status: "placed"}
}

func (o *Order) TotalCents() int {
	total := 0
	for _, line := range o.Lines {
		total += line.PriceCents
	}
	return total
}

func (o *Order) MarkReceipted() {
	o.Status = "receipted"
}

// [/order]

// [ports]
// Driven ports, owned by the core. The job payload is a contract between
// versions: an old worker may read a job written by a new API during a deploy.
type Job struct {
	Type    string
	OrderID string
}

type OrderRepository interface {
	NextID() string
	Save(order *Order)
	Get(id string) (*Order, bool)
}

type JobQueue interface {
	Enqueue(job Job)
	Dequeue() (Job, bool)
}

type Mailer interface {
	Send(to, text string)
}

// [/ports]

// [placeOrder]
// Use case run by the API role: the fast part of the request.
type PlaceOrderService struct {
	orders OrderRepository
	queue  JobQueue
}

func NewPlaceOrderService(orders OrderRepository, queue JobQueue) *PlaceOrderService {
	return &PlaceOrderService{orders: orders, queue: queue}
}

func (s *PlaceOrderService) Place(email string, lines []OrderLine) Job {
	order := NewOrder(s.orders.NextID(), email, lines)
	s.orders.Save(order)
	// Two writes, not one transaction: a crash between save and enqueue loses
	// the job. A real system writes the job to an outbox in the same transaction.
	job := Job{Type: "send-receipt", OrderID: order.ID}
	s.queue.Enqueue(job)
	return job
}

// [/placeOrder]

// [sendReceipt]
// Use case run by the worker role: the slow part, done after the response.
type SendReceiptService struct {
	orders OrderRepository
	mailer Mailer
}

func NewSendReceiptService(orders OrderRepository, mailer Mailer) *SendReceiptService {
	return &SendReceiptService{orders: orders, mailer: mailer}
}

func (s *SendReceiptService) Send(orderID string) error {
	order, ok := s.orders.Get(orderID)
	if !ok {
		return fmt.Errorf("unknown order %s", orderID)
	}
	s.mailer.Send(order.Email, fmt.Sprintf("receipt for %s, total %d cents", order.ID, order.TotalCents()))
	order.MarkReceipted()
	s.orders.Save(order)
	return nil
}

// [/sendReceipt]

// [infra]
// In-memory stand-ins. In production these are external (Postgres, Redis,
// SQS), because two processes do not share memory.
type InMemoryOrderRepository struct {
	orders     map[string]*Order
	nextNumber int // a counter, like a database sequence; never a timestamp
}

func NewInMemoryOrderRepository() *InMemoryOrderRepository {
	return &InMemoryOrderRepository{orders: map[string]*Order{}, nextNumber: 1}
}

func (r *InMemoryOrderRepository) NextID() string {
	id := fmt.Sprintf("order-%d", r.nextNumber)
	r.nextNumber++
	return id
}

func (r *InMemoryOrderRepository) Save(order *Order) {
	r.orders[order.ID] = order
}

func (r *InMemoryOrderRepository) Get(id string) (*Order, bool) {
	order, ok := r.orders[id]
	return order, ok
}

type InMemoryJobQueue struct {
	jobs []Job
}

func NewInMemoryJobQueue() *InMemoryJobQueue {
	return &InMemoryJobQueue{}
}

func (q *InMemoryJobQueue) Enqueue(job Job) {
	q.jobs = append(q.jobs, job)
}

func (q *InMemoryJobQueue) Dequeue() (Job, bool) {
	if len(q.jobs) == 0 {
		return Job{}, false
	}
	job := q.jobs[0] // FIFO: oldest job first
	q.jobs = q.jobs[1:]
	return job, true
}

// Only the worker root wires a Mailer, so it logs as the worker.
type ConsoleMailer struct{}

func (ConsoleMailer) Send(to, text string) {
	fmt.Printf("[worker] mail to %s: %s\n", to, text)
}

type Infra struct {
	Orders OrderRepository
	Queue  JobQueue
	Mailer Mailer
}

// [/infra]

// [httpAdapter]
// Driving adapter #1: turns an HTTP request into a use-case call.
type PostOrderBody struct {
	Email string
	Lines []OrderLine
}

type HttpResponse struct {
	Status  int
	OrderID string
}

type OrdersHttpHandler struct {
	placeOrder *PlaceOrderService
}

func NewOrdersHttpHandler(placeOrder *PlaceOrderService) *OrdersHttpHandler {
	return &OrdersHttpHandler{placeOrder: placeOrder}
}

func (h *OrdersHttpHandler) Post(body PostOrderBody) HttpResponse {
	job := h.placeOrder.Place(body.Email, body.Lines)
	// 202 Accepted: the order is stored, the receipt is sent later by the worker.
	fmt.Printf("[api] POST /orders -> 202 %s\n", job.OrderID)
	fmt.Printf("[api] enqueued %s for %s\n", job.Type, job.OrderID)
	return HttpResponse{Status: 202, OrderID: job.OrderID}
}

// [/httpAdapter]

// [queueAdapter]
// Driving adapter #2: turns queued jobs into use-case calls.
type ReceiptJobConsumer struct {
	queue       JobQueue
	sendReceipt *SendReceiptService
}

func NewReceiptJobConsumer(queue JobQueue, sendReceipt *SendReceiptService) *ReceiptJobConsumer {
	return &ReceiptJobConsumer{queue: queue, sendReceipt: sendReceipt}
}

func (c *ReceiptJobConsumer) Drain() {
	for job, ok := c.queue.Dequeue(); ok; job, ok = c.queue.Dequeue() {
		if job.Type == "send-receipt" {
			if err := c.sendReceipt.Send(job.OrderID); err != nil {
				panic(err) // an unknown order stops the drain, like an uncaught throw
			}
			fmt.Printf("[worker] %s receipted\n", job.OrderID)
		}
	}
}

// [/queueAdapter]

// [apiRoot]
// The API's composition root. It wires repo + queue into PlaceOrderService and
// the HTTP handler. It creates no consumer and never touches the mailer.
func StartApi(infra Infra) *OrdersHttpHandler {
	placeOrder := NewPlaceOrderService(infra.Orders, infra.Queue)
	return NewOrdersHttpHandler(placeOrder)
}

// [/apiRoot]

// [workerRoot]
// The worker's composition root. It wires repo + queue + mailer into
// SendReceiptService and the consumer. It binds no HTTP port.
func StartWorker(infra Infra) *ReceiptJobConsumer {
	sendReceipt := NewSendReceiptService(infra.Orders, infra.Mailer)
	return NewReceiptJobConsumer(infra.Queue, sendReceipt)
}

// [/workerRoot]

// [usage]
func main() {
	// In production the same build runs as two processes, and each one calls one root:
	//   switch os.Getenv("APP_ROLE") {
	//   case "api":    StartApi(externalInfra)    // then listen on a port
	//   case "worker": StartWorker(externalInfra) // then drain in a loop
	//   }
	// This single file stands in for both deployments, so one in-memory infra is
	// created here and passed to both roots.
	infra := Infra{
		Orders: NewInMemoryOrderRepository(),
		Queue:  NewInMemoryJobQueue(),
		Mailer: ConsoleMailer{},
	}

	api := StartApi(infra)
	api.Post(PostOrderBody{
		Email: "ada@example.com",
		Lines: []OrderLine{
			{Sku: "sku-1", PriceCents: 1500},
			{Sku: "sku-2", PriceCents: 1050},
		},
	})

	worker := StartWorker(infra)
	worker.Drain()

	status := "unknown"
	if order, ok := infra.Orders.Get("order-1"); ok {
		status = order.Status
	}
	fmt.Printf("order-1 status: %s\n", status)
}

// [/usage]
