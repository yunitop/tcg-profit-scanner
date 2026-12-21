/*!
 * TCG Profit & PSA 10 Scanner — chrome.storage.local helpers (shared by popup & content script)
 * Requires TCGProfit (core.js) and TCGProfitI18N (i18n.js) to be loaded first.
 */
(function (root) {
  'use strict';
  const T = root.TCGProfit;
  const I18N = root.TCGProfitI18N;

  const KEYS = ['settings', 'candidates', 'license', 'daily', 'fxCache'];

  function mergeSettings(saved) {
    const def = T.createDefaultSettings();
    if (!saved || typeof saved !== 'object') return def;
    const out = Object.assign({}, def, saved);
    out.fees = Object.assign({}, def.fees, saved.fees || {});
    out.deal = Object.assign({}, def.deal, saved.deal || {});
    out.deal.keywords = Array.isArray(out.deal.keywords) ? out.deal.keywords.filter(Boolean).map(k => ({
      keyword: String(k.keyword || '').trim(),
      currency: T.normalizeCurrency(k.currency, 'USD'),
      maxPrice: Math.max(0, Number(k.maxPrice) || 0),
      discountPct: (k.discountPct == null || k.discountPct === '' || !isFinite(Number(k.discountPct))) ? null : Math.max(0, Number(k.discountPct))
    })) : [];
    if (!T.CURRENCIES.includes(out.currency)) out.currency = 'USD';
    if (!I18N.LANGS.includes(out.lang)) out.lang = 'ko';
    out.shipping = Math.max(0, Number(out.shipping) || 0);
    out.gradingFeeUsd = Math.max(0, Number(out.gradingFeeUsd == null ? 25 : out.gradingFeeUsd) || 0);
    out.psaMultiplier = Math.min(10, Math.max(1, Number(out.psaMultiplier) || 3));
    out.prob10 = Math.min(100, Math.max(0, Number(out.prob10 == null ? 60 : out.prob10) || 0));
    out.deal.enabled = out.deal.enabled !== false;
    out.deal.currency = T.normalizeCurrency(out.deal.currency, 'USD');
    out.deal.maxPrice = Math.max(0, Number(out.deal.maxPrice) || 0);
    out.deal.discountPct = (out.deal.discountPct == null || out.deal.discountPct === '') ? 20 : Math.max(0, Number(out.deal.discountPct) || 0);
    for (const id of T.PLATFORM_IDS) {
      const v = Number(out.fees[id]);
      out.fees[id] = isFinite(v) ? Math.min(100, Math.max(0, v)) : T.PLATFORMS[id].feePct;
    }
    return out;
  }

  async function loadState() {
    const raw = await chrome.storage.local.get(KEYS);
    return {
      settings: mergeSettings(raw.settings),
      candidates: Array.isArray(raw.candidates) ? raw.candidates : [],
      license: raw.license || null,
      daily: raw.daily || null,
      fxCache: raw.fxCache || null
    };
  }

  async function save(key, value) {
    const obj = {};
    obj[key] = value;
    return chrome.storage.local.set(obj);
  }

  /** Local FX cache with friendly source: 'live' (fresh) · 'cache' (stale) · 'fallback' (built in). */
  function fxFromCache(cache, now) {
    if (cache && T.hasAllRates(cache.rates)) {
      const fresh = T.fxIsFresh(cache, now == null ? Date.now() : now);
      if (fresh) return { base: 'USD', rates: T.pickRates(cache.rates), updatedAt: cache.updatedAt, source: 'live' };
      return { base: 'USD', rates: T.pickRates(cache.rates), updatedAt: cache.updatedAt, source: cache.updatedAt ? 'cache' : 'fallback', capturedAt: cache.capturedAt };
    }
    return T.defaultFx();
  }

  async function getFxLocal() {
    const raw = await chrome.storage.local.get(['fxCache']);
    return fxFromCache(raw.fxCache);
  }

  /** Normalize a rate reply from the background worker. */
  function normalizeFxReply(reply) {
    if (!reply || !T.hasAllRates(reply.rates)) return null;
    return {
      base: 'USD',
      rates: T.pickRates(reply.rates),
      updatedAt: reply.updatedAt || null,
      source: reply.source === 'live' ? 'live' : (reply.source === 'cache' ? 'cache' : (reply.updatedAt ? 'cache' : 'fallback')),
      capturedAt: reply.capturedAt
    };
  }

  function onChanged(cb) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const keys = Object.keys(changes);
      const hit = keys.filter(k => KEYS.includes(k));
      if (hit.length) cb(hit, changes);
    });
  }

  root.TCGStore = { KEYS, mergeSettings, loadState, save, fxFromCache, getFxLocal, normalizeFxReply, onChanged };
  if (typeof module === 'object' && module.exports) module.exports = root.TCGStore;
})(typeof globalThis !== 'undefined' ? globalThis : this);
