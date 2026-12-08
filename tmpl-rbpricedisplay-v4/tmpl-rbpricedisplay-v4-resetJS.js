/*
 * Reset behavior:
 * - Stop the MutationObserver, pending re-apply and retry loop.
 * - Remove every price block and the injected style this template added.
 */
(function () {
  var key = String(extension.$instance);
  var store = window.__ovw && window.__ovw[key];

  if (store) {
    if (store.observer) store.observer.disconnect();
    if (store.timer) clearTimeout(store.timer);
    if (store.poll) clearInterval(store.poll);
  }

  var nodes = document.querySelectorAll('[data-rbpd],[data-rbpd-style]');
  for (var i = 0; i < nodes.length; i++) nodes[i].parentNode.removeChild(nodes[i]);

  if (store) delete window.__ovw[key];
  if (window.__rbpdOwner === key) delete window.__rbpdOwner;
})();
