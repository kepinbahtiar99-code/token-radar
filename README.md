# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/kepinbahtiar99-code/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/kepinbahtiar99-code/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar (model radar-2): every standalone protocol in the DefiLlama snapshot that records no token yet, ranked by an implied launch value. The value is a peer-calibrated power law fitted at run time on the snapshot's own listed protocols — log10(market cap) against log10(TVL) by least squares, with a shrunk category adjustment and small growth, maturity and chain-breadth multipliers — plus a split-half hold-out that scores it against a flat 0.25 x TVL rule. The board is the full 40-protocol watchlist plus every other rankable pre-token protocol at any TVL (198 rows: 40 watchlist + 158 early); what stays out is CEXs, bridges and canonical bridges, liquid staking / restaking receipt tokens, versioned (V2/V3) pools and exchange products — the 144 pre-token protocols left out all fall in one of those groups, so no further defensible expansion exists in this snapshot. The dashboard is a static page: a sortable, filterable board, a detail drawer with the model's own arithmetic, an 80% range per row from the hold-out residuals, and a seven-step farm plan per protocol, and a live-token view kept apart from the ranked board.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=5gk9s1tw&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
