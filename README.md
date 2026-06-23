# Scheduled Tasks Concurrency Demo (no auth, no JWT, no HRIS dependency)

A standalone project for ONE purpose: visually proving that scheduled
tasks process concurrently, with a real slot limit and real queueing
behaviour you can watch happen live. Built in HRIS code style
(controller / service / model / schema / router) but with zero
dependency on the HRIS auth system.

---

## 1. Local demo — `npm run dev`

### Prerequisites
- Node.js 18+
- Docker

### Setup

```bash
docker-compose up -d        # starts Redis + MongoDB + Bull Board UI
npm install
cp .env.example .env        # defaults already match docker-compose.yaml
npm run dev                 # runs the API and the worker as two processes
```

You'll see two colored log streams (API in blue, WORKER in green):

```
[WORKER] ════════════════════════════════════════════════════
[WORKER] [PayrollWorker] READY — concurrency: 5 slots
[WORKER] [PayrollWorker] each job artificially takes 6000ms
[WORKER] ════════════════════════════════════════════════════
[API]    Server listening at http://localhost:4000
[API]    API ready — no auth required...
```

The **6000ms artificial delay** and **5 slots** are intentional — both
are tunable in `.env` (`JOB_SIMULATED_DURATION_MS`,
`PAYROLL_WORKER_CONCURRENCY`) and exist specifically so the
queueing/concurrency behaviour is slow enough to actually watch.

---

## 2. The Postman demo — exactly how to see concurrency live

Import `postman_collection.json` directly into Postman (Import → File).
It already contains every request below, pre-built.

### Step 1 — confirm it's running
**GET** `http://localhost:4000/health`

### Step 2 — the main demo: fire 15 jobs in ONE request

**POST** `http://localhost:4000/api/scheduled-tasks/demo/burst`
```json
{ "count": 15 }
```

Postman returns `202` almost instantly — proving the trigger only
queues jobs and returns immediately, it does **not** wait for them to
finish.

### Step 3 — watch the WORKER terminal (this is where you "see" it)

With `PAYROLL_WORKER_CONCURRENCY=5` (the `.env` default), you'll see
exactly this pattern:

```
[WORKER] → STARTED  Job #1   (queue job id: burst-job-1-...)
[WORKER] → STARTED  Job #2   (queue job id: burst-job-2-...)
[WORKER] → STARTED  Job #3   (queue job id: burst-job-3-...)
[WORKER] → STARTED  Job #4   (queue job id: burst-job-4-...)
[WORKER] → STARTED  Job #5   (queue job id: burst-job-5-...)

        ... 6 second pause — jobs 6-15 are sitting in Redis,
            waiting because all 5 slots are full ...

[WORKER] ✔ FINISHED Job #1
[WORKER] ✔ FINISHED Job #2
[WORKER] ✔ FINISHED Job #3
[WORKER] ✔ FINISHED Job #4
[WORKER] ✔ FINISHED Job #5
[WORKER] → STARTED  Job #6   <- slots freed, instantly taken
[WORKER] → STARTED  Job #7
[WORKER] → STARTED  Job #8
[WORKER] → STARTED  Job #9
[WORKER] → STARTED  Job #10
```

This is the literal, visible proof of the 5-slot concurrency limit
from our conversation — 5 run together, the rest queue, then the next
5 take over the instant slots free.

### Step 4 — watch it in Postman too (no terminal needed)

**GET** `http://localhost:4000/api/scheduled-tasks`

Run this repeatedly (hit Send every second or two) while the burst is
processing. The `summary` block changes live:

```json
{
  "summary": { "total": 15, "queued": 10, "active": 5, "completed": 0, "failed": 0 },
  "tasks": [ ... ]
}
```

A few seconds later:
```json
{
  "summary": { "total": 15, "queued": 5, "active": 5, "completed": 5, "failed": 0 },
  "tasks": [ ... ]
}
```

### Step 5 — visual queue inspector (optional, no Postman needed at all)

Open **http://localhost:3500** (Bull Board, started by docker-compose).
You'll see the `payroll-runs` queue with live waiting/active/completed
counts and can click into individual jobs.

### Step 6 — reset and try a bigger burst

**DELETE** `http://localhost:4000/api/scheduled-tasks/demo/reset`

Then try `{ "count": 50 }` or `{ "count": 100 }` on the burst endpoint
to see the same pattern at a larger scale — still capped at 5
simultaneous, just with a longer queue.

### Changing the concurrency number live

1. Stop the worker (Ctrl+C if running separately, or stop the whole
   `npm run dev` process).
2. Edit `.env`: `PAYROLL_WORKER_CONCURRENCY=10`
3. Restart. Re-run the same burst of 15 jobs.
4. Now you'll see **10** "STARTED" lines at once instead of 5 — proving
   the slot count is exactly what's configured, nothing more.

---

## 3. Kubernetes + KEDA — watch pods scale automatically

This is the horizontal-scaling half of the demo: instead of raising
`concurrency` on one process, KEDA adds **more worker pods**
automatically when the Redis queue backs up.

### Prerequisites
- A Kubernetes cluster (minikube / Docker Desktop Kubernetes / kind)
- `kubectl`, Helm, Docker

### Setup

```bash
# Install KEDA (one-time)
helm repo add kedacore https://kedacore.github.io/charts
helm repo update
helm install keda kedacore/keda --namespace keda --create-namespace

# Build the image (for minikube: eval $(minikube docker-env) first)
docker build -t concurrency-demo:latest .

kubectl apply -f k8s/00-namespace.yaml

kubectl create secret generic demo-env-secrets \
  --from-env-file=.env \
  -n concurrency-demo

kubectl apply -f k8s/02-redis.yaml
kubectl apply -f k8s/03-mongodb.yaml
kubectl apply -f k8s/04-api-deployment.yaml
kubectl apply -f k8s/05-payroll-worker-deployment.yaml

# This is what makes pods scale automatically — apply last
kubectl apply -f k8s/06-keda-payroll-scaler.yaml
```

### Watch it scale

**Terminal 1** — port-forward the API:
```bash
kubectl port-forward -n concurrency-demo svc/demo-api 4000:4000
```

**Terminal 2** — watch pod count live:
```bash
kubectl get pods -n concurrency-demo -l app=payroll-worker --watch
```

**Postman** — fire a big burst against the port-forwarded API:
```
POST http://localhost:4000/api/scheduled-tasks/demo/burst
{ "count": 50 }
```

In Terminal 2, within seconds you'll see something like:
```
NAME                              READY   STATUS              RESTARTS
payroll-worker-7d8f9c-x1a2b      1/1     Running             0
payroll-worker-7d8f9c-y3c4d      0/1     ContainerCreating    0   <- KEDA adding this
payroll-worker-7d8f9c-z5e6f      0/1     ContainerCreating    0   <- and this
```

Then once the queue drains and `cooldownPeriod` (30s) passes, pods
scale back down to 1 automatically.

```bash
# Inspect KEDA's current scaling decision at any time
kubectl get scaledobject -n concurrency-demo
kubectl describe scaledobject payroll-worker-scaler -n concurrency-demo
```

---

## Folder structure

```
src/
├── app.ts                  API entry point only (no worker — see worker.ts)
├── worker.ts                standalone worker entry point (used by k8s + npm run dev:worker)
├── logger.ts
├── db/connect.ts
├── jobs/
│   ├── redis.ts             shared Redis connection options
│   ├── queues.ts            Queue() definition — producer side
│   └── workers/
│       └── payroll.worker.ts   consumer — the 5-slot worker with artificial delay
├── model/
│   └── scheduledTask.model.ts   tracks every job's status in MongoDB
├── schema/
│   └── scheduledTask.schema.ts  yup validation
├── service/
│   └── scheduledTask.service.ts
├── controller/
│   └── scheduledTask.controller.ts   includes the /demo/burst endpoint
├── router/
│   ├── scheduledTask.router.ts
│   ├── helthcheck.route.ts
│   └── index.ts
└── middleware/
    ├── validateRequest.ts    (no auth middleware exists in this project)
    └── index.ts

k8s/                          Kubernetes + KEDA manifests
docker-compose.yaml           local Redis + MongoDB + Bull Board
Dockerfile                    image used by k8s manifests
postman_collection.json       import directly into Postman
```

## No HRIS / JWT dependency

This project has zero auth code — every route is open. That's
intentional: the goal is purely to demonstrate queue + concurrency +
scaling mechanics without any setup friction. When you're satisfied
the concept works, the same `jobs/`, `model/scheduledTask.model.ts`,
`schema/`, `service/scheduledTask.service.ts`, `controller/`, and
`router/` files can be copied into the real HRIS and wrapped with its
existing `checkAuthAccess` middleware — nothing about the queue logic
itself needs to change.
