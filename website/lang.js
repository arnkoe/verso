(function () {
  "use strict";

  // Each language has its own URL: English at /, French under /fr/. Visitors
  // are never redirected; an English page only suggests the French one when
  // the browser prefers French, until they pick a language or close the bar.
  // That choice lasts for the visit.
  var KEY = "verso-lang";

  function get() {
    try { return sessionStorage.getItem(KEY); } catch (e) { return null; }
  }
  function set(value) {
    try { sessionStorage.setItem(KEY, value); } catch (e) { /* ignore */ }
  }

  document.querySelectorAll(".lang a[hreflang]").forEach(function (a) {
    a.addEventListener("click", function () { set(a.getAttribute("hreflang")); });
  });

  var bar = document.getElementById("lang-suggest");
  if (!bar || get()) return;

  var langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
  for (var i = 0; i < langs.length; i++) {
    var l = String(langs[i]).slice(0, 2).toLowerCase();
    if (l === "en") return;
    if (l === "fr") break;
  }
  if (i === langs.length) return;

  bar.hidden = false;
  bar.querySelector("button").addEventListener("click", function () {
    set("en");
    bar.hidden = true;
  });
})();
