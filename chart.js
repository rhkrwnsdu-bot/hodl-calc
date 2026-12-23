'use strict';
/* Canvas 라인 그래프 (외부 라이브러리 없음) */
window.HodlChart = (function () {
  var COLORS = { 1: '#f7931a', 2: '#4da3ff', 3: '#ff5c8a' };

  function fmtCompact(v) {
    if (Math.abs(v) >= 1e8) return (v / 1e8).toFixed(1) + '억';
    if (Math.abs(v) >= 1e4) return Math.round(v / 1e4) + '만';
    return String(Math.round(v));
  }

  // series: {1:[...],2:[...],3:[...]}, highlight: 강조할 레버리지
  function draw(canvas, series, highlight) {
    if (!canvas || !canvas.getContext) return;
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth || 350;
    var h = canvas.clientHeight || 220;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    var padL = 44, padR = 10, padT = 14, padB = 24;
    var iw = w - padL - padR, ih = h - padT - padB;
    var min = Infinity, max = -Infinity, len = 0;
    [1, 2, 3].forEach(function (L) {
      (series[L] || []).forEach(function (v) {
        if (v < min) min = v;
        if (v > max) max = v;
      });
      len = Math.max(len, (series[L] || []).length);
    });
    if (!isFinite(min) || len < 2) return;
    if (max === min) { max += 1; min -= 1; }
    var span = max - min;
    min -= span * 0.05; max += span * 0.05;

    function x(i) { return padL + (i / (len - 1)) * iw; }
    function y(v) { return padT + (1 - (v - min) / (max - min)) * ih; }

    ctx.font = '11px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(128,140,160,.25)';
    ctx.fillStyle = '#8b95a7';
    ctx.lineWidth = 1;
    for (var g = 0; g <= 3; g++) {
      var gv = min + (max - min) * g / 3;
      var gy = y(gv);
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(w - padR, gy); ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(fmtCompact(gv), padL - 5, gy + 4);
    }
    ctx.textAlign = 'left';
    ctx.fillText('0일', padL, h - 7);
    ctx.textAlign = 'right';
    ctx.fillText((len - 1) + '일', w - padR, h - 7);

    [1, 2, 3].forEach(function (L) {
      var path = series[L] || [];
      ctx.beginPath();
      path.forEach(function (v, i) {
        if (i === 0) ctx.moveTo(x(i), y(v)); else ctx.lineTo(x(i), y(v));
      });
      ctx.strokeStyle = COLORS[L];
      ctx.lineWidth = L === highlight ? 3 : 1.6;
      ctx.globalAlpha = highlight && L !== highlight && L !== 1 ? 0.55 : 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (path.length) {
        ctx.beginPath();
        ctx.arc(x(path.length - 1), y(path[path.length - 1]), 3.5, 0, Math.PI * 2);
        ctx.fillStyle = COLORS[L];
        ctx.fill();
      }
    });
  }

  return { draw: draw, COLORS: COLORS };
})();
