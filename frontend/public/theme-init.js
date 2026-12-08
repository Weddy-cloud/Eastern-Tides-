// Applies the saved colour theme before the first paint, so dark-mode users never see a white flash.
// Kept as a plain external script (not inline) so the Content Security Policy can forbid inline scripts.
// The storage key must match THEME_STORAGE_KEY in src/lib/theme.ts.
(function () {
  try {
    var pref = localStorage.getItem("et-theme");
    var dark = pref === "dark" || (pref !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  } catch {
    document.documentElement.setAttribute("data-theme", "light");
  }
})();
