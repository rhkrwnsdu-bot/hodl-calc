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

  // 1080x1080 결과 카드: 핵심 숫자 하나만 크게 (종목·수익률·금액 변화)
  function fitFont(ctx, text, weight, size, maxWidth) {
    while (size > 28) {
      ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
      if (ctx.measureText(text).width <= maxWidth) break;
      size -= 6;
    }
    return size;
  }
  function downloadCard(title, lines, lang, card) {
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

    // 브랜드
    ctx.fillStyle = '#f7931a';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.fillText(lang === 'en' ? 'Leverage Calculator' : '레버리지 계산기', S / 2, 118);

    var c = card || { kicker: title, hero: '', sub: (lines && lines[0]) || '', tone: 'flat' };
    // 종목·설명 한 줄
    if (c.kicker) {
      ctx.fillStyle = '#d7dde8';
      fitFont(ctx, c.kicker, 'bold', 62, S - 160);
      ctx.fillText(c.kicker, S / 2, 360);
    }
    // 핵심 숫자 초대형
    if (c.hero) {
      ctx.fillStyle = c.tone === 'up' ? '#35c759' : (c.tone === 'down' ? '#ff5c5c' : '#ffffff');
      fitFont(ctx, c.hero, 'bold', 210, S - 120);
      ctx.fillText(c.hero, S / 2, 600);
    }
    // 금액 변화 한 줄
    if (c.sub) {
      ctx.fillStyle = '#ffffff';
      fitFont(ctx, c.sub, 'bold', 64, S - 160);
      ctx.fillText(c.sub, S / 2, 760);
    }
    if (c.note) {
      ctx.fillStyle = '#8b95a7';
      fitFont(ctx, c.note, 'normal', 42, S - 160);
      ctx.fillText(c.note, S / 2, 850);
    }
    ctx.fillStyle = '#8b95a7';
    ctx.font = '38px system-ui, sans-serif';
    ctx.fillText(lang === 'en' ? 'hodlplaza.com/calc · simplified, not advice' : 'hodlplaza.com/calc · 간이 계산', S / 2, S - 70);

    var a = document.createElement('a');
    a.download = 'hodl-calc-card.png';
    a.href = canvas.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  return { copyText: copyText, buildShareUrl: buildShareUrl, downloadCard: downloadCard };
})();
