'use strict';
/* hodl-calc UI: 실체감(원가+날짜 실데이터) · 감쇠 · 본전 · 물타기 · 양도세
   금액 입력은 전부 만 원 단위, 내부 계산은 원 단위. */
(function () {
  var L = window.HODL_LANG.ko;
  var Calc = window.HodlCalc;
  var HIST = window.HODL_HISTORY || null;
  var LS_KEY = 'hodl-calc-v2';
  var PAIRS = {};
  if (HIST && HIST.pairs) HIST.pairs.forEach(function (p) { PAIRS[p.etf] = p; });
  if (!PAIRS.TQQQ) PAIRS = {
    TQQQ: { etf: 'TQQQ', under: 'QQQ', lev: 3, since: '2020-01-01' },
    BITU: { etf: 'BITU', under: 'BTC-USD', lev: 2, since: '2024-04-01' },
    MSTU: { etf: 'MSTU', under: 'MSTR', lev: 2, since: '2024-09-01' }
  };
  var UNDER_NAME = { QQQ: 'QQQ', 'BTC-USD': 'BTC', MSTR: 'MSTR', '^SOX': '반도체지수', XLK: '기술주', '^GSPC': 'S&P500', TLT: '미국채', TSLA: '테슬라', NVDA: '엔비디아', COIN: '코인베이스' };
  var TICKER_ALIAS = {};
  Object.keys(PAIRS).forEach(function (k) { if (/\.L$/.test(k)) TICKER_ALIAS[k.replace(/\.L$/, '')] = k; });

  var FIELDS = {
    levPrincipal: 'p', levDays: 'days', levVol: 'vol', levRet: 'ret',
    evenLoss: 'loss', avgQ1: 'q1', avgA1: 'a1', avgQ2: 'q2', avgP2: 'p2', avgCur: 'cur',
    taxGain: 'gain', taxRate: 'fx'
  };
  var FEEL_FIELDS = ['feelBuy', 'feelCur', 'feelDiv', 'feelLev', 'feelYears', 'feelUnder'];
  var state = {
    tab: 'feel', preset: 'CUSTOM', highlight: 3, taxCurrency: 'KRW',
    feelTaxMode: 'pre', feelExample: false, feelMode: 'simple', calculated: false, dirty: false,
    dateMode: 'month', buyDate: '', manual: false, ticker: '',
    linked: { lev: true, even: true, avg: true, tax: true }
  };
  var last = {};
  var autoData = null;

  function $(id) { return document.getElementById(id); }
  function val(id) { return Number($(id).value) || 0; }
  function man(id) { return val(id) * 10000; } // 만 원 입력 -> 원
  function pct(rate, digits) {
    var v = rate * 100;
    return (v > 0 ? '+' : '') + v.toFixed(digits == null ? 1 : digits) + '%';
  }
  function signedWon(n) { return (n > 0 ? '+' : '') + won(n); }
  function cls(rate) { return rate > 0.00005 ? 'up' : (rate < -0.00005 ? 'down' : 'flat'); }
  // 원 금액 -> 만 원/억 표기
  function won(n) {
    var sign = n < 0 ? '-' : '';
    var a = Math.abs(n);
    if (a >= 1e8) {
      var eok = Math.floor(a / 1e8);
      var rest = Math.round((a - eok * 1e8) / 1e4);
      if (rest >= 10000) { eok += 1; rest = 0; }
      return sign + eok.toLocaleString('ko-KR') + '억' + (rest ? ' ' + rest.toLocaleString('ko-KR') + '만 원' : '원');
    }
    if (a >= 1e4) {
      var m = a / 1e4;
      return sign + (Math.round(m * 10) / 10).toLocaleString('ko-KR') + '만 원';
    }
    return sign + Math.round(a).toLocaleString('ko-KR') + '원';
  }
  function track(name, props) { if (window.HodlAnalytics) window.HodlAnalytics.track(name, props); }
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------- 실데이터 디코딩 ---------- */
  var seriesCache = {};
  function series(sym) {
    if (seriesCache[sym]) return seriesCache[sym];
    if (!HIST || !HIST.symbols[sym]) return null;
    var o = HIST.symbols[sym];
    var day = Math.round(Date.parse(o.start + 'T00:00:00Z') / 86400000);
    var close = o.first;
    var pts = [{ t: day, date: o.start, close: close }];
    var rets = o.ret;
    if (typeof rets === 'string') { // varint 문자열 압축 해제
      var LO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef', HI = 'ghijklmnopqrstuvwxyz0123456789-_';
      rets = []; var acc = 0, shift = 0;
      for (var j = 0; j < o.ret.length; j++) {
        var ch = o.ret[j], li = LO.indexOf(ch);
        if (li >= 0) { acc |= li << shift; shift += 5; }
        else { acc |= HI.indexOf(ch) << shift; shift = 0; rets.push(acc % 2 === 0 ? acc / 2 : -(acc + 1) / 2); acc = 0; }
      }
    }
    for (var i = 0; i < rets.length; i++) {
      day += o.gaps ? parseInt(o.gaps[i], 36) : 7;
      close *= 1 + rets[i] / 100000;
      pts.push({ t: day, date: new Date(day * 86400000).toISOString().slice(0, 10), close: close });
    }
    seriesCache[sym] = pts;
    return pts;
  }
  function firstOnOrAfter(pts, date) {
    for (var i = 0; i < pts.length; i++) if (pts[i].date >= date) return i;
    return pts.length - 1;
  }
  function lastOnOrBefore(pts, date) {
    var idx = 0;
    for (var i = 0; i < pts.length; i++) { if (pts[i].date <= date) idx = i; else break; }
    return idx;
  }
  function computeAuto() {
    autoData = null;
    var pair = PAIRS[state.preset];
    if (!pair || !HIST || !state.buyDate) return null;
    var etf = series(pair.etf), under = series(pair.under);
    if (!etf || !under) return null;
    var buyWon = man('feelBuy');
    var bi = firstOnOrAfter(etf, state.buyDate);
    var buyE = etf[bi], lastE = etf[etf.length - 1];
    var bui = lastOnOrBefore(under, buyE.date);
    var lui = lastOnOrBefore(under, lastE.date);
    var buyU = under[bui], lastU = under[lui];
    var shares = buyE.close > 0 ? buyWon / buyE.close : 0;
    var divs = (HIST.symbols[pair.etf].div || []).filter(function (d) {
      return d[0] > buyE.date && d[0] <= lastE.date;
    });
    var divPerShare = divs.reduce(function (a, d) { return a + d[1]; }, 0);
    // 기초자산 실제 일간 변동성 (표준편차)
    var rets = [];
    for (var i = bui + 1; i <= lui; i++) rets.push((under[i].close / under[i - 1].close - 1) / Math.sqrt(Math.max(1, under[i].t - under[i - 1].t)));
    var mean = rets.length ? rets.reduce(function (a, b) { return a + b; }, 0) / rets.length : 0;
    var vol = rets.length > 1
      ? Math.sqrt(rets.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / (rets.length - 1))
      : 0;
    autoData = {
      pair: pair, buyE: buyE, lastE: lastE, buyU: buyU, lastU: lastU,
      etf: etf, under: under, bi: bi, bui: bui, lui: lui, divs: divs,
      curWon: shares * lastE.close,
      divWon: shares * divPerShare,
      underRet: buyU.close > 0 ? lastU.close / buyU.close - 1 : 0,
      volPct: vol * 100,
      days: Math.max(1, lastE.t - buyE.t),
      years: Math.max(0.01, (lastE.t - buyE.t) / 365.25)
    };
    return autoData;
  }
  function applyAuto() {
    var a = computeAuto();
    if (!a) return;
    if (!state.manual) {
      $('feelLev').value = a.pair.lev;
      $('feelYears').value = String(Math.round(a.years * 100) / 100);
      $('feelCur').value = String(Math.round(a.curWon / 1000) / 10);
      $('feelDiv').value = String(Math.round(a.divWon / 1000) / 10);
      state.feelTaxMode = 'pre';
      $('feelUnder').value = String(Math.round(a.underRet * 1000) / 10);
      $('levPrincipal').value = $('feelBuy').value;
      $('levDays').value = a.days;
      $('levVol').value = String(Math.round(a.volPct * 10) / 10);
      $('levRet').value = String(Math.round(a.underRet * 1000) / 10);
    }
    state.highlight = a.pair.lev;
  }

  /* ---------- 저장/복원 ---------- */
  function save() {
    try {
      var data = {
        tab: state.tab, preset: state.preset, taxCurrency: state.taxCurrency,
        feelTaxMode: state.feelTaxMode, feelExample: state.feelExample,
        dateMode: state.dateMode, buyDate: state.buyDate, ticker: state.ticker, fields: {}
      };
      Object.keys(FIELDS).concat(FEEL_FIELDS).forEach(function (id) { data.fields[id] = $(id).value; });
      localStorage.setItem(LS_KEY, JSON.stringify(data));
    } catch (e) { /* 무시 */ }
  }
  function restore() {
    try {
      var data = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (data) {
        state.tab = data.tab || state.tab;
        state.preset = data.preset || state.preset;
        if (data.taxCurrency === 'USD' || data.taxCurrency === 'KRW') state.taxCurrency = data.taxCurrency;
        if (data.feelTaxMode === 'pre' || data.feelTaxMode === 'post') state.feelTaxMode = data.feelTaxMode;
        state.feelExample = false; // 복원된 저장값은 사용자 상태
        if (data.ticker) state.ticker = data.ticker;
        if (data.dateMode === 'month' || data.dateMode === 'date') state.dateMode = data.dateMode;
        if (data.buyDate) state.buyDate = data.buyDate;
        Object.keys(FIELDS).concat(FEEL_FIELDS).forEach(function (id) {
          if (data.fields && data.fields[id] != null) $(id).value = data.fields[id];
        });
      }
    } catch (e) { /* 무시 */ }
    var qs = new URLSearchParams(location.search);
    if (qs.get('tab')) state.tab = qs.get('tab');
    if (qs.get('preset') && (PAIRS[qs.get('preset')] || qs.get('preset') === 'CUSTOM')) state.preset = qs.get('preset');
    if (qs.get('ccy') === 'USD' || qs.get('ccy') === 'KRW') state.taxCurrency = qs.get('ccy');
    Object.keys(FIELDS).forEach(function (id) {
      var v = qs.get(FIELDS[id]);
      if (v != null && v !== '') $(id).value = v;
    });
    if (!state.ticker && PAIRS[state.preset] && !qs.get('preset')) state.preset = 'CUSTOM';
    if (qs.get('preset') && PAIRS[state.preset] && !state.ticker) state.ticker = state.preset;
    var deepTicker = (qs.get('t') || '').trim().toUpperCase();
    if (TICKER_ALIAS[deepTicker]) deepTicker = TICKER_ALIAS[deepTicker];
    if (deepTicker && PAIRS[deepTicker]) {
      state.preset = deepTicker; state.ticker = deepTicker; state.manual = false; state.feelExample = false;
      var deepY = (qs.get('y') || qs.get('d') || '').trim();
      if (/^\d{4}-\d{2}$/.test(deepY)) { state.buyDate = deepY + '-01'; state.dateMode = 'month'; }
      else if (/^\d{4}-\d{2}-\d{2}$/.test(deepY)) { state.buyDate = deepY; state.dateMode = 'date'; }
      var deepO = HIST && HIST.symbols[deepTicker];
      if (deepO && state.buyDate && state.buyDate < deepO.start) state.buyDate = deepO.start;
      if (deepO && state.buyDate && state.buyDate > deepO.end) state.buyDate = deepO.end;
    }
    if (PAIRS[state.preset]) state.highlight = PAIRS[state.preset].lev;
  }

  /* ---------- 공통 표시 ---------- */
  function updateHelpers() {
    document.querySelectorAll('[data-helper-for]').forEach(function (el) {
      var id = el.dataset.helperFor;
      if (id === 'taxGain' && state.taxCurrency === 'USD') {
        el.textContent = val(id) ? '= $' + val(id).toLocaleString('ko-KR') : '';
      } else {
        el.textContent = val(id) ? '= ' + won(man(id)) : '';
      }
    });
  }
  function inputsValid() {
    var tickerOk = !!($('feelTicker').value.trim());
    var customOk = !!PAIRS[state.preset] || val('feelManualCur') > 0;
    return tickerOk && customOk && val('feelBuy') > 0 && !!state.buyDate;
  }
  function markDirty() {
    if (state.calculated) { state.calculated = false; state.dirty = true; }
  }
  function updateGate() {
    var fields = [
      ['fieldTicker', !!$('feelTicker').value.trim() && (!!PAIRS[state.preset] || val('feelManualCur') > 0)],
      ['fieldBuy', val('feelBuy') > 0],
      ['fieldDate', !!state.buyDate]
    ];
    fields.forEach(function (f) {
      var el = $(f[0]);
      el.classList.toggle('field-ok', f[1]);
      el.classList.toggle('field-empty', !f[1]);
    });
    var btn = $('calcBtn');
    btn.disabled = !inputsValid();
    btn.textContent = state.dirty && !state.calculated ? '값이 바뀌었어요 — 다시 계산하기' : '계산기 돌려 보기';
    $('feelResults').hidden = !state.calculated;
  }
  function markPreset() {
    var tickerVal = $('feelTicker').value.trim();
    var pair = tickerVal ? PAIRS[state.preset] : null;
    var panel = $('panel-feel');
    state.feelMode = 'simple';
    panel.classList.add('mode-simple');
    panel.classList.remove('mode-detail');
    panel.classList.toggle('is-custom', !!tickerVal && !pair);
    document.querySelectorAll('#feelTaxToggle button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.feelTax === state.feelTaxMode);
    });
  document.querySelectorAll('#dateModeToggle button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.dateMode === state.dateMode);
    });
    $('feelDate').hidden = state.dateMode !== 'date';
    $('feelMonth').hidden = state.dateMode !== 'month';
    $('feelExampleBadge').hidden = true;
    updateGate();
    if (document.activeElement !== $('feelTicker')) $('feelTicker').value = (state.ticker || '').replace(/\.L$/, '');
    if (tickerVal && !pair) syncManualFallback();
    if (pair && HIST && HIST.symbols[pair.etf]) {
      var o = HIST.symbols[pair.etf];
      $('feelDate').min = o.start; $('feelDate').max = o.end;
      $('feelMonth').min = o.start.slice(0, 7); $('feelMonth').max = o.end.slice(0, 7);
      $('feelRangeNote').textContent = pair.etf.replace(/\.L$/, '') + ' 상장 ' + o.start + '부터 선택 가능 · ' + (pair.name || UNDER_NAME[pair.under] || pair.under) + ' · 배당 세후 합산 · 주간 종가';
      $('levAutoNote').textContent = '진짜 수익? 탭 입력 기준 고정 표시입니다 (' + pair.etf.replace(/\.L$/, '') + ' · ' + state.buyDate + ' 매수 가정).';
    } else {
      $('feelRangeNote').textContent = '';
      $('levAutoNote').textContent = '진짜 수익? 탭에서 종목·원가·날짜를 넣고 계산하면 여기에 표시됩니다.';
    }
    if (document.activeElement !== $('feelDate')) $('feelDate').value = state.buyDate;
    if (document.activeElement !== $('feelMonth')) $('feelMonth').value = state.buyDate ? state.buyDate.slice(0, 7) : '';
  }
  function setTab(tab) {
    if (!$('panel-' + tab)) tab = 'feel';
    state.tab = tab;
    document.querySelectorAll('.tabs .tab').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tab || (b.id === 'moreTabBtn' && (tab === 'avg' || tab === 'tax')));
    });
    $('moreTabBtn').textContent = tab === 'avg' ? '물타기 ▾' : (tab === 'tax' ? '양도세 ▾' : '기타 ▾');
    $('moreMenu').hidden = true;
    $('moreTabBtn').setAttribute('aria-expanded', 'false');
    document.querySelectorAll('.panel').forEach(function (p) { p.classList.toggle('active', p.id === 'panel-' + tab); });
    if (tab === 'lev') renderLev();
    if (tab === 'feel') renderFeel();
    save();
    track('tab_view', { tab: tab });
  }


  /* ---------- #231 전 탭 연동 ---------- */
  function computeFeel() {
    var underRaw = $('feelUnder').value;
    return Calc.leverageReality({
      years: val('feelYears'), buyAmount: man('feelBuy'), currentAmount: man('feelCur'),
      dividendAmount: man('feelDiv'), dividendTaxMode: state.feelTaxMode,
      leverage: val('feelLev'),
      underlyingReturnPct: underRaw === '' ? null : Number(underRaw)
    });
  }
  function linkTabs() {
    var r = computeFeel();
    if (!state.calculated) return r; // 계산 버튼 전에는 다른 탭에 연동하지 않는다
    document.querySelectorAll('[data-link-reset]').forEach(function (b) {
      b.hidden = !!state.linked[b.dataset.linkReset];
    });
    if (!r.valid) return r;
    var a = autoData, pair = PAIRS[state.preset];
    if (state.linked.lev) {
      $('levPrincipal').value = $('feelBuy').value;
      if (a && pair) {
        $('levDays').value = a.days;
        $('levVol').value = String(Math.round(a.volPct * 10) / 10);
        $('levRet').value = String(Math.round(a.underRet * 1000) / 10);
      } else {
        $('levDays').value = Math.max(1, Math.round(val('feelYears') * 365));
        $('levRet').value = $('feelUnder').value === '' ? 0 : $('feelUnder').value;
      }
    }
    if (state.linked.even) {
      var loss = Math.min(0, Math.max(-99, Math.round(r.totalRate * 1000) / 10));
      $('evenLoss').value = loss;
    }
    if (state.linked.avg) {
      var fx = val('taxRate') || 1400;
      if (a && pair && a.buyE.close > 0) {
        var shares = man('feelBuy') / (a.buyE.close * fx);
        $('avgQ1').value = String(Math.round(shares * 100) / 100);
        $('avgA1').value = String(Math.round(a.buyE.close * fx / 100) / 100);
        $('avgCur').value = String(Math.round(a.lastE.close * fx / 100) / 100);
      } else {
        $('avgQ1').value = '1';
        $('avgA1').value = $('feelBuy').value;
        $('avgCur').value = $('feelCur').value;
      }
      if (!state.avgTouched) { // 추가매수 기본값: 지금 보유의 절반을 현재가에
        $('avgQ2').value = String(Math.max(1, Math.round(val('avgQ1') / 2 * 100) / 100));
        $('avgP2').value = $('avgCur').value;
      }
    }
    if (state.linked.tax) {
      var gainWon = r.currentAmount - r.buyAmount; // 가격 차익만 (배당 제외)
      $('taxGain').value = state.taxCurrency === 'USD'
        ? String(Math.round(gainWon / (val('taxRate') || 1400) * 100) / 100)
        : String(Math.round(gainWon / 1000) / 10);
    }
    return r;
  }

  /* ---------- 실체감 ---------- */
  function ppText(v) { return (v > 0 ? '+' : '') + v.toFixed(1) + '%p'; }
  function barRow(label, rate, scale) {
    var pctVal = rate * 100;
    var width = Math.min(50, Math.abs(pctVal) / scale * 50);
    var left = pctVal >= 0 ? 50 : 50 - width;
    return '<div class="bar-row"><span class="bar-label">' + label + '</span>' +
      '<span class="bar-track"><span class="bar-fill ' + cls(rate) + '" style="left:' + left.toFixed(1) +
      '%;width:' + width.toFixed(1) + '%"></span></span>' +
      '<span class="bar-value ' + cls(rate) + '">' + pct(rate) + '</span></div>';
  }
  function drawFeelChart(r) {
    var canvas = $('feelChart'), legend = $('feelLegend');
    var a = autoData;
    if (!a || !r.valid) { canvas.style.display = 'none'; legend.innerHTML = ''; return; }
    canvas.style.display = '';
    var buyWon = man('feelBuy');
    var shares = buyWon / a.buyE.close;
    var pts = a.etf.slice(a.bi);
    var step = Math.max(1, Math.floor(pts.length / 140));
    var sampled = pts.filter(function (_, i) { return i % step === 0 || i === pts.length - 1; });
    var ui = a.bui, divCum = 0, di = 0;
    var actual = [], expected = [], under = [];
    sampled.forEach(function (p) {
      while (ui + 1 < a.under.length && a.under[ui + 1].date <= p.date) ui++;
      while (di < a.divs.length && a.divs[di][0] <= p.date) { divCum += a.divs[di][1]; di++; }
      var uRet = a.under[ui].close / a.buyU.close - 1;
      actual.push({ t: p.t, v: shares * p.close + shares * divCum * 0.85 });
      expected.push({ t: p.t, v: Math.max(0, buyWon * (1 + a.pair.lev * uRet)) });
      under.push({ t: p.t, v: buyWon * (1 + uRet) });
    });
    window.HodlChart.drawLines(canvas, [
      { color: '#ff5c8a', points: actual },
      { color: '#4da3ff', points: expected, dash: [5, 4] },
      { color: '#f7931a', points: under }
    ], [a.buyE.date, a.lastE.date]);
    legend.innerHTML =
      '<span><i style="background:#ff5c8a"></i>내 레버 실제(배당 합침)</span>' +
      '<span><i style="background:#4da3ff"></i>단순 배수 기대</span>' +
      '<span><i style="background:#f7931a"></i>' + (a.pair.name || UNDER_NAME[a.pair.under] || a.pair.under) + '</span>';
  }
  function renderFeel() {
    markPreset();
    var underRaw = $('feelUnder').value;
    var r = Calc.leverageReality({
      years: val('feelYears'), buyAmount: man('feelBuy'), currentAmount: man('feelCur'),
      dividendAmount: man('feelDiv'), dividendTaxMode: state.feelTaxMode,
      leverage: val('feelLev'),
      underlyingReturnPct: underRaw === '' ? null : Number(underRaw)
    });
    var name = state.preset === 'CUSTOM' ? (state.ticker || '직접 입력') : state.preset.replace(/\.L$/, '');
    if (!r.valid) {
      $('feelKiller').textContent = '';
      $('feelSimpleResult').innerHTML = '<div class="feel-simple-card"><span class="k">원가를 입력해 주세요</span></div>';
      $('feelBubble').textContent = '';
      drawFeelChart(r);
      $('feelResult').innerHTML = '원가를 입력하면 배당 포함 실체감이 나옵니다.';
      $('feelBars').innerHTML = ''; $('feelSummary').textContent = '';
      last.feel = { title: '실체감', lines: ['원가를 입력해 주세요.'], text: '[레버리지 계산기] 실체감\n원가를 입력해 주세요.' };
      return;
    }
    if (r.hasUnderlying) {
      var expRate = Math.max(-1, r.expectedRate);
      var diff = Math.round((expRate - r.totalRate) * 100);
      $('feelKiller').textContent = (state.feelExample ? '예시: ' : '') + (diff <= 0
        ? '원래 ' + pct(expRate, 0) + '여야 했는데 → 진짜 ' + pct(r.totalRate, 0) + '예요! (더 녹은 거 없음!)'
        : '원래 ' + pct(expRate, 0) + '여야 했는데 → 진짜 ' + pct(r.totalRate, 0) + ' 됐어요! (차이 딱 ' + diff + '%)');
    } else {
      $('feelKiller').textContent = (state.feelExample ? '예시: ' : '') + '배당까지 합친 진짜 숫자를 보세요!';
    }
    var realMoney = r.currentAmount + r.dividendNet;
    $('feelSimpleResult').innerHTML =
      '<div class="feel-simple-card"><span class="k">화면 평가액</span><span class="v">' + won(r.currentAmount) + '</span></div>' +
      '<div class="feel-simple-card"><span class="k">배당 합친 내 돈</span><span class="v">' + won(realMoney) + '</span></div>' +
      '<div class="feel-simple-card hero">' +
      '<span class="pair"><span class="k">이론상 손익</span><span class="v ' + (r.hasUnderlying ? cls(Math.max(-1, r.expectedRate)) : 'flat') + '">' + (r.hasUnderlying ? pct(Math.max(-1, r.expectedRate)) : '—') + '</span>' +
      '<span class="amt ' + (r.hasUnderlying ? cls(Math.max(-1, r.expectedRate)) : 'flat') + '">' + (r.hasUnderlying ? signedWon(r.buyAmount * Math.max(-1, r.expectedRate)) : '') + '</span></span>' +
      '<span class="pair"><span class="k">진짜 손익</span><span class="v ' + cls(r.totalRate) + '">' + pct(r.totalRate) + '</span>' +
      '<span class="amt ' + cls(r.totalRate) + '">' + signedWon(realMoney - r.buyAmount) + '</span></span></div>';
    $('feelBubble').innerHTML = autoData && PAIRS[state.preset]
      ? '<span class="line">' + autoData.buyE.date + ' 종가 매수 → ' + autoData.lastE.date + ' 종가</span>' +
        '<span class="line">누적 배당(세후) ' + won(r.dividendNet) + ' 합산</span>'
      : (r.dividendNet > 0
        ? '화면엔 ' + pct(r.priceRate) + '처럼 보이지만 배당 합치면 진짜론 ' + pct(r.totalRate) + '예요!'
        : '받은 배당이 없어서 화면 숫자가 곧 진짜 손익이에요.');
    if (state.calculated && state.tab === 'feel') drawFeelChart(r);
    var cagrText = r.cagrRate == null ? '—' : pct(r.cagrRate);
    var evenText = r.breakEvenRate == null ? '—'
      : (r.breakEvenRate <= 0 ? '이미 배당 포함 본전 이상' : pct(r.breakEvenRate) + ' 더 올라야 본전');
    $('feelResult').innerHTML =
      '<span class="row-line">' + name + ' · 배당 포함 총수익률</span>' +
      '<span class="big ' + cls(r.totalRate) + '">' + pct(r.totalRate) + '</span><br>' +
      '가격 손익률 <b class="' + cls(r.priceRate) + '">' + pct(r.priceRate) + '</b> · 배당순액 <b class="nowrap">' + won(r.dividendNet) + '</b><br>' +
      '배당이 메운 몫 <b>' + ppText(r.dividendPp) + '</b> · 연환산 <b>' + cagrText + '</b><br>' +
      '본전까지 <b>' + evenText + '</b>';
    var scale = Math.max(10, Math.abs(r.priceRate * 100), Math.abs(r.totalRate * 100),
      r.hasUnderlying ? Math.abs(r.expectedRate * 100) : 0);
    var bars = '<div class="bar-block">' + barRow('가격 손익률', r.priceRate, scale) +
      barRow('배당 포함 총수익률', r.totalRate, scale) + '</div>';
    var meltLine = '';
    if (r.hasUnderlying) {
      bars += '<div class="bar-block">' + barRow('기대 배수 수익률', r.expectedRate, scale) +
        barRow('실제 가격 수익률', r.priceRate, scale) +
        barRow('배당 포함 총수익률', r.totalRate, scale) + '</div>';
      meltLine = '녹은 차이 (실제−기대) ' + ppText(r.meltPp) + '.';
    }
    $('feelBars').innerHTML = bars;
    var summary = name + ', 가격으로는 ' + pct(r.priceRate) + ', 배당까지 합치면 ' + pct(r.totalRate) + '입니다.' +
      (meltLine ? ' ' + meltLine : '');
    $('feelSummary').textContent = summary;
    last.feel = {
      title: name + ' 실체감 ' + pct(r.totalRate) + ' (배당 포함)',
      lines: [
        '원가 ' + won(r.buyAmount) + ' · 화면 평가액 ' + won(r.currentAmount) + ' · 배당 합친 내 돈 ' + won(realMoney),
        '가격 손익률 ' + pct(r.priceRate) + ' · 배당순액 ' + won(r.dividendNet),
        summary
      ]
    };
    last.feel.text = '[레버리지 계산기] ' + last.feel.title + '\n' + last.feel.lines.join('\n');
  }

  /* ---------- 감쇠 ---------- */
  function renderLev() {
    var sim = Calc.leverageSimulation({
      principal: man('levPrincipal'), days: val('levDays'),
      volatility: val('levVol') / 100, totalReturn: val('levRet') / 100
    });
    var names = { 1: '기초', 2: '2배', 3: '3배' };
    $('levCards').innerHTML = [1, 2, 3].map(function (lv) {
      var r = sim.results[lv];
      return '<div class="lev-card' + (lv === state.highlight ? ' hl' : '') + '">' +
        '<div class="lv" style="color:' + window.HodlChart.COLORS[lv] + '">' + names[lv] + '</div>' +
        '<div class="fin">' + won(r.final) + '</div>' +
        '<div class="ret ' + cls(r.returnRate) + '">' + pct(r.returnRate) + '</div>' +
        '<div class="decay">감쇠손실<br>' + (lv === 1 ? '—' : won(r.decayLoss)) + '</div></div>';
    }).join('');
    if (state.tab === 'lev') window.HodlChart.draw($('levChart'), sim.series, state.highlight);
    var hl = sim.results[state.highlight], one = sim.results[1];
    $('answer-lev').innerHTML = '오르내림 반복으로 녹은 돈은 약 <span class="' + (hl.decayLoss > 0 ? 'down' : 'up') + '">' + won(Math.abs(hl.decayLoss)) + '</span>이에요.';
    var summary = (state.preset === 'CUSTOM' ? '직접' : state.preset) + ' 기준: ' + sim.days + '일 뒤 ' +
      won(hl.final) + ' (' + pct(hl.returnRate) + '), 기초는 ' + pct(one.returnRate) +
      '. 감쇠로 단순계산보다 ' + won(Math.abs(hl.decayLoss)) + ' ' + (hl.decayLoss >= 0 ? '덜 벌었습니다.' : '더 벌었습니다(추세 구간).');
    $('levSummary').textContent = summary;
    last.lev = {
      title: '감쇠 ' + sim.days + '일 뒤 ' + pct(hl.returnRate),
      lines: [
        '투자금 ' + won(sim.principal) + ' · 변동성 ' + $('levVol').value + '%/일 · 기초 ' + pct(sim.totalReturn),
        '기초 ' + won(one.final) + ' (' + pct(one.returnRate) + ')',
        '2배 ' + won(sim.results[2].final) + ' (' + pct(sim.results[2].returnRate) + ') 감쇠 ' + won(sim.results[2].decayLoss),
        '3배 ' + won(sim.results[3].final) + ' (' + pct(sim.results[3].returnRate) + ') 감쇠 ' + won(sim.results[3].decayLoss),
        summary
      ]
    };
    last.lev.text = '[레버리지 계산기] ' + last.lev.title + '\n' + last.lev.lines.join('\n');
  }

  /* ---------- 본전 / 물타기 / 양도세 ---------- */
  function renderEven() {
    var lossPct = Math.min(0, Math.max(-99, val('evenLoss')));
    var r = Calc.breakEven(lossPct / 100);
    var need = pct(r.requiredGainRate, r.requiredGainRate >= 1 ? 0 : 1);
    $('evenRange').value = Math.min(-10, Math.max(-80, lossPct));
    $('answer-even').innerHTML = lossPct >= 0
      ? '배당까지 합치면 이미 본전 위예요. 🎉'
      : '본전까지 <span class="up">' + need + '</span> 더 올라야 해요.';
    var pair = PAIRS[state.preset];
    var lev = pair ? pair.lev : val('feelLev');
    var underName = pair ? (UNDER_NAME[pair.under] || pair.name || pair.under) : '기초자산';
    var underLine = (lossPct < 0 && lev > 0)
      ? '<br>기초자산(' + underName + ')이 이론상 <b class="up">' + pct(r.requiredGainRate / lev, r.requiredGainRate / lev >= 1 ? 0 : 1) + '</b> 오르면 본전이에요. (' + lev + '배 기준)'
      : '';
    $('evenResult').innerHTML =
      (lossPct >= 0 ? '배당 포함 진짜 손익이 플러스라 본전 회복이 필요 없어요.<br>' :
      '손실 <b>' + lossPct + '%</b> → 원금 회복까지<br>') +
      '<span class="big up">' + need + '</span><br>' +
      '남은 돈은 원금의 ' + Math.round(r.remainingRate * 100) + '%입니다.' + underLine;
    var empathy = L.empathy(Math.abs(lossPct), need);
    $('evenEmpathy').textContent = empathy;
    last.even = {
      title: lossPct + '%에서 본전까지 ' + need,
      lines: ['남은 돈은 원금의 ' + Math.round(r.remainingRate * 100) + '%', underLine.replace(/<[^>]+>/g, ''), empathy].filter(Boolean)
    };
    last.even.text = '[레버리지 계산기] ' + last.even.title + '\n' + empathy;
  }
  function renderAvg() {
    var r = Calc.averagingDown({
      existingQty: val('avgQ1'), existingAvg: man('avgA1'),
      addQty: val('avgQ2'), addPrice: man('avgP2'), currentPrice: man('avgCur')
    });
    if (!(r.totalQty > 0 && man('avgCur') > 0 && r.totalCost > 0)) {
      $('avgResult').innerHTML = '숫자를 넣어 주세요.';
      $('answer-avg').innerHTML = '숫자를 넣어 주세요.';
      $('avgSummary').textContent = '기존 보유·추가 매수·현재가를 넣으면 새 평단이 계산돼요.';
      last.avg = { title: '물타기', lines: ['숫자를 넣어 주세요.'], text: '[레버리지 계산기] 물타기\n숫자를 넣어 주세요.' };
      return;
    }
    $('avgResult').innerHTML =
      '새 평단 <span class="big">' + won(r.newAvg) + '</span> ' +
      '<span class="' + cls(r.avgChangeRate) + '">(' + pct(r.avgChangeRate) + ')</span><br>' +
      '총수량 <b>' + r.totalQty.toLocaleString('ko-KR') + '</b> · 총투자금 <b>' + won(r.totalCost) + '</b><br>' +
      '현재 평가 <b>' + won(r.currentValue) + '</b> · 손익 ' +
      '<span class="' + cls(r.pnlRate) + '"><b>' + won(r.pnlAmount) + ' (' + pct(r.pnlRate) + ')</b></span>';
    $('answer-avg').innerHTML = '더 사면 새 평단은 <span class="' + cls(r.avgChangeRate) + '">' + won(r.newAvg) + '</span> (' + pct(r.avgChangeRate) + ')가 돼요.';
    var summary = r.pnlRate >= 0
      ? '물타기 후 플러스 구간입니다. 평단 ' + won(r.newAvg) + ' 아래로 내려오면 다시 마이너스입니다.'
      : '본전까지 현재가에서 ' + pct(r.breakEvenGainRate) + ' 올라야 합니다.';
    $('avgSummary').textContent = summary;
    last.avg = {
      title: '새 평단 ' + won(r.newAvg) + ' (' + pct(r.avgChangeRate) + ')',
      lines: [
        '총수량 ' + r.totalQty + ' · 총투자금 ' + won(r.totalCost),
        '현재 평가 ' + won(r.currentValue) + ' · 손익 ' + won(r.pnlAmount) + ' (' + pct(r.pnlRate) + ')',
        summary
      ]
    };
    last.avg.text = '[레버리지 계산기] ' + last.avg.title + '\n' + last.avg.lines.join('\n');
  }
  function usd(n) { return '$' + n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }); }
  function markTaxCurrency() {
    document.querySelectorAll('#taxCurrencyToggle button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.taxCurrency === state.taxCurrency);
    });
    $('taxGainLabel').textContent = state.taxCurrency === 'USD'
      ? '해외주식 양도차익 (달러 USD, 1년 합산)' : '해외주식 양도차익 (만 원, 1년 합산)';
  }
  function renderTax() {
    if ($('taxGain').value === '') {
      $('taxResult').innerHTML = '숫자를 넣어 주세요.';
      $('answer-tax').innerHTML = '숫자를 넣어 주세요.';
      last.tax = { title: '양도세', lines: ['숫자를 넣어 주세요.'], text: '[레버리지 계산기] 양도세\n숫자를 넣어 주세요.' };
      return;
    }
    var amountWon = state.taxCurrency === 'USD' ? val('taxGain') * val('taxRate') : man('taxGain');
    var r = Calc.capitalGainsTax({ gain: amountWon });
    var fxLine = state.taxCurrency === 'USD'
      ? '양도차익 <b>' + usd(val('taxGain')) + '</b> × 환율 <b>' + val('taxRate').toLocaleString('ko-KR') + '원</b> = <b>' + won(r.gain) + '</b><br>'
      : '양도차익 <b>' + won(r.gain) + '</b><br>';
    $('taxResult').innerHTML = fxLine +
      '기본공제 <b>' + won(r.deduction) + '</b> 차감 → 과세표준 <b>' + won(r.taxable) + '</b> × 22%<br>' +
      '예상 세금 <span class="big down">' + won(r.tax) + '</span><br>' +
      '세후 차익 <b>' + won(r.netGain) + '</b> (실효세율 ' + pct(r.effectiveRate) + ')';
    $('answer-tax').innerHTML = r.gain <= 0
      ? '지금 다 팔면 손실이라 세금은 0원이에요. 다른 이익과 합산하면 절세에 쓸 수 있어요.'
      : '지금 다 팔면 세금은 약 <span class="down">' + won(r.tax) + '</span>이에요.';
    last.tax = {
      title: '양도차익 ' + won(r.gain) + ' → 세금 ' + won(r.tax),
      lines: [
        '과세표준 ' + won(r.taxable) + ' (기본공제 250만 원 차감) × 22%',
        '세후 차익 ' + won(r.netGain) + ' · 실효세율 ' + pct(r.effectiveRate),
        '간이 계산이며 세무상담이 아닙니다.'
      ]
    };
    last.tax.text = '[레버리지 계산기] ' + last.tax.title + '\n' + last.tax.lines.join('\n');
  }

  function renderAll() {
    linkTabs();
    updateHelpers();
    renderFeel(); renderLev(); renderEven(); renderAvg(); renderTax();
    save();
  }

  /* ---------- 이벤트 ---------- */
  document.querySelectorAll('.tab[data-tab]').forEach(function (b) {
    b.addEventListener('click', function () { setTab(b.dataset.tab); });
  });
  var calcTrackTimer = null;
  function queueTrack(tab) {
    clearTimeout(calcTrackTimer);
    calcTrackTimer = setTimeout(function () { track('calculate', { tab: tab }); }, 800);
  }
  var FIELD_TAB = { levPrincipal: 'lev', levDays: 'lev', levVol: 'lev', levRet: 'lev',
    evenLoss: 'even', avgQ1: 'avg', avgA1: 'avg', avgQ2: 'avg', avgP2: 'avg', avgCur: 'avg', taxGain: 'tax' };
  Object.keys(FIELDS).forEach(function (id) {
    $(id).addEventListener('input', function () {
      var t = FIELD_TAB[id];
      if (id === 'avgQ2' || id === 'avgP2') state.avgTouched = true;
      else if (t) state.linked[t] = false;
      renderAll(); queueTrack(state.tab);
    });
  });
  document.querySelectorAll('[data-link-reset]').forEach(function (b) {
    b.addEventListener('click', function () { state.linked[b.dataset.linkReset] = true; renderAll(); });
  });
  $('feelBuy').addEventListener('input', function () {
    state.feelExample = false; markDirty();
    applyAuto();
    renderAll(); queueTrack('feel');
  });
  ['feelCur', 'feelDiv', 'feelLev', 'feelYears', 'feelUnder'].forEach(function (id) {
    $(id).addEventListener('input', function () {
      state.feelExample = false; markDirty();
      state.manual = true; // 상세 수동 수정은 자동 채움이 덮지 않는다
      renderAll(); queueTrack('feel');
    });
  });
  function syncManualFallback() {
    var map = { feelManualUnder: 'feelUnder', feelManualLev: 'feelLev', feelManualCur: 'feelCur', feelManualDiv: 'feelDiv' };
    Object.keys(map).forEach(function (id) {
      if (document.activeElement !== $(id)) $(id).value = $(map[id]).value;
    });
  }
  function selectPreset(p) {
    markDirty();
    state.preset = p;
    if (PAIRS[p]) { state.ticker = p; $('feelTicker').value = p.replace(/\.L$/, ''); }
    state.manual = false;
    state.feelExample = false;
    if (PAIRS[p]) {
      state.highlight = PAIRS[p].lev;
      var o = HIST && HIST.symbols[p];
      if (o && state.buyDate && state.buyDate < o.start) state.buyDate = o.start;
      if (o && state.buyDate && state.buyDate > o.end) state.buyDate = o.end;
      applyAuto();
    } else {
      autoData = null;
    }
    renderAll();
    track('preset_select', { tab: state.tab, preset: p });
  }
  $('feelTicker').addEventListener('input', function () {
    tickerExpanded = false;
    renderTickerResults($('feelTicker').value);
    var t = $('feelTicker').value.trim().toUpperCase();
    if (TICKER_ALIAS[t]) t = TICKER_ALIAS[t];
    state.ticker = t;
    state.feelExample = false; markDirty();
    if (PAIRS[t]) { selectPreset(t); return; }
    state.preset = 'CUSTOM';
    state.manual = true;
    autoData = null;
    if ($('feelUnder').value === '') $('feelUnder').value = '0';
    syncManualFallback();
    renderAll(); queueTrack('feel');
  });
  [['feelManualUnder', 'feelUnder'], ['feelManualLev', 'feelLev'],
   ['feelManualCur', 'feelCur'], ['feelManualDiv', 'feelDiv']].forEach(function (pair) {
    $(pair[0]).addEventListener('input', function () {
      state.feelExample = false; markDirty();
      state.manual = true;
      $(pair[1]).value = $(pair[0]).value;
      if (pair[0] === 'feelManualDiv') state.feelTaxMode = 'post';
      renderAll(); queueTrack('feel');
    });
  });
  $('moreTabBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    var open = $('moreMenu').hidden;
    $('moreMenu').hidden = !open;
    $('moreTabBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.querySelectorAll('[data-more-tab]').forEach(function (b) {
    b.addEventListener('click', function () { setTab(b.dataset.moreTab); });
  });
  document.addEventListener('click', function (e) {
    if (!$('moreMenu').hidden && !e.target.closest('.tab-more')) $('moreMenu').hidden = true;
    if (!$('tickerResults').hidden && !e.target.closest('#tickerResults') && e.target !== $('feelTicker')) $('tickerResults').hidden = true;
  });
  var tickerExpanded = false;
  function renderTickerResults(q) {
    var box = $('tickerResults');
    q = (q || '').trim().toUpperCase();
    var all = Object.keys(PAIRS).map(function (k) { return PAIRS[k]; });
    var matches = all.filter(function (p) {
      var t = p.etf.replace(/\.L$/, '');
      return !q || t.indexOf(q) === 0 || t.indexOf(q) >= 0 || (p.name && p.name.indexOf(q) >= 0) || p.group === q;
    }).sort(function (a, b) {
      var at = a.etf.replace(/\.L$/, ''), bt = b.etf.replace(/\.L$/, '');
      return (at.indexOf(q) === 0 ? 0 : 1) - (bt.indexOf(q) === 0 ? 0 : 1) || at.localeCompare(bt);
    });
    if (!matches.length) { box.hidden = true; box.innerHTML = ''; return; }
    var shown = tickerExpanded ? matches : matches.slice(0, 2);
    box.innerHTML = shown.map(function (p) {
      return '<button type="button" class="ticker-item" data-ticker="' + p.etf + '"><b>' + p.etf.replace(/\.L$/, '') + '</b>' +
        '<span>' + p.group + ' · ' + (p.name || p.under) + ' ' + p.lev + '배 · ' + (p.since || '').slice(0, 7) + '~</span></button>';
    }).join('') + (!tickerExpanded && matches.length > 2
      ? '<button type="button" class="ticker-more" id="tickerMoreBtn" aria-label="종목 더 보기">⋯</button>' : '');
    box.hidden = false;
    box.querySelectorAll('.ticker-item').forEach(function (b) {
      b.addEventListener('mousedown', function (e) {
        e.preventDefault();
        box.hidden = true; tickerExpanded = false;
        selectPreset(b.dataset.ticker);
      });
    });
    var more = $('tickerMoreBtn');
    if (more) more.addEventListener('mousedown', function (e) {
      e.preventDefault();
      tickerExpanded = true;
      renderTickerResults($('feelTicker').value);
    });
  }
  var tickerMouseFocus = false, tickerWasOpen = false;
  $('feelTicker').addEventListener('mousedown', function () {
    tickerMouseFocus = true;
    tickerWasOpen = !$('tickerResults').hidden;
  });
  $('feelTicker').addEventListener('focus', function () {
    if (tickerMouseFocus) { tickerMouseFocus = false; return; }
    tickerExpanded = false;
    renderTickerResults($('feelTicker').value);
  });
  $('feelTicker').addEventListener('click', function () {
    if (tickerWasOpen) { $('tickerResults').hidden = true; tickerExpanded = false; }
    else { tickerExpanded = false; renderTickerResults($('feelTicker').value); }
    tickerWasOpen = false;
  });
  document.querySelectorAll('#dateModeToggle button').forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault();
      state.dateMode = b.dataset.dateMode;
      renderAll();
    });
  });
  function onDateChange(v) {
    if (!v) return;
    var pair = PAIRS[state.preset];
    var o = pair && HIST && HIST.symbols[pair.etf];
    if (o && v < o.start) v = o.start; // 상장 전 날짜는 상장일로 제한 (가짜 데이터 없음)
    if (o && v > o.end) v = o.end;
    state.buyDate = v; markDirty();
    state.manual = false;
    state.feelExample = false;
    applyAuto();
    renderAll(); queueTrack('feel');
  }
  $('feelDate').addEventListener('change', function () { onDateChange($('feelDate').value); });
  $('feelDate').addEventListener('input', function () { onDateChange($('feelDate').value); });
  $('feelMonth').addEventListener('change', function () {
    if ($('feelMonth').value) onDateChange($('feelMonth').value + '-01');
  });
  document.querySelectorAll('#feelTaxToggle button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.feelTaxMode = b.dataset.feelTax;
      state.manual = true;
      renderAll();
    });
  });
  $('calcBtn').addEventListener('click', function () {
    if (!inputsValid()) return;
    state.calculated = true; state.dirty = false;
    applyAuto(); renderAll(); queueTrack('feel');
  });
  $('feelExampleBtn').addEventListener('click', function () {
    state.preset = 'TQQQ'; state.ticker = 'TQQQ'; state.manual = false; state.feelExample = true;
    state.buyDate = '2024-01-02'; state.dateMode = 'month';
    $('feelBuy').value = '1000';
    applyAuto(); renderAll();
  });
  $('feelResetBtn').addEventListener('click', function () {
    state.feelExample = false; state.manual = false;
    $('feelBuy').value = '';
    applyAuto(); renderAll();
  });
  $('evenRange').addEventListener('input', function () { state.linked.even = false; $('evenLoss').value = $('evenRange').value; renderAll(); });
  document.querySelectorAll('#taxCurrencyToggle button').forEach(function (b) {
    b.addEventListener('click', function () {
      var next = b.dataset.taxCurrency;
      if (next === state.taxCurrency) return;
      var fx = val('taxRate') || 1400;
      $('taxGain').value = next === 'USD'
        ? String(Math.round(man('taxGain') / fx * 100) / 100)
        : String(Math.round(val('taxGain') * fx / 10000 * 10) / 10);
      state.taxCurrency = next;
      markTaxCurrency(); renderAll();
      track('tax_currency_toggle', { tab: 'tax', currency: next });
    });
  });
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var r = last[b.dataset.copy];
      if (!r) return;
      var copyTicker = (state.ticker || '').replace(/\.L$/, '');
      var copyText = r.text + '\n너도 계산해봐 https://hodlplaza.com/calc/' + (copyTicker ? '?t=' + encodeURIComponent(copyTicker) : '');
      window.HodlShare.copyText(copyText).then(function (ok) {
        toast(ok ? L.copied : L.copyFail);
        track('result_copy', { tab: b.dataset.copy, result: ok ? 'ok' : 'fail' });
      });
    });
  });
  document.querySelectorAll('[data-card]').forEach(function (b) {
    b.addEventListener('click', function () {
      var r = last[b.dataset.card];
      if (r) { window.HodlShare.downloadCard(r.title, r.lines); track('card_download', { tab: b.dataset.card }); }
    });
  });
  $('linkCopyBtn').addEventListener('click', function () {
    window.HodlShare.copyText('https://hodlplaza.com/calc/').then(function (ok) {
      toast(ok ? L.linkCopied : L.copyFail);
      track('link_copy', { tab: state.tab, result: ok ? 'ok' : 'fail' });
    });
  });
  $('feelGateResetBtn').addEventListener('click', function () {
    state.preset = 'CUSTOM'; state.ticker = ''; state.buyDate = '';
    state.calculated = false; state.dirty = false; state.manual = false; state.feelExample = false;
    state.feelTaxMode = 'pre'; state.avgTouched = false;
    state.linked = { lev: true, even: true, avg: true, tax: true };
    autoData = null;
    last = {};
    [
      'feelTicker', 'feelBuy', 'feelDate', 'feelMonth',
      'feelManualUnder', 'feelManualLev', 'feelManualCur', 'feelManualDiv',
      'feelUnder', 'feelLev', 'feelYears', 'feelCur', 'feelDiv',
      'levPrincipal', 'levDays', 'levVol', 'levRet',
      'evenLoss', 'avgQ1', 'avgA1', 'avgQ2', 'avgP2', 'avgCur', 'taxGain'
    ].forEach(function (id) { $(id).value = ''; });
    $('tickerResults').hidden = true; tickerExpanded = false;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    renderAll();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  });
  var plazaCard = document.querySelector('.plaza-card');
  if (plazaCard) plazaCard.addEventListener('click', function () { track('plaza_click', { tab: state.tab }); });
  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (state.tab === 'lev') renderLev();
      if (state.tab === 'feel') renderFeel();
    }, 150);
  });

  /* ---------- 초기화 ---------- */
  $('taxGuide').innerHTML = L.taxGuide.map(function (s) { return '<li>' + s + '</li>'; }).join('');
  restore();
  markTaxCurrency();
  applyAuto();
  renderAll();
  setTab(state.tab);
})();
