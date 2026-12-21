# ESOF401 Academic Report Notes (JavaScript Edition)

Use these notes to write your final Word report (`Sahel_Farid_Saghatforoush_20222022814_ESOF401_Final.docx`).  
**Public GitHub Repository:** https://github.com/sahelfarid/esof401-deploy-and-observe-js

---

## 1. Phase-by-Phase Tool Choice Justification

| SDLC Phase | Selected Tool | Alternative Considered | Key Justification |
| :--- | :--- | :--- | :--- |
| **Application Runtime** | Node.js 20 + Express + `prom-client` | Python FastAPI / Flask | Lightweight event-driven HTTP runtime with native `node:test`, rich JSON support, and standard Prometheus client instrumentation. |
| **Containerization** | Docker & Docker Compose (`node:20-alpine`) | Podman / Bare-metal install | Widely supported multi-container orchestration with one-command reproducibility (`docker compose up -d --build`), minimal Alpine footprint, and mature Compose healthcheck semantics. |
| **CI/CD Automation** | GitHub Actions | Jenkins / GitLab CI | Zero-infrastructure SaaS runners tightly integrated with GitHub repositories, simple YAML pipeline definition, and fast ephemeral Docker smoke tests on every push to `main`. |
| **Metrics & Dashboards** | Prometheus + Grafana | Manual `/metrics` checks / Datadog | Open-source pull-based time-series storage with PromQL querying and auto-provisioned Grafana dashboards without vendor lock-in or manual inspection overhead. |
| **Centralized Logging (Bonus)** | Grafana Loki + Promtail | ELK Stack / Graylog | Low memory and disk footprint compared to Elasticsearch/Logstash/Kibana by indexing only structured labels rather than full log bodies, while sharing Grafana as a unified UI. |

---

## 2. Key Configuration File Explanations

### `Dockerfile` & `.dockerignore`
- `FROM node:20-alpine AS runtime`: Uses the minimal Alpine-based LTS Node.js image to reduce attack surface and image size.
- `COPY package*.json ./` before copying `app/`: Maximizes Docker layer caching so unchanged dependencies are not reinstalled on every code edit.
- `if [ -f package-lock.json ]; then npm ci --omit=dev ...`: Uses deterministic lockfile installs in production while remaining runnable before a lockfile is generated.
- `USER node`: Drops root privileges to the built-in non-root user (`UID 1000`).
- `HEALTHCHECK`: Uses Node's built-in `fetch` against `/health`, avoiding extra OS packages like `curl`.
- `.dockerignore`: Keeps `node_modules`, `.git`, monitoring configs, docs, and test files out of the build context.

### `docker-compose.yml`
- Orchestrates five services (`app`, `prometheus`, `loki`, `promtail`, `grafana`) on a single bridge network (`observability`).
- Named volumes (`app-logs`, `prometheus-data`, `loki-data`, `grafana-data`) persist metrics, logs, and dashboard state across restarts.
- `depends_on: app: condition: service_healthy` ensures Prometheus waits until the API passes `/health`.
- Shared volume `app-logs` passes structured JSON logs from `app` to `promtail` (`:ro`) without requiring privileged access to `/var/run/docker.sock`.

### `.github/workflows/ci.yml`
- Triggered on `push` and `pull_request` to `main`.
- **Job 1 (`test`)**: Checks out code, sets up Node.js 20, installs dependencies, runs syntax lint (`npm run lint`), and runs automated tests (`npm test`).
- **Job 2 (`docker`)**: Depends on `test`, builds the Docker image tagged with `${{ github.sha }}`, starts a temporary container, and runs `curl` smoke tests verifying `/health`, `/items`, `/error` (HTTP `500`), and `/metrics`.

### `monitoring/prometheus.yml`
- `scrape_interval: 5s`: Fast polling so graphs update quickly during live demonstrations.
- Scrapes `app:8000/metrics` via Docker Compose DNS service name `app`.
- Also self-scrapes `localhost:9090` for Prometheus health visibility.

### `monitoring/loki-config.yml` & `monitoring/promtail-config.yml`
- **Loki 3.x** runs in single-binary mode with `auth_enabled: false`, `tsdb` / `v13` schema, and filesystem storage under `/loki`.
- **Promtail** watches `/var/log/app/*.log`, parses each JSON line, promotes low-cardinality fields (`level`, `service`, `endpoint`, `status`, `student_id`) as Loki labels, and preserves the original ISO timestamp (`RFC3339Nano`).

---

## 3. Required Evidence Screenshots Checklist

1. **Figure 1 — GitHub Actions CI Pipeline:** Green `CI Pipeline` run (`Lint & Unit Tests` + `Build & Smoke Test Docker Image`) on `main`.
2. **Figure 2 — Grafana Monitoring Dashboard:** Populated `ESOF401 JavaScript API Monitoring` dashboard showing `HTTP Requests by Endpoint & Status` and `Average Request Latency (s)`.
3. **Figure 3 — Grafana Explore (Loki Logs):** Structured JSON logs showing `INFO` and `ERROR` entries plus `student_id` visibility.
4. **Figure 3b (Bonus Lock-In) — Filtered ERROR Logs:** Grafana Explore query `{job="esof401-js-api", level="ERROR"}` displaying `/error` `500` entries.

---

## 4. Lessons Learned Highlights

- **Preventing `NaN` Latency in Idle Windows:** Dividing `rate(sum)` by `(rate(count) > 0)` suppresses divide-by-zero `NaN` points when traffic stops.
- **Reducing Log Noise:** Downgrading successful `/metrics` scrapes to `DEBUG` keeps Grafana Explore readable for business and error endpoints.
- **Avoiding Docker Socket Coupling:** Using a shared log volume (`app-logs`) avoids root/socket permission differences between Linux and Windows Docker Desktop.
- **Safe Lockfile Handling:** Conditionally switching between `npm ci` and `npm install` prevents CI/Docker failures before `package-lock.json` is committed.
