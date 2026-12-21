/* TCG Profit & PSA 10 Scanner — content script
 * - Detects product / search pages on eBay, Mercari (US/JP), SNKRDUNK, Bunjang
 * - Floating white minimal widget (Shadow DOM) with live FX, net payout, PSA 10 EV,
 *   buy-candidate saving, cross-platform jump buttons and links to the Full Art Hunter web apps
 * - DEAL badges on search-result listings based on target price / page-average discount rules
 */
(function () {
  'use strict';
  if (window.top !== window) return;
  if (window.__tcgpsContentLoaded) return;
  window.__tcgpsContentLoaded = true;

  const T = globalThis.TCGProfit;
  const I18N = globalThis.TCGProfitI18N;
  const Store = globalThis.TCGStore;
  const CFG = globalThis.TCGPS_CONFIG || {};
  if (!T || !I18N || !Store) return;

  const PLAT_KEY = { ebay: 'platEbay', mercari: 'platMercari', mercari_jp: 'platMercariJp', snkrdunk: 'platSnkrdunk', bunjang: 'platBunjang', manual: 'platManual' };
  const WEB_APPS = (CFG && CFG.WEB_APPS) || {
    fullArtHunter: 'https://full-art-hunter.vercel.app',
    setRoi: 'https://tcg-set-roi.vercel.app',
    fullCalc: 'https://tcg-profit-calc.vercel.app'
  };

  const state = {
    platform: null,
    pageType: 'other',
    product: null,
    listings: [],
    dealCount: 0,
    settings: T.createDefaultSettings(),
    fx: T.defaultFx(),
    license: null,
    pro: false,
    daily: null,
    candidates: [],
    scanRemaining: null,
    limited: false,
    countedUrl: null,
    ui: { collapsed: false, closed: false },
    calc: null
  };

  let hostEl = null;
  let shadowRoot = null;
  let widgetApp = null;
  let widgetBuiltSig = '';
  let widgetSheet = null;
  let badgeSheet = null;
  let lastListingSig = '';
  let lastHref = location.href;
  let toastTimer = null;

  /* ------------------------------------------------------------------ */
  /* CSS (constructable stylesheets — unaffected by the host page CSP)   */
  /* ------------------------------------------------------------------ */

  const WIDGET_CSS = `
:host { all: initial; }
*, *::before, *::after { box-sizing: border-box; }
.card { width: 340px; background: #fff; color: #0f172a; border: 1px solid #e5e7eb; border-radius: 16px; overflow: hidden;
  box-shadow: 0 14px 36px rgba(15,23,42,.18), 0 2px 6px rgba(15,23,42,.08);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Pretendard", "Noto Sans KR", "Hiragino Sans", "Microsoft JhengHei", "Noto Sans", Roboto, Arial, sans-serif;
  font-size: 12px; line-height: 1.4; text-align: left; }
.card.collapsed .body { display: none; }
.head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 10px 9px 12px; border-bottom: 1px solid #eef0f4; }
.brand { display: flex; align-items: center; gap: 8px; min-width: 0; }
.logo { flex: none; width: 26px; height: 26px; border-radius: 8px; background: linear-gradient(135deg, #1c1530, #0b0912); color: #f5c451; font: 800 10px/26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; text-align: center; letter-spacing: .02em; }
.brand b { display: block; font-size: 12.5px; font-weight: 800; letter-spacing: -.01em; color: #0f172a; }
.brand small { display: block; font-size: 10px; color: #6b7280; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 205px; }
.head-actions { display: flex; gap: 2px; flex: none; }
.icon-btn { width: 24px; height: 24px; border: 0; background: transparent; border-radius: 7px; color: #64748b; cursor: pointer; font: 600 15px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; display: inline-flex; align-items: center; justify-content: center; padding: 0; }
.icon-btn:hover { background: #f3f4f6; color: #0f172a; }
.body { padding: 10px 12px 12px; max-height: calc(100vh - 92px); overflow-y: auto; }
.title { font-weight: 700; font-size: 12.5px; letter-spacing: -.01em; color: #111827; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 7px; }
label { display: block; font-size: 10px; font-weight: 600; color: #6b7280; letter-spacing: .02em; margin: 0; }
input[type=number], input[type=text], select { width: 100%; height: 28px; border: 1px solid #e5e7eb; border-radius: 8px; padding: 0 7px; font-family: inherit; font-size: 12px; font-weight: 600; color: #0f172a; background: #fff; margin-top: 3px; outline: none; }
input[type=number]:focus, input[type=text]:focus, select:focus { border-color: #6d28d9; box-shadow: 0 0 0 2px rgba(109,40,217,.12); }
input[type=number]::-webkit-inner-spin-button { opacity: .4; }
.price-row { display: grid; grid-template-columns: 74px 1fr; gap: 6px; margin-top: 3px; }
.price-row select { margin-top: 0; }
.price-row input { margin-top: 0; font-size: 14px; font-weight: 800; }
.fx-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin-top: 7px; }
.fx-chip { background: #f8fafc; border: 1px solid #eef0f4; border-radius: 8px; padding: 3px 6px; min-width: 0; }
.fx-chip span { display: block; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 8.5px; font-weight: 600; letter-spacing: .06em; color: #94a3b8; }
.fx-chip b { display: block; font-size: 10.5px; font-weight: 800; letter-spacing: -.02em; color: #1f2937; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
.fx-chip.active { background: #f5f3ff; border-color: #c4b5fd; }
.fx-chip.active span { color: #7c3aed; }
.fx-chip.active b { color: #4c1d95; }
.fx-meta { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-top: 5px; font-size: 9.5px; color: #94a3b8; }
.fx-meta .dot { color: #cbd5e1; }
.linkish { border: 0; background: none; color: #6d28d9; cursor: pointer; font-family: inherit; font-size: 9.5px; font-weight: 600; padding: 0; margin-left: auto; }
.linkish:hover { text-decoration: underline; }
.row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; align-items: end; }
.result { background: #f8fafc; border: 1px solid #eef0f4; border-radius: 10px; padding: 7px 9px; margin-top: 8px; }
.rline { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding: 2px 0; }
.rline span { color: #64748b; font-size: 10.5px; }
.rline b { font-size: 12.5px; font-weight: 800; letter-spacing: -.01em; color: #0f172a; white-space: nowrap; font-variant-numeric: tabular-nums; }
.rline b.pos { color: #16a34a; }
.rline b.neg { color: #dc2626; }
.rline b.muted { color: #94a3b8; }
.section { margin-top: 10px; padding-top: 10px; border-top: 1px dashed #e5e7eb; }
.sec-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 11.5px; font-weight: 800; color: #111827; }
.pill { display: inline-block; background: #111827; color: #fff; font-size: 9px; font-weight: 800; letter-spacing: .08em; padding: 2px 6px; border-radius: 999px; line-height: 1.3; }
.pill.green { background: #16a34a; }
.pill.soft { background: #f5f3ff; color: #5b21b6; }
input[type=range] { width: 100%; height: 18px; margin: 3px 0 0; accent-color: #6d28d9; }
.pro-block { position: relative; margin-top: 8px; border: 1px solid #eef0f4; border-radius: 10px; }
.pro-grid { padding: 6px 8px; transition: filter .15s; }
.pro-block.locked .pro-grid { filter: blur(3.5px); opacity: .55; pointer-events: none; user-select: none; }
.lock { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 5px; text-align: center; font-size: 10.5px; font-weight: 600; color: #374151; background: rgba(255,255,255,.5); border-radius: 10px; padding: 8px; }
.pro-block.locked .lock { display: flex; }
.pro-block .pro-title { font-size: 10px; font-weight: 800; color: #5b21b6; letter-spacing: .04em; text-transform: uppercase; margin-bottom: 2px; }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 30px; padding: 0 10px; border-radius: 9px; border: 1px solid #e5e7eb; background: #fff; color: #111827; font-family: inherit; font-size: 11.5px; font-weight: 700; cursor: pointer; white-space: nowrap; }
.btn:hover { background: #f8fafc; }
.btn.primary { background: #111827; color: #fff; border-color: #111827; }
.btn.primary:hover { background: #1f2937; }
.actions { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
.actions .btn { flex: 1; }
.hint { font-size: 9.5px; color: #94a3b8; font-weight: 500; }
.mt8 { margin-top: 8px; }
.m0 { margin: 0; }
.kw-row { display: grid; grid-template-columns: 1fr auto; gap: 4px; align-items: center; }
.kw-row input { margin-top: 0; }
.kw-reset { width: 28px; height: 28px; padding: 0; border: 1px solid #e5e7eb; background: #fff; border-radius: 8px; color: #64748b; cursor: pointer; font-size: 13px; }
.cmp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; margin-top: 6px; }
.cmp-btn { height: 28px; border: 1px solid #e5e7eb; background: #fff; border-radius: 8px; font-family: inherit; font-size: 11px; font-weight: 700; color: #1f2937; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 3px; }
.cmp-btn:hover { border-color: #a78bfa; color: #5b21b6; background: #faf5ff; }
.cmp-btn .arr { color: #94a3b8; font-weight: 600; }
.links { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 10px; }
.links a { font-size: 10px; color: #5b21b6; text-decoration: none; font-weight: 700; background: #f5f3ff; border-radius: 6px; padding: 4px 7px; cursor: pointer; }
.links a:hover { background: #ede9fe; }
.foot { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-top: 9px; font-size: 9.5px; color: #94a3b8; }
.foot a { color: #6d28d9; cursor: pointer; text-decoration: none; font-weight: 600; }
.toast { margin-top: 8px; background: #111827; color: #fff; border-radius: 8px; padding: 6px 9px; font-size: 11px; font-weight: 600; }
.toast.warn { background: #b45309; }
.deal-hero { display: flex; align-items: center; gap: 9px; background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; border-radius: 10px; padding: 8px 10px; }
.deal-hero .dot { width: 9px; height: 9px; border-radius: 50%; background: #16a34a; box-shadow: 0 0 0 3px rgba(22,163,74,.18); flex: none; }
.deal-hero b { display: block; font-size: 13px; font-weight: 800; }
.deal-hero .hint { color: #4d7c0f; }
.deal-hero.empty { background: #f8fafc; border-color: #e5e7eb; color: #475569; }
.deal-hero.empty .dot { background: #94a3b8; box-shadow: 0 0 0 3px rgba(148,163,184,.18); }
.deal-list { margin-top: 6px; display: flex; flex-direction: column; gap: 4px; }
.deal-item { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 5px 8px; border: 1px solid #eef0f4; border-radius: 8px; background: #fff; cursor: pointer; }
.deal-item:hover { border-color: #bbf7d0; background: #f0fdf4; }
.deal-item .di-left { min-width: 0; }
.deal-item .di-title { font-size: 10.5px; color: #374151; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 175px; }
.deal-item .di-price { font-size: 11.5px; font-weight: 800; color: #111827; }
.deal-item .di-why { font-size: 9px; color: #16a34a; font-weight: 700; white-space: nowrap; text-align: right; }
.deal-empty { margin-top: 8px; font-size: 11px; color: #64748b; }
.limit { background: #fff7ed; border: 1px solid #fed7aa; border-radius: 10px; padding: 10px; }
.limit b { display: block; font-size: 12.5px; color: #7c2d12; }
.limit p { margin: 4px 0 8px; font-size: 11px; color: #9a3412; line-height: 1.45; }
.fab { display: inline-flex; align-items: center; gap: 7px; border: 1px solid rgba(255,255,255,.14); background: #0f172a; color: #fff; border-radius: 999px; padding: 5px 11px 5px 5px; cursor: pointer;
  box-shadow: 0 8px 24px rgba(15,23,42,.28); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Pretendard", "Noto Sans KR", sans-serif; font-size: 11.5px; font-weight: 700; }
.fab-logo { width: 24px; height: 24px; border-radius: 50%; background: #f5c451; color: #1c1530; font: 900 9px/24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; text-align: center; }
.fab .deal-dot { background: #16a34a; color: #fff; border-radius: 999px; padding: 1px 6px; font-size: 10px; font-weight: 800; }
.pro-block .locked-note { font-size: 9.5px; color: #6b7280; }
`;

  const BADGE_CSS = `
:host { all: initial; }
.badge { display: inline-flex; align-items: center; gap: 4px; background: #16a34a; color: #fff;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Pretendard", "Noto Sans KR", sans-serif;
  font-size: 11px; font-weight: 800; letter-spacing: .06em; line-height: 1; padding: 5px 8px; border-radius: 7px;
  box-shadow: 0 4px 12px rgba(22,163,74,.38), inset 0 0 0 1px rgba(255,255,255,.35); white-space: nowrap; }
.badge::before { content: ''; display: inline-block; width: 5px; height: 5px; border-radius: 50%; background: #bbf7d0; }
`;

  function makeSheet(css) {
    try {
      const s = new CSSStyleSheet();
      s.replaceSync(css);
      return s;
    } catch (e) {
      return null;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Helpers                                                             */
  /* ------------------------------------------------------------------ */

  function tr(key, vars) { return I18N.t(state.settings.lang, key, vars); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function platformLabel(id) { return tr(PLAT_KEY[id] || 'platManual'); }
  function fmt(amount, cur) { return T.formatMoney(amount, cur); }
  function fxSourceKey() {
    if (state.fx.source === 'live') return 'fxLive';
    if (state.fx.source === 'cache') return 'fxCache';
    return 'fxFallback';
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtDateTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    if (isNaN(d)) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtFxUpdated() {
    if (state.fx.updatedAt) return fmtDateTime(state.fx.updatedAt);
    if (state.fx.source === 'fallback' && state.fx.capturedAt) return state.fx.capturedAt;
    return '';
  }
  function sendMessage(msg) {
    return new Promise(resolve => {
      try {
        chrome.runtime.sendMessage(msg, reply => {
          if (chrome.runtime.lastError) { resolve(null); return; }
          resolve(reply == null ? null : reply);
        });
      } catch (e) { resolve(null); }
    });
  }
  function openTab(url) {
    if (!url) return;
    sendMessage({ type: 'OPEN_TAB', url });
  }
  function openExtPage(page) { sendMessage({ type: 'OPEN_EXT_PAGE', page }); }

  /* ------------------------------------------------------------------ */
  /* Platform / page detection                                           */
  /* ------------------------------------------------------------------ */

  function detectPlatform() {
    const h = location.hostname.toLowerCase();
    if (h === 'ebay.com' || h.endsWith('.ebay.com')) return 'ebay';
    if (h === 'jp.mercari.com') return 'mercari_jp';
    if (h === 'mercari.com' || h.endsWith('.mercari.com')) return 'mercari';
    if (h === 'snkrdunk.com' || h.endsWith('.snkrdunk.com')) return 'snkrdunk';
    if (h === 'bunjang.co.kr' || h.endsWith('.bunjang.co.kr')) return 'bunjang';
    return 'manual';
  }

  function getPageType(platform) {
    const path = location.pathname;
    const search = location.search;
    if (platform === 'ebay') {
      if (/\/itm\//.test(path)) return 'product';
      if (/\/sch\//.test(path)) return 'listing';
      return 'other';
    }
    if (platform === 'mercari_jp' || platform === 'mercari') {
      if (/\/item\//.test(path)) return 'product';
      if (/\/search/.test(path) || /[?&](query|keyword|q)=/.test(search)) return 'listing';
      return 'other';
    }
    if (platform === 'snkrdunk') {
      if (/\/products\//.test(path)) return 'product';
      if (/\/search/.test(path)) return 'listing';
      return 'other';
    }
    if (platform === 'bunjang') {
      if (/\/products\/\d+/.test(path)) return 'product';
      if (/\/search/.test(path)) return 'listing';
      return 'other';
    }
    return 'other';
  }

  /* ------------------------------------------------------------------ */
  /* Product parsing                                                     */
  /* ------------------------------------------------------------------ */

  function textOf(el) {
    return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }
  function firstEl(selectors, root) {
    const scope = root || document;
    for (const sel of selectors) {
      let el = null;
      try { el = scope.querySelector(sel); } catch (e) { el = null; }
      if (el) return el;
    }
    return null;
  }
  function readJsonLd() {
    const out = [];
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const s of scripts) {
      let j = null;
      try { j = JSON.parse(s.textContent); } catch (e) { continue; }
      const arr = Array.isArray(j) ? j : (j && Array.isArray(j['@graph']) ? j['@graph'] : [j]);
      for (const it of arr) if (it && typeof it === 'object') out.push(it);
    }
    return out;
  }
  function findProductLd() {
    for (const it of readJsonLd()) {
      const type = Array.isArray(it['@type']) ? it['@type'].join(' ') : String(it['@type'] || '');
      if (/product/i.test(type)) return it;
    }
    return null;
  }
  function cleanProductTitle(t) {
    let s = String(t || '').replace(/\s+/g, ' ').trim();
    s = s.replace(/\s*[|\-–—]\s*(eBay|Mercari(?:\s*(?:JP|US|Japan))?|SNKRDUNK|Bunjang|번개장터|メルカリ|スニダン)\s*$/i, '').trim();
    return s;
  }
  function elementMoney(el, defaultCur) {
    if (!el) return null;
    let raw = null;
    if (el.tagName === 'META' && el.hasAttribute('content')) raw = el.getAttribute('content');
    else if (el.hasAttribute && el.hasAttribute('content') && el.getAttribute('itemprop') === 'price') raw = el.getAttribute('content');
    let cur = null;
    if (el.getAttribute) {
      const dc = el.getAttribute('data-currency') || el.getAttribute('itemprop');
      if (el.getAttribute('itemprop') === 'priceCurrency') { /* not a price */ }
      if (dc && dc !== 'price' && /^[A-Z]{3}$/i.test(dc)) cur = T.normalizeCurrency(dc, null);
      if (el.getAttribute('data-currency')) cur = T.normalizeCurrency(el.getAttribute('data-currency'), cur);
    }
    let text = raw != null ? raw : textOf(el);
    if (!text) return null;
    const pm = T.parseMoney(text);
    if (!pm || !(pm.amount > 0)) return null;
    const hasSymbol = /[$¥₩₫]|NT\s*\$|HK\s*\$|원|円|\b(?:USD|KRW|JPY|TWD|HKD|VND)\b/i.test(text);
    if (!hasSymbol && text.length > 30) return null;
    return { price: pm.amount, currency: pm.currency || cur || defaultCur };
  }

  const PRODUCT_SELECTORS = {
    ebay: {
      title: ['h1.x-item-title__mainTitle span.ux-textspans', 'h1.x-item-title__mainTitle', '[data-testid="x-item-title"] h1', '.x-item-title h1', 'h1'],
      price: ['.x-price-primary .ux-textspans', '.x-price-primary', '[data-testid="x-price-primary"] .ux-textspans', '[data-testid="x-price-primary"]', '.x-bin-price__content .ux-textspans', '#prcIsum', '[itemprop="price"]']
    },
    mercari_jp: {
      title: ['h1[data-testid="name"]', '[data-testid="name"]', '[data-testid="product-name"]', 'h1'],
      price: ['[data-testid="price"]', '[data-testid="product-price"]', '[class*="merPrice"]', '[itemprop="price"]']
    },
    mercari: {
      title: ['h1[data-testid="product-title"]', '[data-testid="product-title"]', '[data-testid="ProductTitle"]', 'h1'],
      price: ['[data-testid="product-price"]', '[data-testid="ProductPrice"]', '[class*="price"]', '[itemprop="price"]']
    },
    snkrdunk: {
      title: ['h1[class*="product"]', '[class*="productName"]', '[class*="product-name"]', 'h1'],
      price: ['[data-testid*="price"]', '[class*="price"]', '[itemprop="price"]']
    },
    bunjang: {
      title: ['.product-title', '[class*="product-title"]', '[class*="ProductTitle"]', 'h1'],
      price: ['.price', '[class*="price"]', '[itemprop="price"]']
    },
    manual: { title: ['h1'], price: ['[itemprop="price"]'] }
  };

  function parseProduct(platform) {
    const cfg = T.PLATFORMS[platform] || T.PLATFORMS.manual;
    const defaultCur = cfg.currency || 'USD';
    const sel = PRODUCT_SELECTORS[platform] || PRODUCT_SELECTORS.manual;
    let title = '';
    let price = null;
    let currency = null;

    // 1) site-specific DOM
    let titleEl = firstEl(sel.title);
    if (titleEl) title = textOf(titleEl);
    let priceEl = null;
    for (const s of sel.price) {
      let els = [];
      try { els = Array.from(document.querySelectorAll(s)).slice(0, 6); } catch (e) { els = []; }
      for (const el of els) {
        const pm = elementMoney(el, null);
        if (pm) { price = pm.price; currency = pm.currency; priceEl = el; break; }
      }
      if (price != null) break;
    }

    // 2) JSON-LD
    const ld = findProductLd();
    if (ld) {
      if (!title && ld.name) title = String(ld.name);
      let offers = ld.offers;
      if (Array.isArray(offers)) offers = offers[0];
      if (price == null && offers) {
        const rawPrice = offers.price != null ? offers.price : (offers.lowPrice != null ? offers.lowPrice : offers.highPrice);
        if (rawPrice != null) {
          const n = T.parseAmount(String(rawPrice));
          if (n != null && n > 0) {
            price = n;
            currency = T.normalizeCurrency(offers.priceCurrency, null) || currency;
          }
        }
      }
    }

    // 3) meta / generic fallbacks
    if (!title) {
      const og = document.querySelector('meta[property="og:title"]');
      if (og) title = og.getAttribute('content') || '';
    }
    if (!title) {
      const h1 = document.querySelector('h1');
      if (h1) title = textOf(h1);
    }
    if (price == null) {
      const generic = firstEl(['[itemprop="price"]', '[data-testid*="price"]', '[class*="price"]', '[class*="Price"]']);
      if (generic) {
        const pm = elementMoney(generic, null);
        if (pm) { price = pm.price; currency = pm.currency; priceEl = generic; }
      }
    }
    if (price == null) {
      // last resort: first money-looking token in main content
      const main = document.querySelector('main') || document.body;
      const m = textOf(main).match(/(?:US\s*\$|NT\s*\$|HK\s*\$|\$|¥|₩)\s*\d[\d.,]*|\d[\d.,]*\s*(?:원|円|₫|đ)/);
      if (m) {
        const pm = T.parseMoney(m[0]);
        if (pm && pm.amount > 0) { price = pm.amount; currency = pm.currency; }
      }
    }
    title = cleanProductTitle(title);
    if (!title || !(price > 0)) return null;
    currency = T.normalizeCurrency(currency, defaultCur) || defaultCur;
    return { title, price, currency, url: location.href.split('#')[0], platform, priceEl, titleEl };
  }

  /* ------------------------------------------------------------------ */
  /* Listing parsing & DEAL badges                                       */
  /* ------------------------------------------------------------------ */

  const PRODUCT_LINK_RES = {
    ebay: /\/itm\/(?:\d+|[A-Za-z0-9_-]+)/,
    mercari: /\/item\/(?:m\d+|[A-Za-z0-9_-]+)/,
    mercari_jp: /\/item\/(?:m\d+|[A-Za-z0-9_-]+)/,
    snkrdunk: /\/products\/[A-Za-z0-9_-]+/,
    bunjang: /\/products\/\d+/
  };
  const PRICE_SELECTORS = ['.s-item__price', '.s-card__price', '[data-testid="price"]', '[itemprop="price"]', '[class*="price"]', '[class*="Price"]', '[class*="amount"]'];
  const MONEY_RE = /(?:US\s*\$|NT\s*\$|HK\s*\$|\$|¥|₩|₫)\s*\d[\d.,]*|\d[\d.,]*\s*(?:원|円|₫|đ|USD|KRW|JPY|TWD|HKD|VND)/gi;

  function collectProductPaths(el, re) {
    const set = new Set();
    let anchors = [];
    try { anchors = el.querySelectorAll('a[href]'); } catch (e) { anchors = []; }
    for (const a of anchors) {
      const raw = a.getAttribute('href') || '';
      if (!re.test(raw)) continue;
      try { set.add(new URL(a.href, location.href).pathname); } catch (e) { /* ignore */ }
    }
    return set;
  }

  function findPriceInCard(card, defaultCur) {
    for (const sel of PRICE_SELECTORS) {
      let els = [];
      try { els = Array.from(card.querySelectorAll(sel)).slice(0, 5); } catch (e) { els = []; }
      for (const el of els) {
        if (el.closest && el.closest('#tcgps-root')) continue;
        const pm = elementMoney(el, null);
        if (pm && pm.price > 0) return { price: pm.price, currency: pm.currency || defaultCur, el };
      }
    }
    const txt = textOf(card);
    const matches = txt.match(MONEY_RE);
    if (matches) {
      for (const raw of matches.slice(0, 3)) {
        const pm = T.parseMoney(raw);
        if (pm && pm.amount > 0) return { price: pm.amount, currency: pm.currency || defaultCur, el: null };
      }
    }
    return null;
  }

  function extractListingTitle(card, anchor, platform, priceInfo) {
    let sels;
    if (platform === 'ebay') sels = ['.s-item__title', '.s-card__title', '[class*="title"]'];
    else if (platform === 'bunjang') sels = ['.product-title', '[class*="product-name"]', '[class*="title"]', '[class*="name"]'];
    else if (platform === 'mercari' || platform === 'mercari_jp') sels = ['[data-testid="name"]', '[class*="name"]', '[class*="title"]'];
    else sels = ['[class*="name"]', '[class*="title"]', 'h2', 'h3'];
    let title = '';
    for (const s of sels) {
      let el = null;
      try { el = card.querySelector(s); } catch (e) { el = null; }
      if (el) {
        const t = textOf(el);
        if (t.length > 2) { title = t; break; }
      }
    }
    if (!title) {
      title = anchor.getAttribute('aria-label') || anchor.getAttribute('title') || '';
    }
    if (!title) {
      const img = anchor.querySelector('img[alt]');
      if (img) title = img.getAttribute('alt') || '';
    }
    if (!title) {
      // anchor text minus the price element text
      let t = textOf(anchor);
      if (priceInfo && priceInfo.el) {
        const pt = textOf(priceInfo.el);
        if (pt) t = t.replace(pt, ' ');
      }
      title = t;
    }
    title = title.replace(/\s+/g, ' ').trim();
    title = title.replace(/^(new listing|sponsored|sold|new)\s+/i, '').trim();
    if (/^shop on ebay$/i.test(title) || title.length < 3) return '';
    return title.slice(0, 200);
  }

  function parseListings(platform) {
    const re = PRODUCT_LINK_RES[platform] || /\/products\//;
    const defaultCur = (T.PLATFORMS[platform] && T.PLATFORMS[platform].currency) || 'USD';
    const anchors = Array.from(document.querySelectorAll('a[href]'));
    const seenPaths = new Set();
    const seenCards = new Set();
    const out = [];
    for (const a of anchors) {
      if (out.length >= 80) break;
      if (a.closest('#tcgps-root')) continue;
      const rawHref = a.getAttribute('href') || '';
      if (!re.test(rawHref)) continue;
      let abs;
      try { abs = new URL(a.href, location.href); } catch (e) { continue; }
      if (abs.hostname !== location.hostname) continue;
      const path = abs.pathname;
      if (seenPaths.has(path)) continue;

      let card = null;
      try { card = a.closest('li, article, [data-testid="item"], [data-testid*="Item"], [class*="card"], [class*="Card"]'); } catch (e) { card = null; }
      if (!card) card = a.parentElement;
      let priceInfo = null;
      let steps = 0;
      while (card && steps < 4) {
        if (collectProductPaths(card, re).size > 1) break;
        priceInfo = findPriceInCard(card, null);
        if (priceInfo) break;
        card = card.parentElement;
        steps++;
      }
      if (!card || !priceInfo || !(priceInfo.price > 0)) continue;
      if (seenCards.has(card)) continue;
      const title = extractListingTitle(card, a, platform, priceInfo);
      if (!title) continue;
      seenPaths.add(path);
      seenCards.add(card);
      out.push({
        el: card,
        linkEl: a,
        url: abs.href.split('#')[0],
        title,
        price: priceInfo.price,
        currency: T.normalizeCurrency(priceInfo.currency, defaultCur) || defaultCur,
        platform
      });
    }
    return out;
  }

  function dealReasonText(d) {
    if (!d || !d.isDeal) return '';
    const p = d.discountPct != null ? Math.max(0, Math.round(d.discountPct)) : 0;
    if (d.reasons.includes('target') && d.reasons.includes('discount')) return tr('dealReasonBoth', { p });
    if (d.reasons.includes('target')) return tr('dealReasonTarget');
    return tr('dealReasonDiscount', { p });
  }

  function clearBadges() {
    document.querySelectorAll('.tcgps-deal-badge-host').forEach(el => el.remove());
    document.querySelectorAll('[data-tcgps-deal]').forEach(el => el.removeAttribute('data-tcgps-deal'));
  }

  function injectBadges(listings) {
    clearBadges();
    if (!badgeSheet) badgeSheet = makeSheet(BADGE_CSS);
    for (const l of listings) {
      if (!l.deal || !l.deal.isDeal) continue;
      const card = l.el;
      if (!card || !card.isConnected) continue;
      let cs = null;
      try { cs = getComputedStyle(card); } catch (e) { cs = null; }
      if (cs && cs.position === 'static') card.style.position = 'relative';
      const host = document.createElement('span');
      host.className = 'tcgps-deal-badge-host';
      host.style.position = 'absolute';
      host.style.top = '8px';
      host.style.left = '8px';
      host.style.zIndex = '2147483000';
      host.style.pointerEvents = 'none';
      host.style.display = 'block';
      host.style.lineHeight = '0';
      let root = null;
      try { root = host.attachShadow({ mode: 'open' }); } catch (e) { root = null; }
      if (!root) continue;
      if (badgeSheet) {
        try { root.adoptedStyleSheets = [badgeSheet]; } catch (e) { /* ignore */ }
      }
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = tr('dealBadge');
      badge.title = 'DEAL · ' + dealReasonText(l.deal);
      root.appendChild(badge);
      card.setAttribute('data-tcgps-deal', '1');
      card.appendChild(host);
    }
  }

  function scanListings() {
    const raw = parseListings(state.platform);
    const sig = raw.map(l => l.url + '|' + l.price + '|' + l.currency + '|' + l.title).join('\n')
      + '||' + JSON.stringify(state.dealCfgForSig ? state.dealCfgForSig : state.settings.deal)
      + '||' + getLangSafe();
    if (sig === lastListingSig) return;
    lastListingSig = sig;
    const annotated = T.annotateListings(raw, state.settings.deal, state.fx.rates);
    state.listings = annotated;
    state.dealCount = annotated.filter(l => l.deal.isDeal).length;
    injectBadges(annotated);
    render();
  }
  function getLangSafe() { return state.settings && state.settings.lang || 'ko'; }

  /* ------------------------------------------------------------------ */
  /* Widget rendering                                                    */
  /* ------------------------------------------------------------------ */

  function ensureWidget() {
    if (hostEl && hostEl.isConnected && shadowRoot && widgetApp) return;
    hostEl = document.getElementById('tcgps-root');
    if (!hostEl) {
      hostEl = document.createElement('div');
      hostEl.id = 'tcgps-root';
      document.documentElement.appendChild(hostEl);
    }
    hostEl.style.all = 'initial';
    hostEl.style.position = 'fixed';
    hostEl.style.top = '16px';
    hostEl.style.right = '16px';
    hostEl.style.zIndex = '2147483647';
    hostEl.style.display = 'block';
    hostEl.style.maxWidth = 'calc(100vw - 24px)';
    try {
      shadowRoot = hostEl.shadowRoot || hostEl.attachShadow({ mode: 'open' });
    } catch (e) { shadowRoot = null; }
    if (!shadowRoot) return;
    if (!widgetSheet) widgetSheet = makeSheet(WIDGET_CSS);
    if (widgetSheet) {
      try { shadowRoot.adoptedStyleSheets = [widgetSheet]; } catch (e) { /* ignore */ }
    }
    widgetApp = shadowRoot.getElementById ? shadowRoot.getElementById('tcgps-app') : shadowRoot.querySelector('#tcgps-app');
    if (!widgetApp) {
      widgetApp = document.createElement('div');
      widgetApp.id = 'tcgps-app';
      shadowRoot.appendChild(widgetApp);
    }
  }

  function widgetRoot() { return widgetApp; }

  function removeWidget() {
    clearBadges();
    if (hostEl && hostEl.parentNode) hostEl.parentNode.removeChild(hostEl);
    hostEl = null; shadowRoot = null; widgetApp = null; widgetBuiltSig = ''; lastListingSig = '';
    state.listings = []; state.dealCount = 0;
  }

  function currencyOptions(selected) {
    return T.CURRENCIES.map(c => `<option value="${c}"${c === selected ? ' selected' : ''}>${c}</option>`).join('');
  }
  function platformOptions(selected) {
    return T.PLATFORM_IDS.map(id => `<option value="${id}"${id === selected ? ' selected' : ''}>${esc(platformLabel(id))}</option>`).join('');
  }

  function linksHtml() {
    return `<div class="links">
      <a data-link="${esc(WEB_APPS.fullArtHunter)}">${esc(tr('openFullArt'))}</a>
      <a data-link="${esc(WEB_APPS.setRoi)}">${esc(tr('checkSetRoi'))}</a>
      <a data-link="${esc(WEB_APPS.fullCalc)}">${esc(tr('fullCalc'))}</a>
    </div>`;
  }

  function headHtml() {
    const sub = state.pageType === 'listing' ? tr('listingTitle') : (platformLabel(state.platform) + ' · ' + tr('detected'));
    const collapseLabel = state.ui.collapsed ? tr('expand') : tr('collapse');
    return `<div class="head">
      <div class="brand"><span class="logo">FA</span><div><b>${esc(tr('brand'))}</b><small id="w-sub">${esc(sub)}</small></div></div>
      <div class="head-actions">
        <button class="icon-btn" id="w-collapse" title="${esc(collapseLabel)}" aria-label="${esc(collapseLabel)}">${state.ui.collapsed ? '▸' : '–'}</button>
        <button class="icon-btn" id="w-close" title="${esc(tr('close'))}" aria-label="${esc(tr('close'))}">×</button>
      </div>
    </div>`;
  }

  function footHtml() {
    const plan = state.pro ? tr('proPlan') : tr('freePlan');
    return `<div class="foot"><span><span class="pill ${state.pro ? 'green' : 'soft'}">${esc(plan)}</span> <span id="w-daily"></span></span><a data-ext="privacy.html">${esc(tr('privacy'))}</a></div>`;
  }

  function productHtml() {
    const c = state.calc;
    const mult = Number(c.multiplier || 3).toFixed(1);
    return `<div class="card" id="w-card">
      ${headHtml()}
      <div class="body">
        <div class="title" id="w-title"></div>
        <label>${esc(tr('price'))}</label>
        <div class="price-row">
          <select id="w-currency" aria-label="${esc(tr('currency'))}">${currencyOptions(c.currency)}</select>
          <input id="w-price" type="number" step="any" min="0" inputmode="decimal" aria-label="${esc(tr('priceInput'))}">
        </div>
        <div class="fx-grid" id="w-fx-grid">
          ${T.CURRENCIES.map(cu => `<div class="fx-chip" data-fx="${cu}"><span>${cu}</span><b>—</b></div>`).join('')}
        </div>
        <div class="fx-meta"><span id="w-fx-src"></span><span class="dot">·</span><span id="w-fx-time"></span><button class="linkish" id="w-refresh" title="${esc(tr('refreshFx'))}">↻ ${esc(tr('refreshFx'))}</button></div>
        <div class="row2">
          <label>${esc(tr('platform'))}<select id="w-platform">${platformOptions(c.platform)}</select></label>
          <label>${esc(tr('feePct'))}<input id="w-fee" type="number" step="0.01" min="0" max="100"></label>
        </div>
        <div class="row2">
          <label>${esc(tr('shipping'))}<input id="w-ship" type="number" step="any" min="0"></label>
          <label>${esc(tr('gradingFee'))}<input id="w-grade" type="number" step="1" min="0"></label>
        </div>
        <div class="result">
          <div class="rline"><span>${esc(tr('netPayout'))}</span><b id="w-net">—</b></div>
          <div class="rline"><span>${esc(tr('netAfterGrading'))}</span><b id="w-netafter">—</b></div>
        </div>
        <div class="section">
          <div class="sec-head"><span>${esc(tr('psa10Title'))}</span><span class="pill soft" id="w-mult-pill">${mult}x</span></div>
          <div class="row2">
            <label>${esc(tr('psa10Value'))}<input id="w-psa10" type="number" step="any" min="0"></label>
            <label>${esc(tr('multiplier'))}<input id="w-mult" type="range" min="1" max="10" step="0.1"></label>
          </div>
          <div class="result">
            <div class="rline"><span>${esc(tr('psa10Net'))}</span><b id="w-psa10net">—</b></div>
            <div class="rline"><span>${esc(tr('psa10Profit'))}</span><b id="w-psa10profit">—</b></div>
          </div>
          <div class="pro-block ${state.pro ? '' : 'locked'}" id="w-ev-block">
            <div class="pro-grid">
              <div class="pro-title">${esc(tr('proDetailTitle'))}</div>
              <label>${esc(tr('prob10'))} <span id="w-prob-val"></span><input id="w-prob" type="range" min="0" max="100" step="1"></label>
              <div class="rline"><span>${esc(tr('roi'))}</span><b id="w-roi">—</b></div>
              <div class="rline"><span>${esc(tr('ev'))}</span><b id="w-ev">—</b></div>
              <div class="rline"><span>${esc(tr('evRoi'))}</span><b id="w-evroi">—</b></div>
              <div class="rline"><span>${esc(tr('breakeven'))}</span><b id="w-breakeven">—</b></div>
              <div class="rline"><span>${esc(tr('breakevenValue'))}</span><b id="w-breakevenval">—</b></div>
            </div>
            <div class="lock">
              <span class="pill">${esc(tr('proPlan'))}</span>
              <span>${esc(tr('proDetailTitle'))} · ${esc(tr('proOnly'))}</span>
              <button class="btn" id="w-unlock">${esc(tr('unlockPro'))}</button>
            </div>
          </div>
        </div>
        <div class="actions"><button class="btn primary" id="w-save">${esc(tr('saveCandidate'))}</button><span class="hint" id="w-save-count"></span></div>
        <div class="toast" id="w-toast" hidden></div>
        <div class="section">
          <div class="sec-head"><span>${esc(tr('compareTitle'))}</span></div>
          <div class="kw-row">
            <input id="w-keyword" type="text" placeholder="${esc(tr('keywordHint'))}" aria-label="${esc(tr('keyword'))}">
            <button class="kw-reset" id="w-kw-reset" title="${esc(tr('keywordHint'))}" aria-label="${esc(tr('keywordHint'))}">↺</button>
          </div>
          <div class="cmp-grid">
            <button class="cmp-btn" data-cmp="ebay">${esc(tr('platformEbay'))}<span class="arr">↗</span></button>
            <button class="cmp-btn" data-cmp="snkrdunk">${esc(tr('platformSnkrdunk'))}<span class="arr">↗</span></button>
            <button class="cmp-btn" data-cmp="mercariJp">${esc(tr('platformMercariJp'))}<span class="arr">↗</span></button>
            <button class="cmp-btn" data-cmp="bunjang">${esc(tr('platformBunjang'))}<span class="arr">↗</span></button>
          </div>
        </div>
        ${linksHtml()}
        ${footHtml()}
      </div>
    </div>`;
  }

  function listingHtml() {
    return `<div class="card" id="w-card">
      ${headHtml()}
      <div class="body">
        <div class="deal-hero" id="w-deal-hero"><span class="dot"></span><div><b id="w-deals"></b><span class="hint" id="w-scanned"></span></div></div>
        <div class="deal-list" id="w-deal-list"></div>
        <div class="deal-empty" id="w-deal-empty"></div>
        <p class="hint mt8 m0">${esc(tr('dealSettingsHint'))}</p>
        <div class="actions"><button class="btn primary" id="w-opendeals">${esc(tr('openDeals'))}</button></div>
        <div class="toast" id="w-toast" hidden></div>
        ${linksHtml()}
        ${footHtml()}
      </div>
    </div>`;
  }

  function limitedHtml() {
    return `<div class="card" id="w-card">
      ${headHtml()}
      <div class="body">
        <div class="limit">
          <b>${esc(tr('dailyLimitTitle'))}</b>
          <p>${esc(tr('dailyLimitBody'))}</p>
          <button class="btn primary" id="w-openpro">${esc(tr('unlockPro'))}</button>
        </div>
        ${linksHtml()}
        ${footHtml()}
      </div>
    </div>`;
  }

  function fabHtml() {
    const dealBadge = state.pageType === 'listing' && state.dealCount > 0
      ? `<span class="deal-dot">${state.dealCount} ${esc(tr('dealBadge'))}</span>` : '';
    return `<button class="fab" id="w-fab" title="${esc(tr('reopen'))}" aria-label="${esc(tr('reopen'))}"><span class="fab-logo">FA</span><span>${esc(tr('brand'))}</span>${dealBadge}</button>`;
  }

  function setText(sel, text, root) {
    const el = (root || shadowRoot).querySelector(sel);
    if (el && el.textContent !== text) el.textContent = text;
  }
  function setValue(sel, value) {
    const el = shadowRoot.querySelector(sel);
    if (!el) return;
    if (shadowRoot.activeElement === el) return;
    const v = value == null ? '' : String(value);
    if (el.value !== v) el.value = v;
  }
  function setClass(sel, cls, on) {
    const el = shadowRoot.querySelector(sel);
    if (el) el.classList.toggle(cls, !!on);
  }

  function render() {
    if (!state.pageType || state.pageType === 'other') return;
    ensureWidget();
    if (!widgetApp) return;
    if (state.ui.closed) {
      if (widgetBuiltSig !== 'closed') {
        widgetApp.innerHTML = fabHtml();
        widgetBuiltSig = 'closed';
        const fab = widgetApp.querySelector('#w-fab');
        if (fab) fab.addEventListener('click', () => { state.ui.closed = false; widgetBuiltSig = ''; render(); });
      }
      return;
    }
    const sig = [state.pageType, state.limited ? 'L' : 'N', getLangSafe(), state.pro ? 'P' : 'F'].join('|');
    if (widgetBuiltSig !== sig || !widgetApp.querySelector('#w-card')) {
      if (state.pageType === 'listing') widgetApp.innerHTML = listingHtml();
      else if (state.limited) widgetApp.innerHTML = limitedHtml();
      else widgetApp.innerHTML = productHtml();
      widgetBuiltSig = sig;
      bindWidget();
    }
    const card = widgetApp.querySelector('#w-card');
    if (card) card.classList.toggle('collapsed', !!state.ui.collapsed);
    const cb = widgetApp.querySelector('#w-collapse');
    if (cb) {
      cb.textContent = state.ui.collapsed ? '▸' : '–';
      const lbl = state.ui.collapsed ? tr('expand') : tr('collapse');
      cb.title = lbl; cb.setAttribute('aria-label', lbl);
    }
    if (state.pageType === 'listing') updateListingValues();
    else if (state.limited) updateFoot();
    else { updateProductHeader(); syncInputs(); updateProductValues(); }
  }

  function updateFoot() {
    if (!widgetApp) return;
    setText('#w-daily', (!state.pro && state.scanRemaining != null && isFinite(state.scanRemaining))
      ? tr('scanRemaining', { n: state.scanRemaining }) : '');
  }

  function updateProductHeader() {
    if (!widgetApp || !state.calc) return;
    const titleEl = widgetApp.querySelector('#w-title');
    if (titleEl) {
      if (titleEl.textContent !== state.calc.title) titleEl.textContent = state.calc.title;
      titleEl.title = state.calc.title;
    }
  }

  function syncInputs() {
    const c = state.calc;
    if (!c || !widgetApp) return;
    setValue('#w-price', T.csvNumber(c.price, c.currency));
    setValue('#w-psa10', T.csvNumber(c.psa10Value, c.currency));
    setValue('#w-fee', String(Math.round(Number(c.feePct) * 100) / 100));
    setValue('#w-ship', T.csvNumber(c.shipping, c.currency));
    setValue('#w-grade', String(c.gradingFeeUsd));
    setValue('#w-mult', String(c.multiplier));
    setValue('#w-prob', String(c.prob10));
    const curSel = shadowRoot.querySelector('#w-currency');
    if (curSel && curSel.value !== c.currency) curSel.value = c.currency;
    const platSel = shadowRoot.querySelector('#w-platform');
    if (platSel && platSel.value !== c.platform) platSel.value = c.platform;
    const kw = shadowRoot.querySelector('#w-keyword');
    if (kw && shadowRoot.activeElement !== kw && kw.value !== c.keyword) kw.value = c.keyword;
  }

  function updateProductValues() {
    const c = state.calc;
    if (!c || !widgetApp) return;
    const cur = c.currency;
    const rates = state.fx.rates;
    const conv = T.convertAll(c.price, cur, rates) || {};
    for (const cu of T.CURRENCIES) {
      const chip = shadowRoot.querySelector(`[data-fx="${cu}"]`);
      if (!chip) continue;
      chip.classList.toggle('active', cu === cur);
      const b = chip.querySelector('b');
      if (b) b.textContent = conv[cu] != null ? fmt(conv[cu], cu) : '—';
      chip.title = conv[cu] != null ? fmt(conv[cu], cu) : '';
    }
    setText('#w-fx-src', tr(fxSourceKey()));
    setText('#w-fx-time', fmtFxUpdated());
    setText('#w-mult-pill', Number(c.multiplier || 0).toFixed(1) + 'x');
    setText('#w-prob-val', Math.round(c.prob10) + '%');

    const fees = T.calcFees({ price: c.price, feePct: c.feePct, shipping: c.shipping, gradingFeeUsd: c.gradingFeeUsd, currency: cur, rates });
    setText('#w-net', fees.netBeforeGrading != null ? fmt(fees.netBeforeGrading, cur) : '—');
    setText('#w-netafter', fees.netAfterGrading != null ? fmt(fees.netAfterGrading, cur) : '—');

    const ev = T.calcEV({ price: c.price, psa10Value: c.psa10Value, feePct: c.feePct, shipping: c.shipping, gradingFeeUsd: c.gradingFeeUsd, currency: cur, rates, prob10: c.prob10 });
    const setSigned = (sel, value, fmtFn) => {
      const el = shadowRoot.querySelector(sel);
      if (!el) return;
      if (value == null || !isFinite(value)) { el.textContent = '—'; el.classList.remove('pos', 'neg'); return; }
      el.textContent = fmtFn(value);
      el.classList.toggle('pos', value > 0);
      el.classList.toggle('neg', value < 0);
    };
    if (ev) {
      setText('#w-psa10net', fmt(ev.psa10Net, cur));
      setSigned('#w-psa10profit', ev.psa10Profit, v => fmt(v, cur));
      setSigned('#w-ev', ev.ev, v => fmt(v, cur));
      const evRoiEl = shadowRoot.querySelector('#w-evroi');
      if (evRoiEl) { evRoiEl.textContent = (ev.evRoiPct >= 0 ? '+' : '') + ev.evRoiPct.toFixed(1) + '%'; evRoiEl.classList.toggle('pos', ev.evRoiPct > 0); evRoiEl.classList.toggle('neg', ev.evRoiPct < 0); }
      const roiEl = shadowRoot.querySelector('#w-roi');
      if (roiEl) { roiEl.textContent = (ev.psa10RoiPct >= 0 ? '+' : '') + ev.psa10RoiPct.toFixed(1) + '%'; roiEl.classList.toggle('pos', ev.psa10RoiPct > 0); roiEl.classList.toggle('neg', ev.psa10RoiPct < 0); }
      setText('#w-breakeven', ev.breakevenProb == null ? '—' : Math.round(ev.breakevenProb * 100) + '%');
      setText('#w-breakevenval', ev.breakevenPsa10Value == null ? '—' : fmt(ev.breakevenPsa10Value, cur));
    } else {
      ['#w-psa10net', '#w-psa10profit', '#w-ev', '#w-evroi', '#w-roi', '#w-breakeven', '#w-breakevenval'].forEach(sel => setText(sel, '—'));
    }
    const count = state.candidates.length;
    setText('#w-save-count', tr('savedCount', { n: count, max: state.pro ? '∞' : T.FREE_SAVE_LIMIT }));
    const prob = shadowRoot.querySelector('#w-prob');
    if (prob) prob.disabled = !state.pro;
    updateFoot();
  }

  function updateListingValues() {
    if (!widgetApp) return;
    const deals = state.listings.filter(l => l.deal && l.deal.isDeal);
    const hero = shadowRoot.querySelector('#w-deal-hero');
    if (hero) hero.classList.toggle('empty', deals.length === 0);
    setText('#w-deals', tr('dealsFound', { n: deals.length }));
    setText('#w-scanned', tr('listingsScanned', { n: state.listings.length }));
    setText('#w-deal-empty', deals.length === 0 ? tr('dealNone') : '');
    const list = shadowRoot.querySelector('#w-deal-list');
    if (list) {
      const html = deals.slice(0, 5).map(l => {
        const why = dealReasonText(l.deal);
        return `<div class="deal-item" data-url="${esc(l.url)}">
          <div class="di-left"><div class="di-title">${esc(l.title)}</div><div class="di-price">${esc(fmt(l.price, l.currency))}</div></div>
          <div class="di-why">${esc(why)}</div>
        </div>`;
      }).join('');
      if (list.innerHTML !== html) {
        list.innerHTML = html;
        list.querySelectorAll('.deal-item').forEach(el => {
          el.addEventListener('click', () => openTab(el.getAttribute('data-url')));
        });
      }
    }
    updateFoot();
  }

  function showToast(msg, warn) {
    if (!widgetApp) return;
    const el = widgetApp.querySelector('#w-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (warn ? ' warn' : '');
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { const t = widgetApp && widgetApp.querySelector('#w-toast'); if (t) t.hidden = true; }, 3400);
  }

  /* ------------------------------------------------------------------ */
  /* Widget interactions                                                 */
  /* ------------------------------------------------------------------ */

  function bindCommon() {
    const on = (sel, ev, fn) => {
      const el = widgetApp.querySelector(sel);
      if (el) el.addEventListener(ev, fn);
    };
    on('#w-collapse', 'click', () => { state.ui.collapsed = !state.ui.collapsed; render(); });
    on('#w-close', 'click', () => { state.ui.closed = true; widgetBuiltSig = ''; render(); });
    widgetApp.querySelectorAll('[data-link]').forEach(el => {
      el.addEventListener('click', (e) => { e.preventDefault(); openTab(el.getAttribute('data-link')); });
    });
    widgetApp.querySelectorAll('[data-ext]').forEach(el => {
      el.addEventListener('click', (e) => { e.preventDefault(); openExtPage(el.getAttribute('data-ext')); });
    });
    on('#w-refresh', 'click', async () => {
      const reply = await sendMessage({ type: 'REFRESH_RATES' });
      const fx = Store.normalizeFxReply(reply);
      if (fx) {
        state.fx = fx;
        if (state.pageType === 'listing') { lastListingSig = ''; scanListings(); }
        render();
        showToast(reply && reply.error ? tr('fxError') : tr('fxRefreshed'), !!(reply && reply.error));
      } else {
        showToast(tr('fxError'), true);
      }
    });
  }

  function bindWidget() {
    if (!widgetApp) return;
    bindCommon();
    const on = (sel, ev, fn) => {
      const el = widgetApp.querySelector(sel);
      if (el) el.addEventListener(ev, fn);
    };
    if (state.pageType === 'listing') {
      on('#w-opendeals', 'click', () => openExtPage('popup/popup.html#deals'));
      return;
    }
    if (state.limited) {
      on('#w-openpro', 'click', () => openExtPage('popup/popup.html#pro'));
      return;
    }
    const c = state.calc;
    if (!c) return;

    on('#w-price', 'input', (e) => {
      const v = Math.max(0, T.num(e.target.value));
      c.price = v;
      if (c.psa10Linked) {
        c.psa10Value = T.round(v * c.multiplier, 2);
        setValue('#w-psa10', T.csvNumber(c.psa10Value, c.currency));
      }
      updateProductValues();
    });
    on('#w-currency', 'change', (e) => {
      const from = c.currency;
      const to = T.normalizeCurrency(e.target.value, from);
      if (to === from) return;
      const conv = (v) => { const x = T.convert(v, from, to, state.fx.rates); return x == null ? v : T.round(x, 2); };
      c.price = conv(c.price);
      c.shipping = conv(c.shipping);
      c.psa10Value = conv(c.psa10Value);
      c.currency = to;
      syncInputs();
      updateProductValues();
    });
    on('#w-platform', 'change', (e) => {
      const id = e.target.value;
      if (!T.PLATFORMS[id]) return;
      const old = c.platform;
      c.platform = id;
      const preset = state.settings.fees[id];
      c.feePct = preset != null ? preset : T.PLATFORMS[id].feePct;
      const targetCur = T.PLATFORMS[id].currency || c.currency;
      if (targetCur !== c.currency) {
        const from = c.currency;
        const conv = (v) => { const x = T.convert(v, from, targetCur, state.fx.rates); return x == null ? v : T.round(x, 2); };
        c.price = conv(c.price);
        c.shipping = conv(c.shipping);
        c.psa10Value = conv(c.psa10Value);
        c.currency = targetCur;
      }
      syncInputs();
      updateProductValues();
    });
    on('#w-fee', 'input', (e) => { c.feePct = T.clamp(T.num(e.target.value), 0, 100); updateProductValues(); });
    on('#w-fee', 'change', async () => {
      // Persist the edited fee as the platform preset (shared with the popup & all tabs)
      try {
        const s = await Store.loadState();
        s.settings.fees[c.platform] = T.clamp(T.num(c.feePct), 0, 100);
        await Store.save('settings', s.settings);
      } catch (e) { /* ignore */ }
    });
    on('#w-ship', 'input', (e) => { c.shipping = Math.max(0, T.num(e.target.value)); updateProductValues(); });
    on('#w-grade', 'input', (e) => { c.gradingFeeUsd = Math.max(0, T.num(e.target.value)); updateProductValues(); });
    on('#w-psa10', 'input', (e) => {
      c.psa10Value = Math.max(0, T.num(e.target.value));
      c.psa10Linked = false;
      if (c.price > 0) {
        c.multiplier = T.clamp(c.psa10Value / c.price, 1, 10);
        setValue('#w-mult', String(c.multiplier));
      }
      updateProductValues();
    });
    on('#w-mult', 'input', (e) => {
      c.multiplier = T.clamp(T.num(e.target.value), 1, 10);
      c.psa10Linked = true;
      c.psa10Value = T.round(c.price * c.multiplier, 2);
      setValue('#w-psa10', T.csvNumber(c.psa10Value, c.currency));
      updateProductValues();
    });
    on('#w-prob', 'input', (e) => { c.prob10 = T.clamp(T.num(e.target.value), 0, 100); updateProductValues(); });
    on('#w-keyword', 'input', (e) => { c.keyword = e.target.value; c.keywordAuto = false; });
    on('#w-kw-reset', 'click', () => {
      const parsed = T.parseCardTitle(c.title || '');
      c.keyword = parsed.keyword;
      c.keywordAuto = true;
      const kw = shadowRoot.querySelector('#w-keyword');
      if (kw) kw.value = c.keyword;
    });
    on('#w-save', 'click', () => saveCandidate());
    on('#w-unlock', 'click', () => openExtPage('popup/popup.html#pro'));
    widgetApp.querySelectorAll('[data-cmp]').forEach(btn => {
      btn.addEventListener('click', () => doCompare(btn.getAttribute('data-cmp')));
    });
  }

  function doCompare(which) {
    const c = state.calc;
    if (!c) return;
    let q = (c.keyword || '').trim();
    if (!q) q = T.parseCardTitle(c.title || '').keyword;
    if (!q) { showToast(tr('needTitlePrice'), true); return; }
    const urls = T.searchUrls(q);
    if (urls[which]) openTab(urls[which]);
  }

  function buildCandidate() {
    const c = state.calc;
    const cur = c.currency;
    const fees = T.calcFees({ price: c.price, feePct: c.feePct, shipping: c.shipping, gradingFeeUsd: c.gradingFeeUsd, currency: cur, rates: state.fx.rates });
    const ev = T.calcEV({ price: c.price, psa10Value: c.psa10Value, feePct: c.feePct, shipping: c.shipping, gradingFeeUsd: c.gradingFeeUsd, currency: cur, rates: state.fx.rates, prob10: c.prob10 });
    const conv = T.convertAll(c.price, cur, state.fx.rates) || {};
    const converted = {};
    for (const cc of T.CURRENCIES) converted[cc] = conv[cc] != null ? T.round(conv[cc], cc === 'USD' ? 2 : 0) : null;
    return {
      id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      title: c.title,
      platform: c.platform,
      platformName: platformLabel(c.platform),
      url: state.product ? state.product.url : location.href.split('#')[0],
      price: c.price,
      currency: cur,
      feePct: c.feePct,
      shipping: c.shipping,
      gradingFeeUsd: c.gradingFeeUsd,
      converted,
      netBeforeGrading: fees.netBeforeGrading,
      netAfterGrading: fees.netAfterGrading,
      psa10Value: c.psa10Value,
      psa10Profit: ev ? ev.psa10Profit : null,
      psa10RoiPct: ev ? ev.psa10RoiPct : null,
      ev: ev ? ev.ev : null,
      evRoiPct: ev ? ev.evRoiPct : null,
      prob10: c.prob10,
      multiplier: c.multiplier,
      savedAt: new Date().toISOString()
    };
  }

  async function saveCandidate() {
    const c = state.calc;
    if (!c) return;
    if (!String(c.title || '').trim() || !(c.price > 0)) { showToast(tr('needTitlePrice'), true); return; }
    try {
      const s = await Store.loadState();
      const pro = T.evaluateLicense(s.license).pro;
      state.pro = pro;
      const list = (s.candidates || []).slice();
      const cand = buildCandidate();
      // Replace same URL + same price instead of duplicating
      const dupIdx = list.findIndex(x => x.url === cand.url && x.price === cand.price && x.currency === cand.currency);
      if (dupIdx >= 0) {
        cand.id = list[dupIdx].id;
        cand.savedAt = list[dupIdx].savedAt || cand.savedAt;
        list[dupIdx] = cand;
      } else {
        if (!T.canSaveCandidate(list.length, pro)) {
          showToast(tr('saveFull'), true);
          render();
          return;
        }
        list.push(cand);
      }
      await Store.save('candidates', list);
      state.candidates = list;
      updateProductValues();
      showToast(tr('savedToast'), false);
    } catch (e) {
      showToast(tr('saveFull'), true);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Product setup & daily scan quota                                    */
  /* ------------------------------------------------------------------ */

  function setupProduct(prod, key) {
    const platform = state.platform;
    const settings = state.settings;
    const currency = T.normalizeCurrency(prod.currency, (T.PLATFORMS[platform] && T.PLATFORMS[platform].currency) || 'USD');
    const feePct = settings.fees[platform] != null ? settings.fees[platform] : ((T.PLATFORMS[platform] && T.PLATFORMS[platform].feePct) || 0);
    const multiplier = T.clamp(settings.psaMultiplier || 3, 1, 10);
    const parsed = T.parseCardTitle(prod.title);
    state.product = { title: prod.title, price: prod.price, currency, url: prod.url, key };
    state.calc = {
      url: prod.url,
      title: prod.title,
      platform,
      price: prod.price,
      currency,
      feePct,
      shipping: settings.shipping || 0,
      gradingFeeUsd: settings.gradingFeeUsd != null ? settings.gradingFeeUsd : 25,
      multiplier,
      psa10Value: T.round(prod.price * multiplier, 2),
      psa10Linked: true,
      prob10: settings.prob10 != null ? settings.prob10 : 60,
      keyword: parsed.keyword,
      keywordAuto: true,
      cardNumber: parsed.cardNumber
    };
    state.limited = false;
    state.scanRemaining = null;
  }

  async function countScanFor(prodUrl) {
    try {
      if (state.countedUrl === prodUrl) return;
      state.countedUrl = prodUrl;
      const s = await Store.loadState();
      state.license = s.license;
      state.pro = T.evaluateLicense(s.license).pro;
      state.settings = s.settings;
      const today = T.localDateKey();
      const res = T.nextDailyScan(s.daily, today, state.pro);
      if (!s.daily || res.daily.date !== s.daily.date || res.daily.count !== s.daily.count) {
        await Store.save('daily', res.daily);
      }
      state.daily = res.daily;
      state.limited = !state.pro && !res.allowed;
      state.scanRemaining = state.pro ? null : res.remaining;
      render();
    } catch (e) { /* quota is best-effort */ }
  }

  /* ------------------------------------------------------------------ */
  /* Page refresh & observers                                            */
  /* ------------------------------------------------------------------ */

  function refreshPage() {
    const platform = detectPlatform();
    if (!platform || platform === 'manual') { removeWidget(); return; }
    const type = getPageType(platform);
    state.platform = platform;
    state.pageType = type;
    if (type === 'other') { removeWidget(); return; }
    ensureWidget();
    if (type === 'product') {
      const prod = parseProduct(platform);
      if (!prod || !(prod.price > 0)) { removeWidget(); return; }
      const key = location.origin + location.pathname;
      if (!state.product || state.product.key !== key) {
        setupProduct(prod, key);
        countScanFor(prod.url);
      }
      render();
    } else if (type === 'listing') {
      state.product = null; state.calc = null;
      lastListingSig = '';
      scanListings();
    }
  }

  let moTimer = null;
  function isOwnNode(n) {
    if (!n || n.nodeType !== 1) return false;
    if (n.id === 'tcgps-root' || (n.classList && n.classList.contains('tcgps-deal-badge-host'))) return true;
    if (n.closest && n.closest('#tcgps-root')) return true;
    return false;
  }

  function startObservers() {
    const obs = new MutationObserver((mutations) => {
      let relevant = false;
      for (const m of mutations) {
        if (hostEl && m.target && (m.target === hostEl || (m.target.nodeType === 1 && m.target.closest && (m.target.closest('#tcgps-root') || m.target.classList.contains('tcgps-deal-badge-host'))))) continue;
        let onlyOwn = false;
        if (m.type === 'childList' && m.addedNodes.length && !m.removedNodes.length) {
          onlyOwn = Array.from(m.addedNodes).every(isOwnNode);
        } else if (m.type === 'childList' && m.removedNodes.length && !m.addedNodes.length) {
          onlyOwn = Array.from(m.removedNodes).every(isOwnNode);
        }
        if (onlyOwn) continue;
        relevant = true; break;
      }
      if (!relevant) return;
      if (moTimer) return;
      moTimer = setTimeout(() => {
        moTimer = null;
        if (location.href !== lastHref) lastHref = location.href;
        refreshPage();
      }, 500);
    });
    try { obs.observe(document.documentElement, { childList: true, subtree: true }); } catch (e) { /* ignore */ }
    setInterval(() => {
      if (location.href !== lastHref) {
        lastHref = location.href;
        refreshPage();
      }
    }, 900);
  }

  function onStorageChanged(keys, changes) {
    if (keys.includes('settings')) {
      const newVal = changes.settings ? changes.settings.newValue : null;
      state.settings = Store.mergeSettings(newVal);
      if (state.pageType === 'listing') { lastListingSig = ''; scanListings(); }
      else render();
    }
    if (keys.includes('candidates')) {
      state.candidates = changes.candidates.newValue || [];
      if (state.pageType === 'product') updateProductValues();
    }
    if (keys.includes('license')) {
      state.license = changes.license ? changes.license.newValue || null : null;
      state.pro = T.evaluateLicense(state.license).pro;
      if (state.pro) { state.limited = false; state.scanRemaining = null; }
      render();
    }
    if (keys.includes('fxCache')) {
      state.fx = Store.fxFromCache(changes.fxCache ? changes.fxCache.newValue : null);
      if (state.pageType === 'listing') { lastListingSig = ''; scanListings(); }
      else render();
    }
    if (keys.includes('daily')) {
      state.daily = changes.daily ? changes.daily.newValue || null : null;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Init                                                                */
  /* ------------------------------------------------------------------ */

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'GET_PRODUCT_INFO') {
      if (state.pageType === 'product' && state.calc && state.product) {
        sendResponse({
          ok: true,
          product: {
            title: state.calc.title,
            price: state.calc.price,
            currency: state.calc.currency,
            platform: state.calc.platform,
            url: state.product.url,
            keyword: state.calc.keyword
          }
        });
      } else {
        sendResponse({ ok: false });
      }
    }
    return false;
  });

  async function init() {
    try {
      const s = await Store.loadState();
      state.settings = s.settings;
      state.candidates = s.candidates;
      state.license = s.license;
      state.pro = T.evaluateLicense(s.license).pro;
      state.daily = s.daily;
      state.fx = Store.fxFromCache(s.fxCache);
      // Ask the background worker for fresh rates (it falls back to cache/fallback on network failure)
      const reply = await sendMessage({ type: 'GET_RATES' });
      const fx = Store.normalizeFxReply(reply);
      if (fx) state.fx = fx;
    } catch (e) { /* use defaults */ }
    Store.onChanged(onStorageChanged);
    refreshPage();
    startObservers();
  }

  init();
})();
