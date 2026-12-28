// Yahoo Finance 공개 시세·배당 이력을 초경량 스냅샷으로 내장한다.
// 실행: node scripts/update-history.mjs  (매일 GitHub Actions가 자동 실행)
// 매일: 전 종목 최신 종가 반영 + 미국/영국 신규 2·3배 롱 종목 모니터링·자동 편입.
// 신규 종목은 기초자산·배수를 이름에서 확정하고 Yahoo 실데이터가 확인될 때만 넣는다.
// 확정 못 한 후보는 data/discovered-pairs.json 의 pending 에 남겨 다음 실행에서 다시 본다.
// 출력: data/history.json + data/history.js (오프라인 미니앱용 script 내장본, 내용 동일)
// 형식: 종목별 주간 종가를 첫 종가 + 주간수익률(1e-5 단위 정수) + 날짜 간격 문자열로 압축.
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// 2·3배 롱 ETF/ETN 68쌍 + 인기 숏(인버스) 12종(#298, lev 음수). 자동 편입은 롱만. 기초자산은 2000-01-01부터, 상품은 실제 상장일부터만 (상장 전 가짜 데이터 없음).
// 주간 종가 스냅샷 + 수익률 varint 문자열 압축으로 용량을 줄인다.
const PAIRS = [
  { etf: 'TQQQ', under: 'QQQ', lev: 3, group: '지수', name: 'QQQ' },
  { etf: 'QLD', under: 'QQQ', lev: 2, group: '지수', name: 'QQQ' },
  { etf: 'SOXL', under: '^SOX', lev: 3, group: '지수', name: '반도체' },
  { etf: 'USD', under: '^SOX', lev: 2, group: '지수', name: '반도체' },
  { etf: 'TECL', under: 'XLK', lev: 3, group: '지수', name: '기술주' },
  { etf: 'ROM', under: 'XLK', lev: 2, group: '지수', name: '기술주' },
  { etf: 'UPRO', under: '^GSPC', lev: 3, group: '지수', name: 'S&P500' },
  { etf: 'SSO', under: '^GSPC', lev: 2, group: '지수', name: 'S&P500' },
  { etf: 'SPXL', under: '^GSPC', lev: 3, group: '지수', name: 'S&P500' },
  { etf: 'TNA', under: 'IWM', lev: 3, group: '지수', name: '러셀2000' },
  { etf: 'UWM', under: 'IWM', lev: 2, group: '지수', name: '러셀2000' },
  { etf: 'UDOW', under: '^DJI', lev: 3, group: '지수', name: '다우' },
  { etf: 'DDM', under: '^DJI', lev: 2, group: '지수', name: '다우' },
  { etf: 'TMF', under: 'TLT', lev: 3, group: '지수', name: '미국채' },
  { etf: 'UBT', under: 'TLT', lev: 2, group: '지수', name: '미국채' },
  { etf: 'LABU', under: 'XBI', lev: 3, group: '지수', name: '바이오' },
  { etf: 'CURE', under: 'XLV', lev: 3, group: '지수', name: '헬스케어' },
  { etf: 'FAS', under: 'XLF', lev: 3, group: '지수', name: '금융' },
  { etf: 'UYG', under: 'XLF', lev: 2, group: '지수', name: '금융' },
  { etf: 'ERX', under: 'XLE', lev: 2, group: '지수', name: '에너지' },
  { etf: 'GUSH', under: 'XOP', lev: 2, group: '지수', name: '원유가스' },
  { etf: 'DRN', under: 'VNQ', lev: 3, group: '지수', name: '리츠' },
  { etf: 'MIDU', under: 'MDY', lev: 3, group: '지수', name: '중형주' },
  { etf: 'EDC', under: 'EEM', lev: 3, group: '지수', name: '신흥국' },
  { etf: 'YINN', under: 'FXI', lev: 3, group: '지수', name: '중국' },
  { etf: 'KORU', under: 'EWY', lev: 3, group: '지수', name: '한국' },
  { etf: 'BRZU', under: 'EWZ', lev: 2, group: '지수', name: '브라질' },
  { etf: 'DPST', under: 'KRE', lev: 3, group: '지수', name: '지역은행' },
  { etf: 'NAIL', under: 'ITB', lev: 3, group: '지수', name: '주택건설' },
  { etf: 'BITU', under: 'BTC-USD', lev: 2, group: '지수', name: '비트코인' },
  { etf: 'ETHU', under: 'ETH-USD', lev: 2, group: '지수', name: '이더리움' },
  { etf: 'TSLL', under: 'TSLA', lev: 2, group: '단일', name: '테슬라' },
  { etf: 'NVDL', under: 'NVDA', lev: 2, group: '단일', name: '엔비디아' },
  { etf: 'CONL', under: 'COIN', lev: 2, group: '단일', name: '코인베이스' },
  { etf: 'MSTU', under: 'MSTR', lev: 2, group: '단일', name: 'MSTR' },
  { etf: 'AMDL', under: 'AMD', lev: 2, group: '단일', name: 'AMD' },
  { etf: 'MSFU', under: 'MSFT', lev: 2, group: '단일', name: '마이크로소프트' },
  { etf: 'AAPU', under: 'AAPL', lev: 2, group: '단일', name: '애플' },
  { etf: 'GGLL', under: 'GOOGL', lev: 2, group: '단일', name: '구글' },
  { etf: 'METU', under: 'META', lev: 2, group: '단일', name: '메타' },
  { etf: 'MUU', under: 'MU', lev: 2, group: '단일', name: '마이크론' },
  { etf: 'PLTU', under: 'PLTR', lev: 2, group: '단일', name: '팔란티어' },
  { etf: 'AMZU', under: 'AMZN', lev: 2, group: '단일', name: '아마존' },
  { etf: 'NFXL', under: 'NFLX', lev: 2, group: '단일', name: '넷플릭스' },
  { etf: 'AVL', under: 'AVGO', lev: 2, group: '단일', name: '브로드컴' },
  { etf: 'SMCX', under: 'SMCI', lev: 2, group: '단일', name: '슈퍼마이크로' },
  { etf: 'ARMG', under: 'ARM', lev: 2, group: '단일', name: 'ARM' },
  { etf: 'TSMX', under: 'TSM', lev: 2, group: '단일', name: 'TSMC' },
  { etf: 'BABX', under: 'BABA', lev: 2, group: '단일', name: '알리바바' },
  { etf: 'ORCU', under: 'ORCL', lev: 2, group: '단일', name: '오라클' },
  { etf: 'HOOG', under: 'HOOD', lev: 2, group: '단일', name: '로빈후드' },
  { etf: 'APPX', under: 'APP', lev: 2, group: '단일', name: '앱러빈' },
  { etf: 'CRWG', under: 'CRWV', lev: 2, group: '단일', name: '코어위브' },
  { etf: 'RGTX', under: 'RGTI', lev: 2, group: '단일', name: '리게티' },
  { etf: 'QUBX', under: 'QUBT', lev: 2, group: '단일', name: '퀀텀컴퓨팅' },
  { etf: 'IONX', under: 'IONQ', lev: 2, group: '단일', name: '아이온큐' },
  { etf: 'OKLL', under: 'OKLO', lev: 2, group: '단일', name: '오클로' },
  { etf: 'TSL3.L', under: 'TSLA', lev: 3, group: '영국장', name: '테슬라' },
  { etf: 'NVD3.L', under: 'NVDA', lev: 3, group: '영국장', name: '엔비디아' },
  { etf: 'MST3.L', under: 'MSTR', lev: 3, group: '영국장', name: 'MSTR' },
  { etf: 'AMD3.L', under: 'AMD', lev: 3, group: '영국장', name: 'AMD' },
  { etf: 'AMZ3.L', under: 'AMZN', lev: 3, group: '영국장', name: '아마존' },
  { etf: 'AAP3.L', under: 'AAPL', lev: 3, group: '영국장', name: '애플' },
  { etf: 'MSF3.L', under: 'MSFT', lev: 3, group: '영국장', name: '마이크로소프트' },
  { etf: 'FB3.L', under: 'META', lev: 3, group: '영국장', name: '메타' },
  { etf: 'NFL3.L', under: 'NFLX', lev: 3, group: '영국장', name: '넷플릭스' },
  { etf: 'QQQ3.L', under: 'QQQ', lev: 3, group: '영국장', name: 'QQQ' },
  { etf: 'GOO3.L', under: 'GOOGL', lev: 3, group: '영국장', name: '구글' },
  { etf: 'SQQQ', under: 'QQQ', lev: -3, group: '지수', name: 'QQQ' },
  { etf: 'SPXS', under: '^GSPC', lev: -3, group: '지수', name: 'S&P500' },
  { etf: 'SDOW', under: '^DJI', lev: -3, group: '지수', name: '다우' },
  { etf: 'TZA', under: 'IWM', lev: -3, group: '지수', name: '러셀2000' },
  { etf: 'SOXS', under: '^SOX', lev: -3, group: '지수', name: '반도체' },
  { etf: 'FAZ', under: 'XLF', lev: -3, group: '지수', name: '금융' },
  { etf: 'LABD', under: 'XBI', lev: -3, group: '지수', name: '바이오' },
  { etf: 'ERY', under: 'XLE', lev: -2, group: '지수', name: '에너지' },
  { etf: 'TSLQ', under: 'TSLA', lev: -2, group: '단일', name: '테슬라' },
  { etf: 'MSTZ', under: 'MSTR', lev: -2, group: '단일', name: 'MSTR' },
  { etf: 'NVD', under: 'NVDA', lev: -2, group: '단일', name: '엔비디아' },
  { etf: 'BITI', under: 'BTC-USD', lev: -1, group: '지수', name: '비트코인' },
];
const SINCE = '2000-01-01';

async function fetchChart(symbol, since, interval = '1wk') {
  const p1 = Math.floor(Date.parse(since + 'T00:00:00Z') / 1000);
  const p2 = Math.floor(Date.now() / 1000) + 86400;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${p1}&period2=${p2}&interval=${interval}&events=div,splits`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${symbol} HTTP ${res.status}`);
  const json = await res.json();
  const r = json && json.chart && json.chart.result && json.chart.result[0];
  if (!r || !r.timestamp) throw new Error(`${symbol} empty result`);
  const closes = r.indicators.quote[0].close;
  const tz = (r.meta && r.meta.exchangeTimezoneName) || 'America/New_York';
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  const points = [];
  for (let i = 0; i < r.timestamp.length; i++) {
    const c = closes[i];
    if (c == null || !(c > 0)) continue;
    const date = fmt.format(new Date(r.timestamp[i] * 1000));
    if (points.length && points[points.length - 1].date === date) points[points.length - 1].close = c;
    else points.push({ date, close: c });
  }
  const divs = [];
  const ev = r.events && r.events.dividends;
  if (ev) {
    for (const k of Object.keys(ev)) {
      const d = ev[k];
      if (d && d.amount > 0) divs.push([fmt.format(new Date(d.date * 1000)), Math.round(d.amount * 10000) / 10000]);
    }
    divs.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }
  return { points, divs, meta: r.meta || {} };
}

const RET_LO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef';
const RET_HI = 'ghijklmnopqrstuvwxyz0123456789-_';
function encRet(v) {
  let z = v >= 0 ? 2 * v : -2 * v - 1;
  let s = '';
  for (;;) {
    const b = z & 31; z >>= 5;
    if (z) s += RET_LO[b]; else { s += RET_HI[b]; break; }
  }
  return s;
}
function pack(points) {
  const gaps = [];
  const ret = [];
  let prevDay = null;
  let prevClose = null;
  for (const p of points) {
    const day = Math.round(Date.parse(p.date + 'T00:00:00Z') / 86400000);
    if (prevDay != null) {
      gaps.push(Math.min(35, day - prevDay).toString(36));
      ret.push(encRet(Math.round((p.close / prevClose - 1) * 100000)));
    }
    prevDay = day;
    prevClose = p.close;
  }
  const out = {
    start: points[0].date,
    end: points[points.length - 1].date,
    first: Math.round(points[0].close * 10000) / 10000,
    last: Math.round(points[points.length - 1].close * 10000) / 10000,
    ret: ret.join(''),
  };
  if (gaps.some((g) => g !== '7')) out.gaps = gaps.join(''); // 주간 간격이 전부 7일이면 생략
  return out;
}

// ---------- 신규 종목 모니터링 (미국 상장 + 영국장 3x) ----------
const DISCOVERY_FILE = join(root, 'data', 'discovered-pairs.json');
const COMPANY = { apple:'AAPL', alphabet:'GOOGL', google:'GOOGL', tesla:'TSLA', nvidia:'NVDA', amazon:'AMZN', microsoft:'MSFT', meta:'META', facebook:'META', netflix:'NFLX', broadcom:'AVGO', palantir:'PLTR', coinbase:'COIN', microstrategy:'MSTR', strategy:'MSTR', robinhood:'HOOD', applovin:'APP', oracle:'ORCL', intel:'INTC', micron:'MU', marvell:'MRVL', arm:'ARM', tsmc:'TSM', alibaba:'BABA', baidu:'BIDU', shopify:'SHOP', uber:'UBER', airbnb:'ABNB', snowflake:'SNOW', crowdstrike:'CRWD', 'palo alto':'PANW', servicenow:'NOW', salesforce:'CRM', adobe:'ADBE', paypal:'PYPL', affirm:'AFRM', sofi:'SOFI', rivian:'RIVN', lucid:'LCID', nio:'NIO', xpeng:'XPEV', 'li auto':'LI', asml:'ASML', 'lam research':'LRCX', 'applied materials':'AMAT', kla:'KLAC', qualcomm:'QCOM', 'texas instruments':'TXN', 'analog devices':'ADI', microchip:'MCHP', 'super micro':'SMCI', dell:'DELL', ibm:'IBM', cisco:'CSCO', arista:'ANET', 'astera labs':'ALAB', credo:'CRDO', coherent:'COHR', lumentum:'LITE', fabrinet:'FN', ciena:'CIEN', corning:'GLW', vertiv:'VRT', eaton:'ETN', caterpillar:'CAT', honeywell:'HON', boeing:'BA', lockheed:'LMT', ford:'F', disney:'DIS', nike:'NKE', starbucks:'SBUX', walmart:'WMT', costco:'COST', target:'TGT', visa:'V', mastercard:'MA', jpmorgan:'JPM', goldman:'GS', 'eli lilly':'LLY', 'novo nordisk':'NVO', unitedhealth:'UNH', pfizer:'PFE', exxon:'XOM', chevron:'CVX', freeport:'FCX', newmont:'NEM', 'mp materials':'MP', circle:'CRCL', spacex:'SPCX', coreweave:'CRWV', rigetti:'RGTI', ionq:'IONQ', oklo:'OKLO', 'd-wave':'QBTS', 'rocket lab':'RKLB', joby:'JOBY', archer:'ACHR', ast:'ASTS', 'ast spacemobile':'ASTS', hims:'HIMS', 'hims & hers':'HIMS', quantum:'QUBT', 'quantum computing':'QUBT', nubank:'NU', grab:'GRAB', sea:'SE', mercadolibre:'MELI', coupang:'CPNG', arm:'ARM', cerebras:'CBRS', sandisk:'SNDK', seagate:'STX', 'western digital':'WDC', corning:'GLW', 'take-two':'TTWO', riot:'RIOT', mara:'MARA', 'clean spark':'CLSK', cleanspark:'CLSK', iris:'IREN', iren:'IREN', neb:'NBIS', nebius:'NBIS', bloom:'BE', 'bloom energy':'BE', 'ge vernova':'GEV', galaxy:'GLXY', bitmine:'BMNR', sharplink:'SBET', 'strategy':'MSTR' };
const KEYWORD = [
  [/fang/i, '^NYFANG', 'FANG+'], [/aerospace|defense/i, 'ITA', '방산'],
  [/gold miners/i, 'GDX', '금광'], [/silver miners/i, 'SIL', '은광'],
  [/silver/i, 'SLV', '은'], [/gold/i, 'GLD', '금'], [/natural gas/i, 'UNG', '천연가스'],
  [/crude oil|\boil\b/i, 'USO', '원유'], [/biotechnolog|biotech/i, 'IBB', '바이오'],
  [/semiconductor/i, '^SOX', '반도체'], [/technology/i, 'XLK', '기술주'],
  [/financial/i, 'XLF', '금융'], [/health\s?care/i, 'XLV', '헬스케어'],
  [/real estate/i, 'VNQ', '리츠'], [/industrials/i, 'XLI', '산업재'],
  [/materials/i, 'XLB', '소재'], [/utilities/i, 'XLU', '유틸리티'],
  [/consumer discretionary/i, 'XLY', '경기소비재'], [/consumer staples/i, 'XLP', '필수소비재'],
  [/communication/i, 'XLC', '커뮤니케이션'], [/energy/i, 'XLE', '에너지'],
  [/small cap/i, 'IWM', '러셀2000'], [/mid cap/i, 'MDY', '중형주'],
  [/s&p\s?500|s&p500/i, '^GSPC', 'S&P500'], [/nasdaq-?100|nasdaq 100/i, 'QQQ', 'QQQ'],
  [/dow/i, '^DJI', '다우'], [/russell/i, 'IWM', '러셀2000'],
  [/emerging markets/i, 'EEM', '신흥국'], [/china internet/i, 'KWEB', '중국인터넷'],
  [/china/i, 'FXI', '중국'], [/japan/i, 'EWJ', '일본'], [/europe/i, 'VGK', '유럽'],
  [/brazil/i, 'EWZ', '브라질'], [/india/i, 'INDA', '인도'], [/korea/i, 'EWY', '한국'],
  [/treasury|bond/i, 'TLT', '미국채'], [/bitcoin/i, 'BTC-USD', '비트코인'],
  [/ether/i, 'ETH-USD', '이더리움'], [/solana/i, 'SOL-USD', '솔라나'],
  [/xrp/i, 'XRP-USD', 'XRP'], [/dogecoin/i, 'DOGE-USD', '도지코인'],
  [/litecoin/i, 'LTC-USD', '라이트코인'], [/cardano/i, 'ADA-USD', '카르다노'],
  [/chainlink/i, 'LINK-USD', '체인링크'], [/avalanche/i, 'AVAX-USD', '아발란체'],
  [/polkadot/i, 'DOT-USD', '폴카닷'], [/hedera/i, 'HBAR-USD', '헤데라'],
  [/stellar/i, 'XLM-USD', '스텔라'], [/shiba/i, 'SHIB-USD', '시바이누'],
  [/ai and big data|artificial intelligence|robotics/i, 'AIQ', 'AI'],
  [/base metals/i, 'DBB', '비철금속'], [/agriculture/i, 'DBA', '농산물'],
  [/commodity/i, 'DBC', '원자재'], [/travel/i, 'JETS', '여행'],
  [/magnificent (seven|7)/i, 'MAGS', '매그니피센트7'], [/mexico/i, 'EWW', '멕시코'],
  [/innovation 100/i, 'QQQ', 'QQQ'], [/midcap ?400/i, 'MDY', '중형주'],
  [/pharmaceutical/i, 'IHE', '제약'], [/retail/i, 'XRT', '소매'],
  [/smallcap ?600/i, 'IJR', '소형주'], [/sk hynix/i, '000660.KS', 'SK하이닉스'],
  [/cloud computing/i, 'SKYY', '클라우드'], [/\binnovation\b/i, 'ARKK', '혁신'],
  [/transportation/i, 'IYT', '운송'], [/uranium/i, 'URA', '우라늄'],
  [/internet/i, 'PNQI', '인터넷'], [/high beta/i, 'SPHB', '고베타'],
  [/eafe/i, 'EFA', '선진국'], [/qqq/i, 'QQQ', 'QQQ'],
  [/vix/i, '^VIX', 'VIX'], [/quantum/i, 'QTUM', '양자'], [/high yield/i, 'HYG', '하이일드'], [/euro/i, 'FXE', '유로'], [/yen/i, 'FXY', '엔'],
];
const BAD = /inverse|bear|short|ultrashort|weeklypay|income|covered call|buffer|defined|tactical|enhanced|-\s?[23]x|100%\s*&/i;
function levOf(name) {
  const m = name.match(/\b([23])\s?(?:x|leveraged)\b/i);
  if (m) return Number(m[1]);
  if (/ultrapro/i.test(name)) return 3;
  if (/\bultra\b/i.test(name)) return 2;
  if (/double long/i.test(name)) return 2;
  return 0;
}
function mapUnderlying(name) {
  let m = name.match(/\b[23][xX]\s+[Ll]ong\s+([A-Z]{1,5})\b/) || name.match(/\b[Dd]aily\s+([A-Z]{1,5})\s+[Bb]ull\s+[23][xX]\b/);
  if (m && !/^(LONG|DAILY|BULL|ETF|ETN|TARGET|SK|VIX)$/.test(m[1])) return { under: m[1], group: '단일', name: m[1] };
  const phrase = (name.match(/\blong\s+(.+?)\s+daily\b/i) || name.match(/\bdaily\s+(.+?)\s+bull\b/i) || name.match(/\bultra\s+(.+?)(?:\s+etf)?$/i) || [])[1];
  if (phrase) {
    const key = phrase.trim().toLowerCase().replace(/\s+(daily|target|etf|etn)$/i, '');
    if (COMPANY[key]) return { under: COMPANY[key], group: '단일', name: COMPANY[key] };
  }
  for (const [re, under, nm] of KEYWORD) if (re.test(name)) return { under, group: '지수', name: nm };
  m = name.match(/\b[Uu]ltra\s+([A-Z]{2,5})(?:\s+ETF)?\s*$/);
  if (m && !/^(MSCI|DJ|ETHER|SILVER|GOLD)$/.test(m[1])) return { under: m[1], group: '단일', name: m[1] };
  return null;
}
async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', Accept: 'application/json,text/html' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(url + ' HTTP ' + res.status);
  return res.text();
}
async function discoverUS() {
  const out = [];
  // 1) Nasdaq ETF 스크리너 (미국 상장 ETF 전체 이름)
  try {
    const txt = await fetchText('https://api.nasdaq.com/api/screener/etf?tableonly=true&limit=9999&offset=0');
    const j = JSON.parse(txt);
    const rows = (j.data && (j.data.rows || j.data.data && j.data.data.rows)) || [];
    for (const r of rows) {
      const sym = String(r.symbol || '').trim().toUpperCase();
      const name = String(r.companyName || r.name || '').trim();
      if (sym && name) out.push({ etf: sym, label: name });
    }
    if (out.length) console.log('discovery nasdaq screener rows', out.length);
  } catch (e) { console.log('discovery nasdaq screener failed:', e.message); }
  // 2) Nasdaq Dorsey Wright 레버리지 ETF 목록 (스크리너 실패·누락 보완)
  try {
    const html = await fetchText('https://dorseywright.nasdaq.com/reports/database/chartlists/list/16');
    const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, '\n').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ');
    const lines = text.split('\n').map((x) => x.trim()).filter(Boolean);
    for (let i = 0; i + 2 < lines.length; i++) {
      if (/^[A-Z][A-Z0-9.]{0,6}$/.test(lines[i]) && /^[123]X$/.test(lines[i + 2]) && lines[i + 1].length > 5) {
        out.push({ etf: lines[i], label: lines[i + 1] });
      }
    }
    console.log('discovery dorsey rows total', out.length);
  } catch (e) { console.log('discovery dorsey failed:', e.message); }
  const seen = new Map();
  for (const c of out) if (!seen.has(c.etf)) seen.set(c.etf, c);
  return [...seen.values()];
}
async function probeUK(underlyings, checked) {
  const found = [];
  const today = new Date().toISOString().slice(0, 10);
  const jobs = [];
  for (const under of underlyings) {
    if (!/^[A-Z]{1,5}$/.test(under)) continue;
    const pats = [...new Set([under.slice(0, 3) + '3.L', under + '3.L', '3' + under.slice(0, 3) + '.L'])];
    for (const sym of pats) {
      const last = checked[sym];
      if (last && (Date.parse(today) - Date.parse(last)) < 3 * 86400000) continue;
      jobs.push({ sym, under });
    }
  }
  let idx = 0, stopped = false;
  async function worker() {
    while (idx < jobs.length && !stopped) {
      const { sym, under } = jobs[idx++];
      try {
        const { points, meta } = await fetchChart(sym, new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10), '1d');
        checked[sym] = today;
        const nm = String(meta.longName || meta.shortName || '');
        if (points.length && /3\s?x\s+long/i.test(nm) && !BAD.test(nm)
          && (nm.toUpperCase().includes('(' + under + ')') || nm.toUpperCase().includes(' ' + under + ' ') || nm.toUpperCase().includes(' ' + under + ' ETP'))) {
          found.push({ etf: sym, under, lev: 3, group: '영국장', name: under, label: nm });
        }
      } catch (e) {
        if (/HTTP 429/.test(e.message)) { stopped = true; console.log('uk probe rate limited, stop'); }
        else checked[sym] = today;
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  const byUnder = new Map();
  for (const f of found.sort((a, b) => (a.etf.startsWith('3') ? 1 : 0) - (b.etf.startsWith('3') ? 1 : 0))) {
    if (!byUnder.has(f.under)) byUnder.set(f.under, f);
  }
  const deduped = [...byUnder.values()];
  console.log('uk probe jobs', jobs.length, 'found', deduped.map((f) => f.etf).join(',') || '-');
  return deduped;
}
function loadDiscovery() {
  if (!existsSync(DISCOVERY_FILE)) return { pairs: [], pending: [], ukChecked: {} };
  try { const d = JSON.parse(readFileSync(DISCOVERY_FILE, 'utf8')); return { pairs: d.pairs || [], pending: d.pending || [], ukChecked: d.ukChecked || {} }; }
  catch { return { pairs: [], pending: [], ukChecked: {} }; }
}

// ---------- 본 수집 ----------
const discovery = loadDiscovery();
const known = new Set(PAIRS.map((p) => p.etf));
const autoPairs = []; // 오늘 새로 확인한 매핑이 우선 (과거 오매핑 자동 교정)
let pending = [];
try {
  const cands = await discoverUS();
  cands.push({ etf: 'BITX', label: '2x Bitcoin Strategy ETF' }); // 목록 출처에 없어도 매일 확인하는 인기 종목
  for (const c of cands) {
    if (known.has(c.etf) || /\.TR$/.test(c.etf) || BAD.test(c.label)) continue;
    const lev = levOf(c.label);
    if (lev !== 2 && lev !== 3) continue;
    const mapped = mapUnderlying(c.label);
    if (!mapped) { pending.push({ etf: c.etf, label: c.label, lev, reason: '기초자산 확정 못 함' }); continue; }
    autoPairs.push({ etf: c.etf, under: mapped.under, lev, group: mapped.group, name: mapped.name, label: c.label });
    known.add(c.etf);
  }
} catch (e) { console.log('discovery failed, keep persisted auto pairs:', e.message); }
const ukUnderlyings = [...new Set([...PAIRS, ...autoPairs].filter((p) => p.group === '단일').map((p) => p.under))];
try {
  const uk = await probeUK(ukUnderlyings, discovery.ukChecked);
  for (const p of uk) if (!known.has(p.etf)) { autoPairs.push(p); known.add(p.etf); }
} catch (e) { console.log('uk discovery failed:', e.message); }
for (const p of discovery.pairs) if (!known.has(p.etf)) { autoPairs.push(p); known.add(p.etf); }
console.log('pairs curated', PAIRS.length, 'auto', autoPairs.length, 'pending', pending.length);
if (process.env.DISCOVERY_ONLY) {
  console.log(JSON.stringify({ autoPairs, pending: pending.slice(0, 80) }, null, 1));
  process.exit(0);
}

async function fetchSeries(symbol, since) {
  const weekly = await fetchChart(symbol, since, '1wk');
  let points = weekly.points;
  const divMap = new Map(weekly.divs.map((d) => [d[0], d]));
  try {
    const dailySince = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10);
    const daily = await fetchChart(symbol, dailySince, '1d');
    for (const d of daily.divs) divMap.set(d[0], d);
    if (daily.points.length && points.length) {
      const cutoff = points[points.length - 1].date;
      const tail = daily.points.filter((p) => p.date >= cutoff);
      if (tail.length) points = points.slice(0, -1).concat(tail);
    }
  } catch (e) { console.log(symbol, 'daily tail failed:', e.message); }
  return { points, divs: [...divMap.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)) };
}
async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const it = items[i++]; await fn(it); }
  }));
}

const allPairs = [...PAIRS.map((p) => ({ ...p, curated: true })), ...autoPairs];
const symbols = {};
const okPairs = [];
const failedAuto = [];
// 1) 상품 먼저 (상장일 확인 + 자동 종목 검증)
await pool(allPairs, 6, async (pair) => {
  try {
    const { points, divs } = await fetchSeries(pair.etf, SINCE);
    if (points.length < 2) throw new Error('points<2');
    symbols[pair.etf] = pack(points);
    if (divs.length) symbols[pair.etf].div = divs;
    pair._start = points[0].date;
    okPairs.push(pair);
    console.log(pair.etf, points[0].date, '->', points[points.length - 1].date, points.length, 'pts, div', divs.length);
  } catch (e) {
    if (pair.curated) throw e;
    failedAuto.push({ etf: pair.etf, label: pair.label || '', reason: e.message });
    console.log('auto skip', pair.etf, e.message);
  }
});
// 2) 기초자산 (자동 종목은 상장일부터만 받아 용량 절약, 기존 종목은 2000년부터)
const underSince = {};
for (const p of okPairs) {
  const since = p.curated ? SINCE : p._start;
  if (!underSince[p.under] || since < underSince[p.under]) underSince[p.under] = since;
}
const badUnder = new Set();
await pool(Object.entries(underSince), 6, async ([sym, since]) => {
  if (symbols[sym]) return;
  try {
    const { points, divs } = await fetchSeries(sym, since);
    if (points.length < 2) throw new Error('points<2');
    symbols[sym] = pack(points);
    if (divs.length) symbols[sym].div = divs;
    console.log(sym, points[0].date, '->', points[points.length - 1].date, points.length, 'pts, div', divs.length);
  } catch (e) {
    const neededByCurated = okPairs.some((p) => p.curated && p.under === sym);
    if (neededByCurated) throw e;
    badUnder.add(sym);
    console.log('under skip', sym, e.message);
  }
});
const finalPairs = okPairs.filter((p) => symbols[p.under] && !badUnder.has(p.under))
  .sort((a, b) => (a.curated === b.curated ? a.etf.localeCompare(b.etf) : a.curated ? -1 : 1));
for (const p of okPairs) if (!finalPairs.includes(p) && !p.curated) failedAuto.push({ etf: p.etf, label: p.label || '', reason: '기초자산 데이터 없음 ' + p.under });
let asOf = '';
for (const p of finalPairs) if (symbols[p.etf].end > asOf) asOf = symbols[p.etf].end;
const usedSymbols = {};
for (const p of finalPairs) { usedSymbols[p.etf] = symbols[p.etf]; usedSymbols[p.under] = symbols[p.under]; }
const data = {
  asOf,
  source: 'Yahoo Finance 공개 시세·배당 이력 매일 갱신 스냅샷 (주간 종가 + 최신일 종가, 분할 조정)',
  pairs: finalPairs.map((p) => ({ etf: p.etf, under: p.under, lev: p.lev, group: p.group, name: p.name, since: symbols[p.etf].start })),
  symbols: usedSymbols,
};
mkdirSync(join(root, 'data'), { recursive: true });
const json = JSON.stringify(data);
writeFileSync(join(root, 'data', 'history.json'), json + '\n');
writeFileSync(join(root, 'data', 'history.js'), 'window.HODL_HISTORY=' + json + ';\n');
const persisted = finalPairs.filter((p) => !p.curated)
  .map((p) => ({ etf: p.etf, under: p.under, lev: p.lev, group: p.group, name: p.name, label: p.label || '' }));
writeFileSync(DISCOVERY_FILE, JSON.stringify({
  updatedAt: new Date().toISOString(), pairs: persisted,
  pending: [...pending, ...failedAuto], ukChecked: discovery.ukChecked,
}, null, 1) + '\n');
console.log('asOf', asOf, 'pairs', finalPairs.length, 'json bytes', Buffer.byteLength(json));
if (Buffer.byteLength(json) > 900000) console.log('WARN history.json >900KB, 용량 점검 필요');
