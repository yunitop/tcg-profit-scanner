/* TCG Profit & PSA 10 Scanner — popup logic
 * Tabs: Calculator · Saved candidates · Deal targets · Pro license
 * Manual calculator works on any page; "Load product from current tab" pulls the widget's detection.
 */
(function () {
  'use strict';

  const T = globalThis.TCGProfit;
  const I18N = globalThis.TCGProfitI18N;
  const Store = globalThis.TCGStore;
  const CFG = globalThis.TCGPS_CONFIG || {};
  const WEB_APPS = CFG.WEB_APPS || {
    fullArtHunter: 'https://full-art-hunter.vercel.app',
    setRoi: 'https://tcg-set-roi.vercel.app',
    fullCalc: 'https://tcg-profit-calc.vercel.app'
  };
  const PLAT_KEY = { ebay: 'platEbay', mercari: 'platMercari', mercari_jp: 'platMercariJp', snkrdunk: 'platSnkrdunk', bunjang: 'platBunjang', manual: 'platManual' };
  const $ = (id) => document.getElementById(id);

  const state = {
    settings: T.createDefaultSettings(),
    candidates: [],
    license: null,
    pro: false,
    fx: T.defaultFx(),
    calc: null,
    activeTab: 'calculator',
    settingsTimer: null,
    toastTimer: null,
    dealSavedTimer: null,
    licenseBusy: false
  };

  function tr(key, vars) { return I18N.t(state.settings.lang, key, vars); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function platformLabel(id) { return tr(PLAT_KEY[id] || 'platManual'); }
  function fmt(amount, cur) { return T.formatMoney(amount, cur); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtDateTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    if (isNaN(d)) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fxSourceKey() {
    if (state.fx.source === 'live') return 'fxLive';
    if (state.fx.source === 'cache') return 'fxCache';
    return 'fxFallback';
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
  function openUrl(url) {
    if (!url || !/^https:\/\//.test(url)) return;
    sendMessage({ type: 'OPEN_TAB', url });
  }
  function showToast(msg, warn) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast global-toast' + (warn ? ' warn' : '');
    el.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
  }

  function saveSettingsNow() {
    if (state.settingsTimer) { clearTimeout(state.settingsTimer); state.settingsTimer = null; }
    return Store.save('settings', state.settings);
  }
  function saveSettingsDebounced(ms) {
    if (state.settingsTimer) clearTimeout(state.settingsTimer);
    state.settingsTimer = setTimeout(() => { state.settingsTimer = null; Store.save('settings', state.settings); }, ms == null ? 350 : ms);
  }

  /* ------------------------------------------------------------------ */
  /* Selects & i18n                                                      */
  /* ------------------------------------------------------------------ */

  function populateCurrencySelect(id, value) {
    const sel = $(id);
    if (!sel) return;
    const cur = value || sel.value;
    const html = T.CURRENCIES.map(c => `<option value="${c}">${c}</option>`).join('');
    if (sel.innerHTML !== html) sel.innerHTML = html;
    if (cur && T.CURRENCIES.includes(cur)) sel.value = cur;
  }
  function populatePlatformSelect() {
    const sel = $('calcPlatform');
    if (!sel) return;
    const cur = (state.calc && state.calc.platform) || sel.value || 'ebay';
    sel.innerHTML = T.PLATFORM_IDS.map(id => `<option value="${id}">${esc(platformLabel(id))}</option>`).join('');
    sel.value = cur;
  }
  function populateLangSelect() {
    const sel = $('langSelect');
    const html = I18N.LANGS.map(l => `<option value="${l}">${esc(I18N.LANG_LABELS[l])}</option>`).join('');
    if (sel.innerHTML !== html) sel.innerHTML = html;
    sel.value = state.settings.lang;
  }

  function applyI18n() {
    const lang = state.settings.lang;
    document.documentElement.lang = I18N.HTML_LANG[lang] || lang;
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = tr(el.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = tr(el.getAttribute('data-i18n-ph')); });
    populateLangSelect();
    populatePlatformSelect();
    populateCurrencySelect('calcCurrency', state.calc ? state.calc.currency : state.settings.currency);
    populateCurrencySelect('dealCurrency', state.settings.deal.currency);
    populateCurrencySelect('ruleCurrency', $('ruleCurrency') ? $('ruleCurrency').value || 'USD' : 'USD');
    $('privacyLink').href = chrome.runtime.getURL('privacy.html');
    $('buyPro').href = CFG.GUMROAD_URL || '#';
    $('linkFullArt').href = WEB_APPS.fullArtHunter;
    $('linkSetRoi').href = WEB_APPS.setRoi;
    $('linkFullCalc').href = WEB_APPS.fullCalc;
  }

  /* ------------------------------------------------------------------ */
  /* Calculator                                                          */
  /* ------------------------------------------------------------------ */

  function defaultCalc() {
    const s = state.settings;
    const cur = T.CURRENCIES.includes(s.currency) ? s.currency : 'USD';
    const platform = 'ebay';
    const price = 150;
    const mult = T.clamp(s.psaMultiplier == null ? 3 : s.psaMultiplier, 1, 10);
    return {
      title: '', platform, price, currency: cur,
      feePct: s.fees[platform] != null ? s.fees[platform] : 13.25,
      shipping: s.shipping || 0,
      gradingFeeUsd: s.gradingFeeUsd == null ? 25 : s.gradingFeeUsd,
      multiplier: mult,
      psa10Value: T.round(price * mult, 2),
      psa10Linked: true,
      prob10: s.prob10 == null ? 60 : s.prob10,
      keyword: '', keywordAuto: true, url: ''
    };
  }

  function syncCalcInputs() {
    const c = state.calc;
    if (!c) return;
    const ae = document.activeElement;
    const setV = (id, v) => { const el = $(id); if (el && el !== ae) { const s = v == null ? '' : String(v); if (el.value !== s) el.value = s; } };
    setV('calcTitle', c.title);
    setV('calcPrice', T.csvNumber(c.price, c.currency));
    setV('calcFee', String(Math.round(Number(c.feePct) * 100) / 100));
    setV('calcShipping', T.csvNumber(c.shipping, c.currency));
    setV('calcGrade', String(c.gradingFeeUsd));
    setV('calcPsa10', T.csvNumber(c.psa10Value, c.currency));
    setV('calcMult', String(c.multiplier));
    setV('calcProb', String(c.prob10));
    setV('calcKeyword', c.keyword);
    const curSel = $('calcCurrency'); if (curSel && curSel.value !== c.currency) curSel.value = c.currency;
    const platSel = $('calcPlatform'); if (platSel && platSel.value !== c.platform) platSel.value = c.platform;
  }

  function setSigned(id, value, fmtFn) {
    const el = $(id);
    if (!el) return;
    if (value == null || !isFinite(value)) { el.textContent = '—'; el.classList.remove('pos', 'neg'); return; }
    el.textContent = fmtFn(value);
    el.classList.toggle('pos', value > 0);
    el.classList.toggle('neg', value < 0);
  }

  function renderCalc() {
    const c = state.calc;
    if (!c) return;
    const cur = c.currency;
    const rates = state.fx.rates;
    const conv = T.convertAll(c.price, cur, rates) || {};
    document.querySelectorAll('#fxGrid .fx-chip').forEach(chip => {
      const cu = chip.getAttribute('data-fx');
      chip.classList.toggle('active', cu === cur);
      const b = chip.querySelector('b');
      if (b) b.textContent = conv[cu] != null ? fmt(conv[cu], cu) : '—';
    });
    $('fxSrc').textContent = tr(fxSourceKey());
    $('fxTime').textContent = state.fx.updatedAt ? (tr('fxUpdated') + ' ' + fmtDateTime(state.fx.updatedAt)) : (state.fx.capturedAt || '');

    const fees = T.calcFees({ price: c.price, feePct: c.feePct, shipping: c.shipping, gradingFeeUsd: c.gradingFeeUsd, currency: cur, rates });
    $('resNet').textContent = fees.netBeforeGrading != null ? fmt(fees.netBeforeGrading, cur) : '—';
    $('resNetAfter').textContent = fees.netAfterGrading != null ? fmt(fees.netAfterGrading, cur) : '—';

    const ev = T.calcEV({ price: c.price, psa10Value: c.psa10Value, feePct: c.feePct, shipping: c.shipping, gradingFeeUsd: c.gradingFeeUsd, currency: cur, rates, prob10: c.prob10 });
    $('resMultPill').textContent = Number(c.multiplier || 0).toFixed(1) + 'x';
    $('probVal').textContent = Math.round(c.prob10) + '%';
    if (ev) {
      $('resPsa10Net').textContent = fmt(ev.psa10Net, cur);
      setSigned('resPsa10Profit', ev.psa10Profit, v => fmt(v, cur));
      const roi = $('resRoi'); roi.textContent = (ev.psa10RoiPct >= 0 ? '+' : '') + ev.psa10RoiPct.toFixed(1) + '%'; roi.classList.toggle('pos', ev.psa10RoiPct > 0); roi.classList.toggle('neg', ev.psa10RoiPct < 0);
      setSigned('resEv', ev.ev, v => fmt(v, cur));
      const evRoi = $('resEvRoi'); evRoi.textContent = (ev.evRoiPct >= 0 ? '+' : '') + ev.evRoiPct.toFixed(1) + '%'; evRoi.classList.toggle('pos', ev.evRoiPct > 0); evRoi.classList.toggle('neg', ev.evRoiPct < 0);
      $('resBreakeven').textContent = ev.breakevenProb == null ? '—' : Math.round(ev.breakevenProb * 100) + '%';
      $('resBreakevenVal').textContent = ev.breakevenPsa10Value == null ? '—' : fmt(ev.breakevenPsa10Value, cur);
    } else {
      ['resPsa10Net', 'resPsa10Profit', 'resRoi', 'resEv', 'resEvRoi', 'resBreakeven', 'resBreakevenVal'].forEach(id => { $(id).textContent = '—'; });
    }
    $('popProBlock').classList.toggle('locked', !state.pro);
    $('calcProb').disabled = !state.pro;
    $('saveHint').textContent = tr('savedCount', { n: state.candidates.length, max: state.pro ? '∞' : T.FREE_SAVE_LIMIT });
    const tabCount = $('savedTabCount');
    tabCount.hidden = state.candidates.length === 0;
    tabCount.textContent = String(state.candidates.length);
  }

  function applyProduct(p) {
    const c = state.calc;
    c.title = String(p.title || '');
    c.price = Math.max(0, T.num(p.price));
    c.currency = T.normalizeCurrency(p.currency, state.settings.currency) || 'USD';
    c.platform = T.PLATFORMS[p.platform] ? p.platform : 'manual';
    c.feePct = state.settings.fees[c.platform] != null ? state.settings.fees[c.platform] : T.PLATFORMS[c.platform].feePct;
    c.multiplier = T.clamp(state.settings.psaMultiplier == null ? 3 : state.settings.psaMultiplier, 1, 10);
    c.psa10Value = T.round(c.price * c.multiplier, 2);
    c.psa10Linked = true;
    c.keyword = p.keyword || T.parseCardTitle(c.title).keyword;
    c.keywordAuto = true;
    c.url = p.url || '';
    syncCalcInputs();
    renderCalc();
  }

  async function loadFromActiveTab(alwaysToast) {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tab = tabs && tabs[0];
      if (tab && tab.id && !(tab.url && tab.url.startsWith(chrome.runtime.getURL('')))) {
        const reply = await new Promise(resolve => {
          try {
            chrome.tabs.sendMessage(tab.id, { type: 'GET_PRODUCT_INFO' }, r => {
              if (chrome.runtime.lastError) { resolve(null); return; }
              resolve(r == null ? null : r);
            });
          } catch (e) { resolve(null); }
        });
        if (reply && reply.ok && reply.product) {
          applyProduct(reply.product);
          if (alwaysToast) showToast(tr('loadedDetected'));
          return true;
        }
      }
    } catch (e) { /* ignore */ }
    if (alwaysToast) showToast(tr('noDetected'), true);
    return false;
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
      title: String(c.title || '').trim(),
      platform: c.platform,
      platformName: platformLabel(c.platform),
      url: c.url || '',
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
    if (!String(c.title || '').trim() || !(c.price > 0)) { showToast(tr('needTitlePrice'), true); return; }
    const s = await Store.loadState();
    state.license = s.license;
    state.pro = T.evaluateLicense(s.license).pro;
    const list = (s.candidates || []).slice();
    const cand = buildCandidate();
    const dupIdx = list.findIndex(x => x.title === cand.title && x.price === cand.price && x.currency === cand.currency && (x.url || '') === (cand.url || ''));
    if (dupIdx >= 0) {
      cand.id = list[dupIdx].id;
      cand.savedAt = list[dupIdx].savedAt || cand.savedAt;
      list[dupIdx] = cand;
    } else {
      if (!T.canSaveCandidate(list.length, state.pro)) {
        showToast(tr('saveFull'), true);
        renderCalc();
        return;
      }
      list.push(cand);
    }
    await Store.save('candidates', list);
    state.candidates = list;
    renderCalc();
    renderSaved();
    showToast(tr('savedToast'));
  }

  function doCompare(which) {
    const c = state.calc;
    let q = String(c.keyword || '').trim();
    if (!q) q = T.parseCardTitle(c.title || '').keyword;
    if (!q) { showToast(tr('needTitlePrice'), true); return; }
    const urls = T.searchUrls(q);
    if (urls[which]) openUrl(urls[which]);
  }

  /* ------------------------------------------------------------------ */
  /* Saved list & CSV                                                    */
  /* ------------------------------------------------------------------ */

  function renderSaved() {
    const list = state.candidates || [];
    $('savedCount').textContent = tr('savedCount', { n: list.length, max: state.pro ? '∞' : T.FREE_SAVE_LIMIT });
    $('exportHint').textContent = state.pro ? '' : tr('exportPro');
    $('exportCsv').classList.toggle('locked', !state.pro);
    const wrap = $('savedList');
    const empty = $('savedEmpty');
    empty.hidden = list.length > 0;
    if (!list.length) { wrap.innerHTML = ''; return; }
    const items = list.slice().reverse();
    wrap.innerHTML = items.map(it => {
      const cv = it.converted || {};
      const profit = it.psa10Profit != null ? it.psa10Profit : null;
      const profitCls = profit == null ? '' : (profit > 0 ? 'pos' : (profit < 0 ? 'neg' : ''));
      const fxLine = T.CURRENCIES.map(c => esc(fmt(cv[c], c))).join(' · ');
      return `<div class="saved-item" data-id="${esc(it.id)}">
        <div class="si-top">
          <span class="si-title" data-url="${esc(it.url || '')}" title="${esc(it.title)}">${esc(it.title)}</span>
          <button type="button" class="si-del" data-id="${esc(it.id)}">${esc(tr('remove'))}</button>
        </div>
        <div class="si-meta">
          <span>${esc(it.platformName || platformLabel(it.platform))}</span>
          <span><b>${esc(fmt(it.price, it.currency))}</b></span>
          <span>${tr('netPayout')}: <b>${esc(fmt(it.netBeforeGrading, it.currency))}</b></span>
          <span>${tr('psa10Profit')}: <b class="${profitCls}">${profit == null ? '—' : esc(fmt(profit, it.currency))}</b></span>
        </div>
        <div class="si-meta"><span>${fxLine}</span></div>
      </div>`;
    }).join('');
    wrap.querySelectorAll('.si-del').forEach(btn => {
      btn.addEventListener('click', () => deleteCandidate(btn.getAttribute('data-id')));
    });
    wrap.querySelectorAll('.si-title').forEach(el => {
      el.addEventListener('click', () => openUrl(el.getAttribute('data-url')));
    });
  }

  async function deleteCandidate(id) {
    const list = (state.candidates || []).filter(x => x.id !== id);
    await Store.save('candidates', list);
    state.candidates = list;
    renderCalc();
    renderSaved();
    showToast(tr('deletedToast'));
  }

  function exportCsv() {
    if (!T.canExportCsv(state.pro)) { showToast(tr('exportPro'), true); return; }
    const csv = T.candidatesToCSV(state.candidates, state.settings.lang);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tcg-profit-scanner-candidates-' + T.localDateKey() + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(tr('exportCsv'));
  }

  /* ------------------------------------------------------------------ */
  /* Deal targets                                                        */
  /* ------------------------------------------------------------------ */

  function syncDealInputs() {
    const d = state.settings.deal;
    const ae = document.activeElement;
    $('dealEnabled').checked = !!d.enabled;
    const curSel = $('dealCurrency'); if (curSel) curSel.value = d.currency;
    const max = $('dealMax'); if (max !== ae) max.value = T.csvNumber(d.maxPrice, d.currency);
    const disc = $('dealDiscount'); if (disc !== ae) disc.value = String(d.discountPct);
  }

  function renderRules() {
    const d = state.settings.deal;
    syncDealInputs();
    populateCurrencySelect('ruleCurrency', $('ruleCurrency').value || 'USD');
    const list = d.keywords || [];
    const wrap = $('ruleList');
    wrap.innerHTML = list.map((r, idx) => {
      const disc = r.discountPct != null ? (' · -' + r.discountPct + '%') : '';
      return `<div class="rule-item" data-idx="${idx}">
        <div class="ri-text"><b>${esc(r.keyword)}</b> · ≤ ${esc(fmt(r.maxPrice, r.currency))}${esc(disc)}</div>
        <button type="button" class="ri-del" data-idx="${idx}">${esc(tr('remove'))}</button>
      </div>`;
    }).join('');
    wrap.querySelectorAll('.ri-del').forEach(btn => {
      btn.addEventListener('click', () => removeRule(Number(btn.getAttribute('data-idx'))));
    });
    $('rulesEmpty').hidden = list.length > 0;
  }

  function flashDealSaved() {
    const el = $('dealSaved');
    el.textContent = tr('settingsSaved');
    if (state.dealSavedTimer) clearTimeout(state.dealSavedTimer);
    state.dealSavedTimer = setTimeout(() => { el.textContent = ''; }, 1600);
  }
  function saveDealsNow() {
    saveSettingsNow().then(flashDealSaved);
  }
  function saveDealsDebounced() {
    if (state.settingsTimer) clearTimeout(state.settingsTimer);
    state.settingsTimer = setTimeout(() => {
      state.settingsTimer = null;
      Store.save('settings', state.settings).then(flashDealSaved);
    }, 450);
  }

  function addRule() {
    const keyword = $('ruleKeyword').value.trim();
    const currency = $('ruleCurrency').value || 'USD';
    const maxPrice = Math.max(0, T.num($('ruleMax').value));
    if (!keyword || !(maxPrice > 0)) { showToast(tr('needTitlePrice'), true); return; }
    const d = state.settings.deal;
    d.keywords = (d.keywords || []).concat([{ keyword, currency, maxPrice, discountPct: null }]);
    $('ruleKeyword').value = '';
    $('ruleMax').value = '';
    saveDealsNow();
    renderRules();
    showToast(tr('ruleAdded'));
  }
  function removeRule(idx) {
    const d = state.settings.deal;
    d.keywords = (d.keywords || []).filter((_, i) => i !== idx);
    saveDealsNow();
    renderRules();
  }

  /* ------------------------------------------------------------------ */
  /* Pro license                                                         */
  /* ------------------------------------------------------------------ */

  function maskKey(key) {
    const k = String(key || '');
    if (k.length <= 8) return k;
    return k.slice(0, 4) + '…' + k.slice(-4);
  }

  function renderPro() {
    const pill = $('proStatusPill');
    const card = $('proStatusCard');
    pill.textContent = state.pro ? tr('proPlan') : tr('freePlan');
    pill.className = 'pill' + (state.pro ? ' green' : ' soft');
    card.classList.toggle('pro', state.pro);
    $('proStatusText').textContent = state.pro ? tr('statusPro') : tr('statusFree');
    const lic = state.license;
    $('proStatusSub').textContent = state.pro && lic && lic.key
      ? maskKey(lic.key) + (lic.checkedAt ? ' · ' + fmtDateTime(lic.checkedAt) : '')
      : tr('about');
    const keyInput = $('licenseKey');
    if (document.activeElement !== keyInput && lic && lic.key) keyInput.value = lic.key;
    $('licenseActivate').hidden = state.pro;
    $('licenseDeactivate').hidden = !state.pro;
    $('licenseActivate').disabled = state.licenseBusy;
  }

  async function activateLicense() {
    const key = $('licenseKey').value.trim();
    if (key.length < 8) { showToast(tr('licenseInvalid'), true); return; }
    state.licenseBusy = true;
    $('proStatusText').textContent = tr('statusChecking');
    $('licenseActivate').disabled = true;
    const reply = await sendMessage({ type: 'VERIFY_LICENSE', key });
    state.licenseBusy = false;
    if (reply && reply.ok && reply.record) {
      state.license = reply.record;
      state.pro = T.evaluateLicense(state.license).pro;
      renderAll();
      showToast(tr('licenseOk'));
      return;
    }
    const err = reply && reply.error;
    renderPro();
    if (err === 'network') showToast(tr('licenseError'), true);
    else showToast(tr('licenseInvalid'), true);
  }

  async function deactivateLicense() {
    await Store.save('license', null);
    state.license = null;
    state.pro = false;
    renderAll();
    showToast(tr('licenseDeactivated'));
  }

  /* ------------------------------------------------------------------ */
  /* Tabs & events                                                       */
  /* ------------------------------------------------------------------ */

  function switchTab(tab) {
    if (!['calculator', 'saved', 'deals', 'pro'].includes(tab)) tab = 'calculator';
    state.activeTab = tab;
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.getAttribute('data-tab') === tab ? 'true' : 'false'));
    document.querySelectorAll('.panel').forEach(p => { p.hidden = p.id !== 'tab-' + tab; });
    try { history.replaceState(null, '', '#' + tab); } catch (e) { /* ignore */ }
  }

  function renderAll() {
    applyI18n();
    renderCalc();
    renderSaved();
    renderRules();
    renderPro();
  }

  function bindEvents() {
    document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => switchTab(b.getAttribute('data-tab'))));

    $('langSelect').addEventListener('change', (e) => {
      state.settings.lang = I18N.normalizeLang(e.target.value);
      applyI18n();
      saveSettingsNow();
      renderSaved();
      renderRules();
      renderPro();
      renderCalc();
    });

    $('loadDetected').addEventListener('click', () => loadFromActiveTab(true));

    const c = () => state.calc;
    $('calcTitle').addEventListener('input', (e) => {
      c().title = e.target.value;
      if (c().keywordAuto) {
        c().keyword = T.parseCardTitle(c().title).keyword;
        const kw = $('calcKeyword');
        if (document.activeElement !== kw) kw.value = c().keyword;
      }
    });
    $('calcPrice').addEventListener('input', (e) => {
      c().price = Math.max(0, T.num(e.target.value));
      if (c().psa10Linked) {
        c().psa10Value = T.round(c().price * c().multiplier, 2);
        if (document.activeElement !== $('calcPsa10')) $('calcPsa10').value = T.csvNumber(c().psa10Value, c().currency);
      }
      renderCalc();
    });
    $('calcCurrency').addEventListener('change', (e) => {
      const from = c().currency;
      const to = T.normalizeCurrency(e.target.value, from);
      if (to === from) return;
      const conv = (v) => { const x = T.convert(v, from, to, state.fx.rates); return x == null ? v : T.round(x, 2); };
      c().price = conv(c().price);
      c().shipping = conv(c().shipping);
      c().psa10Value = conv(c().psa10Value);
      c().currency = to;
      state.settings.currency = to;
      saveSettingsDebounced();
      syncCalcInputs();
      renderCalc();
    });
    $('calcPlatform').addEventListener('change', (e) => {
      const id = e.target.value;
      if (!T.PLATFORMS[id]) return;
      c().platform = id;
      c().feePct = state.settings.fees[id] != null ? state.settings.fees[id] : T.PLATFORMS[id].feePct;
      const targetCur = T.PLATFORMS[id].currency || c().currency;
      if (targetCur !== c().currency) {
        const from = c().currency;
        const conv = (v) => { const x = T.convert(v, from, targetCur, state.fx.rates); return x == null ? v : T.round(x, 2); };
        c().price = conv(c().price);
        c().shipping = conv(c().shipping);
        c().psa10Value = conv(c().psa10Value);
        c().currency = targetCur;
      }
      syncCalcInputs();
      renderCalc();
    });
    $('calcFee').addEventListener('input', (e) => {
      c().feePct = T.clamp(T.num(e.target.value), 0, 100);
      state.settings.fees[c().platform] = c().feePct;
      saveSettingsDebounced();
      renderCalc();
    });
    $('calcShipping').addEventListener('input', (e) => {
      c().shipping = Math.max(0, T.num(e.target.value));
      state.settings.shipping = c().shipping;
      saveSettingsDebounced();
      renderCalc();
    });
    $('calcGrade').addEventListener('input', (e) => {
      c().gradingFeeUsd = Math.max(0, T.num(e.target.value));
      state.settings.gradingFeeUsd = c().gradingFeeUsd;
      saveSettingsDebounced();
      renderCalc();
    });
    $('calcPsa10').addEventListener('input', (e) => {
      c().psa10Value = Math.max(0, T.num(e.target.value));
      c().psa10Linked = false;
      if (c().price > 0) {
        c().multiplier = T.clamp(c().psa10Value / c().price, 1, 10);
        const el = $('calcMult');
        if (document.activeElement !== el) el.value = String(c().multiplier);
      }
      renderCalc();
    });
    $('calcMult').addEventListener('input', (e) => {
      c().multiplier = T.clamp(T.num(e.target.value), 1, 10);
      c().psa10Linked = true;
      c().psa10Value = T.round(c().price * c().multiplier, 2);
      state.settings.psaMultiplier = c().multiplier;
      saveSettingsDebounced();
      if (document.activeElement !== $('calcPsa10')) $('calcPsa10').value = T.csvNumber(c().psa10Value, c().currency);
      renderCalc();
    });
    $('calcProb').addEventListener('input', (e) => {
      c().prob10 = T.clamp(T.num(e.target.value), 0, 100);
      state.settings.prob10 = c().prob10;
      saveSettingsDebounced();
      renderCalc();
    });
    $('calcKeyword').addEventListener('input', (e) => { c().keyword = e.target.value; c().keywordAuto = false; });
    $('calcKwReset').addEventListener('click', () => {
      c().keyword = T.parseCardTitle(c().title || '').keyword;
      c().keywordAuto = true;
      $('calcKeyword').value = c().keyword;
    });
    document.querySelectorAll('.cmp-btn').forEach(btn => {
      btn.addEventListener('click', () => doCompare(btn.getAttribute('data-cmp')));
    });
    $('popUnlock').addEventListener('click', () => switchTab('pro'));
    $('calcSave').addEventListener('click', saveCandidate);
    $('refreshRates').addEventListener('click', async () => {
      const reply = await sendMessage({ type: 'REFRESH_RATES' });
      const fx = Store.normalizeFxReply(reply);
      if (fx) {
        state.fx = fx;
        renderCalc();
        showToast(reply && reply.error ? tr('fxError') : tr('fxRefreshed'), !!(reply && reply.error));
      } else showToast(tr('fxError'), true);
    });

    // Saved tab
    $('exportCsv').addEventListener('click', exportCsv);

    // Deals tab
    $('dealEnabled').addEventListener('change', (e) => { state.settings.deal.enabled = e.target.checked; saveDealsNow(); });
    $('dealCurrency').addEventListener('change', (e) => {
      const d = state.settings.deal;
      const from = d.currency;
      const to = T.normalizeCurrency(e.target.value, from);
      if (to !== from && d.maxPrice > 0) {
        const x = T.convert(d.maxPrice, from, to, state.fx.rates);
        if (x != null) d.maxPrice = T.round(x, 2);
      }
      d.currency = to;
      syncDealInputs();
      saveDealsNow();
      renderRules();
    });
    $('dealMax').addEventListener('input', (e) => { state.settings.deal.maxPrice = Math.max(0, T.num(e.target.value)); saveDealsDebounced(); });
    $('dealDiscount').addEventListener('input', (e) => { state.settings.deal.discountPct = T.clamp(T.num(e.target.value), 0, 99); saveDealsDebounced(); });
    $('ruleAdd').addEventListener('click', addRule);

    // Pro tab
    $('licenseActivate').addEventListener('click', activateLicense);
    $('licenseDeactivate').addEventListener('click', deactivateLicense);
    $('licenseKey').addEventListener('keydown', (e) => { if (e.key === 'Enter') activateLicense(); });
  }

  function onStorageChanged(keys, changes) {
    if (keys.includes('license')) {
      state.license = changes.license ? changes.license.newValue || null : null;
      state.pro = T.evaluateLicense(state.license).pro;
      renderCalc();
      renderSaved();
      renderPro();
    }
    if (keys.includes('candidates')) {
      state.candidates = changes.candidates ? changes.candidates.newValue || [] : [];
      renderCalc();
      renderSaved();
    }
    if (keys.includes('fxCache')) {
      state.fx = Store.fxFromCache(changes.fxCache ? changes.fxCache.newValue : null);
      renderCalc();
    }
    if (keys.includes('settings') && state.settingsTimer === null) {
      state.settings = Store.mergeSettings(changes.settings ? changes.settings.newValue : null);
      applyI18n();
      syncCalcInputs();
      renderCalc();
      renderRules();
      renderPro();
    }
  }

  async function init() {
    try {
      const s = await Store.loadState();
      state.settings = s.settings;
      state.candidates = s.candidates;
      state.license = s.license;
      state.pro = T.evaluateLicense(s.license).pro;
      state.fx = Store.fxFromCache(s.fxCache);
      const reply = await sendMessage({ type: 'GET_RATES' });
      const fx = Store.normalizeFxReply(reply);
      if (fx) state.fx = fx;
    } catch (e) { /* defaults */ }
    state.calc = defaultCalc();
    applyI18n();
    bindEvents();
    syncCalcInputs();
    renderAll();
    const hash = (location.hash || '').replace(/^#/, '');
    switchTab(hash || 'calculator');
    await loadFromActiveTab(false);
    renderCalc();
    Store.onChanged(onStorageChanged);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
