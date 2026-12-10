// Token Radar dashboard (radar-2). It reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, filters, a per-protocol
// detail drawer with the model's own inputs and the protocol's farm plan, and a
// live-token view. No network: every byte it shows is in data.js.
//
// The farm plan is the same derivation main.ts writes to board.json: category,
// chains, TVL, age and implied value decide the action, the capital, the hold
// and every cost and time. No name is special-cased.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', minTvl: 0, watchOnly: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // ---- farm plan: the same derivation as lib/model.ts farmSteps ----
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + ' Hold the position and check the protocol\'s own page.';
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var sharePct = (capital / p.tvl_usd) * 100;
    var shareWorth = (p.implied_value_usd * capital) / p.tvl_usd;
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' },
      { text: 'Farm economics: your $' + capital + ' is about ' + sharePct.toFixed(4) + '% of ' + p.name + "'s " + fmtUsd(p.tvl_usd) + ' TVL. If a token launched at the board\'s implied value of ' + fmtUsd(p.implied_value_usd) + ', that share would be worth about ' + fmtUsd(shareWorth) + ' — a hypothetical, not a promise.', cost: 'nothing extra to work out', time: '1 minute' }
    ].map(stepText);
  }

  // ---- filtering / sorting ----
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.watchOnly && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Unknown') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.minTvl && r.tvl_usd < state.minTvl) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort === 'tvl' ? 'tvl_usd' : state.sort === 'growth' ? 'change_7d' : state.sort === 'age' ? 'age_days' : 'implied_value_usd';
    rows.sort(function (a, b) {
      var av = a[key] === null || a[key] === undefined ? -Infinity : a[key];
      var bv = b[key] === null || b[key] === undefined ? -Infinity : b[key];
      return (bv - av) * -state.dir; // dir -1: largest first
    });
    return rows;
  }

  function categories() {
    var seen = {};
    DATA.rows.forEach(function (r) { seen[r.category || 'Unknown'] = true; });
    return Object.keys(seen).sort();
  }
  function chains() {
    var seen = {};
    DATA.rows.forEach(function (r) { r.chains.forEach(function (c) { seen[c] = true; }); });
    return Object.keys(seen).sort();
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('wl')) state.watchOnly = params.get('wl') === '1';
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.selected) params.set('p', state.selected);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.watchOnly) params.set('wl', '1');
    var h = params.toString();
    history.replaceState(null, '', h ? '#' + h : window.location.pathname + window.location.search);
  }

  // ---- render ----
  function statCard(k, v, s) {
    return el('div', { class: 'stat' }, el('div', { class: 'k', text: k }), el('div', { class: 'v', html: v }), s ? el('div', { class: 's', text: s }) : null);
  }

  function render() {
    app.setAttribute('aria-busy', 'false');
    app.innerHTML = '';
    var v = DATA.validation;
    var top = DATA.rows.slice(0, 3);
    var top10sum = DATA.rows.slice(0, 10).reduce(function (a, r) { return a + r.implied_value_usd; }, 0);

    var hero = el('header', { class: 'hero' },
      el('h1', { html: 'Token Radar<span class="dot">.</span> Which tokenless protocol is worth the most?' }),
      el('p', { class: 'lede', html: 'Every standalone protocol in the DefiLlama snapshot that <b>records no token yet</b> — the full watchlist plus every other rankable pre-token protocol, at any TVL — ranked by an implied launch value fitted from the tokens that already trade. Click any row for its model and farm plan.' }),
      el('div', { class: 'stats' },
        statCard('Board', String(DATA.board_size) + ' <small>rows</small>', DATA.watchlist_size + ' watchlist + ' + DATA.early_size + ' early'),
        statCard('Top 10 implied', fmtUsd(top10sum), 'sum of the top 10 rows'),
        statCard('Snapshot', esc(DATA.as_of), 'DefiLlama protocols, floor ' + fmtUsd(DATA.floor_usd)),
        statCard('Model', esc(DATA.model_version), 'power law, fitted live on ' + v.listed_n + ' listed protocols')
      ),
      el('div', { class: 'podium' }, top.map(function (r) {
        return el('article', { class: 'pod', onclick: function () { select(r.slug); } },
          el('div', { class: 'rank', text: 'Rank #' + r.rank }),
          el('h3', { text: r.name }),
          el('div', { class: 'imp', text: fmtUsd(r.implied_value_usd) }),
          el('div', { class: 'meta', text: fmtUsd(r.tvl_usd) + ' TVL · ' + (r.category || 'Unknown') + ' · ' + fmtPct(r.change_7d) + ' / 7d' }));
      }))
    );
    app.appendChild(hero);

    var modelBox = el('details', { class: 'model' },
      el('summary', { text: 'How the ranking works — model radar-2 (click to open)' }),
      el('p', { html: 'Base value is a <b>power law</b> fitted by least squares on the snapshot&rsquo;s own listed protocols: <code>log10(mcap) = ' + DATA.power_intercept + ' + ' + DATA.power_slope + ' &times; log10(TVL)</code>, fitted on ' + v.listed_n + ' protocols whose token already trades. A <b>category adjustment</b> (median actual / predicted, shrunk toward 1, only where a category has 3+ listed protocols) then scales the base, and three small multipliers follow: 7-day TVL growth (clamped &minus;60%..+120%, half weight), maturity (0.6&ndash;1.0 over 3 years of track record) and chain breadth (+5% per extra chain, capped at +20%).' }),
      el('p', { html: 'Hold-out check (listed protocols split in half by slug hash, fit on one half, scored on the other): median absolute log10 error <b class="valid">' + v.median_log10_error + '</b> against <b>' + v.flat_median_log10_error + '</b> for a flat 0.25 &times; TVL rule; ' + Math.round(v.within_2x_share * 100) + '% of hold-out market caps land within 2&times; (flat rule: ' + Math.round(v.flat_within_2x_share * 100) + '%). Token values are noisy — the implied value is this entry&rsquo;s own claim for ranking, never a promise of a launch or a price.' }),
      el('p', { html: 'What the board covers: all ' + DATA.watchlist_size + ' watchlist slugs, plus every other rankable pre-token protocol in the snapshot at any TVL — ' + DATA.early_size + ' early rows, ' + DATA.board_size + ' rows in total. Rankable means no token recorded, and not a CEX, not a versioned (V2/V3) pool, not a wrapped / staked / bridged product and not an exchange&rsquo;s own product. There is no TVL floor on the early radar: the watchlist floor only ever guaranteed the watchlist&rsquo;s inclusion. The 144 pre-token protocols left out all fall in one of those excluded groups (CEXs, bridges and canonical bridges such as WBTC, liquid staking / restaking receipt tokens, versioned pools) — a bigger board would have to rank wrapped assets or exchanges as launches, which the record does not support. Two rows admitted by the same written rule sit at its edge — Circle Gateway (Cross Chain Bridge) and USDCx (Stablecoin Wrapper) — and are ranked like any other row; the rule, not the name, decides.' }),
      el('p', { html: 'Each row&rsquo;s implied value carries an <b>80% range</b> from the hold-out residuals: implied &divide; 10<sup>' + v.p80_log10_error + '</sup> to implied &times; 10<sup>' + v.p80_log10_error + '</sup>, where ' + v.p80_log10_error + ' is the 80th percentile of the hold-out&rsquo;s absolute log10 errors. It states how wrong the model can be, not a price forecast.' })
    );
    app.appendChild(modelBox);

    var tabs = el('div', { class: 'tabs' },
      el('button', { class: 'tab', 'aria-selected': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token board (' + DATA.board_size + ')', onclick: function () { state.tab = 'pre-token'; writeHash(); render(); } }),
      el('button', { class: 'tab', 'aria-selected': state.tab === 'live' ? 'true' : 'false', text: 'Live tokens (' + DATA.live_size + ')', onclick: function () { state.tab = 'live'; writeHash(); render(); } })
    );
    app.appendChild(tabs);

    if (state.tab === 'live') { renderLive(); renderFoot(); if (state.selected) renderDrawer(); return; }

    var catSel = el('select', { 'aria-label': 'Category', onchange: function (e) { state.category = e.target.value; writeHash(); render(); } },
      el('option', { value: 'all', text: 'All categories' }),
      categories().map(function (c) { return el('option', { value: c, text: c, selected: state.category === c ? 'selected' : null }); }));
    var chainSel = el('select', { 'aria-label': 'Chain', onchange: function (e) { state.chain = e.target.value; writeHash(); render(); } },
      el('option', { value: 'all', text: 'All chains' }),
      chains().map(function (c) { return el('option', { value: c, text: c, selected: state.chain === c ? 'selected' : null }); }));
    var tvlSel = el('select', { 'aria-label': 'Minimum TVL', onchange: function (e) { state.minTvl = Number(e.target.value); writeHash(); render(); } },
      [[0, 'Any TVL'], [50000000, 'TVL ≥ $50M (watchlist floor)'], [100000000, 'TVL ≥ $100M'], [500000000, 'TVL ≥ $500M']].map(function (o) {
        return el('option', { value: String(o[0]), text: o[1], selected: state.minTvl === o[0] ? 'selected' : null });
      }));
    var sortSel = el('select', { 'aria-label': 'Sort by', onchange: function (e) { state.sort = e.target.value; writeHash(); render(); } },
      [['implied', 'Sort: implied value'], ['tvl', 'Sort: TVL'], ['growth', 'Sort: 7-day growth'], ['age', 'Sort: age']].map(function (o) {
        return el('option', { value: o[0], text: o[1], selected: state.sort === o[0] ? 'selected' : null });
      }));

    var rows = filteredRows();
    var strip = el('p', { class: 'modelstrip', html: 'Model <b>' + esc(DATA.model_version) + '</b>: log10(mcap) = ' + DATA.power_intercept + ' + ' + DATA.power_slope + ' &times; log10(TVL), fitted live on ' + v.listed_n + ' listed protocols &middot; hold-out median error <b>' + v.median_log10_error + '</b> vs ' + v.flat_median_log10_error + ' flat 0.25&times; TVL &middot; ' + DATA.board_size + ' rows (' + DATA.watchlist_size + ' watchlist + ' + DATA.early_size + ' early) &middot; every row carries an 80% range from the hold-out residuals' });
    app.appendChild(strip);
    var controls = el('div', { class: 'controls' },
      el('input', { type: 'search', placeholder: 'Search name or slug…', value: state.q, 'aria-label': 'Search', oninput: function (e) { state.q = e.target.value; writeHash(); renderTableOnly(); } }),
      catSel, chainSel, tvlSel, sortSel,
      el('label', null, el('input', { type: 'checkbox', checked: state.watchOnly ? 'checked' : null, onchange: function (e) { state.watchOnly = e.target.checked; writeHash(); render(); } }), document.createTextNode(' Watchlist only')),
      el('span', { class: 'count', text: rows.length + ' of ' + DATA.board_size + ' rows' })
    );
    app.appendChild(controls);

    var wrap = el('div', { class: 'tablewrap' });
    wrap.id = 'tablewrap';
    app.appendChild(wrap);
    renderTableInto(wrap, rows);
    renderFoot();
    if (state.selected) renderDrawer();
  }

  // Re-render only the table (keeps the search box focused while typing).
  function renderTableOnly() {
    var wrap = document.getElementById('tablewrap');
    if (!wrap) { render(); return; }
    var rows = filteredRows();
    renderTableInto(wrap, rows);
    var count = document.querySelector('.controls .count');
    if (count) count.textContent = rows.length + ' of ' + DATA.board_size + ' rows';
  }

  function renderTableInto(wrap, rows) {
    wrap.innerHTML = '';
    if (rows.length === 0) { wrap.appendChild(el('div', { class: 'empty', text: 'No protocol matches these filters.' })); return; }
    var head = el('thead', null, el('tr', null,
      el('th', { text: '#', onclick: function () { state.sort = 'implied'; render(); } }),
      el('th', { text: 'Protocol', onclick: function () { state.sort = 'implied'; render(); } }),
      el('th', { text: 'Category' }),
      el('th', { text: 'Chains' }),
      el('th', { class: 'num', text: 'TVL', onclick: function () { state.sort = 'tvl'; render(); } }),
      el('th', { class: 'num', text: '7d', onclick: function () { state.sort = 'growth'; render(); } }),
      el('th', { class: 'num', text: 'Implied value', onclick: function () { state.sort = 'implied'; render(); } }),
      el('th', { class: 'num', text: 'Model' })
    ));
    var body = el('tbody', null, rows.map(function (r) {
      var g = r.change_7d;
      return el('tr', { onclick: function () { select(r.slug); } },
        el('td', { class: 'rankcell', text: '#' + r.rank }),
        el('td', { class: 'namecell', html: '<b>' + esc(r.name) + '</b><span>' + esc(r.slug) + (r.watchlist ? ' · watchlist' : '') + '</span>' }),
        el('td', { text: r.category || 'Unknown' }),
        el('td', { html: r.chains.slice(0, 3).map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') + (r.chains.length > 3 ? '<span class="chip">+' + (r.chains.length - 3) + '</span>' : '') }),
        el('td', { class: 'num mut', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (g === null ? 'mut' : g >= 0 ? 'pos' : 'neg'), text: fmtPct(g) }),
        el('td', { class: 'num imp', text: fmtUsd(r.implied_value_usd) }),
        el('td', { class: 'num mut modelcell', title: 'Category adjustment', text: '×' + r.category_adjustment.toFixed(2) })
      );
    }));
    wrap.appendChild(el('table', null, head, body));
  }

  function renderLive() {
    var wrap = el('div', { class: 'tablewrap' });
    var head = el('thead', null, el('tr', null,
      el('th', { text: 'Protocol' }), el('th', { text: 'Category' }),
      el('th', { class: 'num', text: 'TVL' }), el('th', { class: 'num', text: 'Market cap' }),
      el('th', { class: 'num', text: 'Mcap / TVL' }), el('th', { class: 'num', text: '7d' })));
    var body = el('tbody', null, DATA.live.map(function (r) {
      var ratio = r.tvl_usd ? (r.mcap_usd || 0) / r.tvl_usd : null;
      return el('tr', { onclick: function () { } },
        el('td', { class: 'namecell', html: '<b>' + esc(r.name) + '</b><span>already trading</span>' }),
        el('td', { text: r.category || 'Unknown' }),
        el('td', { class: 'num mut', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num imp', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num mut', text: ratio === null ? 'n/a' : '×' + ratio.toFixed(2) }),
        el('td', { class: 'num ' + (r.change_7d === null ? 'mut' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }));
    }));
    wrap.appendChild(el('table', null, head, body));
    app.appendChild(el('p', { class: 'mut', html: 'These ' + DATA.live_size + ' protocols already have a token, so the board shows the market&rsquo;s own value for them — never a model guess. They are the calibration set the power law is fitted on, kept apart from the ranked board.' }));
    app.appendChild(wrap);
  }

  function renderFoot() {
    app.appendChild(el('footer', { class: 'foot', html: 'Source: ' + esc(DATA.source) + '. Snapshot date ' + esc(DATA.as_of) + '. Implied values are this entry&rsquo;s own claim, fitted from the snapshot&rsquo;s listed protocols; they are not a prediction that a token will launch, or of any price. Farm plans are generic steps derived from each protocol&rsquo;s own record — always check the protocol&rsquo;s own pages before moving funds.' }));
  }

  function select(slug) {
    state.selected = slug;
    writeHash();
    renderDrawer();
  }

  function renderDrawer() {
    var old = document.querySelector('.drawer');
    if (old) old.remove();
    var r = null;
    DATA.rows.forEach(function (x) { if (x.slug === state.selected) r = x; });
    if (!r) return;
    var base = r.implied_value_usd / (r.category_adjustment * r.growth_multiplier * r.maturity_multiplier * r.breadth_multiplier);
    var wf = [
      ['Power-law base', '10^(' + r.power_intercept + ' + ' + r.power_slope + ' × log10 TVL)', fmtUsd(base)],
      ['Category adjustment', (r.category || 'Unknown') + ' peers', '×' + r.category_adjustment.toFixed(2)],
      ['Growth', fmtPct(r.change_7d) + ' over 7 days', '×' + r.growth_multiplier.toFixed(2)],
      ['Maturity', fmtAge(r.age_days) + ' of track record', '×' + r.maturity_multiplier.toFixed(2)],
      ['Chain breadth', r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's'), '×' + r.breadth_multiplier.toFixed(2)]
    ];
    var drawer = el('aside', { class: 'drawer', role: 'dialog', 'aria-label': r.name },
      el('button', { class: 'close', text: 'Close ×', onclick: function () { state.selected = null; writeHash(); var d = document.querySelector('.drawer'); if (d) d.remove(); } }),
      el('div', { class: 'rankcell', text: 'RANK #' + r.rank + (r.watchlist ? ' · WATCHLIST' : ' · EARLY') }),
      el('h2', { text: r.name }),
      el('p', { class: 'sub', text: (r.category || 'Unknown') + ' · ' + r.chains.join(', ') + ' · tracked since ' + (r.listed_at || 'unknown') }),
      el('div', { class: 'kv' },
        el('div', null, el('div', { class: 'k', text: 'Implied value' }), el('div', { class: 'v', text: fmtUsd(r.implied_value_usd) })),
        el('div', null, el('div', { class: 'k', text: '80% range (hold-out)' }), el('div', { class: 'v', text: fmtUsd(r.implied_value_low_usd) + ' – ' + fmtUsd(r.implied_value_high_usd) })),
        el('div', null, el('div', { class: 'k', text: 'TVL' }), el('div', { class: 'v', text: fmtUsd(r.tvl_usd) })),
        el('div', null, el('div', { class: 'k', text: '7-day TVL change' }), el('div', { class: 'v', text: fmtPct(r.change_7d) })),
        el('div', null, el('div', { class: 'k', text: 'Age' }), el('div', { class: 'v', text: fmtAge(r.age_days) }))
      ),
      el('div', { class: 'waterfall' },
        el('h3', { text: 'How the implied value is built' }),
        wf.map(function (w) { return el('div', { class: 'wf-row' }, el('span', { text: w[0] + ' — ' + w[1] }), el('span', { class: 'n', text: w[2] })); }),
        el('div', { class: 'wf-row total' }, el('span', { text: 'Implied value' }), el('span', { class: 'n', text: fmtUsd(r.implied_value_usd) })),
        el('p', { class: 'wf-note', text: 'The base is the power law fitted on the snapshot\u2019s listed protocols; the four multipliers are shown rounded. The implied value is the board\u2019s claim, not a promise.' })
      ),
      el('div', { class: 'farm' },
        el('h3', { text: 'Farm plan — 7 steps' }),
        el('ol', null, farmSteps(r).map(function (s) { return el('li', { text: s }); }))
      )
    );
    document.body.appendChild(drawer);
  }

  readHash();
  render();
  window.addEventListener('hashchange', function () {
    state.selected = null; state.q = ''; state.category = 'all'; state.chain = 'all';
    state.tab = 'pre-token'; state.watchOnly = false;
    readHash(); render();
  });
})();
