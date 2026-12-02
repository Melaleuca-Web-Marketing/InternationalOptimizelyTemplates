/*
 * Riverbend Price Display v1 — Base Price + Discount lines above the customer price.
 *
 * On category product cards and product detail pages, inserts a block ABOVE the
 * existing customer price:
 *
 *   Base Price      $189.00     (Red Label base price, struck through)
 *   Discount         $50.00     (base - customer price)
 *   Price                       (label for the existing customer price below it)
 *
 * The customer price itself is never changed — it is read from the rendered page,
 * so it always reflects whatever the pricing feature shows for that customer type.
 *
 * BASE PRICE DATA SOURCE (pluggable, TBD)
 *   1. "Base Price Data (JSON)" field  — placeholder source for now
 *   2. "Base Price Data URL" field     — optional; fetched JSON is merged over (1)
 *   3. window.rbBasePrices             — optional global, merged over both
 *      (lets another script/tag supply data later without editing the template)
 *   Shape (keyed by item number or URL slug):
 *      { "80125": 189.00, "80124": { "base": 219.00, "label": "Holiday Savings" } }
 *   A per-SKU "label" overrides the Discount Label (this is the "dynamic label" hook).
 *   Discount Label tokens: {percent} (e.g. "26%") and {amount} (e.g. "$50.00").
 *
 * SKU RESOLUTION
 *   Card:   item number in the card image URL (/products/80125h-...), else link slug.
 *   Detail: dataLayer detail product id, else "Item: 80125" text, else URL slug.
 *
 * ELIGIBILITY
 *   Only SKUs present in the data AND with base > customer price get the block.
 *   Anything else is left untouched (spec: only sale SKUs show base price/discount).
 *
 * A MutationObserver re-applies after re-renders (filter, sort, Load More, SPA nav).
 * Reset removes the observer and every node/attribute this script added.
 */
(function () {
  var cardSel   = (extension.cardSelector || 'article.m-rbProdCard').trim();
  var cardPriceSel = (extension.cardPriceSelector || '.m-rbProdCard__priceTwoLines').trim();
  var detailSel = (extension.detailPriceSelector || '.m-productDetailPrice').trim();
  var baseLabel = extension.baseLabel !== undefined ? String(extension.baseLabel) : 'Base Price';
  var discLabel = extension.discountLabel !== undefined ? String(extension.discountLabel) : 'Discount';
  var priceLabel = extension.priceLabel !== undefined ? String(extension.priceLabel) : 'Price';

  var MARK = 'data-rbpd';
  var PRICE_ATTR = 'data-rbpd-price';

  // Per-instance store (shared with reset)
  window.__ovw = window.__ovw || {};
  var key = String(extension.$instance);
  var store = window.__ovw[key] = window.__ovw[key] || {};
  if (store.observer) store.observer.disconnect();
  if (store.timer) clearTimeout(store.timer);
  if (store.poll) clearInterval(store.poll);
  removeAll();

  // ---- data source -------------------------------------------------------
  var data = {};
  function merge(src) {
    if (!src || typeof src !== 'object') return;
    for (var k in src) {
      if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
      var v = src[k];
      var base = typeof v === 'number' ? v : (v && typeof v === 'object' ? Number(v.base) : NaN);
      if (!(base > 0)) continue; // skips _note and bad entries
      data[k] = { base: base, label: v && typeof v === 'object' && v.label ? String(v.label) : '' };
    }
  }
  function loadJson(s) {
    try { merge(JSON.parse(s)); } catch (e) { /* ignore malformed JSON */ }
  }
  loadJson(extension.pricingJson || '{}');
  merge(window.rbBasePrices);

  var url = (extension.pricingUrl || '').trim();
  if (url && window.fetch) {
    fetch(url).then(function (r) { return r.json(); }).then(function (j) {
      merge(j);
      merge(window.rbBasePrices);
      run();
    }).catch(function () { /* leave placeholder data in place */ });
  }

  // ---- helpers -----------------------------------------------------------
  function text(el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }

  // "$1,017.99" -> 1017.99
  function parsePrice(s) {
    var m = (s || '').replace(/,/g, '').match(/\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : NaN;
  }

  function money(n) {
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function slugOf(href) {
    var parts = (href || '').split('?')[0].split('#')[0].split('/').filter(Boolean);
    return parts.length ? parts[parts.length - 1] : '';
  }

  function lookup(ids) {
    for (var i = 0; i < ids.length; i++) {
      if (ids[i] && data[ids[i]]) return data[ids[i]];
    }
    return null;
  }

  function cardIds(card) {
    var ids = [];
    var img = card.querySelector('img');
    var m = img && (img.getAttribute('src') || '').match(/\/products\/(\d+)/);
    if (m) ids.push(m[1]);
    var a = card.querySelector('a[href]');
    if (a) ids.push(slugOf(a.getAttribute('href')));
    return ids;
  }

  function detailIds() {
    var ids = [];
    var dl = window.dataLayer || [];
    for (var i = dl.length - 1; i >= 0; i--) {
      var d = dl[i] && dl[i].ecommerce && dl[i].ecommerce.detail;
      if (d && d.products && d.products[0] && d.products[0].id) { ids.push(String(d.products[0].id)); break; }
    }
    var m = text(document.querySelector('.o-productDetails__details, .o-productDetails')).match(/Item:\s*(\d+)/);
    if (m) ids.push(m[1]);
    ids.push(slugOf(location.pathname));
    return ids;
  }

  function row(cls, label, valueNode) {
    var r = document.createElement('div');
    r.className = 'rbpd__row ' + cls;
    var l = document.createElement('span');
    l.textContent = label;
    r.appendChild(l);
    if (valueNode) r.appendChild(valueNode);
    return r;
  }

  function build(entry, price) {
    var base = entry.base;
    var diff = base - price;
    var pct = Math.round((diff / base) * 100) + '%';
    var label = (entry.label || discLabel).replace('{percent}', pct).replace('{amount}', money(diff));

    var box = document.createElement('div');
    box.className = 'rbpd';
    box.setAttribute(MARK, '');
    box.setAttribute(PRICE_ATTR, String(price) + '|' + base);

    var baseVal = document.createElement('s');
    baseVal.textContent = money(base);
    box.appendChild(row('rbpd__base', baseLabel, baseVal));

    var discVal = document.createElement('span');
    discVal.textContent = money(diff);
    box.appendChild(row('rbpd__discount', label, discVal));

    if (priceLabel) box.appendChild(row('rbpd__price', priceLabel, null));
    return box;
  }

  // Insert, refresh, or remove the block in front of one price element
  function apply(priceBlock, ids, priceText) {
    if (!priceBlock || !priceBlock.parentNode) return;
    var existing = priceBlock.previousElementSibling;
    if (existing && !existing.hasAttribute(MARK)) existing = null;

    var price = parsePrice(priceText);
    var entry = lookup(ids);
    var eligible = entry && price > 0 && entry.base > price;

    if (!eligible) {
      if (existing) existing.parentNode.removeChild(existing);
      return;
    }
    if (existing && existing.getAttribute(PRICE_ATTR) === String(price) + '|' + entry.base) return;
    if (existing) existing.parentNode.removeChild(existing);
    priceBlock.parentNode.insertBefore(build(entry, price), priceBlock);
  }

  function run() {
    // Category cards
    var cards = document.querySelectorAll(cardSel);
    for (var i = 0; i < cards.length; i++) {
      var block = cards[i].querySelector(cardPriceSel);
      var priceEl = cards[i].querySelector('.m-rbProdCard__price.-primary') || block;
      apply(block, cardIds(cards[i]), text(priceEl));
    }
    // Detail page
    var detail = document.querySelector(detailSel);
    if (detail) {
      var dPrice = detail.querySelector('.m-productDetailPrice__primaryPrice') || detail;
      apply(detail, detailIds(), text(dPrice));
    }
  }

  function removeAll() {
    var nodes = document.querySelectorAll('[' + MARK + ']');
    for (var i = 0; i < nodes.length; i++) nodes[i].parentNode.removeChild(nodes[i]);
  }

  // ---- go ----------------------------------------------------------------
  run();

  // Watch the whole document, not #mainContent: Optimizely runs before the page finishes
  // rendering, and if the app replaces #mainContent the observer would be left watching a
  // detached node. Debounced so our own insertions settle in one extra no-op pass.
  store.observer = new MutationObserver(function () {
    if (store.timer) clearTimeout(store.timer);
    store.timer = setTimeout(run, 50);
  });
  store.observer.observe(document.documentElement, { childList: true, subtree: true });

  // Safety net during initial load: retry every 500ms for up to 20s
  var tries = 0;
  store.poll = setInterval(function () {
    run();
    if (++tries >= 40) { clearInterval(store.poll); store.poll = null; }
  }, 500);
})();
