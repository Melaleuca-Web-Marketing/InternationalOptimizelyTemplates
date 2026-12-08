/*
 * Riverbend Price Display v2 — Base Price + Discount above the customer price,
 * controlled by customer segment.
 *
 * Inserts a block ABOVE the existing customer price on category cards and
 * product detail pages. The customer price itself is never changed — it is read
 * from the rendered page, so it always reflects the pricing feature.
 *
 * SEGMENT (customer type x subscription status)
 *   Read from the dataLayer (newest value wins):
 *     Member key      (default customerPriceType)       value in "Member values" => member, else direct
 *     Subscriber key  (default hasRiverbendSubscription) value in "Subscriber values" => sub, else nonsub
 *   Segment names: member-sub, member-nonsub, direct-sub, direct-nonsub.
 *   If the member key is not in the dataLayer yet, the segment is "unknown".
 *   "Segment settings" JSON sets, per segment:  tag (text for [{tag}]), hide (true = show nothing).
 *   Lookup falls back to "default" when a segment has no entry.
 *   The base price is the same for every segment (Red Label base); only the customer price
 *   varies, and it comes from the page. If a segment's price equals the base price there
 *   is no discount, and nothing is shown.
 *
 * BASE PRICE DATA SOURCE (pluggable, TBD)
 *   1. "Base Price Data (JSON)" field  — placeholder source for now
 *   2. "Base Price Data URL" field     — optional; fetched JSON is merged over (1)
 *   3. window.rbBasePrices             — optional global, merged over both
 *   Shape (keyed by item number or URL slug):
 *      { "80125": 189.00, "80124": { "base": 219.00, "label": "Holiday Savings {percent}" } }
 *   A per-SKU "label" replaces the whole discount label.
 *
 * LAYOUTS
 *   final (default):    Regular Price $1,000.00
 *                       Your Member Discount $171.00 [tag]     (amount in discount color, icon trailing)
 *                       Your price: $829.00     (label before the existing price + price color, by CSS)
 *   compact:  $1,000.00 Regular Price
 *                       [tag] $171.00 Your Member & Subscriber Discount
 *                       $829.00 Your Price      (label added to the existing price by CSS)
 *   mockup:  [tag icon] [Subscriber] Discount $50.00
 *            $250.00 Regular Price        (struck, small trailing label)
 *            $139.00 Sales Price          (label added to the existing price by CSS)
 *   stacked: label left / value right rows, then a "Price" caption above the existing price.
 *
 * LOCALIZATION (enUS / esUS)
 *   Language = dataLayer uiCulture ("es-US" -> es), else <html lang>. English uses the normal fields.
 *   "Locale text" JSON: { "es": { discountLabel, discountLabelNoTag, cardBaseLabel, cardPriceLabel,
 *   detailBaseLabel, detailPriceLabel, tags: { member-sub, member-nonsub, direct-sub, direct-nonsub } } }.
 *   A per-SKU "label" in the price data may also be { "en": "...", "es": "..." }.
 *   Re-renders when the language changes. Numbers stay en-US ($1,000.00) for both.
 *
 * MULTI-OPTION PRODUCTS (price shown as a range, e.g. "$228.00 - $291.00")
 *   The option SKUs come from the category API (cards; fetched once per page, only when a card
 *   shows a range) or the page's embedded product data (detail pages). Every option needs a base
 *   in the price data. Shows "Regular Price $258.00 - $329.00" and a discount range pairing lowest
 *   price with lowest base and highest with highest. If the options can't be resolved, the block
 *   is hidden rather than showing one option's base against the whole range.
 *   Once an option is selected on the detail page, its single price and item number are used.
 *
 * SKU RESOLUTION
 *   Card:   item number in the card image URL (/products/80125h-...), else link slug.
 *   Detail: dataLayer detail product id, else "Item: 80125" text, else product image URL, else URL slug.
 *
 * ADD-ONS (v3.0.0)
 *   SKUs in "Add-on Regular Prices" ({ "80252": 64 }) are priced the same for every customer and
 *   ignore segment settings. Cards and detail pages show "Regular Price $64.00" in black above the
 *   site's price, which is labelled "Black Friday Sale Price:" (own line) and shown in the sale color.
 *   Shelf cards show the compact "Regular Price $64.00" line and the sale-colored price.
 *   Shown only when the regular price is above the site's price. Bundle pricing is unchanged.
 *
 *   v3.0.2: with add-on prices set, category cards wait (max 3s) for the category API SKU lookup so
 *   bundle and add-on blocks appear in the same pass; the lookup is cached in sessionStorage for 30 min.
 *
 * ADD-ON STYLE (v4.0.0)
 *   "Add-on Style" = Black Friday (default, the v3 display above) or Simple. Simple applies only to
 *   category cards on pages whose path contains one of "Simple add-on pages" (default /holiday-gifting)
 *   and whose SKU is in "Simple add-on cards". The card shows NAME (uppercase) / "Min. 6 oz each" /
 *   the site's own price (from ERP) and the Select button; the long title and "1 item" are hidden.
 *   No price data is used, and "Add-on Regular Prices" is ignored in this style. Name and weight come
 *   from the card title ("...: Filet Mignon Steak - 6 oz") unless set per SKU.
 *
 * ADD TO CART SHELF ("You May Also Like", v2.4.0)
 *   Off by default ("Show on Add to Cart shelf"). When on, shelf cards (one card per SKU, item
 *   number in data-productid) get one compact line above the price: struck base + "Save $X" + tag
 *   icon, and the price turns the price color. Uses the same Base Price Data and segment hide rules.
 *   "Save" text: "Shelf: Save label" field, or "shelfSaveLabel" in Locale text for other languages.
 *
 * SAFETY / QA
 *   Only one copy of the template runs per page; a second active copy logs a warning and exits.
 *   Invalid JSON in any field, or a failed price URL, is reported with console.warn.
 *   "Debug logging" = on logs the segment/language and, per price block, why it was shown or skipped.
 *
 * A MutationObserver on the document (elements, text and image src changes) plus a short retry
 * loop re-apply after renders. Reset removes the observer, timers, inserted nodes and injected style.
 */
(function () {
  function str(v, d) { return v === undefined || v === null ? d : String(v); }
  function safeCss(v, d) { return /^[#\w\s().,%-]+$/.test(str(v, '')) ? String(v).trim() : d; }

  var cardSel      = str(extension.cardSelector, 'article.m-rbProdCard').trim();
  var cardPriceSel = str(extension.cardPriceSelector, '.m-rbProdCard__priceTwoLines').trim();
  var detailSel    = str(extension.detailPriceSelector, '.m-productDetailPrice').trim();
  // Add to Cart shelf ("You May Also Like"): off unless turned on; compact one-line display
  var shelfOn      = extension.shelfEnabled === 'on';
  var shelfSel     = str(extension.shelfCardSelector, '.o-featuredProducts.-shelf article.m-rbProdCard').trim();
  var shelfSave    = str(extension.shelfSaveLabel, 'Save');
  // Add-ons (v3): one regular price for everyone; the site's price is shown as the sale price
  var addOnRegLabel  = str(extension.addOnRegularLabel, 'Regular Price');
  var addOnSaleLabel = str(extension.addOnSaleLabel, 'Black Friday Sale Price:');
  // Add-on style (v4): "blackfriday" = v3 Regular Price + sale price; "simple" = name, weight and the
  // site's price on category cards only (price comes from ERP, no price data needed)
  var addOnStyle = extension.addOnStyle === 'simple' ? 'simple' : 'blackfriday';
  var simplePaths = str(extension.simpleAddOnPaths, '/holiday-gifting').split(',')
    .map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
  var simpleNameFmt = str(extension.simpleNameFormat, '{name}(s)');
  var simpleWeightFmt = str(extension.simpleWeightFormat, 'Min. {weight} each');

  var layout    = ['stacked', 'mockup', 'compact'].indexOf(extension.layout) > -1 ? extension.layout : 'final';
  var rowOrder  = extension.rowOrder === 'discount-first' ? 'discount-first' : 'base-first';
  var discLabel = str(extension.discountLabel, 'Your {tag} Discount');
  var discLabelNoTag = str(extension.discountLabelNoTag, 'Discount');
  var showIcon  = extension.showIcon !== 'no';
  var iconType  = extension.iconType === 'tag' ? 'tag' : 'tags';
  var strike    = extension.strikeBase === 'yes';
  var LABELS = {
    card:   { base: str(extension.cardBaseLabel, 'Regular Price'),    price: str(extension.cardPriceLabel, 'Your price:') },
    detail: { base: str(extension.detailBaseLabel, 'Regular Price'),  price: str(extension.detailPriceLabel, 'Your price:') }
  };
  var STYLE = {
    base:     safeCss(extension.baseColor, '#252525'),
    discount: safeCss(extension.discountColor, '#c00000'),
    label:    safeCss(extension.labelColor, '#252525'),
    icon:     safeCss(extension.iconColor, '#E01010'),
    price:    safeCss(extension.priceColor, '#30862D'),
    sale:     safeCss(extension.addOnSaleColor, '#c00000'),
    font:     safeCss(extension.fontSize, '16px')
  };

  var VERSION = '4.0.1';
  var debug   = extension.debug === 'on';

  function log() {
    if (debug && window.console) console.log.apply(console, ['[rbpd]'].concat([].slice.call(arguments)));
  }
  function warn(msg) { if (window.console) console.warn('[rbpd] ' + msg); }

  // Parse a JSON template field; a typo is reported instead of silently showing nothing
  function parseJson(field, d) {
    var s = str(extension[field], '');
    if (!s.trim()) return d;
    try { return JSON.parse(s) || d; } catch (e) {
      warn('Invalid JSON in template field "' + field + '": ' + e.message);
      return d;
    }
  }

  var memberKey  = str(extension.memberKey, 'customerPriceType').trim();
  var subKey     = str(extension.subscriberKey, 'hasRiverbendSubscription').trim();
  function norm(v) { return String(v).trim().toLowerCase(); }
  function list(s) { return str(s, '').split(',').map(norm).filter(Boolean); }
  var memberVals = list(extension.memberValues === undefined ? 'Preferred' : extension.memberValues);
  var subVals    = list(extension.subscriberValues === undefined ? 'true' : extension.subscriberValues);

  var segCfg = parseJson('segmentJson', {});

  // Localization: language comes from the dataLayer uiCulture (e.g. "es-US"), else <html lang>.
  // "Locale text" JSON overrides the English labels per 2-letter language code.
  var localeCfg = parseJson('localeJson', {});

  function pick(o, k, d) { return o && o[k] !== undefined && o[k] !== null ? String(o[k]) : d; }
  function textFor(lang) {
    var o = lang !== 'en' && localeCfg[lang] && typeof localeCfg[lang] === 'object' ? localeCfg[lang] : null;
    return {
      discount: pick(o, 'discountLabel', discLabel),
      noTag:    pick(o, 'discountLabelNoTag', discLabelNoTag),
      shelfSave: pick(o, 'shelfSaveLabel', shelfSave),
      addOnReg:  pick(o, 'addOnRegularLabel', addOnRegLabel),
      addOnSale: pick(o, 'addOnSaleLabel', addOnSaleLabel),
      simpleName:   pick(o, 'simpleNameFormat', simpleNameFmt),
      simpleWeight: pick(o, 'simpleWeightFormat', simpleWeightFmt),
      card:   { base: pick(o, 'cardBaseLabel', LABELS.card.base),     price: pick(o, 'cardPriceLabel', LABELS.card.price) },
      detail: { base: pick(o, 'detailBaseLabel', LABELS.detail.base), price: pick(o, 'detailPriceLabel', LABELS.detail.price) },
      tags:   o && o.tags && typeof o.tags === 'object' ? o.tags : null
    };
  }

  var MARK = 'data-rbpd';
  var STYLE_MARK = 'data-rbpd-style';
  var PRICE_ATTR = 'data-rbpd-price';

  // Per-instance store (shared with reset)
  window.__ovw = window.__ovw || {};
  var key = String(extension.$instance);

  // One copy per page: two active copies (e.g. two campaigns) would keep replacing each other's block
  var owner = window.__rbpdOwner;
  if (owner && owner !== key && window.__ovw[owner]) {
    warn('Another copy of this template (' + owner + ') is already active on this page; this copy (' + key + ') will not run.');
    return;
  }
  window.__rbpdOwner = key;

  var store = window.__ovw[key] = window.__ovw[key] || {};
  if (store.observer) store.observer.disconnect();
  if (store.timer) clearTimeout(store.timer);
  if (store.poll) clearInterval(store.poll);
  // A fetch that finishes after this copy was reset or re-applied must not touch the page
  var token = store.token = {};
  function alive() { return !!(window.__ovw && window.__ovw[key] === store && store.token === token); }
  store.styleLang = null; // removeAll() drops the injected style, so the next run must re-inject it
  store.logged = {};
  store.ctx = '';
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
      data[k] = { base: base, label: v && typeof v === 'object' && v.label ? v.label : '' };
    }
  }
  merge(parseJson('pricingJson', {}));
  merge(window.rbBasePrices);

  // Add-on regular prices: { "80252": 64 } or { "80252": { "regular": 64 } }; 0/blank = not shown yet
  var addOns = {};
  (function (src) {
    for (var k in src) {
      if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
      var v = src[k];
      var reg = typeof v === 'number' ? v : (v && typeof v === 'object' ? Number(v.regular) : NaN);
      if (reg > 0) addOns[k] = reg;
    }
  })(addOnStyle === 'blackfriday' ? parseJson('addOnJson', {}) : {});
  var hasAddOns = Object.keys(addOns).length > 0;

  // Simple add-on cards: ["80251", ...] or { "80251": {} } or
  // { "80251": { "name": "Filet Mignon Steak(s)", "weight": "Min. 6 oz each", "es": { "name": "...", "weight": "..." } } }
  // Name/weight not given = taken from the card title ("...: Filet Mignon Steak - 6 oz").
  var simpleCards = {};
  (function (src) {
    if (Object.prototype.toString.call(src) === '[object Array]') {
      for (var i = 0; i < src.length; i++) if (src[i]) simpleCards[String(src[i])] = {};
      return;
    }
    for (var k in src) {
      if (!Object.prototype.hasOwnProperty.call(src, k) || !/^\d+$/.test(k)) continue; // skips _note
      simpleCards[k] = src[k] && typeof src[k] === 'object' ? src[k] : {};
    }
  })(addOnStyle === 'simple' ? parseJson('simpleAddOnJson', {}) : {});
  var pathLc = location.pathname.toLowerCase();
  var hasSimple = Object.keys(simpleCards).length > 0 && simplePaths.some(function (p) { return pathLc.indexOf(p) > -1; });
  // Add-on cards (either style) need the category API lookup: their photos aren't their SKUs
  var needGroups = hasAddOns || hasSimple;

  var url = str(extension.pricingUrl, '').trim();
  if (url && window.fetch) {
    fetch(url).then(function (r) { return r.json(); }).then(function (j) {
      merge(j);
      merge(window.rbBasePrices);
      log('Loaded base prices from URL:', Object.keys(data).length, 'SKUs');
      if (alive()) run();
    }).catch(function (e) {
      warn('Could not load base prices from "' + url + '": ' + (e && e.message) + ' (using the JSON field only)');
    });
  }

  // ---- helpers -----------------------------------------------------------
  function text(el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }

  // "$228.00 to - $291.00" -> [228, 291]
  function parsePrices(s) {
    var m = (s || '').replace(/,/g, '').match(/\d+(\.\d+)?/g) || [];
    return m.map(parseFloat);
  }

  function money(n) {
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function moneyRange(a, b) {
    return Math.abs(a - b) < 0.005 ? money(a) : money(a) + ' - ' + money(b);
  }

  function slugOf(href) {
    var parts = (href || '').split('?')[0].split('#')[0].split('/').filter(Boolean);
    return parts.length ? parts[parts.length - 1] : '';
  }

  // Card/API title as a lookup key (prefixed so it can't collide with a link slug)
  function titleKey(t) {
    t = String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();
    return t ? 'title:' + t : '';
  }

  function lookup(ids) {
    for (var i = 0; i < ids.length; i++) {
      if (ids[i] && data[ids[i]]) return data[ids[i]];
    }
    return null;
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

  function cardIds(card) {
    var ids = [];
    var img = card.querySelector('img');
    var m = img && (img.getAttribute('src') || '').match(/\/products\/(\d+)/);
    if (m) ids.push(m[1]);
    var a = card.querySelector('a[href]');
    var slug = a ? slugOf(a.getAttribute('href')) : '';
    if (slug) ids.push(slug);
    // Add-ons reuse older product photos, so the image number isn't their SKU. When add-on prices
    // are set, also match the card's real SKUs from the category API (looked up by the card's link).
    // Some cards (e.g. add-ons in production) render without a link, so fall back to the card title.
    // (not the Simple add-on style's own title, which reuses the class)
    var tkey = titleKey(text(card.querySelector('.m-rbProdCard__title:not(.rbpd__name)')));
    if (needGroups && (slug || tkey)) {
      if (store.groupsState === 'done') {
        var g = store.groups || {};
        var skus = (slug && g[slug]) || (tkey && g[tkey]) || [];
        for (var k = 0; k < skus.length; k++) ids.push(skus[k]);
      } else {
        loadGroups();
      }
    }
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
    // Sold-out / restricted pages have no dataLayer id or "Item:" line; the product images still carry it
    var imgs = document.querySelectorAll('.o-productDetails img');
    for (var j = 0; j < imgs.length; j++) {
      var im = (imgs[j].getAttribute('src') || '').match(/\/products\/(\d+)/);
      if (im) { ids.push(im[1]); break; }
    }
    ids.push(slugOf(location.pathname));
    // Single-SKU products: the page's embedded product data has the real SKU (add-ons reuse old images)
    if (hasAddOns) {
      var pdp = detailOptionSkus();
      if (pdp && pdp.length === 1) ids.push(pdp[0]);
    }
    return ids;
  }

  // ---- multi-option products ---------------------------------------------
  // A card for a multi-option product shows a price range and only one item number. The
  // category API lists each card's option SKUs (Cards[].InnerData.Data.Products[].Sku); it is
  // fetched once per page, and only when a card shows a range.
  function loadGroups() {
    if (store.groupsState) return;
    var listing = null;
    var scripts = document.querySelectorAll('script[type="application/json"]');
    for (var i = 0; i < scripts.length; i++) {
      if (/^RiverbendCategory-Listing/.test(scripts[i].id || '')) { listing = scripts[i]; break; }
    }
    var gid = '';
    try { gid = String(JSON.parse(listing.textContent).Data.CategoryPageId).replace(/[{}]/g, ''); } catch (e) { gid = ''; }
    if (!gid || !window.fetch) {
      // Normal on pages without a category grid (e.g. related cards on a detail page)
      store.groupsState = 'failed';
      log('No category listing data on this page; option/add-on SKUs from the category API are unavailable.');
      return;
    }
    var hex = gid.replace(/-/g, '');
    var lang = String(dlValue('uiCulture') || 'en-US');

    // Reuse this visit's earlier lookup (30 min) so revisits render without waiting for the API
    var cacheKey = 'rbpd-groups2:' + hex.toLowerCase() + ':' + lang;
    try {
      var cached = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
      if (cached && cached.groups && Date.now() - cached.t < 30 * 60 * 1000) {
        store.groups = cached.groups;
        store.groupsState = 'done';
        log('Using cached option SKUs for', Object.keys(cached.groups).length, 'cards');
        return;
      }
    } catch (e) { /* storage unavailable: fall through to the API */ }

    store.groupsState = 'loading';
    store.groupsStart = Date.now();
    // Same shape the site sends: path id without dashes, sc_itemid as {XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX}
    var dashed = /^[0-9a-f]{32}$/i.test(hex)
      ? [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
      : gid;
    var apiUrl = '/api/riverbendcategory/search/' + hex.toLowerCase()
      + '?isLvipPromotion=false&sc_itemid=' + encodeURIComponent('{' + dashed.toUpperCase() + '}')
      + '&sc_lang=' + encodeURIComponent(lang)
      + '&sc_site=riverbendsteaksUs';
    fetch(apiUrl, { credentials: 'include' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      var groups = {};
      var cardsData = (j && j.Cards) || [];
      for (var c = 0; c < cardsData.length; c++) {
        var d = cardsData[c] && cardsData[c].InnerData && cardsData[c].InnerData.Data;
        if (!d || !d.Products || !d.Products.length) continue;
        var skuList = d.Products.map(function (p) { return String(p.Sku); });
        if (d.PdpLink) groups[slugOf(d.PdpLink)] = skuList;
        // Cards without a product page (empty PdpLink) are matched by title instead
        var tk = titleKey(d.Title);
        if (tk && !groups[tk]) groups[tk] = skuList;
      }
      store.groups = groups;
      store.groupsState = 'done';
      try { sessionStorage.setItem(cacheKey, JSON.stringify({ t: Date.now(), groups: groups })); } catch (e) { /* ignore */ }
      log('Loaded option SKUs for', Object.keys(groups).length, 'cards');
      if (alive()) run();
    }).catch(function (e) {
      store.groupsState = 'failed';
      warn('Multi-option cards: could not load option SKUs (' + (e && e.message) + '); those cards will not show a block.');
      if (alive()) run();
    });
  }

  // Option SKUs for a card: array, 'loading', or null (unknown)
  function cardOptionSkus(card) {
    var a = card.querySelector('a[href]');
    var slug = a ? slugOf(a.getAttribute('href')) : '';
    if (store.groupsState === 'done') return (store.groups && store.groups[slug]) || null;
    loadGroups();
    return store.groupsState === 'loading' ? 'loading' : null;
  }

  // Option SKUs on a detail page come from its embedded product data
  function detailOptionSkus() {
    var src = document.getElementById('data-configurator-pdp');
    if (!src) return null;
    try {
      var prods = JSON.parse(src.textContent).Data.Products || [];
      var skus = prods.map(function (p) { return String(p.Sku); }).filter(Boolean);
      return skus.length ? skus : null;
    } catch (e) { return null; }
  }

  // Lowest/highest base across a product's options; every option needs a base
  function rangeBases(skus) {
    var lo = Infinity, hi = -Infinity, label = '';
    for (var i = 0; i < skus.length; i++) {
      var e = data[skus[i]];
      if (!e) return { missing: skus[i] };
      if (e.base < lo) lo = e.base;
      if (e.base > hi) hi = e.base;
      if (!label && e.label) label = e.label;
    }
    return { min: lo, max: hi, label: label };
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
    svg.setAttribute('class', 'rbpd__icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(NS, 'path');
    if (iconType === 'tag') {
      p.setAttribute('d', 'M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58.55 0 1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41 0-.55-.23-1.06-.59-1.42zM5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7z');
    } else {
      // double tag: front tag with a hole, plus the edge of a second tag behind it.
      // viewBox cropped to the shape so it fills the icon box (Figma icon/alert-tag is 13.68 x 11.27)
      svg.setAttribute('viewBox', '2 4 19.5 15');
      p.setAttribute('fill-rule', 'evenodd');
      p.setAttribute('d', 'M2 4h7.5l8.5 8.5-6.5 6.5L2 9.5z M5.5 6a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3z M11 4h2l8.5 8.5-6.5 6.5-1-1 5.5-5.5z');
    }
    svg.appendChild(p);
    return svg;
  }

  // v = { base, disc: display text (single amount or range), baseNum, discNum: for {percent}, label, sig }
  function discountText(v, tag, L, lang) {
    var pct = Math.round((v.discNum / v.baseNum) * 100) + '%';
    var skuLabel = v.label && typeof v.label === 'object' ? (v.label[lang] || v.label.en || '') : v.label;
    var t = skuLabel || ((!tag && L.noTag) ? L.noTag : L.discount);
    t = tag ? t.replace(/\{tag\}/g, tag) : t.replace(/\[\{tag\}\]\s*/g, '').replace(/\{tag\}\s*/g, '');
    return t.replace(/\{percent\}/g, pct).replace(/\{amount\}/g, v.disc).trim();
  }

  // Shelf card: one compact line that fits the shelf's fixed card height:  $258.00 (struck)  Save $30.00 [tag]
  function buildShelf(v, L) {
    var box = el('div', 'rbpd rbpd--shelf');
    box.setAttribute(MARK, '');
    box.setAttribute(PRICE_ATTR, v.sig);
    box.style.setProperty('--rbpd-base-color', STYLE.base);
    box.style.setProperty('--rbpd-discount-color', STYLE.discount);
    box.style.setProperty('--rbpd-icon-color', STYLE.icon);
    box.style.setProperty('--rbpd-font-size', STYLE.font);
    var row = el('div', 'rbpd__row rbpd__shelfline');
    row.appendChild(el('s', 'rbpd__was', v.base));
    var save = el('span', 'rbpd__save', (L.shelfSave ? L.shelfSave + ' ' : '') + v.disc);
    if (showIcon) save.appendChild(icon());
    row.appendChild(save);
    box.appendChild(row);
    return box;
  }

  // Add-on: "Regular Price $64.00" in black; the site's price below is recolored and labelled by CSS
  function buildAddOn(v, kind, L) {
    var box = el('div', 'rbpd rbpd--addon' + (kind === 'shelf' ? ' rbpd--shelf' : ''));
    box.setAttribute(MARK, '');
    box.setAttribute(PRICE_ATTR, v.sig);
    box.style.setProperty('--rbpd-base-color', STYLE.base);
    box.style.setProperty('--rbpd-label-color', STYLE.label);
    box.style.setProperty('--rbpd-font-size', STYLE.font);
    var row = el('div', 'rbpd__row rbpd__base');
    if (L.addOnReg) row.appendChild(el('span', 'rbpd__lbl', L.addOnReg));
    row.appendChild(el('span', 'rbpd__val', v.base));
    box.appendChild(row);
    return box;
  }

  function build(v, kind, tag, L, lang) {
    if (v.addOn) return buildAddOn(v, kind, L);
    if (kind === 'shelf') return buildShelf(v, L);
    var labels = L[kind];

    var box = el('div', 'rbpd rbpd--' + layout + (strike ? '' : ' rbpd--nostrike') + (v.isRange ? ' rbpd--range' : ''));
    box.setAttribute(MARK, '');
    box.setAttribute(PRICE_ATTR, v.sig);
    box.style.setProperty('--rbpd-base-color', STYLE.base);
    box.style.setProperty('--rbpd-discount-color', STYLE.discount);
    box.style.setProperty('--rbpd-label-color', STYLE.label);
    box.style.setProperty('--rbpd-icon-color', STYLE.icon);
    box.style.setProperty('--rbpd-font-size', STYLE.font);

    var dRow = el('div', 'rbpd__row rbpd__discount');
    var bRow = el('div', 'rbpd__row rbpd__base');

    if (layout === 'final') {
      // label first, amount after, tag icon trailing:  Regular Price $1,000.00 / Your Member Discount $171.00 [tag]
      if (labels.base) bRow.appendChild(el('span', 'rbpd__lbl', labels.base));
      bRow.appendChild(el('s', 'rbpd__val', v.base));
      dRow.appendChild(el('span', 'rbpd__lbl', discountText(v, tag, L, lang)));
      // amount + icon stay together on narrow cards; only the label text wraps
      var amt = el('span', 'rbpd__amt');
      amt.appendChild(el('span', 'rbpd__val', v.disc));
      if (showIcon) amt.appendChild(icon());
      dRow.appendChild(amt);
    } else if (layout === 'compact') {
      // value first, small trailing label:  $1000.00 Regular Price / [icon] $171.00 Your ... Discount
      if (showIcon) dRow.appendChild(icon());
      dRow.appendChild(el('span', 'rbpd__val', v.disc));
      dRow.appendChild(el('span', 'rbpd__lbl', discountText(v, tag, L, lang)));
      bRow.appendChild(el('s', 'rbpd__val', v.base));
      if (labels.base) bRow.appendChild(el('span', 'rbpd__lbl', labels.base));
    } else if (layout === 'mockup') {
      if (showIcon) dRow.appendChild(icon());
      dRow.appendChild(el('span', 'rbpd__lbl-d', discountText(v, tag, L, lang)));
      dRow.appendChild(el('span', 'rbpd__val', v.disc));
      bRow.appendChild(el('s', 'rbpd__val', v.base));
      if (labels.base) bRow.appendChild(el('span', 'rbpd__lbl', labels.base));
    } else {
      dRow.appendChild(el('span', '', discountText(v, tag, L, lang)));
      dRow.appendChild(el('span', 'rbpd__val', v.disc));
      bRow.appendChild(el('span', '', labels.base));
      bRow.appendChild(el('s', 'rbpd__val', v.base));
    }

    if (rowOrder === 'discount-first') { box.appendChild(dRow); box.appendChild(bRow); }
    else { box.appendChild(bRow); box.appendChild(dRow); }

    // Stacked layout carries its own "Price" caption row; mockup labels the real price via CSS
    if (layout === 'stacked' && labels.price) box.appendChild(el('div', 'rbpd__row rbpd__price', labels.price));
    return box;
  }

  // Log a price block's outcome only when it changes (the observer re-runs often)
  function report(kind, ids, msg) {
    var k = kind + ':' + ids.join('/');
    if (store.logged[k] === msg) return;
    store.logged[k] = msg;
    log(kind, ids.join('/'), '—', msg);
  }

  // Insert, refresh, or remove the block in front of one price element
  // Work out what to show for one price element: { v } to show, or { reason } to skip.
  // getOptions() is only called when the page shows a price range (multi-option product).
  function decide(ids, priceText, getOptions) {
    var prices = parsePrices(priceText);
    var pMin = prices[0], pMax = prices[prices.length - 1];

    // Add-on: regular price vs. the site's (sale) price, the same for every customer
    var addOnId = null;
    for (var a = 0; a < ids.length; a++) { if (ids[a] && addOns[ids[a]]) { addOnId = ids[a]; break; } }
    if (addOnId) {
      var reg = addOns[addOnId];
      if (prices.length > 1 && pMax > pMin) return { reason: 'skipped: add-on ' + addOnId + ' shows a price range' };
      if (!(pMin > 0)) return { reason: 'skipped: price not found on page' };
      if (reg <= pMin) return { reason: 'skipped: add-on regular ' + money(reg) + ' is not above price ' + money(pMin) };
      return { v: {
        addOn: true, base: money(reg), disc: money(reg - pMin), baseNum: reg, discNum: reg - pMin, label: '',
        log: 'add-on regular ' + money(reg) + ', sale price ' + money(pMin)
      } };
    }

    // Single price: one base for the product
    if (!(prices.length > 1 && pMax > pMin)) {
      var entry = lookup(ids);
      if (!entry) return { reason: 'skipped: no base price in data' };
      if (!(pMin > 0)) return { reason: 'skipped: price not found on page' };
      if (entry.base <= pMin) return { reason: 'skipped: base ' + money(entry.base) + ' is not above price ' + money(pMin) };
      return { v: {
        base: money(entry.base), disc: money(entry.base - pMin),
        baseNum: entry.base, discNum: entry.base - pMin, label: entry.label,
        log: 'base ' + money(entry.base) + ', price ' + money(pMin)
      } };
    }

    // Price range: base range across the product's options. Discounts pair lowest price with
    // lowest base and highest with highest (holds when the pricier option also has the higher base).
    var skus = getOptions();
    if (skus === 'loading') return { reason: 'waiting: loading option SKUs for price range' };
    if (!skus) return { reason: 'skipped: price range ' + moneyRange(pMin, pMax) + ' but option SKUs are unknown' };
    var r = rangeBases(skus);
    if (r.missing) return { reason: 'skipped: price range, and option ' + r.missing + ' has no base price in data' };
    if (!(r.min > pMin) || !(r.max > pMax)) {
      return { reason: 'skipped: base range ' + moneyRange(r.min, r.max) + ' is not above price range ' + moneyRange(pMin, pMax) };
    }
    var d1 = r.min - pMin, d2 = r.max - pMax;
    var dLo = Math.min(d1, d2), dHi = Math.max(d1, d2);
    return { v: {
      base: moneyRange(r.min, r.max), disc: moneyRange(dLo, dHi), isRange: true,
      baseNum: r.max, discNum: dHi, label: r.label,
      log: 'options ' + skus.join('/') + ', base ' + moneyRange(r.min, r.max) + ', price ' + moneyRange(pMin, pMax)
    } };
  }

  // Insert, refresh, or remove the block in front of one price element
  function apply(priceBlock, ids, priceText, getOptions, kind, seg, segSettings, tag, L, lang) {
    if (!priceBlock || !priceBlock.parentNode) return;
    var existing = priceBlock.previousElementSibling;
    if (existing && !existing.hasAttribute(MARK)) existing = null;

    var res = decide(ids, priceText, getOptions);
    // Segment "hide" applies to bundle pricing only; add-ons are the same for every customer
    if (res.v && !res.v.addOn && segSettings.hide === true) res = { reason: 'skipped: segment ' + seg + ' is set to hide' };

    if (res.reason) {
      report(kind, ids, res.reason);
      if (existing) existing.parentNode.removeChild(existing);
      return;
    }
    var v = res.v;
    report(kind, ids, 'shown: ' + v.log + ', discount ' + v.disc);
    v.sig = [v.base, v.disc, seg, kind, lang].join('|');
    if (existing && existing.getAttribute(PRICE_ATTR) === v.sig) return;
    if (existing) existing.parentNode.removeChild(existing);
    priceBlock.parentNode.insertBefore(build(v, kind, tag, L, lang), priceBlock);
  }

  // Simple add-on card (v4): replace the long title and "1 item" with NAME / "Min. 6 oz each".
  // The site's price and Select button are untouched. Returns true if the card is a simple add-on.
  function applySimple(card, ids, L, lang) {
    var sku = null;
    for (var i = 0; i < ids.length; i++) { if (ids[i] && simpleCards[ids[i]]) { sku = ids[i]; break; } }
    if (!sku) return false;
    var heading = card.querySelector('.m-rbProdCard__heading');
    var titleEl = heading && heading.querySelector('.m-rbProdCard__title:not(.rbpd__name)');
    if (!heading || !titleEl) { report('simple', [sku], 'skipped: card heading not found'); return true; }

    var cfg = simpleCards[sku];
    var loc = lang !== 'en' && cfg[lang] && typeof cfg[lang] === 'object' ? cfg[lang] : {};
    // "Riverbend Ranch Black Label: Filet Mignon Steak - 6 oz" -> "Filet Mignon Steak", "6 oz"
    var t = text(titleEl).replace(/^[^:]*:\s*/, '');
    var m = t.match(/^(.*?)\s+-\s+(\d+(?:\.\d+)?\s*(?:oz|lb|lbs)\.?)\s*$/i);
    var name = loc.name || (lang === 'en' && cfg.name) || L.simpleName.replace(/\{name\}/g, m ? m[1] : t);
    var weight = loc.weight !== undefined ? loc.weight
      : (lang === 'en' && cfg.weight !== undefined ? cfg.weight
      : (m ? L.simpleWeight.replace(/\{weight\}/g, m[2].replace(/\s*(oz|lbs?)\.?$/i, ' $1')) : ''));

    var sig = [name, weight, lang].join('|');
    var existing = heading.querySelector('.rbpd--simple');
    if (existing && existing.getAttribute(PRICE_ATTR) === sig) return true;
    if (existing) existing.parentNode.removeChild(existing);
    report('simple', [sku], 'shown: "' + name + '" / "' + weight + '"');

    var box = el('div', 'rbpd rbpd--simple');
    box.setAttribute(MARK, '');
    box.setAttribute(PRICE_ATTR, sig);
    // Same element/class as the site's title so it keeps the card's title font
    box.appendChild(el('em', 'm-rbProdCard__title rbpd__name', name));
    if (weight) box.appendChild(el('p', 'rbpd__weight', weight));
    heading.insertBefore(box, titleEl);
    return true;
  }

  function run() {
    var seg = segment();
    var segSettings = segCfg[seg] || segCfg['default'] || {};
    var lang = currentLang();
    var L = textFor(lang);
    // Segment tag: English tag from Segment settings; other languages use that language's "tags"
    var tag = L.tags ? (L.tags[seg] !== undefined ? String(L.tags[seg]) : '')
                     : (lang !== 'en' && localeCfg[lang] ? '' : (segSettings.tag ? String(segSettings.tag) : ''));
    if (store.styleLang !== lang) { store.styleLang = lang; injectStyle(L); }
    var ctx = seg + '|' + lang;
    if (store.ctx !== ctx) {
      store.ctx = ctx;
      log('v' + VERSION + ' segment=' + seg + ' lang=' + lang + ' tag="' + tag + '" basePrices=' + Object.keys(data).length);
    }

    // Category cards (shelf cards share the card markup but are handled separately below)
    var cards = document.querySelectorAll(cardSel);
    // With add-ons set, hold category cards until the SKU lookup is ready so bundle and add-on blocks
    // appear together instead of one after the other (gives up waiting after 3s)
    var holdCards = false;
    if (needGroups && cards.length) {
      loadGroups();
      holdCards = store.groupsState === 'loading' && Date.now() - store.groupsStart < 3000;
    }
    for (var i = 0; i < cards.length && !holdCards; i++) {
      if (cards[i].matches(shelfSel)) continue;
      var block = cards[i].querySelector(cardPriceSel);
      var priceEl = cards[i].querySelector('.m-rbProdCard__price.-primary') || block;
      var ids = cardIds(cards[i]);
      if (hasSimple && applySimple(cards[i], ids, L, lang)) continue;
      apply(block, ids, text(priceEl), cardOptionSkus.bind(null, cards[i]), 'card', seg, segSettings, tag, L, lang);
    }
    // Detail page
    var detail = document.querySelector(detailSel);
    if (detail) {
      var dPrice = detail.querySelector('.m-productDetailPrice__primaryPrice') || detail;
      apply(detail, detailIds(), text(dPrice), detailOptionSkus, 'detail', seg, segSettings, tag, L, lang);
    }
    // Add to Cart shelf: one card per SKU (data-productid), single prices
    if (shelfOn) {
      var shelf = document.querySelectorAll(shelfSel);
      for (var s = 0; s < shelf.length; s++) {
        var sBlock = shelf[s].querySelector('.m-rbProdCard__pricing');
        var sPrice = shelf[s].querySelector('.m-rbProdCard__text.-price') || sBlock;
        var sIds = [shelf[s].getAttribute('data-productid') || ''].concat(cardIds(shelf[s])).filter(Boolean);
        apply(sBlock, sIds, text(sPrice), function () { return null; }, 'shelf', seg, segSettings, tag, L, lang);
      }
    }
  }

  // Mockup layout: label the existing price with a CSS ::after (no edits to the app's own nodes)
  function cssStr(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ') + '"'; }
  function injectStyle(L) {
    var old = document.querySelectorAll('[' + STYLE_MARK + ']');
    for (var i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
    var css = '';
    // Shelf cards: price in the price color where a block is shown (the price sits in nested spans)
    if (shelfOn) css += '.rbpd--shelf + .m-rbProdCard__pricing .-price,.rbpd--shelf + .m-rbProdCard__pricing .-price span{color:' + STYLE.price + ';}\n';
    // Add-ons: the site's price in the sale color, with the sale label on its own line above it
    var aCard = '.rbpd--addon + ' + cardPriceSel + ' .m-rbProdCard__price';
    var aDetail = '.rbpd--addon + ' + detailSel + ' .m-productDetailPrice__primaryPrice';
    var aShelf = '.rbpd--shelf.rbpd--addon + .m-rbProdCard__pricing .-price';
    css += aCard + ',' + aDetail + ',' + aShelf + ',' + aShelf + ' span{color:' + STYLE.sale + ';}\n';
    if (L.addOnSale) {
      css += aCard + '::before,' + aDetail + '::before{content:' + cssStr(L.addOnSale) +
        ';display:block;font-size:' + STYLE.font + ';font-weight:700;line-height:1.3;color:' + STYLE.sale + ';}\n';
    }
    var cardPrice   = '.rbpd--' + layout + ' + ' + cardPriceSel + ' .m-rbProdCard__price';
    var detailPrice = '.rbpd--' + layout + ' + ' + detailSel + ' .m-productDetailPrice__primaryPrice';
    if (layout === 'stacked') { /* stacked layout labels the price in its own block */ }
    else if (layout === 'final') {
      // "Your price:" before the price, price in the price color (only where a block is shown)
      // inline-block keeps "Your price:" on one line; on narrow cards the price wraps below it instead
      var before = 'display:inline-block;white-space:nowrap;margin-right:0.3em;font-weight:700;color:' + STYLE.label + ';';
      css += cardPrice + ',' + detailPrice + '{color:' + STYLE.price + ';}\n';
      if (L.card.price) css += cardPrice + '::before{content:' + cssStr(L.card.price) + ';' + before + '}\n';
      if (L.detail.price) css += detailPrice + '::before{content:' + cssStr(L.detail.price) + ';' + before + '}\n';
      // Cards with a price range: "Your price:" on its own line so the range isn't split mid-way
      if (L.card.price) css += '.rbpd--' + layout + '.rbpd--range + ' + cardPriceSel + ' .m-rbProdCard__price::before{display:block;margin-right:0;}\n';
    } else {
      var after = 'margin-left:6px;font-size:' + STYLE.font + ';font-weight:' + (layout === 'compact' ? '600' : '400') + ';color:' + STYLE.label + ';';
      if (L.card.price) css += cardPrice + '::after{content:' + cssStr(L.card.price) + ';' + after + '}\n';
      if (L.detail.price) css += detailPrice + '::after{content:' + cssStr(L.detail.price) + ';' + after + '}\n';
    }
    if (!css) return;
    var s = document.createElement('style');
    s.setAttribute(STYLE_MARK, '');
    s.textContent = css;
    document.head.appendChild(s);
  }

  function removeAll() {
    var nodes = document.querySelectorAll('[' + MARK + '],[' + STYLE_MARK + ']');
    for (var i = 0; i < nodes.length; i++) nodes[i].parentNode.removeChild(nodes[i]);
  }

  // ---- go ----------------------------------------------------------------
  run();

  // Watch the whole document (Optimizely runs before the page finishes rendering, and the app
  // may replace #mainContent). Debounced so our own insertions settle in one extra no-op pass.
  store.observer = new MutationObserver(function () {
    if (store.timer) clearTimeout(store.timer);
    store.timer = setTimeout(run, 50);
  });
  // characterData: the app updates price text in place (e.g. the detail page option picker);
  // src: lazy-loaded card images carry the item number.
  store.observer.observe(document.documentElement, {
    childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['src']
  });

  // Safety net during initial load (dataLayer values can arrive late): retry for up to 20s
  var tries = 0;
  store.poll = setInterval(function () {
    run();
    if (++tries >= 40) { clearInterval(store.poll); store.poll = null; }
  }, 500);
})();
