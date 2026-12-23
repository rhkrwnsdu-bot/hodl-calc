'use strict';
/*
 * hodl-calc 분석 스텁 (기본 비활성, 개인정보 미수집)
 *
 * - 설정값이 비어 있으면 외부 요청 0건인 no-op 이다.
 *   이벤트는 메모리 링버퍼(최대 100건)에만 남고 어디에도 전송·저장되지 않는다.
 * - 켜는 법 (둘 중 하나):
 *   a) 이 파일의 DEFAULT_CONFIG 에 값을 채운다.
 *   b) index.html 에서 이 스크립트보다 먼저
 *      window.HODL_ANALYTICS_CONFIG = { cloudflareToken: '...', ga4MeasurementId: 'G-...' }
 *      를 정의한다.
 * - Cloudflare Web Analytics: 토큰이 있으면 beacon 스크립트만 주입한다.
 *   (페이지뷰 수집용이며 커스텀 이벤트 API가 없어 track() 이벤트는 전송되지 않는다.)
 * - GA4: 측정 ID(G-...)가 있으면 gtag.js 를 주입하고 track() 이벤트를 전송한다.
 *   광고 신호·개인화 신호는 끈다.
 * - 개인정보 미수집 원칙:
 *   입력 금액·수량 등 사용자가 넣은 값은 이벤트에 절대 싣지 않는다.
 *   prop 은 허용목록(ALLOWED_PROP_KEYS)의 짧은 분류값만 통과한다.
 *   쿠키·지문(fingerprint)·사용자 식별자를 만들지 않는다.
 * - 유입 출처: URL 의 utm_source/medium/campaign 만 읽어
 *   sessionStorage 에 "첫 유입" 한 번만 저장한다 (탭을 닫으면 사라짐).
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) root.HodlAnalytics = api;
})(typeof window !== 'undefined' ? window : null, function (root) {

  var DEFAULT_CONFIG = {
    cloudflareToken: '',   // 예: 'abcd1234...' (비우면 비활성)
    ga4MeasurementId: ''   // 예: 'G-XXXXXXXXXX' (비우면 비활성)
  };
  var UTM_KEY = 'hodl-calc-utm-v1';
  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'];
  // 이벤트 prop 허용목록: 분류값만. 금액·입력값 키는 여기 없어 자동 차단된다.
  var ALLOWED_PROP_KEYS = ['tab', 'preset', 'currency', 'result', 'scenario'];
  var MAX_EVENTS = 100;

  var config = {};
  var preset = (root && root.HODL_ANALYTICS_CONFIG) || {};
  Object.keys(DEFAULT_CONFIG).forEach(function (k) {
    config[k] = typeof preset[k] === 'string' ? preset[k].trim() : DEFAULT_CONFIG[k];
  });

  var events = []; // 메모리 전용 링버퍼 (전송·영속 저장 없음)
  var attribution = {};

  function cleanUtmValue(v) {
    if (v == null) return '';
    // 제어문자 제거 + 길이 제한 (임의 문자열이 그대로 저장·전송되지 않게)
    return String(v).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 64);
  }

  // "?utm_source=x&utm_medium=y" -> { utm_source: 'x', utm_medium: 'y' } (빈 값 제외)
  function parseUtm(search) {
    var out = {};
    if (!search || typeof URLSearchParams === 'undefined') return out;
    var qs = new URLSearchParams(search);
    UTM_KEYS.forEach(function (k) {
      var v = cleanUtmValue(qs.get(k));
      if (v) out[k] = v;
    });
    return out;
  }

  // 허용목록 키 + 짧은 문자열/불리언/유한 숫자만 통과
  function sanitizeProps(props) {
    var out = {};
    if (!props || typeof props !== 'object') return out;
    ALLOWED_PROP_KEYS.forEach(function (k) {
      var v = props[k];
      if (typeof v === 'string') out[k] = v.slice(0, 32);
      else if (typeof v === 'boolean') out[k] = v;
      else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    });
    return out;
  }

  function isValidEventName(name) {
    return typeof name === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(name);
  }
  function isValidGa4Id(id) {
    return typeof id === 'string' && /^G-[A-Z0-9]{4,}$/.test(id);
  }

  function isEnabled() {
    return Boolean(config.cloudflareToken || isValidGa4Id(config.ga4MeasurementId));
  }

  /* ---------- 첫 유입 UTM (sessionStorage, 1회만) ---------- */
  function captureAttribution() {
    if (!root) return;
    try {
      var saved = root.sessionStorage.getItem(UTM_KEY);
      if (saved) {
        var parsed = JSON.parse(saved);
        UTM_KEYS.forEach(function (k) {
          var v = cleanUtmValue(parsed && parsed[k]);
          if (v) attribution[k] = v;
        });
        return; // 첫 유입 유지: 이후 UTM 은 덮어쓰지 않는다
      }
    } catch (e) { /* 저장 불가 환경 무시 */ }
    var fresh = parseUtm(root.location && root.location.search);
    if (Object.keys(fresh).length) {
      attribution = fresh;
      try { root.sessionStorage.setItem(UTM_KEY, JSON.stringify(fresh)); } catch (e) { /* 무시 */ }
    }
  }

  /* ---------- 외부 제공자 주입 (설정값 있을 때만) ---------- */
  function injectScript(src, attrs) {
    var s = root.document.createElement('script');
    s.async = true;
    s.src = src;
    Object.keys(attrs || {}).forEach(function (k) { s.setAttribute(k, attrs[k]); });
    root.document.head.appendChild(s);
  }

  function initProviders() {
    if (!root || !root.document) return;
    if (config.cloudflareToken) {
      injectScript('https://static.cloudflareinsights.com/beacon.min.js', {
        'data-cf-beacon': JSON.stringify({ token: config.cloudflareToken })
      });
    }
    if (isValidGa4Id(config.ga4MeasurementId)) {
      root.dataLayer = root.dataLayer || [];
      root.gtag = root.gtag || function () { root.dataLayer.push(arguments); };
      root.gtag('js', new Date());
      root.gtag('config', config.ga4MeasurementId, {
        allow_google_signals: false,
        allow_ad_personalization_signals: false
      });
      injectScript('https://www.googletagmanager.com/gtag/js?id=' +
        encodeURIComponent(config.ga4MeasurementId));
    }
  }

  /*
   * 핵심 행동 이벤트 기록 API.
   * 예) HodlAnalytics.track('tab_view', { tab: 'tax' })
   *     HodlAnalytics.track('share_link_copy', { tab: 'lev', result: 'ok' })
   * 금액 등 입력값은 prop 에 넣어도 허용목록에서 걸러진다.
   */
  function track(name, props) {
    if (!isValidEventName(name)) return false;
    var clean = sanitizeProps(props);
    events.push({ name: name, props: clean });
    if (events.length > MAX_EVENTS) events.shift();
    if (root && isValidGa4Id(config.ga4MeasurementId) && typeof root.gtag === 'function') {
      var payload = {};
      Object.keys(clean).forEach(function (k) { payload[k] = clean[k]; });
      UTM_KEYS.forEach(function (k) { if (attribution[k]) payload[k] = attribution[k]; });
      root.gtag('event', name, payload);
    }
    // Cloudflare beacon 은 커스텀 이벤트를 받지 않으므로 여기서 전송하지 않는다.
    return true;
  }

  if (root) {
    captureAttribution();
    initProviders();
    track('page_view');
  }

  return {
    track: track,
    isEnabled: isEnabled,
    getAttribution: function () {
      var copy = {};
      Object.keys(attribution).forEach(function (k) { copy[k] = attribution[k]; });
      return copy;
    },
    // 검증·디버깅용 메모리 사본 (외부 전송 아님)
    getEvents: function () { return events.slice(); },
    // 순수 헬퍼 (Node 단위 검증용)
    parseUtm: parseUtm,
    sanitizeProps: sanitizeProps,
    isValidEventName: isValidEventName,
    isValidGa4Id: isValidGa4Id
  };
});
