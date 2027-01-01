'use strict';
/* hodl-calc UI: 실체감(원가+날짜 실데이터) · 감쇠 · 본전 · 물타기 · 양도세
   금액 입력은 KR 만 원 / EN 달러($) 단위, 내부 계산은 KR 원 / EN 달러 단위. */
(function () {
  var LANG = 'ko';
  try {
    var savedLang = localStorage.getItem('hodlLang') || localStorage.getItem('hodl-calc-lang');
    if (savedLang === 'en') LANG = 'en';
    else if (savedLang === 'jp' || savedLang === 'ja') LANG = 'jp';
  } catch (e) { /* 무시 */ }
  var L = window.HODL_LANG[LANG];
  function T(ko, en, jp) { return LANG === 'jp' ? (jp != null ? jp : en) : (LANG === 'en' ? en : ko); }
  function isUsdLang() { return LANG !== 'ko'; } // EN/JP 금액 입력은 달러($), KR 만 원
  var NAME_EN = { '반도체지수':'Semis index','반도체':'Semiconductors','기술주':'Tech','미국채':'US Treasuries','테슬라':'Tesla','엔비디아':'NVIDIA','코인베이스':'Coinbase','러셀2000':'Russell 2000','다우':'Dow','금융':'Financials','구글':'Google','넷플릭스':'Netflix','로빈후드':'Robinhood','리게티':'Rigetti','리츠':'REITs','마이크로소프트':'Microsoft','마이크론':'Micron','메타':'Meta','바이오':'Biotech','브라질':'Brazil','신흥국':'Emerging mkts','아마존':'Amazon','아이온큐':'IonQ','알리바바':'Alibaba','애플':'Apple','비트코인':'Bitcoin','슈퍼마이크로':'Super Micro','비트코인/이더리움':'BTC/ETH','이더리움':'Ethereum' };
  var GROUP_EN = { '지수':'Index','단일':'Single','영국장':'London' };
  var NAME_JP = { '반도체지수':'半導体指数','반도체':'半導体','기술주':'テック株','미국채':'米国債','테슬라':'テスラ','엔비디아':'NVIDIA','코인베이스':'Coinbase','러셀2000':'ラッセル2000','다우':'ダウ','금융':'金融','구글':'Google','넷플릭스':'Netflix','로빈후드':'Robinhood','리게티':'Rigetti','리츠':'REIT','마이크로소프트':'Microsoft','마이크론':'Micron','메타':'Meta','바이오':'バイオ','브라질':'ブラジル','신흥국':'新興国','아마존':'Amazon','아이온큐':'IonQ','알리바바':'Alibaba','애플':'Apple','비트코인':'ビットコイン','슈퍼마이크로':'Super Micro','비트코인/이더리움':'BTC/ETH','이더리움':'イーサリアム' };
  var GROUP_JP = { '지수':'指数','단일':'個別株','영국장':'ロンドン市場' };
  function locName(n) {
    if (LANG === 'jp') return NAME_JP[n] || NAME_EN[n] || n;
    return LANG === 'en' && NAME_EN[n] ? NAME_EN[n] : n;
  }
  function locGroup(g) {
    if (LANG === 'jp') return GROUP_JP[g] || GROUP_EN[g] || g;
    return LANG === 'en' ? (GROUP_EN[g] || g) : g;
  }
  function pairName(pair) { return locName(pair.name || UNDER_NAME[pair.under] || pair.under); }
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
  function man(id) { return isUsdLang() ? val(id) : val(id) * 10000; } // KR 만 원->원, EN/JP 달러 그대로
  function toInput(amount) { return isUsdLang() ? String(Math.round(amount)) : String(Math.round(amount / 1000) / 10); }
  var MONEY_FIELDS = ['feelBuy', 'detailBuy', 'feelCur', 'feelDiv', 'feelManualCur', 'feelManualDiv', 'levPrincipal', 'avgA1', 'avgP2', 'avgCur'];
  function convertMoneyFields(from, to) {
    if (from === to) return;
    if (from !== 'ko' && to !== 'ko') return; // EN<->JP 둘 다 달러라 환산 없음
    var fx = val('taxRate') || 1400;
    MONEY_FIELDS.forEach(function (id) {
      if ($(id).value === '') return;
      var v = val(id);
      $(id).value = to !== 'ko' ? String(Math.round(v * 10000 / fx)) : String(Math.round(v * fx / 1000) / 10);
    });
  }
  function pct(rate, digits) {
    var v = rate * 100;
    return (v > 0 ? '+' : '') + v.toFixed(digits == null ? 1 : digits) + '%';
  }
  function signedWon(n) { return (n > 0 ? '+' : '') + won(n); }
  // 카드용: 큰 수익률은 소수점 떼고 천 단위 쉼표 (+25,626%)
  function cardPct(rate) {
    var v = rate * 100;
    var t = Math.abs(v) >= 1000 ? Math.round(v).toLocaleString(LANG === 'jp' ? 'ja-JP' : (LANG === 'en' ? 'en-US' : 'ko-KR')) : v.toFixed(1);
    return (v > 0 ? '+' : '') + t + '%';
  }
  function cls(rate) { return rate > 0.00005 ? 'up' : (rate < -0.00005 ? 'down' : 'flat'); }
  // 원 금액 -> 만 원/억 표기
  function won(n) {
    var sign = n < 0 ? '-' : '';
    var a = Math.abs(n);
    if (isUsdLang()) {
      if (a >= 1e6) return sign + '$' + (Math.round(a / 1e4) / 100).toLocaleString('en-US') + 'M';
      return sign + '$' + Math.round(a).toLocaleString('en-US');
    }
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
  function wonKrw(n) {
    if (LANG === 'ko') return won(n);
    if (LANG === 'jp') {
      var sgn = n < 0 ? '-' : '', aa = Math.abs(n);
      if (aa >= 1e8) return sgn + (Math.round(aa / 1e7) / 10).toLocaleString('ja-JP') + '億ウォン';
      if (aa >= 1e4) return sgn + (Math.round(aa / 1e3) / 10).toLocaleString('ja-JP') + '万ウォン';
      return sgn + Math.round(aa).toLocaleString('ja-JP') + 'ウォン';
    }
    var sign = n < 0 ? '-' : '', a = Math.abs(n);
    if (a >= 1e6) return sign + (Math.round(a / 1e5) / 10).toLocaleString('en-US') + 'M KRW';
    if (a >= 1e3) return sign + (Math.round(a / 100) / 10).toLocaleString('en-US') + 'K KRW';
    return sign + Math.round(a).toLocaleString('en-US') + ' KRW';
  }
  function taxMoney(krwAmount) { return isUsdLang() ? won(krwAmount / (val('taxRate') || 1400)) : won(krwAmount); }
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
      $('feelCur').value = toInput(a.curWon);
      $('feelDiv').value = toInput(a.divWon);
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
        dateMode: state.dateMode, buyDate: state.buyDate, ticker: state.ticker, lang: LANG, fields: {}
      };
      Object.keys(FIELDS).concat(FEEL_FIELDS).forEach(function (id) { data.fields[id] = $(id).value; });
      localStorage.setItem(LS_KEY, JSON.stringify(data));
      try { localStorage.setItem('hodl-calc-lang', LANG); } catch (e2) { /* 무시 */ }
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
        if (data.lang && data.lang !== LANG) convertMoneyFields(data.lang, LANG);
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
      if (id === 'taxGain') {
        el.textContent = !val(id) ? '' : (state.taxCurrency === 'USD'
          ? '= $' + val(id).toLocaleString('en-US')
          : '= ' + wonKrw(val(id) * 10000));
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
    btn.textContent = state.dirty && !state.calculated ? L.calcAgain : L.calcBtn;
    $('feelResults').hidden = !state.calculated;
    $('tabsNav').classList.toggle('pre-calc', !state.calculated);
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
      $('feelRangeNote').textContent = LANG === 'jp'
        ? pair.etf.replace(/\.L$/, '') + ' 上場 ' + o.start + 'から選択可能 · ' + pairName(pair) + ' · 配当税引後合算 · 週次終値'
        : (LANG === 'en'
          ? pair.etf.replace(/\.L$/, '') + ' listed ' + o.start + ' · ' + pairName(pair) + ' · dividends after tax · weekly closes'
          : pair.etf.replace(/\.L$/, '') + ' 상장 ' + o.start + '부터 선택 가능 · ' + (pair.name || UNDER_NAME[pair.under] || pair.under) + ' · 배당 세후 합산 · 주간 종가');
      $('levAutoNote').textContent = LANG === 'jp'
        ? '「本当の収益?」タブの入力基準で固定表示です (' + pair.etf.replace(/\.L$/, '') + ' · ' + state.buyDate + ' 購入想定)。'
        : (LANG === 'en'
          ? 'Fixed to your Real return? inputs (' + pair.etf.replace(/\.L$/, '') + ' · bought ' + state.buyDate + ').'
          : '진짜 수익? 탭 입력 기준 고정 표시입니다 (' + pair.etf.replace(/\.L$/, '') + ' · ' + state.buyDate + ' 매수 가정).');
    } else {
      $('feelRangeNote').textContent = '';
      $('levAutoNote').textContent = T('진짜 수익? 탭에서 종목·원가·날짜를 넣고 계산하면 여기에 표시됩니다.', 'Enter ticker, cost and date in Real return? and run it — results show here.', '「本当の収益?」タブで銘柄・原価・日付を入れて計算するとここに表示されます。');
    }
    if (document.activeElement !== $('feelDate')) $('feelDate').value = state.buyDate;
    if (document.activeElement !== $('feelMonth')) $('feelMonth').value = state.buyDate ? state.buyDate.slice(0, 7) : '';
    var dateEmpty = !state.buyDate;
    $('feelDate').classList.toggle('is-empty', dateEmpty);
    $('feelMonth').classList.toggle('is-empty', dateEmpty);
    var datePh = $('feelDatePlaceholder');
    datePh.hidden = !dateEmpty;
    datePh.textContent = state.dateMode === 'date' ? L.pickDate : L.pickMonth;
  }
  function setTab(tab) {
    if (!$('panel-' + tab) || !state.calculated) tab = 'feel';
    state.tab = tab;
    document.querySelectorAll('.tabs .tab').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tab || (b.id === 'moreTabBtn' && (tab === 'avg' || tab === 'tax' || tab === 'detail')));
    });
    $('moreTabBtn').textContent = tab === 'avg' ? L.tabAvg + ' ▾' : (tab === 'tax' ? L.tabTax + ' ▾' : (tab === 'detail' ? (L.tabDetail || '상세 매매') + ' ▾' : L.tabMore));
    $('moreMenu').hidden = true;
    $('moreTabBtn').setAttribute('aria-expanded', 'false');
    document.querySelectorAll('.panel').forEach(function (p) { p.classList.toggle('active', p.id === 'panel-' + tab); });
    if (tab === 'lev') renderLev();
    if (tab === 'feel') renderFeel();
    if (tab === 'detail') detailRender();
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
        var shares = isUsdLang() ? man('feelBuy') / a.buyE.close : man('feelBuy') / (a.buyE.close * fx);
        $('avgQ1').value = String(Math.round(shares * 100) / 100);
        $('avgA1').value = isUsdLang() ? String(Math.round(a.buyE.close * 100) / 100) : String(Math.round(a.buyE.close * fx / 100) / 100);
        $('avgCur').value = isUsdLang() ? String(Math.round(a.lastE.close * 100) / 100) : String(Math.round(a.lastE.close * fx / 100) / 100);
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
      var gainAmt = r.currentAmount - r.buyAmount; // 가격 차익만 (배당 제외), KR 원 / EN 달러
      var gainKrw = isUsdLang() ? gainAmt * (val('taxRate') || 1400) : gainAmt;
      $('taxGain').value = state.taxCurrency === 'USD'
        ? String(Math.round(gainKrw / (val('taxRate') || 1400) * 100) / 100)
        : String(Math.round(gainKrw / 1000) / 10);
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
  function fmtBuyDate(dateStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
    if (!m) return dateStr || '';
    if (LANG === 'en') return m[1] + '-' + m[2] + '-' + m[3];
    if (LANG === 'jp') return m[1] + '年' + Number(m[2]) + '月' + Number(m[3]) + '日';
    return m[1] + '년 ' + Number(m[2]) + '월 ' + Number(m[3]) + '일';
  }
  function buyDatePill() {
    var d = autoData ? autoData.buyE.date : state.buyDate;
    if (!d) return '';
    var text = T('매수 ', 'Bought ', '購入 ') + fmtBuyDate(d);
    if (autoData) {
      var months = Math.round(autoData.days / 30.44);
      var hold = months >= 12
        ? Math.floor(months / 12) + T('년 ', 'y ', '年 ') + (months % 12 ? (months % 12) + T('개월', 'm', 'か月') : '')
        : months + T('개월', 'm', 'か月');
      text += T(' · ', ' · held ', ' · ') + hold.trim() + T(' 보유', '', ' 保有');
    }
    return text;
  }
  function feelSeries() {
    var a = autoData;
    if (!a) return null;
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
    return { actual: actual, expected: expected, under: under };
  }
  function drawFeelChart(r) {
    var canvas = $('feelChart'), legend = $('feelLegend');
    var a = autoData;
    var ser = (a && r.valid) ? feelSeries() : null;
    if (!ser) { canvas.style.display = 'none'; legend.innerHTML = ''; return; }
    canvas.style.display = '';
    window.HodlChart.drawLines(canvas, [
      { color: '#f7931a', endColor: r.totalRate >= 0 ? (LANG === 'en' ? '#35c759' : '#ff5c5c') : (LANG === 'en' ? '#ff5c5c' : '#4da3ff'), points: ser.actual },
      { color: '#8b95a7', points: ser.expected, dash: [5, 4] },
      { color: '#4da3ff', points: ser.under }
    ], [a.buyE.date, a.lastE.date]);
    legend.innerHTML =
      '<span><i style="background:#f7931a"></i>' + T('내 레버 실제(배당 합침)', 'My leverage (incl. div)', '自分のレバ実績（配当込み）') + '</span>' +
      '<span><i style="background:#8b95a7"></i>' + T('단순 배수 기대', 'Simple multiple', '単純倍率の期待') + '</span>' +
      '<span><i style="background:#4da3ff"></i>' + pairName(a.pair) + '</span>';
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
    var name = state.preset === 'CUSTOM' ? (state.ticker || T('직접 입력', 'Manual', '手動入力')) : state.preset.replace(/\.L$/, '');
    if (!r.valid) {
      $('feelKiller').textContent = '';
      $('feelSimpleResult').innerHTML = '<div class="feel-simple-card"><span class="k">' + T('원가를 입력해 주세요', 'Enter your cost', '原価を入力してください') + '</span></div>';
      $('feelBubble').textContent = '';
      drawFeelChart(r);
      $('feelResult').innerHTML = T('원가를 입력하면 배당 포함 실체감이 나옵니다.', 'Enter your cost to see the real, dividend-included result.', '原価を入れると配当込みの実感が出ます。');
      $('feelBars').innerHTML = ''; $('feelSummary').textContent = '';
      last.feel = { title: T('실체감', 'Real return', '実感'), lines: [T('원가를 입력해 주세요.', 'Enter your cost.', '原価を入力してください。')], text: T('[레버 계산기] 실체감\n원가를 입력해 주세요.', '[Lever Calculator] Real return\nEnter your cost.', '[レバ計算機] 実感\n原価を入力してください。') };
      return;
    }
    if (r.hasUnderlying) {
      var expRate = Math.max(-1, r.expectedRate);
      var diff = Math.round((expRate - r.totalRate) * 100);
      $('feelKiller').textContent = (state.feelExample ? T('예시: ', 'Example: ', '例: ') : '') + (diff <= 0
        ? T('원래 ' + pct(expRate, 0) + '여야 했는데 → 진짜 ' + pct(r.totalRate, 0) + '예요! (더 녹은 거 없음!)',
            'Should have been ' + pct(expRate, 0) + ' → really ' + pct(r.totalRate, 0) + '! (no extra melt!)', '本来 ' + pct(expRate, 0) + ' のはずが → 本当は ' + pct(r.totalRate, 0) + '！（余分に溶けた分なし！）')
        : T('원래 ' + pct(expRate, 0) + '여야 했는데 → 진짜 ' + pct(r.totalRate, 0) + ' 됐어요! (차이 딱 ' + diff + '%)',
            'Should have been ' + pct(expRate, 0) + ' → really ' + pct(r.totalRate, 0) + '! (gap: ' + diff + '%)', '本来 ' + pct(expRate, 0) + ' のはずが → 本当は ' + pct(r.totalRate, 0) + ' になりました！（差はちょうど ' + diff + '%）'));
    } else {
      $('feelKiller').textContent = (state.feelExample ? T('예시: ', 'Example: ', '例: ') : '') + T('배당까지 합친 진짜 숫자를 보세요!', 'See the real number, dividends included!', '配当まで合わせた本当の数字を見てください！');
    }
    var realMoney = r.currentAmount + r.dividendNet;
    $('feelSimpleResult').innerHTML =
      '<div class="feel-simple-card"><span class="k">' + T('화면 평가액', 'On-screen value', '画面評価額') + '</span><span class="v">' + won(r.currentAmount) + '</span></div>' +
      '<div class="feel-simple-card"><span class="k">' + T('배당 합친 내 돈', 'My money incl. div', '配当込みの自分のお金') + '</span><span class="v">' + won(realMoney) + '</span></div>' +
      '<div class="feel-simple-card hero">' +
      '<span class="pair"><span class="k">' + T('이론상 손익', 'Theory P/L', '理論上の損益') + '</span><span class="v ' + (r.hasUnderlying ? cls(Math.max(-1, r.expectedRate)) : 'flat') + '">' + (r.hasUnderlying ? pct(Math.max(-1, r.expectedRate)) : '—') + '</span>' +
      '<span class="amt ' + (r.hasUnderlying ? cls(Math.max(-1, r.expectedRate)) : 'flat') + '">' + (r.hasUnderlying ? signedWon(r.buyAmount * Math.max(-1, r.expectedRate)) : '') + '</span></span>' +
      '<span class="pair"><span class="k">' + T('진짜 손익', 'Real P/L', '本当の損益') + '</span><span class="v ' + cls(r.totalRate) + '">' + pct(r.totalRate) + '</span>' +
      '<span class="amt ' + cls(r.totalRate) + '">' + signedWon(realMoney - r.buyAmount) + '</span></span></div>';
    $('feelBubble').innerHTML = (PAIRS[state.preset] && PAIRS[state.preset].lev < 0 ? '<span class="line inv-warn">⚠ ' + T('인버스 ' + PAIRS[state.preset].lev + '배 — 매일 리셋이라 장기 보유하면 녹아요', 'Inverse ' + PAIRS[state.preset].lev + 'x — resets daily, melts if held long', 'インバース ' + PAIRS[state.preset].lev + '倍 — 毎日リセットなので長期保有すると溶けます') + '</span>' : '') + (autoData && PAIRS[state.preset]
      ? '<span class="line">' + autoData.buyE.date + T(' 종가 매수 → ', ' close buy → ', ' 終値で購入 → ') + autoData.lastE.date + T(' 종가', ' close', ' 終値') + '</span>' +
        '<span class="line">' + T('누적 배당(세후) ', 'Dividends after tax ', '累計配当（税引後） ') + won(r.dividendNet) + T(' 합산', ' included', ' 合算') + '</span>'
      : (r.dividendNet > 0
        ? T('화면엔 ' + pct(r.priceRate) + '처럼 보이지만 배당 합치면 진짜론 ' + pct(r.totalRate) + '예요!',
            'On screen it looks like ' + pct(r.priceRate) + ', but with dividends it is really ' + pct(r.totalRate) + '!', '画面では ' + pct(r.priceRate) + ' に見えますが、配当を合わせると本当は ' + pct(r.totalRate) + ' です！')
        : T('받은 배당이 없어서 화면 숫자가 곧 진짜 손익이에요.', 'No dividends received, so the on-screen number is your real P/L.', '受け取った配当がないので画面の数字がそのまま本当の損益です。')));
    if (state.calculated && state.tab === 'feel') drawFeelChart(r);
    var cagrText = r.cagrRate == null ? '—' : pct(r.cagrRate);
    var evenText = r.breakEvenRate == null ? '—'
      : (r.breakEvenRate <= 0 ? T('이미 배당 포함 본전 이상', 'Already above break-even incl. div', 'すでに配当込みで元本以上') : pct(r.breakEvenRate) + T(' 더 올라야 본전', ' more to break even', ' 上がれば元本'));
    $('feelResult').innerHTML =
      '<span class="row-line">' + name + T(' · 배당 포함 총수익률', ' · total return incl. div', ' · 配当込みトータルリターン') + '</span>' +
      '<span class="big ' + cls(r.totalRate) + '">' + pct(r.totalRate) + '</span><br>' +
      T('가격 손익률 ', 'Price return ', '価格損益率 ') + '<b class="' + cls(r.priceRate) + '">' + pct(r.priceRate) + '</b> · ' + T('배당순액 ', 'Net div ', '配当純額 ') + '<b class="nowrap">' + won(r.dividendNet) + '</b><br>' +
      T('배당이 메운 몫 ', 'Div offset ', '配当が埋めた分 ') + '<b>' + ppText(r.dividendPp) + '</b> · ' + T('연환산 ', 'CAGR ', '年換算 ') + '<b>' + cagrText + '</b><br>' +
      T('본전까지 ', 'To break-even ', '元本まで ') + '<b>' + evenText + '</b>';
    var scale = Math.max(10, Math.abs(r.priceRate * 100), Math.abs(r.totalRate * 100),
      r.hasUnderlying ? Math.abs(r.expectedRate * 100) : 0);
    var bars = '<div class="bar-block">' + barRow(T('가격 손익률', 'Price return', '価格損益率'), r.priceRate, scale) +
      barRow(T('배당 포함 총수익률', 'Total incl. div', '配当込みトータルリターン'), r.totalRate, scale) + '</div>';
    var meltLine = '';
    if (r.hasUnderlying) {
      bars += '<div class="bar-block">' + barRow(T('기대 배수 수익률', 'Expected multiple', '期待倍率リターン'), r.expectedRate, scale) +
        barRow(T('실제 가격 수익률', 'Actual price', '実際の価格リターン'), r.priceRate, scale) +
        barRow(T('배당 포함 총수익률', 'Total incl. div', '配当込みトータルリターン'), r.totalRate, scale) + '</div>';
      meltLine = T('녹은 차이 (실제−기대) ', 'Melt gap (actual−expected) ', '溶けた差（実際−期待） ') + ppText(r.meltPp) + '.';
    }
    $('feelBars').innerHTML = bars;
    var summary = name + T(', 가격으로는 ', ': price ', '、価格では ') + pct(r.priceRate) + T(', 배당까지 합치면 ', ', with dividends ', '、配当まで合わせると ') + pct(r.totalRate) + T('입니다.', '.', 'です。') +
      (meltLine ? ' ' + meltLine : '');
    $('feelSummary').textContent = summary;
    last.feel = {
      card: (function () {
        var ser = feelSeries();
        return {
          kicker: name + (PAIRS[state.preset] && PAIRS[state.preset].lev < 0 ? T(' 인버스 ' + PAIRS[state.preset].lev + '배', ' Inverse ' + PAIRS[state.preset].lev + 'x', ' インバース ' + PAIRS[state.preset].lev + '倍') : '') + T(' · 배당 포함 진짜 수익', ' · real return incl. div', ' · 配当込みの本当の収益'),
          hero: cardPct(r.totalRate),
          sub: won(r.buyAmount) + ' → ' + won(realMoney),
          tone: cls(r.totalRate),
          date: buyDatePill(),
          chart: ser ? {
            lines: [
              { color: '#f7931a', endColor: r.totalRate >= 0 ? (LANG === 'en' ? '#35c759' : '#ff5c5c') : (LANG === 'en' ? '#ff5c5c' : '#4da3ff'), label: T('내 돈(배당 포함)', 'Mine incl. div', '自分のお金（配当込み）'), main: true, points: ser.actual },
              { color: '#8b95a7', label: T('단순 배수 기대', 'Simple multiple', '単純倍率の期待'), dash: [7, 7], points: ser.expected },
              { color: '#4da3ff', label: pairName(autoData.pair), points: ser.under }
            ],
            xLabels: [autoData.buyE.date, autoData.lastE.date]
          } : null
        };
      })(),
      title: name + T(' 실체감 ', ' real ', ' 実感 ') + pct(r.totalRate) + T(' (배당 포함)', ' (incl. div)', '（配当込み）'),
      lines: [
        T('원가 ', 'Cost ', '原価 ') + won(r.buyAmount) + T(' · 화면 평가액 ', ' · on-screen ', ' · 画面評価額 ') + won(r.currentAmount) + T(' · 배당 합친 내 돈 ', ' · incl. div ', ' · 配当込みの自分のお金 ') + won(realMoney),
        T('가격 손익률 ', 'Price return ', '価格損益率 ') + pct(r.priceRate) + T(' · 배당순액 ', ' · net div ', ' · 配当純額 ') + won(r.dividendNet),
        summary
      ]
    };
    last.feel.text = T('[레버 계산기] ', '[Lever Calculator] ', '[レバ計算機] ') + last.feel.title + '\n' + last.feel.lines.join('\n');
  }

  /* ---------- 감쇠 ---------- */
  function renderLev() {
    var sim = Calc.leverageSimulation({
      principal: man('levPrincipal'), days: val('levDays'),
      volatility: val('levVol') / 100, totalReturn: val('levRet') / 100
    });
    var names = { 1: L.base, 2: L.lev2, 3: L.lev3 };
    $('levCards').innerHTML = [1, 2, 3].map(function (lv) {
      var r = sim.results[lv];
      return '<div class="lev-card' + (lv === state.highlight ? ' hl' : '') + '">' +
        '<div class="lv" style="color:' + window.HodlChart.COLORS[lv] + '">' + names[lv] + '</div>' +
        '<div class="fin">' + won(r.final) + '</div>' +
        '<div class="ret ' + cls(r.returnRate) + '">' + pct(r.returnRate) + '</div>' +
        '<div class="decay">' + T('감쇠손실', 'Decay loss', '減衰損失') + '<br>' + (lv === 1 ? '—' : won(r.decayLoss)) + '</div></div>';
    }).join('');
    if (state.tab === 'lev') window.HodlChart.draw($('levChart'), sim.series, state.highlight);
    var hl = sim.results[state.highlight], one = sim.results[1];
    $('answer-lev').innerHTML = T('오르내림 반복으로 녹은 돈은 약 ', 'Money melted by repeated swings: about ', '上下の繰り返しで溶けたお金は約 ') + '<span class="' + (hl.decayLoss > 0 ? 'down' : 'up') + '">' + won(Math.abs(hl.decayLoss)) + '</span>' + T('이에요.', '.', 'です。');
    var summary = (state.preset === 'CUSTOM' ? T('직접', 'Manual', '手動') : state.preset) + T(' 기준: ', ': after ', ' 基準: ') + sim.days + T('일 뒤 ', ' days ', '日後 ') +
      won(hl.final) + ' (' + pct(hl.returnRate) + ')' + T(', 기초는 ', ', base ', '、原資産は ') + pct(one.returnRate) +
      T('. 감쇠로 단순계산보다 ', '. Decay vs simple math: ', '。減衰で単純計算より ') + won(Math.abs(hl.decayLoss)) + ' ' + (hl.decayLoss >= 0 ? T('덜 벌었습니다.', 'less earned.', '少なく稼ぎました。') : T('더 벌었습니다(추세 구간).', 'more earned (trending).', '多く稼ぎました（トレンド区間）。'));
    $('levSummary').textContent = summary;
    last.lev = {
      card: {
        kicker: names[state.highlight] + ' · ' + sim.days + T('일 뒤', ' days later', '日後'),
        hero: cardPct(hl.returnRate),
        sub: won(sim.principal) + ' → ' + won(hl.final),
        tone: cls(hl.returnRate),
        date: buyDatePill(),
        chart: {
          lines: [1, 2, 3].map(function (lv) {
            return {
              color: window.HodlChart.COLORS[lv], label: names[lv], main: lv === state.highlight,
              points: (sim.series[lv] || []).map(function (v, i) { return { t: i, v: v }; })
            };
          }),
          xLabels: [T('0일', '0d', '0日'), sim.days + T('일', 'd', '日')]
        }
      },
      title: T('감쇠 ', 'Decay ', '減衰 ') + sim.days + T('일 뒤 ', 'd ', '日後 ') + pct(hl.returnRate),
      lines: [
        T('투자금 ', 'Investment ', '投資額 ') + won(sim.principal) + T(' · 변동성 ', ' · vol ', ' · ボラティリティ ') + $('levVol').value + T('%/일 · 기초 ', '%/day · base ', '%/日 · 原資産 ') + pct(sim.totalReturn),
        L.base + ' ' + won(one.final) + ' (' + pct(one.returnRate) + ')',
        L.lev2 + ' ' + won(sim.results[2].final) + ' (' + pct(sim.results[2].returnRate) + ') ' + T('감쇠 ', 'decay ', '減衰 ') + won(sim.results[2].decayLoss),
        L.lev3 + ' ' + won(sim.results[3].final) + ' (' + pct(sim.results[3].returnRate) + ') ' + T('감쇠 ', 'decay ', '減衰 ') + won(sim.results[3].decayLoss),
        summary
      ]
    };
    last.lev.text = T('[레버 계산기] ', '[Lever Calculator] ', '[レバ計算機] ') + last.lev.title + '\n' + last.lev.lines.join('\n');
  }

  /* ---------- 본전 / 물타기 / 양도세 ---------- */
  function renderEven() {
    var lossPct = Math.min(0, Math.max(-99, val('evenLoss')));
    var r = Calc.breakEven(lossPct / 100);
    var need = pct(r.requiredGainRate, r.requiredGainRate >= 1 ? 0 : 1);
    $('evenRange').value = Math.min(-10, Math.max(-80, lossPct));
    $('answer-even').innerHTML = lossPct >= 0
      ? T('배당까지 합치면 이미 본전 위예요. 🎉', 'With dividends you are already above break-even. 🎉', '配当まで合わせるとすでに元本の上です。🎉')
      : T('본전까지 <span class="up">', 'Needs <span class="up">', '元本まで <span class="up">') + need + T('</span> 더 올라야 해요.', '</span> more to break even.', '</span> 上がる必要があります。');
    var pair = PAIRS[state.preset];
    var lev = pair ? pair.lev : val('feelLev');
    var underName = pair ? locName(UNDER_NAME[pair.under] || pair.name || pair.under) : T('기초자산', 'Underlying', '原資産');
    var underLine = (lossPct < 0 && lev > 0)
      ? T('<br>기초자산(', '<br>Underlying (', '<br>原資産(') + underName + T(')이 이론상 <b class="up">', ') theoretically <b class="up">', ')が理論上 <b class="up">') + pct(r.requiredGainRate / lev, r.requiredGainRate / lev >= 1 ? 0 : 1) + T('</b> 오르면 본전이에요. (', '</b> up = break-even (', '</b> 上がれば元本です。(') + lev + T('배 기준)', 'x basis)', '倍基準)')
      : '';
    $('evenResult').innerHTML =
      (lossPct >= 0 ? T('배당 포함 진짜 손익이 플러스라 본전 회복이 필요 없어요.<br>', 'Real P/L incl. dividends is positive — no recovery needed.<br>', '配当込みの本当の損益がプラスなので元本回復は不要です。<br>') :
      T('손실 <b>', 'Loss <b>', '損失 <b>') + lossPct + T('%</b> → 원금 회복까지<br>', '%</b> → to recover principal<br>', '%</b> → 元本回復まで<br>')) +
      '<span class="big up">' + need + '</span><br>' +
      T('남은 돈은 원금의 ', 'Remaining: ', '残ったお金は元本の ') + Math.round(r.remainingRate * 100) + T('%입니다.', '% of principal.', '%です。') + underLine;
    var empathy = L.empathy(Math.abs(lossPct), need);
    $('evenEmpathy').textContent = empathy;
    last.even = {
      card: {
        kicker: lossPct + T('% 손실 → 본전까지', '% loss → break-even', '% 損失 → 元本まで'),
        hero: need,
        sub: T('남은 돈은 원금의 ', 'Remaining: ', '残ったお金は元本の ') + Math.round(r.remainingRate * 100) + '%',
        tone: 'up', date: buyDatePill()
      },
      title: lossPct + T('%에서 본전까지 ', '% to break-even ', '%から元本まで ') + need,
      lines: [T('남은 돈은 원금의 ', 'Remaining: ', '残ったお金は元本の ') + Math.round(r.remainingRate * 100) + T('%', '% of principal', '%'), underLine.replace(/<[^>]+>/g, ''), empathy].filter(Boolean)
    };
    last.even.text = T('[레버 계산기] ', '[Lever Calculator] ', '[レバ計算機] ') + last.even.title + '\n' + empathy;
  }
  function renderAvg() {
    var r = Calc.averagingDown({
      existingQty: val('avgQ1'), existingAvg: man('avgA1'),
      addQty: val('avgQ2'), addPrice: man('avgP2'), currentPrice: man('avgCur')
    });
    if (!(r.totalQty > 0 && man('avgCur') > 0 && r.totalCost > 0)) {
      $('avgResult').innerHTML = T('숫자를 넣어 주세요.', 'Enter numbers.', '数字を入れてください。');
      $('answer-avg').innerHTML = T('숫자를 넣어 주세요.', 'Enter numbers.', '数字を入れてください。');
      $('avgSummary').textContent = T('기존 보유·추가 매수·현재가를 넣으면 새 평단이 계산돼요.', 'Enter holdings, add amount and current price to get the new average.', '保有・追加購入・現在価格を入れると新しい平均単価が計算されます。');
      last.avg = { title: L.tabAvg, lines: [T('숫자를 넣어 주세요.', 'Enter numbers.', '数字を入れてください。')], text: T('[레버 계산기] 물타기\n숫자를 넣어 주세요.', '[Lever Calculator] Avg down\nEnter numbers.', '[レバ計算機] ナンピン\n数字を入れてください。') };
      return;
    }
    $('avgResult').innerHTML =
      T('새 평단 ', 'New average ', '新しい平均単価 ') + '<span class="big">' + won(r.newAvg) + '</span> ' +
      '<span class="' + cls(r.avgChangeRate) + '">(' + pct(r.avgChangeRate) + ')</span><br>' +
      T('총수량 <b>', 'Total shares <b>', '総数量 <b>') + r.totalQty.toLocaleString(LANG === 'jp' ? 'ja-JP' : (LANG === 'en' ? 'en-US' : 'ko-KR')) + T('</b> · 총투자금 <b>', '</b> · total cost <b>', '</b> · 総投資額 <b>') + won(r.totalCost) + '</b><br>' +
      T('현재 평가 <b>', 'Current value <b>', '現在評価 <b>') + won(r.currentValue) + T('</b> · 손익 ', '</b> · P/L ', '</b> · 損益 ') +
      '<span class="' + cls(r.pnlRate) + '"><b>' + won(r.pnlAmount) + ' (' + pct(r.pnlRate) + ')</b></span>';
    $('answer-avg').innerHTML = T('더 사면 새 평단은 <span class="', 'Buying more makes the new average <span class="', '追加で買うと新しい平均単価は <span class="') + cls(r.avgChangeRate) + '">' + won(r.newAvg) + '</span> (' + pct(r.avgChangeRate) + T(')가 돼요.', ').', ')になります。');
    var summary = r.pnlRate >= 0
      ? T('물타기 후 플러스 구간입니다. 평단 ', 'In profit after averaging down. Below the average ', 'ナンピン後はプラス区間です。平均単価 ') + won(r.newAvg) + T(' 아래로 내려오면 다시 마이너스입니다.', ' it turns negative again.', ' を下回ると再びマイナスです。')
      : T('본전까지 현재가에서 ', 'To break even, price must rise ', '元本まで現在価格から ') + pct(r.breakEvenGainRate) + T(' 올라야 합니다.', ' from here.', ' 上がる必要があります。');
    $('avgSummary').textContent = summary;
    last.avg = {
      card: {
        kicker: T('물타기 후 새 평단', 'New average after buying more', 'ナンピン後の新しい平均単価'),
        hero: won(r.newAvg),
        sub: T('손익 ', 'P/L ', '損益 ') + cardPct(r.pnlRate),
        tone: cls(r.pnlRate), date: buyDatePill()
      },
      title: T('새 평단 ', 'New average ', '新しい平均単価 ') + won(r.newAvg) + ' (' + pct(r.avgChangeRate) + ')',
      lines: [
        T('총수량 ', 'Total shares ', '総数量 ') + r.totalQty + T(' · 총투자금 ', ' · total cost ', ' · 総投資額 ') + won(r.totalCost),
        T('현재 평가 ', 'Current value ', '現在評価 ') + won(r.currentValue) + T(' · 손익 ', ' · P/L ', ' · 損益 ') + won(r.pnlAmount) + ' (' + pct(r.pnlRate) + ')',
        summary
      ]
    };
    last.avg.text = T('[레버 계산기] ', '[Lever Calculator] ', '[レバ計算機] ') + last.avg.title + '\n' + last.avg.lines.join('\n');
  }
  function usd(n) { return '$' + n.toLocaleString(LANG === 'jp' ? 'ja-JP' : (LANG === 'en' ? 'en-US' : 'ko-KR'), { maximumFractionDigits: 2 }); }
  function markTaxCurrency() {
    document.querySelectorAll('#taxCurrencyToggle button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.taxCurrency === state.taxCurrency);
    });
    $('taxGainLabel').textContent = state.taxCurrency === 'USD' ? L.taxGainUsd : L.taxGainKrw;
    $('taxRateLabel').textContent = L.taxRateLabel;
    $('taxRuleNote').hidden = LANG === 'ko';
    $('taxRuleNote').textContent = T('', '(Korea Tax Rule) Korean capital-gains tax rules apply.', '（韓国税制）韓国の譲渡税ルールが適用されます。');
  }
  function renderTax() {
    if ($('taxGain').value === '') {
      $('taxResult').innerHTML = T('숫자를 넣어 주세요.', 'Enter numbers.', '数字を入れてください。');
      $('answer-tax').innerHTML = T('숫자를 넣어 주세요.', 'Enter numbers.', '数字を入れてください。');
      last.tax = { title: L.tabTax, lines: [T('숫자를 넣어 주세요.', 'Enter numbers.', '数字を入れてください。')], text: T('[레버 계산기] 양도세\n숫자를 넣어 주세요.', '[Lever Calculator] Tax (Korea Tax Rule)\nEnter numbers.', '[レバ計算機] 譲渡税\n数字を入れてください。') };
      return;
    }
    var amountWon = state.taxCurrency === 'USD' ? val('taxGain') * val('taxRate') : val('taxGain') * 10000;
    var r = Calc.capitalGainsTax({ gain: amountWon });
    var fxLine = state.taxCurrency === 'USD'
      ? T('양도차익 <b>', 'Gain <b>', '譲渡益 <b>') + usd(val('taxGain')) + T('</b> × 환율 <b>', '</b> × FX <b>', '</b> × 為替 <b>') + val('taxRate').toLocaleString('ko-KR') + T('원</b> = <b>', ' KRW</b> = <b>', 'ウォン</b> = <b>') + (isUsdLang() ? wonKrw(r.gain) : won(r.gain)) + '</b><br>'
      : T('양도차익 <b>', 'Gain <b>', '譲渡益 <b>') + taxMoney(r.gain) + '</b><br>';
    $('taxResult').innerHTML = fxLine +
      T('기본공제 <b>', 'Deduction <b>', '基礎控除 <b>') + taxMoney(r.deduction) + T('</b> 차감 → 과세표준 <b>', '</b> → taxable <b>', '</b> 控除 → 課税標準 <b>') + taxMoney(r.taxable) + '</b> × 22%<br>' +
      T('예상 세금 ', 'Estimated tax ', '予想税金 ') + '<span class="big down">' + taxMoney(r.tax) + '</span><br>' +
      T('세후 차익 <b>', 'After-tax gain <b>', '税引後利益 <b>') + taxMoney(r.netGain) + T('</b> (실효세율 ', '</b> (effective ', '</b>（実効税率 ')+ pct(r.effectiveRate) + ')';
    $('answer-tax').innerHTML = r.gain <= 0
      ? T('지금 다 팔면 손실이라 세금은 0원이에요. 다른 이익과 합산하면 절세에 쓸 수 있어요.', 'Selling all now is a loss, so tax is 0. Offsetting other gains can save tax. (Korea Tax Rule)', '今全部売ると損失なので税金は0です。他の利益と合算すれば節税に使えます。（韓国税制）')
      : T('지금 다 팔면 세금은 약 <span class="down">', 'Selling all now, tax is about <span class="down">', '今全部売ると税金は約 <span class="down">') + taxMoney(r.tax) + T('</span>이에요.', '</span>. (Korea Tax Rule)', '</span>です。（韓国税制）');
    last.tax = {
      card: {
        kicker: T('예상 양도세', 'Estimated tax (Korea)', '予想譲渡税（韓国）'),
        hero: taxMoney(r.tax),
        sub: T('세후 차익 ', 'After-tax gain ', '税引後利益 ') + taxMoney(r.netGain),
        tone: 'down', date: buyDatePill()
      },
      title: T('양도차익 ', 'Gain ', '譲渡益 ') + taxMoney(r.gain) + T(' → 세금 ', ' → tax ', ' → 税金 ') + taxMoney(r.tax) + T('', ' (Korea Tax Rule)', '（韓国税制）'),
      lines: [
        T('과세표준 ', 'Taxable ', '課税標準 ') + taxMoney(r.taxable) + T(' (기본공제 250만 원 차감) × 22%', ' (KRW 2.5M deduction) × 22%', '（基礎控除250万ウォン控除）× 22%'),
        T('세후 차익 ', 'After-tax gain ', '税引後利益 ') + taxMoney(r.netGain) + T(' · 실효세율 ', ' · effective ', ' · 実効税率 ') + pct(r.effectiveRate),
        T('간이 계산이며 세무상담이 아닙니다.', 'Simplified estimate, not tax advice. (Korea Tax Rule)', '簡易計算であり税務相談ではありません。（韓国税制）')
      ]
    };
    last.tax.text = T('[레버 계산기] ', '[Lever Calculator] ', '[レバ計算機] ') + last.tax.title + '\n' + last.tax.lines.join('\n');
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
    var dtr = $('detailTickerResults');
    if (dtr && !dtr.hidden && !e.target.closest('#detailTickerResults') && e.target !== $('detailTicker')) dtr.hidden = true;
  });
  var tickerExpanded = false;
  function renderTickerResults(q, box, input) {
    box = box || $('tickerResults');
    input = input || $('feelTicker');
    q = (q || '').trim().toUpperCase();
    var all = Object.keys(PAIRS).map(function (k) { return PAIRS[k]; });
    var matches = all.filter(function (p) {
      var t = p.etf.replace(/\.L$/, '');
      return !q || t.indexOf(q) === 0 || t.indexOf(q) >= 0 || (p.name && p.name.indexOf(q) >= 0) || p.group === q;
    }).sort(function (a, b) {
      var at = a.etf.replace(/\.L$/, ''), bt = b.etf.replace(/\.L$/, '');
      return (at.indexOf(q) === 0 ? 0 : 1) - (bt.indexOf(q) === 0 ? 0 : 1) || (a.lev < 0 ? 1 : 0) - (b.lev < 0 ? 1 : 0) || at.localeCompare(bt);
    });
    if (!matches.length) { box.hidden = true; box.innerHTML = ''; return; }
    var shown = tickerExpanded ? matches : matches.slice(0, 2);
    box.innerHTML = shown.map(function (p) {
      return '<button type="button" class="ticker-item" data-ticker="' + p.etf + '"><b>' + p.etf.replace(/\.L$/, '') + '</b>' +
        '<span>' + (p.lev < 0 ? '<em class="inv-badge">' + T('인버스', 'Inverse', 'インバース') + '</em> ' : '') + locGroup(p.group) + ' · ' + locName(p.name || p.under) + ' ' + p.lev + T('배', 'x', '倍') + ' · ' + (p.since || '').slice(0, 7) + '~</span></button>';
    }).join('') + (!tickerExpanded && matches.length > 2
      ? '<button type="button" class="ticker-more" aria-label="' + T('종목 더 보기', 'Show more tickers', '銘柄をもっと見る') + '">⋯</button>' : '');
    box.hidden = false;
    box.querySelectorAll('.ticker-item').forEach(function (b) {
      b.addEventListener('mousedown', function (e) {
        e.preventDefault();
        box.hidden = true; tickerExpanded = false;
        selectPreset(b.dataset.ticker);
        if (input.id === 'detailTicker') { state.calculated = true; state.dirty = false; updateGate(); syncDetailInputs(); detailSimCalc(); detailCalc(); }
      });
    });
    var more = box.querySelector('.ticker-more');
    if (more) more.addEventListener('mousedown', function (e) {
      e.preventDefault();
      tickerExpanded = true;
      renderTickerResults(input.value, box, input);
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
    $('feelBuy').value = isUsdLang() ? '10000' : '1000';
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
        ? String(Math.round(val('taxGain') * 10000 / fx * 100) / 100)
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
      var copyText = r.text + T('\n너도 계산해봐 ', '\nTry it yourself: ', '\nあなたも計算してみて ') + 'https://hodlplaza.com/calc/' + (copyTicker ? '?t=' + encodeURIComponent(copyTicker) : '');
      window.HodlShare.copyText(copyText).then(function (ok) {
        toast(ok ? L.copied : L.copyFail);
        track('result_copy', { tab: b.dataset.copy, result: ok ? 'ok' : 'fail' });
      });
    });
  });
  document.querySelectorAll('[data-card]').forEach(function (b) {
    b.addEventListener('click', function () {
      var r = last[b.dataset.card];
      if (r) { window.HodlShare.downloadCard(r.title, r.lines, LANG, r.card); track('card_download', { tab: b.dataset.card }); }
    });
  });
  document.querySelectorAll('[data-share]').forEach(function (b) {
    b.addEventListener('click', function () {
      var r = last[b.dataset.share];
      if (!r) return;
      window.HodlShare.shareCard(r.title, r.lines, LANG, r.card).then(function (res) {
        if (res === 'image-copied') toast(L.shareCopied);
        else if (res === 'downloaded') toast(L.shareDownloaded);
        else if (res === 'fail') toast(L.copyFail);
        track('card_share', { tab: b.dataset.share, result: res });
      });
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

  /* ---------- KR/EN ---------- */
  function applyLang() {
    L = window.HODL_LANG[LANG];
    window.HODL_UI_LANG = LANG;
    document.documentElement.lang = LANG === 'jp' ? 'ja' : LANG;
    document.title = LANG === 'jp'
      ? 'レバ計算機 | hodlplaza.com'
      : (LANG === 'en' ? 'Lever Calculator | hodlplaza.com' : '레버 계산기 | hodlplaza.com');
    $('tabsNav').setAttribute('aria-label', T('계산기 탭', 'Calculator tabs', '計算機タブ'));
    $('feelTaxToggle').setAttribute('aria-label', T('배당 세전 세후 선택', 'Dividend pre/post tax', '配当の税引前・税引後選択'));
    document.querySelectorAll('.ad-slot').forEach(function (el) {
      el.setAttribute('aria-label', T('광고 슬롯 자리', 'Ad slot', '広告スロット'));
    });
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var v = L[el.dataset.i18n]; if (v != null) el.textContent = v;
    });
    document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      var v = L[el.dataset.i18nHtml]; if (v != null) el.innerHTML = v;
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      var v = L[el.dataset.i18nPh]; if (v != null) el.placeholder = v;
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      var v = L[el.dataset.i18nAria]; if (v != null) el.setAttribute('aria-label', v);
    });
    document.querySelectorAll('.lang-toggle button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.lang === LANG);
    });
    $('taxGuide').innerHTML = L.taxGuide.map(function (s) { return '<li>' + s + '</li>'; }).join('');
    markTaxCurrency();
  }
  document.querySelectorAll('.lang-toggle button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (LANG === b.dataset.lang) return;
      convertMoneyFields(LANG, b.dataset.lang);
      LANG = b.dataset.lang;
      var taxNext = isUsdLang() ? 'USD' : 'KRW';
      if (state.taxCurrency !== taxNext && $('taxGain').value !== '') {
        var fx2 = val('taxRate') || 1400;
        $('taxGain').value = taxNext === 'USD'
          ? String(Math.round(val('taxGain') * 10000 / fx2 * 100) / 100)
          : String(Math.round(val('taxGain') * fx2 / 10000 * 10) / 10);
      }
      state.taxCurrency = taxNext;
      try { localStorage.setItem('hodl-calc-lang', LANG); localStorage.setItem('hodlLang', LANG === 'ko' ? 'kr' : LANG); } catch (e) { /* 무시 */ }
      applyLang();
      renderAll();
      setTab(state.tab);
      track('lang_toggle', { tab: state.tab, lang: LANG });
    });
  });

  /* ---------- 초기화 ---------- */
  applyLang();
  restore();
  var taxInit = isUsdLang() ? 'USD' : 'KRW';
  if (state.taxCurrency !== taxInit && $('taxGain').value !== '') {
    var fxInit = val('taxRate') || 1400;
    $('taxGain').value = taxInit === 'USD'
      ? String(Math.round(val('taxGain') * 10000 / fxInit * 100) / 100)
      : String(Math.round(val('taxGain') * fxInit / 10000 * 10) / 10);
  }
  state.taxCurrency = taxInit;
  markTaxCurrency();
  applyAuto();
  renderAll();
  setTab(state.tab);

  /* ---------- #302 상세 매매 (평균단가, localStorage) ---------- */
  var detailRows = [];
  try { detailRows = JSON.parse(localStorage.getItem('hodl.detailRows') || '[]'); } catch (e) { detailRows = []; }
  function detailSave() { try { localStorage.setItem('hodl.detailRows', JSON.stringify(detailRows)); } catch (e) {} }
  function syncDetailInputs() {
    if (!$('detailTicker')) return;
    $('detailIntro').textContent = T(
      '종목·매수금액·매수날짜를 넣고 시뮬레이션을 돌리면 결과가 바로 아래에 떠요. 추가 매수·매도 기록은 그 아래 행에 넣어요. 수수료·세금 제외, 입력은 이 기기에만 저장돼요.',
      'Enter ticker, buy amount and buy date, run the simulation, and the result shows right below. Add extra buy/sell records in the rows under it. Fees/tax excluded; inputs stay on this device.', '銘柄・購入金額・購入日を入れてシミュレーションを回すと結果がすぐ下に出ます。追加の購入・売却記録はその下の行に入れてください。手数料・税金除く、入力はこの端末にのみ保存されます。');
    $('detailRowsTitle').textContent = T('추가 매수·매도 기록', 'Extra buy / sell records', '追加の購入・売却記録');
    $('detailAddBtn').textContent = T('+ 행 추가 (최대 20행)', '+ Add row (max 20)', '+ 行を追加（最大20行）');
    var btn = $('detailSimBtn');
    btn.textContent = T('시뮬레이션 돌리기', 'Run simulation', 'シミュレーションを実行');
    btn.disabled = !inputsValid();
    if (document.activeElement !== $('detailTicker')) $('detailTicker').value = (state.ticker || '').replace(/\.L$/, '');
    if (document.activeElement !== $('detailBuy')) $('detailBuy').value = $('feelBuy').value;
    document.querySelectorAll('#detailDateModeToggle button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.detailDateMode === state.dateMode);
    });
    $('detailDate').hidden = state.dateMode !== 'date';
    $('detailMonth').hidden = state.dateMode !== 'month';
    var pair = PAIRS[state.preset];
    if (pair && HIST && HIST.symbols[pair.etf]) {
      var o = HIST.symbols[pair.etf];
      $('detailDate').min = o.start; $('detailDate').max = o.end;
      $('detailMonth').min = o.start.slice(0, 7); $('detailMonth').max = o.end.slice(0, 7);
      $('detailRangeNote').textContent = LANG === 'jp'
        ? pair.etf.replace(/\.L$/, '') + ' 上場 ' + o.start + 'から選択可能 · ' + pairName(pair) + ' · 配当税引後合算 · 週次終値'
        : (LANG === 'en'
          ? pair.etf.replace(/\.L$/, '') + ' listed ' + o.start + ' · ' + pairName(pair) + ' · dividends after tax · weekly closes'
          : pair.etf.replace(/\.L$/, '') + ' 상장 ' + o.start + '부터 선택 가능 · ' + (pair.name || UNDER_NAME[pair.under] || pair.under) + ' · 배당 세후 합산 · 주간 종가');
    } else {
      $('detailRangeNote').textContent = '';
    }
    if (document.activeElement !== $('detailDate')) $('detailDate').value = state.buyDate;
    if (document.activeElement !== $('detailMonth')) $('detailMonth').value = state.buyDate ? state.buyDate.slice(0, 7) : '';
    var dateEmpty = !state.buyDate;
    $('detailDate').classList.toggle('is-empty', dateEmpty);
    $('detailMonth').classList.toggle('is-empty', dateEmpty);
    var ph = $('detailDatePlaceholder');
    ph.hidden = !dateEmpty;
    ph.textContent = state.dateMode === 'date' ? L.pickDate : L.pickMonth;
    updateHelpers();
  }
  function detailSimCalc() {
    var out = $('detailSimResult'); if (!out) return;
    var pair = PAIRS[state.preset];
    if (!pair || val('feelBuy') <= 0 || !state.buyDate) {
      out.innerHTML = '<p class="note">' + (!pair && state.ticker
        ? T('내장 실데이터에 없는 종목이에요. 검색 목록에서 골라주세요.', 'Not in the built-in data. Pick one from the search list.', '内蔵データにない銘柄です。検索リストから選んでください。')
        : T('종목·매수금액·매수날짜를 넣으면 시뮬레이션 결과가 여기에 바로 떠요.',
          'Enter ticker, buy amount and buy date — the simulation result shows right here.', '銘柄・購入金額・購入日を入れるとシミュレーション結果がここにすぐ出ます。')) + '</p>';
      return;
    }
    if (!state.manual) applyAuto();
    var a = autoData, r = computeFeel();
    if (!a || !r.valid) {
      out.innerHTML = '<p class="note">' + T('시세 데이터가 없어요.', 'No price data.', '価格データがありません。') + '</p>';
      return;
    }
    var realMoney = r.currentAmount + r.dividendNet;
    var name = pair.etf.replace(/\.L$/, '');
    out.innerHTML =
      '<div class="big-result detail-sim-result">' +
      '<span class="row-line">' + name + ' · ' + a.buyE.date + T(' 종가 매수 → ', ' close buy → ', ' 終値で購入 → ') + a.lastE.date + T(' 종가', ' close', ' 終値') + '</span>' +
      '<span class="big ' + cls(r.totalRate) + '">' + pct(r.totalRate) + '</span> ' +
      T('진짜 손익 ', 'Real P/L ', '本当の損益 ') + '<b class="' + cls(r.totalRate) + '">' + signedWon(realMoney - r.buyAmount) + '</b><br>' +
      T('화면 평가액 ', 'On-screen value ', '画面評価額 ') + '<b>' + won(r.currentAmount) + '</b> · ' +
      T('배당(세후) ', 'Dividends after tax ', '配当（税引後） ') + '<b>' + won(r.dividendNet) + '</b> ' +
      T('합친 내 돈 ', '· my money incl. div ', '合わせた自分のお金 ') + '<b>' + won(realMoney) + '</b><br>' +
      T('기초자산(', 'Underlying (', '原資産(') + pairName(pair) + ') <b class="' + cls(a.underRet) + '">' + pct(a.underRet) + '</b>' +
      (r.hasUnderlying ? ' · ' + T('이론상 배수 손익 ', 'Theory multiple P/L ', '理論上の倍率損益 ') + '<b class="' + cls(Math.max(-1, r.expectedRate)) + '">' + pct(Math.max(-1, r.expectedRate)) + '</b>' : '') +
      '</div>';
  }
  function detailRender() {
    var box = $('detailRows'); if (!box) return;
    if (!detailRows) detailRows = [];
    syncDetailInputs();
    detailSimCalc();
    box.innerHTML = detailRows.map(function (r, i) {
      return '<div class="detail-row">' +
        '<input type="date" data-dr="' + i + '" data-f="date" value="' + (r.date || '') + '">' +
        '<select class="detail-side ' + (r.side === 'sell' ? 'side-sell' : 'side-buy') + '" data-dr="' + i + '" data-f="side" aria-label="' + T('매수·매도 구분', 'Buy or sell', '購入・売却の区分') + '"><option value="buy"' + (r.side !== 'sell' ? ' selected' : '') + '>' + T('매수', 'Buy', '購入') + '</option><option value="sell"' + (r.side === 'sell' ? ' selected' : '') + '>' + T('매도', 'Sell', '売却') + '</option></select>' +
        '<input type="number" data-dr="' + i + '" data-f="amt" value="' + (r.amt || '') + '" placeholder="' + T('금액(만원)', 'Amt (10k KRW)', '金額(万ウォン)') + '">' +
        '<button type="button" class="detail-del" data-del="' + i + '">' + T('삭제', 'Delete', '削除') + '</button></div>';
    }).join('');
    box.querySelectorAll('[data-dr]').forEach(function (el) {
      el.addEventListener('change', function () {
        detailRows[+el.dataset.dr][el.dataset.f] = el.value; detailSave(); detailCalc();
      });
    });
    box.querySelectorAll('[data-del]').forEach(function (el) {
      el.addEventListener('click', function () { detailRows.splice(+el.dataset.del, 1); detailSave(); detailRender(); detailCalc(); });
    });
    detailCalc();
  }
  function detailCalc() {
    var out = $('detailResult'); if (!out) return;
    var pair = PAIRS[state.preset];
    if (!pair) { out.innerHTML = '<p>' + T('위 종목 칸에서 종목을 골라주세요.', 'Pick a ticker in the ticker field above.', '上の銘柄欄で銘柄を選んでください。') + '</p>'; return; }
    var etf = series(pair.etf), under = series(pair.under);
    if (!etf || !under) { out.innerHTML = '<p>' + T('시세 데이터가 없어요.', 'No price data.', '価格データがありません。') + '</p>'; return; }
    var rows = detailRows.filter(function (r) { return r.date && +r.amt > 0; })
      .slice().sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : ((a.side === 'sell' ? 1 : 0) - (b.side === 'sell' ? 1 : 0))); });
    if (!rows.length) { out.innerHTML = '<p>' + T('행 추가 후 날짜·구분·금액을 넣어주세요. (', 'Add a row and enter date, type and amount. (', '行を追加して日付・区分・金額を入れてください。(') + pair.etf.replace(/\.L$/, '') + T(' 기준)', ')', ' 基準)') + '</p>'; return; }
    var sh = 0, cost = 0, realized = 0, buyTotal = 0, sellTotal = 0, err = '';
    var ush = 0, ucost = 0, ureal = 0;
    rows.forEach(function (r) {
      if (err) return;
      var amt = +r.amt * 10000;
      if (r.date < etf[0].date || r.date > etf[etf.length - 1].date) { err = r.date + T('는 시세 범위 밖 날짜예요 (',' is outside the price range (', 'は価格範囲外の日付です。(') + etf[0].date + ' ~ ' + etf[etf.length - 1].date + ').'; return; }
      var ePt = etf[firstOnOrAfter(etf, r.date)], uPt = under[lastOnOrBefore(under, r.date)];
      if (!ePt || !uPt) { err = r.date + T(' 시세를 찾을 수 없어요.',' price not found.', ' の価格が見つかりません。'); return; }
      var ep = ePt.close;
      var up = uPt.close;
      if (r.side === 'sell') {
        var sellSh = amt / ep;
        if (sellSh > sh + 1e-9) { err = r.date + T(' 매도 금액이 보유 평가를 넘어요. 입력을 확인해주세요.',' sell amount exceeds holdings. Please check the input.', ' 売却金額が保有評価を超えています。入力を確認してください。'); return; }
        var avg = sh > 0 ? cost / sh : 0;
        realized += amt - avg * sellSh; cost -= avg * sellSh; sh -= sellSh; sellTotal += amt;
        var usell = Math.min(ush, amt / up);
        var uavg = ush > 0 ? ucost / ush : 0;
        ureal += usell * up - uavg * usell; ucost -= uavg * usell; ush -= usell;
      } else {
        sh += amt / ep; cost += amt; buyTotal += amt;
        ush += amt / up; ucost += amt;
      }
    });
    if (err) { out.innerHTML = '<p style="color:#ff5c5c;font-weight:800">⚠ ' + err + '</p>'; return; }
    var lastE = etf[etf.length - 1].close, lastU = under[under.length - 1].close;
    var curVal = sh * lastE, unreal = curVal - cost;
    var uCur = ush * lastU, uUnreal = uCur - ucost;
    var total = realized + unreal, uTotal = ureal + uUnreal;
    var pct = buyTotal > 0 ? total / buyTotal * 100 : 0;
    var upct = buyTotal > 0 ? uTotal / buyTotal * 100 : 0;
    out.innerHTML =
      '<p><b>' + pair.etf + ' ' + T('총손익 ','Total P&L ', '総損益 ') + won(total) + ' (' + pct.toFixed(1) + '%)</b></p>' +
      '<p>' + T('실현손익 ','Realized ', '実現損益 ') + won(realized) + ' · ' + T('미실현손익 ','Unrealized ', '未実現損益 ') + won(unreal) + ' · ' + T('현재 평가 ','Current value ', '現在評価 ') + won(curVal) + '</p>' +
      '<p>' + T('기초자산(1배)으로 같은 매매였다면 ','Same trades in the 1x underlying: ', '原資産（1倍）で同じ取引だったら ') + won(uTotal) + ' (' + upct.toFixed(1) + '%) · ' + T('차이 ','diff ', '差 ') + (pct - upct).toFixed(1) + '%p</p>' +
      '<p style="opacity:.75">' + T('총수익률은 실현+미실현 합산이에요. 보유 물량만의 수익률이 아니에요. 수수료·세금 제외.','Total return combines realized + unrealized. Fees and tax excluded.', 'トータルリターンは実現+未実現の合算です。保有分だけのリターンではありません。手数料・税金除く。') + '</p>';
    last.detail = { card: { kicker: pair.etf + ' ' + L.tabDetail, hero: pct.toFixed(1) + '%',
      sub: T('총손익 ','Total P&L ', '総損益 ') + won(total) + ' · ' + T('현재 평가 ','Current value ', '現在評価 ') + won(curVal), tone: total >= 0 ? 'up' : 'down' } };
  }
  var detailAdd = $('detailAddBtn');
  if (detailAdd) detailAdd.addEventListener('click', function () {
    if (detailRows.length >= 20) { alert(T('최대 20행까지예요', 'Up to 20 rows', '最大20行までです')); return; }
    detailRows.push({ date: '', side: 'buy', amt: '' }); detailSave(); detailRender();
  });
  /* #419 상세 탭 입력칸: 진짜 수익? 입력과 같은 상태 공유 */
  $('detailTicker').addEventListener('input', function () {
    tickerExpanded = false;
    renderTickerResults($('detailTicker').value, $('detailTickerResults'), $('detailTicker'));
    var t = $('detailTicker').value.trim().toUpperCase();
    if (TICKER_ALIAS[t]) t = TICKER_ALIAS[t];
    state.ticker = t;
    $('feelTicker').value = $('detailTicker').value;
    state.feelExample = false;
    if (PAIRS[t]) { selectPreset(t); state.calculated = true; state.dirty = false; updateGate(); syncDetailInputs(); detailSimCalc(); detailCalc(); return; }
    state.preset = 'CUSTOM';
    state.manual = true;
    autoData = null;
    if ($('feelUnder').value === '') $('feelUnder').value = '0';
    syncManualFallback();
    state.calculated = true; state.dirty = false;
    renderAll(); syncDetailInputs(); detailSimCalc(); detailCalc(); queueTrack('detail');
  });
  $('detailTicker').addEventListener('focus', function () {
    tickerExpanded = false;
    renderTickerResults($('detailTicker').value, $('detailTickerResults'), $('detailTicker'));
  });
  $('detailBuy').addEventListener('input', function () {
    state.feelExample = false; state.calculated = true; state.dirty = false;
    $('feelBuy').value = $('detailBuy').value;
    applyAuto();
    renderAll(); syncDetailInputs(); detailSimCalc(); detailCalc(); queueTrack('detail');
  });
  document.querySelectorAll('#detailDateModeToggle button').forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault();
      state.dateMode = b.dataset.detailDateMode;
      renderAll(); syncDetailInputs(); detailSimCalc();
    });
  });
  $('detailDate').addEventListener('change', function () { onDateChange($('detailDate').value); state.calculated = true; state.dirty = false; updateGate(); syncDetailInputs(); detailSimCalc(); detailCalc(); });
  $('detailDate').addEventListener('input', function () { onDateChange($('detailDate').value); state.calculated = true; state.dirty = false; updateGate(); syncDetailInputs(); detailSimCalc(); detailCalc(); });
  $('detailMonth').addEventListener('change', function () {
    if ($('detailMonth').value) { onDateChange($('detailMonth').value + '-01'); state.calculated = true; state.dirty = false; updateGate(); syncDetailInputs(); detailSimCalc(); detailCalc(); }
  });
  $('detailSimBtn').addEventListener('click', function () {
    if (!inputsValid()) return;
    state.calculated = true; state.dirty = false;
    applyAuto(); renderAll(); detailRender(); queueTrack('detail');
  });
  detailRender();


  var feelDetailBtn = $('feelDetailBtn');
  if (feelDetailBtn) feelDetailBtn.addEventListener('click', function () {
    if (!state.calculated) { state.calculated = true; }
    setTab('detail');
  });
  var feelChartEl = $('feelChart');
  if (feelChartEl) feelChartEl.addEventListener('click', function () {
    var modal = $('chartModal'); if (!modal) return;
    modal.hidden = false; document.body.style.overflow = 'hidden';
    var big = $('chartModalCanvas');
    var a = autoData, ser = a ? feelSeries() : null;
    if (ser && window.HodlChart) {
      window.HodlChart.drawLines(big, [
        { color: '#f7931a', points: ser.actual },
        { color: '#8b95a7', points: ser.expected, dash: [5, 4] },
        { color: '#4da3ff', points: ser.under }
      ], [a.buyE.date, a.lastE.date]);
    }
  });
  var chartClose = $('chartModalClose');
  if (chartClose) chartClose.addEventListener('click', function () {
    $('chartModal').hidden = true; document.body.style.overflow = '';
  });

})();
