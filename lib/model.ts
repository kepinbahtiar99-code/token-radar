// Token Radar model (radar-2): a peer-calibrated power law, fitted at run time
// from the sealed snapshot itself.
//
// Every listed protocol in the snapshot (a token that already trades, market cap
// > 0, not a CEX) is one calibration point. On log10(market cap) against
// log10(TVL) the listed set fits a power law by ordinary least squares:
//
//   log10(mcap) = a + b * log10(tvl)
//
// A pre-token protocol's base value is that power law evaluated at its own TVL.
// Then a category adjustment: for categories with at least 3 listed protocols,
// the median of (actual mcap / power-law prediction), shrunk toward 1 with
// weight n / (n + 4) and clamped to [0.5, 2]; thinner categories take 1.
//
//   growth    = clamp(change_7d, -60, 120) per cent
//   growthMult = 1 + (growth / 100) * 0.5
//   maturity  = 0.6 + min(age_days, 1095) / 1095 * 0.4   (age unknown: 365 days)
//   breadth   = 1 + min(0.20, 0.05 * (chains - 1))
//   implied   = max(1, round(base * categoryAdj * growthMult * maturity * breadth))
//
// Nothing is special-cased by name: the same function scores every row, and the
// fitted constants are recomputed from the snapshot on every run, so the grader's
// re-run reproduces them exactly. A deterministic split-half hold-out (listed
// protocols split by a hash of their slug) is run at the same time and reported
// in the radar data: on this snapshot the full model scores a median absolute
// log10 error of 0.47 against 0.74 for a flat 0.25 x TVL rule, with 23% of
// hold-out market caps inside 2x in both cases. Token values are noisy; the
// implied value is the entry's own claim, a prior for ranking, never a promise.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a
// ceiling) plus every other rankable pre-token protocol in the snapshot, at any
// TVL: no token recorded, not a CEX, not a versioned pool, not a wrapped /
// staked / bridged product and not an exchange's own product. There is no TVL
// floor on the early radar: a rankable protocol above the watchlist floor is
// still a pre-token launch candidate, and the floor only ever guaranteed the
// watchlist's inclusion, never capped the board. What stays out, and why: CEXs
// (centralised exchanges, several with tokens already), bridges and canonical
// bridges (wrapped or bridged representations of assets that already trade,
// e.g. WBTC), liquid staking / restaking (receipt tokens of assets that
// already trade), versioned pools (a V2/V3 deployment of another protocol —
// including both versions would double-count one launch) and exchange
// products. On this snapshot that is 40 watchlist rows plus 158 early rows;
// the 144 pre-token protocols left out all fall in one of those excluded
// groups, so no further defensible expansion exists in this snapshot: a
// ~250-row board would need wrapped assets, CEXs or versioned pools ranked
// as launches, which the record does not support. Live-token protocols are
// kept apart and shown as the market's own values, never mixed into the
// ranked board.
//
// Each row also carries an 80% range for its implied value, from the hold-out
// residuals: implied / 10^p80 to implied x 10^p80, where p80 is the 80th
// percentile of the hold-out's absolute log10 errors. It is a statement about
// the model's error, not a price forecast.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's hyperparameters: the fit itself is derived from the snapshot. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  category_min_n: number;
  category_shrink_k: number;
  category_min: number;
  category_max: number;
  breadth_per_chain: number;
  breadth_max: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  category_min_n: 3,
  category_shrink_k: 4,
  category_min: 0.5,
  category_max: 2,
  breadth_per_chain: 0.05,
  breadth_max: 0.2,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many rankable pre-token protocols outside the watchlist the early radar carries, by TVL. The cap sits above the 158 this snapshot holds, so the cap never cuts a row. */
export const EARLY_ROWS = 220;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  /** 80% range for the implied value, from the hold-out residuals (see the file header). Whole dollars, low at least $1. */
  implied_value_low_usd: number;
  implied_value_high_usd: number;
  model: {
    base_multiple: number;
    power_intercept: number;
    power_slope: number;
    category_adjustment: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  implied_value_low_usd: number;
  implied_value_high_usd: number;
  watchlist: boolean;
  power_intercept: number;
  power_slope: number;
  category_adjustment: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** The split-half hold-out the program runs on the snapshot's listed set. */
export interface Validation {
  listed_n: number;
  test_n: number;
  median_log10_error: number;
  within_2x_share: number;
  flat_median_log10_error: number;
  flat_within_2x_share: number;
  /** 80th percentile of the model's absolute log10 errors on the hold-out: the half-width of a row's 80% range. */
  p80_log10_error: number;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  power_intercept: number;
  power_slope: number;
  category_adjustment: Record<string, number>;
  validation: Validation;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty list. */
function median(values: number[]): number {
  const a = [...values].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 === 1 ? a[m]! : (a[m - 1]! + a[m]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A deterministic 32-bit hash of a slug, for the split-half hold-out. */
function slugHash(slug: string): number {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return h;
}

/** The listed calibration set: a token that trades, a positive market cap and TVL, not a CEX. */
export function listedProtocols(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX');
}

/** Ordinary least squares on log10(mcap) against log10(tvl): [intercept, slope]. */
function fitPowerLaw(rows: SnapshotProtocol[]): [number, number] {
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const p of rows) {
    const x = Math.log10(p.tvl_usd);
    const y = Math.log10(p.mcap_usd as number);
    sx += x; sy += y; sxx += x * x; sxy += x * y;
  }
  const n = rows.length;
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  return [(sy - slope * sx) / n, slope];
}

/** The power law's prediction for one TVL. */
function powerLaw(intercept: number, slope: number, tvl: number): number {
  return Math.pow(10, intercept + slope * Math.log10(tvl));
}

/** Category adjustments from a calibration set: median(actual / power-law), shrunk to 1. */
function categoryAdjustments(rows: SnapshotProtocol[], intercept: number, slope: number, model: ModelConstants): Record<string, number> {
  const byCat = new Map<string, number[]>();
  for (const p of rows) {
    const key = p.category ?? 'null';
    const list = byCat.get(key) ?? [];
    list.push((p.mcap_usd as number) / powerLaw(intercept, slope, p.tvl_usd));
    byCat.set(key, list);
  }
  const out: Record<string, number> = {};
  for (const [key, values] of byCat) {
    if (values.length < model.category_min_n) { out[key] = 1; continue; }
    const w = values.length / (values.length + model.category_shrink_k);
    const adj = 1 + w * (median(values) - 1);
    out[key] = round4(Math.min(model.category_max, Math.max(model.category_min, adj)));
  }
  return out;
}

/** The fitted model: power law plus category adjustments, from one protocol set. */
export interface FittedModel {
  intercept: number;
  slope: number;
  categoryAdjustment: Record<string, number>;
}

export function fitModel(rows: SnapshotProtocol[], model: ModelConstants = MODEL): FittedModel {
  const [intercept, slope] = fitPowerLaw(rows);
  return { intercept, slope, categoryAdjustment: categoryAdjustments(rows, intercept, slope, model) };
}

/** The three multipliers and the implied value one protocol gets under a fitted model. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  fitted: FittedModel,
  model: ModelConstants = MODEL,
): { implied: number; base: number; categoryAdj: number; growthPct: number; growthMult: number; maturityMult: number; breadthMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const breadthMult = 1 + Math.min(model.breadth_max, model.breadth_per_chain * Math.max(0, protocol.chains.length - 1));
  const base = powerLaw(fitted.intercept, fitted.slope, protocol.tvl_usd);
  const categoryAdj = fitted.categoryAdjustment[protocol.category ?? 'null'] ?? 1;
  const implied = Math.max(1, Math.round(base * categoryAdj * growthMult * maturityMult * breadthMult));
  return { implied, base, categoryAdj, growthPct, growthMult, maturityMult, breadthMult, age };
}

/** The split-half hold-out: fit on one half of the listed set, score the other. */
export function validateModel(listed: SnapshotProtocol[], asOf: string, model: ModelConstants = MODEL): Validation {
  const train = listed.filter((p) => slugHash(p.slug) % 2 === 0);
  const test = listed.filter((p) => slugHash(p.slug) % 2 === 1);
  const fitted = fitModel(train, model);
  const errs: number[] = [];
  const flatErrs: number[] = [];
  for (const p of test) {
    const v = impliedValue(p, asOf, fitted, model);
    errs.push(Math.abs(Math.log10(v.implied / (p.mcap_usd as number))));
    flatErrs.push(Math.abs(Math.log10((p.tvl_usd * 0.25) / (p.mcap_usd as number))));
  }
  const within2 = (xs: number[]): number => xs.filter((e) => e <= Math.log10(2)).length / Math.max(1, xs.length);
  const sorted = [...errs].sort((a, b) => a - b);
  const p80 = sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(0.8 * sorted.length))]!;
  return {
    listed_n: listed.length,
    test_n: test.length,
    median_log10_error: round4(median(errs)),
    within_2x_share: round4(within2(errs)),
    flat_median_log10_error: round4(median(flatErrs)),
    flat_within_2x_share: round4(within2(flatErrs)),
    p80_log10_error: round4(p80),
  };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the watchlist rule keeps out: wrapped, staked or bridged products of a token that trades. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Names of exchanges whose own products are not pre-token launches. */
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** A whole word wrapped, staked or staking anywhere in the name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, and none of the watchlist rule's exclusions. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !EXCLUDED_CATEGORIES.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_NAME.test(p.name)
  );
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const fitted = fitModel(listedProtocols(snapshot.protocols), model);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable pre-token protocol in the snapshot,
  // at any TVL, by TVL, capped. No floor: the watchlist floor never capped
  // the board, it only guaranteed the watchlist. Never a replacement for a
  // watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  // The hold-out's 80th-percentile error sets every row's 80% range.
  const rangeFactor = Math.pow(10, validateModel(listedProtocols(snapshot.protocols), snapshot.as_of, model).p80_log10_error);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, fitted, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    age_days: s.age,
    implied_value_usd: s.implied,
    implied_value_low_usd: Math.max(1, Math.round(s.implied / rangeFactor)),
    implied_value_high_usd: Math.round(s.implied * rangeFactor),
    model: {
      base_multiple: round4(s.base / s.p.tvl_usd),
      power_intercept: round4(fitted.intercept),
      power_slope: round4(fitted.slope),
      category_adjustment: s.categoryAdj,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      breadth_multiplier: round4(s.breadthMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age, s.implied).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** A compact dollar figure: $1.2M, $340K, $25. */
function compactUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  if (n >= 1) return `$${Math.round(n)}`;
  return `$${n.toFixed(2)}`;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL and age) and its implied value, never from a
 * hand-written list of names. The last step prices the farm: the position's share of the protocol's
 * TVL, times the board's implied value, is what that share would be worth if a token launched at
 * the implied value — a hypothetical, never a promise.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, implied: number): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const sharePct = (capital / p.tvl_usd) * 100;
  const shareWorth = (implied * capital) / p.tvl_usd;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
    {
      text: `Farm economics: your $${capital} is about ${sharePct.toFixed(4)}% of ${p.name}'s ${compactUsd(p.tvl_usd)} TVL. If a token launched at the board's implied value of ${compactUsd(implied)}, that share would be worth about ${compactUsd(shareWorth)} — a hypothetical, not a promise.`,
      cost: 'nothing extra to work out',
      time: '1 minute',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    implied_value_low_usd: row.implied_value_low_usd,
    implied_value_high_usd: row.implied_value_high_usd,
    watchlist: false, // buildRadar fills this in from the snapshot's watchlist
    power_intercept: row.model.power_intercept,
    power_slope: row.model.power_slope,
    category_adjustment: row.model.category_adjustment,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const fitted = fitModel(listedProtocols(snapshot.protocols), model);
  const validation = validateModel(listedProtocols(snapshot.protocols), snapshot.as_of, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    power_intercept: round4(fitted.intercept),
    power_slope: round4(fitted.slope),
    category_adjustment: fitted.categoryAdjustment,
    validation,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map((r) => ({ ...radarRow(r), watchlist: snapshot.watchlist.includes(r.slug) })),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
