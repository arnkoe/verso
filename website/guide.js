(function () {
  "use strict";

  // The user guide is the repository README, fetched from GitHub on every
  // visit: a push to master shows up here without redeploying the site
  // (raw.githubusercontent.com caches files for 5 minutes).
  var REPO = "arnkoe/verso";
  var RAW = "https://raw.githubusercontent.com/" + REPO + "/master/";
  var BLOB = "https://github.com/" + REPO + "/blob/master/";
  var FILES = { fr: "README.fr.md", en: "README.md" };

  // Only the part of the README between these markers is shown. Without
  // them, the whole README is shown minus its title and language link.
  var START = "<!-- website:start -->";
  var END = "<!-- website:end -->";

  // Each language has its own page (/guide.html in English, /fr/guide.html
  // in French); only the messages built here differ between them.
  var STRINGS = {
    fr: {
      error:"Le mode d'emploi n'a pas pu être chargé.",
      errorLink: "Le lire sur GitHub"
    },
    en: {
      error:"The user guide could not be loaded.",
      errorLink: "Read it on GitHub"
    }
  };

  var lang = document.documentElement.lang === "fr" ? "fr" : "en";

  function t(key) {
    return STRINGS[lang][key];
  }

  // Same anchors as GitHub, so links to a section work on both.
  function slugger() {
    var seen = {};
    return function (text) {
      var base = text.trim().toLowerCase()
        .replace(/[^\p{L}\p{N}\s_-]/gu, "")
        .replace(/\s/g, "-");
      var n = seen[base] || 0;
      seen[base] = n + 1;
      return n ? base + "-" + n : base;
    };
  }

  function extract(md) {
    var s = md.indexOf(START);
    var e = md.indexOf(END);
    var rest = e >= 0 ? md.slice(e + END.length) : "";
    var tech = /^## (.+)$/m.exec(rest);
    var body;
    if (s >= 0 && e > s) {
      body = md.slice(s + START.length, e);
    } else {
      body = md
        .replace(/^# .*\n/, "")
        .replace(/^\*\[[^\]]*\]\(README(\.fr)?\.md\)\*\s*$/m, "");
    }
    return { body: body, tech: tech ? slugger()(tech[1]) : "" };
  }

  // French puts a space before : ; ! ? and inside « »; the README uses plain
  // spaces, which lets a narrow screen push the sign alone onto a new line.
  function frenchSpacing(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      if (node.parentNode.closest("code, pre")) continue;
      node.nodeValue = node.nodeValue
        .replace(/« /g, "« ")
        .replace(/ (?=[»:;!?])/g, " ");
    }
  }

  function render(md) {
    var part = extract(md);
    var html = DOMPurify.sanitize(marked.parse(part.body));
    var box = document.getElementById("guide-body");
    box.innerHTML = html;
    if (lang === "fr") frenchSpacing(box);

    // Relative links point into the repository.
    box.querySelectorAll("a[href]").forEach(function (a) {
      var href = a.getAttribute("href");
      if (!/^([a-z]+:|#)/i.test(href)) a.href = BLOB + href.replace(/^\.\//, "");
    });

    var slug = slugger();
    var toc = document.getElementById("toc");
    toc.innerHTML = "";
    box.querySelectorAll("h2, h3").forEach(function (h) {
      h.id = slug(h.textContent);
      var li = document.createElement("li");
      li.className = h.tagName === "H3" ? "sub" : "";
      var a = document.createElement("a");
      a.href = "#" + h.id;
      a.textContent = h.textContent;
      li.appendChild(a);
      toc.appendChild(li);
    });
    document.querySelector(".toc").hidden = !toc.children.length;

    var tech = document.getElementById("guide-tech");
    tech.href = BLOB + FILES[lang] + (part.tech ? "#" + part.tech : "");
    document.getElementById("guide-more").hidden = !part.tech;

    if (location.hash) {
      var target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) target.scrollIntoView();
    }
  }

  function showError() {
    var box = document.getElementById("guide-body");
    box.innerHTML = "";
    var p = document.createElement("p");
    p.className = "guide-status";
    p.textContent = t("error") + " ";
    var a = document.createElement("a");
    a.href = BLOB + FILES[lang];
    a.textContent = t("errorLink");
    p.appendChild(a);
    box.appendChild(p);
    document.querySelector(".toc").hidden = true;
    document.getElementById("guide-more").hidden = true;
  }

  // The page starts with a loading message in its own language.
  function load() {
    if (typeof marked === "undefined" || typeof DOMPurify === "undefined") return showError();
    fetch(RAW + FILES[lang])
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(render)
      .catch(showError);
  }

  document.getElementById("year").textContent = new Date().getFullYear();
  load();
})();
