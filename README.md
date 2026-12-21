# ESOF401 — Deploy & Observe (JavaScript / Node.js)

End-to-end Software Deployment & Maintenance project implemented in **JavaScript (Node.js 20 + Express)** with containerization (**Docker & Docker Compose**), automated CI (**GitHub Actions**), metrics monitoring (**Prometheus & Grafana**), and centralized structured JSON logging (**Grafana Loki & Promtail**).

> **Course:** ESOF401 Software Deployment & Maintenance (2026–27)  
> **Instructor:** Volkan Abur, PhD, PMP  
> **Student:** Sahel Farid Saghatforoush (`20222022814`)  
> **Repository:** https://github.com/sahelfarid/esof401-deploy-and-observe-js

---

## Architecture Overview

```mermaid
flowchart LR
    Dev["Developer Push (main)"] --> GH["GitHub Actions CI<br/>Lint + Unit Tests + Docker Smoke Test"]
    Client["Client / Traffic Generator"] -->|"HTTP :8000"| API["Node.js Express API<br/>(esof401-js-api)"]
    API -->|"JSON logs"| Vol["Shared Volume<br/>/var/log/app/app.log"]
    Vol --> Promtail["Promtail<br/>JSON parser + label extraction"]
    Promtail -->|"Push :3100"| Loki["Grafana Loki<br/>Log Storage (TSDB)"]
    Prom["Prometheus<br/>(:9090)"] -->|"Scrape /metrics (5s)"| API
    Grafana["Grafana<br/>(:3000)"] -->|"PromQL"| Prom
    Grafana -->|"LogQL"| Loki
```

---

## Repository Structure

```text
esof401-deploy-and-observe-js/
├── app/
│   ├── index.js          # Express routes, middleware, error handling
│   ├── logger.js         # Structured JSON logger (stdout + optional LOG_FILE)
│   ├── metrics.js        # prom-client Registry, Counter & Histogram
│   ├── server.js         # HTTP entrypoint with graceful SIGTERM/SIGINT shutdown
│   └── test_app.js       # Automated tests using node:test + supertest
├── monitoring/
│   ├── prometheus.yml
│   ├── loki-config.yml
│   ├── promtail-config.yml
│   └── grafana/
│       ├── dashboards/esof401-dashboard.json
│       └── provisioning/
│           ├── dashboards/dashboards.yml
│           └── datasources/datasources.yml
├── scripts/
│   ├── generate-traffic.js
│   └── generate-traffic.sh
├── docs/
│   └── report-notes.md   # Tool justifications & config line-by-line notes
├── .github/workflows/ci.yml
├── .dockerignore
├── .env.example
├── .gitignore
├── Dockerfile
├── docker-compose.yml
├── package.json
└── README.md
```

---

## API Endpoints

| Method | Endpoint | Description | Typical Status |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Service metadata, `student_id`, and endpoint list | `200` |
| `GET` | `/health` | Health check with uptime and ISO timestamp | `200` |
| `GET` | `/items` | Returns the list of items and `student_id` | `200` |
| `GET` | `/items/:id` | Returns a single item by numeric ID | `200` / `404` |
| `POST` | `/items` | Creates a new item (`{"name":"...","category":"..."}`) | `201` / `400` |
| `GET` | `/error` | Triggers a simulated server error & emits an `ERROR` JSON log | `500` |
| `GET` | `/metrics` | Exposes Prometheus metrics (`http_requests_total`, `http_request_duration_seconds`) | `200` |

### Structured JSON Log Format

Every request (except successful `/metrics` scrapes, logged at `DEBUG` to avoid log noise) emits one structured JSON line:

```json
{
  "timestamp": "2026-12-21T18:45:12.341Z",
  "level": "ERROR",
  "service": "esof401-js-api",
  "student_id": "20222022814",
  "message": "Simulated server error for observability verification",
  "method": "GET",
  "endpoint": "/error",
  "status": 500,
  "latency_ms": 0.84,
  "error_name": "Error"
}
```

---

## Reproducibility Guide (One Command)

### Prerequisites
- **Docker Desktop** (or Docker Engine + Docker Compose v2)
- *(Optional for local development)* **Node.js 20+** and **npm**

### 1. Start the Full Stack

```bash
# Optional: override STUDENT_ID or Grafana credentials
# copy .env.example .env   (Windows)  |  cp .env.example .env  (macOS/Linux)

docker compose up -d --build
```

Check running containers:

```bash
docker compose ps
```

### 2. Service URLs

| Service | URL | Credentials |
| :--- | :--- | :--- |
| JavaScript API | http://localhost:8000 | — |
| Health Check | http://localhost:8000/health | — |
| Prometheus Metrics | http://localhost:8000/metrics | — |
| Prometheus UI | http://localhost:9090 | — |
| Grafana UI | http://localhost:3000 | `admin` / `admin` |
| Loki API | http://localhost:3100/ready | — |

### 3. Generate Traffic for Verification & Screenshots

Using Node.js (cross-platform):
```bash
node scripts/generate-traffic.js 30 400
```

Or using Bash + `curl`:
```bash
bash scripts/generate-traffic.sh 30
```

Or PowerShell (no Node needed):
```powershell
1..20 | ForEach-Object {
  Invoke-RestMethod http://localhost:8000/health | Out-Null
  Invoke-RestMethod http://localhost:8000/items  | Out-Null
  try { Invoke-WebRequest http://localhost:8000/error -UseBasicParsing | Out-Null } catch {}
  Start-Sleep -Milliseconds 400
}
```

### 4. Inspect Metrics & Logs

1. **Grafana Dashboard (Prometheus):**  
   Open **Grafana → Dashboards → ESOF401 → ESOF401 JavaScript API Monitoring**.  
   Shows:
   - Total HTTP Requests, 5xx Error Ratio (%), API Target Status (`UP`)
   - **HTTP Requests by Endpoint & Status**
   - **Average Request Latency (s)** (uses `> 0` denominator guard so idle windows show `Idle` instead of `NaN`)
2. **Grafana Explore (Loki — Bonus 4th Tool):**  
   Open **Grafana → Explore**, choose the **Loki** datasource, and run:
   - All application logs:
     ```logql
     {job="esof401-js-api"}
     ```
   - Error logs only (recommended screenshot for full bonus points):
     ```logql
     {job="esof401-js-api", level="ERROR"}
     ```
   - Filter by student ID:
     ```logql
     {job="esof401-js-api", student_id="20222022814"}
     ```

### 5. Local Development & Tests (Without Docker)

```bash
npm install
npm run lint
npm test
npm start
```

### 6. Stop & Clean Up

```bash
docker compose down -v
```

---

## Troubleshooting Notes

- **`NaN` latency during idle windows:** Fixed in `monitoring/grafana/dashboards/esof401-dashboard.json` by dividing by `(sum by (endpoint) (rate(http_request_duration_seconds_count[1m])) > 0)` instead of dividing by zero.
- **Port already in use:** Change the host-side port mapping in `docker-compose.yml` (e.g., `"8001:8000"`).
- **Empty `package-lock.json`:** After running `npm install` once locally, commit the generated `package-lock.json` so both `Dockerfile` and `.github/workflows/ci.yml` automatically switch to deterministic `npm ci`.
- **Updating Student ID:** Set `STUDENT_ID=<your-id>` in `.env` (or edit the default in `docker-compose.yml`, `app/logger.js`, and `.github/workflows/ci.yml`).
