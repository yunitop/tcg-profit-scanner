/**
 * End-to-end verification of the real Chrome extension (Manifest V3) in Chromium with --load-extension.
 *
 * - Serves local realistic fixtures for eBay, Mercari (US/JP), SNKRDUNK and Bunjang
 * - Mocks the FX API and Gumroad license API
 * - Verifies widget rendering, fees/FX/EV numbers, DEAL badges, buy-candidate saving, Pro activation,
 *   CSV export (UTF-8 BOM), cross-platform search tabs, 5-language UI and offline FX fallback
 * - Captures screenshots into /workspace/downloads and asserts zero console errors
 *
 * Run:  node tests/e2e.mjs            (needs Playwright Chromium; see README)
 */
import assert from 'node:assert/strict';
let pw;
try { pw = await import('playwright-core'); }
catch (e) { pw = await import(process.env.PLAYWRIGHT_CORE_PATH || '/workspace/.tools/pw/node_modules/playwright-core/index.mjs'); }
const { chromium } = pw;
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WORKSPACE = path.resolve(ROOT, '..');
const DOWNLOADS = path.join(WORKSPACE, 'downloads');
const CHROME = process.env.CHROME_PATH || path.join(WORKSPACE, '.tools/chrome/chrome-linux64/chrome');
const SYSROOT_LIB = path.join(WORKSPACE, '.tools/sysroot/usr/lib/x86_64-linux-gnu');
fs.mkdirSync(DOWNLOADS, { recursive: true });

const fixture = (name) => fs.readFileSync(path.join(ROOT, 'fixtures', name), 'utf8');

const FX_MOCK = {
  result: 'success',
  time_last_update_unix: 1797811351, // 2026-12-21
  rates: { USD: 1, KRW: 1450, JPY: 155, TWD: 32.5, HKD: 7.8, VND: 26000, EUR: 0.93 }
};

const results = [];
function pass(name, extra) {
  results.push({ name, ok: true });
  console.log('  ✓ ' + name + (extra ? ' — ' + extra : ''));
}
async function step(name, fn) {
  console.log('\n▶ ' + name);
  await fn();
  pass(name);
}

function attachErrors(page, label, errors) {
  page.on('console', msg => { if (msg.type() === 'error') errors.push(`[${label}] console.error: ${msg.text()}`); });
  page.on('pageerror', err => errors.push(`[${label}] pageerror: ${err.message}`));
}

async function shadowText(page, sel) {
  return page.evaluate((s) => {
    const host = document.getElementById('tcgps-root');
    const sr = host && host.shadowRoot;
    const el = sr && sr.querySelector(s);
    return el ? el.textContent : null;
  }, sel);
}

async function waitShadowText(page, sel, includes, timeout = 15000) {
  await page.waitForFunction(({ s, inc }) => {
    const host = document.getElementById('tcgps-root');
    const sr = host && host.shadowRoot;
    const el = sr && sr.querySelector(s);
    return !!el && el.textContent.includes(inc);
  }, { s: sel, inc: includes }, { timeout });
}

async function widgetState(page) {
  return page.evaluate(() => {
    const host = document.getElementById('tcgps-root');
    const sr = host && host.shadowRoot;
    if (!sr) return null;
    const q = (s) => sr.querySelector(s);
    const txt = (s) => { const el = q(s); return el ? el.textContent : null; };
    const val = (s) => { const el = q(s); return el ? el.value : null; };
    const fx = {};
    sr.querySelectorAll('[data-fx]').forEach(c => { fx[c.getAttribute('data-fx')] = c.querySelector('b').textContent; });
    return {
      title: txt('#w-title'),
      sub: txt('#w-sub'),
      priceValue: val('#w-price'),
      currency: val('#w-currency'),
      platform: val('#w-platform'),
      fee: val('#w-fee'),
      ship: val('#w-ship'),
      grade: val('#w-grade'),
      psa10Value: val('#w-psa10'),
      mult: val('#w-mult'),
      prob: val('#w-prob'),
      keyword: val('#w-keyword'),
      net: txt('#w-net'),
      netAfter: txt('#w-netafter'),
      psa10net: txt('#w-psa10net'),
      psa10profit: txt('#w-psa10profit'),
      ev: txt('#w-ev'),
      evroi: txt('#w-evroi'),
      breakeven: txt('#w-breakeven'),
      breakevenval: txt('#w-breakevenval'),
      fx,
      fxSrc: txt('#w-fx-src'),
      fxTime: txt('#w-fx-time'),
      locked: q('#w-ev-block') ? q('#w-ev-block').classList.contains('locked') : null,
      probDisabled: q('#w-prob') ? q('#w-prob').disabled : null,
      plan: txt('.foot .pill'),
      daily: txt('#w-daily'),
      saveCount: txt('#w-save-count'),
      deals: txt('#w-deals'),
      scanned: txt('#w-scanned'),
      dealEmpty: txt('#w-deal-empty'),
      dealItems: sr.querySelectorAll('.deal-item').length,
      cmp: Array.from(sr.querySelectorAll('[data-cmp]')).map(b => b.textContent.replace(/\s+/g, ' ').trim()),
      allText: sr.textContent
    };
  });
}

async function badgeInfo(page) {
  return page.evaluate(() => {
    return Array.from(document.querySelectorAll('.tcgps-deal-badge-host')).map(h => {
      const b = h.shadowRoot && h.shadowRoot.querySelector('.badge');
      const card = h.closest('li') || h.parentElement;
      const titleEl = card && card.querySelector('.s-item__title, .product-title');
      const priceEl = card && card.querySelector('.s-item__price, .price');
      return {
        badge: b ? b.textContent : null,
        tooltip: b ? b.title : null,
        title: titleEl ? titleEl.textContent.replace(/\s+/g, ' ').trim() : null,
        price: priceEl ? priceEl.textContent.replace(/\s+/g, ' ').trim() : null
      };
    });
  });
}

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tcgps-e2e-'));
const consoleErrors = [];

const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: CHROME,
  headless: true,
  env: { ...process.env, LD_LIBRARY_PATH: SYSROOT_LIB },
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    `--disable-extensions-except=${ROOT}`,
    `--load-extension=${ROOT}`,
    '--window-size=1280,800'
  ],
  viewport: { width: 1280, height: 800 },
  acceptDownloads: true
});

let popup = null;
try {
  /* ------------------------------------------------------------------ */
  /* Routing: fixtures + mocked APIs                                     */
  /* ------------------------------------------------------------------ */
  const html = (route, name) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fixture(name) });
  await context.route('https://open.er-api.com/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FX_MOCK) }));
  await context.route('https://cdn.jsdelivr.net/**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ date: '2026-12-21', usd: { usd: 1, krw: 1450, jpy: 155, twd: 32.5, hkd: 7.8, vnd: 26000 } })
  }));
  const gumroadCalls = [];
  await context.route('https://api.gumroad.com/**', route => {
    const req = route.request();
    const params = new URLSearchParams(req.postData() || '');
    gumroadCalls.push({ url: req.url(), key: params.get('license_key'), permalink: params.get('product_permalink'), productId: params.get('product_id'), increment: params.get('increment_uses_count') });
    if (params.get('license_key') === 'TEST-PRO-KEY-0001') {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ success: true, purchase: { refunded: false, chargebacked: false, product_name: 'TCG Profit Scanner Pro', email: 'buyer@example.com', created_at: '2026-12-21T00:00:00Z' } })
      });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'The license key does not exist.' }) });
  });

  await context.route('https://www.ebay.com/itm/**', route => html(route, 'ebay-product.html'));
  await context.route('https://www.ebay.com/sch/**', route => html(route, 'ebay-search.html'));
  await context.route('https://www.bunjang.co.kr/products/**', route => html(route, 'bunjang-product.html'));
  await context.route('https://www.bunjang.co.kr/search/**', route => html(route, 'bunjang-search.html'));
  await context.route('https://jp.mercari.com/item/**', route => html(route, 'mercari-jp-product.html'));
  await context.route('https://www.mercari.com/us/item/**', route => html(route, 'mercari-us-product.html'));
  await context.route('https://snkrdunk.com/products/**', route => html(route, 'snkrdunk-product.html'));
  for (const u of ['https://full-art-hunter.vercel.app/**', 'https://tcg-set-roi.vercel.app/**', 'https://tcg-profit-calc.vercel.app/**']) {
    await context.route(u, route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><title>web app</title></head><body>web app</body></html>' }));
  }

  /* ------------------------------------------------------------------ */
  /* Extension load                                                      */
  /* ------------------------------------------------------------------ */
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = new URL(sw.url()).host;
  sw.on('console', m => { if (m.type() === 'error') consoleErrors.push(`[sw] console.error: ${m.text()}`); });
  console.log('Extension ID:', extId);

  // Tabs created via chrome.tabs.create from the service worker bypass Playwright routing and would hit the
  // real internet. Record the requested URLs instead of opening them, then assert them exactly.
  await sw.evaluate(() => {
    self.__tcgpsOpened = [];
    chrome.tabs.create = function (props) {
      self.__tcgpsOpened.push(props && props.url);
      return Promise.resolve({ id: 9000 + self.__tcgpsOpened.length });
    };
  });
  const waitOpened = async (n) => {
    for (let i = 0; i < 60; i++) {
      const arr = await sw.evaluate(() => self.__tcgpsOpened || []);
      if (arr.length >= n) return arr;
      await new Promise(r => setTimeout(r, 100));
    }
    throw new Error('timed out waiting for ' + n + ' opened tab(s)');
  }; 

  const firstPage = context.pages()[0];
  attachErrors(firstPage, 'ebay-product', consoleErrors);
  context.on('page', p => {
    // attach error listeners to tabs opened by the extension (compare/links)
    p.on('pageerror', e => consoleErrors.push(`[new-tab] pageerror: ${e.message}`));
    p.on('console', m => { if (m.type() === 'error') consoleErrors.push(`[new-tab] console.error: ${m.text()}`); });
  });

  const extGet = async (keys) => {
    if (popup && !popup.isClosed()) return popup.evaluate(async (ks) => await chrome.storage.local.get(ks), keys);
    return sw.evaluate(async (ks) => await chrome.storage.local.get(ks), keys);
  };
  const extSet = async (obj) => {
    if (popup && !popup.isClosed()) return popup.evaluate(async (o) => await chrome.storage.local.set(o), obj);
    return sw.evaluate(async (o) => await chrome.storage.local.set(o), obj);
  };

  /* ------------------------------------------------------------------ */
  /* 1. eBay product page — floating widget                              */
  /* ------------------------------------------------------------------ */
  await step('eBay product page: widget is injected and renders exact FX / fee / PSA 10 numbers', async () => {
    await firstPage.goto('https://www.ebay.com/itm/123456789012', { waitUntil: 'domcontentloaded' });
    await firstPage.waitForFunction(() => {
      const h = document.getElementById('tcgps-root');
      const sr = h && h.shadowRoot;
      const el = sr && sr.querySelector('#w-net');
      return !!el && el.textContent !== '—';
    }, null, { timeout: 15000 });
    const s = await widgetState(firstPage);
    assert.ok(s.title.includes('Charizard ex Special Illustration Rare 151/165 sv2a'), s.title);
    assert.equal(s.priceValue, '1249.99');
    assert.equal(s.currency, 'USD');
    assert.equal(s.platform, 'ebay');
    assert.equal(s.fee, '13.25');
    assert.equal(s.grade, '25');
    assert.equal(s.net, '$1,084.37'); // 1249.99 - 13.25% = 1084.366...
    assert.equal(s.netAfter, '$1,059.37'); // - $25 grading
    assert.equal(s.psa10Value, '3749.97'); // 3x multiplier
    assert.equal(s.psa10net, '$3,253.10');
    assert.equal(s.psa10profit, '$1,978.11');
    assert.deepEqual(s.fx, {
      USD: '$1,249.99', KRW: '₩1,812,486', JPY: '¥193,748', TWD: 'NT$40,625', HKD: 'HK$9,750', VND: '32,499,740 ₫'
    });
    assert.equal(s.fxSrc, '실시간 환율');
    assert.equal(s.plan, '무료');
    assert.equal(s.locked, true);
    assert.equal(s.probDisabled, true);
    assert.equal(s.sub, 'eBay · 상품 감지됨');
    assert.ok(s.keyword.includes('Charizard') && s.keyword.includes('151/165'), s.keyword);
    assert.deepEqual(s.cmp, ['eBay (EN)↗', 'SNKRDUNK (JA)↗', 'Mercari JP (JA)↗', '번개장터 (KO)↗']);
    assert.equal(s.saveCount, '저장 0/5');
    console.log('    net', s.net, '| netAfter', s.netAfter, '| PSA10 profit', s.psa10profit);
    console.log('    FX', JSON.stringify(s.fx));
    await firstPage.screenshot({ path: path.join(DOWNLOADS, 'tcg-profit-scanner-widget-ebay.png') });
  });

  await step('Widget: multiplier slider recalculates PSA 10 value & profit', async () => {
    await firstPage.evaluate(() => {
      const sr = document.getElementById('tcgps-root').shadowRoot;
      const el = sr.querySelector('#w-mult');
      el.value = '5';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await firstPage.waitForFunction(() => {
      const sr = document.getElementById('tcgps-root').shadowRoot;
      return sr.querySelector('#w-psa10').value === '6249.95';
    });
    const s = await widgetState(firstPage);
    assert.equal(s.psa10Value, '6249.95'); // 1249.99 * 5
    assert.equal(s.psa10profit, '$4,146.84'); // 6249.95*0.8675 - 1249.99 - 25
    // back to 3x
    await firstPage.evaluate(() => {
      const sr = document.getElementById('tcgps-root').shadowRoot;
      const el = sr.querySelector('#w-mult');
      el.value = '3';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await firstPage.waitForFunction(() => document.getElementById('tcgps-root').shadowRoot.querySelector('#w-psa10').value === '3749.97');
  });

  await step('Widget: currency switch converts price across all 6 currencies', async () => {
    await firstPage.evaluate(() => {
      const sr = document.getElementById('tcgps-root').shadowRoot;
      const el = sr.querySelector('#w-currency');
      el.value = 'KRW';
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await firstPage.waitForFunction(() => document.getElementById('tcgps-root').shadowRoot.querySelector('#w-currency').value === 'KRW');
    const s = await widgetState(firstPage);
    assert.equal(s.currency, 'KRW');
    assert.equal(s.priceValue, '1812486'); // 1249.99 * 1450 = 1,812,485.5 -> round 1,812,486
    assert.equal(s.fx.USD, '$1,249.99');
    assert.ok(s.net.startsWith('₩'), s.net);
    // switch back to USD
    await firstPage.evaluate(() => {
      const sr = document.getElementById('tcgps-root').shadowRoot;
      const el = sr.querySelector('#w-currency');
      el.value = 'USD';
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await firstPage.waitForFunction(() => document.getElementById('tcgps-root').shadowRoot.querySelector('#w-currency').value === 'USD');
  });

  await step('Widget: one-click cross-platform compare opens eBay(EN)·SNKRDUNK(JA)·Mercari JP(JA)·Bunjang(KO) search tabs', async () => {
    const clicks = ['ebay', 'snkrdunk', 'mercariJp', 'bunjang'];
    for (let i = 0; i < clicks.length; i++) {
      await firstPage.evaluate((key) => { document.getElementById('tcgps-root').shadowRoot.querySelector('[data-cmp="' + key + '"]').click(); }, clicks[i]);
      await waitOpened(i + 1);
    }
    const opened = await sw.evaluate(() => self.__tcgpsOpened);
    assert.equal(opened.length, 4);
    const [ebayU, snkU, merU, bunU] = opened.map(u => new URL(u));
    assert.equal(ebayU.hostname, 'www.ebay.com');
    assert.equal(ebayU.pathname, '/sch/i.html');
    assert.ok(ebayU.searchParams.get('_nkw').includes('Charizard') && ebayU.searchParams.get('_nkw').includes('151/165'));
    assert.equal(snkU.origin, 'https://snkrdunk.com');
    assert.equal(snkU.pathname, '/search');
    assert.ok(snkU.searchParams.get('keywords').includes('151/165'));
    assert.equal(merU.origin, 'https://jp.mercari.com');
    assert.equal(merU.pathname, '/search');
    assert.ok(merU.searchParams.get('keyword').includes('151/165'));
    assert.equal(bunU.hostname, 'www.bunjang.co.kr');
    assert.equal(bunU.pathname, '/search/products');
    assert.ok(bunU.searchParams.get('q').includes('151/165'));
    for (const u of opened) console.log('    opened:', u);
  });

  await step('Widget: web-app links (Full Art Hunter · Set ROI · Full Calculator) open in new tabs', async () => {
    const expected = ['https://full-art-hunter.vercel.app', 'https://tcg-set-roi.vercel.app', 'https://tcg-profit-calc.vercel.app'];
    const links = await firstPage.evaluate(() => Array.from(document.getElementById('tcgps-root').shadowRoot.querySelectorAll('[data-link]')).map(a => a.getAttribute('data-link')));
    assert.deepEqual(links, expected);
    const base = (await sw.evaluate(() => self.__tcgpsOpened.length));
    for (let i = 0; i < expected.length; i++) {
      await firstPage.evaluate((idx) => { document.getElementById('tcgps-root').shadowRoot.querySelectorAll('[data-link]')[idx].click(); }, i);
      await waitOpened(base + i + 1);
    }
    const opened = await sw.evaluate(() => self.__tcgpsOpened);
    assert.deepEqual(opened.slice(base), expected);
    console.log('    opened:', opened.slice(base).join(' | '));
  });

  await step('Widget: save buy candidate writes to chrome.storage.local (free: 1/5)', async () => {
    await firstPage.evaluate(() => { document.getElementById('tcgps-root').shadowRoot.querySelector('#w-save').click(); });
    await waitShadowText(firstPage, '#w-toast', '매입 후보에 저장했습니다');
    await firstPage.waitForFunction(() => {
      const sr = document.getElementById('tcgps-root').shadowRoot;
      return sr.querySelector('#w-save-count').textContent.includes('1/5');
    });
    const raw = await extGet(['candidates']);
    assert.equal(raw.candidates.length, 1);
    const c = raw.candidates[0];
    assert.ok(c.title.includes('Charizard ex'));
    assert.equal(c.platform, 'ebay');
    assert.equal(c.price, 1249.99);
    assert.equal(c.currency, 'USD');
    assert.equal(c.converted.KRW, 1812486);
    assert.equal(c.converted.USD, 1249.99);
    assert.equal(c.netBeforeGrading, 1084.37);
    assert.ok(c.url.startsWith('https://www.ebay.com/itm/'));
    assert.ok(c.savedAt);
    pass('candidate stored', JSON.stringify({ price: c.price, KRW: c.converted.KRW, net: c.netBeforeGrading }));
  });

  /* ------------------------------------------------------------------ */
  /* 2. Popup UI                                                         */
  /* ------------------------------------------------------------------ */
  await step('Popup: opens as extension page, manual calculator renders exact results', async () => {
    popup = await context.newPage();
    attachErrors(popup, 'popup', consoleErrors);
    await popup.setViewportSize({ width: 400, height: 600 });
    await popup.goto(`chrome-extension://${extId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });
    await popup.waitForSelector('#tab-calculator:not([hidden])');
    await popup.waitForFunction(() => document.getElementById('resNet').textContent === '$130.13', null, { timeout: 10000 });
    const s = await popup.evaluate(() => ({
      price: document.getElementById('calcPrice').value,
      currency: document.getElementById('calcCurrency').value,
      platform: document.getElementById('calcPlatform').value,
      fee: document.getElementById('calcFee').value,
      net: document.getElementById('resNet').textContent,
      netAfter: document.getElementById('resNetAfter').textContent,
      psa10: document.getElementById('calcPsa10').value,
      psa10net: document.getElementById('resPsa10Net').textContent,
      profit: document.getElementById('resPsa10Profit').textContent,
      locked: document.getElementById('popProBlock').classList.contains('locked'),
      fx: Object.fromEntries(Array.from(document.querySelectorAll('#fxGrid .fx-chip')).map(c => [c.getAttribute('data-fx'), c.querySelector('b').textContent])),
      fxSrc: document.getElementById('fxSrc').textContent,
      saveHint: document.getElementById('saveHint').textContent,
      tabCount: document.getElementById('savedTabCount').textContent
    }));
    assert.equal(s.price, '150.00');
    assert.equal(s.currency, 'USD');
    assert.equal(s.platform, 'ebay');
    assert.equal(s.fee, '13.25');
    assert.equal(s.net, '$130.13');
    assert.equal(s.netAfter, '$105.13');
    assert.equal(s.psa10, '450.00');
    assert.equal(s.psa10net, '$390.38');
    assert.equal(s.profit, '$215.38');
    assert.equal(s.locked, true);
    assert.deepEqual(s.fx, { USD: '$150.00', KRW: '₩217,500', JPY: '¥23,250', TWD: 'NT$4,875', HKD: 'HK$1,170', VND: '3,900,000 ₫' });
    assert.equal(s.fxSrc, '실시간 환율');
    assert.equal(s.saveHint, '저장 1/5');
    assert.equal(s.tabCount, '1');
    pass('calculator defaults', JSON.stringify({ net: s.net, profit: s.profit }));
  });

  await step('Popup: all 5 languages (KO·EN·JA·ZH-Traditional·VI) render with no missing keys', async () => {
    const expectedTab = { ko: '계산기', en: 'Calculator', ja: '計算機', zh: '計算機', vi: 'Máy tính' };
    const expectedText = {
      ko: ['환율 환산', '순정산가 (수수료·배송 후)', '타 플랫폼 시세 비교', 'PSA 10 기대수익 (EV)'],
      en: ['FX conversion', 'Net payout (after fee & shipping)', 'Cross-platform price check', 'PSA 10 expected value (EV)'],
      ja: ['為替換算', '受取額（手数料・送料後）', '他プラットフォーム相場比較', 'PSA 10 期待値 (EV)'],
      zh: ['匯率換算', '淨入帳（扣手續費・運費後）', '跨平台行情比價', 'PSA 10 期望值 (EV)'],
      vi: ['Quy đổi tỷ giá', 'Thực nhận (sau phí & vận chuyển)', 'So sánh giá chéo nền tảng', 'Giá trị kỳ vọng PSA 10 (EV)']
    };
    for (const lang of ['ko', 'en', 'ja', 'zh', 'vi']) {
      await popup.selectOption('#langSelect', lang);
      await popup.waitForTimeout(180);
      const data = await popup.evaluate(() => {
        const bad = [];
        document.querySelectorAll('[data-i18n]').forEach(el => {
          const key = el.getAttribute('data-i18n');
          const text = (el.textContent || '').trim();
          if (!text || text === key || text.includes('undefined')) bad.push(key + '=' + text);
        });
        return {
          htmlLang: document.documentElement.lang,
          tab: document.querySelector('[data-tab="calculator"]').textContent.trim(),
          text: document.body.innerText,
          bad,
          cmp: Array.from(document.querySelectorAll('.cmp-btn')).map(b => b.textContent.replace(/\s+/g, ' ').trim()),
          placeholders: Array.from(document.querySelectorAll('[data-i18n-ph]')).map(e => e.placeholder)
        };
      });
      assert.equal(data.tab, expectedTab[lang], lang + ' tab');
      assert.deepEqual(data.bad, [], lang + ' missing i18n');
      for (const phrase of expectedText[lang]) assert.ok(data.text.includes(phrase), lang + ' should include ' + phrase);
      for (const ph of data.placeholders) assert.ok(ph && ph.length > 1, lang + ' placeholder');
      assert.ok(data.cmp[0].includes('eBay (EN)') && data.cmp[1].includes('SNKRDUNK (JA)') && data.cmp[2].includes('Mercari JP (JA)') && data.cmp[3].includes('(KO)'), JSON.stringify(data.cmp));
      if (lang === 'zh') {
        assert.ok(data.htmlLang.startsWith('zh'), data.htmlLang);
        await popup.screenshot({ path: path.join(DOWNLOADS, 'tcg-profit-scanner-popup-zh.png') });
      }
      if (lang === 'vi') await popup.screenshot({ path: path.join(DOWNLOADS, 'tcg-profit-scanner-popup-vi.png') });
      if (lang === 'en') await popup.screenshot({ path: path.join(DOWNLOADS, 'tcg-profit-scanner-popup-en.png') });
      console.log(`    ${lang}: tab="${data.tab}" htmlLang=${data.htmlLang} ✓`);
    }
    await popup.selectOption('#langSelect', 'ko');
    await popup.waitForTimeout(200);
  });

  await step('Popup: Saved tab shows widget candidate; CSV export is locked on Free', async () => {
    await popup.click('.tabs button[data-tab="saved"]');
    await popup.waitForSelector('#tab-saved:not([hidden])');
    const saved = await popup.evaluate(() => ({
      count: document.getElementById('savedCount').textContent,
      items: Array.from(document.querySelectorAll('.saved-item')).map(el => el.textContent.replace(/\s+/g, ' ').trim()),
      exportLocked: document.getElementById('exportCsv').classList.contains('locked'),
      exportHint: document.getElementById('exportHint').textContent
    }));
    assert.equal(saved.items.length, 1);
    assert.ok(saved.items[0].includes('Charizard ex'));
    assert.ok(saved.items[0].includes('₩1,812,486'), saved.items[0]);
    assert.equal(saved.exportLocked, true);
    assert.equal(saved.exportHint, 'CSV 내보내기는 Pro 전용입니다');
    await popup.click('#exportCsv');
    await popup.waitForSelector('#toast:not([hidden])');
    assert.equal(await popup.textContent('#toast'), 'CSV 내보내기는 Pro 전용입니다');
    // dismiss toast time
    pass('saved list & free export lock');
  });

  await step('Popup: Deal targets tab saves default target + keyword rule to storage', async () => {
    await popup.click('.tabs button[data-tab="deals"]');
    await popup.waitForSelector('#tab-deals:not([hidden])');
    await popup.selectOption('#dealCurrency', 'USD');
    await popup.fill('#dealMax', '200');
    await popup.fill('#dealDiscount', '0');
    await popup.selectOption('#ruleCurrency', 'USD');
    await popup.fill('#ruleKeyword', 'charizard ex');
    await popup.fill('#ruleMax', '250');
    await popup.click('#ruleAdd');
    await popup.waitForFunction(async () => {
      const raw = await chrome.storage.local.get(['settings']);
      const d = raw.settings && raw.settings.deal;
      return d && d.currency === 'USD' && d.maxPrice === 200 && d.discountPct === 0 && d.keywords.length === 1 && d.keywords[0].keyword === 'charizard ex' && d.keywords[0].maxPrice === 250;
    }, null, { timeout: 6000 });
    await popup.waitForFunction(() => document.getElementById('dealSaved').textContent !== '', null, { timeout: 4000 });
    const rules = await popup.evaluate(() => Array.from(document.querySelectorAll('.rule-item')).map(el => el.textContent.replace(/\s+/g, ' ').trim()));
    assert.equal(rules.length, 1);
    assert.ok(rules[0].includes('charizard ex') && rules[0].includes('$250'), rules[0]);
    pass('deal settings', JSON.stringify((await extGet(['settings'])).settings.deal));
  });

  await step('Popup: Gumroad license verification — invalid rejected, valid activates Pro', async () => {
    await popup.click('.tabs button[data-tab="pro"]');
    await popup.waitForSelector('#tab-pro:not([hidden])');
    await popup.fill('#licenseKey', 'BAD-KEY-0001');
    await popup.click('#licenseActivate');
    await popup.waitForFunction(() => document.getElementById('toast').textContent === '유효하지 않은 라이선스 키입니다', null, { timeout: 6000 });
    assert.equal(await popup.textContent('#proStatusText'), '무료 플랜 사용 중');
    let raw = await extGet(['license']);
    assert.equal(raw.license, undefined);

    await popup.fill('#licenseKey', 'TEST-PRO-KEY-0001');
    await popup.click('#licenseActivate');
    await popup.waitForFunction(() => document.getElementById('proStatusText').textContent === 'Pro 활성화됨', null, { timeout: 6000 });
    assert.equal(await popup.textContent('#toast'), 'Pro가 활성화되었습니다!');
    assert.equal(await popup.textContent('#proStatusPill'), 'PRO');
    raw = await extGet(['license']);
    assert.equal(raw.license.verified, true);
    assert.equal(raw.license.key, 'TEST-PRO-KEY-0001');
    assert.equal(raw.license.email, undefined, 'buyer email must not be stored');
    const lastCall = gumroadCalls[gumroadCalls.length - 1];
    assert.equal(lastCall.key, 'TEST-PRO-KEY-0001');
    assert.equal(lastCall.permalink, 'tcg-profit-scanner-pro');
    assert.equal(lastCall.increment, 'false');
    console.log('    gumroad calls:', gumroadCalls.length, '| verified record:', JSON.stringify({ key: raw.license.key, verified: raw.license.verified }));

    // Calculator is unlocked for Pro
    await popup.click('.tabs button[data-tab="calculator"]');
    await popup.waitForSelector('#tab-calculator:not([hidden])');
    const proCalc = await popup.evaluate(() => ({
      locked: document.getElementById('popProBlock').classList.contains('locked'),
      probDisabled: document.getElementById('calcProb').disabled,
      roi: document.getElementById('resRoi').textContent,
      ev: document.getElementById('resEv').textContent,
      evRoi: document.getElementById('resEvRoi').textContent,
      breakeven: document.getElementById('resBreakeven').textContent,
      breakevenVal: document.getElementById('resBreakevenVal').textContent,
      saveHint: document.getElementById('saveHint').textContent
    }));
    assert.equal(proCalc.locked, false);
    assert.equal(proCalc.probDisabled, false);
    assert.equal(proCalc.roi, '+123.1%');
    assert.equal(proCalc.ev, '$111.27');
    assert.equal(proCalc.evRoi, '+63.6%');
    assert.equal(proCalc.breakeven, '17%');
    assert.equal(proCalc.breakevenVal, '$201.73');
    assert.equal(proCalc.saveHint, '저장 1/∞');
    pass('Pro detailed EV unlocked', JSON.stringify(proCalc));
  });

  await step('Popup: save manual candidate, export CSV with UTF-8 BOM (6 currencies), delete works', async () => {
    await popup.fill('#calcTitle', 'Charizard ex SAR 151/165 sv2a PSA 10');
    await popup.fill('#calcPrice', '100');
    await popup.waitForFunction(() => document.getElementById('resNet').textContent === '$86.75');
    assert.equal(await popup.textContent('#resNetAfter'), '$61.75');
    await popup.click('#calcSave');
    await popup.waitForFunction(() => document.getElementById('toast').textContent === '매입 후보에 저장했습니다', null, { timeout: 5000 });
    await popup.waitForFunction(() => document.getElementById('savedTabCount').textContent === '2');
    let raw = await extGet(['candidates']);
    assert.equal(raw.candidates.length, 2);

    await popup.click('.tabs button[data-tab="saved"]');
    await popup.waitForSelector('#tab-saved:not([hidden])');
    assert.equal(await popup.evaluate(() => document.getElementById('exportCsv').classList.contains('locked')), false);
    const [download] = await Promise.all([
      popup.waitForEvent('download', { timeout: 8000 }),
      popup.click('#exportCsv')
    ]);
    const csvPath = path.join(DOWNLOADS, 'tcg-profit-scanner-candidates-sample.csv');
    await download.saveAs(csvPath);
    assert.ok(/^tcg-profit-scanner-candidates-\d{4}-\d{2}-\d{2}\.csv$/.test(download.suggestedFilename()), download.suggestedFilename());
    const buf = fs.readFileSync(csvPath);
    assert.deepEqual([buf[0], buf[1], buf[2]], [0xEF, 0xBB, 0xBF], 'UTF-8 BOM bytes');
    const csv = buf.toString('utf8');
    assert.ok(csv.includes('카드명,플랫폼,원가,통화,USD 환산,KRW 환산,JPY 환산,TWD 환산,HKD 환산,VND 환산'), 'header');
    assert.ok(csv.includes('Charizard ex SAR 151/165 sv2a PSA 10'));
    assert.ok(csv.includes('Pokémon TCG: Charizard ex Special Illustration Rare 151/165 sv2a Japanese PSA 10'));
    assert.ok(csv.includes('eBay,100.00,USD,100.00,145000,15500,3250,780,2600000'));
    const lines = csv.slice(1).split('\r\n').filter(Boolean);
    assert.equal(lines.length, 3); // header + 2 rows
    console.log('    CSV bytes:', buf.length, '| BOM ✓ | rows:', lines.length - 1);

    // Delete the manual one (newest first => first .si-del)
    await popup.click('.saved-item .si-del');
    await popup.waitForFunction(() => document.getElementById('savedTabCount').textContent === '1', null, { timeout: 5000 });
    raw = await extGet(['candidates']);
    assert.equal(raw.candidates.length, 1);
    assert.ok(raw.candidates[0].title.includes('Charizard ex Special Illustration'));
  });

  await step('Popup: icon/tab screenshot (calculator, Pro unlocked, Korean)', async () => {
    await popup.click('.tabs button[data-tab="calculator"]');
    await popup.waitForSelector('#tab-calculator:not([hidden])');
    await popup.fill('#calcTitle', 'Charizard ex SAR 151/165 sv2a PSA 10');
    await popup.fill('#calcPrice', '150');
    await popup.waitForTimeout(250);
    await popup.evaluate(() => document.getElementById('toast').setAttribute('hidden', ''));
    await popup.screenshot({ path: path.join(DOWNLOADS, 'tcg-profit-scanner-popup.png') });
  });

  /* ------------------------------------------------------------------ */
  /* 3. DEAL badges on search result pages                               */
  /* ------------------------------------------------------------------ */
  await step('eBay search results: green DEAL badges on target-price listings (3/8) + widget summary', async () => {
    await firstPage.goto('https://www.ebay.com/sch/i.html?_nkw=charizard+ex+151%2F165+sv2a', { waitUntil: 'domcontentloaded' });
    await firstPage.waitForFunction(() => {
      const h = document.getElementById('tcgps-root');
      const sr = h && h.shadowRoot;
      const el = sr && sr.querySelector('#w-deals');
      return !!el && el.textContent.includes('3');
    }, null, { timeout: 15000 });
    const s = await widgetState(firstPage);
    assert.equal(s.deals, '이 페이지 DEAL 3건');
    assert.equal(s.scanned, '매물 8개 분석');
    assert.equal(s.dealItems, 3);
    const badges = await badgeInfo(firstPage);
    assert.equal(badges.length, 3);
    badges.sort((a, b) => parseFloat(a.price.replace(/[^0-9.]/g, '')) - parseFloat(b.price.replace(/[^0-9.]/g, '')));
    assert.deepEqual(badges.map(b => b.price), ['US $95.00', 'US $149.99', 'US $210.00']);
    assert.ok(badges.every(b => b.badge === 'DEAL'));
    assert.ok(badges.every(b => b.tooltip.includes('목표가 이하')), JSON.stringify(badges.map(b => b.tooltip)));
    console.log('    DEAL badges:', badges.map(b => `${b.price} · ${b.title.slice(0, 40)}… · ${b.tooltip}`).join(' | '));
    await firstPage.screenshot({ path: path.join(DOWNLOADS, 'tcg-profit-scanner-deal-badges.png') });
  });

  await step('eBay search results: page-average discount rule adds DEAL badges live (storage sync)', async () => {
    await popup.evaluate(async () => {
      const raw = await chrome.storage.local.get(['settings']);
      raw.settings.deal.discountPct = 30;
      await chrome.storage.local.set({ settings: raw.settings });
    });
    await firstPage.waitForFunction(() => document.querySelectorAll('.tcgps-deal-badge-host').length === 5, null, { timeout: 10000 });
    const badges = await badgeInfo(firstPage);
    assert.equal(badges.length, 5);
    const prices = badges.map(b => b.price).sort();
    assert.deepEqual(prices, ['US $149.99', 'US $210.00', 'US $389.00', 'US $420.00', 'US $95.00']);
    console.log('    badges after discount=30:', JSON.stringify(badges.map(b => [b.price, b.tooltip])));
    const discounted = badges.filter(b => b.tooltip.includes('평균가'));
    assert.equal(discounted.length, 5, 'all 5 DEALs are >=30% below the $739.25 average');
    assert.ok(discounted.some(b => b.price === 'US $420.00' && b.tooltip.includes('평균가 대비 -43%')), JSON.stringify(discounted));
    const both = badges.filter(b => b.tooltip.includes('목표가 이하') && b.tooltip.includes('평균가'));
    assert.equal(both.length, 3, '149.99, 210 and 95 hit both target and discount');
    const s = await widgetState(firstPage);
    assert.equal(s.deals, '이 페이지 DEAL 5건');
    console.log('    after discountPct=30:', badges.map(b => `${b.price} → ${b.tooltip}`).join(' | '));
  });

  await step('Bunjang search results: KRW target + discount rules show DEAL badges (2/6)', async () => {
    await popup.evaluate(async () => {
      const raw = await chrome.storage.local.get(['settings']);
      raw.settings.deal = { enabled: true, currency: 'KRW', maxPrice: 170000, discountPct: 18, keywords: [] };
      await chrome.storage.local.set({ settings: raw.settings });
    });
    await firstPage.goto('https://www.bunjang.co.kr/search/products?q=%EB%A1%9C%EC%BC%93%EB%8B%A8%EC%9D%98%20%EC%B4%88%EB%A0%A8', { waitUntil: 'domcontentloaded' });
    await firstPage.waitForFunction(() => document.querySelectorAll('.tcgps-deal-badge-host').length === 2, null, { timeout: 15000 });
    const badges = await badgeInfo(firstPage);
    assert.equal(badges.length, 2);
    const prices = badges.map(b => b.price).sort();
    assert.deepEqual(prices, ['155,000원', '165,000원']);
    const cheap = badges.find(b => b.price === '155,000원');
    assert.ok(cheap.tooltip.includes('목표가 이하') && cheap.tooltip.includes('평균가 -19%'), cheap.tooltip);
    const mid = badges.find(b => b.price === '165,000원');
    assert.ok(mid.tooltip.includes('목표가 이하') && !mid.tooltip.includes('평균가'), mid.tooltip);
    const s = await widgetState(firstPage);
    assert.equal(s.deals, '이 페이지 DEAL 2건');
    assert.equal(s.scanned, '매물 6개 분석');
    console.log('    bunjang badges:', badges.map(b => `${b.price} → ${b.tooltip}`).join(' | '));
  });

  await step('Bunjang product page: KRW widget, 6-currency conversion, Pro EV unlocked, 5-language switch', async () => {
    await firstPage.goto('https://www.bunjang.co.kr/products/123456789', { waitUntil: 'domcontentloaded' });
    await firstPage.waitForFunction(() => {
      const h = document.getElementById('tcgps-root');
      const sr = h && h.shadowRoot;
      const el = sr && sr.querySelector('#w-net');
      return !!el && el.textContent === '₩178,525';
    }, null, { timeout: 15000 });
    const s = await widgetState(firstPage);
    assert.ok(s.title.includes('로켓단의 초련 ex SAR 098/071 SV2a'), s.title);
    assert.equal(s.currency, 'KRW');
    assert.equal(s.platform, 'bunjang');
    assert.equal(s.fee, '3.5');
    assert.equal(s.priceValue, '185000');
    assert.equal(s.net, '₩178,525'); // 185000 - 3.5%
    assert.equal(s.netAfter, '₩142,275'); // - 25 USD (36,250 KRW)
    assert.deepEqual(s.fx, { USD: '$127.59', KRW: '₩185,000', JPY: '¥19,776', TWD: 'NT$4,147', HKD: 'HK$995', VND: '3,317,241 ₫' });
    assert.equal(s.sub, '번개장터 · 상품 감지됨');
    assert.equal(s.plan, 'PRO');
    assert.equal(s.locked, false);
    assert.equal(s.probDisabled, false);
    assert.ok(s.keyword.includes('098/071'), s.keyword);
    assert.ok(s.psa10profit.startsWith('₩'), s.psa10profit);
    assert.ok(s.ev && s.ev !== '—' && s.ev.startsWith('₩'), 'EV should be calculated for Pro: ' + s.ev);
    await firstPage.screenshot({ path: path.join(DOWNLOADS, 'tcg-profit-scanner-widget-bunjang.png') });

    // Widget language switching via storage settings (content script live-updates)
    const expectations = {
      en: ['Listed price', 'Net payout (after fee & shipping)', 'Cross-platform price check'],
      ja: ['表示価格', '受取額（手数料・送料後）', '他プラットフォーム相場比較'],
      zh: ['標價', '淨入帳（扣手續費・運費後）', '跨平台行情比價'],
      vi: ['Giá hiển thị', 'Thực nhận (sau phí & vận chuyển)', 'So sánh giá chéo nền tảng'],
      ko: ['표시가', '순정산가 (수수료·배송 후)', '타 플랫폼 시세 비교']
    };
    for (const lang of ['en', 'ja', 'zh', 'vi', 'ko']) {
      await popup.evaluate(async (l) => {
        const raw = await chrome.storage.local.get(['settings']);
        raw.settings.lang = l;
        await chrome.storage.local.set({ settings: raw.settings });
      }, lang);
      await firstPage.waitForFunction((phrases) => {
        const h = document.getElementById('tcgps-root');
        const text = h && h.shadowRoot ? h.shadowRoot.textContent : '';
        return phrases.every(p => text.includes(p));
      }, expectations[lang], { timeout: 6000 });
      const st = await widgetState(firstPage);
      assert.equal(st.net, '₩178,525', lang + ' net still computed');
      assert.equal(st.locked, false, lang + ' pro still unlocked');
      console.log('    widget lang ' + lang + ' ✓');
    }
  });

  /* ------------------------------------------------------------------ */
  /* 4. Other marketplaces (Mercari JP / US, SNKRDUNK)                   */
  /* ------------------------------------------------------------------ */
  const mPage = await context.newPage();
  attachErrors(mPage, 'multisite', consoleErrors);

  await step('Mercari JP product: ¥ price, 10% fee, JPY net', async () => {
    await mPage.goto('https://jp.mercari.com/item/m123456789', { waitUntil: 'domcontentloaded' });
    await mPage.waitForFunction(() => {
      const h = document.getElementById('tcgps-root');
      const sr = h && h.shadowRoot;
      const el = sr && sr.querySelector('#w-net');
      return !!el && el.textContent === '¥17,820';
    }, null, { timeout: 15000 });
    const s = await widgetState(mPage);
    assert.equal(s.currency, 'JPY');
    assert.equal(s.platform, 'mercari_jp');
    assert.equal(s.fee, '10');
    assert.equal(s.priceValue, '19800');
    assert.equal(s.net, '¥17,820');
    assert.equal(s.netAfter, '¥13,945'); // - 25 USD = ¥3,875
    assert.equal(s.fx.KRW, '₩185,226');
    assert.equal(s.fx.USD, '$127.74');
    assert.ok(s.title.includes('リザードンex'));
    console.log('    mercari_jp:', s.priceValue, s.currency, s.net, s.netAfter);
  });

  await step('SNKRDUNK product: ¥ price, 9% fee, JPY net', async () => {
    await mPage.goto('https://snkrdunk.com/products/abc123', { waitUntil: 'domcontentloaded' });
    await mPage.waitForFunction(() => {
      const h = document.getElementById('tcgps-root');
      const sr = h && h.shadowRoot;
      const el = sr && sr.querySelector('#w-net');
      return !!el && el.textContent === '¥26,026';
    }, null, { timeout: 15000 });
    const s = await widgetState(mPage);
    assert.equal(s.currency, 'JPY');
    assert.equal(s.platform, 'snkrdunk');
    assert.equal(s.fee, '9');
    assert.equal(s.priceValue, '28600');
    assert.equal(s.net, '¥26,026');
    assert.equal(s.netAfter, '¥22,151');
    assert.ok(s.title.includes('Charizard ex SAR 151/165 sv2a'));
    console.log('    snkrdunk:', s.priceValue, s.currency, s.net, s.netAfter);
  });

  await step('Mercari US product: $ price, 10% fee, USD net', async () => {
    await mPage.goto('https://www.mercari.com/us/item/m555555555/', { waitUntil: 'domcontentloaded' });
    await mPage.waitForFunction(() => {
      const h = document.getElementById('tcgps-root');
      const sr = h && h.shadowRoot;
      const el = sr && sr.querySelector('#w-net');
      return !!el && el.textContent === '$166.50';
    }, null, { timeout: 15000 });
    const s = await widgetState(mPage);
    assert.equal(s.currency, 'USD');
    assert.equal(s.platform, 'mercari');
    assert.equal(s.fee, '10');
    assert.equal(s.priceValue, '185.00');
    assert.equal(s.net, '$166.50');
    assert.equal(s.netAfter, '$141.50');
    assert.equal(s.fx.KRW, '₩268,250');
    console.log('    mercari us:', s.priceValue, s.currency, s.net, s.netAfter);
  });

  /* ------------------------------------------------------------------ */
  /* 5. Offline FX fallback                                              */
  /* ------------------------------------------------------------------ */
  await step('Offline FX fallback: API unavailable -> built-in fallback rates, conversion still works', async () => {
    await extSet({ fxCache: null });
    await context.unroute('https://open.er-api.com/**');
    await context.unroute('https://cdn.jsdelivr.net/**');
    await context.route('https://open.er-api.com/**', route => route.fulfill({ status: 503, contentType: 'text/plain', body: 'unavailable' }));
    await context.route('https://cdn.jsdelivr.net/**', route => route.fulfill({ status: 503, contentType: 'text/plain', body: 'unavailable' }));
    const offPage = await context.newPage();
    attachErrors(offPage, 'offline', consoleErrors);
    await offPage.goto('https://www.mercari.com/us/item/m555555555/', { waitUntil: 'domcontentloaded' });
    await offPage.waitForFunction(() => {
      const h = document.getElementById('tcgps-root');
      const sr = h && h.shadowRoot;
      const el = sr && sr.querySelector('#w-fx-src');
      return !!el && el.textContent === '오프라인 기본 환율';
    }, null, { timeout: 15000 });
    const s = await widgetState(offPage);
    assert.equal(s.fxSrc, '오프라인 기본 환율');
    assert.equal(s.net, '$166.50');
    // 185 USD * 1342.24 = 248,314.4 -> ₩248,314 (built-in fallback captured 2026-12-21)
    assert.equal(s.fx.KRW, '₩248,314');
    assert.ok(s.fxTime.includes('2026-12-21'), s.fxTime);
    console.log('    offline fx:', s.fxSrc, s.fx.KRW, s.fx.JPY, 'basis', s.fxTime);
    await offPage.close();
  });

  /* ------------------------------------------------------------------ */
  /* Final: console errors                                               */
  /* ------------------------------------------------------------------ */
  await step('Console errors across all pages and the service worker must be zero', async () => {
    assert.deepEqual(consoleErrors, [], 'console errors: ' + JSON.stringify(consoleErrors, null, 2));
    pass('console error count', '0');
  });

  await mPage.close();
} catch (err) {
  console.error('\n✗ E2E FAILED:', err && err.stack || err);
  try {
    console.error('Console errors so far:', JSON.stringify(consoleErrors, null, 2));
    if (context.pages().length) {
      const p = context.pages()[context.pages().length - 1];
      await p.screenshot({ path: path.join(DOWNLOADS, 'tcg-profit-scanner-e2e-failure.png') }).catch(() => {});
    }
  } catch (e) { /* ignore */ }
  await context.close().catch(() => {});
  process.exit(1);
}

await context.close();
console.log(`\nALL ${results.length} E2E CHECKS PASSED ✓`);
process.exit(0);
