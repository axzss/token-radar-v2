# token-radar-v2

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/axzss/token-radar-v2/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/axzss/token-radar-v2/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar v2 — a token launch radar that fits its value model from the snapshot itself instead of guessing it. It reads a frozen snapshot of 758 DeFi protocols, fits log(market cap) on log(TVL) across the protocols whose token already trades, scores both held-out tests (a random 80/20 split and a walk-forward split), prices every pre-token protocol as fitted value × launch odds from its peers' track record, and ranks all 758 in named lanes: the 40-protocol watchlist, early giants, below-the-floor finds, excluded shapes, and protocols already trading. Every protocol gets a six-step farm plan with its own cost and time, and the dashboard sorts, filters, and opens a detail view for each one — with the model's own numbers, good and bad, printed on the page.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

Requires Node.js 22.18 or later, standard library only. The program writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` into the output directory.

---

<sub>Entered on [make.fun](https://make.fun/?ref=eager-kestrel-40&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
