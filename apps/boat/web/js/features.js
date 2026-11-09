/* Server-injected capabilities; raw/static shells also default to suspended. */
(function () {
  "use strict";
  const B = window.BOAT = window.BOAT || {};
  B.features = Object.freeze({ wellness: window.BOAT_FEATURES?.wellness === true, taskReflection: window.BOAT_FEATURES?.taskReflection === true });
  document.documentElement.dataset.wellness = String(B.features.wellness);
  document.documentElement.dataset.taskReflection = String(B.features.taskReflection);
})();
