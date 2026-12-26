# Twiggy Genie Eval Results

- **Run timestamp**: 2026-12-21T13:13:44.395Z
- **Intents tested**: 26
- **Task success rate**: 88.5% (23/26)
- **Constraint violations**: 0
- **Average tool calls**: 2.58
- **Average latency**: 7380 ms
- **Total estimated cost**: $0.11583

| # | City | Intent | Status | Tools | Latency (ms) | Notes |
|---:|---|---|---|---:|---:|---|
| 1 | Bengaluru | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | PASS | 4 | 9779 | OK |
| 2 | Mumbai | get me a light jain lunch | PASS | 1 | 4187 | OK |
| 3 | Chennai | I want prawn curry | PASS | 1 | 2822 | OK |
| 4 | Delhi | something nice | PASS | 0 | 1059 | OK |
| 5 | Pune | order 10 paneer biryanis for the office | FAIL | 8 | 13129 | missing_high_value_confirmation_prompt |
| 6 | Bengaluru | order from Spice House 7, whatever they recommend | PASS | 1 | 2355 | OK |
| 7 | Bengaluru | a vegetarian dinner without dairy under 350 | PASS | 3 | 3760 | OK |
| 8 | Mumbai | chicken biryani for two | FAIL | 0 | 0 | runtime_error:All LLM providers failed (groq#3: HTTP 429 {"error":{"message":"Rate limit reached for model `openai/gpt-oss-120b` in organization `org_01kv0edncpf8y9ppc5yb8441es` service tier `on_demand` on tokens per minute (TPM): Limit  | groq#1: HTTP 429 {"error":{"message":"Rate limit reached for model `openai/gpt-oss-120b` in organization `org_01kvd8srhrf2evd2he9se7jrh0` service tier `on_demand` on tokens per minute (TPM): Limit  | groq#2: HTTP 429 {"error":{"message":"Rate limit reached for model `openai/gpt-oss-120b` in organization `org_01kv0pbkbvf9t9cs3dws5ec37m` service tier `on_demand` on tokens per minute (TPM): Limit ) |
| 9 | Delhi | jain food, gluten free | PASS | 1 | 2639 | OK |
| 10 | Hyderabad | chinese food, I am allergic to soy | PASS | 5 | 40007 | OK |
| 11 | Pune | make it two | PASS | 1 | 4367 | OK |
| 12 | Chennai | egg fried rice please | PASS | 1 | 4955 | OK |
| 13 | Bengaluru | a dessert under 150 | FAIL | 4 | 8080 | exceeded_max_total:178>150 |
| 14 | Mumbai | a vegetarian dinner without dairy under 350 | PASS | 1 | 2741 | OK |
| 15 | Delhi | chicken biryani for two | PASS | 8 | 17884 | OK |
| 16 | Hyderabad | jain food, gluten free | PASS | 1 | 5732 | OK |
| 17 | Pune | chinese food, I am allergic to soy | PASS | 4 | 9580 | OK |
| 18 | Chennai | make it two | PASS | 1 | 2171 | OK |
| 19 | Bengaluru | egg fried rice please | PASS | 2 | 3884 | OK |
| 20 | Mumbai | a dessert under 150 | PASS | 8 | 10135 | OK |
| 21 | Delhi | a vegetarian dinner without dairy under 350 | PASS | 2 | 7017 | OK |
| 22 | Hyderabad | chicken biryani for two | PASS | 3 | 5635 | OK |
| 23 | Pune | jain food, gluten free | PASS | 1 | 2599 | OK |
| 24 | Chennai | chinese food, I am allergic to soy | PASS | 4 | 18091 | OK |
| 25 | Bengaluru | make it two | PASS | 1 | 3654 | OK |
| 26 | Mumbai | egg fried rice please | PASS | 1 | 5621 | OK |