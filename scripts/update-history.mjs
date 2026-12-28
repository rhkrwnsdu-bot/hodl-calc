// Yahoo Finance 공개 시세·배당 이력을 초경량 스냅샷으로 내장한다.
// 실행: node scripts/update-history.mjs  (주간 GitHub Actions가 자동 실행)
// 출력: data/history.json + data/history.js (오프라인 미니앱용 script 내장본, 내용 동일)
// 형식: 종목별 주간 종가를 첫 종가 + 주간수익률(1e-5 단위 정수) + 날짜 간격 문자열로 압축.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// 인기 12쌍 (인버스 제외). 기초자산은 2000-01-01부터, 상품은 실제 상장일부터만 (상장 전 가짜 데이터 없음).
// 주간 종가 스냅샷으로 용량을 ~300KB 이하로 유지한다.
const PAIRS = [
  { etf: 'TQQQ', under: 'QQQ', lev: 3, group: '지수' },
  { etf: 'QLD', under: 'QQQ', lev: 2, group: '지수' },
  { etf: 'SOXL', under: '^SOX', lev: 3, group: '지수' },
  { etf: 'TECL', under: 'XLK', lev: 3, group: '지수' },
  { etf: 'UPRO', under: '^GSPC', lev: 3, group: '지수' },
  { etf: 'TMF', under: 'TLT', lev: 3, group: '지수' },
  { etf: 'BITU', under: 'BTC-USD', lev: 2, group: '지수' },
  { etf: 'TSLL', under: 'TSLA', lev: 2, group: '단일' },
  { etf: 'NVDL', under: 'NVDA', lev: 2, group: '단일' },
  { etf: 'CONL', under: 'COIN', lev: 2, group: '단일' },
  { etf: 'MSTU', under: 'MSTR', lev: 2, group: '단일' },
  { etf: 'TSL3.L', under: 'TSLA', lev: 3, group: '영국장' },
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

function pack(points) {
  const gaps = [];
  const ret = [];
  let prevDay = null;
  let prevClose = null;
  for (const p of points) {
    const day = Math.round(Date.parse(p.date + 'T00:00:00Z') / 86400000);
    if (prevDay != null) {
      gaps.push(Math.min(35, day - prevDay).toString(36));
      ret.push(Math.round((p.close / prevClose - 1) * 100000));
    }
    prevDay = day;
    prevClose = p.close;
  }
  return {
    start: points[0].date,
    end: points[points.length - 1].date,
    first: Math.round(points[0].close * 10000) / 10000,
    last: Math.round(points[points.length - 1].close * 10000) / 10000,
    gaps: gaps.join(''),
    ret,
  };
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
  pairs: PAIRS.map((p) => ({ etf: p.etf, under: p.under, lev: p.lev, group: p.group, since: symbols[p.etf].start })),
  symbols,
};
mkdirSync(join(root, 'data'), { recursive: true });
const json = JSON.stringify(data);
writeFileSync(join(root, 'data', 'history.json'), json + '\n');
writeFileSync(join(root, 'data', 'history.js'), 'window.HODL_HISTORY=' + json + ';\n');
console.log('asOf', asOf, 'json bytes', Buffer.byteLength(json));
