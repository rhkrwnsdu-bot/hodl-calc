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

  // 1080x1080 결과 카드 PNG 다운로드
  function downloadCard(title, lines, lang) {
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
    ctx.fillRect(0, 0, S, 14);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f7931a';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(lang === 'en' ? 'Leverage Calculator' : '레버리지 계산기', 80, 130);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    var y = 240;
    wrapLines(ctx, title, S - 160).forEach(function (ln) {
      ctx.fillText(ln, 80, y); y += 82;
    });
    y += 30;
    ctx.font = '46px system-ui, sans-serif';
    lines.forEach(function (line) {
      ctx.fillStyle = '#d7dde8';
      wrapLines(ctx, line, S - 160).forEach(function (ln) {
        ctx.fillText(ln, 80, y); y += 66;
      });
      y += 14;
    });
    ctx.fillStyle = '#8b95a7';
    ctx.font = '38px system-ui, sans-serif';
    ctx.fillText(lang === 'en' ? 'hodlplaza.com · simplified, not advice' : 'hodlplaza.com · 간이 계산, 투자·세무 상담 아님', 80, S - 80);

    var a = document.createElement('a');
    a.download = 'hodl-calc-card.png';
    a.href = canvas.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  return { copyText: copyText, buildShareUrl: buildShareUrl, downloadCard: downloadCard };
})();
