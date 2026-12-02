/* Optimizely Product Carousel with Product Recs v2 — Undo */
(function () {
  "use strict";

  var INSTANCE_ID = "{{ extension.$instance }}";
  var CARD_SEL = ".m-prodCard";
  var HEADING_SEL = "h3.o-productCarouselVue__title";

  var mgr = window.__optCarouselManager;

  // 1. Disconnect MutationObserver for this instance
  if (mgr && mgr.instances && mgr.instances[INSTANCE_ID]) {
    var inst = mgr.instances[INSTANCE_ID];

    if (inst._observer) {
      inst._observer.disconnect();
      inst._observer = null;
    }

    // 2. Restore heading
    if (inst.targetCarousel) {
      var heading = inst.targetCarousel.querySelector(HEADING_SEL);
      if (heading && heading.hasAttribute("data-opt-orig-heading")) {
        heading.textContent = heading.getAttribute("data-opt-orig-heading");
        heading.removeAttribute("data-opt-orig-heading");
        heading.removeAttribute("data-opt-instance");
      }

      // 3. Restore cards
      var cards = inst.targetCarousel.querySelectorAll(CARD_SEL);
      cards.forEach(function (card) {
        // Restore original productId
        var origPid = card.getAttribute("data-opt-orig-pid");
        if (origPid) {
          card.setAttribute("data-productid", origPid);
        }

        // Remove operation lock if present
        card.removeAttribute("data-opt-locked");
        card.removeAttribute("data-opt-opid");

        // Remove v2 tracking attributes
        card.removeAttribute("data-opt-orig-pid");
        card.removeAttribute("data-opt-sku");
        card.removeAttribute("data-opt-id");
        card.removeAttribute("data-opt-familyid");
        card.removeAttribute("data-opt-instance");
      });

      // 4. Remove target marker and reveal carousel
      inst.targetCarousel.removeAttribute("data-opt-target-" + INSTANCE_ID);
      inst.targetCarousel.setAttribute("data-opt-ready", "true");
    }

    // 5. Clear any pending operations for this instance
    if (mgr.pendingOps) {
      var toDelete = [];
      mgr.pendingOps.forEach(function (op, opId) {
        if (op.instanceId === INSTANCE_ID) toDelete.push(opId);
      });
      toDelete.forEach(function (opId) { mgr.clearOp(opId); });
    }

    // 6. Deregister instance
    delete mgr.instances[INSTANCE_ID];
  }

  // 7. Remove anti-flicker style for this instance
  var afStyle = document.getElementById("optv2-af-" + INSTANCE_ID);
  if (afStyle) afStyle.remove();

  // 8. If no instances remain, clean up global manager
  if (mgr && mgr.instances && Object.keys(mgr.instances).length === 0) {
    delete window.__optCarouselManager;
  }
})();
