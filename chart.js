'use strict';
/* Canvas 라인 그래프 (외부 라이브러리 없음) */
window.HodlChart = (function () {
  var COLORS = { 1: '#f7931a', 2: '#4da3ff', 3: '#ff5c8a' };

  function fmtCompact(v) {
    var a = Math.abs(v);
    if (window.HODL_UI_LANG === 'en' || window.HODL_UI_LANG === 'jp') {
      if (a >= 1e6) return '$' + trimNum(v / 1e6) + 'M';
      if (a >= 1e3) return '$' + trimNum(v / 1e3) + 'K';
      return '$' + Math.round(v);
    }
    if (a >= 1e8) return trimNum(v / 1e8) + '억';
    if (a >= 1e4) return trimNum(v / 1e4) + '만';
    return String(Math.round(v));
  }
  function trimNum(x) {
    var s = x.toFixed(Math.abs(x) >= 100 ? 0 : 1);
    return s.replace(/\.0$/, '');
  }
  // 중복 없는 "예쁜" Y축 눈금: 1/2/2.5/5/10 단계로 고른다
  function niceTicks(min, max, count) {
    if (!(max > min)) { max = min + 1; }
    var raw = (max - min) / (count || 4);
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var steps = [1, 2, 2.5, 5, 10];
    var step = mag * 10;
    for (var i = 0; i < steps.length; i++) {
      if (mag * steps[i] >= raw) { step = mag * steps[i]; break; }
    }
    var lo = Math.floor(min / step) * step;
    var hi = Math.ceil(max / step) * step;
    var ticks = [];
    for (var v = lo; v <= hi + step * 0.001; v += step) ticks.push(Math.round(v * 1000) / 1000);
    return { lo: lo, hi: hi, ticks: ticks };
  }

  function setup(canvas, hCss) {
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth || 350;
    var h = canvas.clientHeight || hCss || 220;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  // 감쇠 시뮬레이션: series {1:[],2:[],3:[]}
  function draw(canvas, series, highlight) {
    if (!canvas || !canvas.getContext) return;
    var s = setup(canvas, 220), ctx = s.ctx, w = s.w, h = s.h;
    var padL = 46, padR = 10, padT = 14, padB = 24;
    var iw = w - padL - padR, ih = h - padT - padB;
    var min = Infinity, max = -Infinity, len = 0;
    [1, 2, 3].forEach(function (L) {
      (series[L] || []).forEach(function (v) { if (v < min) min = v; if (v > max) max = v; });
      len = Math.max(len, (series[L] || []).length);
    });
    if (!isFinite(min) || len < 2) return;
    var axis = niceTicks(Math.min(0, min), max, 4);
    function x(i) { return padL + (i / (len - 1)) * iw; }
    function y(v) { return padT + (1 - (v - axis.lo) / (axis.hi - axis.lo)) * ih; }
    ctx.font = '11px system-ui, sans-serif';
    axis.ticks.forEach(function (gv) {
      ctx.strokeStyle = 'rgba(128,140,160,.25)';
      ctx.beginPath(); ctx.moveTo(padL, y(gv)); ctx.lineTo(w - padR, y(gv)); ctx.stroke();
      ctx.fillStyle = '#8b95a7'; ctx.textAlign = 'right';
      ctx.fillText(fmtCompact(gv), padL - 5, y(gv) + 4);
    });
    ctx.fillStyle = '#8b95a7'; ctx.textAlign = 'left';
    ctx.fillText(window.HODL_UI_LANG === 'en' ? '0d' : (window.HODL_UI_LANG === 'jp' ? '0日' : '0일'), padL, h - 7);
    ctx.textAlign = 'right';
    ctx.fillText((len - 1) + (window.HODL_UI_LANG === 'en' ? 'd' : (window.HODL_UI_LANG === 'jp' ? '日' : '일')), w - padR, h - 7);
    [1, 2, 3].forEach(function (L) {
      var path = series[L] || [];
      ctx.beginPath();
      path.forEach(function (v, i) { if (i === 0) ctx.moveTo(x(i), y(v)); else ctx.lineTo(x(i), y(v)); });
      ctx.strokeStyle = COLORS[L];
      ctx.lineWidth = L === highlight ? 3 : 1.6;
      ctx.globalAlpha = highlight && L !== highlight && L !== 1 ? 0.55 : 1;
      ctx.stroke(); ctx.globalAlpha = 1;
      if (path.length) {
        ctx.beginPath();
        ctx.arc(x(path.length - 1), y(path[path.length - 1]), 1.9, 0, Math.PI * 2);
        ctx.fillStyle = COLORS[L]; ctx.fill();
      }
    });
  }

  // 실제 날짜 3선 그래프: lines=[{color, points:[{t:epochDay, v:원}]}]
  function drawLines(canvas, lines, xLabels) {
    if (!canvas || !canvas.getContext || !lines.length) return;
    var s = setup(canvas, 200), ctx = s.ctx, w = s.w, h = s.h;
    var padL = 46, padR = 10, padT = 12, padB = 24;
    var iw = w - padL - padR, ih = h - padT - padB;
    var min = Infinity, max = -Infinity, t0 = Infinity, t1 = -Infinity;
    lines.forEach(function (ln) {
      ln.points.forEach(function (p) {
        if (p.v < min) min = p.v;
        if (p.v > max) max = p.v;
        if (p.t < t0) t0 = p.t;
        if (p.t > t1) t1 = p.t;
      });
    });
    if (!isFinite(min) || t1 <= t0) return;
    var axis = niceTicks(Math.min(0, min), max, 4);
    function x(t) { return padL + ((t - t0) / (t1 - t0)) * iw; }
    function y(v) { return padT + (1 - (v - axis.lo) / (axis.hi - axis.lo)) * ih; }
    ctx.font = '11px system-ui, sans-serif';
    axis.ticks.forEach(function (gv) {
      ctx.strokeStyle = 'rgba(128,140,160,.25)';
      ctx.beginPath(); ctx.moveTo(padL, y(gv)); ctx.lineTo(w - padR, y(gv)); ctx.stroke();
      ctx.fillStyle = '#8b95a7'; ctx.textAlign = 'right';
      ctx.fillText(fmtCompact(gv), padL - 5, y(gv) + 4);
    });
    ctx.fillStyle = '#8b95a7';
    if (xLabels && xLabels.length) {
      ctx.textAlign = 'left'; ctx.fillText(xLabels[0], padL, h - 7);
      ctx.textAlign = 'right'; ctx.fillText(xLabels[xLabels.length - 1], w - padR, h - 7);
    }
    lines.forEach(function (ln, idx) {
      ctx.beginPath();
      ln.points.forEach(function (p, i) { if (i === 0) ctx.moveTo(x(p.t), y(p.v)); else ctx.lineTo(x(p.t), y(p.v)); });
      ctx.strokeStyle = ln.color;
      ctx.lineWidth = idx === 0 ? 3 : 1.8;
      ctx.setLineDash(ln.dash || []);
      ctx.stroke(); ctx.setLineDash([]);
      var lastP = ln.points[ln.points.length - 1];
      if (lastP) {
        ctx.beginPath(); ctx.arc(x(lastP.t), y(lastP.v), 1.9, 0, Math.PI * 2);
        ctx.fillStyle = ln.endColor || ln.color; ctx.fill();
        ctx.lineWidth = 0.9; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      }
    });
  }

  return { draw: draw, drawLines: drawLines, niceTicks: niceTicks, fmtCompact: fmtCompact, COLORS: COLORS };
})();
