import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const T = require('../lib/core.js');
const I18N = require('../lib/i18n.js');

// store.js expects the two globals
globalThis.TCGProfit = T;
globalThis.TCGProfitI18N = I18N;
const Store = require('../lib/store.js');

const RATES = { USD: 1, KRW: 1300, JPY: 150, TWD: 32, HKD: 7.8, VND: 25000 };

/* ------------------------------------------------------------------ */
/* Money parsing & formatting                                          */
/* ------------------------------------------------------------------ */

test('parseMoney handles all 6 supported currencies and 3-letter codes', () => {
  assert.deepEqual(T.parseMoney('US $1,234.56'), { amount: 1234.56, currency: 'USD' });
  assert.deepEqual(T.parseMoney('$199.99'), { amount: 199.99, currency: 'USD' });
  assert.deepEqual(T.parseMoney('USD 1,000'), { amount: 1000, currency: 'USD' });
  assert.deepEqual(T.parseMoney('¥12,800'), { amount: 12800, currency: 'JPY' });
  assert.deepEqual(T.parseMoney('12,800円'), { amount: 12800, currency: 'JPY' });
  assert.deepEqual(T.parseMoney('JPY 9,800'), { amount: 9800, currency: 'JPY' });
  assert.deepEqual(T.parseMoney('₩1,200,000'), { amount: 1200000, currency: 'KRW' });
  assert.deepEqual(T.parseMoney('1,200,000원'), { amount: 1200000, currency: 'KRW' });
  assert.deepEqual(T.parseMoney('NT$1,500'), { amount: 1500, currency: 'TWD' });
  assert.deepEqual(T.parseMoney('1,500 TWD'), { amount: 1500, currency: 'TWD' });
  assert.deepEqual(T.parseMoney('HK$ 899'), { amount: 899, currency: 'HKD' });
  assert.deepEqual(T.parseMoney('HKD 2,400'), { amount: 2400, currency: 'HKD' });
  assert.deepEqual(T.parseMoney('1.250.000₫'), { amount: 1250000, currency: 'VND' });
  assert.deepEqual(T.parseMoney('250,000 đ'), { amount: 250000, currency: 'VND' });
  assert.deepEqual(T.parseMoney('260,000 VND'), { amount: 260000, currency: 'VND' });
});

test('parseMoney edge cases', () => {
  assert.equal(T.parseMoney('Free shipping'), null);
  assert.equal(T.parseMoney(''), null);
  assert.equal(T.parseMoney('N/A'), null);
  assert.deepEqual(T.parseMoney(120), { amount: 120, currency: null });
  assert.equal(T.parseMoney(Infinity), null);
  // "US $1,234.56" must not be misread as HKD/TWD just because of the "$"
  assert.equal(T.parseMoney('US $12.00').currency, 'USD');
  assert.equal(T.parseMoney('12,50 €').currency, null);
  assert.equal(T.parseMoney('12,50 €').amount, 12.5);
});

test('parseAmount handles comma / dot thousands and decimals', () => {
  assert.equal(T.parseAmount('1,234'), 1234);
  assert.equal(T.parseAmount('1,234.56'), 1234.56);
  assert.equal(T.parseAmount('12.50'), 12.5);
  assert.equal(T.parseAmount('1.234'), 1234);
  assert.equal(T.parseAmount('1.250.000'), 1250000);
  assert.equal(T.parseAmount('12,50'), 12.5);
  assert.equal(T.parseAmount('0.99'), 0.99);
  assert.equal(T.parseAmount('abc'), null);
});

test('normalizeCurrency maps codes and rejects unknown', () => {
  assert.equal(T.normalizeCurrency('usd'), 'USD');
  assert.equal(T.normalizeCurrency('ntd'), 'TWD');
  assert.equal(T.normalizeCurrency('KRW'), 'KRW');
  assert.equal(T.normalizeCurrency('hkd'), 'HKD');
  assert.equal(T.normalizeCurrency('vnd'), 'VND');
  assert.equal(T.normalizeCurrency('JPY'), 'JPY');
  assert.equal(T.normalizeCurrency('gbp', 'USD'), 'USD');
  assert.equal(T.normalizeCurrency(null, 'KRW'), 'KRW');
});

test('formatMoney formats all 6 currencies (USD 2dp, zero-decimal others, VND suffix)', () => {
  assert.equal(T.formatMoney(1234.5, 'USD'), '$1,234.50');
  assert.equal(T.formatMoney(1234567, 'KRW'), '₩1,234,567');
  assert.equal(T.formatMoney(12800, 'JPY'), '¥12,800');
  assert.equal(T.formatMoney(1500, 'TWD'), 'NT$1,500');
  assert.equal(T.formatMoney(1234, 'HKD'), 'HK$1,234');
  assert.equal(T.formatMoney(1250000, 'VND'), '1,250,000 ₫');
  assert.equal(T.formatMoney(-5, 'USD'), '-$5.00');
  assert.equal(T.formatMoney(-0.001, 'USD'), '$0.00');
  assert.equal(T.formatMoney(null, 'USD'), '—');
  assert.equal(T.formatMoney(12.6, 'KRW'), '₩13');
});

test('csvNumber produces plain numbers per currency decimals', () => {
  assert.equal(T.csvNumber(1234.5, 'USD'), '1234.50');
  assert.equal(T.csvNumber(1234.6, 'KRW'), '1235');
  assert.equal(T.csvNumber(12800.4, 'JPY'), '12800');
  assert.equal(T.csvNumber(1500, 'TWD'), '1500');
  assert.equal(T.csvNumber(899.5, 'HKD'), '900');
  assert.equal(T.csvNumber(1250000, 'VND'), '1250000');
  assert.equal(T.csvNumber(null, 'USD'), '');
});

/* ------------------------------------------------------------------ */
/* FX                                                                  */
/* ------------------------------------------------------------------ */

test('convert works across all 6 currencies (USD base)', () => {
  assert.equal(T.convert(1, 'USD', 'KRW', RATES), 1300);
  assert.equal(T.convert(1300, 'KRW', 'USD', RATES), 1);
  assert.equal(T.convert(1, 'USD', 'JPY', RATES), 150);
  assert.equal(T.convert(1, 'USD', 'TWD', RATES), 32);
  assert.equal(T.convert(1, 'USD', 'HKD', RATES), 7.8);
  assert.equal(T.convert(1, 'USD', 'VND', RATES), 25000);
  assert.ok(Math.abs(T.convert(100, 'JPY', 'KRW', RATES) - (100 / 150 * 1300)) < 1e-9);
  assert.ok(Math.abs(T.convert(3200, 'TWD', 'HKD', RATES) - (3200 / 32 * 7.8)) < 1e-9);
  assert.equal(T.convert(500, 'KRW', 'KRW', RATES), 500);
  assert.equal(T.convert(100, 'USD', 'KRW', null), null);
  assert.equal(T.convert(100, 'USD', 'EUR', RATES), null);
  assert.equal(T.convert('abc', 'USD', 'KRW', RATES), null);
});

test('convertAll returns every currency', () => {
  const all = T.convertAll(100, 'USD', RATES);
  assert.deepEqual(Object.keys(all).sort(), ['HKD', 'JPY', 'KRW', 'TWD', 'USD', 'VND']);
  assert.equal(all.KRW, 130000);
  assert.equal(all.HKD, 780);
  assert.equal(all.VND, 2500000);
  assert.equal(T.convertAll(100, 'USD', null), null);
});

test('parseErApi normalizes the free ExchangeRate-API payload', () => {
  const payload = {
    result: 'success',
    time_last_update_unix: 1797811351,
    rates: { USD: 1, KRW: 1342.236277, JPY: 161.649079, TWD: 33.112752, HKD: 7.835264, VND: 26056.814955, EUR: 0.936 }
  };
  const fx = T.parseErApi(payload);
  assert.equal(fx.source, 'live');
  assert.equal(fx.base, 'USD');
  assert.equal(fx.updatedAt, 1797811351 * 1000);
  assert.deepEqual(Object.keys(fx.rates).sort(), ['HKD', 'JPY', 'KRW', 'TWD', 'USD', 'VND']);
  assert.ok(Math.abs(fx.rates.KRW - 1342.236277) < 1e-6);
  assert.ok(Math.abs(fx.rates.HKD - 7.835264) < 1e-6);
  // Missing one supported currency -> rejected
  const missing = JSON.parse(JSON.stringify(payload));
  delete missing.rates.TWD;
  assert.equal(T.parseErApi(missing), null);
  assert.equal(T.parseErApi({ result: 'error' }), null);
  assert.equal(T.parseErApi(null), null);
});

test('parseCurrencyApi normalizes the fallback currency-api payload', () => {
  const payload = { date: '2026-12-21', usd: { usd: 1, krw: 1335.57, jpy: 161.73, twd: 33.04, hkd: 7.78, vnd: 26102.5, eur: 0.9 } };
  const fx = T.parseCurrencyApi(payload);
  assert.equal(fx.source, 'live');
  assert.equal(fx.rates.KRW, 1335.57);
  assert.equal(fx.rates.HKD, 7.78);
  assert.equal(fx.updatedAt, Date.parse('2026-12-21T00:00:00Z'));
  assert.equal(T.parseCurrencyApi({ usd: { krw: 1300 } }), null);
  assert.equal(T.parseCurrencyApi(null), null);
});

test('defaultFx and fxIsFresh use the 12h cache window', () => {
  const fb = T.defaultFx();
  assert.equal(fb.source, 'fallback');
  assert.equal(fb.updatedAt, null);
  assert.ok(T.hasAllRates(fb.rates));
  assert.equal(fb.rates.USD, 1);
  assert.equal(T.fxIsFresh(fb, Date.now()), false);
  const now = 1_800_000_000_000;
  const live = { updatedAt: now - 1000, rates: RATES };
  assert.equal(T.fxIsFresh(live, now, 5000), true);
  assert.equal(T.fxIsFresh(live, now, 500), false);
  assert.equal(T.fxIsFresh({ updatedAt: now + 100000, rates: RATES }, now), false);
});

/* ------------------------------------------------------------------ */
/* Fees / net payout / EV                                              */
/* ------------------------------------------------------------------ */

test('calcFees deducts platform fee, shipping and USD grading fee', () => {
  const usd = T.calcFees({ price: 100, feePct: 13.25, shipping: 10, gradingFeeUsd: 25, currency: 'USD', rates: RATES });
  assert.equal(usd.feeAmount, 13.25);
  assert.equal(usd.gradingFee, 25);
  assert.equal(usd.netBeforeGrading, 76.75);
  assert.equal(usd.netAfterGrading, 51.75);

  const krw = T.calcFees({ price: 150000, feePct: 3.5, shipping: 5000, gradingFeeUsd: 25, currency: 'KRW', rates: RATES });
  assert.equal(krw.feeAmount, 5250);
  assert.equal(krw.gradingFee, 32500);
  assert.equal(krw.netBeforeGrading, 139750); // 150000 - 5250 - 5000
  assert.equal(krw.netAfterGrading, 107250); // - 25 USD (32500 KRW)

  // Platform presets: eBay 13.25, Mercari 10, SNKRDUNK 9, Bunjang 3.5
  assert.equal(T.PLATFORMS.ebay.feePct, 13.25);
  assert.equal(T.PLATFORMS.mercari.feePct, 10);
  assert.equal(T.PLATFORMS.mercari_jp.feePct, 10);
  assert.equal(T.PLATFORMS.snkrdunk.feePct, 9);
  assert.equal(T.PLATFORMS.bunjang.feePct, 3.5);
  assert.equal(T.PLATFORMS.manual.feePct, 0);
});

test('calcFees clamps weird inputs', () => {
  const r = T.calcFees({ price: -50, feePct: 150, shipping: -3, gradingFeeUsd: 0, currency: 'USD', rates: RATES });
  assert.equal(r.price, 0);
  assert.equal(r.feePct, 100);
  assert.equal(r.shipping, 0);
  assert.equal(r.netBeforeGrading, 0);
  assert.equal(r.netAfterGrading, 0);
});

test('calcEV PSA 10 profit, ROI, EV and break-even (USD)', () => {
  const ev = T.calcEV({ price: 100, psa10Value: 300, feePct: 13.25, shipping: 10, gradingFeeUsd: 25, currency: 'USD', rates: RATES, prob10: 60 });
  assert.equal(ev.psa10Net, 260.25);
  assert.equal(ev.psa9Net, 86.75);
  assert.equal(ev.gradingFee, 25);
  assert.equal(ev.psa10Profit, 125.25); // 260.25 - 100 - 25 - 10
  assert.equal(ev.psa10RoiPct, 100.2); // 125.25 / 125
  assert.equal(ev.ev, 55.85); // 0.6*260.25 + 0.4*86.75 - 135
  assert.equal(ev.evRoiPct, 44.68);
  assert.equal(ev.breakevenProb, 0.2781);
  assert.equal(ev.breakevenPsa10Value, 155.62);

  const p0 = T.calcEV({ price: 100, psa10Value: 300, feePct: 13.25, shipping: 10, gradingFeeUsd: 25, currency: 'USD', rates: RATES, prob10: 0 });
  assert.equal(p0.ev, -48.25); // 86.75 - 100 - 25 - 10
  const p100 = T.calcEV({ price: 100, psa10Value: 300, feePct: 13.25, shipping: 10, gradingFeeUsd: 25, currency: 'USD', rates: RATES, prob10: 100 });
  assert.equal(p100.ev, 125.25);
  const frac = T.calcEV({ price: 100, psa10Value: 300, feePct: 13.25, shipping: 10, gradingFeeUsd: 25, currency: 'USD', rates: RATES, prob10: 0.6 });
  assert.equal(frac.ev, ev.ev); // accepts 0..1 and 0..100
});

test('calcEV works in KRW with USD grading fee converted', () => {
  const ev = T.calcEV({ price: 150000, psa10Value: 450000, feePct: 3.5, shipping: 5000, gradingFeeUsd: 25, currency: 'KRW', rates: RATES, prob10: 60 });
  assert.equal(ev.gradingFee, 32500);
  assert.equal(ev.psa10Net, 434250);
  assert.equal(ev.psa10Profit, 246750); // 434250 - 150000 - 32500 - 5000
  assert.equal(ev.psa10RoiPct, 135.21);
  assert.equal(ev.ev, 130950); // .6*434250 + .4*144750 - 182500 - 5000
  assert.equal(ev.breakevenPsa10Value, 194300.52); // 187500 / 0.965
});

test('calcEV returns null when rates cannot convert grading fee', () => {
  assert.equal(T.calcEV({ price: 100, psa10Value: 300, currency: 'KRW', gradingFeeUsd: 25, rates: null }), null);
  const zero = T.calcEV({ price: 100, psa10Value: 300, currency: 'USD', gradingFeeUsd: 0, rates: null });
  assert.equal(zero.gradingFee, 0);
  assert.equal(zero.psa10Profit, 200); // 300 net - 100 price, no fee/shipping/grading
});

/* ------------------------------------------------------------------ */
/* Title parsing & cross-platform search                               */
/* ------------------------------------------------------------------ */

test('parseCardTitle extracts card number and strips grading noise', () => {
  const a = T.parseCardTitle('[PSA 10] Charizard ex Special Illustration Rare 151/165 sv2a Japanese Gem Mint');
  assert.equal(a.cardNumber, '151/165');
  assert.match(a.keyword, /Charizard/);
  assert.match(a.keyword, /151\/165/);
  assert.match(a.keyword, /sv2a/);
  assert.doesNotMatch(a.keyword, /\bpsa\b|\bgem\b|\bmint\b|\bjapanese\b/i);

  const b = T.parseCardTitle('로켓단의 초련 ex SAR 098/071 SV2a 포켓몬 카드');
  assert.equal(b.cardNumber, '098/071');
  assert.match(b.keyword, /098\/071/);

  const c = T.parseCardTitle('One Piece OP05-119 Monkey D. Luffy Manga Rare PSA 9');
  assert.equal(c.cardNumber, 'OP05-119');
  assert.doesNotMatch(c.keyword, /\bpsa\b/i);
  assert.match(c.keyword, /Luffy/);

  const d = T.parseCardTitle('Pikachu 227/S-P Promo Japanese NM');
  assert.equal(d.cardNumber, '227/S-P');
  assert.match(d.keyword, /Pikachu/);

  const e = T.parseCardTitle('Charizard VMAX 188/185 | eBay');
  assert.equal(e.cardNumber, '188/185');
  assert.ok(!e.keyword.includes('|'));

  const f = T.parseCardTitle('');
  assert.equal(f.keyword, '');
  assert.equal(f.cardNumber, null);
});

test('searchUrls builds one-click URLs for eBay, SNKRDUNK, Mercari JP and Bunjang', () => {
  const urls = T.searchUrls('Charizard ex 151/165');
  const q = 'Charizard%20ex%20151%2F165';
  assert.equal(urls.ebay, 'https://www.ebay.com/sch/i.html?_nkw=' + q);
  assert.equal(urls.snkrdunk, 'https://snkrdunk.com/search?keywords=' + q);
  assert.equal(urls.mercariJp, 'https://jp.mercari.com/search?keyword=' + q);
  assert.equal(urls.bunjang, 'https://www.bunjang.co.kr/search/products?q=' + q);
});

/* ------------------------------------------------------------------ */
/* DEAL rules                                                          */
/* ------------------------------------------------------------------ */

const DEAL = {
  enabled: true,
  currency: 'USD',
  maxPrice: 100,
  discountPct: 20,
  keywords: [
    { keyword: 'Charizard', currency: 'KRW', maxPrice: 150000, discountPct: null },
    { keyword: 'Charizard ex', currency: 'USD', maxPrice: 80, discountPct: null }
  ]
};

test('findDealRule prefers the longest matching keyword, else default', () => {
  const r1 = T.findDealRule('Charizard ex 151/165', DEAL);
  assert.equal(r1.keyword, 'Charizard ex');
  assert.equal(r1.maxPrice, 80);
  assert.equal(r1.currency, 'USD');
  assert.equal(r1.discountPct, 20); // falls back to default discount
  const r2 = T.findDealRule('Charizard Base Set', DEAL);
  assert.equal(r2.keyword, 'Charizard');
  assert.equal(r2.maxPrice, 150000);
  assert.equal(r2.currency, 'KRW');
  const r3 = T.findDealRule('Pikachu VMAX', DEAL);
  assert.equal(r3.matched, false);
  assert.equal(r3.maxPrice, 100);
  assert.equal(r3.currency, 'USD');
});

test('evaluateDeal flags target-price and discount deals', () => {
  // 90 USD vs target 80 -> no target hit; avg 150 -> 40% off -> discount DEAL
  const d1 = T.evaluateDeal({ price: 90, currency: 'USD', title: 'Charizard ex 151/165', deal: DEAL, rates: RATES, pageAvg: 150 });
  assert.equal(d1.isDeal, true);
  assert.deepEqual(d1.reasons, ['discount']);
  assert.equal(d1.discountPct, 40);

  // 90,000 KRW <= 150,000 KRW target + 25% below avg -> both
  const d2 = T.evaluateDeal({ price: 90000, currency: 'KRW', title: 'Charizard Base', deal: DEAL, rates: RATES, pageAvg: 120000 });
  assert.equal(d2.isDeal, true);
  assert.deepEqual(d2.reasons, ['target', 'discount']);
  assert.equal(d2.discountPct, 25);

  // default target 100 USD: 50 USD = 65,000 KRW also hits
  const d3 = T.evaluateDeal({ price: 65000, currency: 'KRW', title: 'Pikachu', deal: DEAL, rates: RATES, pageAvg: null });
  assert.equal(d3.isDeal, true);
  assert.deepEqual(d3.reasons, ['target']);

  // boundary: discount exactly 20% counts
  const d4 = T.evaluateDeal({ price: 120, currency: 'USD', title: 'Pikachu', deal: DEAL, rates: RATES, pageAvg: 150 });
  assert.deepEqual(d4.reasons, ['discount']);
  assert.equal(d4.discountPct, 20);

  // 130 vs avg 150 = 13.3% and above 100 target -> no deal
  const d5 = T.evaluateDeal({ price: 130, currency: 'USD', title: 'Pikachu', deal: DEAL, rates: RATES, pageAvg: 150 });
  assert.equal(d5.isDeal, false);
  assert.deepEqual(d5.reasons, []);

  // discount rule only applies when pageAvg has >= 2 listings (passed as null)
  const d6 = T.evaluateDeal({ price: 50, currency: 'USD', title: 'Pikachu', deal: Object.assign({}, DEAL, { maxPrice: 0 }), rates: RATES, pageAvg: null });
  assert.equal(d6.isDeal, false);

  // disabled or invalid price
  assert.equal(T.evaluateDeal({ price: 50, currency: 'USD', title: 'Pikachu', deal: Object.assign({}, DEAL, { enabled: false }), rates: RATES, pageAvg: 100 }).isDeal, false);
  assert.equal(T.evaluateDeal({ price: 0, currency: 'USD', title: 'Pikachu', deal: DEAL, rates: RATES, pageAvg: 100 }).isDeal, false);
});

test('annotateListings computes same-currency page averages and marks listings', () => {
  const listings = [
    { title: 'Charizard ex A', price: 180, currency: 'USD', url: 'u1' },
    { title: 'Charizard ex B', price: 210, currency: 'USD', url: 'u2' },
    { title: 'Charizard ex C', price: 240, currency: 'USD', url: 'u3' },
    { title: 'Charizard ex D', price: 260, currency: 'USD', url: 'u4' },
    { title: 'Charizard ex E', price: 190, currency: 'USD', url: 'u5' },
    { title: 'Charizard ex F', price: 175, currency: 'USD', url: 'u6' },
    { title: 'Charizard ex DEAL', price: 140, currency: 'USD', url: 'u7' },
    { title: 'Charizard ex Pricey', price: 255, currency: 'USD', url: 'u8' },
    { title: 'Charizard ex KRW', price: 90000, currency: 'KRW', url: 'u9' }
  ];
  const out = T.annotateListings(listings, DEAL, RATES);
  assert.equal(out.length, 9);
  const deal = out.find(x => x.url === 'u7');
  assert.equal(deal.deal.isDeal, true);
  // avg including u7: (180+210+240+260+190+175+140+255)/8 = 206.25 -> 140 is 32.1% below avg AND <= 80? no (keyword max 80). discount only.
  assert.ok(deal.deal.reasons.includes('discount'));
  assert.equal(Math.round(deal.deal.discountPct), 32);
  assert.equal(deal.pageAvg, 206.25);

  const pricey = out.find(x => x.url === 'u8');
  assert.equal(pricey.deal.isDeal, false);

  // single KRW listing: no same-currency average -> no discount rule, but keyword target 150,000 KRW hits
  const krw = out.find(x => x.url === 'u9');
  assert.equal(krw.pageAvg, null);
  assert.deepEqual(krw.deal.reasons, ['target']);

  // disabled config leaves everything unflagged
  const off = T.annotateListings(listings, Object.assign({}, DEAL, { enabled: false }), RATES);
  assert.equal(off.every(x => !x.deal.isDeal), true);
});

/* ------------------------------------------------------------------ */
/* CSV                                                                 */
/* ------------------------------------------------------------------ */

const SAMPLE = [{
  id: 'c1',
  title: 'Charizard "ex", 151/165\nGem Mint',
  platform: 'ebay',
  platformName: 'eBay',
  url: 'https://www.ebay.com/itm/123456789012',
  price: 100,
  currency: 'USD',
  converted: { USD: 100, KRW: 134224, JPY: 16165, TWD: 3311, HKD: 784, VND: 2605682 },
  netBeforeGrading: 76.75,
  netAfterGrading: 51.75,
  psa10Value: 300,
  psa10Profit: 125.25,
  savedAt: '2026-12-21T10:00:00.000Z'
}];

test('candidatesToCSV emits UTF-8 BOM, CRLF, localized 15-column headers and 6 currency columns', () => {
  for (const lang of I18N.LANGS) {
    const csv = T.candidatesToCSV(SAMPLE, lang);
    assert.equal(csv.charCodeAt(0), 0xFEFF, 'BOM present for ' + lang);
    assert.equal(T.CSV_HEADERS[lang].length, 15);
    assert.ok(csv.includes('\r\n'), 'CRLF line endings');
    const headers = T.CSV_HEADERS[lang].join(',');
    assert.ok(csv.startsWith('\uFEFF' + headers), 'localized header for ' + lang);
    for (const code of T.CURRENCIES) {
      assert.ok(T.CSV_HEADERS[lang].some(h => h === code || h.startsWith(code + ' ')), 'header for ' + code + ' in ' + lang);
    }
  }
  assert.equal(T.CSV_HEADERS.en[0], 'Card');
  assert.equal(T.CSV_HEADERS.ko[0], '카드명');
  assert.equal(T.CSV_HEADERS.ja[0], 'カード名');
  assert.equal(T.CSV_HEADERS.zh[0], '卡片名稱');
  assert.equal(T.CSV_HEADERS.vi[0], 'Tên thẻ');
  // Chinese header uses Traditional forms (zh-TW / zh-HK)
  assert.ok(T.CSV_HEADERS.zh.includes('幣別'));
  assert.ok(T.CSV_HEADERS.zh.some(h => h.includes('淨入帳')));
});

test('candidatesToCSV escapes quotes, commas and newlines', () => {
  const csv = T.candidatesToCSV(SAMPLE, 'en');
  assert.ok(csv.includes('"Charizard ""ex"", 151/165\nGem Mint"'));
  assert.ok(csv.includes('eBay,100.00,USD,100.00,134224,16165,3311,784,2605682,76.75,300.00,125.25'));
  assert.ok(csv.includes('https://www.ebay.com/itm/123456789012'));
  // Two rows: header + 1 data line
  const body = csv.slice(1).split('\r\n').filter(Boolean);
  assert.equal(body.length, 2);
  // No data -> header only
  const empty = T.candidatesToCSV([], 'ko');
  assert.equal(empty.slice(1).split('\r\n').filter(Boolean).length, 1);
});

test('csvEscape quotes only when needed', () => {
  assert.equal(T.csvEscape('plain'), 'plain');
  assert.equal(T.csvEscape('a,b'), '"a,b"');
  assert.equal(T.csvEscape('He said "hi"'), '"He said ""hi"""');
  assert.equal(T.csvEscape(null), '');
});

/* ------------------------------------------------------------------ */
/* License, limits                                                     */
/* ------------------------------------------------------------------ */

test('Gumroad response parsing and license evaluation', () => {
  const ok = T.parseGumroadResponse({ success: true, purchase: { refunded: false, chargebacked: false, product_name: 'TCG Profit Scanner Pro', email: 'buyer@example.com' } }, 'KEY-12345678', 1000);
  assert.equal(ok.verified, true);
  assert.equal(ok.refunded, false);
  assert.equal(ok.email, undefined, 'never stores buyer email');
  assert.equal(ok.checkedAt, 1000);
  assert.equal(T.evaluateLicense(ok).pro, true);

  const refunded = T.parseGumroadResponse({ success: true, purchase: { refunded: true, chargebacked: false } }, 'KEY', 2000);
  assert.equal(refunded.verified, false);
  assert.equal(refunded.error, 'refunded');
  assert.equal(T.evaluateLicense(refunded).pro, false);

  const chargeback = T.parseGumroadResponse({ success: true, purchase: { refunded: false, chargebacked: true } }, 'KEY', 2000);
  assert.equal(chargeback.verified, false);
  assert.equal(T.evaluateLicense(chargeback).pro, false);

  const invalid = T.parseGumroadResponse({ success: false, message: 'The license key does not exist.' }, 'BAD', 3000);
  assert.equal(invalid.verified, false);
  assert.equal(invalid.error, 'The license key does not exist.');
  assert.equal(T.evaluateLicense(invalid).pro, false);
  assert.equal(T.evaluateLicense(null).pro, false);
  assert.equal(T.evaluateLicense({}).pro, false);
  assert.equal(T.evaluateLicense({ key: 'x', verified: true, refunded: true }).pro, false);
});

test('free-tier limits: 5 saved candidates, daily scans, CSV is Pro only', () => {
  assert.equal(T.FREE_SAVE_LIMIT, 5);
  assert.equal(T.canSaveCandidate(4, false), true);
  assert.equal(T.canSaveCandidate(5, false), false);
  assert.equal(T.canSaveCandidate(500, true), true);
  assert.equal(T.canExportCsv(false), false);
  assert.equal(T.canExportCsv(true), true);

  const today = '2026-12-21';
  let daily = null;
  let last = null;
  for (let i = 1; i <= 20; i++) {
    last = T.nextDailyScan(daily, today, false);
    assert.equal(last.allowed, true);
    assert.equal(last.daily.count, i);
    assert.equal(last.remaining, 20 - i);
    daily = last.daily;
  }
  const blocked = T.nextDailyScan(daily, today, false);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.equal(blocked.daily.count, 20);
  // Next day resets
  const nextDay = T.nextDailyScan(blocked.daily, '2026-12-22', false);
  assert.equal(nextDay.allowed, true);
  assert.equal(nextDay.daily.count, 1);
  // Pro is unlimited
  const pro = T.nextDailyScan(blocked.daily, today, true);
  assert.equal(pro.allowed, true);
  assert.equal(pro.remaining, Infinity);
});

test('localDateKey formats local YYYY-MM-DD', () => {
  assert.equal(T.localDateKey(new Date(2026, 11, 21, 23, 30)), '2026-12-21');
  assert.equal(T.localDateKey(new Date(2026, 0, 5, 0, 1)), '2026-01-05');
});

/* ------------------------------------------------------------------ */
/* Settings merge                                                      */
/* ------------------------------------------------------------------ */

test('Store.mergeSettings fills defaults and sanitizes stored settings', () => {
  const d = Store.mergeSettings(null);
  assert.equal(d.lang, 'ko');
  assert.equal(d.gradingFeeUsd, 25);
  assert.equal(d.fees.ebay, 13.25);
  assert.equal(d.deal.discountPct, 20);
  assert.deepEqual(d.deal.keywords, []);

  const m = Store.mergeSettings({
    lang: 'zh-Hant-TW', currency: 'XYZ', fees: { ebay: 150, bunjang: -2 }, gradingFeeUsd: 30,
    deal: { enabled: false, currency: 'ntd', maxPrice: 50000, discountPct: 15, keywords: [{ keyword: ' Charizard ', currency: 'krw', maxPrice: 120000 }, { keyword: '' }] }
  });
  assert.equal(m.lang, 'ko'); // invalid lang -> default
  assert.equal(m.currency, 'USD');
  assert.equal(m.fees.ebay, 100); // clamped
  assert.equal(m.fees.bunjang, 0);
  assert.equal(m.fees.snkrdunk, 9); // default kept
  assert.equal(m.gradingFeeUsd, 30);
  assert.equal(m.deal.enabled, false);
  assert.equal(m.deal.currency, 'TWD');
  assert.equal(m.deal.maxPrice, 50000);
  assert.equal(m.deal.discountPct, 15);
  assert.equal(m.deal.keywords[0].keyword, 'Charizard');
  assert.equal(m.deal.keywords[0].currency, 'KRW');
  assert.equal(m.deal.keywords[0].discountPct, null);
});

/* ------------------------------------------------------------------ */
/* i18n — 5 languages complete                                         */
/* ------------------------------------------------------------------ */

test('i18n: all 5 languages (ko, en, ja, zh, vi) have the exact same non-empty keys', () => {
  assert.deepEqual(I18N.LANGS, ['ko', 'en', 'ja', 'zh', 'vi']);
  const base = Object.keys(I18N.STRINGS.en).sort();
  assert.ok(base.length > 110, 'expected a complete dictionary, got ' + base.length);
  for (const lang of I18N.LANGS) {
    const keys = Object.keys(I18N.STRINGS[lang]).sort();
    assert.deepEqual(keys, base, 'key mismatch in ' + lang);
    for (const k of base) {
      assert.equal(typeof I18N.STRINGS[lang][k], 'string', lang + '.' + k + ' type');
      assert.ok(I18N.STRINGS[lang][k].trim().length > 0, lang + '.' + k + ' is empty');
    }
  }
  // Traditional Chinese + Vietnamese sanity (not Simplified / not English copy)
  assert.match(I18N.STRINGS.zh.tabCalculator, /計算機/);
  assert.match(I18N.STRINGS.zh.converted, /匯率/);
  assert.match(I18N.STRINGS.vi.converted, /tỷ giá/i);
  assert.match(I18N.STRINGS.vi.tabDeals, /Giá mục tiêu/i);
  assert.equal(I18N.t('zh-Hant-TW', 'tabPro'), 'Pro');
  assert.equal(I18N.normalizeLang('zh-HK'), 'zh');
  assert.equal(I18N.normalizeLang('vi-VN'), 'vi');
  assert.equal(I18N.normalizeLang('fr'), 'en');
});

test('i18n: interpolation and fallbacks', () => {
  assert.equal(I18N.t('ko', 'dealsFound', { n: 3 }), '이 페이지 DEAL 3건');
  assert.equal(I18N.t('en', 'savedCount', { n: 2, max: 5 }), 'Saved 2/5');
  assert.equal(I18N.t('ja', 'dealReasonDiscount', { p: 28 }), '平均より -28%');
  assert.equal(I18N.t('zh', 'dealReasonDiscount', { p: 28 }), '較均價低 28%');
  assert.equal(I18N.t('vi', 'dealReasonDiscount', { p: 28 }), 'Thấp hơn TB 28%');
  assert.equal(I18N.t('ko', 'noSuchKey'), 'noSuchKey');
  assert.equal(I18N.t('en', 'brand'), 'TCG Profit Scanner');
  assert.equal(I18N.t('en', 'platformBunjang'), 'Bunjang (KO)');
  assert.equal(I18N.t('en', 'platformSnkrdunk'), 'SNKRDUNK (JA)');
  assert.equal(I18N.t('en', 'platformMercariJp'), 'Mercari JP (JA)');
  assert.equal(I18N.t('en', 'platformEbay'), 'eBay (EN)');
});

test('i18n: every key referenced by the popup, content script and widget exists in all languages', () => {
  const files = ['content.js', 'popup/popup.js', 'popup/popup.html'];
  const found = new Set();
  for (const f of files) {
    const src = readFileSync(path.join(rootDir, f), 'utf8');
    for (const m of src.matchAll(/\btr\('([A-Za-z0-9_]+)'/g)) found.add(m[1]);
    for (const m of src.matchAll(/data-i18n(?:-ph)?="([A-Za-z0-9_]+)"/g)) found.add(m[1]);
  }
  // platform i18n keys are mapped dynamically in PLAT_KEY
  for (const k of ['platEbay', 'platMercari', 'platMercariJp', 'platSnkrdunk', 'platBunjang', 'platManual', 'fxLive', 'fxCache', 'fxFallback']) found.add(k);
  assert.ok(found.size > 80, 'expected many referenced keys, got ' + found.size);
  for (const key of found) {
    for (const lang of I18N.LANGS) {
      assert.ok(typeof I18N.STRINGS[lang][key] === 'string' && I18N.STRINGS[lang][key].length > 0, `missing ${lang}.${key}`);
    }
  }
});

test('currency set is exactly USD, KRW, JPY, TWD, HKD, VND', () => {
  assert.deepEqual(T.CURRENCIES, ['USD', 'KRW', 'JPY', 'TWD', 'HKD', 'VND']);
  assert.deepEqual(Object.keys(T.FALLBACK_RATES).sort(), ['HKD', 'JPY', 'KRW', 'TWD', 'USD', 'VND']);
});
