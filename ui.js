'use strict';
/* hodl-calc UI 바인딩: 탭, 입력(localStorage+URL 파라미터), 결과 렌더, 복사/카드 */
(function () {
  var L = window.HODL_LANG.ko;
  var Calc = window.HodlCalc;
  var LS_KEY = 'hodl-calc-v1';

  var FIELDS = {
    levPrincipal: 'p', levDays: 'days', levVol: 'vol', levRet: 'ret',
    evenLoss: 'loss',
    avgQ1: 'q1', avgA1: 'a1', avgQ2: 'q2', avgP2: 'p2', avgCur: 'cur',
    taxGain: 'gain', taxRate: 'fx'
  };
  // 실체감 입력은 localStorage에만 저장한다 (공유 링크·분석 이벤트에 값 미포함)
  var FEEL_FIELDS = ['feelLev', 'feelYears', 'feelBuy', 'feelCur', 'feelUnder', 'feelDiv'];
  var state = {
    tab: 'lev', preset: 'BITU', highlight: 2, taxCurrency: 'KRW',
    feelPreset: 'TQQQ', feelTaxMode: 'pre', feelExample: true, feelMode: 'simple' // 첫 진입 항상 단순
  };

  // 분석 이벤트: 분류값만 보낸다 (입력 금액 등 개인정보는 싣지 않음, analytics.js가 한 번 더 거른다)
  function track(name, props) {
    if (window.HodlAnalytics) window.HodlAnalytics.track(name, props);
  }
  var last = {}; // 탭별 {title, lines, text}

  function $(id) { return document.getElementById(id); }
  function val(id) { return Number($(id).value) || 0; }
  function won(n) { return Math.round(n).toLocaleString('ko-KR') + '원'; }
  function pct(rate, digits) {
    var v = rate * 100;
    var s = v.toFixed(digits == null ? 1 : digits);
    return (v > 0 ? '+' : '') + s + '%';
  }
  function cls(rate) { return rate > 0.00005 ? 'up' : (rate < -0.00005 ? 'down' : 'flat'); }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------- 상태 저장/복원 ---------- */
  function save() {
    try {
      var data = {
        tab: state.tab, preset: state.preset, highlight: state.highlight, taxCurrency: state.taxCurrency,
        feelPreset: state.feelPreset, feelTaxMode: state.feelTaxMode, feelExample: state.feelExample, fields: {}
      };
      Object.keys(FIELDS).forEach(function (id) { data.fields[id] = $(id).value; });
      FEEL_FIELDS.forEach(function (id) { data.fields[id] = $(id).value; });
      localStorage.setItem(LS_KEY, JSON.stringify(data));
    } catch (e) { /* 저장 불가 환경 무시 */ }
  }
  function restore() {
    try {
      var data = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (data) {
        state.tab = data.tab || state.tab;
        state.preset = data.preset || state.preset;
        state.highlight = data.highlight || state.highlight;
        if (data.taxCurrency === 'USD' || data.taxCurrency === 'KRW') state.taxCurrency = data.taxCurrency;
        if (data.feelPreset) state.feelPreset = data.feelPreset;
        if (data.feelTaxMode === 'pre' || data.feelTaxMode === 'post') state.feelTaxMode = data.feelTaxMode;
        if (typeof data.feelExample === 'boolean') state.feelExample = data.feelExample;
        Object.keys(FIELDS).forEach(function (id) {
          if (data.fields && data.fields[id] != null) $(id).value = data.fields[id];
        });
        FEEL_FIELDS.forEach(function (id) {
          if (data.fields && data.fields[id] != null) $(id).value = data.fields[id];
        });
      }
    } catch (e) { /* 무시 */ }
    // URL 파라미터가 localStorage보다 우선 (공유 링크)
    var qs = new URLSearchParams(location.search);
    if (qs.get('tab')) state.tab = qs.get('tab');
    if (qs.get('preset')) state.preset = qs.get('preset');
    // 양도세 통화 (ccy): 물타기 현재가 파라미터 cur 와 겹치지 않게 별도 이름
    if (qs.get('ccy') === 'USD' || qs.get('ccy') === 'KRW') state.taxCurrency = qs.get('ccy');
    Object.keys(FIELDS).forEach(function (id) {
      var v = qs.get(FIELDS[id]);
      if (v != null && v !== '') $(id).value = v;
    });
    var presetBtn = document.querySelector('#levPresets [data-preset="' + state.preset + '"]');
    if (presetBtn) state.highlight = Number(presetBtn.dataset.lev) || state.highlight;
  }

  /* ---------- 탭 ---------- */
  function setTab(tab) {
    if (!document.querySelector('[data-tab="' + tab + '"]')) tab = 'lev';
    state.tab = tab;
    document.querySelectorAll('.tab').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    document.querySelectorAll('.panel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'panel-' + tab);
    });
    if (tab === 'lev') renderLev(); // 숨은 캔버스는 너비가 0이라 다시 그린다
    save();
    track('tab_view', { tab: tab });
  }

  /* ---------- 탭1 레버리지 감쇠 ---------- */
  function renderLev() {
    var sim = Calc.leverageSimulation({
      principal: val('levPrincipal'),
      days: val('levDays'),
      volatility: val('levVol') / 100,
      totalReturn: val('levRet') / 100
    });
    var names = { 1: '1x 기초', 2: '2x', 3: '3x' };
    $('levCards').innerHTML = [1, 2, 3].map(function (lv) {
      var r = sim.results[lv];
      return '<div class="lev-card' + (lv === state.highlight ? ' hl' : '') + '">' +
        '<div class="lv" style="color:' + window.HodlChart.COLORS[lv] + '">' + names[lv] + '</div>' +
        '<div class="fin">' + won(r.final) + '</div>' +
        '<div class="ret ' + cls(r.returnRate) + '">' + pct(r.returnRate) + '</div>' +
        '<div class="decay">감쇠손실<br>' + (lv === 1 ? '—' : won(r.decayLoss)) + '</div></div>';
    }).join('');
    window.HodlChart.draw($('levChart'), sim.series, state.highlight);

    var hl = sim.results[state.highlight];
    var one = sim.results[1];
    var summary = state.preset + ' ' + state.highlight + 'x 기준: ' + sim.days + '일 뒤 ' +
      won(hl.final) + ' (' + pct(hl.returnRate) + '), 기초 1x는 ' + pct(one.returnRate) +
      '. 감쇠로 단순계산보다 ' + won(hl.decayLoss) + ' ' + (hl.decayLoss >= 0 ? '덜 벌었습니다.' : '더 벌었습니다(추세 구간).');
    $('levSummary').textContent = summary;
    last.lev = {
      title: state.preset + ' ' + state.highlight + 'x, ' + sim.days + '일 뒤 ' + pct(hl.returnRate),
      lines: [
        '투자금 ' + won(sim.principal) + ' · 변동성 ' + $('levVol').value + '%/일 · 기초 ' + pct(sim.totalReturn),
        '1x ' + won(one.final) + ' (' + pct(one.returnRate) + ')',
        '2x ' + won(sim.results[2].final) + ' (' + pct(sim.results[2].returnRate) + ') 감쇠 ' + won(sim.results[2].decayLoss),
        '3x ' + won(sim.results[3].final) + ' (' + pct(sim.results[3].returnRate) + ') 감쇠 ' + won(sim.results[3].decayLoss),
        summary
      ]
    };
    last.lev.text = '[호들 계산기] ' + last.lev.title + '\n' + last.lev.lines.join('\n');
  }

  /* ---------- 탭2 본전 탈출 ---------- */
  function renderEven() {
    var lossPct = Math.min(0, Math.max(-99, val('evenLoss')));
    var r = Calc.breakEven(lossPct / 100);
    var need = pct(r.requiredGainRate, r.requiredGainRate >= 1 ? 0 : 1);
    $('evenRange').value = Math.min(-10, Math.max(-80, lossPct));
    document.querySelectorAll('#evenPresets button').forEach(function (b) {
      b.classList.toggle('active', Number(b.dataset.loss) === lossPct);
    });
    $('evenResult').innerHTML =
      '손실 <b>' + lossPct + '%</b> → 원금 회복까지<br>' +
      '<span class="big up">' + need + '</span><br>' +
      '남은 돈은 원금의 ' + Math.round(r.remainingRate * 100) + '%입니다.';
    var empathy = L.empathy(Math.abs(lossPct), need);
    $('evenEmpathy').textContent = empathy;
    last.even = {
      title: lossPct + '%에서 본전까지 ' + need,
      lines: ['남은 돈은 원금의 ' + Math.round(r.remainingRate * 100) + '%', empathy]
    };
    last.even.text = '[호들 계산기] ' + last.even.title + '\n' + empathy;
  }

  /* ---------- 탭3 물타기 ---------- */
  function renderAvg() {
    var r = Calc.averagingDown({
      existingQty: val('avgQ1'), existingAvg: val('avgA1'),
      addQty: val('avgQ2'), addPrice: val('avgP2'),
      currentPrice: val('avgCur')
    });
    $('avgResult').innerHTML =
      '새 평단 <span class="big">' + won(r.newAvg) + '</span> ' +
      '<span class="' + cls(r.avgChangeRate) + '">(' + pct(r.avgChangeRate) + ')</span><br>' +
      '총수량 <b>' + r.totalQty.toLocaleString('ko-KR') + '</b> · 총투자금 <b>' + won(r.totalCost) + '</b><br>' +
      '현재 평가 <b>' + won(r.currentValue) + '</b> · 손익 ' +
      '<span class="' + cls(r.pnlRate) + '"><b>' + won(r.pnlAmount) + ' (' + pct(r.pnlRate) + ')</b></span>';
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
    last.avg.text = '[호들 계산기] ' + last.avg.title + '\n' + last.avg.lines.join('\n');
  }

  /* ---------- 탭4 양도세 간이 (원화/달러 토글 + 환율, 기본 1,400원) ---------- */
  function usd(n) {
    return '$' + n.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  }
  function markTaxCurrency() {
    document.querySelectorAll('#taxCurrencyToggle button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.taxCurrency === state.taxCurrency);
      b.textContent = b.dataset.taxCurrency === 'USD' ? L.taxCurrencyUsd : L.taxCurrencyKrw;
    });
    $('taxGainLabel').textContent = state.taxCurrency === 'USD' ? L.taxGainUsd : L.taxGainKrw;
    $('taxRateLabel').textContent = L.taxRateLabel;
    $('taxGain').step = state.taxCurrency === 'USD' ? '100' : '100000';
  }
  function renderTax() {
    var r = Calc.capitalGainsTax({
      amount: val('taxGain'),
      currency: state.taxCurrency,
      usdKrwRate: val('taxRate')
    });
    var fxLine = r.currency === 'USD'
      ? '양도차익 <b>' + usd(r.amount) + '</b> × 환율 <b>' + r.usdKrwRate.toLocaleString('ko-KR') + '원</b> = <b>' + won(r.gainKrw) + '</b><br>'
      : '양도차익 <b>' + won(r.gain) + '</b><br>';
    $('taxResult').innerHTML =
      fxLine +
      '기본공제 <b>' + won(r.deduction) + '</b> 차감 → 과세표준 <b>' + won(r.taxable) + '</b> × 22%<br>' +
      '예상 세금 <span class="big down">' + won(r.tax) + '</span><br>' +
      '세후 차익 <b>' + won(r.netGain) + '</b> (실효세율 ' + pct(r.effectiveRate) + ')';
    last.tax = {
      title: '양도차익 ' + won(r.gain) + ' → 세금 ' + won(r.tax),
      lines: [
        (r.currency === 'USD'
          ? usd(r.amount) + ' × 환율 ' + r.usdKrwRate.toLocaleString('ko-KR') + '원 = ' + won(r.gainKrw) + ' (간이 환산)'
          : '양도차익 ' + won(r.gain)),
        '과세표준 ' + won(r.taxable) + ' (기본공제 250만원 차감) × 22%',
        '세후 차익 ' + won(r.netGain) + ' · 실효세율 ' + pct(r.effectiveRate),
        '간이 계산이며 세무상담이 아닙니다.'
      ]
    };
    last.tax.text = '[호들 계산기] ' + last.tax.title + '\n' + last.tax.lines.join('\n');
  }

  /* ---------- 탭5 레버리지 실체감 (배당 포함) ---------- */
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
  function markFeel() {
    document.querySelectorAll('#feelPresets button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.feelPreset === state.feelPreset);
    });
    document.querySelectorAll('#feelModeToggle button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.feelMode = b.dataset.feelMode === 'detail' ? 'detail' : 'simple';
      renderAll();
      track('feel_mode_toggle', { tab: 'feel', mode: state.feelMode });
    });
  });
  $('feelDivSimple').addEventListener('input', function () {
    // 단순에서 넣은 배당은 세후 금액으로 취급해 상세 토글과 같은 값으로 공유
    state.feelExample = false;
    state.feelTaxMode = 'post';
    $('feelDiv').value = $('feelDivSimple').value;
    renderAll();
    clearTimeout(calcTrackTimer);
    calcTrackTimer = setTimeout(function () { track('calculate', { tab: 'feel' }); }, 800);
  });
  document.querySelectorAll('#feelTaxToggle button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.feelTax === state.feelTaxMode);
    });
    $('feelExampleBadge').hidden = !state.feelExample;
    $('panel-feel').classList.toggle('mode-simple', state.feelMode !== 'detail');
    $('panel-feel').classList.toggle('mode-detail', state.feelMode === 'detail');
    document.querySelectorAll('#feelModeToggle button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.feelMode === state.feelMode);
    });
  }
  function renderFeelSimple(r) {
    // 단순 배당 입력은 세후 금액 = 배당순액과 동기화 (입력 중에는 덮어쓰지 않음)
    if (document.activeElement !== $('feelDivSimple')) {
      $('feelDivSimple').value = String(Math.round(r.dividendNet));
    }
    if (!r.valid) {
      $('feelSimpleResult').innerHTML = '<div class="feel-simple-card"><span class="k">넣은 돈을 입력해 주세요</span></div>';
      $('feelBubble').textContent = '';
      $('feelKiller').textContent = '';
      return;
    }
    // 킬러 한 줄: 원래(기초×배수) vs 진짜(배당 포함 총수익), 전문 용어 없이
    if (r.hasUnderlying) {
      var diff = Math.round((r.expectedRate - r.totalRate) * 100);
      var divWord = r.dividendNet > 0 ? '배당 합쳐 ' : '';
      $('feelKiller').textContent = diff <= 0
        ? '원래 ' + pct(r.expectedRate, 0) + '여야 했는데 → ' + divWord + '진짜 ' + pct(r.totalRate, 0) + '예요! (더 녹은 거 없음!)'
        : '원래 ' + pct(r.expectedRate, 0) + '여야 했는데 → ' + divWord + '진짜 ' + pct(r.totalRate, 0) + ' 됐어요! (차이 딱 ' + diff + '%)';
    } else {
      $('feelKiller').textContent = '레버리지가 무조건 녹아서 망하는 건 아니에요 — 배당까지 합친 진짜 숫자를 보세요!';
    }
    var realMoney = r.currentAmount + r.dividendNet;
    $('feelSimpleResult').innerHTML =
      '<div class="feel-simple-card"><span class="k">화면 평가액<small>지금 계좌에 찍힌 돈</small></span>' +
        '<span class="v">' + won(r.currentAmount) + '</span></div>' +
      '<div class="feel-simple-card"><span class="k">실제 내 돈<small>지금 남은 돈 + 받은 배당</small></span>' +
        '<span class="v">' + won(realMoney) + '</span></div>' +
      '<div class="feel-simple-card hero"><span class="k">진짜 손익<small>배당까지 합쳐서</small></span>' +
        '<span class="v ' + cls(r.totalRate) + '">' + pct(r.totalRate) + '</span></div>';
    $('feelBubble').textContent = r.dividendNet > 0
      ? '화면엔 ' + pct(r.priceRate) + '처럼 보이지만 배당 합치면 진짜론 ' + pct(r.totalRate) + '예요!'
      : '받은 배당이 없어서 화면 숫자가 곧 진짜 손익이에요.';
  }
  function renderFeel() {
    markFeel();
    var underRaw = $('feelUnder').value;
    var r = Calc.leverageReality({
      years: val('feelYears'), buyAmount: val('feelBuy'), currentAmount: val('feelCur'),
      dividendAmount: val('feelDiv'), dividendTaxMode: state.feelTaxMode,
      leverage: val('feelLev'),
      underlyingReturnPct: underRaw === '' ? null : Number(underRaw)
    });
    var name = state.feelPreset === 'CUSTOM' ? '직접 입력' : state.feelPreset;
    renderFeelSimple(r);
    if (!r.valid) {
      $('feelResult').innerHTML = '매수 금액을 입력하면 배당 포함 실체감이 나옵니다.';
      $('feelBars').innerHTML = '';
      $('feelSummary').textContent = '';
      last.feel = { title: '레버리지 실체감', lines: ['매수 금액을 입력해 주세요.'] };
      last.feel.text = '[호들 계산기] 레버리지 실체감\n매수 금액을 입력해 주세요.';
      return;
    }
    var cagrText = r.cagrRate == null ? '— (보유 연수 입력 필요)' : pct(r.cagrRate);
    var evenText = r.breakEvenRate == null
      ? '— (현재 평가액이 0원)'
      : (r.breakEvenRate <= 0 ? '이미 배당 포함 본전 이상입니다' : pct(r.breakEvenRate) + ' 더 올라야 본전');
    $('feelResult').innerHTML =
      '<span class="row-line">' + name + ' <span class="nowrap">' + r.leverage + 'x</span> · 배당 포함 총수익률</span>' +
      '<span class="big ' + cls(r.totalRate) + '">' + pct(r.totalRate) + '</span><br>' +
      '가격 손익률 <b class="' + cls(r.priceRate) + '">' + pct(r.priceRate) + '</b> · ' +
      '배당순액 <b class="nowrap">' + won(r.dividendNet) + '</b>' +
      (r.dividendTaxMode === 'pre' ? ' (세전 ' + won(r.dividendAmount) + '에서 15% 차감)' : ' (세후 입력)') + '<br>' +
      '배당이 메운 몫 <b>' + ppText(r.dividendPp) + '</b> · 연환산 CAGR <b>' + cagrText + '</b><br>' +
      '본전 탈출 필요 상승률 <b>' + evenText + '</b>';
    var scale = Math.max(10, Math.abs(r.priceRate * 100), Math.abs(r.totalRate * 100),
      r.hasUnderlying ? Math.abs(r.expectedRate * 100) : 0);
    var bars = '<div class="bar-block">' +
      barRow('가격 손익률', r.priceRate, scale) +
      barRow('배당 포함 총수익률', r.totalRate, scale) + '</div>';
    var meltLine = '';
    if (r.hasUnderlying) {
      var meltWord = r.meltPp > 0.05 ? '기대보다 덜 녹았습니다'
        : (r.meltPp < -0.05 ? '기대보다 더 녹았습니다' : '기대와 거의 같습니다');
      bars += '<div class="bar-block">' +
        barRow('기대 배수 수익률', r.expectedRate, scale) +
        barRow('실제 가격 수익률', r.priceRate, scale) +
        barRow('배당 포함 총수익률', r.totalRate, scale) + '</div>';
      meltLine = '녹은 차이 (실제−기대) ' + ppText(r.meltPp) + ' — ' + meltWord + '.';
    }
    $('feelBars').innerHTML = bars;
    var summary = name + ' ' + r.leverage + 'x, ' + (r.years > 0 ? r.years + '년 보유: ' : '') +
      '가격으로는 ' + pct(r.priceRate) + ', 배당까지 합치면 ' + pct(r.totalRate) + '입니다.' +
      (meltLine ? ' ' + meltLine : '');
    $('feelSummary').textContent = summary;
    last.feel = {
      title: name + ' ' + r.leverage + 'x 실체감 ' + pct(r.totalRate) + ' (배당 포함)',
      lines: [
        '가격 손익률 ' + pct(r.priceRate) + ' · 배당순액 ' + won(r.dividendNet) +
          ' · 배당이 메운 몫 ' + ppText(r.dividendPp),
        r.hasUnderlying
          ? '기대 배수 수익률 ' + pct(r.expectedRate) + ' · ' + meltLine
          : '기초자산 수익률 미입력 (기대 비교 없음)',
        '연환산 CAGR ' + cagrText + ' · 본전 탈출 ' + evenText,
        summary
      ]
    };
    last.feel.text = '[호들 계산기] ' + last.feel.title + '\n' + last.feel.lines.join('\n');
  }

  function renderAll() { renderLev(); renderEven(); renderAvg(); renderTax(); renderFeel(); save(); }

  /* ---------- 이벤트 ---------- */
  document.querySelectorAll('.tab').forEach(function (b) {
    b.addEventListener('click', function () { setTab(b.dataset.tab); });
  });
  var calcTrackTimer = null;
  Object.keys(FIELDS).forEach(function (id) {
    $(id).addEventListener('input', function () {
      renderAll();
      // 키 입력마다가 아니라 멈춘 뒤 1건만, 입력값 없이 탭 이름만 기록
      clearTimeout(calcTrackTimer);
      calcTrackTimer = setTimeout(function () { track('calculate', { tab: state.tab }); }, 800);
    });
  });
  document.querySelectorAll('#taxCurrencyToggle button').forEach(function (b) {
    b.addEventListener('click', function () {
      var next = b.dataset.taxCurrency;
      if (next === state.taxCurrency) return;
      var converted = Calc.convertAmount({
        amount: val('taxGain'), from: state.taxCurrency, to: next,
        usdKrwRate: val('taxRate')
      });
      // 달러는 소수 2자리, 원화는 정수 (왕복 시 반올림 오차는 간이 계산 범위)
      $('taxGain').value = next === 'USD'
        ? String(Math.round(converted * 100) / 100)
        : String(Math.round(converted));
      state.taxCurrency = next;
      markTaxCurrency();
      renderAll();
      track('tax_currency_toggle', { tab: 'tax', currency: next });
    });
  });
  FEEL_FIELDS.forEach(function (id) {
    $(id).addEventListener('input', function () {
      state.feelExample = false;
      if (id === 'feelLev') {
        var keep = false;
        document.querySelectorAll('#feelPresets [data-feel-lev]').forEach(function (b) {
          if (b.dataset.feelPreset === state.feelPreset && Number(b.dataset.feelLev) === Number($('feelLev').value)) keep = true;
        });
        if (!keep) state.feelPreset = 'CUSTOM';
      }
      renderAll();
      clearTimeout(calcTrackTimer);
      calcTrackTimer = setTimeout(function () { track('calculate', { tab: 'feel' }); }, 800);
    });
  });
  document.querySelectorAll('#feelPresets button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.feelPreset = b.dataset.feelPreset;
      if (b.dataset.feelLev) $('feelLev').value = b.dataset.feelLev;
      renderAll();
      track('preset_select', { tab: 'feel', preset: state.feelPreset });
    });
  });
  document.querySelectorAll('#feelModeToggle button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.feelMode = b.dataset.feelMode === 'detail' ? 'detail' : 'simple';
      renderAll();
      track('feel_mode_toggle', { tab: 'feel', mode: state.feelMode });
    });
  });
  $('feelDivSimple').addEventListener('input', function () {
    // 단순에서 넣은 배당은 세후 금액으로 취급해 상세 토글과 같은 값으로 공유
    state.feelExample = false;
    state.feelTaxMode = 'post';
    $('feelDiv').value = $('feelDivSimple').value;
    renderAll();
    clearTimeout(calcTrackTimer);
    calcTrackTimer = setTimeout(function () { track('calculate', { tab: 'feel' }); }, 800);
  });
  document.querySelectorAll('#feelTaxToggle button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.feelTaxMode = b.dataset.feelTax;
      state.feelExample = false;
      renderAll();
    });
  });
  $('feelExampleBtn').addEventListener('click', function () {
    // 예시 값 (가상 둥근 숫자): TQQQ 3x, 3년, 매수 1,000만원, 현재 700만원, 배당 세전 100만원, 기초 -20%
    state.feelPreset = 'TQQQ';
    state.feelTaxMode = 'pre';
    state.feelExample = true;
    $('feelLev').value = '3';
    $('feelYears').value = '3';
    $('feelBuy').value = '10000000';
    $('feelCur').value = '7000000';
    $('feelUnder').value = '-20';
    $('feelDiv').value = '1000000';
    renderAll();
    track('preset_select', { tab: 'feel', preset: 'EXAMPLE' });
  });
  $('feelResetBtn').addEventListener('click', function () {
    state.feelPreset = 'CUSTOM';
    state.feelTaxMode = 'pre';
    state.feelExample = false;
    FEEL_FIELDS.forEach(function (id) { $(id).value = ''; });
    $('feelLev').value = '3';
    renderAll();
  });
  $('evenRange').addEventListener('input', function () {
    $('evenLoss').value = $('evenRange').value;
    renderAll();
  });
  document.querySelectorAll('#levPresets button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.preset = b.dataset.preset;
      state.highlight = Number(b.dataset.lev);
      $('levVol').value = b.dataset.vol;
      markPreset();
      renderAll();
      track('preset_select', { tab: 'lev', preset: state.preset });
    });
  });
  document.querySelectorAll('#scenarioPresets button').forEach(function (b) {
    b.addEventListener('click', function () {
      $('levRet').value = b.dataset.ret;
      renderAll();
    });
  });
  document.querySelectorAll('#evenPresets button').forEach(function (b) {
    b.addEventListener('click', function () {
      $('evenLoss').value = b.dataset.loss;
      renderAll();
    });
  });
  function markPreset() {
    document.querySelectorAll('#levPresets button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.preset === state.preset);
    });
  }

  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var r = last[b.dataset.copy];
      if (!r) return;
      window.HodlShare.copyText(r.text).then(function (ok) {
        toast(ok ? L.copied : L.copyFail);
        track('result_copy', { tab: b.dataset.copy, result: ok ? 'ok' : 'fail' });
      });
    });
  });
  document.querySelectorAll('[data-card]').forEach(function (b) {
    b.addEventListener('click', function () {
      var r = last[b.dataset.card];
      if (r) {
        window.HodlShare.downloadCard(r.title, r.lines);
        track('card_download', { tab: b.dataset.card });
      }
    });
  });
  $('shareLinkBtn').addEventListener('click', function () {
    var params = { tab: state.tab, preset: state.preset, ccy: state.taxCurrency };
    Object.keys(FIELDS).forEach(function (id) { params[FIELDS[id]] = $(id).value; });
    window.HodlShare.copyText(window.HodlShare.buildShareUrl(params)).then(function (ok) {
      toast(ok ? L.linkCopied : L.copyFail);
      track('share_link_copy', { tab: state.tab, result: ok ? 'ok' : 'fail' });
    });
  });
  var plazaCard = document.querySelector('.plaza-card');
  if (plazaCard) {
    plazaCard.addEventListener('click', function () { track('plaza_click', { tab: state.tab }); });
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (state.tab === 'lev') renderLev(); }, 150);
  });

  /* ---------- 초기화 ---------- */
  $('taxGuide').innerHTML = L.taxGuide.map(function (s) { return '<li>' + s + '</li>'; }).join('');
  restore();
  markPreset();
  markTaxCurrency();
  renderAll();
  setTab(state.tab);
})();
