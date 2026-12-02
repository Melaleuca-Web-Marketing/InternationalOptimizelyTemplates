/* Optimizely Product Carousel with Product Recs v2 */
(function () {
  "use strict";

  // ======= INSTANCE ID =======
  var INSTANCE_ID;
  if (typeof extension !== "undefined" && extension.$instance) {
    INSTANCE_ID = extension.$instance;
  } else if (typeof window.extension !== "undefined" && window.extension.$instance) {
    INSTANCE_ID = window.extension.$instance;
  } else {
    if (!window.__optInstanceSeq) window.__optInstanceSeq = 0;
    INSTANCE_ID = "inst-" + ++window.__optInstanceSeq + "-" + Date.now();
  }

  // ======= CONFIG READER =======
  function getConfig(name, fallback) {
    if (typeof extension !== "undefined" && extension && extension[name] !== undefined) {
      return extension[name];
    }
    if (typeof window.extension !== "undefined" && window.extension && window.extension[name] !== undefined) {
      return window.extension[name];
    }
    return fallback;
  }

  var CONFIG = {
    carouselSelector: String(getConfig("carousel_selector", "")).trim(),
    titleCopy: String(getConfig("titleCopy", "")).trim(),
    replaceCount: parseInt(getConfig("replace_count", "10"), 10) || 10,
    positionName: String(getConfig("recs_position_name", "homeWidget")).trim(),
    positionTarget: String(getConfig("position_target", "")).trim(),
    positionType: String(getConfig("position_type", "none")).trim(),
    targetHeading: String(getConfig("target_heading", "")).trim()
  };

  var CARD_SEL = ".m-prodCard";
  var HEADING_SEL = "h3.o-productCarouselVue__title";

  // ======= ANTI-FLICKER CSS (per instance, injected immediately) =======
  (function injectAntiFlicker() {
    if (!CONFIG.carouselSelector) return;
    var styleId = "optv2-af-" + INSTANCE_ID;
    if (document.getElementById(styleId)) return;
    var style = document.createElement("style");
    style.id = styleId;
    style.textContent =
      CONFIG.carouselSelector + " { opacity: 0 !important; visibility: hidden !important; }\n" +
      CONFIG.carouselSelector + '[data-opt-ready="true"] { opacity: 1 !important; visibility: visible !important; transition: opacity 0.3s ease-in; }';
    var head = document.head || document.getElementsByTagName("head")[0];
    if (head) {
      head.firstChild ? head.insertBefore(style, head.firstChild) : head.appendChild(style);
    }
  })();

  // ======= SINGLETON MANAGER BOOTSTRAP =======
  if (!window.__optCarouselManager) {
    window.__optCarouselManager = buildManager();
  }
  var MGR = window.__optCarouselManager;

  // ======= REGISTER THIS INSTANCE =======
  MGR.register(INSTANCE_ID, CONFIG);

  // ======= MANAGER FACTORY (executed ONCE by the first instance) =======
  function buildManager() {

    // ---------- CULTURE DETECTION ----------

    var _culture = null;

    function getCulture() {
      if (_culture) return _culture;

      // 1. Try specific lang tags first
      var htmlLang = (document.documentElement.lang || "").toLowerCase().replace(/_/g, "-");
      var langMap = {
        "en-us": "enus", "es-us": "esus",
        "en-ca": "enca", "fr-ca": "frca",
        "es-mx": "esmx"
      };
      if (langMap[htmlLang]) { _culture = langMap[htmlLang]; return _culture; }

      // 2. Determine country from CurrencyCode (most reliable disambiguator)
      var country = null;
      try {
        var envEl = document.getElementById("environment-variables");
        if (envEl) {
          var env = JSON.parse(envEl.textContent || envEl.innerHTML);
          var cc = String(env.CurrencyCode || "").toUpperCase();
          if (cc === "CAD") country = "ca";
          else if (cc === "MXN") country = "mx";
          else if (cc === "USD") country = "us";
        }
      } catch (e) {}

      // 3. Fallback country from URL path
      if (!country) {
        var path = location.pathname.toLowerCase();
        if (path.indexOf("/en-ca/") > -1 || path.indexOf("/fr-ca/") > -1 || path.indexOf("/enca/") > -1) country = "ca";
        else if (path.indexOf("/es-mx/") > -1 || path.indexOf("/esmx/") > -1) country = "mx";
        else if (path.indexOf("/en-us/") > -1 || path.indexOf("/es-us/") > -1 || path.indexOf("/enus/") > -1 || path.indexOf("/esus/") > -1) country = "us";
      }

      // 4. Fallback country from hostname
      if (!country) {
        var host = location.hostname.toLowerCase();
        if (host.indexOf(".ca") > -1) country = "ca";
        else if (host.indexOf(".mx") > -1) country = "mx";
      }

      // 5. Fallback country from dataLayer
      if (!country) {
        try {
          if (window.dataLayer) {
            for (var i = 0; i < window.dataLayer.length; i++) {
              var entry = window.dataLayer[i];
              var uic = String(entry.uiCulture || entry["ep.uiculture"] || "").toLowerCase();
              if (uic.indexOf("en-ca") > -1 || uic.indexOf("fr-ca") > -1) { country = "ca"; break; }
              if (uic.indexOf("es-mx") > -1) { country = "mx"; break; }
              if (uic.indexOf("en-us") > -1 || uic.indexOf("es-us") > -1) { country = "us"; break; }
            }
          }
        } catch (e) {}
      }

      if (!country) country = "us";

      // 6. Determine language from html lang base
      var baseLang = htmlLang.split("-")[0];

      // 7. Combine country + language
      if (baseLang === "fr") {
        _culture = "frca"; // French is always Canada
      } else if (country === "ca") {
        _culture = "enca";
      } else if (country === "mx") {
        _culture = "esmx";
      } else {
        _culture = (baseLang === "es") ? "esus" : "enus";
      }

      return _culture;
    }

    function getAttrSuffix() {
      var c = getCulture();
      if (c === "enus" || c === "esus") return "_us";
      if (c === "enca" || c === "frca") return "_ca";
      if (c === "esmx") return "_mx";
      return "_us";
    }

    function getPriceCurrency() {
      var c = getCulture();
      if (c === "enus" || c === "esus") return "USD";
      if (c === "enca" || c === "frca") return "CAD";
      if (c === "esmx") return "MXN";
      return "USD";
    }

    // ---------- PRODUCT NORMALIZATION ----------

    function formatPrice(amount, culture) {
      if (amount == null) return null;
      if (culture === "frca") return amount.toFixed(2).replace(".", ",") + " $";
      return "$" + amount.toFixed(2);
    }

    function numVal(v) {
      if (v == null) return null;
      var n = Number(String(v).replace(/[^\d.-]/g, ""));
      return isNaN(n) ? null : n;
    }

    function normText(s) {
      return String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
    }

    function absUrl(href) {
      try {
        if (!href) return "";
        var parsed = new URL(href, location.origin);
        return /^https?:$/i.test(parsed.protocol) ? parsed.toString() : "#";
      } catch (_) { return "#"; }
    }

    function getStampText(culture) {
      var t = {
        enus: "SAVINGS PACK", esus: "CONJUNTO DE AHORROS", esmx: "CONJUNTO DE AHORROS",
        enca: "SAVINGS PACK", frca: "ENSEMBLE D'\u00C9CONOMIES"
      };
      return t[culture] || "SAVINGS PACK";
    }

    function getPointsLabel(count, culture) {
      if (culture === "esus" || culture === "esmx") return count === 1 ? "punto" : "puntos";
      if (culture === "frca") return count === 1 ? "Point" : "Points";
      return count === 1 ? "Point" : "Points";
    }

    function normRecsProduct(p) {
      if (!p) return null;
      var culture = getCulture();
      var a = (p && p.attributes) || {};
      var suffix = getAttrSuffix();
      var currency = getPriceCurrency();

      var prices = (p.prices && p.prices[currency]) || {};
      var salePrice = prices.salePrice != null ? prices.salePrice : numVal(a["preferredprice" + suffix]);
      var unitPrice = prices.unitPrice != null ? prices.unitPrice : numVal(a["regularprice" + suffix]);

      var priceStr = "";
      if (salePrice != null && unitPrice != null && salePrice < unitPrice) {
        var wasLabel = culture === "frca" ? "\u00E9tait" : "was";
        priceStr = formatPrice(salePrice, culture) + " (" + wasLabel + " " + formatPrice(unitPrice, culture) + ")";
      } else if (unitPrice != null) {
        priceStr = formatPrice(unitPrice, culture);
      } else if (salePrice != null) {
        priceStr = formatPrice(salePrice, culture);
      }

      var hasPack = false;
      var hpv = a["haspacksavings" + suffix];
      if (hpv != null) {
        if (hpv === true || hpv === 1) hasPack = true;
        else if (typeof hpv === "string") hasPack = /^(true|yes|1)$/i.test(hpv);
      }

      var familyId = String(a["familyid" + suffix] || "").trim();
      var sku = String(p.refCode || "").trim();
      var title = p.title || a["imagealttext_" + culture] || "Untitled Product";

      var href = "#";
      if (a.pdplink || a.PdpLink || a.pdpLink) href = absUrl(a.pdplink || a.PdpLink || a.pdpLink);
      else if (p.url) href = absUrl(p.url);

      var pointsVal = a["points" + suffix] || "";
      var pointsStr = "";
      if (pointsVal) {
        var pn = parseFloat(pointsVal);
        if (!isNaN(pn)) pointsStr = pn.toString() + " " + getPointsLabel(pn, culture);
      }

      return {
        id: String((p.id != null ? p.id : p.refCode) || "").trim(),
        sku: sku,
        familyId: familyId,
        title: title,
        price: priceStr,
        points: pointsStr,
        img: p.img || "",
        href: href,
        hasPack: hasPack,
        culture: culture
      };
    }

    // ---------- VISUAL SWAP ----------

    function swapVisuals(card, product, instanceId) {
      if (!card || !product) return;
      if (card.getAttribute("data-opt-locked") === "true") return;
      if (card.getAttribute("data-opt-sku") === product.sku) return;

      // CRITICAL: save original productId BEFORE changing anything
      if (!card.hasAttribute("data-opt-orig-pid")) {
        card.setAttribute("data-opt-orig-pid", card.getAttribute("data-productid") || "");
      }

      card.setAttribute("data-opt-instance", instanceId);
      card.setAttribute("data-opt-sku", product.sku);
      card.setAttribute("data-opt-id", product.id);
      if (product.familyId) card.setAttribute("data-opt-familyid", product.familyId);

      // Title
      var titleEl = card.querySelector("em.m-prodCard__title, h2, h3, h4, [class*='title']");
      if (titleEl && product.title) titleEl.textContent = product.title;

      // Price
      var priceEl = card.querySelector("[class*='price'], .m-prodCard__pricing .m-prodCard__text");
      if (priceEl && product.price) {
        // Find the innermost span for the price text
        var innerPrice = priceEl.querySelector("span span") || priceEl.querySelector("span") || priceEl;
        innerPrice.textContent = product.price;
      }

      // Points
      var ptsEl = card.querySelector(".m-prodCard__points .m-prodCard__text.-points, [class*='point']");
      if (ptsEl && product.points) ptsEl.textContent = product.points;

      // Image
      var img = card.querySelector("img");
      if (img && product.img) {
        if (img.src !== product.img) img.src = product.img;
        img.removeAttribute("srcset");
        if (product.title) img.alt = product.title;
      }

      // Links
      card.querySelectorAll("a[href]").forEach(function (a) {
        if (product.href) a.href = product.href;
      });

      // Update data-productid to the rec product SKU (for any code that reads DOM)
      card.setAttribute("data-productid", product.sku);

      // Aria label on SELECT button
      var addBtn = card.querySelector('button[aria-label*="Add"], button.-shelfToggle');
      if (addBtn && product.title) {
        addBtn.setAttribute("aria-label", "Add " + product.title + " to cart");
      }

      // Pack savings stamp
      ensurePackStamp(card, product);

      // Override main link click to navigate to correct PDP
      var mainLink = card.querySelector("a.m-prodCard__row.-content");
      if (mainLink && product.href) {
        mainLink.setAttribute("data-opt-href", product.href);
        var clone = mainLink.cloneNode(true);
        mainLink.parentNode.replaceChild(clone, mainLink);
        clone.addEventListener("click", function (e) {
          var href = this.getAttribute("data-opt-href");
          if (href) {
            e.preventDefault();
            e.stopPropagation();
            (e.ctrlKey || e.metaKey) ? window.open(href, "_blank", "noopener,noreferrer") : (window.location.href = href);
          }
        }, true);
      }
    }

    function ensurePackStamp(card, product) {
      if (!card) return;
      var hasPack = product && product.hasPack === true;
      var header = card.querySelector(".m-prodCard__header");
      if (!header) return;

      var host = header.querySelector(".m-prodCard__tag");
      if (!host) {
        host = document.createElement("div");
        host.className = "m-prodCard__tag";
        header.firstChild ? header.insertBefore(host, header.firstChild) : header.appendChild(host);
      }

      // Remove extra stamps
      host.querySelectorAll(".a-stamp").forEach(function (el, i) { if (i > 0) el.remove(); });
      var existing = host.querySelector(".a-stamp");

      if (!hasPack) {
        if (existing) existing.remove();
        if (host.children.length === 0) host.remove();
        return;
      }

      var stampText = getStampText(product.culture || getCulture());
      if (!existing) {
        var outer = document.createElement("div");
        var em = document.createElement("em");
        em.className = "a-stamp -grayOutlined";
        em.textContent = stampText;
        outer.appendChild(em);
        host.appendChild(outer);
      } else {
        existing.className = "a-stamp -grayOutlined";
        existing.textContent = stampText;
      }
    }

    // ---------- HEADING ----------

    function applyHeading(inst) {
      if (!inst.titleCopy || !inst.targetCarousel) return;
      var h = inst.targetCarousel.querySelector(HEADING_SEL);
      if (!h) return;
      if (!h.hasAttribute("data-opt-orig-heading")) {
        h.setAttribute("data-opt-orig-heading", (h.textContent || "").trim());
      }
      h.setAttribute("data-opt-instance", inst.instanceId);
      if (h.textContent.trim() !== inst.titleCopy) h.textContent = inst.titleCopy;
    }

    // ---------- PRODUCT APPLICATION ----------

    function applyProducts(inst) {
      var carousel = inst.targetCarousel;
      if (!carousel) return false;
      var cards = Array.prototype.slice.call(carousel.querySelectorAll(CARD_SEL));
      if (cards.length === 0 || inst.feedn.length === 0) return false;

      var limit = Math.min(cards.length, inst.feedn.length, inst.replaceCount);
      for (var i = 0; i < limit; i++) {
        swapVisuals(cards[i], inst.feedn[i], inst.instanceId);
      }
      inst.swappedCount = limit;
      inst.applied = true;
      carousel.setAttribute("data-opt-ready", "true");
      return true;
    }

    function tryApply(inst) {
      if (!inst.carouselReady || !inst.recsReady) return;
      applyHeading(inst);
      applyProducts(inst);
    }

    // ---------- CAROUSEL TARGETING ----------

    function findTargetCarousel(inst) {
      if (inst.targetCarousel) return inst.targetCarousel;
      var all = document.querySelectorAll(inst.carouselSelector);
      if (all.length === 0) return null;

      var target = null;
      var headingText = inst.targetHeading;

      if (headingText) {
        var lower = headingText.toLowerCase();
        for (var i = 0; i < all.length; i++) {
          var h = all[i].querySelector(HEADING_SEL);
          if (h && h.textContent.trim().toLowerCase().indexOf(lower) > -1) {
            target = all[i];
            break;
          }
        }
        if (!target) return null;
      } else {
        target = all[0];
      }

      // Reveal non-target carousels immediately
      for (var j = 0; j < all.length; j++) {
        if (all[j] !== target) all[j].setAttribute("data-opt-ready", "true");
      }

      inst.targetCarousel = target;
      target.setAttribute("data-opt-target-" + inst.instanceId, "true");
      return target;
    }

    function positionCarousel(inst) {
      if (!inst.positionTarget || inst.positionType === "none") return;
      var carousel = inst.targetCarousel;
      var target = document.querySelector(inst.positionTarget);
      if (!carousel || !target) return;

      var preLoader = carousel.closest(".preComponentLoader");
      var script = null;
      if (preLoader && preLoader.previousElementSibling) {
        script = preLoader.previousElementSibling;
        if (!(script.tagName === "SCRIPT" && script.id && script.id.indexOf("ProductCarousel-") === 0)) {
          script = null;
        }
      }
      var toMove = (script && script.parentNode) ? script.parentNode : carousel;

      try {
        if (inst.positionType === "before") target.parentNode.insertBefore(toMove, target);
        else if (inst.positionType === "after") target.parentNode.insertBefore(toMove, target.nextSibling || null);
        else if (inst.positionType === "replace") target.parentNode.replaceChild(toMove, target);
      } catch (e) {}
    }

    // ---------- RE-RENDER DETECTION ----------

    function setupObserver(inst) {
      var carousel = inst.targetCarousel;
      if (!carousel || inst._observer) return;

      var mo = new MutationObserver(function () {
        clearTimeout(mo._d);
        mo._d = setTimeout(function () {
          if (!inst.applied || inst.feedn.length === 0) return;
          var cards = carousel.querySelectorAll(CARD_SEL);
          if (cards.length === 0) return;
          // Check if first swapped card lost its marker (Vue re-rendered)
          if (!cards[0].hasAttribute("data-opt-sku")) {
            inst.applied = false;
            tryApply(inst);
          }
        }, 250);
      });

      mo.observe(carousel, { childList: true, subtree: true });
      inst._observer = mo;
    }

    // ---------- API INTERCEPTION HELPERS ----------

    function isInterceptableApi(pathname) {
      var p = pathname.toLowerCase();
      return (
        p.indexOf("/api/shelf") !== -1 ||
        p.indexOf("/api/cart") !== -1 ||
        p.indexOf("/api/shoppinglist") !== -1
      );
    }

    function findOpByOriginalPid(mgr, originalPid) {
      if (!originalPid) return null;
      var now = Date.now();
      var match = null;
      mgr.pendingOps.forEach(function (op, opId) {
        if (now > op.expiresAt) {
          mgr.clearOp(opId);
          return;
        }
        if (op.originalProductId === originalPid) match = op;
      });
      return match;
    }

    function findMostRecentOp(mgr) {
      var now = Date.now();
      var latest = null;
      var latestTime = 0;
      mgr.pendingOps.forEach(function (op, opId) {
        if (now > op.expiresAt) {
          mgr.clearOp(opId);
          return;
        }
        if (op.createdAt > latestTime) {
          latestTime = op.createdAt;
          latest = op;
        }
      });
      return latest;
    }

    function extractSkuFromUrl(url) {
      try {
        var parsed = new URL(url, location.origin);
        return parsed.searchParams.get("Sku") || parsed.searchParams.get("sku") || "";
      } catch (_) { return ""; }
    }

    function findOpForRequest(mgr, url, method) {
      try {
        var parsed = new URL(url, location.origin);
        if (!isInterceptableApi(parsed.pathname)) return null;
      } catch (_) { return null; }

      var urlSku = extractSkuFromUrl(url);

      // For GET requests with Sku param: match by originalProductId
      if (urlSku) {
        var byPid = findOpByOriginalPid(mgr, urlSku);
        if (byPid) return byPid;
      }

      // For POST requests (cart, shoppinglist): match most recent
      if (method && method.toUpperCase() === "POST") {
        return findMostRecentOp(mgr);
      }

      return null;
    }

    // ---------- URL REWRITING ----------

    function rewriteUrl(url, op) {
      try {
        var parsed = new URL(url, location.origin);
        var path = parsed.pathname.toLowerCase();
        var changed = false;

        // Shelf: rewrite both Sku and FamilyId
        if (path.indexOf("/api/shelf") !== -1) {
          ["Sku", "sku"].forEach(function (k) {
            if (parsed.searchParams.has(k)) { parsed.searchParams.set(k, op.newSku); changed = true; }
          });
          ["FamilyId", "familyId", "familyid"].forEach(function (k) {
            if (parsed.searchParams.has(k)) { parsed.searchParams.set(k, op.newFamilyId); changed = true; }
          });
          if (changed) op.shelfRewritten = true;
        }

        // Shopping lists: rewrite sku param
        if (path.indexOf("/api/shoppinglist") !== -1) {
          ["sku", "Sku", "SKU"].forEach(function (k) {
            if (parsed.searchParams.has(k)) { parsed.searchParams.set(k, op.newSku); changed = true; }
          });
        }

        // Remove sc_itemid cache-buster if present (won't hurt)
        if (parsed.searchParams.has("sc_itemid")) {
          // Leave it — it's Sitecore context, not product-related
        }

        return changed ? parsed.toString() : url;
      } catch (_) { return url; }
    }

    // ---------- BODY REWRITING ----------

    function rewriteBody(body, headers, op, url) {
      if (!body || !op) return body;

      var path = "";
      try { path = new URL(url, location.origin).pathname.toLowerCase(); } catch (_) {}
      var isCartPost = path.indexOf("/api/cart") !== -1;
      var isListPost = path.indexOf("/api/shoppinglist") !== -1;

      try {
        if (typeof body === "string") {
          var trimmed = body.trim();
          if (/^[\{\[]/.test(trimmed) && trimmed.indexOf(":") > -1) {
            var obj = JSON.parse(trimmed);
            rewriteJsonObj(obj, op, isCartPost, isListPost);
            return JSON.stringify(obj);
          }
          // form-urlencoded
          var ct = "";
          try {
            if (headers && headers.get) ct = (headers.get("content-type") || "").toLowerCase();
            else if (headers) ct = (headers["content-type"] || headers["Content-Type"] || "").toLowerCase();
          } catch (_) {}
          if (ct.indexOf("application/x-www-form-urlencoded") > -1) {
            var usp = new URLSearchParams(body);
            ["sku", "Sku", "SKU", "selectedSku", "SelectedSku"].forEach(function (k) {
              if (usp.has(k)) usp.set(k, op.newSku);
            });
            return usp.toString();
          }
        }
        if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) {
          ["sku", "Sku", "SKU"].forEach(function (k) { if (body.has(k)) body.set(k, op.newSku); });
          return body;
        }
        if (typeof FormData !== "undefined" && body instanceof FormData) {
          ["sku", "Sku", "SKU"].forEach(function (k) { if (body.has(k)) body.set(k, op.newSku); });
          return body;
        }
      } catch (_) {}
      return body;
    }

    function rewriteJsonObj(obj, op, isCartPost, isListPost) {
      if (!obj || typeof obj !== "object") return;
      Object.keys(obj).forEach(function (key) {
        var val = obj[key];

        if (/^(Sku|sku|SKU|selectedSku|SelectedSku)$/i.test(key)) {
          if (isCartPost) {
            // For cart POST: only rewrite if Vue sent the ORIGINAL productId (stale state)
            // If it's a different SKU, the user selected a variant in the shelf — leave it
            if (String(val) === op.originalProductId) {
              obj[key] = op.newSku;
              op.cartRewritten = true;
            }
          } else {
            // For shopping list POST: always rewrite
            obj[key] = op.newSku;
          }
        }

        if (/^(FamilyId|familyId|family_id)$/i.test(key) && op.newFamilyId) {
          obj[key] = op.newFamilyId;
        }

        // Recurse into nested objects/arrays
        if (val && typeof val === "object") {
          rewriteJsonObj(val, op, isCartPost, isListPost);
        }
      });
    }

    // ---------- RESPONSE HANDLER ----------

    function handleResponse(mgr, url, method, responseText, op) {
      if (!op) return;
      var success = true;
      if (responseText) {
        try {
          var data = JSON.parse(responseText);
          if (data.hasOwnProperty("Success")) success = data.Success === true;
        } catch (_) {}
      }
      if (!success) return;

      // Clear operation on terminal responses (cart POST or shoppinglist POST)
      var path = "";
      try { path = new URL(url, location.origin).pathname.toLowerCase(); } catch (_) {}
      var isTerminal =
        (path.indexOf("/api/cart") !== -1 && method === "POST") ||
        (path.indexOf("/api/shoppinglist") !== -1 && method === "POST" && path !== "/api/shoppinglists");
      if (isTerminal) {
        mgr.clearOp(op.opId);
      }
    }

    // ---------- XHR INTERCEPTOR ----------

    function installXhrInterceptor(mgr) {
      if (mgr._xhrInstalled) return;
      mgr._xhrInstalled = true;

      var _open = XMLHttpRequest.prototype.open;
      var _send = XMLHttpRequest.prototype.send;
      var _setHeader = XMLHttpRequest.prototype.setRequestHeader;

      XMLHttpRequest.prototype.open = function (m, u) {
        this.__optm = { method: m, url: u, headers: {}, op: null };
        var op = findOpForRequest(mgr, u, m);
        if (op) {
          this.__optm.op = op;
          var rewritten = rewriteUrl(u, op);
          if (rewritten !== u) {
            this.__optm.rewrittenUrl = rewritten;
            u = rewritten;
          }
        }
        return _open.call(this, m, u);
      };

      XMLHttpRequest.prototype.setRequestHeader = function (h, v) {
        if (this.__optm) this.__optm.headers[h] = v;
        return _setHeader.call(this, h, v);
      };

      XMLHttpRequest.prototype.send = function (body) {
        var meta = this.__optm || {};
        var op = meta.op;
        var url = meta.rewrittenUrl || meta.url || "";

        // If open() didn't match but this is a POST, try again
        if (!op && meta.method && meta.method.toUpperCase() === "POST") {
          op = findOpForRequest(mgr, meta.url || "", "POST");
          if (op) meta.op = op;
        }

        // Rewrite POST body
        if (op && body && meta.method && meta.method.toUpperCase() === "POST") {
          body = rewriteBody(body, meta.headers, op, url);
        }

        // Response listener
        var xhr = this;
        this.addEventListener("load", function () {
          if (xhr.status >= 200 && xhr.status < 300 && meta.op) {
            handleResponse(mgr, url, meta.method, xhr.responseText, meta.op);
          }
        });

        return _send.call(this, body);
      };
    }

    // ---------- FETCH INTERCEPTOR ----------

    function installFetchInterceptor(mgr) {
      if (mgr._fetchInstalled) return;
      mgr._fetchInstalled = true;
      var _fetch = window.fetch;
      if (!_fetch) return;

      window.fetch = function (input, init) {
        var url = typeof input === "string" ? input : (input && input.url ? input.url : String(input));
        var method = (init && init.method) || "GET";

        try {
          var parsed = new URL(url, location.origin);
          if (isInterceptableApi(parsed.pathname)) {
            var op = findOpForRequest(mgr, url, method);
            if (op) {
              var newUrl = rewriteUrl(url, op);
              if (newUrl !== url) {
                if (typeof input === "string") input = newUrl;
                else input = new Request(newUrl, input);
                url = newUrl;
              }
              if (init && init.body && method.toUpperCase() === "POST") {
                init = Object.assign({}, init, {
                  body: rewriteBody(init.body, init.headers, op, url)
                });
              }

              return _fetch.call(this, input, init).then(function (response) {
                if (response.ok) {
                  var cloned = response.clone();
                  cloned.text().then(function (text) {
                    handleResponse(mgr, url, method, text, op);
                  }).catch(function () {});
                }
                return response;
              });
            }
          }
        } catch (_) {}

        return _fetch.call(this, input, init);
      };
    }

    // ---------- CLICK HANDLER ----------

    function installClickHandler(mgr) {
      if (mgr._clickInstalled) return;
      mgr._clickInstalled = true;

      document.addEventListener("click", function (e) {
        var el = e.target && e.target.closest ? e.target.closest("button, [role='button'], a") : null;
        if (!el) return;

        var card = el.closest(CARD_SEL);
        if (!card) return;

        // Determine click type
        var label = ((el.getAttribute("aria-label") || "") + " " + (el.textContent || "")).toLowerCase();
        var isShelfToggle = el.classList.contains("-shelfToggle") ||
          label.indexOf("to cart") > -1 ||
          label.indexOf("select") > -1;
        var isAddToList = el.classList.contains("m-shoplistsAddItem__button") ||
          label.indexOf("add to list") > -1 ||
          label.indexOf("playlist_add") > -1;

        if (!isShelfToggle && !isAddToList) return;

        // Find which instance owns this card
        var instInfo = mgr.findInstanceForCard(card);
        if (!instInfo) return;

        var inst = instInfo.instance;
        var cardIndex = instInfo.cardIndex;
        if (cardIndex < 0 || cardIndex >= inst.swappedCount) return;

        // Find the rec product for this card
        var p = null;
        var stampedSku = card.getAttribute("data-opt-sku");
        if (stampedSku) {
          p = inst.bySku[stampedSku];
          if (!p) p = inst.feedn.find(function (x) { return x && x.sku === stampedSku; });
        }
        if (!p && cardIndex >= 0 && inst.feedn[cardIndex]) p = inst.feedn[cardIndex];
        if (!p || !p.sku) return;

        // Prevent duplicate ops on the same card
        var existingOpId = card.getAttribute("data-opt-opid");
        if (existingOpId && mgr.pendingOps.has(existingOpId)) {
          var existingOp = mgr.pendingOps.get(existingOpId);
          if (Date.now() <= existingOp.expiresAt) return;
          mgr.clearOp(existingOpId);
        }

        var originalPid = card.getAttribute("data-opt-orig-pid") || "";
        if (!originalPid) return; // Not a swapped card

        var opId = "op-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
        var now = Date.now();

        mgr.pendingOps.set(opId, {
          opId: opId,
          instanceId: inst.instanceId,
          card: card,
          originalProductId: originalPid,
          newSku: p.sku,
          newFamilyId: p.familyId || "",
          createdAt: now,
          expiresAt: now + 4000,
          shelfRewritten: false,
          cartRewritten: false,
          apiType: isAddToList ? "list" : "cart"
        });

        card.setAttribute("data-opt-locked", "true");
        card.setAttribute("data-opt-opid", opId);

        // Auto-expire
        setTimeout(function () { mgr.clearOp(opId); }, 4000);
      }, true);
    }

    // ---------- FORM SUBMIT HANDLER ----------

    function installFormHandler(mgr) {
      if (mgr._formInstalled) return;
      mgr._formInstalled = true;

      document.addEventListener("submit", function (e) {
        var form = e.target;
        if (!form || mgr.pendingOps.size === 0) return;

        var op = null;
        mgr.pendingOps.forEach(function (o) {
          if (o.card && o.card.contains(form)) op = o;
        });
        if (!op) return;

        form.querySelectorAll("input[name='sku'], input[name='Sku'], input[name='SKU'], input[name='selectedSku']").forEach(function (input) {
          input.value = op.newSku;
        });
      }, true);
    }

    // ---------- SMARTRECS CALLBACK ----------

    function installSmartRecs(mgr) {
      if (mgr._smartRecsInstalled) return;
      mgr._smartRecsInstalled = true;

      var origCb = window.PeeriusCallbacks && window.PeeriusCallbacks.smartRecs;
      window.PeeriusCallbacks = window.PeeriusCallbacks || {};

      window.PeeriusCallbacks.smartRecs = function (json) {
        // Dispatch to all registered instances
        Object.keys(mgr.instances).forEach(function (id) {
          var inst = mgr.instances[id];
          processRecsForInstance(mgr, inst, json);
        });

        // Call original
        if (typeof origCb === "function") {
          try { origCb(json); } catch (_) {}
        }
      };
    }

    function processRecsForInstance(mgr, inst, json) {
      if (inst.recsReady && inst.applied) return;

      var culture = getCulture();
      var cultureSuffix = "";
      if (culture === "enus" || culture === "esus") cultureSuffix = "US";
      else if (culture === "enca" || culture === "frca") cultureSuffix = "CA";
      else if (culture === "esmx") cultureSuffix = "MX";

      var requestedName = String(inst.positionName || "").trim();
      var baseName = requestedName.replace(/(US|CA|MX)$/i, "");
      var hasSuffix = /(US|CA|MX)$/i.test(requestedName);
      var targets = {};

      function addTarget(name) {
        var n = String(name || "").trim().toLowerCase();
        if (n) targets[n] = true;
      }

      addTarget(requestedName);
      addTarget(baseName);
      if (cultureSuffix) addTarget(baseName + cultureSuffix);
      if (!hasSuffix && cultureSuffix) addTarget(requestedName + cultureSuffix);

      var widgets = (json || []).filter(function (w) {
        var pos = String((w && w.position) || "").trim().toLowerCase();
        var wid = String((w && w.widget) || "").trim().toLowerCase();
        return !!targets[pos] || !!targets[wid];
      });
      if (widgets.length === 0) return;

      var preferred = [];
      if (hasSuffix) {
        preferred.push(requestedName.toLowerCase());
        preferred.push((baseName + cultureSuffix).toLowerCase());
        preferred.push(baseName.toLowerCase());
      } else {
        preferred.push((requestedName + cultureSuffix).toLowerCase());
        preferred.push(requestedName.toLowerCase());
      }

      var widget = null;
      preferred.some(function (name) {
        var match = widgets.find(function (w) {
          var wid = String((w && w.widget) || "").trim().toLowerCase();
          var pos = String((w && w.position) || "").trim().toLowerCase();
          return wid === name || pos === name;
        });
        if (match) {
          widget = match;
          return true;
        }
        return false;
      });

      if (!widget && widgets.length === 1) widget = widgets[0];
      if (!widget) widget = widgets[0];
      if (!widget || !Array.isArray(widget.recs) || widget.recs.length === 0) return;

      inst.feedn = widget.recs.map(normRecsProduct).filter(function (p) { return p !== null; });

      // Build lookup indexes
      inst.byTitle = {};
      inst.bySku = {};
      inst.feedn.forEach(function (p) {
        if (p.title) inst.byTitle[normText(p.title)] = p;
        if (p.sku) inst.bySku[p.sku] = p;
      });

      inst.recsReady = true;
      tryApply(inst);
    }

    // ---------- INSTANCE INIT ----------

    function initInstance(mgr, inst) {
      if (!inst.carouselSelector) return;

      function waitForCarousel() {
        var all = document.querySelectorAll(inst.carouselSelector);
        if (all.length === 0) return;

        var carousel = findTargetCarousel(inst);
        if (!carousel) {
          setTimeout(waitForCarousel, 100);
          return;
        }

        // Wait for cards
        function waitForCards() {
          var cards = carousel.querySelectorAll(CARD_SEL);
          if (cards.length > 0) {
            inst.carouselReady = true;
            tryApply(inst);
            setupObserver(inst);
          } else {
            setTimeout(waitForCards, 100);
          }
        }
        setTimeout(waitForCards, 200);

        // Fallback: reveal carousel after 8s even if recs don't arrive
        var elapsed = 0;
        var fallbackInterval = 500;
        function fallbackReveal() {
          elapsed += fallbackInterval;
          if (inst.applied) {
            carousel.setAttribute("data-opt-ready", "true");
            return;
          }
          if (elapsed >= 8000) {
            if (inst.recsReady) tryApply(inst);
            setTimeout(function () { carousel.setAttribute("data-opt-ready", "true"); }, 500);
            return;
          }
          setTimeout(fallbackReveal, fallbackInterval);
        }
        setTimeout(fallbackReveal, fallbackInterval);

        // Position carousel
        setTimeout(function () { positionCarousel(inst); }, 200);
      }

      waitForCarousel();
    }

    // ========== MANAGER OBJECT ==========

    var manager = {
      _xhrInstalled: false,
      _fetchInstalled: false,
      _clickInstalled: false,
      _formInstalled: false,
      _smartRecsInstalled: false,
      instances: {},
      pendingOps: new Map(),

      getCulture: getCulture,

      register: function (instanceId, config) {
        var inst = {
          instanceId: instanceId,
          carouselSelector: config.carouselSelector,
          titleCopy: config.titleCopy,
          replaceCount: config.replaceCount,
          positionName: config.positionName,
          positionTarget: config.positionTarget,
          positionType: config.positionType,
          targetHeading: config.targetHeading,
          targetCarousel: null,
          feedn: [],
          byTitle: {},
          bySku: {},
          swappedCount: 0,
          applied: false,
          recsReady: false,
          carouselReady: false,
          _observer: null
        };
        this.instances[instanceId] = inst;

        // Install global handlers once
        installClickHandler(this);
        installXhrInterceptor(this);
        installFetchInterceptor(this);
        installFormHandler(this);
        installSmartRecs(this);

        // Init this instance (find carousel, wait for cards)
        if (document.readyState === "loading") {
          var self = this;
          document.addEventListener("DOMContentLoaded", function () {
            setTimeout(function () { initInstance(self, inst); }, 100);
          });
        } else {
          var self = this;
          setTimeout(function () { initInstance(self, inst); }, 100);
        }
      },

      findInstanceForCard: function (card) {
        var keys = Object.keys(this.instances);
        for (var i = 0; i < keys.length; i++) {
          var inst = this.instances[keys[i]];
          if (!inst.targetCarousel || !inst.applied) continue;
          if (!inst.targetCarousel.contains(card)) continue;

          var cards = Array.prototype.slice.call(inst.targetCarousel.querySelectorAll(CARD_SEL));
          var idx = cards.indexOf(card);
          if (idx >= 0) return { instance: inst, cardIndex: idx };
        }
        return null;
      },

      clearOp: function (opId) {
        var op = this.pendingOps.get(opId);
        if (op) {
          op.card.removeAttribute("data-opt-locked");
          op.card.removeAttribute("data-opt-opid");
          this.pendingOps.delete(opId);
        }
      }
    };

    return manager;
  }
})();
