(function () {
  var capacitor = window.Capacitor;
  var isNative = Boolean(capacitor && capacitor.isNativePlatform && capacitor.isNativePlatform());
  var platform = capacitor && typeof capacitor.getPlatform === 'function'
    ? capacitor.getPlatform()
    : 'web';

  window.UpLoopNative = {
    isNative: isNative,
    platform: platform
  };
})();
