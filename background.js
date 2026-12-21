/* TCG Profit & PSA 10 Scanner — MV3 service worker
 * Responsibilities: FX fetching + cache (zero server cost), Gumroad license verification, opening tabs.
 */
importScripts('config.js', 'lib/core.js', 'lib/store.js');

const T = self.TCGProfit;
const Store = self.TCGStore;
const CFG = self.TCGPS_CONFIG || {};

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const raw = await chrome.storage.local.get(['settings']);
    if (!raw.settings) await chrome.storage.local.set({ settings: T.createDefaultSettings() });
  } catch (e) { /* ignore */ }
});

async function fetchJson(url, opts) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, Object.assign({ cache: 'no-store', signal: ctrl.signal }, opts || {}));
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    return json;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLiveRates() {
  // 1) open.er-api.com — free, no key, all 6 currencies
  const a = await fetchJson('https://open.er-api.com/v6/latest/USD');
  const pa = T.parseErApi(a);
  if (pa) return pa;
  // 2) currency-api on jsDelivr — free CDN mirror (also includes KRW/JPY/TWD/HKD/VND)
  const b = await fetchJson('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json');
  const pb = T.parseCurrencyApi(b);
  if (pb) return pb;
  return null;
}

async function getRates(force) {
  const raw = await chrome.storage.local.get(['fxCache']);
  const cache = raw.fxCache;
  if (!force && cache && T.hasAllRates(cache.rates) && T.fxIsFresh(cache, Date.now())) {
    return { ok: true, rates: T.pickRates(cache.rates), updatedAt: cache.updatedAt, source: 'live', error: null };
  }
  const live = await fetchLiveRates();
  if (live) {
    await chrome.storage.local.set({ fxCache: live });
    return { ok: true, rates: live.rates, updatedAt: live.updatedAt, source: 'live', error: null };
  }
  if (cache && T.hasAllRates(cache.rates)) {
    // Stale cache (was live) or previously stored fallback
    return {
      ok: true,
      rates: T.pickRates(cache.rates),
      updatedAt: cache.updatedAt || null,
      source: cache.updatedAt ? 'cache' : 'fallback',
      capturedAt: cache.capturedAt,
      error: 'network'
    };
  }
  const fb = T.defaultFx();
  return { ok: true, rates: fb.rates, updatedAt: null, source: 'fallback', capturedAt: fb.capturedAt, error: 'network' };
}

async function verifyLicense(key) {
  const clean = String(key || '').trim();
  if (clean.length < 8) return { ok: false, error: 'invalid' };
  const body = new URLSearchParams();
  if (CFG.GUMROAD_PRODUCT_ID) body.set('product_id', CFG.GUMROAD_PRODUCT_ID);
  else body.set('product_permalink', CFG.GUMROAD_PRODUCT_PERMALINK || 'tcg-profit-scanner-pro');
  body.set('license_key', clean);
  body.set('increment_uses_count', 'false');
  const json = await fetchJson('https://api.gumroad.com/v2/licenses/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  if (json == null) return { ok: false, error: 'network' };
  const record = T.parseGumroadResponse(json, clean);
  if (!record.verified) {
    return { ok: false, error: record.error === 'refunded' || record.error === 'chargebacked' ? record.error : 'invalid' };
  }
  await chrome.storage.local.set({ license: record });
  return { ok: true, record };
}

const ALLOWED_EXT_PAGES = ['popup/popup.html', 'privacy.html'];

async function openTab(url, tabIndex) {
  if (typeof url !== 'string' || !/^https:\/\//.test(url)) return { ok: false, error: 'blocked' };
  const createProps = { url, active: true };
  if (tabIndex != null) {
    createProps.index = tabIndex + 1;
  }
  try {
    await chrome.tabs.create(createProps);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

async function openExtensionPage(page) {
  const clean = String(page || '').replace(/^\/+/, '');
  const [file, hash] = clean.split('#');
  if (!ALLOWED_EXT_PAGES.includes(file)) return { ok: false, error: 'blocked' };
  const url = chrome.runtime.getURL(file) + (hash ? '#' + hash : '');
  await chrome.tabs.create({ url, active: true });
  return { ok: true };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      const type = msg && msg.type;
      if (type === 'GET_RATES') {
        sendResponse(await getRates(false));
      } else if (type === 'REFRESH_RATES') {
        sendResponse(await getRates(true));
      } else if (type === 'VERIFY_LICENSE') {
        sendResponse(await verifyLicense(msg.key));
      } else if (type === 'OPEN_TAB') {
        sendResponse(await openTab(msg.url));
      } else if (type === 'OPEN_EXT_PAGE') {
        sendResponse(await openExtensionPage(msg.page));
      } else {
        sendResponse({ ok: false, error: 'unknown_message' });
      }
    } catch (e) {
      sendResponse({ ok: false, error: String(e && e.message || e) });
    }
  })();
  return true; // keep the channel open for the async response
});
