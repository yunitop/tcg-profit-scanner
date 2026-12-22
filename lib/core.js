/*!
 * TCG Profit & PSA 10 Scanner — shared pure logic (used by extension pages and Node tests)
 * UMD: exposes globalThis.TCGProfit in the browser and module.exports in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TCGProfit = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '1.0.1';

  /** Currencies shown across the widget and popup (all rates are USD-based). */
  const CURRENCIES = ['USD', 'KRW', 'JPY', 'TWD', 'HKD', 'VND'];

  const CURRENCY_META = {
    USD: { symbol: '$', decimals: 2, prefix: true },
    KRW: { symbol: '₩', decimals: 0, prefix: true },
    JPY: { symbol: '¥', decimals: 0, prefix: true },
    TWD: { symbol: 'NT$', decimals: 0, prefix: true },
    HKD: { symbol: 'HK$', decimals: 0, prefix: true },
    VND: { symbol: '₫', decimals: 0, prefix: false }
  };

  /** Platform seller-fee presets (headline fees, editable by the user). */
  const PLATFORMS = {
    ebay: { id: 'ebay', name: 'eBay', feePct: 13.25, currency: 'USD' },
    mercari: { id: 'mercari', name: 'Mercari US', feePct: 10, currency: 'USD' },
    mercari_jp: { id: 'mercari_jp', name: 'Mercari JP', feePct: 10, currency: 'JPY' },
    snkrdunk: { id: 'snkrdunk', name: 'SNKRDUNK', feePct: 9, currency: 'JPY' },
    bunjang: { id: 'bunjang', name: 'Bunjang', feePct: 3.5, currency: 'KRW' },
    manual: { id: 'manual', name: 'Manual', feePct: 0, currency: 'USD' }
  };
  const PLATFORM_IDS = ['ebay', 'mercari', 'mercari_jp', 'snkrdunk', 'bunjang', 'manual'];

  /** Offline fallback rates captured 2026-12-21 (units per 1 USD). Shown only when no cache exists. */
  const FALLBACK_RATES = { USD: 1, KRW: 1342.24, JPY: 161.65, TWD: 33.11, HKD: 7.84, VND: 26057 };
  const FALLBACK_CAPTURED = '2026-12-21';

  const FREE_SAVE_LIMIT = 5;
  const FREE_DAILY_SCANS = 20;
  const FX_TTL_MS = 12 * 60 * 60 * 1000;

  const DEFAULT_SETTINGS = {
    version: 1,
    lang: 'ko',
    currency: 'USD',
    fees: { ebay: 13.25, mercari: 10, mercari_jp: 10, snkrdunk: 9, bunjang: 3.5, manual: 0 },
    shipping: 0,
    gradingFeeUsd: 25,
    psaMultiplier: 3,
    prob10: 60,
    deal: { enabled: true, currency: 'KRW', maxPrice: 0, discountPct: 20, keywords: [] }
  };

  function createDefaultSettings() {
    return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  }

  function clone(obj) {
    return obj == null ? obj : JSON.parse(JSON.stringify(obj));
  }

  function num(v, fallback) {
    const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/,/g, ''));
    return isFinite(n) ? n : (fallback == null ? 0 : fallback);
  }

  function round(n, digits) {
    if (!isFinite(n)) return n;
    const p = Math.pow(10, digits == null ? 2 : digits);
    return Math.round((n + (n >= 0 ? 1 : -1) * Number.EPSILON) * p) / p;
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  /* ------------------------------------------------------------------ */
  /* Money parsing & formatting                                          */
  /* ------------------------------------------------------------------ */

  /**
   * Parse an amount string that may use comma or dot thousands separators.
   * "1,234.56" -> 1234.56 · "12.800" -> 12800 · "1.250.000" -> 1250000 · "12,50" -> 12.5
   */
  function parseAmount(raw) {
    if (raw == null) return null;
    let s = String(raw).replace(/[\s'"]/g, '');
    if (!/\d/.test(s)) return null;
    // keep digits, dots and commas only
    s = s.replace(/[^0-9.,]/g, '');
    if (!s) return null;
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    const dots = (s.match(/\./g) || []).length;
    const commas = (s.match(/,/g) || []).length;
    let decSep = null;
    if (lastDot >= 0 && lastComma >= 0) {
      decSep = lastDot > lastComma ? '.' : ',';
    } else if (lastDot >= 0) {
      const after = s.length - lastDot - 1;
      if (dots === 1 && after !== 3) decSep = '.';
    } else if (lastComma >= 0) {
      const after = s.length - lastComma - 1;
      if (commas === 1 && after !== 3) decSep = ',';
    }
    let norm;
    if (decSep) {
      const thousands = decSep === '.' ? ',' : '.';
      norm = s.split(thousands).join('');
      const idx = norm.lastIndexOf(decSep);
      norm = norm.slice(0, idx).replace(/[.,]/g, '') + '.' + norm.slice(idx + 1).replace(/[.,]/g, '');
    } else {
      norm = s.replace(/[.,]/g, '');
    }
    const n = parseFloat(norm);
    return isFinite(n) ? n : null;
  }

  /**
   * Parse a price string like "US $1,234.56", "¥12,800", "1,200,000원", "NT$1,500", "1.250.000₫", "HK$ 899".
   * Returns { amount, currency } (currency may be null when no symbol is present).
   */
  function parseMoney(text) {
    if (typeof text === 'number') {
      return isFinite(text) ? { amount: text, currency: null } : null;
    }
    if (!text) return null;
    const s = String(text).replace(/\u00a0/g, ' ').trim();
    if (!s) return null;
    let currency = null;
    if (/NT\s*\$|TWD/i.test(s)) currency = 'TWD';
    else if (/HK\s*\$|HKD/i.test(s)) currency = 'HKD';
    else if (/US\s*\$|\bUSD\b/i.test(s)) currency = 'USD';
    else if (/₫|VN[DĐ]\b|(?:\d\s*[đĐ])(?=\s|$)/.test(s)) currency = 'VND';
    else if (/₩|\bKRW\b|원/.test(s)) currency = 'KRW';
    else if (/¥|\bJPY\b|円/.test(s)) currency = 'JPY';
    else if (/\$/.test(s)) currency = 'USD';
    const m = s.match(/\d[\d.,'\s]*/);
    if (!m) return null;
    const amount = parseAmount(m[0]);
    if (amount == null) return null;
    return { amount, currency };
  }

  function normalizeCurrency(code, fallback) {
    if (!code) return fallback || null;
    const c = String(code).trim().toUpperCase();
    const map = { 'NTD': 'TWD', 'TWD': 'TWD', 'RMB': 'CNY', 'KRW': 'KRW', 'WON': 'KRW', 'JPY': 'JPY', 'YEN': 'JPY', 'USD': 'USD', 'HKD': 'HKD', 'VND': 'VND' };
    if (map[c]) return map[c];
    return CURRENCIES.includes(c) ? c : (fallback || null);
  }

  /** Format a value with its currency symbol: $1,234.56 · ₩1,234,567 · ¥12,800 · NT$1,500 · HK$1,234 · 1,250,000 ₫ */
  function formatMoney(amount, currency) {
    if (amount == null || !isFinite(Number(amount))) return '—';
    const code = normalizeCurrency(currency, 'USD');
    const meta = CURRENCY_META[code] || { symbol: code + ' ', decimals: 2, prefix: true };
    const n = Number(amount);
    const neg = n < 0;
    const rounded = round(Math.abs(n) + 0, meta.decimals);
    // avoid "-0"
    const body = rounded.toLocaleString('en-US', { minimumFractionDigits: meta.decimals, maximumFractionDigits: meta.decimals });
    const out = meta.prefix ? meta.symbol + body : body + ' ' + meta.symbol;
    return (neg && rounded !== 0 ? '-' : '') + out;
  }

  /** Plain number string for inputs / CSV (no currency symbol, no thousands separators). */
  function csvNumber(amount, currency) {
    if (amount == null || !isFinite(Number(amount))) return '';
    const code = normalizeCurrency(currency, 'USD');
    const meta = CURRENCY_META[code] || { decimals: 2 };
    const v = round(Number(amount), meta.decimals);
    return (Object.is(v, -0) ? 0 : v).toFixed(meta.decimals);
  }

  /* ------------------------------------------------------------------ */
  /* FX                                                                  */
  /* ------------------------------------------------------------------ */

  function pickRates(rates) {
    const out = {};
    for (const c of CURRENCIES) out[c] = rates && rates[c] != null ? Number(rates[c]) : null;
    return out;
  }

  function hasAllRates(rates) {
    if (!rates || typeof rates !== 'object') return false;
    return CURRENCIES.every(c => isFinite(Number(rates[c])) && Number(rates[c]) > 0);
  }

  /** Normalize any { CODE: unitsPerUsd } map into the 6 supported currencies (USD-based). */
  function normalizeRates(input) {
    if (!input || typeof input !== 'object') return null;
    const upper = {};
    for (const k of Object.keys(input)) {
      const code = String(k).toUpperCase();
      const v = Number(input[k]);
      if (isFinite(v) && v > 0) upper[code] = v;
    }
    const usd = upper.USD || 1;
    for (const c of CURRENCIES) {
      if (upper[c] != null) upper[c] = upper[c] / usd;
    }
    upper.USD = 1;
    return upper;
  }

  /** Convert an amount between two supported currencies. rates = units per 1 USD. */
  function convert(amount, from, to, rates) {
    const a = Number(amount);
    const f = normalizeCurrency(from);
    const t = normalizeCurrency(to);
    if (!isFinite(a) || !f || !t) return null;
    if (f === t) return a;
    if (!rates) return null;
    const rf = Number(rates[f]);
    const rt = Number(rates[t]);
    if (!isFinite(rf) || !isFinite(rt) || rf <= 0 || rt <= 0) return null;
    return a / rf * rt;
  }

  /** Convert one amount into all 6 currencies. Returns { USD, KRW, ... } or null. */
  function convertAll(amount, from, rates) {
    if (!hasAllRates(rates)) return null;
    const out = {};
    for (const c of CURRENCIES) {
      const v = convert(amount, from, c, rates);
      if (v == null) return null;
      out[c] = v;
    }
    return out;
  }

  /** Exchange Rate API (open.er-api.com/v6/latest/USD) */
  function parseErApi(json) {
    if (!json || json.result !== 'success' || !json.rates) return null;
    const r = normalizeRates(json.rates);
    if (!hasAllRates(r)) return null;
    const t = json.time_last_update_unix ? Number(json.time_last_update_unix) * 1000 : Date.now();
    return { base: 'USD', rates: pickRates(r), updatedAt: isFinite(t) ? t : Date.now(), source: 'live' };
  }

  /** Fallback API (@fawazahmed0/currency-api: { date, usd: { krw, jpy, ... } }) */
  function parseCurrencyApi(json) {
    if (!json || !json.usd || typeof json.usd !== 'object') return null;
    const r = normalizeRates(json.usd);
    if (!hasAllRates(r)) return null;
    let t = json.date ? Date.parse(json.date + 'T00:00:00Z') : NaN;
    if (!isFinite(t)) t = Date.now();
    return { base: 'USD', rates: pickRates(r), updatedAt: t, source: 'live' };
  }

  function defaultFx() {
    return { base: 'USD', rates: pickRates(FALLBACK_RATES), source: 'fallback', updatedAt: null, capturedAt: FALLBACK_CAPTURED };
  }

  function fxIsFresh(fx, now, ttl) {
    if (!fx || !hasAllRates(fx.rates)) return false;
    if (!fx.updatedAt) return false;
    const age = (now == null ? Date.now() : now) - Number(fx.updatedAt);
    return age >= 0 && age < (ttl == null ? FX_TTL_MS : ttl);
  }

  /* ------------------------------------------------------------------ */
  /* Fee / net payout / PSA 10 EV                                        */
  /* ------------------------------------------------------------------ */

  /**
   * Platform fee, shipping and grading deduction.
   * All values are in `currency`; gradingFeeUsd is always USD and converted with `rates`.
   */
  function calcFees(opts) {
    const o = opts || {};
    const currency = normalizeCurrency(o.currency, 'USD');
    const price = Math.max(0, num(o.price));
    const feePct = clamp(num(o.feePct), 0, 100);
    const shipping = Math.max(0, num(o.shipping));
    const gradingFeeUsd = Math.max(0, num(o.gradingFeeUsd));
    const gradingFee = gradingFeeUsd === 0 ? 0 : convert(gradingFeeUsd, 'USD', currency, o.rates);
    const feeAmount = price * feePct / 100;
    const netBeforeGrading = price - feeAmount - shipping;
    const netAfterGrading = gradingFee == null ? null : netBeforeGrading - gradingFee;
    return {
      currency,
      price,
      feePct,
      feeAmount: round(feeAmount, 2),
      shipping,
      gradingFeeUsd,
      gradingFee: gradingFee == null ? null : round(gradingFee, 2),
      netBeforeGrading: round(netBeforeGrading, 2),
      netAfterGrading: netAfterGrading == null ? null : round(netAfterGrading, 2)
    };
  }

  /**
   * PSA 10 expected value.
   * - PSA 10 outcome: sale net of platform fee & shipping -> profit = psa10Net - price - grading - shipping
   * - PSA 9 outcome (not chosen as PSA 10): the card stays worth about its raw market price -> psa9Net
   * - EV = p10*psa10Net + (1-p10)*psa9Net - price - grading - shipping
   * prob10 is 0..1 internally (UI passes percent 0..100).
   */
  function calcEV(opts) {
    const o = opts || {};
    const currency = normalizeCurrency(o.currency, 'USD');
    const price = Math.max(0, num(o.price));
    const psa10Value = Math.max(0, num(o.psa10Value));
    const feePct = clamp(num(o.feePct), 0, 100);
    const shipping = Math.max(0, num(o.shipping));
    const gradingFeeUsd = Math.max(0, num(o.gradingFeeUsd));
    const gradingFee = gradingFeeUsd === 0 ? 0 : convert(gradingFeeUsd, 'USD', currency, o.rates);
    if (gradingFee == null) return null;
    const p10Raw = o.prob10 == null ? 0.6 : num(o.prob10);
    const p10 = clamp(p10Raw > 1 ? p10Raw / 100 : p10Raw, 0, 1);
    const keepRate = 1 - feePct / 100;
    const psa10Net = psa10Value * keepRate;
    const psa9Net = price * keepRate; // raw market value after fee
    const cost = price + gradingFee;
    const psa10Profit = psa10Net - cost - shipping;
    const psa10RoiPct = cost > 0 ? psa10Profit / cost * 100 : 0;
    const ev = p10 * psa10Net + (1 - p10) * psa9Net - cost - shipping;
    const evRoiPct = cost > 0 ? ev / cost * 100 : 0;
    const denom = psa10Net - psa9Net;
    const breakevenProbRaw = denom > 0 ? (cost + shipping - psa9Net) / denom : null;
    const breakevenProb = breakevenProbRaw == null ? null : clamp(breakevenProbRaw, 0, 1);
    const breakevenPsa10Value = keepRate > 0 ? (cost + shipping) / keepRate : null;
    return {
      currency,
      price,
      psa10Value,
      feePct,
      shipping,
      gradingFeeUsd,
      gradingFee: round(gradingFee, 2),
      prob10: p10,
      psa10Net: round(psa10Net, 2),
      psa9Net: round(psa9Net, 2),
      psa10Profit: round(psa10Profit, 2),
      psa10RoiPct: round(psa10RoiPct, 2),
      ev: round(ev, 2),
      evRoiPct: round(evRoiPct, 2),
      breakevenProb: breakevenProb == null ? null : round(breakevenProb, 4),
      breakevenPsa10Value: breakevenPsa10Value == null ? null : round(breakevenPsa10Value, 2)
    };
  }

  /* ------------------------------------------------------------------ */
  /* Card title normalisation & cross-platform search                    */
  /* ------------------------------------------------------------------ */

  const NOISE_PATTERNS = [
    /\bp\s?s\s?a\s*[-#]?\s*(10|9\.5|9|8\.5|8|7|6|5|auth(?:entic)?)?\b/gi,
    /\b(?:bgs|cgc|sgc|csg|ace|tag)\s*[-#]?\s*(10|9\.5|9|8\.5|8|7|6|5|auth(?:entic)?)?\b/gi,
    /\b(?:psa\s*10|psa\s*9)\b/gi,
    /\b(?:gem[\s-]*mint|gem[\s-]*mt|near[\s-]*mint|mint\s*condition|mint|nm|lightly[\s-]*played|lp|moderately[\s-]*played|mp|heavily[\s-]*played|hp|dmg|damaged|excellent|poor)\b/gi,
    /\b(?:graded|grading|slabbed|slab|encased|authentic(?:ated)?|certified|cert|certificate|holder|case)\b/gi,
    /\b(?:japanese|jpn|jp|english|eng|korean|kor|kr|chinese|traditional|simplified|french|german|italian|spanish|portuguese)\b/gi,
    /\b(?:fresh[\s-]*pull|pack[\s-]*fresh|pull|qty\s*\d+|lot|bundle)\b/gi,
    /\b(?:ready\s*to\s*ship|free\s*shipping|fast\s*shipping|includes?\s*tracking)\b/gi
  ];

  function extractCardNumber(title) {
    const s = String(title || '');
    let m = s.match(/\b\d{1,3}\s*\/\s*\d{1,3}\b/);
    if (m) return m[0].replace(/\s+/g, '');
    m = s.match(/\b\d{1,3}\s*\/\s*[A-Z]{1,3}(?:-[A-Z0-9]{1,3})?\b/i);
    if (m) return m[0].replace(/\s+/g, '').toUpperCase();
    m = s.match(/\b(?:OP|ST|EB|PRB|SP|SVP|SV|S|SM|XY|BW|DP|EX|TR|TK|CP|GP|GG)\s*-?\s*\d{1,3}(?:\s*-\s*\d{2,3})?\b/i);
    if (m) return m[0].replace(/\s+/g, '').toUpperCase();
    m = s.match(/\b[A-Z]{2,4}\d{0,2}[a-z]\b/);
    if (m) return m[0];
    m = s.match(/#\s?[A-Z]{0,4}\d{1,3}\b/);
    if (m) return m[0].replace(/\s+/g, '');
    return null;
  }

  /**
   * Build a clean, cross-platform search keyword from a marketplace listing title.
   * Removes grading / condition / language noise while keeping the card number.
   */
  function parseCardTitle(title) {
    const original = String(title || '').replace(/\s+/g, ' ').trim();
    const cardNumber = extractCardNumber(original);
    let k = ' ' + original + ' ';
    for (const re of NOISE_PATTERNS) k = k.replace(re, ' ');
    k = k
      .replace(/[|•·–—:;,"'()[\]{}~*!?]/g, ' ')
      .replace(/\s+-\s+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[\s,/-]+|[\s,/-]+$/g, '');
    // Drop duplicate words (case-insensitive) while keeping order
    const seen = new Set();
    const words = [];
    for (const w of k.split(' ')) {
      if (!w) continue;
      const key = w.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      words.push(w);
    }
    k = words.join(' ').slice(0, 90).trim();
    if (!k && cardNumber) k = cardNumber;
    if (!k) k = original.slice(0, 60);
    return { keyword: k, cardNumber, original };
  }

  /** One-click search URLs for the four marketplaces. */
  function searchUrls(keyword) {
    const q = String(keyword || '').trim();
    const e = encodeURIComponent(q);
    return {
      ebay: 'https://www.ebay.com/sch/i.html?_nkw=' + e,
      snkrdunk: 'https://snkrdunk.com/search?keywords=' + e,
      mercariJp: 'https://jp.mercari.com/search?keyword=' + e,
      bunjang: 'https://www.bunjang.co.kr/search/products?q=' + e
    };
  }

  /* ------------------------------------------------------------------ */
  /* DEAL badge rules                                                    */
  /* ------------------------------------------------------------------ */

  function findDealRule(title, deal) {
    const d = deal || {};
    const t = String(title || '').toLowerCase();
    let best = null;
    for (const r of (Array.isArray(d.keywords) ? d.keywords : [])) {
      const k = String(r.keyword || '').trim().toLowerCase();
      if (!k) continue;
      if (t.includes(k) && (!best || k.length > best._len)) best = { rule: r, _len: k.length };
    }
    if (best) {
      const r = best.rule;
      return {
        keyword: r.keyword,
        currency: normalizeCurrency(r.currency, normalizeCurrency(d.currency, 'USD')),
        maxPrice: Math.max(0, num(r.maxPrice)),
        discountPct: r.discountPct != null && r.discountPct !== '' ? Math.max(0, num(r.discountPct)) : Math.max(0, num(d.discountPct, 20)),
        matched: true
      };
    }
    return {
      keyword: '',
      currency: normalizeCurrency(d.currency, 'USD'),
      maxPrice: Math.max(0, num(d.maxPrice)),
      discountPct: Math.max(0, num(d.discountPct, 20)),
      matched: false
    };
  }

  /**
   * Decide whether a listing is a DEAL.
   * - target: price (converted to USD) <= rule.maxPrice (converted to USD)
   * - discount: price is at least `discountPct`% below the same-currency page average
   */
  function evaluateDeal(opts) {
    const o = opts || {};
    const deal = o.deal;
    const price = num(o.price);
    const currency = normalizeCurrency(o.currency, 'USD');
    const none = { isDeal: false, reasons: [], discountPct: null, rule: null, target: null };
    if (!deal || deal.enabled === false || !(price > 0)) return none;
    const rule = findDealRule(o.title, deal);
    const reasons = [];
    let target = null;
    if (rule.maxPrice > 0) {
      const maxUsd = convert(rule.maxPrice, rule.currency, 'USD', o.rates);
      const priceUsd = convert(price, currency, 'USD', o.rates);
      if (maxUsd != null && priceUsd != null) {
        target = { maxUsd: round(maxUsd, 4), priceUsd: round(priceUsd, 4), rate: 'USD' };
        if (priceUsd <= maxUsd) reasons.push('target');
      }
    }
    let discountPct = null;
    const pageAvg = num(o.pageAvg);
    if (pageAvg > 0 && rule.discountPct > 0) {
      discountPct = (1 - price / pageAvg) * 100;
      if (discountPct >= rule.discountPct - 1e-9) reasons.push('discount');
    }
    return { isDeal: reasons.length > 0, reasons, discountPct: discountPct == null ? null : round(discountPct, 1), rule, target };
  }

  /**
   * Score a page's listings: compute same-currency averages and mark DEALs.
   * `listings`: [{ title, price, currency, url? }]
   */
  function annotateListings(listings, deal, rates) {
    const arr = Array.isArray(listings) ? listings : [];
    const sums = {};
    const counts = {};
    for (const l of arr) {
      const p = num(l.price);
      const c = normalizeCurrency(l.currency, 'USD');
      if (!(p > 0) || !c) continue;
      sums[c] = (sums[c] || 0) + p;
      counts[c] = (counts[c] || 0) + 1;
    }
    const avgs = {};
    for (const c of Object.keys(sums)) {
      if (counts[c] >= 2) avgs[c] = sums[c] / counts[c];
    }
    return arr.map(l => {
      const c = normalizeCurrency(l.currency, 'USD');
      const pageAvg = avgs[c] || null;
      const result = evaluateDeal({ price: num(l.price), currency: c, title: l.title, deal, rates, pageAvg });
      return Object.assign({}, l, { currency: c, price: num(l.price), pageAvg: pageAvg == null ? null : round(pageAvg, 2), deal: result });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Saved candidates & CSV                                              */
  /* ------------------------------------------------------------------ */

  const CSV_HEADERS = {
    ko: ['카드명', '플랫폼', '원가', '통화', 'USD 환산', 'KRW 환산', 'JPY 환산', 'TWD 환산', 'HKD 환산', 'VND 환산', '예상 순정산(수수료·배송 후)', 'PSA 10 시세', 'PSA 10 순수익', 'URL', '저장일시'],
    en: ['Card', 'Platform', 'Price', 'Currency', 'USD', 'KRW', 'JPY', 'TWD', 'HKD', 'VND', 'Net Payout (after fee & shipping)', 'PSA 10 Value', 'PSA 10 Profit', 'URL', 'Saved At'],
    ja: ['カード名', 'プラットフォーム', '価格', '通貨', 'USD 換算', 'KRW 換算', 'JPY 換算', 'TWD 換算', 'HKD 換算', 'VND 換算', '受取額（手数料・送料後）', 'PSA 10 相場', 'PSA 10 収益', 'URL', '保存日時'],
    zh: ['卡片名稱', '平台', '原價', '幣別', 'USD 換算', 'KRW 換算', 'JPY 換算', 'TWD 換算', 'HKD 換算', 'VND 換算', '預計淨入帳（扣手續費・運費）', 'PSA 10 市價', 'PSA 10 淨利', 'URL', '儲存時間'],
    vi: ['Tên thẻ', 'Nền tảng', 'Giá', 'Tiền tệ', 'USD', 'KRW', 'JPY', 'TWD', 'HKD', 'VND', 'Thực nhận (sau phí & vận chuyển)', 'Giá PSA 10', 'Lợi nhuận PSA 10', 'URL', 'Thời gian lưu']
  };

  function csvEscape(value) {
    const s = value == null ? '' : String(value);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  /**
   * Build a UTF-8 BOM CSV (Excel on Windows/macOS reads Korean/Japanese/Chinese/Vietnamese correctly).
   * Includes the 6 currency conversion columns in CURRENCIES order.
   */
  function candidatesToCSV(items, lang) {
    const headers = CSV_HEADERS[lang] || CSV_HEADERS.en;
    const lines = [headers.map(csvEscape).join(',')];
    for (const it of (items || [])) {
      const cv = it.converted || {};
      const row = [
        it.title || '',
        it.platformName || it.platform || '',
        csvNumber(it.price, it.currency),
        it.currency || '',
        ...CURRENCIES.map(c => csvNumber(cv[c], c)),
        csvNumber(it.netBeforeGrading != null ? it.netBeforeGrading : it.netPayout, it.currency),
        csvNumber(it.psa10Value, it.currency),
        csvNumber(it.psa10Profit, it.currency),
        it.url || '',
        it.savedAt || ''
      ];
      lines.push(row.map(csvEscape).join(','));
    }
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  /* ------------------------------------------------------------------ */
  /* License (Gumroad) & free-tier limits                                */
  /* ------------------------------------------------------------------ */

  function evaluateLicense(record) {
    if (!record || !record.key) return { pro: false, key: null, checkedAt: null, reason: 'none' };
    const ok = record.verified === true && record.refunded !== true && record.chargebacked !== true;
    return { pro: ok, key: ok ? record.key : null, checkedAt: record.checkedAt || null, reason: ok ? 'ok' : (record.refunded ? 'refunded' : (record.chargebacked ? 'chargebacked' : 'invalid')) };
  }

  /** Parse Gumroad /v2/licenses/verify JSON. Never stores the buyer's email. */
  function parseGumroadResponse(json, key, now) {
    const t = now == null ? Date.now() : now;
    if (!json || json.success !== true) {
      return { key, verified: false, refunded: false, chargebacked: false, error: (json && json.message) || 'invalid', checkedAt: t };
    }
    const p = json.purchase || {};
    const refunded = p.refunded === true;
    const chargebacked = p.chargebacked === true || p.chargebacked === 'true';
    const verified = !refunded && !chargebacked;
    return {
      key,
      verified,
      refunded,
      chargebacked,
      productName: p.product_name || '',
      createdAt: p.created_at || null,
      checkedAt: t,
      error: verified ? null : (refunded ? 'refunded' : 'chargebacked')
    };
  }

  function canSaveCandidate(count, pro, limit) {
    return !!pro || (Number(count) || 0) < (limit == null ? FREE_SAVE_LIMIT : limit);
  }

  function canExportCsv(pro) {
    return !!pro;
  }

  function localDateKey(date) {
    const d = date ? new Date(date) : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  /** Count one free scan for today; Pro is always allowed. */
  function nextDailyScan(daily, today, pro, limit) {
    const max = limit == null ? FREE_DAILY_SCANS : limit;
    const rec = daily && daily.date === today ? { date: today, count: Number(daily.count) || 0 } : { date: today, count: 0 };
    if (pro) return { daily: rec, allowed: true, remaining: Infinity };
    if (rec.count >= max) return { daily: rec, allowed: false, remaining: 0 };
    rec.count += 1;
    return { daily: rec, allowed: true, remaining: Math.max(0, max - rec.count) };
  }

  /* ------------------------------------------------------------------ */

  return {
    VERSION,
    CURRENCIES,
    CURRENCY_META,
    PLATFORMS,
    PLATFORM_IDS,
    FALLBACK_RATES,
    FALLBACK_CAPTURED,
    FREE_SAVE_LIMIT,
    FREE_DAILY_SCANS,
    FX_TTL_MS,
    DEFAULT_SETTINGS,
    CSV_HEADERS,
    createDefaultSettings,
    clone,
    num,
    round,
    clamp,
    parseAmount,
    parseMoney,
    normalizeCurrency,
    formatMoney,
    csvNumber,
    pickRates,
    hasAllRates,
    normalizeRates,
    convert,
    convertAll,
    parseErApi,
    parseCurrencyApi,
    defaultFx,
    fxIsFresh,
    calcFees,
    calcEV,
    extractCardNumber,
    parseCardTitle,
    searchUrls,
    findDealRule,
    evaluateDeal,
    annotateListings,
    csvEscape,
    candidatesToCSV,
    evaluateLicense,
    parseGumroadResponse,
    canSaveCandidate,
    canExportCsv,
    localDateKey,
    nextDailyScan
  };
});
