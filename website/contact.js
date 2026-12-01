// Contact form (home page, #contact): sends the message to
// feedback.php, the same endpoint as the app's About window, and shows the
// result without leaving the page.
(function () {
  const STRINGS = {
    en: {
      sending: "Sending…",
      sent: "Thank you, your message has been sent.",
      empty: "Please write a message.",
      email: "Please enter a valid e-mail address.",
      count: "You can attach up to 5 files.",
      too_large: "The attachments are too large (10 MB per file, 20 MB in total).",
      type: "One of the attached files is not an accepted type.",
      rate: "Too many messages sent recently. Please try again in an hour.",
      network: "The message could not be sent. Check your connection and try again.",
      server: "The message could not be sent. Please try again later, or write to verso@akurba.com.",
    },
    fr: {
      sending: "Envoi en cours…",
      sent: "Merci, votre message a bien été envoyé.",
      empty: "Veuillez écrire un message.",
      email: "Veuillez saisir une adresse e-mail valide.",
      count: "Vous pouvez joindre 5 fichiers au plus.",
      too_large: "Les pièces jointes sont trop lourdes (10 Mo par fichier, 20 Mo en tout).",
      type: "Un des fichiers joints n'est pas d'un type accepté.",
      rate: "Trop de messages envoyés récemment. Réessayez dans une heure.",
      network: "Le message n'a pas pu être envoyé. Vérifiez votre connexion et réessayez.",
      server: "Le message n'a pas pu être envoyé. Réessayez plus tard, ou écrivez à verso@akurba.com.",
    },
  };
  const t = STRINGS[document.documentElement.lang] || STRINGS.en;
  // Same limits as feedback.php.
  const EXTS = ["png", "jpg", "jpeg", "webp", "pdf", "txt", "log", "xml", "json", "vsongs", "vbible", "zip"];
  const MAX_FILES = 5;
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const MAX_TOTAL_BYTES = 20 * 1024 * 1024;

  const form = document.getElementById("contact-form");
  if (!form) return;
  const status = document.getElementById("contact-status");
  const button = form.querySelector("button[type=submit]");
  const email = form.elements.email;
  const message = form.elements.message;
  const files = form.elements["attachments[]"];
  const fileNames = document.getElementById("cf-files-names");
  const noFile = fileNames.textContent;

  // The native file input is hidden behind a styled button; list the chosen
  // files next to it, as text that can wrap.
  function showFileNames() {
    const names = Array.from(files.files, (file) => file.name);
    fileNames.textContent = names.length ? names.join(", ") : noFile;
  }
  files.addEventListener("change", showFileNames);
  showFileNames();

  function show(text, kind) {
    status.textContent = text;
    status.className = "contact-status" + (kind ? " " + kind : "");
  }

  function fail(code, field) {
    show(t[code] || t.server, "error");
    if (field) {
      field.setAttribute("aria-invalid", "true");
      field.focus();
    }
  }

  // Returns the error code of the first problem found, or "".
  function checkFiles() {
    const list = Array.from(files.files);
    if (list.length > MAX_FILES) return "count";
    let total = 0;
    for (const file of list) {
      const ext = file.name.split(".").pop().toLowerCase();
      if (!EXTS.includes(ext)) return "type";
      if (file.size > MAX_FILE_BYTES) return "too_large";
      total += file.size;
    }
    return total > MAX_TOTAL_BYTES ? "too_large" : "";
  }

  form.addEventListener("input", (e) => {
    e.target.removeAttribute("aria-invalid");
    if (status.classList.contains("error")) show("", "");
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    email.value = email.value.trim();
    if (!email.value || !email.checkValidity()) return fail("email", email);
    if (!message.value.trim()) return fail("empty", message);
    const fileError = checkFiles();
    if (fileError) return fail(fileError, files);

    const data = new FormData(form);
    data.append("platform", "Website");
    data.append("lang", document.documentElement.lang === "fr" ? "fr" : "en");

    button.disabled = true;
    show(t.sending, "");
    let error = "";
    try {
      const response = await fetch(form.action, { method: "POST", body: data });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) error = result.error || "server";
    } catch {
      error = "network";
    }
    button.disabled = false;
    if (error) {
      const field = { email: email, empty: message, count: files, too_large: files, type: files }[error];
      return fail(error, field);
    }
    form.reset();
    showFileNames();
    show(t.sent, "ok");
  });
})();
