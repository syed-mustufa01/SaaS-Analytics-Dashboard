/* Runs first. The page may be shown inside a viewer that sets its theme on <html data-theme>, which should count as the system theme. */
(function () {
  var root = document.documentElement;
  var real = window.matchMedia.bind(window);
  var dark = real('(prefers-color-scheme: dark)');
  var listeners = new Set();
  var isDark = function () {
    return root.dataset.theme ? root.dataset.theme === 'dark' : dark.matches;
  };
  window.matchMedia = function (query) {
    if (query !== '(prefers-color-scheme: dark)') return real(query);
    return {
      media: query,
      get matches() {
        return isDark();
      },
      addEventListener: function (_type, listener) {
        listeners.add(listener);
      },
      removeEventListener: function (_type, listener) {
        listeners.delete(listener);
      },
    };
  };
  var tell = function () {
    listeners.forEach(function (listener) {
      listener({ matches: isDark() });
    });
  };
  new MutationObserver(tell).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  dark.addEventListener('change', tell);
  // The PDF writer collects its output with this.
  window.Buffer = {
    isBuffer: function () {
      return false;
    },
    concat: function (parts) {
      return new Blob(parts);
    },
  };
})();
