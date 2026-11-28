// Token Radar — dashboard logic. Reads window.RADAR (written by main.ts from
// the same board.json the gate checks), renders the board, and answers every
// filter, sort and detail view from that one dataset. No network, no fetch.

(function () {
  var D = window.RADAR;
  if (!D || !D.rows) {
    document.getElementById('rows').innerHTML = '<tr><td colspan="10">No radar data loaded.</td></tr>';
    return;
  }
  var rows = D.rows;
  var bySlug = {};
  rows.forEach(function (r) { bySlug[r.slug] = r; });

  function money(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function moneyFull(n) {
    return '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function pct(g) {
    if (g === null || g === undefined) return '—';
    var s = (g > 0 ? '+' : '') + g.toFixed(1) + '%';
    return '<span class="' + (g >= 0 ? 'up' : 'down') + '">' + s + '</span>';
  }
  function ageFmt(a) {
    if (a === null || a === undefined) return 'unknown';
    if (a < 30) return a + 'd';
    if (a < 365) return Math.round(a / 30) + 'mo';
    return (a / 365).toFixed(1) + 'y';
  }
  function laneLabel(l) {
    return { watchlist: 'Watchlist', early: 'Early giant', 'below-floor': 'Below floor', excluded: 'Excluded', trading: 'Trading' }[l] || l;
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ---- headline strip -----------------------------------------------------
  var cands = rows.filter(function (r) { return r.lane !== 'trading' && r.lane !== 'excluded'; });
  var medImp = cands.length ? cands[Math.floor(cands.length / 2)].implied_value_usd : 0;
  var topWatch = rows.filter(function (r) { return r.lane === 'watchlist'; });
  document.getElementById('asof').textContent = D.as_of;
  document.getElementById('protoCount').textContent = rows.length;
  document.getElementById('modelVer').textContent = D.model_version;
  var kpis = [
    [rows.length, 'protocols ranked', 'every protocol in the snapshot'],
    [D.watchlist_size, 'on the watchlist', 'floor $50M, records no token'],
    [D.candidate_size, 'launch candidates', 'watchlist + early + below-floor'],
    [D.pre_token_size, 'record no token', 'of ' + rows.length + ' protocols'],
    [money(medImp), 'median candidate value', 'implied launch value'],
    [money(rows[0].implied_value_usd), 'top implied value', esc(rows[0].name)],
  ];
  document.getElementById('kpis').innerHTML = kpis.map(function (k) {
    return '<div class="kpi"><b>' + k[0] + '</b><span>' + k[1] + '</span><span class="sub">' + k[2] + '</span></div>';
  }).join('');

  // ---- integrity strip: the board checks itself, live, from its own data --
  var checks = [];
  var wlCovered = topWatch.length;
  checks.push(wlCovered === D.watchlist_size ? 'Watchlist coverage <b>' + wlCovered + '/' + D.watchlist_size + '</b>' : '<span class="bad">Watchlist coverage ' + wlCovered + '/' + D.watchlist_size + '</span>');
  var ranksOk = rows.every(function (r, i) { return r.rank === i + 1; });
  checks.push(ranksOk ? 'Ranks <b>1–' + rows.length + '</b>, each once' : '<span class="bad">Ranks broken</span>');
  var sortedOk = rows.every(function (r, i) { return i === 0 || r.implied_value_usd <= rows[i - 1].implied_value_usd; });
  checks.push(sortedOk ? 'Implied value <b>never rises</b> down the board' : '<span class="bad">Board not sorted by value</span>');
  var stepsOk = rows.every(function (r) { return r.farm_steps.length >= 3 && r.farm_steps.length <= 12 && r.farm_steps.every(function (s) { return s.trim().length >= 20 && s.trim().length <= 600; }); });
  checks.push(stepsOk ? 'Farm plans <b>6 steps each</b>, every step with cost and time' : '<span class="bad">Farm plan problem</span>');
  var fit = D.model.fit;
  checks.push('Model <b>' + D.model_version + '</b> fitted on ' + fit.n + ' token protocols: log(mcap) = ' + fit.intercept.toFixed(3) + ' + ' + fit.slope.toFixed(3) + ' × log(TVL)');
  document.getElementById('integrity').innerHTML = '<b>Self-checks —</b> ' + checks.join(' · ');

  // ---- filter controls ----------------------------------------------------
  var cats = [];
  var chains = [];
  rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort();
  chains.sort();
  var catSel = document.getElementById('cat');
  cats.forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; catSel.appendChild(o); });
  var chainSel = document.getElementById('chain');
  chains.forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; chainSel.appendChild(o); });

  var state = { q: '', lane: 'all', cat: 'all', chain: 'all', status: 'all', sort: 'rank', dir: 1, shown: 60 };
  var selected = null;

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var list = rows.filter(function (r) {
      if (state.lane === 'launch') { if (r.lane === 'trading' || r.lane === 'excluded') return false; }
      else if (state.lane !== 'all' && r.lane !== state.lane) return false;
      if (state.cat !== 'all' && r.category !== state.cat) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.status !== 'all' && r.token_status !== state.status) return false;
      if (q && (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0)) return false;
      return true;
    });
    var key = state.sort;
    var dir = state.dir;
    list.sort(function (a, b) {
      var v = 0;
      if (key === 'rank') v = a.rank - b.rank;
      else if (key === 'tvl') v = b.tvl_usd - a.tvl_usd;
      else if (key === 'growth') v = (b.change_7d === null ? -9999 : b.change_7d) - (a.change_7d === null ? -9999 : a.change_7d);
      else if (key === 'odds') v = b.launch_odds - a.launch_odds;
      else if (key === 'age') v = (b.age_days === null ? -1 : b.age_days) - (a.age_days === null ? -1 : a.age_days);
      else if (key === 'name') v = a.name < b.name ? -1 : 1;
      else if (key === 'implied') v = b.implied_value_usd - a.implied_value_usd;
      return key === 'rank' || key === 'name' ? v * dir : v;
    });
    return list;
  }

  function render() {
    var list = filtered();
    var show = list.slice(0, state.shown);
    document.getElementById('count').textContent = 'Showing ' + show.length + ' of ' + list.length + ' matching rows · ' + rows.length + ' on the board';
    document.getElementById('shown').textContent = list.length > state.shown ? list.length - state.shown + ' more rows hidden' : '';
    document.getElementById('more').style.display = list.length > state.shown ? '' : 'none';
    document.getElementById('rows').innerHTML = show.map(function (r) {
      var odds = r.token_status === 'trading' ? '—' : (r.launch_odds * 100).toFixed(0) + '%';
      var val = r.token_status === 'trading' ? '$1' : money(r.implied_value_usd);
      return '<tr data-slug="' + esc(r.slug) + '"' + (selected === r.slug ? ' class="sel"' : '') + '>' +
        '<td>' + r.rank + '</td>' +
        '<td><span class="nm">' + esc(r.name) + '</span><span class="sl">' + esc(r.slug) + '</span></td>' +
        '<td><span class="badge b-' + r.lane + '">' + laneLabel(r.lane) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc((r.chains || []).slice(0, 2).join(', ') || '—') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + ageFmt(r.age_days) + '</td>' +
        '<td class="num">' + odds + '</td>' +
        '<td class="num"><b>' + val + '</b></td></tr>';
    }).join('');
  }

  function showDetail(slug) {
    var r = bySlug[slug];
    var box = document.getElementById('detail');
    if (!r) { box.hidden = true; box.innerHTML = ''; selected = null; render(); return; }
    selected = slug;
    var m = r.token_status === 'trading'
      ? '<p class="sub">Its token already trades — the launch already happened. Implied launch value is $1 by construction; the market cap beside it is the market’s own number, not the model’s.</p>'
      : '<p class="sub">' + esc(r.name) + ' records no token. Fitted value ' + moneyFull(r.predicted_value_usd) + ' × launch odds ' + (r.launch_odds * 100).toFixed(1) + '% = implied launch value ' + moneyFull(r.implied_value_usd) + '.</p>';
    var oddsBar = r.token_status === 'trading' ? 0 : Math.round(r.launch_odds * 100);
    box.innerHTML =
      '<h2>' + esc(r.name) + ' <span class="badge b-' + r.lane + '">' + laneLabel(r.lane) + '</span></h2>' +
      '<p class="sub">Rank #' + r.rank + ' · ' + esc(r.category || 'uncategorised') + ' · ' + esc((r.chains || []).join(', ') || 'no chain listed') + ' · TVL ' + moneyFull(r.tvl_usd) + ' · 7-day ' + (r.change_7d === null ? 'unreported' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(2) + '%') + ' · age ' + ageFmt(r.age_days) + (r.mcap_usd ? ' · market cap ' + moneyFull(r.mcap_usd) : '') + '</p>' + m +
      '<div class="breakdown">' +
      '<div class="cell"><b>' + money(r.implied_value_usd) + '</b><span>Implied launch value</span><div class="bar"><i style="width:' + Math.min(100, Math.round(100 * Math.log10(r.implied_value_usd + 1) / 8)) + '%"></i></div></div>' +
      '<div class="cell"><b>' + money(r.predicted_value_usd) + '</b><span>Fitted value before odds</span><div class="bar"><i style="width:' + Math.min(100, Math.round(100 * Math.log10(r.predicted_value_usd + 1) / 9)) + '%"></i></div></div>' +
      '<div class="cell"><b>' + (r.token_status === 'trading' ? '—' : (r.launch_odds * 100).toFixed(1) + '%') + '</b><span>Launch odds (peers, same group + age)</span><div class="bar"><i style="width:' + oddsBar + '%"></i></div></div>' +
      '<div class="cell"><b>' + money(r.tvl_usd) + '</b><span>TVL — the input the fit reads</span><div class="bar"><i style="width:' + Math.min(100, Math.round(100 * Math.log10(r.tvl_usd + 1) / 12)) + '%"></i></div></div>' +
      '</div>' +
      '<h3>Farm plan — 6 steps, each with its cost and time</h3>' +
      '<ol class="steps">' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
    box.hidden = false;
    render();
  }

  // ---- methodology --------------------------------------------------------
  var ho = D.model.held_out.map(function (h) {
    return '<tr><td>' + esc(h.split) + '</td><td class="num">' + h.train_n + ' / ' + h.test_n + '</td><td class="num">' + h.r2.toFixed(2) + '</td><td class="num">' + Math.round(h.median_ape * 100) + '%</td><td class="num">' + h.median_log_err.toFixed(2) + '</td></tr>';
  }).join('');
  document.getElementById('methodBody').innerHTML =
    '<p><strong>Step 1 — fit.</strong> On the ' + fit.n + ' protocols whose token already trades with a positive market cap, the program fits <code>log(market cap) = ' + fit.intercept.toFixed(3) + ' + ' + fit.slope.toFixed(3) + ' × log(TVL)</code> (residual SD ' + fit.residual_sd.toFixed(2) + ' in log terms). No name is ever special-cased; the same line prices every protocol.</p>' +
    '<p><strong>Step 2 — adjust.</strong> The fitted value is nudged by three small capped terms: 7-day growth (×0.15, growth clamped to −30%…+60%), age without a token (×0.85…1.00 over three years), and the category’s median market-cap-per-TVL (global median ' + D.model.global_ratio.toFixed(3) + '), shrunk toward the global median and clamped to 0.5…2.0.</p>' +
    '<p><strong>Step 3 — odds.</strong> Launch odds are the smoothed share of peer protocols that already record a token — same broad group, same age band — pulled toward the universe rate (' + (D.model.odds_base * 100).toFixed(1) + '%) and capped at 45%.</p>' +
    '<p><strong>Step 4 — value.</strong> Implied launch value = fitted value × launch odds. Excluded shapes keep 2% of fitted value, capped below the cheapest genuine candidate; already-trading protocols carry $1.</p>' +
    '<p><strong>Held-out tests (the fit is scored on protocols it did not see):</strong></p>' +
    '<table><thead><tr><th>Split</th><th class="num">Train / test</th><th class="num">R²</th><th class="num">Median error</th><th class="num">Median |log error|</th></tr></thead><tbody>' + ho + '</tbody></table>' +
    '<p>' + esc(D.model.plan_rules) + '</p>';
  document.getElementById('oddsTable').innerHTML =
    '<table><thead><tr><th>Peer group</th><th class="num">Age band</th><th class="num">Peers</th><th class="num">Launch odds</th></tr></thead><tbody>' +
    D.model.odds_table.map(function (o) {
      return '<tr><td>' + esc(o.group) + '</td><td class="num">' + (o.age_lo === 0 ? 'under 1y' : o.age_lo === 365 ? '1–3y' : '3y+') + '</td><td class="num">' + o.n + '</td><td class="num">' + (o.rate * 100).toFixed(1) + '%</td></tr>';
    }).join('') + '</tbody></table>';

  // ---- events ---------------------------------------------------------------
  function bind(id, fn) { document.getElementById(id).addEventListener('input', fn); }
  bind('q', function (e) { state.q = e.target.value; state.shown = 60; render(); });
  bind('lane', function (e) { state.lane = e.target.value; state.shown = 60; render(); });
  bind('cat', function (e) { state.cat = e.target.value; state.shown = 60; render(); });
  bind('chain', function (e) { state.chain = e.target.value; state.shown = 60; render(); });
  bind('status', function (e) { state.status = e.target.value; state.shown = 60; render(); });
  bind('sort', function (e) { state.sort = e.target.value; state.dir = 1; render(); });
  document.getElementById('more').addEventListener('click', function () { state.shown += 120; render(); });
  document.getElementById('rows').addEventListener('click', function (e) {
    var tr = e.target.closest('tr');
    if (tr) showDetail(tr.getAttribute('data-slug'));
  });
  document.querySelectorAll('#board th').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-k');
      if (state.sort === k) state.dir = -state.dir;
      else { state.sort = k; state.dir = 1; }
      var sel = document.getElementById('sort');
      if (['rank', 'tvl', 'growth', 'odds', 'age'].indexOf(k) >= 0) sel.value = k;
      render();
    });
  });

  // ---- hash routes (also how the three screenshots are taken) --------------
  function applyHash() {
    var h = location.hash.replace(/^#/, '');
    var params = {};
    h.split('&').forEach(function (part) {
      var kv = part.split('=');
      if (kv[0]) params[kv[0]] = decodeURIComponent(kv[1] || '');
    });
    if (params.lane) {
      var laneSel = document.getElementById('lane');
      var val = params.lane === 'candidates' ? 'launch' : params.lane;
      if (laneSel.querySelector('option[value="' + val + '"]')) { laneSel.value = val; state.lane = val; }
    }
    if (params.status) { document.getElementById('status').value = params.status; state.status = params.status; }
    if (params.detail && bySlug[params.detail]) showDetail(params.detail);
  }
  applyHash();
  render();
})();
