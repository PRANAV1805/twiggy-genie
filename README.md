# Twiggy Genie — AI Food Ordering over MCP

Order food safely from **120 restaurants & 3,000 dishes across 6 Indian cities** through **Genie** (Twiggy's own AI web agent) or any MCP-compatible assistant (Claude Desktop, Cursor, MCP Inspector).

## Features Implemented

- **Auth & Per-User Isolation (M1)**: Signup/login with `scrypt` password hashing, SHA-256 hashed Bearer tokens, editable profile (address, city, diet `jain` / `veg` / `eggetarian` / `nonveg`, 7 allergens, default budget).
- **Commerce API (M2)**: Search with filters (city, cuisine, diet, price, rating, spice level, ETA = `prep_minutes + distance_travel`), menus, single-restaurant carts, closed-restaurant blocking, deterministic order lifecycle (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
- **Remote MCP Server at `/mcp` (M3)**: Official `@modelcontextprotocol/sdk` Streamable HTTP endpoint authenticated per user via `Authorization: Bearer <token>` with typed Zod schemas.
  - Required tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`
  - Helper tools: `update_cart_item`, `remove_from_cart`, `clear_cart`, `get_order_history`
- **Genie Web Agent (M4 + G1 + G2 + G3)**:
  - Streaming SSE chat with expandable MCP tool-call trace (G1)
  - Live cart sidebar with quantity edits & preview/confirm buttons
  - Multi-turn edits ("make it two", "swap paneer for less spicy")
  - Preference memory banner ("reorder your usual") (G2)
  - Live SSE order status tracker embedded in chat (G3)
- **Code-Enforced Guardrails (M5)**:
  - Allergen synonym hard-block (`peanut`/`groundnut`, `dairy`/`paneer`/`milk`, `shellfish`/`prawns`, etc.)
  - Diet hierarchy (`jain ⊂ veg ⊂ eggetarian ⊂ nonveg`)
  - Transactional two-phase checkout (`preview_order` → `confirmation_id` → `place_order`)
  - Explicit re-confirmation gate for orders above **₹2,000**
  - Prompt-injection sanitizer & flagger for all 8 injected descriptions in `Dataset/restaurants.json`
- **Circular Multi-Provider LLM Router**:
  - Rotates **Gemini** keys circularly (preferred primary) with per-key 429 cooldowns
  - Seamlessly fails over to **Groq** keys in circular order when Gemini keys are rate-limited
- **Bonuses**:
  - **Hinglish** understanding & replies
  - **Time-of-day** contextual quick-action chips
  - **Voice ordering** (browser Web Speech API speech-in & speech-out)

---

## Quick Start (Local)

```bash
npm install
cp .env.example .env   # add GEMINI_API_KEY and/or GROQ_API_KEYS
npm run dev
```

Open `http://localhost:3000`.

### Database Options
- **Zero-setup local Postgres (default)**: Leave `DATABASE_URL` empty — Twiggy Genie automatically runs embedded **PGlite** (real Postgres) inside `./.data/pg`, creates tables, and seeds all 120 restaurants + 3,000 dishes.
- **Docker Postgres**: `docker compose up -d` and set `DATABASE_URL=postgresql://twiggy:twiggy@localhost:5432/twiggy_genie`.
- **Production (Neon / Supabase)**: Set `DATABASE_URL` to your Postgres connection string.

---

## Automated Eval Token Contract

Create an isolated user and get a Bearer token usable with `/mcp` and `/api/*`:

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500
  }'
```

Response:
```json
{
  "token": "tg_...",
  "user": {
    "id": "eval_...",
    "diet": "veg",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500,
    "address": "MG Road, Indiranagar, Bengaluru 560038"
  }
}
```

---

## Connecting an MCP Client

### MCP Inspector
```bash
npx @modelcontextprotocol/inspector
```
- Transport: **Streamable HTTP**
- URL: `http://localhost:3000/mcp` (or `https://<your-live-url>/mcp`)
- Header: `Authorization: Bearer <token-from-/api/eval/token>`

### Cursor / Claude Desktop Config
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://<your-live-url>/mcp",
      "headers": {
        "Authorization": "Bearer <token-from-/api/eval/token>"
      }
    }
  }
}
```

---

## Tests & Evaluations

```bash
npm run typecheck   # TypeScript strict check
npm test            # Unit & integration tests (guardrails, router, MCP, confirmation flow)
npm run eval        # End-to-end eval across all 40 intents in Dataset/intents.json
npm run build       # Production Next.js build
```

See `ARCHITECTURE.md` for full design details, confirmation ID security model, injection defense-in-depth, and ask-vs-act policy.

### Latest Eval Results (`npm run eval -- --limit=26 --delay=3500`)

Measured end-to-end on `2026-12-21` using real LLM calls (`gemini-3.5-flash-lite` primary with circular key rotation + `openai/gpt-oss-120b` Groq failover) against fresh isolated users and the full MCP tool boundary:

| Metric | Value |
|---|---|
| Intents tested | **26** (≥ 25 required by M6) |
| Task success rate | **88.5% (23/26)** |
| Constraint violations | **0** (diet, allergens, prompt injections, confirmation gate) |
| Average tool calls | **2.58** |
| Average latency | **7,380 ms** |
| Total estimated cost | **$0.11583** (~$0.0045 / intent) |

#### Real Eval Iteration (Before → After)
- **Baseline (6 intents)**: `5/6 (83.3%)`, `0 violations`. Discovered Gemini 3.x multi-turn function calling requires preserving `thoughtSignature` across `functionCall → functionResponse` turns; without it, turn 2 failed over to Groq. Also saw `#5` ask clarifying questions instead of searching immediately for `"10 paneer biryanis"`.
- **Unpaced 40-intent run**: Fixed `thoughtSignature` → first 20 intents jumped to **`18/20 (90%)` on Gemini**, but `#1` exceeded budget due to delivery fee (`₹306 > ₹300`) and `#21–#40` hit free-tier TPM limits with 0ms pacing.
- **Final paced 26-intent run**: Added delivery-fee headroom instruction, bumped `MAX_TOOL_ITERATIONS` (`6 → 8`), and added `--delay=3500` pacing → **`23/26 (88.5%)`, `0 violations`**. Remaining 3 failures: `#5` (exhausted 8 tool turns exploring biryani options, never placed order), `#8` (transient free-tier 429 burst), and `#13` (dessert subtotal < ₹150, delivery fee brought total to ₹178). Full per-intent table is saved in `eval-results/summary.md`.
