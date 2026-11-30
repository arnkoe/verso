(function () {
  "use strict";

  var REPO = "arnkoe/verso";
  var RELEASES_URL = "https://github.com/" + REPO + "/releases/latest";
  // Windows visitors are sent to the Microsoft Store (no SmartScreen warning,
  // the Store installs updates); the GitHub installer stays as an alternative.
  var STORE_URL = "https://apps.microsoft.com/detail/9NWQB0RHD7SQ";

  // Asset name patterns produced by .github/workflows/release.yml (tauri-action).
  var ASSETS = {
    win: /_x64-setup\.exe$/,
    macArm: /_aarch64\.dmg$/,
    macIntel: /_x64\.dmg$/
  };

  // Each language has its own page (/ in English, /fr/ in French); only the
  // strings built here differ between them.
  var LABELS = {
    fr: { generic: "Télécharger Verso", win: "Télécharger pour Windows", macArm: "Télécharger pour Mac", macIntel: "Télécharger pour Mac (Intel)" },
    en: { generic: "Download Verso", win: "Download for Windows", macArm: "Download for Mac", macIntel: "Download for Mac (Intel)" }
  };

  var lang = document.documentElement.lang === "fr" ? "fr" : "en";
  var platform = detectPlatform();
  var release = null;

  // Same modifier key as the app shows: ⌘ on Mac, Ctrl elsewhere.
  if (/Mac/i.test(navigator.platform || navigator.userAgent || "")) {
    document.querySelectorAll("kbd[data-mod]").forEach(function (k) { k.textContent = "⌘"; });
  }

  function detectPlatform() {
    var ua = navigator.userAgent || "";
    var p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
    if (/iPhone|iPad|iPod|Android/i.test(ua)) return null;
    // iPadOS Safari reports itself as a Mac; a touch screen gives it away.
    if (/Mac/i.test(p + ua) && navigator.maxTouchPoints > 1) return null;
    if (/Win/i.test(p) || /Windows/i.test(ua)) return "win";
    if (/Mac/i.test(p) || /Macintosh/i.test(ua)) return isIntelMac() ? "macIntel" : "macArm";
    return null;
  }

  // Browsers do not expose the CPU architecture of a Mac. The GPU name is the
  // best available hint: Intel Macs report an Intel (or AMD) GPU, Apple
  // Silicon reports "Apple M...". When unsure, assume Apple Silicon, which
  // every Mac sold since 2021 uses.
  function isIntelMac() {
    try {
      var gl = document.createElement("canvas").getContext("webgl");
      var ext = gl && gl.getExtension("WEBGL_debug_renderer_info");
      var renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "";
      return /Intel|AMD|Radeon/i.test(renderer);
    } catch (e) {
      return false;
    }
  }

  function formatSize(bytes) {
    return (bytes / 1048576).toFixed(0) + (lang === "en" ? " MB" : " Mo");
  }

  function renderDownloads() {
    var urls = {};
    if (release) {
      release.assets.forEach(function (a) {
        Object.keys(ASSETS).forEach(function (k) {
          if (ASSETS[k].test(a.name)) urls[k] = a;
        });
      });
    }

    document.querySelectorAll("[data-asset]").forEach(function (link) {
      var key = link.getAttribute("data-asset");
      var asset = urls[key];
      link.href = asset ? asset.browser_download_url : RELEASES_URL;
      var size = document.querySelector('[data-size="' + key + '"]');
      if (size) size.textContent = asset ? formatSize(asset.size) : "";
    });

    document.querySelectorAll("[data-platform]").forEach(function (link) {
      link.classList.toggle("recommended", link.getAttribute("data-platform") === platform);
    });

    var primary = document.getElementById("primary-download");
    var label = document.getElementById("primary-label");
    label.textContent = LABELS[lang][platform || "generic"];
    if (platform === "win") primary.href = STORE_URL;
    else primary.href = platform && urls[platform] ? urls[platform].browser_download_url : RELEASES_URL;

    var v = document.getElementById("version-line");
    v.textContent = release ? "Version " + release.tag_name.replace(/^verso-v/, "") : "";
  }

  function loadRelease() {
    fetch("https://api.github.com/repos/" + REPO + "/releases/latest", {
      headers: { Accept: "application/vnd.github+json" }
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data && Array.isArray(data.assets)) {
          release = data;
          renderDownloads();
        }
      })
      .catch(function () { /* keep links to the releases page */ });
  }

  document.getElementById("year").textContent = new Date().getFullYear();
  renderDownloads();
  loadRelease();
})();
