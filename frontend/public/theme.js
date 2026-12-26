// Runs before the first paint, so a dark page never flashes white. A file of its own, because the
// content security policy allows no inline scripts.
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem('tessaly:theme');
  } catch {
    // Storage can be blocked. The system setting decides then.
  }
  var dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
})();
