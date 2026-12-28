'use strict';
/*
 * hodl-calc 순수 계산 모듈 (DOM 의존 없음, Node 테스트 가능)
 *
 * [레버리지 감쇠 시뮬레이션 수식]
 * - 입력: 원금 P, 기간 N일, 일간 변동성 σ, 기초자산 총수익률 R
 * - 일간 드리프트 μ = (1+R)^(1/N) - 1
 * - 결정적(deterministic) 경로: 짝수일은 μ+σ, 홀수일은 μ-σ 로 번갈아 구성한다.
 *   같은 입력이면 항상 같은 결과가 나온다 (난수 사용 안 함).
 * - 보정: 원시 일간배율 f_i = 1+μ±σ 의 곱이 정확히 (1+R)이 되도록
 *   모든 f_i 에 k = ((1+R) / Πf_i)^(1/N) 를 곱해 정규화한다.
 *   → 1x 최종잔액은 언제나 P×(1+R) 과 일치한다.
 * - 레버리지 L배 일간배율: 1 + L×(f_i - 1), 매일 복리 적용.
 *   배율이 0 이하가 되면 잔액은 0에서 고정(전액 손실)된다.
 * - 감쇠손실(decayLoss) = 단순계산 잔액 P×(1+L×R) - 실제 복리 잔액.
 *   횡보(R=0)에서도 σ>0 이면 2x·3x 잔액이 줄어드는 것이 감쇠다.
 *   예) +2%/-2% 반복: 1x는 1.02×0.98=0.9996, 2x는 1.04×0.96=0.9984.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) root.HodlCalc = api;
})(typeof window !== 'undefined' ? window : null, function () {

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function num(v, fallback) {
    var n = Number(v);
    return Number.isFinite(n) ? n : (fallback || 0);
  }

  // 기초자산 일간수익률 배열 (결정적 경로, 곱 = 1+totalReturn)
  function underlyingDailyReturns(days, volatility, totalReturn) {
    var n = Math.max(1, Math.round(num(days, 1)));
    var sigma = clamp(Math.abs(num(volatility, 0)), 0, 0.9);
    var R = Math.max(-0.9999, num(totalReturn, 0));
    if (n === 1) return [R];
    var mu = Math.pow(1 + R, 1 / n) - 1;
    var factors = [];
    var prod = 1;
    for (var i = 0; i < n; i++) {
      var f = 1 + mu + (i % 2 === 0 ? sigma : -sigma);
      if (f < 0.0001) f = 0.0001; // 일간 -100% 방지
      factors.push(f);
      prod *= f;
    }
    var k = Math.pow((1 + R) / prod, 1 / n);
    return factors.map(function (f) { return f * k - 1; });
  }

  // 레버리지 감쇠 시뮬레이션: 1x/2x/3x 비교
  function leverageSimulation(input) {
    input = input || {};
    var principal = Math.max(0, num(input.principal, 0));
    var days = Math.max(1, Math.round(num(input.days, 1)));
    var volatility = clamp(Math.abs(num(input.volatility, 0)), 0, 0.9);
    var totalReturn = Math.max(-0.9999, num(input.totalReturn, 0));
    var daily = underlyingDailyReturns(days, volatility, totalReturn);
    var leverages = [1, 2, 3];
    var series = {};
    var results = {};
    leverages.forEach(function (L) {
      var balance = principal;
      var path = [balance];
      daily.forEach(function (r) {
        var f = 1 + L * r;
        balance = f <= 0 ? 0 : balance * f;
        path.push(balance);
      });
      var naiveFinal = Math.max(0, principal * (1 + L * totalReturn));
      series[L] = path;
      results[L] = {
        leverage: L,
        final: balance,
        returnRate: principal > 0 ? balance / principal - 1 : 0,
        naiveFinal: naiveFinal,
        decayLoss: naiveFinal - balance
      };
    });
    return {
      principal: principal, days: days, volatility: volatility,
      totalReturn: totalReturn, dailyUnderlying: daily,
      series: series, results: results
    };
  }

  // 본전 탈출: lossRate 는 -0.5 처럼 음수 소수. 필요 상승률 = 1/(1+lossRate)-1
  function breakEven(lossRate) {
    var loss = clamp(num(lossRate, 0), -0.9999, 0);
    var remaining = 1 + loss;
    return {
      lossRate: loss,
      remainingRate: remaining,
      requiredGainRate: remaining > 0 ? 1 / remaining - 1 : Infinity
    };
  }

  // 물타기: 새 평단 = (기존수량×평단 + 추가수량×매수가) / 총수량
  function averagingDown(input) {
    input = input || {};
    var q1 = Math.max(0, num(input.existingQty, 0));
    var a1 = Math.max(0, num(input.existingAvg, 0));
    var q2 = Math.max(0, num(input.addQty, 0));
    var p2 = Math.max(0, num(input.addPrice, 0));
    var cur = Math.max(0, num(input.currentPrice, 0));
    var totalQty = q1 + q2;
    var totalCost = q1 * a1 + q2 * p2;
    var newAvg = totalQty > 0 ? totalCost / totalQty : 0;
    var currentValue = totalQty * cur;
    return {
      totalQty: totalQty,
      totalCost: totalCost,
      newAvg: newAvg,
      avgChangeRate: a1 > 0 ? newAvg / a1 - 1 : 0,
      currentValue: currentValue,
      pnlAmount: currentValue - totalCost,
      pnlRate: totalCost > 0 ? currentValue / totalCost - 1 : 0,
      breakEvenGainRate: cur > 0 && newAvg > 0 ? newAvg / cur - 1 : 0
    };
  }

  // 양도세 환율 기본값: 1달러 = 1,400원 (사용자 입력으로 바꿀 수 있다)
  var DEFAULT_USD_KRW_RATE = 1400;

  function normalizeCurrency(currency) {
    return String(currency || 'KRW').toUpperCase() === 'USD' ? 'USD' : 'KRW';
  }
  function normalizeUsdKrwRate(rate) {
    var r = num(rate, DEFAULT_USD_KRW_RATE);
    return r > 0 ? r : DEFAULT_USD_KRW_RATE;
  }

  // 양도차익을 원화로 환산: USD 면 금액×환율, KRW 면 그대로.
  // 실제 신고는 취득·양도 시점 환율을 따로 쓰므로 이건 간이 환산이다.
  function convertGainToKrw(input) {
    input = input || {};
    var amount = num(input.amount, 0);
    var currency = normalizeCurrency(input.currency);
    var usdKrwRate = normalizeUsdKrwRate(input.usdKrwRate);
    return {
      amount: amount,
      currency: currency,
      usdKrwRate: usdKrwRate,
      gainKrw: currency === 'USD' ? amount * usdKrwRate : amount
    };
  }

  // 통화 토글 시 입력값 환산: KRW->USD 는 ÷환율, USD->KRW 는 ×환율
  function convertAmount(input) {
    input = input || {};
    var amount = num(input.amount, 0);
    var from = normalizeCurrency(input.from);
    var to = normalizeCurrency(input.to);
    var usdKrwRate = normalizeUsdKrwRate(input.usdKrwRate);
    if (from === to) return amount;
    return from === 'USD' ? amount * usdKrwRate : amount / usdKrwRate;
  }

  // 해외주식 양도세 간이: 과세표준 = max(0, 양도차익 - 기본공제 250만원), 세금 = 과세표준 × 22%
  // 입력은 둘 중 하나: { gain: 원화 양도차익 } 또는
  // { amount, currency: 'KRW'|'USD', usdKrwRate } (USD 면 환율로 원화 환산 후 같은 계산)
  function capitalGainsTax(input) {
    input = input || {};
    var fx = null;
    var gain;
    if (input.amount != null) {
      fx = convertGainToKrw(input);
      gain = fx.gainKrw;
    } else {
      gain = num(input.gain, 0);
    }
    var deduction = input.deduction == null ? 2500000 : Math.max(0, num(input.deduction, 2500000));
    var rate = input.rate == null ? 0.22 : clamp(num(input.rate, 0.22), 0, 1);
    var taxable = Math.max(0, gain - deduction);
    var tax = taxable * rate;
    var result = {
      gain: gain, deduction: deduction, rate: rate,
      taxable: taxable, tax: tax, netGain: gain - tax,
      effectiveRate: gain > 0 ? tax / gain : 0
    };
    if (fx) {
      result.amount = fx.amount;
      result.currency = fx.currency;
      result.usdKrwRate = fx.usdKrwRate;
      result.gainKrw = fx.gainKrw;
    }
    return result;
  }

  // 레버리지 실체감: 매수 금액 대비 현재 평가액 + 누적 배당(순액) 기준.
  // 가격수익률 = 현재/매수-1, 총수익률 = (현재+배당순액-매수)/매수.
  // 배당 세전 입력이면 원천징수 15%를 차감한 순액으로 계산한다.
  // 기대 배수 수익률 = 기초자산 수익률 x 배수 (단순 기대치),
  // 녹은 차이(%p) = 실제 가격수익률 - 기대 배수 수익률 (양수면 기대보다 덜 녹음).
  // 배당 포함 본전 필요 상승률 = (매수-배당순액-현재)/현재 (이미 받은 배당은 빼고 계산).
  function leverageReality(input) {
    input = input || {};
    var years = num(input.years, 0);
    var buy = Math.max(0, num(input.buyAmount, 0));
    var current = Math.max(0, num(input.currentAmount, 0));
    var dividend = Math.max(0, num(input.dividendAmount, 0));
    var taxMode = input.dividendTaxMode === 'post' ? 'post' : 'pre';
    var withholdingRate = clamp(num(input.withholdingRate, 0.15), 0, 1);
    var leverage = num(input.leverage, 0);
    var hasUnderlying = input.underlyingReturnPct != null && input.underlyingReturnPct !== '' &&
      Number.isFinite(Number(input.underlyingReturnPct));
    var underlyingPct = hasUnderlying ? Number(input.underlyingReturnPct) : null;
    var dividendNet = taxMode === 'pre' ? dividend * (1 - withholdingRate) : dividend;
    var valid = buy > 0;
    var priceRate = valid ? current / buy - 1 : null;
    var totalRate = valid ? (current + dividendNet - buy) / buy : null;
    var expectedRate = hasUnderlying ? (underlyingPct / 100) * leverage : null;
    var meltPp = valid && hasUnderlying ? (priceRate - expectedRate) * 100 : null;
    var cagrRate = null;
    if (valid && years > 0 && totalRate > -1) {
      cagrRate = Math.pow(1 + totalRate, 1 / years) - 1;
    } else if (valid && years > 0 && totalRate === -1) {
      cagrRate = -1;
    }
    var breakEvenRate = valid && current > 0 ? (buy - dividendNet - current) / current : null;
    return {
      valid: valid, years: years, buyAmount: buy, currentAmount: current,
      dividendAmount: dividend, dividendTaxMode: taxMode,
      withholdingRate: withholdingRate, dividendNet: dividendNet,
      leverage: leverage, hasUnderlying: hasUnderlying, underlyingPct: underlyingPct,
      priceRate: priceRate, totalRate: totalRate,
      dividendPp: valid ? (dividendNet / buy) * 100 : null,
      expectedRate: expectedRate, meltPp: meltPp,
      cagrRate: cagrRate, breakEvenRate: breakEvenRate
    };
  }

  return {
    leverageReality: leverageReality,
    underlyingDailyReturns: underlyingDailyReturns,
    leverageSimulation: leverageSimulation,
    breakEven: breakEven,
    averagingDown: averagingDown,
    capitalGainsTax: capitalGainsTax,
    convertGainToKrw: convertGainToKrw,
    convertAmount: convertAmount,
    DEFAULT_USD_KRW_RATE: DEFAULT_USD_KRW_RATE
  };
});
