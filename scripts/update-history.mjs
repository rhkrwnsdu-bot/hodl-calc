// Yahoo Finance 공개 시세·배당 이력을 초경량 스냅샷으로 내장한다.
// 실행: node scripts/update-history.mjs  (주간 GitHub Actions가 자동 실행)
// 출력: data/history.json + data/history.js (오프라인 미니앱용 script 내장본, 내용 동일)
// 형식: 종목별 주간 종가를 첫 종가 + 주간수익률(1e-5 단위 정수) + 날짜 간격 문자열로 압축.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// 2·3배 롱 ETF/ETN 68쌍 (인버스·베어 제외). 기초자산은 2000-01-01부터, 상품은 실제 상장일부터만 (상장 전 가짜 데이터 없음).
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
];
const SINCE = '2000-01-01';

async function fetchChart(symbol, since) {
  const p1 = Math.floor(Date.parse(since + 'T00:00:00Z') / 1000);
  const p2 = Math.floor(Date.now() / 1000) + 86400;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${p1}&period2=${p2}&interval=1wk&events=div,splits`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } });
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
  return { points, divs };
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

const symbols = {};
let asOf = '';
for (const pair of PAIRS) {
  for (const sym of [pair.etf, pair.under]) {
    if (symbols[sym]) continue;
    const { points, divs } = await fetchChart(sym, SINCE);
    symbols[sym] = pack(points);
    if (divs.length) symbols[sym].div = divs;
    if (symbols[sym].end > asOf) asOf = symbols[sym].end;
    console.log(sym, points[0].date, '->', points[points.length - 1].date, points.length, 'pts, div', divs.length);
  }
}

const data = {
  asOf,
  source: 'Yahoo Finance 공개 시세·배당 이력 주간 스냅샷 (분할 조정 종가)',
  pairs: PAIRS.map((p) => ({ etf: p.etf, under: p.under, lev: p.lev, group: p.group, name: p.name, since: symbols[p.etf].start })),
  symbols,
};
mkdirSync(join(root, 'data'), { recursive: true });
const json = JSON.stringify(data);
writeFileSync(join(root, 'data', 'history.json'), json + '\n');
writeFileSync(join(root, 'data', 'history.js'), 'window.HODL_HISTORY=' + json + ';\n');
console.log('asOf', asOf, 'json bytes', Buffer.byteLength(json));
