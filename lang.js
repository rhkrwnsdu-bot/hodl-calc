'use strict';
/* hodl-calc 문구 모음 (다국어 확장 자리 — 현재 ko만) */
window.HODL_LANG = {
  ko: {
    appTitle: '호들 계산기',
    appSub: '레버리지 실체감 · 감쇠 · 본전 탈출 · 물타기 · 양도세 — 1링크 미니 계산기 허브',
    pricePlaceholder: '시세 연동 예정',
    tabs: ['레버리지 감쇠', '본전 탈출', '물타기', '양도세 간이', '레버리지 실체감'],
    adSlot: '광고 슬롯 (빈 자리)',
    disclaimerCalc: '간이 시뮬레이션입니다. 실제 상품 수익률·세금과 다를 수 있으며 투자·세무 상담이 아닙니다.',
    copied: '복사됐습니다.',
    copyFail: '복사에 실패했습니다. 길게 눌러 직접 복사해 주세요.',
    linkCopied: '공유 링크가 복사됐습니다.',
    empathy: function (lossPct, needPct) {
      if (lossPct <= 10) return '아직 가벼운 긁힘입니다. +' + needPct + '면 원금, 멘탈부터 지키세요.';
      if (lossPct <= 30) return '이 구간이 제일 흔들립니다. 본전까지 +' + needPct + ', 계획 없이 물타지 마세요.';
      if (lossPct <= 50) return '반토막의 무게, 압니다. +' + needPct + '는 숫자로 봐야 버팁니다.';
      if (lossPct <= 70) return '여기까지 온 것만으로 대단합니다. 본전 +' + needPct + ', 무리한 레버리지는 금물입니다.';
      return '숫자는 잔인하지만 거짓말은 안 합니다. +' + needPct + '의 길, 살아남는 게 먼저입니다.';
    },
    taxGainKrw: '해외주식 양도차익 (원, 1년 합산)',
    taxGainUsd: '해외주식 양도차익 (달러 USD, 1년 합산)',
    taxCurrencyKrw: '원화 KRW',
    taxCurrencyUsd: '달러 USD',
    taxRateLabel: '환율 (1달러 = ?원)',
    taxGuide: [
      '기본공제 250만원은 1년에 한 번, 사람 기준입니다. 해를 나눠 매도하면 공제를 두 번 쓸 수 있습니다.',
      '손실 난 종목이 있으면 같은 해에 이익과 상계(합산)하면 과세표준이 줄어듭니다.',
      '양도세 신고는 다음 해 5월 종합소득세 기간에 합니다. 매도 내역을 미리 모아 두세요.',
      '환율은 입력한 값으로 단순 환산만 반영했습니다. 실제 신고 환율(취득·양도 시점별)·수수료·배당소득은 포함되지 않았습니다.'
    ]
  }
};
