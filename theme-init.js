/* Apply the saved (or system) theme before the first paint to avoid a flash. */
(function () {
  var theme = "light";
  try {
    theme = localStorage.getItem("cas-zero:theme") ||
      (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  } catch (e) {}
  document.documentElement.setAttribute("data-theme", theme);
  var look = "neon";
  try { var saved = localStorage.getItem("medics:style"); look = saved === "classique" || saved === "menthe" ? saved : "neon"; } catch (e) {}
  if (look === "neon" || look === "menthe") document.documentElement.setAttribute("data-style", look);
  /* The opening animation plays once per visit, not every time the menu is reopened. */
  if (sessionStorage.getItem("medics:splash")) document.documentElement.classList.add("no-splash");
  else sessionStorage.setItem("medics:splash", "1");
})();
