/*
 * Reset behavior:
 * - Cancel a pending "wait for app" timer.
 * - Remove the modal, its key/mutation listeners and the html.optly-pm-open
 *   class (which un-hides the app's own modals and restores page scroll).
 * - The once-per-session flag in sessionStorage is intentionally left alone.
 */
(function () {
  var key = String(extension.$instance);
  var store = window.__ovw && window.__ovw[key];
  if (!store) return;

  if (store.timer) clearTimeout(store.timer);
  if (store.cleanup) store.cleanup();

  var node = document.getElementById('optimizely-extension-' + key);
  if (node && node.parentNode) node.parentNode.removeChild(node);
  document.documentElement.classList.remove('optly-pm-open');

  delete window.__ovw[key];
})();
