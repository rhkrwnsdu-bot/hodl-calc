'use strict';
/* 공유: URL 파라미터 링크 복사, 결과 텍스트 복사, 1080x1080 이미지 카드 다운로드 */
window.HodlShare = (function () {

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; })
        .catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    var ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      // iOS Safari는 select()만으로 선택이 안 잡히는 경우가 있어 범위까지 지정한다
      try { ta.setSelectionRange(0, ta.value.length); } catch (e2) { /* 무시 */ }
      return document.execCommand('copy');
    } catch (e) {
      return false;
    } finally {
      if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
    }
  }

  function buildShareUrl(params) {
    var qs = Object.keys(params)
      .filter(function (k) { return params[k] !== '' && params[k] != null; })
      .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); })
      .join('&');
    return location.origin + location.pathname + (qs ? '?' + qs : '');
  }

  function wrapLines(ctx, text, maxWidth) {
    var words = String(text).split(' ');
    var lines = [], cur = '';
    words.forEach(function (word) {
      var trial = cur ? cur + ' ' + word : word;
      if (ctx.measureText(trial).width > maxWidth && cur) {
        lines.push(cur); cur = word;
      } else cur = trial;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  // 1080x1080 결과 카드: 핵심 숫자 하나만 크게 + 매수날짜 + 차트
  function fitFont(ctx, text, weight, size, maxWidth) {
    while (size > 28) {
      ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
      if (ctx.measureText(text).width <= maxWidth) break;
      size -= 6;
    }
    return size;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  // 차트 패널: 메인 선은 빛나는 굵은 선 + 아래 그라데이션 채움, 보조선은 얇게
  function drawCardChart(ctx, chart, S) {
    var lines = (chart.lines || []).filter(function (ln) { return ln.points && ln.points.length > 1; });
    if (!lines.length) return;
    var px = 70, py = 596, pw = S - 140, ph = 378;
    roundRect(ctx, px, py, pw, ph, 30);
    ctx.fillStyle = 'rgba(255,255,255,.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.13)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 범례
    ctx.textAlign = 'left';
    ctx.font = 'bold 30px system-ui, sans-serif';
    var lx = px + 36;
    lines.forEach(function (ln) {
      if (!ln.label) return;
      ctx.strokeStyle = ln.color;
      ctx.lineWidth = ln.main ? 7 : 4;
      ctx.setLineDash(ln.dash || []);
      ctx.beginPath(); ctx.moveTo(lx, py + 44); ctx.lineTo(lx + 44, py + 44); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#c9d2e0';
      ctx.fillText(ln.label, lx + 56, py + 55);
      lx += 56 + ctx.measureText(ln.label).width + 42;
    });

    var x0 = px + 40, x1 = px + pw - 40, y0 = py + 86, y1 = py + ph - 58;
    var min = Infinity, max = -Infinity, t0 = Infinity, t1 = -Infinity;
    lines.forEach(function (ln) {
      ln.points.forEach(function (pt) {
        if (pt.v < min) min = pt.v;
        if (pt.v > max) max = pt.v;
        if (pt.t < t0) t0 = pt.t;
        if (pt.t > t1) t1 = pt.t;
      });
    });
    if (!isFinite(min) || t1 <= t0) return;
    var lo = Math.min(0, min), hi = max + (max - lo) * 0.06;
    if (hi <= lo) hi = lo + 1;
    function X(t) { return x0 + ((t - t0) / (t1 - t0)) * (x1 - x0); }
    function Y(v) { return y0 + (1 - (v - lo) / (hi - lo)) * (y1 - y0); }

    // 가로 눈금선
    ctx.lineWidth = 1.5;
    for (var g = 0; g <= 3; g++) {
      var gy = y0 + (y1 - y0) * g / 3;
      ctx.strokeStyle = 'rgba(255,255,255,' + (g === 3 ? '.22' : '.08') + ')';
      ctx.setLineDash(g === 3 ? [] : [6, 8]);
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
    }
    ctx.setLineDash([]);

    // 보조선 먼저, 메인 선 마지막
    var ordered = lines.slice().sort(function (a, b) { return (a.main ? 1 : 0) - (b.main ? 1 : 0); });
    ordered.forEach(function (ln) {
      var pts = ln.points;
      if (ln.main) {
        var fill = ctx.createLinearGradient(0, y0, 0, y1);
        fill.addColorStop(0, hexA(ln.color, 0.42));
        fill.addColorStop(1, hexA(ln.color, 0.0));
        ctx.beginPath();
        pts.forEach(function (pt, i) {
          if (i === 0) ctx.moveTo(X(pt.t), Y(pt.v)); else ctx.lineTo(X(pt.t), Y(pt.v));
        });
        ctx.lineTo(X(pts[pts.length - 1].t), y1);
        ctx.lineTo(X(pts[0].t), y1);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.beginPath();
      pts.forEach(function (pt, i) {
        if (i === 0) ctx.moveTo(X(pt.t), Y(pt.v)); else ctx.lineTo(X(pt.t), Y(pt.v));
      });
      ctx.strokeStyle = ln.color;
      ctx.lineWidth = ln.main ? 8 : 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash(ln.dash || []);
      if (ln.main) { ctx.shadowColor = hexA(ln.color, 0.65); ctx.shadowBlur = 22; }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.setLineDash([]);
      // 시작점·끝점
      var first = pts[0], last = pts[pts.length - 1];
      ctx.beginPath(); ctx.arc(X(first.t), Y(first.v), ln.main ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = ln.color; ctx.fill();
      ctx.beginPath(); ctx.arc(X(last.t), Y(last.v), ln.main ? 7 : 4, 0, Math.PI * 2);
      ctx.fillStyle = ln.endColor || ln.color; ctx.fill();
      if (ln.main) {
        ctx.beginPath(); ctx.arc(X(last.t), Y(last.v), 6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill();
      }
    });

    // 시작·끝 날짜
    if (chart.xLabels && chart.xLabels.length) {
      ctx.fillStyle = '#8b95a7';
      ctx.font = '30px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(chart.xLabels[0], x0, py + ph - 18);
      ctx.textAlign = 'right';
      ctx.fillText(chart.xLabels[chart.xLabels.length - 1], x1, py + ph - 18);
    }
  }
  function drawDatePill(ctx, text, S, cy) {
    ctx.font = 'bold 40px system-ui, sans-serif';
    var w = Math.min(S - 140, ctx.measureText(text).width + 72);
    roundRect(ctx, (S - w) / 2, cy - 36, w, 66, 33);
    ctx.fillStyle = 'rgba(247,147,26,.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,147,26,.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffb35c';
    ctx.textAlign = 'center';
    fitFont(ctx, text, 'bold', 40, w - 56);
    ctx.fillText(text, S / 2, cy + 14);
  }
  function buildCardCanvas(title, lines, lang, card) {
    var S = 1080;
    var canvas = document.createElement('canvas');
    canvas.width = S; canvas.height = S;
    var ctx = canvas.getContext('2d');
    var grad = ctx.createLinearGradient(0, 0, S, S);
    grad.addColorStop(0, '#10141f');
    grad.addColorStop(1, '#1d2436');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#f7931a';
    ctx.fillRect(0, 0, S, 16);
    ctx.textAlign = 'center';

    var c = card || { kicker: title, hero: '', sub: (lines && lines[0]) || '', tone: 'flat' };
    var hasChart = !!(c.chart && c.chart.lines && c.chart.lines.length);
    // 브랜드
    ctx.fillStyle = '#f7931a';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.fillText(lang === 'jp' ? 'レバ計算機' : (lang === 'en' ? 'Lever Calculator' : '레버 계산기'), S / 2, hasChart ? 100 : 118);

    // 종목·설명 한 줄
    if (c.kicker) {
      ctx.fillStyle = '#d7dde8';
      fitFont(ctx, c.kicker, 'bold', hasChart ? 58 : 62, S - 160);
      ctx.fillText(c.kicker, S / 2, hasChart ? 212 : 360);
    }
    // 핵심 숫자 초대형
    if (c.hero) {
      ctx.fillStyle = c.tone === 'up' ? (lang === 'en' ? '#35c759' : '#ff5c5c') : (c.tone === 'down' ? (lang === 'en' ? '#ff5c5c' : '#4da3ff') : '#ffffff');
      fitFont(ctx, c.hero, 'bold', hasChart ? 185 : 210, S - 120);
      ctx.fillText(c.hero, S / 2, hasChart ? 375 : 600);
    }
    // 금액 변화 한 줄
    if (c.sub) {
      ctx.fillStyle = '#ffffff';
      fitFont(ctx, c.sub, 'bold', hasChart ? 60 : 64, S - 160);
      ctx.fillText(c.sub, S / 2, hasChart ? 472 : 760);
    }
    // 매수날짜 알약
    if (c.date) drawDatePill(ctx, c.date, S, hasChart ? 540 : 852);
    if (hasChart) drawCardChart(ctx, c.chart, S);
    if (c.note && !hasChart) {
      ctx.fillStyle = '#8b95a7';
      fitFont(ctx, c.note, 'normal', 42, S - 160);
      ctx.fillText(c.note, S / 2, c.date ? 942 : 850);
    }
    ctx.fillStyle = '#8b95a7';
    ctx.font = '38px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('hodlplaza.com/calc', S / 2, S - 48);

    return canvas;
  }
  function downloadCard(title, lines, lang, card) {
    var canvas = buildCardCanvas(title, lines, lang, card);
    var a = document.createElement('a');
    a.download = 'hodl-calc-card.png';
    a.href = canvas.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
  function dataUrlToBlob(dataUrl) {
    var parts = dataUrl.split(',');
    var mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/png';
    var bin = atob(parts[1]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }
  function downloadBlob(blob) {
    var a = document.createElement('a');
    a.download = 'hodl-calc-card.png';
    a.href = URL.createObjectURL(blob);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    return 'downloaded';
  }
  // 이미지 자체를 클립보드에 복사해 카톡 등에 그대로 붙여넣게 한다 (링크·글 공유 아님)
  function copyImage(blob) {
    if (navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem !== 'undefined') {
      var item = {};
      item['image/png'] = blob;
      return navigator.clipboard.write([new ClipboardItem(item)])
        .then(function () { return 'image-copied'; })
        .catch(function () { return downloadBlob(blob); });
    }
    return Promise.resolve(downloadBlob(blob));
  }
  // 카드 이미지 공유: 파일 공유 되는 기기(휴대폰)는 공유창으로 이미지 파일만,
  // 안 되는 기기(PC 크롬 등)는 이미지 복사로 붙여넣기, 그것도 안 되면 파일 저장
  function shareCard(title, lines, lang, card) {
    var canvas = buildCardCanvas(title, lines, lang, card);
    var blob = dataUrlToBlob(canvas.toDataURL('image/png'));
    var file = null;
    try {
      file = new File([blob], 'hodl-calc-card.png', { type: 'image/png' });
    } catch (e) { file = null; }
    if (navigator.share && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file] })
        .then(function () { return 'shared'; })
        .catch(function (err) {
          return err && err.name === 'AbortError' ? 'cancelled' : copyImage(blob);
        });
    }
    return copyImage(blob);
  }

  return { copyText: copyText, buildShareUrl: buildShareUrl, downloadCard: downloadCard, shareCard: shareCard };
})();
