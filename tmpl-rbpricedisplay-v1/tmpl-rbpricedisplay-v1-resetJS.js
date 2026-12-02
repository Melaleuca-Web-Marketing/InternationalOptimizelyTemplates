/*
 * Reset behavior:
 * - Stop the MutationObserver and any pending re-apply.
 * - Remove every Base Price / Discount block this template inserted.
 */
(function () {
  var key = String(extension.$instance);
  var store = window.__ovw && window.__ovw[key];

  if (store) {
    if (store.observer) store.observer.disconnect();
    if (store.timer) clearTimeout(store.timer);
    if (store.poll) clearInterval(store.poll);
  }

  var nodes = document.querySelectorAll('[data-rbpd]');
  for (var i = 0; i < nodes.length; i++) nodes[i].parentNode.removeChild(nodes[i]);

  if (store) delete window.__ovw[key];
})();
