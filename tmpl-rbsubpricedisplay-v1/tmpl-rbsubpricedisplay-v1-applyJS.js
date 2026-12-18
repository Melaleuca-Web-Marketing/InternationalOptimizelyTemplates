/*
 * Riverbend Subscription Price Display v1 — Regular Price + segment Discount + "Your price:" on the
 * subscription page's bundle cards (/subscription?step=Choose).
 *
 * Separate from tmpl-rbpricedisplay (category pages); both can run on the site at the same time
 * (own owner key, markers and class prefix).
 *
 * PAGE
 *   Cards: article.m-rbProdCard.-subscriptionPage[data-productid = 1-month SKU]. The customer price is only
 *   in the FREQUENCY dropdown's option text ("Every 1 Month - $103.00"). Each frequency is its own SKU; the
 *   page's inline JSON #riverbend-subscriptionProducts maps them:
 *     Data.Products[].Product.Sku (1 month), .MonthTwoProduct.Sku (2), .MonthThreeProduct.Sku (3)
 *   Option values 1/2/3 select the frequency.
 *
 * DISPLAY (v1.2: inserted right below the Frequency dropdown, above the Select button), for the selected frequency:
 *     Regular Price $125.00
 *     Your Melaleuca Subscriber Discount $22.00 [tag]
 *     Your price: $103.00            (the template's own element; the dropdown can't be styled)
 *   Re-renders when the frequency changes. Shown only when base > price.
 *
 * DROPDOWN SAVINGS (v1.1, "Show savings in the Frequency dropdown", off by default)
 *   Each option with a discount gets "{text} (Save {amount})": "Every 1 Month - $103.00 (Save $47.00)".
 *   Plain text (a native dropdown can't be styled). The option's existing text node is edited in place and
 *   its original text kept in data-rbsub-orig, so prices are always read from the site's text and reset
 *   restores it. If the app rewrites an option, the new text is taken as the original.
 *
 * BASE PRICES: "Base Price Data (JSON)" keyed by frequency SKU: { "80110": 125, "80111": 133 }
 *   or { "80110": { "base": 125, "label": "optional full discount label" } }. 0 / blank = not shown.
 *
 * SEGMENTS / LOCALIZATION: same rules and fields as tmpl-rbpricedisplay (dataLayer customerPriceType +
 *   hasRiverbendSubscription; uiCulture for language; Segment settings tag/hide; Locale text JSON).
 *
 * A delegated change listener (frequency), a MutationObserver (Vue re-renders, step changes) and a short
 * retry loop re-apply. Reset removes the listener, observer, timers, blocks and injected style.
 */
(function () {
  function str(v, d) { return v === undefined || v === null ? d : String(v); }
  function safeCss(v, d) { return /^[#\w\s().,%-]+$/.test(str(v, '')) ? String(v).trim() : d; }

  var cardSel   = str(extension.cardSelector, 'article.m-rbProdCard.-subscriptionPage').trim();
  var selectSel = str(extension.selectSelector, 'select.m-rbProdCard__select').trim();
  var dataId    = str(extension.dataScriptId, 'riverbend-subscriptionProducts').trim();

  var showIcon = extension.showIcon !== 'no';
  var iconType = extension.iconType === 'tag' ? 'tag' : 'tags';
  var strike   = extension.strikeBase === 'yes';
  // v1.1: add the discount to each Frequency option ("Every 1 Month - $103.00 (Save $47.00)"); off by default
  var optSaveOn = extension.optionSaveEnabled === 'on';
  var EN = {
    base:     str(extension.baseLabel, 'Regular Price'),
    discount: str(extension.discountLabel, 'Your {tag} Discount'),
    noTag:    str(extension.discountLabelNoTag, 'Discount'),
    price:    str(extension.priceLabel, 'Your price:'),
    optSave:  str(extension.optionSaveFormat, '{text} (Save {amount})')
  };
  var STYLE = {
    base:     safeCss(extension.baseColor, '#252525'),
    discount: safeCss(extension.discountColor, '#c00000'),
    label:    safeCss(extension.labelColor, '#252525'),
    icon:     safeCss(extension.iconColor, '#E01010'),
    price:    safeCss(extension.priceColor, '#30862D'),
    font:     safeCss(extension.fontSize, '16px')
  };

  var VERSION = '1.2.0';
  var debug   = extension.debug === 'on';
  function log() {
    if (debug && window.console) console.log.apply(console, ['[rbsub]'].concat([].slice.call(arguments)));
  }
  function warn(msg) { if (window.console) console.warn('[rbsub] ' + msg); }

  // Parse a JSON template field; a typo is reported instead of silently showing nothing
  function parseJson(field, d) {
    var s = str(extension[field], '');
    if (!s.trim()) return d;
    try { return JSON.parse(s) || d; } catch (e) {
      warn('Invalid JSON in template field "' + field + '": ' + e.message);
      return d;
    }
  }

  var memberKey = str(extension.memberKey, 'customerPriceType').trim();
  var subKey    = str(extension.subscriberKey, 'hasRiverbendSubscription').trim();
  function norm(v) { return String(v).trim().toLowerCase(); }
  function list(s) { return str(s, '').split(',').map(norm).filter(Boolean); }
  var memberVals = list(extension.memberValues === undefined ? 'Preferred' : extension.memberValues);
  var subVals    = list(extension.subscriberValues === undefined ? 'true' : extension.subscriberValues);
  var segCfg    = parseJson('segmentJson', {});
  var localeCfg = parseJson('localeJson', {});

  function pick(o, k, d) { return o && o[k] !== undefined && o[k] !== null ? String(o[k]) : d; }
  function textFor(lang) {
    var o = lang !== 'en' && localeCfg[lang] && typeof localeCfg[lang] === 'object' ? localeCfg[lang] : null;
    return {
      base:     pick(o, 'baseLabel', EN.base),
      discount: pick(o, 'discountLabel', EN.discount),
      noTag:    pick(o, 'discountLabelNoTag', EN.noTag),
      price:    pick(o, 'priceLabel', EN.price),
      optSave:  pick(o, 'optionSaveFormat', EN.optSave),
      tags:     o && o.tags && typeof o.tags === 'object' ? o.tags : null
    };
  }

  var MARK = 'data-rbsub';
  var STYLE_MARK = 'data-rbsub-style';
  var SIG_ATTR = 'data-rbsub-sig';
  var ORIG_ATTR = 'data-rbsub-orig'; // on a Frequency option: the site's own text
  var SET_ATTR = 'data-rbsub-set';   // on a Frequency option: the text this template wrote

  // Per-instance store (shared with reset)
  window.__ovw = window.__ovw || {};
  var key = String(extension.$instance);

  // One copy per page: two active copies would keep replacing each other's block
  var owner = window.__rbsubOwner;
  if (owner && owner !== key && window.__ovw[owner]) {
    warn('Another copy of this template (' + owner + ') is already active on this page; this copy (' + key + ') will not run.');
    return;
  }
  window.__rbsubOwner = key;

  var store = window.__ovw[key] = window.__ovw[key] || {};
  if (store.observer) store.observer.disconnect();
  if (store.timer) clearTimeout(store.timer);
  if (store.poll) clearInterval(store.poll);
  if (store.onChange) document.removeEventListener('change', store.onChange, true);
  store.styleLang = null;
  store.logged = {};
  store.ctx = '';
  store.map = null;
  store.mapSrc = null;
  removeAll();

  // ---- base prices ---------------------------------------------------------
  var data = {};
  (function (src) {
    for (var k in src) {
      if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
      var v = src[k];
      var base = typeof v === 'number' ? v : (v && typeof v === 'object' ? Number(v.base) : NaN);
      if (!(base > 0)) continue; // skips _note, 0 placeholders and bad entries
      data[k] = { base: base, label: v && typeof v === 'object' && v.label ? v.label : '' };
    }
  })(parseJson('pricingJson', {}));

  // ---- helpers -------------------------------------------------------------
  function text(el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function money(n) {
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  // "Every 1 Month - $103.00" -> 103 (the last $ amount; the frequency number is not a price)
  function optionPrice(s) {
    var m = (s || '').replace(/,/g, '').match(/\$\s*\d+(?:\.\d+)?/g);
    return m ? parseFloat(m[m.length - 1].replace(/[^\d.]/g, '')) : NaN;
  }

  function dlValue(k) {
    var dl = window.dataLayer || [];
    for (var i = dl.length - 1; i >= 0; i--) {
      if (dl[i] && typeof dl[i] === 'object' && k in dl[i]) return dl[i][k];
    }
    return undefined;
  }
  function currentLang() {
    var c = dlValue('uiCulture');
    var s = c ? String(c) : (document.documentElement.lang || 'en');
    return s.toLowerCase().slice(0, 2) || 'en';
  }
  function segment() {
    var m = dlValue(memberKey);
    if (m === undefined || m === null || m === '') return 'unknown';
    var isMember = memberVals.indexOf(norm(m)) > -1;
    var s = dlValue(subKey);
    var isSub = s !== undefined && s !== null && subVals.indexOf(norm(s)) > -1;
    return (isMember ? 'member' : 'direct') + '-' + (isSub ? 'sub' : 'nonsub');
  }

  // Frequency SKUs from the page's inline product data: { "80110": { "1": "80110", "2": "80111", "3": "80184" } }
  function skuMap() {
    var src = document.getElementById(dataId);
    if (!src) return null;
    if (store.map && store.mapSrc === src) return store.map;
    var map = {};
    try {
      var prods = (JSON.parse(src.textContent).Data || {}).Products || [];
      for (var i = 0; i < prods.length; i++) {
        var p = prods[i] && prods[i].Product;
        if (!p || !p.Sku) continue;
        map[String(p.Sku)] = {
          '1': String(p.Sku),
          '2': p.MonthTwoProduct && p.MonthTwoProduct.Sku ? String(p.MonthTwoProduct.Sku) : '',
          '3': p.MonthThreeProduct && p.MonthThreeProduct.Sku ? String(p.MonthThreeProduct.Sku) : ''
        };
      }
    } catch (e) {
      warn('Could not read the subscription product data (#' + dataId + '): ' + e.message);
      map = {};
    }
    store.map = map;
    store.mapSrc = src;
    log('Frequency SKUs for', Object.keys(map).length, 'products');
    return map;
  }

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  }

  function icon() {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'rbsub__icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(NS, 'path');
    if (iconType === 'tag') {
      p.setAttribute('d', 'M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58.55 0 1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41 0-.55-.23-1.06-.59-1.42zM5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7z');
    } else {
      // double tag (same icon as the bundle display)
      svg.setAttribute('viewBox', '2 4 19.5 15');
      p.setAttribute('fill-rule', 'evenodd');
      p.setAttribute('d', 'M2 4h7.5l8.5 8.5-6.5 6.5L2 9.5z M5.5 6a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3z M11 4h2l8.5 8.5-6.5 6.5-1-1 5.5-5.5z');
    }
    svg.appendChild(p);
    return svg;
  }

  function discountText(v, tag, L, lang) {
    var pct = Math.round((v.discNum / v.baseNum) * 100) + '%';
    var skuLabel = v.label && typeof v.label === 'object' ? (v.label[lang] || v.label.en || '') : v.label;
    var t = skuLabel || ((!tag && L.noTag) ? L.noTag : L.discount);
    t = tag ? t.replace(/\{tag\}/g, tag) : t.replace(/\[\{tag\}\]\s*/g, '').replace(/\{tag\}\s*/g, '');
    return t.replace(/\{percent\}/g, pct).replace(/\{amount\}/g, v.disc).trim();
  }

  // Log a card's outcome only when it changes (the observer re-runs often)
  function report(id, msg) {
    if (store.logged[id] === msg) return;
    store.logged[id] = msg;
    log('card', id, '—', msg);
  }

  // Regular Price / Discount [tag] / Your price:  (same look as the bundle cards' final layout)
  function build(v, tag, L, lang) {
    var box = el('div', 'rbsub' + (strike ? '' : ' rbsub--nostrike'));
    box.setAttribute(MARK, '');
    box.setAttribute(SIG_ATTR, v.sig);
    var bRow = el('div', 'rbsub__row rbsub__base');
    if (L.base) bRow.appendChild(el('span', 'rbsub__lbl', L.base));
    bRow.appendChild(el('s', 'rbsub__val', v.base));
    var dRow = el('div', 'rbsub__row rbsub__discount');
    dRow.appendChild(el('span', 'rbsub__lbl', discountText(v, tag, L, lang)));
    var amt = el('span', 'rbsub__amt');
    amt.appendChild(el('span', 'rbsub__val', v.disc));
    if (showIcon) amt.appendChild(icon());
    dRow.appendChild(amt);
    var pRow = el('div', 'rbsub__row rbsub__price');
    if (L.price) pRow.appendChild(el('span', 'rbsub__lbl', L.price));
    pRow.appendChild(el('span', 'rbsub__val', v.price));
    box.appendChild(bRow);
    box.appendChild(dRow);
    box.appendChild(pRow);
    return box;
  }

  // ---- dropdown "Save $X" (v1.1) -------------------------------------------
  // The site's option text, without our addition. The text node is edited in place (not replaced) so the
  // app's own later updates still land; if its text no longer matches what we wrote, the app changed it.
  function optNode(opt) {
    return opt.childNodes.length === 1 && opt.firstChild.nodeType === 3 ? opt.firstChild : null;
  }
  function origText(opt) {
    var cur = opt.textContent;
    if (!optSaveOn) return cur; // setting off: never mark the site's options
    if (opt.hasAttribute(SET_ATTR) && opt.getAttribute(SET_ATTR) === cur) return opt.getAttribute(ORIG_ATTR);
    opt.setAttribute(ORIG_ATTR, cur);
    opt.removeAttribute(SET_ATTR);
    return cur;
  }
  function setOptText(opt, orig, want) {
    if (opt.textContent === want) return;
    var n = optNode(opt);
    if (!n) return; // unexpected markup: leave the site's option alone
    n.nodeValue = want;
    if (want === orig) { opt.removeAttribute(SET_ATTR); opt.removeAttribute(ORIG_ATTR); }
    else { opt.setAttribute(ORIG_ATTR, orig); opt.setAttribute(SET_ATTR, want); }
  }
  function restoreOptions() {
    var opts = document.querySelectorAll('option[' + ORIG_ATTR + ']');
    for (var i = 0; i < opts.length; i++) {
      var o = opts[i], n = optNode(o);
      if (n && o.getAttribute(SET_ATTR) === o.textContent) n.nodeValue = o.getAttribute(ORIG_ATTR);
      o.removeAttribute(SET_ATTR);
      o.removeAttribute(ORIG_ATTR);
    }
  }

  // What to show for one frequency: { v } or { reason }
  function decide(pid, map, freq, price, seg, segSettings) {
    // Frequency SKU: inline product data; without it only the 1-month SKU (data-productid) is known
    var sku = map && map[pid] ? map[pid][freq] : (freq === '1' ? pid : '');
    var id = pid + '@' + freq + (sku && sku !== pid ? '=' + sku : '');
    if (!sku) return { id: id, reason: 'skipped: no SKU for frequency ' + freq };
    var entry = data[sku];
    if (!entry) return { id: id, reason: 'skipped: no base price in data' };
    if (!(price > 0)) return { id: id, reason: 'skipped: price not found in the frequency option' };
    if (entry.base <= price) return { id: id, reason: 'skipped: base ' + money(entry.base) + ' is not above price ' + money(price) };
    if (segSettings.hide === true) return { id: id, reason: 'skipped: segment ' + seg + ' is set to hide' };
    return { id: id, v: {
      base: money(entry.base), disc: money(entry.base - price), price: money(price),
      baseNum: entry.base, discNum: entry.base - price, label: entry.label
    } };
  }

  function applyCard(card, map, seg, segSettings, tag, L, lang) {
    var existing = card.querySelector('[' + MARK + ']');
    var pid = card.getAttribute('data-productid') || '';
    var select = card.querySelector(selectSel);
    // v1.2: the block goes right after the Frequency dropdown (inside its group), above the Select button
    var anchor = select && (select.closest('.m-rbProdCard__selectWrapper') || select);
    var host = anchor && anchor.parentNode;
    if (!host) {
      report(pid || '?', 'skipped: card layout not found');
      if (existing) existing.parentNode.removeChild(existing);
      return;
    }
    var freq = String(select.value || '1');
    var sel = null;

    for (var i = 0; i < select.options.length; i++) {
      var opt = select.options[i];
      var orig = origText(opt);
      var res = decide(pid, map, String(opt.value), optionPrice(orig), seg, segSettings);
      if (String(opt.value) === freq) sel = res;
      // "Every 1 Month - $103.00 (Save $47.00)" — only options that have a discount
      var want = optSaveOn && res.v && L.optSave ? L.optSave.replace(/\{text\}/g, orig).replace(/\{amount\}/g, res.v.disc) : orig;
      setOptText(opt, orig, want);
    }

    if (!sel || !sel.v) {
      report(sel ? sel.id : pid + '@' + freq, sel ? sel.reason : 'skipped: selected frequency not found');
      if (existing) existing.parentNode.removeChild(existing);
      return;
    }
    var v = sel.v;
    v.sig = [v.base, v.disc, v.price, seg, lang, freq].join('|');
    report(sel.id, 'shown: base ' + v.base + ', price ' + v.price + ', discount ' + v.disc);
    if (existing && existing.getAttribute(SIG_ATTR) === v.sig && existing.previousElementSibling === anchor) return;
    if (existing) existing.parentNode.removeChild(existing);
    host.insertBefore(build(v, tag, L, lang), anchor.nextSibling);
  }

  function run() {
    var cards = document.querySelectorAll(cardSel);
    if (!cards.length) return;
    var seg = segment();
    var segSettings = segCfg[seg] || segCfg['default'] || {};
    var lang = currentLang();
    var L = textFor(lang);
    var tag = L.tags ? (L.tags[seg] !== undefined ? String(L.tags[seg]) : '')
                     : (lang !== 'en' && localeCfg[lang] ? '' : (segSettings.tag ? String(segSettings.tag) : ''));
    if (store.styleLang !== lang) { store.styleLang = lang; injectStyle(); }
    var ctx = seg + '|' + lang;
    if (store.ctx !== ctx) {
      store.ctx = ctx;
      log('v' + VERSION + ' segment=' + seg + ' lang=' + lang + ' tag="' + tag + '" basePrices=' + Object.keys(data).length);
    }
    var map = skuMap();
    if (!map) report('data', 'no #' + dataId + ' on the page; only 1-month SKUs can be matched');
    for (var i = 0; i < cards.length; i++) applyCard(cards[i], map, seg, segSettings, tag, L, lang);
  }

  // Colors and font size as CSS variables (the static CSS uses them)
  function injectStyle() {
    var old = document.querySelectorAll('[' + STYLE_MARK + ']');
    for (var i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
    var s = document.createElement('style');
    s.setAttribute(STYLE_MARK, '');
    s.textContent = '.rbsub{--rbsub-base-color:' + STYLE.base + ';--rbsub-discount-color:' + STYLE.discount +
      ';--rbsub-label-color:' + STYLE.label + ';--rbsub-icon-color:' + STYLE.icon + ';--rbsub-price-color:' + STYLE.price +
      ';--rbsub-font-size:' + STYLE.font + ';}';
    document.head.appendChild(s);
  }

  function removeAll() {
    var nodes = document.querySelectorAll('[' + MARK + '],[' + STYLE_MARK + ']');
    for (var i = 0; i < nodes.length; i++) nodes[i].parentNode.removeChild(nodes[i]);
    restoreOptions();
  }

  // ---- go ------------------------------------------------------------------
  run();

  // Frequency change: update right away (capture phase, so it runs even if the app stops propagation)
  store.onChange = function (e) {
    if (e.target && e.target.matches && e.target.matches(selectSel)) run();
  };
  document.addEventListener('change', store.onChange, true);

  // Vue re-renders and step changes
  store.observer = new MutationObserver(function () {
    if (store.timer) clearTimeout(store.timer);
    store.timer = setTimeout(run, 50);
  });
  store.observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  // Safety net during initial load (dataLayer values can arrive late): retry for up to 20s
  var tries = 0;
  store.poll = setInterval(function () {
    run();
    if (++tries >= 40) { clearInterval(store.poll); store.poll = null; }
  }, 500);
})();
