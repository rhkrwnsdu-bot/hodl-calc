'use strict';
/* hodl-calc 문구 모음 (KR/EN) */
window.HODL_LANG = {
  ko: {
    appTitle: '레버 계산기', home: '홈으로',
    subAccent: '(종목<span class="sub-dot">•</span>원가<span class="sub-dot">•</span>날짜)',
    subRest: '만 넣으면 다 계산돼요',
    linkCopy: '링크 복사',
    tabFeel: '진짜 수익?', tabLev: '왜 녹았지?', tabEven: '본전까지?',
    tabAvg: '물타기', tabTax: '양도세', tabDetail: '상세 매매', tabMore: '기타 ▾',
    prompt: '아래 3가지만 넣으세요', reset: '초기화',
    myTicker: '종목', tickerPh: '예: TQQQ (검색)', tickerAria: '종목 티커 검색·직접 입력',
    myCost: '매수금액(만원)', myDate: '매수날짜',
    dateModeAria: '날짜 입력 방식', byMonth: '연·월로', byDate: '날짜로',
    pickMonth: '연·월 선택', pickDate: '날짜 선택',
    manualNote: '내장 실데이터에 없는 종목이에요. 아래 수동 입력으로 바로 계산해 보세요.',
    manualUnder: '기초자산 수익률 (%)', levMult: '배수', curMoney: '지금 남은 돈 (만 원)',
    divReceived: '받은 배당 (만 원, 세후)', years: '보유 연수 (년)',
    underRetOpt: '기초자산 같은 기간 수익률 (%, 선택)', divCum: '누적 배당 (만 원)',
    principal: '투자금 (만 원)', days: '기간 (일)', vol: '일간 변동성 (%)',
    underTotal: '기초자산 총수익률 (%)', lossNow: '현재 손실률 (%)',
    avgQ1: '기존 보유수량', avgA1: '기존 평단 (만 원)', avgQ2: '추가 매수수량',
    avgP2: '추가 매수가격 (만 원)', avgCur: '현재가 (만 원)',
    ex1000: '예: 1000만원', ex30: '예: 30', autoCalc: '자동 계산',
    preTax: '세전 (15% 차감)', postTax: '세후 (받은 금액)', exampleBtn: '예시 값 넣기',
    calcBtn: '계산기 돌려 보기', calcAgain: '값이 바뀌었어요 — 다시 계산하기',
    feelChartAria: '매수일부터 최신일까지 실제 3선 비교 그래프',
    feelFormula: '수식: 가격수익률 = 현재÷원가−1, 총수익률 = (현재+배당순액−원가)÷원가, 녹은 차이 = 실제 가격수익률 − 기초수익률×배수. 실데이터는 내장 스냅샷(매일 갱신) 기준이며 입력값은 이 기기에만 저장됩니다.',
    copyHelp: '복사가 안 되면 결과 문장을 길게 눌러 직접 복사해 주세요.',
    base: '기초', lev2: '2배', lev3: '3배', levChartAria: '기초·2배·3배 잔액 그래프',
    how: '계산 방법',
    levHow: '진짜 수익에서 종목·날짜를 고르면 기간·실제 일간 변동성·기초자산 수익률이 자동 채워집니다. 값은 진짜 수익? 탭 입력 기준으로 고정 표시됩니다. 녹은 돈 = 단순계산 − 실제 복리 잔액.',
    evenHow: '수식: 필요 상승률 = 1 ÷ (1 + 손실률) − 1. -50%면 남은 돈이 절반이라 +100%가 필요합니다.',
    avgHow: '수식: 새 평단 = (기존수량×평단 + 추가수량×매수가) ÷ 총수량. 수수료·세금은 제외했습니다. 주수·평단은 매수일·최신 종가와 환율 가정으로 역산합니다.',
    taxHow: '수식: 과세표준 = max(0, 양도차익 − 기본공제 250만 원), 세금 = 과세표준 × 22%. 달러 입력 시 입력 환율로 간이 환산합니다. 간이 계산이며 세무상담이 아닙니다.',
    linkReset: '↩ 진짜 수익 기준값으로 되돌리기', lossSliderAria: '손실률 슬라이더',
    taxCcyAria: '양도차익 통화 선택', krw: '원화', usd: '달러 USD',
    copyResult: '결과 복사', copyText: '문구 복사', saveCard: '이미지 카드 저장', shareCard: '이미지 공유', shareCopied: '이미지가 복사됐어요. 카톡에 붙여넣으세요!', shareDownloaded: '이미지 복사가 안 돼서 파일로 저장했어요. 첨부해서 보내세요!',
    plazaGo: '비트코인 광장 놀러 가기', plazaSub: 'hodlplaza.com — 호들러들이 모이는 3D 광장',
    disclaimer: '간이 시뮬레이션입니다. 실제 수익률·세금과 다를 수 있으며 투자·세무 상담이 아닙니다.',
    adSlot: '광고 슬롯 (빈 자리)',
    appSub: '실체감 · 감쇠 · 본전 · 물타기 · 양도세',
    pricePlaceholder: '시세 연동 예정',
    tabs: ['실체감', '감쇠', '본전', '물타기', '양도세'],
    adSlot: '광고 슬롯 (빈 자리)',
    disclaimerCalc: '간이 시뮬레이션입니다. 실제 상품 수익률·세금과 다를 수 있으며 투자·세무 상담이 아닙니다.',
    copied: '복사됐습니다.',
    copyFail: '복사에 실패했습니다. 길게 눌러 직접 복사해 주세요.',
    linkCopied: '공유 링크가 복사됐습니다.',
    empathy: function (lossPct, needPct) {
      if (lossPct <= 10) return '아직 가벼운 긁힘입니다. ' + needPct + '면 원금, 멘탈부터 지키세요.';
      if (lossPct <= 30) return '이 구간이 제일 흔들립니다. 본전까지 ' + needPct + ', 계획 없이 물타지 마세요.';
      if (lossPct <= 50) return '반토막의 무게, 압니다. ' + needPct + '는 숫자로 봐야 버팁니다.';
      if (lossPct <= 70) return '여기까지 온 것만으로 대단합니다. 본전 ' + needPct + ', 무리한 레버리지는 금물입니다.';
      return '숫자는 잔인하지만 거짓말은 안 합니다. ' + needPct + '의 길, 살아남는 게 먼저입니다.';
    },
    taxGainKrw: '해외주식 양도차익 (만 원, 1년 합산)',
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
  },
  en: {
    appTitle: 'Lever Calculator', home: 'Home',
    subAccent: '(Ticker<span class="sub-dot">•</span>Cost<span class="sub-dot">•</span>Date)',
    subRest: ' — that is all you enter',
    linkCopy: 'Copy link',
    tabFeel: 'Real return?', tabLev: 'Why melt?', tabEven: 'Break-even?',
    tabAvg: 'Avg down', tabTax: 'Tax', tabDetail: 'Trades', tabMore: 'More ▾',
    prompt: 'Just enter these 3', reset: 'Reset',
    myTicker: 'Ticker', tickerPh: 'e.g. TQQQ (search)', tickerAria: 'Search or type your ticker',
    myCost: 'Buy amount($)', myDate: 'Buy date',
    dateModeAria: 'Date input mode', byMonth: 'Year·mo', byDate: 'Date',
    pickMonth: 'Select year·month', pickDate: 'Select date',
    manualNote: 'Not in the built-in data. Use the manual inputs below to calculate right away.',
    manualUnder: 'Underlying return (%)', levMult: 'Leverage', curMoney: 'Current value ($)',
    divReceived: 'Dividends received ($, after tax)', years: 'Holding years',
    underRetOpt: 'Underlying return, same period (%, optional)', divCum: 'Total dividends ($)',
    principal: 'Investment ($)', days: 'Days', vol: 'Daily volatility (%)',
    underTotal: 'Underlying total return (%)', lossNow: 'Current loss (%)',
    avgQ1: 'Shares held', avgA1: 'Avg cost ($)', avgQ2: 'Shares to add',
    avgP2: 'Add price ($)', avgCur: 'Current price ($)',
    ex1000: 'e.g. $10000', ex30: 'e.g. 30', autoCalc: 'Auto',
    preTax: 'Pre-tax (−15%)', postTax: 'After tax', exampleBtn: 'Fill example',
    calcBtn: 'Run calculator', calcAgain: 'Values changed — run again',
    feelChartAria: 'Real 3-line chart from buy date to latest close',
    feelFormula: 'Formulas: price return = current ÷ cost − 1; total return = (current + net dividends − cost) ÷ cost; melt gap = actual price return − underlying return × leverage. Real data is the built-in daily-updated snapshot; inputs stay on this device.',
    copyHelp: 'If copying fails, long-press the result text to copy it manually.',
    base: 'Base', lev2: '2x', lev3: '3x', levChartAria: 'Balance chart: base, 2x, 3x',
    how: 'How it works',
    levHow: 'Pick a ticker and date in Real return? and the period, real daily volatility, and underlying return fill in automatically. Values are fixed to that tab. Melted money = simple math − actual compounded balance.',
    evenHow: 'Formula: required gain = 1 ÷ (1 + loss rate) − 1. At −50% half is left, so +100% is needed.',
    avgHow: 'Formula: new average = (shares held × avg cost + shares added × add price) ÷ total shares. Fees and tax excluded. Shares and average are back-solved from buy/latest closes with an FX assumption.',
    taxHow: 'Formula: taxable = max(0, gain − KRW 2.5M basic deduction); tax = taxable × 22%. USD input is converted at your FX rate. Simplified estimate, not tax advice. (Korea Tax Rule)',
    linkReset: '↩ Back to Real return values', lossSliderAria: 'Loss slider',
    taxCcyAria: 'Gain currency', krw: 'KRW', usd: 'USD',
    copyResult: 'Copy result', copyText: 'Copy text', saveCard: 'Save image card', shareCard: 'Share image', shareCopied: 'Image copied. Paste it into KakaoTalk or anywhere!', shareDownloaded: 'Image copy unavailable, so the file was saved. Attach it to send!',
    plazaGo: 'Visit Bitcoin Plaza', plazaSub: 'hodlplaza.com — the 3D plaza for hodlers',
    disclaimer: 'Simplified simulation. Actual returns and tax may differ; not investment or tax advice.',
    adSlot: 'Ad slot (empty)',
    copied: 'Copied.',
    copyFail: 'Copy failed. Long-press to copy manually.',
    linkCopied: 'Link copied.',
    empathy: function (lossPct, needPct) {
      if (lossPct <= 10) return 'Just a scratch so far. ' + needPct + ' gets you back to even — protect your head first.';
      if (lossPct <= 30) return 'This is the shakiest zone. ' + needPct + ' to break even — do not average down without a plan.';
      if (lossPct <= 50) return 'Half gone is heavy, we know. Face the ' + needPct + ' as a number to get through it.';
      if (lossPct <= 70) return 'Making it this far is already something. Break-even is ' + needPct + ' — no reckless leverage.';
      return 'Numbers are cruel but honest. The road is ' + needPct + '; surviving comes first.';
    },
    taxGainKrw: 'Overseas stock gain (10K KRW, per year) (Korea Tax Rule)',
    taxGainUsd: 'Overseas stock gain (USD, per year) (Korea Tax Rule)',
    taxRateLabel: 'FX rate (KRW per $1)',
    taxGuide: [
      '(Korea Tax Rule) The KRW 2.5M basic deduction applies once a year per person. Selling across two years can use it twice.',
      'Losses in the same year can offset gains, lowering the taxable amount.',
      'Capital-gains tax is filed during the May comprehensive income tax period the next year. Keep your trade records ready.',
      'FX uses only the rate you enter. Actual filing rates (buy/sell dates), fees, and dividend income are not included.'
    ]
  }
};
