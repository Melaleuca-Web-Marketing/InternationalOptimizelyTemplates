/*
 * Priority Modal v1 — modal that supersedes every other modal on the page.
 *
 * Looks like the Pending Order / Payment Issue modal (.o-modal). To win over
 * the app's own modals it:
 *   - renders at z-index 2147483000 (the app's .o-modal is 9),
 *   - adds html.optly-pm-open, which the CSS part uses to hide .o-modal,
 *     .o-shelf, open <dialog>s and other [role=dialog]/[aria-modal] nodes,
 *   - waits for the Vue app (#vApp) to mount before opening, so the app's
 *     modal can't render on top of it afterwards,
 *   - keeps itself the last child of <body> if anything is appended later.
 *
 * Closing: the button always closes. When "Allow Extra Ways To Close" is on,
 * the X, Esc and a backdrop click close it too; when off, the X is hidden.
 *
 * Frequency: once per browser session (sessionStorage) or every page load.
 * Path guard: only opens when location.pathname matches the Path Pattern
 * (default = home page); blank = any page.
 */
(function () {
  var utils = window.optimizely && window.optimizely.get('utils');
  if (!utils) return;

  var key = String(extension.$instance);
  var id  = 'optimizely-extension-' + key;
  var SEEN_KEY = 'optly_pm_seen_' + key;
  var OPEN_CLASS = 'optly-pm-open';

  var allowDismiss = String(extension.allowDismiss) !== 'false';
  var oncePerSession = String(extension.oncePerSession) !== 'false';
  var pattern = (extension.pathPattern || '').trim();

  // Per-instance store (shared with reset)
  window.__ovw = window.__ovw || {};
  var store = window.__ovw[key] = window.__ovw[key] || {};

  // Path guard
  if (pattern) {
    try { if (!new RegExp(pattern, 'i').test(location.pathname)) return; }
    catch (e) { /* bad regex: ignore the guard rather than never showing */ }
  }

  // Frequency guard / already dismissed in this page view
  if (store.dismissed) return;
  try { if (oncePerSession && sessionStorage.getItem(SEEN_KEY) === '1') return; } catch (e) {}

  // Clean up a previous run of this instance
  if (store.cleanup) store.cleanup();
  if (store.timer) clearTimeout(store.timer);

  function open() {
    var existing = document.getElementById(id);
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    document.body.insertAdjacentHTML('beforeend', extension.$html);
    var root = document.getElementById(id);
    if (!root) return;

    if (!allowDismiss) root.className += ' optly-pm--static';
    document.documentElement.classList.add(OPEN_CLASS);
    try { if (oncePerSession) sessionStorage.setItem(SEEN_KEY, '1'); } catch (e) {}

    var previouslyFocused = document.activeElement;
    // Title and button are hidden by CSS when blank; focus whichever control exists.
    var btn = root.querySelector('.optly-pm__btn');
    var xBtn = root.querySelector('.optly-pm__close');
    var firstFocus = (btn && btn.textContent.trim()) ? btn : (allowDismiss ? xBtn : null);
    if (firstFocus) firstFocus.focus();

    function onKey(e) {
      if (e.key === 'Escape' && allowDismiss) { e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      var f = root.querySelectorAll('button');
      var visible = [];
      for (var i = 0; i < f.length; i++) if (f[i].offsetParent !== null) visible.push(f[i]);
      if (!visible.length) return;
      var first = visible[0], last = visible[visible.length - 1];
      if (!root.contains(document.activeElement)) { first.focus(); e.preventDefault(); }
      else if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
    }
    document.addEventListener('keydown', onKey, true);

    // The app appends its own modals late; keep ours last so it stays on top.
    var observer = new MutationObserver(function () {
      if (document.body.lastElementChild !== root) document.body.appendChild(root);
    });
    observer.observe(document.body, { childList: true });

    function teardown() {
      document.removeEventListener('keydown', onKey, true);
      observer.disconnect();
      if (root.parentNode) root.parentNode.removeChild(root);
      document.documentElement.classList.remove(OPEN_CLASS);
    }

    function close() {
      store.dismissed = true;
      teardown();
      if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
    }

    if (btn) btn.addEventListener('click', close);
    if (allowDismiss) {
      xBtn.addEventListener('click', close);
      root.addEventListener('mousedown', function (e) { if (e.target === root) close(); });
    }

    store.cleanup = teardown;
  }

  // Wait for the SPA to mount so the app's own modal can't render over us.
  var tries = 0;
  (function wait() {
    var app = document.getElementById('vApp');
    if (document.body && app && app.children.length) { store.timer = null; return open(); }
    if (++tries > 40) { store.timer = null; return open(); } // ~10s fallback
    store.timer = setTimeout(wait, 250);
  })();
})();
