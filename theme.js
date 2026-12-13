const PortfolioTheme = (() => {
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const storageKey = 'jin-wang-color-theme';
  let choice;

  try {
    const value = window.localStorage.getItem(storageKey);
    if (value === 'light' || value === 'dark') choice = value;
  } catch {
    // System colors also work when browser storage is unavailable.
  }

  function apply() {
    const mode = choice || (system.matches ? 'dark' : 'light');
    if (root.dataset.theme === mode) return;
    root.dataset.theme = mode;
    themeColor.content = mode === 'dark' ? '#080b12' : '#f7f9fe';
    window.dispatchEvent(new Event('portfolio-themechange'));
  }

  function select(mode) {
    choice = mode;
    try {
      window.localStorage.setItem(storageKey, mode);
    } catch {
      // Apply the selection for the current page.
    }
    apply();
  }

  system.addEventListener('change', apply);
  apply();

  return {
    get current() { return root.dataset.theme; },
    select,
  };
})();
