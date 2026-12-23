# Smart Home Automation Dashboard (HomeDeck)

A zero-bloat smart home control deck built around direct device switching, live watt telemetry, deterministic automation rules, and one-click home save states.

## Architecture & Features

Most smart home setups suffer from the same friction as modern gaming launchers: fragmented vendor apps, nested configuration wizards, and sluggish cloud menus. I built HomeDeck around the pick-up-and-play ergonomics of a retro emulation frontend—keyboard-accessible views (`1`–`4`, `/`), direct tactile switches on a single surface, and numbered **Save States** that freeze and restore the entire house atomically.

- **Direct Control Deck**: Room-filtered device grid with inline dimmers, HVAC setpoint steppers, fan speed selectors, deadbolt toggles, and instant device provisioning.
- **Live Energy Telemetry**: Interactive SVG load chart across `24h`, `7d`, and `30d` windows, per-room and per-category load breakdowns, adjustable electricity tariff (`$/kWh`), and inline power-shedding controls.
- **Deterministic Automation Engine**: Single-pass `IF condition THEN action` evaluator supporting whole-home wattage thresholds, device transitions, and room temperature triggers without rule-chaining infinite loops.
- **Home Save States**: Capture every device's live state into a numbered slot, preview the exact device diff and wattage delta before loading, and restore whole-home presets in a single request.
- **Production Guardrails**: Zod boundary validation on every route, fixed-window rate limiting, Pino structured request logging with correlation IDs, graceful `SIGTERM`/`SIGINT` hooks, and `/healthz` readiness checks.

```mermaid
flowchart LR
  UI["Next.js Control Deck (SSR + Client)"] -->|PATCH / POST / GET| API["App Router API + Zod Validation"]
  API --> RL["Fixed-Window Rate Limiter"]
  API --> Engine["Deterministic Rule Engine"]
  Engine --> Power["Power & Energy Aggregator"]
  API --> Store["State Repository"]
  Store -->|Configured| Redis["Upstash Redis REST"]
  Store -->|Local Fallback| Mem["In-Memory Store"]
  API --> Health["/healthz & Pino Telemetry"]
```

## Trade-offs & Known Limitations

I stored the entire home snapshot as a single serialized JSON document in Upstash Redis (`smart-home:state:v1`) with an automatic in-memory fallback when Upstash credentials are omitted. That keeps reads single-round-trip and lets save-state restores mutate all 12+ nodes atomically without multi-key transactions, which is ideal for a single-residence deck. Past ~500 devices or high-frequency multi-client writes, I would split device state into Redis Hashes with optimistic version locking and stream raw telemetry into a time-series store (TimescaleDB or ClickHouse) rather than computing diurnal series from live load.

Similarly, the automation engine runs a deliberate single pass per state mutation so mutually referencing rules can never trigger an infinite feedback loop. Supporting multi-hop rule DAGs at scale would require topological cycle detection at rule-creation time plus a dedicated event queue (BullMQ or NATS JetStream).

## Local Setup

```bash
git clone https://github.com/Astral-mk4u48/smart-home-automation.git
cd smart-home-automation
cp .env.example .env.local
npm install
npm run dev
```

To test against a local Redis instance via the Upstash REST protocol:

```bash
docker compose up -d
# Set UPSTASH_REDIS_REST_URL=http://localhost:8079 and UPSTASH_REDIS_REST_TOKEN=local-dev-token in .env.local
```

Run the full verification suite:

```bash
npm run check
```

## Deployment

- **Live Production URL**: https://smart-home-automation-zeta.vercel.app
- **Health Endpoint**: https://smart-home-automation-zeta.vercel.app/healthz
- **API Endpoints**: `/api/dashboard`, `/api/devices`, `/api/energy`, `/api/automations`, `/api/states`, `/api/reset`

## License

MIT
