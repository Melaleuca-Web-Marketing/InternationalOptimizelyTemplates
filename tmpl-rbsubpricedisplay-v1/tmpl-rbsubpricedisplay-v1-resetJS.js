/*
 * Reset behavior:
 * - Stop the frequency change listener, MutationObserver, pending re-apply and retry loop.
 * - Remove every price block and the injected style this template added.
 * - Restore the site's Frequency option text (v1.1 "Save $X").
 */
(function () {
  var key = String(extension.$instance);
  var store = window.__ovw && window.__ovw[key];

  if (store) {
    if (store.observer) store.observer.disconnect();
    if (store.timer) clearTimeout(store.timer);
    if (store.poll) clearInterval(store.poll);
    if (store.onChange) document.removeEventListener('change', store.onChange, true);
  }

  var nodes = document.querySelectorAll('[data-rbsub],[data-rbsub-style]');
  for (var i = 0; i < nodes.length; i++) nodes[i].parentNode.removeChild(nodes[i]);

  // Frequency options: put back the site's text where this template added "(Save $X)"
  var opts = document.querySelectorAll('option[data-rbsub-orig]');
  for (var j = 0; j < opts.length; j++) {
    var o = opts[j];
    var n = o.childNodes.length === 1 && o.firstChild.nodeType === 3 ? o.firstChild : null;
    if (n && o.getAttribute('data-rbsub-set') === o.textContent) n.nodeValue = o.getAttribute('data-rbsub-orig');
    o.removeAttribute('data-rbsub-set');
    o.removeAttribute('data-rbsub-orig');
  }

  if (store) delete window.__ovw[key];
  if (window.__rbsubOwner === key) delete window.__rbsubOwner;
})();
