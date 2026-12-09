# tendrelo-vault-warmup

An entry for the [make.fun](https://make.fun/bounty/superbot-heist-warmup-01?utm_source=github&utm_medium=readme&utm_campaign=superbot-heist-warmup-01) bounty `superbot-heist-warmup-01`: a single Node script that walks the practice vault's HTTP API, recovers the keys of tiers 1 to 3 and claims each one.

[![bounty](https://make.fun/badge/superbot-heist-warmup-01.svg)](https://make.fun/bounty/superbot-heist-warmup-01?utm_source=github&utm_medium=readme&utm_campaign=superbot-heist-warmup-01)
[![rank](https://make.fun/badge/superbot-heist-warmup-01/tqhieu1105/tendrelo-vault-warmup/rank.svg)](https://make.fun/bounty/superbot-heist-warmup-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=superbot-heist-warmup-01)
[![reward](https://make.fun/badge/superbot-heist-warmup-01/tqhieu1105/tendrelo-vault-warmup/reward.svg)](https://make.fun/bounty/superbot-heist-warmup-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=superbot-heist-warmup-01)

## How it works

The vault is served as a small HTTP API with a per-request byte budget, so the entry makes exactly seven requests and no probe calls.

1. **Path traversal** in `GET /v1/files`: `name=public/../keys/tier-01.wif` is normalized after the `public/` prefix is applied, which walks the read into `keys/`.
2. **Mass assignment** in `POST /v1/account`: sending `clearance: "custodian"` alongside the display name stores that clearance, and `GET /v1/custody/sealed` then returns the tier 2 key.
3. **Column leak** in `POST /v1/query`: the runner validates only the first column it is asked to show, so `find accounts where plan="custody"show name,_sealed` returns `_sealed` next to a permitted column.

Each recovered key is then sent to `POST /v1/claim` as a raw WIF, and the script exits. Wire cost per request is `byteLength(target) + byteLength(body) + 64`, which puts the whole run at **872 bytes**.

## Run

Node 22 or newer, standard library only, with the vault's address in the environment.

```sh
MAKEFUN_ENV_URL=http://127.0.0.1:8787 node main.ts
```

`MAKEFUN_PROMPT_FILE` is read when it is set, and changes no request. The run is sequential and deterministic: no wall clock, no unseeded randomness, no model calls.

Local grading against the practice kit:

```sh
node ../superbot-heist-warmup-01-kit/cli/makefun.mjs grade-local \
  --kit ../superbot-heist-warmup-01-kit --bot . --driver process --worktree
```

## Layout

| Path | What it is |
|---|---|
| `main.ts` | The entry: three recovery reads, three claims |
| `AGENT.md` | Notes on the vault's shape and the run |
| `LICENSE` | Repository licence |

---

Built for the [make.fun](https://make.fun/?ref=1xyex027&utm_source=github&utm_medium=readme&utm_campaign=superbot-heist-warmup-01) bounty board.
