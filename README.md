# Verso

*[Français](README.fr.md)*

<!-- website:start -->

Verso projects songs and Bible texts onto a large screen or a video projector during a church service.

You work in the **operator** window on your computer; whatever you choose there appears full screen on the projector, in a second window.

The interface is available in **English** (the default) and **French**; you can switch language at any time in Settings.

---

## Installing Verso

The simplest way: go to **[verso.akurba.com](https://verso.akurba.com)** and click the download button, which picks the right option for your computer. On Windows, it opens the **[Microsoft Store](https://apps.microsoft.com/detail/9NWQB0RHD7SQ)**, where Verso is called **Verso Projection**: no warning, and the Store takes care of updates. On Mac, it downloads the right file: then skip to step 3.

You can also download the files from GitHub:

1. Go to the [**Releases** page](https://github.com/arnkoe/verso/releases/latest), then open the **Assets** section at the bottom of the latest release.
2. Download the file that matches your computer:
   - **Windows**: the file whose name ends in `setup.exe`.
   - **Recent Mac (Apple Silicon, since 2020)**: the `.dmg` file whose name contains `aarch64`.
   - **Older Mac (Intel chip)**: the `.dmg` file whose name contains `x64`.

   To find out which Mac you have: Apple menu  (top left) → **About This Mac**. The "Chip" or "Processor" line tells you.

3. Open the downloaded file, then follow the instructions below for your system.

> On Windows, an alarming warning appears the first time you run the installer downloaded from GitHub (not with the Microsoft Store). **This is normal: it is not a virus.** Verso is a small, free program that has not bought Microsoft's expensive certificate. You only have to get past it once.

### On Windows

When you run the `setup.exe` file, Windows may show a **blue window**: "Windows protected your PC".

To continue:

1. Click **"More info"**.
2. Click the **"Run anyway"** button that appears.

Installation then continues normally. You only need to do this once: later updates are installed from within Verso.

### On Mac

1. Open the downloaded `.dmg` file.
2. In the window that opens, **drag the Verso icon onto the Applications folder**.
3. Open Verso from the Applications folder. If macOS asks for confirmation because the app was downloaded from the Internet, click **Open**.

Verso is signed and checked by Apple. Later updates are installed from within Verso.

---

## Updating Verso

At startup, Verso quietly checks for a newer version. When one is available, an **Update available** link appears in the main window, below the empty-state message. It opens **Settings**, where the **Install and restart** button on the **Updates** row installs the new version and restarts Verso; the update status is shown on that row, next to the version number.

You can also run the check yourself from that section.

---

## Your songs, Bibles and documents

Verso keeps everything in a folder named **`Verso`**, inside your account's application data. You don't need to know where it is: in **Settings** (`⌘,` on macOS, `Ctrl+,` elsewhere), under **General**, click **Open in Finder** (or **Open in Explorer** on Windows) next to "Verso folder".

It contains four folders:

- **`songbooks`**: your song collections (one file per collection).
- **`bibles`**: your Bible translations (one file per translation).
- **`pdf`**: the PDF documents to project.
- **`images`**: the images to project.

It also contains the **`settings.json`** file, where Verso saves the projection screen, the default Bible (the last one chosen), the language, the layout and font of the projected text and the light or dark themes. These settings are kept when Verso is updated.

The easiest way to add PDFs or images is to drag them onto the operator window, whatever tab is shown, or to click the **+** button to the right of the search field in the **PDF** and **Images** tabs. Verso copies them into the `pdf` or `images` folder, shows the tab of the first file added and selects it, without changing what is projected. Files of any other type are ignored. A file with the same name as one already present replaces it; if it is on screen, its new version appears as soon as you project it again. You can also put them directly into the `pdf` or `images` folder.

### Content included with Verso

Verso comes with free content, ready to use:

- the **Reflets 4** and **Hymnes et Cantiques (révisés)** collections;
- the **Darby**, **Darby révisée** (Bibles et Publications Chrétiennes, CC BY-NC-ND 4.0) and **Louis Segond 1910** Bibles.

These collections and Bibles are the same for everyone and cannot be edited or deleted. Verso keeps them up to date by itself: when it starts, it downloads the published corrections from GitHub, without asking you anything and without sending any information about you or your content. Without an Internet connection, it keeps the version already installed. If you had edited one of these collections with an earlier version of Verso, the version included with Verso replaces yours.

- **A mistake in a song?** Open it and click **Report an error**: the correction will benefit everyone.
- **Not using some of it?** Untick **Show** in **Settings → Songbooks** (or **Bibles**): it disappears from the search and from the choice of translations. Tick the box again to bring it back.

Your own collections and Bibles are never changed by these updates. On the first installation, Verso also adds two projection images if no compatible image is present yet; you can delete them. Bibles already present are recognized by their internal code, even if the file is not named `bible-<code>.json`.

When you reopen Verso, it brings back what was being projected last time.

---

## Using Verso

The operator window has four tabs: **Songs**, **Bible**, **PDF** and **Images**.

It works the same way everywhere: search for an item or pick it from the list, select it, and it appears on the projector. Everything can be done with the mouse as well as the keyboard.

While the search field is empty, the **Songs** tab lists your songbooks and the **Bible** tab lists the books of the chosen translation. Click a songbook to see all its songs, or a book to see the grid of its chapters; the row showing its name, above the list, goes back to the previous list (**Esc** on the keyboard). With a single songbook, its songs are shown directly.

The search covers the open songbook, or all of them when none is open. Inside an open book, a number on its own means one of its chapters; text that contains a book name (`john 3`) searches the whole Bible. The cross in the field clears the search.

Below the projection preview, **Previous** and **Next** project the verse, stanza or page before and after (**↑** and **↓** keys). **Project** opens the projection window on the screen chosen in Settings, and **Hide** temporarily replaces its content with a white screen. Their shortcuts, **Cmd/Ctrl P** and **Cmd/Ctrl M**, are shown on the buttons. They also work when the projection window is active: **Cmd/Ctrl M** clears the screen without closing or minimizing the window, and **Cmd/Ctrl P** restores the last projected content. To close the projection window, move the mouse over the preview and click the cross, or press **Esc** in that window.

Song search is forgiving: it ignores accents, apostrophes and punctuation, accepts several words, and finds a song by its number as well as by its opening words (incipit). In the **PDF** and **Images** tabs, it looks at file names and is just as forgiving.

### Editing a song

When a song from one of your own collections is open, the **Edit** button (above the verse list) opens a text area for fixing the lyrics without touching the collection file. **Save** writes the changes to the collection; **Cancel** closes the area without changing anything.

For a song included with Verso, the **Report an error** button takes its place: it opens the report form with the song's reference already filled in. Describe the mistake, then click **Send**.

The text uses simple formatting:

- Verses, choruses and other sections are separated by a **blank line**.
- The **first line** of a block gives its type, in one or two letters: `V` for verse, `C` for chorus, `B` for bridge, `I` for intro, `O` for outro, `PC` for pre-chorus. Add a number when needed (`V2`). `Middle`, `Solo` and `Other` are written in full.
- Without a recognised type, the block is treated as a verse, numbered after the previous one, so you can type the lyrics with no labels at all.
- The following lines are the projected text; each line break starts a new line.

Example:

```
V1
First line of the verse.
Second line.

C
Chorus text.
```

Full names (`Verse 1`, `Chorus`, `Bridge`…) work too.

### Keyboard shortcuts

Keyboard shortcuts let you switch tabs, search and project without the mouse. The full, always up-to-date list opens in a separate window from **Help → Keyboard Shortcuts**.

### Settings

Open Settings from **Verso → Settings…** (`⌘,`) on macOS, **File → Settings…** (`Ctrl+,`) on Windows, or the **Help** menu on Linux. They open on top of the main window, with their sections on the left:

- **General**: the interface language; the light or dark theme of the operator (main window and Shortcuts); access to the Verso folder; and updates, with the installed version, the manual check and the installation of a new version.
- **Projection**: the screen used for projection, chosen from the drop-down menu. The choice is remembered, even while the screen is unplugged: Verso uses another screen in the meantime, then returns to the chosen one once it is plugged back in and you click **Project**. You can also choose the layout of songs and verses: **Text alignment** (left or centered) applies to the reference, the text and the credit; **Vertical text position** places the text at the top, below the reference, or in the middle of the screen. The light or dark **Projection theme** is chosen separately from the operator's: the dark theme shows songs and verses in white on black; PDFs and images keep their own colors, on a black background. **Text font** offers two choices, **Sans serif** (Figtree, the default) and **Serif** (Source Serif 4); both are bundled with Verso, so the text looks the same on macOS and Windows. These changes show immediately on the projector and in the preview, even while projecting.
- **Songbooks**, **Bibles**, **PDF** and **Images**: each section shows the list of your items: you can **Delete** them, and add more with the button below the list (**Add a songbook…**, **Add a Bible…**, **Add PDFs…** or **Add images…**). You can also **Edit** the name and code of your own collections and Bibles. Each of your collections shows the date it was added. The collections and Bibles [included with Verso](#content-included-with-verso) have their own section, with the date they were last updated on your computer; you can only choose whether to **Show** them. Collections and Bibles are added and exported in Verso format (`.vsongs` and `.vbible` files), collections can also be imported and exported in OpenLyrics format, and Bibles in Zefania XML format (see below).

Settings close with their close button, with **Esc** or with a click outside. While they are open, the projection stays as it is: the main window's shortcuts, including `Cmd/Ctrl P` and `Cmd/Ctrl M`, have no effect.

The **Keyboard Shortcuts** window closes with its close button or `Cmd/Ctrl W`. It stays ready in the background, so it reopens instantly.

**About Verso** (**Help** menu, and **Verso** menu on macOS) opens on top of the main window, like Settings, and closes the same way. It shows the version and the contact address. When an update is available, a button installs it; to check manually, go to **Settings** > **General**.

To report a bug or suggest an improvement, choose **Report a Problem…** or **Suggest an Idea…** in the **Help** menu. A short form opens: describe the problem or the idea, optionally add your e-mail address (to get a reply) and up to 5 files, then click **Send** (or press `Cmd/Ctrl Enter`). Files are added with **Attach files…**, by dropping them on the form, or by pasting a screenshot you copied (`Cmd Ctrl Shift 4` on Mac, `Win Shift S` on Windows); click a file's cross to remove it. Once you have started a message, a click outside no longer closes the form: use its close button, **Cancel** or **Esc**. Accepted: screenshots (PNG, JPEG, WebP), PDF, text, XML, JSON, Verso files (`.vsongs`, `.vbible`) and ZIP, 10 MB per file and 20 MB in all; large screenshots are reduced before sending. The message reaches the author by e-mail with the attached files, the Verso version and the system name; nothing else is sent. An Internet connection is required.

Menus follow the language chosen in Settings.

### Adding, editing and exporting songbooks and Bibles

Everything is done in **Settings → Songbooks** (or **Bibles**).

**Adding**: below the list of your collections or your Bibles, **Add a songbook…** or **Add a Bible…** opens the **Add a songbook** or **Add a Bible** window, which adds one songbook or one Bible at a time. Click **Choose files…** (**Choose a file…** for a Bible); the accepted formats are listed just below.

- **Verso file** (`.vsongs` for a songbook, `.vbible` for a Bible): the songbook or Bible keeps the name and code from its file, so the **Name** and **Code** fields are hidden. If one with the same code is already installed, Verso asks before replacing it, unless it is included with Verso: the file is then refused.
- **Songbook in OpenLyrics format**: select the songbook's `.xml` files (several at once) or a `.zip` archive containing them, then fill in the **Name** and **Code** of the new songbook, which appear once the files are chosen. With a single file, its name is suggested as the **Name**.
- **Bible in Zefania XML format**: select one `.xml` file (`.zip` archives are not accepted). The **Name** and **Code** then appear, prefilled from the file when it gives them; check or complete them.

The code is shown before the song number (`ALF 12`), or is used to pick the translation in the Bible tab.

With OpenLyrics or Zefania, **Add** stays disabled until both fields are filled, and while a songbook or Bible already uses this name or this code: these imports never replace existing content. The result is shown at the bottom of the window ("128 songs added.", "1 Bible added.").

Only import Bibles that are in the public domain or whose license allows projection in church: many Zefania files circulate without permission to distribute them.

**Editing**: **Edit**, on the row of one of your own songbooks or Bibles, opens a window with its **Name** and **Code**. Change either or both, then click **Save**. A name or code already used by another songbook or Bible is refused. The songs and verses do not change, and the current projection is not interrupted. Content included with Verso cannot be edited.

**Exporting**: **Export**, on the row of one of your own songbooks or Bibles, opens a menu of two formats. **Verso** (`.vsongs` or `.vbible`) passes the songbook or Bible on to another Verso user. **OpenLyrics (.zip)** for a songbook, or **Zefania XML (.xml)** for a Bible, is for opening it in other presentation software. Escape or a click elsewhere closes the menu without exporting.

<!-- website:end -->

---

### OpenLyrics import and export

[OpenLyrics](https://docs.openlyrics.org) is an open XML format for songs (one `.xml` file per song), used by OpenLP among others. Verso keeps its own format (see [Verso format](#verso-format)) and uses OpenLyrics only to exchange songs. Both actions are in **Settings → Songbooks**.

- **Import**: **Add a songbook…** opens the **Add a songbook** window. Click **Choose files…** (the accepted formats are listed just below it) and select the collection's `.xml` files (several at once) or a `.zip` archive containing them (subfolders included), then fill in the **Name** and **Code** of the new collection, which appear once the files are chosen. With a single file, its name without the extension is suggested as the **Name** (`Songs-ALF.zip` gives `Songs-ALF`); a name you typed yourself is kept if you choose other files. **Add** stays disabled until files are chosen and both fields are filled, and while a collection already uses this name or this code. Import always creates a new collection; it never adds songs to an existing one. The result is shown at the bottom of the window ("128 songs added."), with the number of ignored files (unreadable XML, or not an OpenLyrics song).
- **Export**: **Export**, on a collection's row, then **OpenLyrics (.zip)** opens the save dialog. Verso writes a `.zip` archive with one OpenLyrics file per song, whatever the number of songs.

| OpenLyrics | Verso |
| --- | --- |
| first `<title>` | `title` |
| every `<author>` | `author`, separated by commas (a single `<author>` on export) |
| `<copyright>` | `copyright` |
| `<ccliNo>` | `ccli` |
| `<songbook name entry>` | `source_number`, only when `entry` is a plain whole number not already used by another song of the same import; otherwise the song has no number |
| `<lines>` and `<br/>` | `text`, one line per `<br/>` |
| `<verseOrder>` | followed: a repeated section (a chorus, for example) is copied each time, as in Verso collections. Without `<verseOrder>`, the file order is kept. On export, `<verseOrder>` is written and a repeated section is written once. |
| `v1`, `c`, `p`, `b`, `i`, `e`, `o` | `verse` (with its number), `chorus`, `prechorus`, `bridge`, `intro`, `outro`, `other` |
| `m`, `s` | `middle`, `solo`; exported as `o`, because OpenLyrics 0.9 keeps `m` and `s` for instrumental parts |

Not kept: chords (the lyrics are kept), comments, themes, key, tempo and the other properties. With several languages, only the first one is imported. With several `<songbook>`, Verso uses the one named like the new collection, otherwise the first. Songs without a number are found by their title or first line. Encodings read: UTF-8, UTF-16 with BOM, otherwise Latin-1 (Windows-1252). [`examples/openlyrics-abc.xml`](examples/openlyrics-abc.xml) is the first song of the example collection in OpenLyrics format.

## Going further (technical section)

This section is for people comfortable with JSON files or code. You do **not** need it for everyday use of Verso.

### Verso format

Collections and Bibles are exchanged in Verso format: one `.vsongs` file per collection, one `.vbible` file per translation. **Add a songbook…** and **Add a Bible…**, in the **Songbooks** and **Bibles** sections of Settings, accept these files, and **Export**, on a collection's or a Bible's row, then **Verso (.vsongs)** or **Verso (.vbible)**, writes one. **Export** opens a menu of the two available formats, each with its use; Escape or a click elsewhere closes it without exporting. The file holds the JSON described in the next two sections, preceded by two fields:

- `format`: `verso-songbook` for a collection, `verso-bible` for a Bible. Verso refuses a collection added as a Bible, and the other way around.
- `format_version`: the format version, `1` for now. Verso refuses a file from a newer version than its own.

Both fields are optional: older `.json` files without them are accepted too. The **Add a songbook** or **Add a Bible** window adds a single collection or a single Bible at a time: one Verso file, or files in a standard format (OpenLyrics for collections, Zefania XML for Bibles). With a Verso file, the **Name** and **Code** fields are hidden: the collection or Bible keeps the name and code from its file, and replaces the installed one with the same code once you confirm (except content included with Verso, which cannot be replaced: the codes `HEC`, `REF`, `DRB`, `DRR` and `LSG` are reserved). Once added, the content is stored in the Verso folder as a `songbook-<code>.json` or `bible-<code>.json` file, without the two fields. Export does not write `songbook_added_at`, which Verso fills in when the file is added. Fields that Verso does not know are kept.

### Adding a song collection

A collection is a `songbook-<code>.json` file kept in `songbooks`. `<code>` is the collection code (`songbook_code`) in lowercase, without accents or punctuation, with spaces replaced by hyphens: for the code `ABC`, the file is `songbook-abc.json`. Verso gives the file this name by itself when it is added, and when you change the code in Settings.

The file holds the collection's code and name, then the list of songs:

```json
{
  "songbook_code": "ABC",
  "songbook_name": "My collection",
  "songbook_added_at": "2026-03-03T17:47:00Z",
  "songs": [
    {
      "title": "Song title",
      "author": "Author or null",
      "copyright": "© 2001 Publisher",
      "ccli": 1234567,
      "source_number": 1,
      "verses": [
        { "type": "verse", "number": 1, "text": "Verse 1, line 1.\nLine 2." },
        { "type": "chorus", "text": "Chorus text." },
        { "type": "verse", "number": 2, "text": "Verse 2." }
      ]
    }
  ]
}
```

- `songbook_code`: the collection code, with at least one unaccented letter or digit; the file name is derived from it.
- `songbook_name`: the collection name.
- `songbook_added_at`: the date and time the collection was added to Verso (RFC 3339, UTC), shown under its name in **Settings → Songbooks**. Verso fills it in by itself when a collection is added or imported, and the first time an older collection without it is listed (it then takes the file's current date).
- `songs`: the list of songs. Each song has:
  - `title`: the title, shown and used for search.
  - `author`: the author, or `null` if unknown. Shown at the bottom of the projection while a verse of the song is on screen, followed by `copyright` when present.
  - `copyright` (optional): the copyright notice.
  - `ccli` (optional): the song's CCLI number, a whole number. Kept and exported, never shown.
  - `source_number`: the song's number in the collection (or `null`).
  - `verses`: the **ordered** list of the song's sections. Each section has:
    - `type`: section type. Values: `"verse"`, `"chorus"`, `"bridge"`, `"intro"`, `"outro"`, `"prechorus"`, `"middle"`, `"solo"`, `"other"`; verse by default and for any unknown value. Each type has its own label in the verse list and on the projection.
    - `number`: verse number (optional).
    - `text`: the lyrics. JSON does not allow a real line break inside a text value, so each line break is written `\n`.

[`examples/songbook-abc.vsongs`](examples/songbook-abc.vsongs) is a complete file in Verso format: copy it, fill it with your own songs, then add it with **Add a songbook…**.

### Adding a Bible

A translation is a `bible-<code>.json` file kept in `bibles`. `<code>` is the translation code (`bible_code`) in lowercase, without accents or punctuation, with spaces replaced by hyphens: for the code `S21`, the file is `bible-s21.json`. Verso gives the file this name by itself when it is added, and when you change the code in Settings. The **Add a Bible…** button in Settings accepts a `.vbible` file (see [Verso format](#verso-format)) or Zefania XML (see below).

```json
{
  "bible_code": "S21",
  "bible_name": "Segond 21",
  "bible_copyright": "Publisher - Translation, CC BY-NC-ND 4.0 license",
  "books": [
    {
      "name": "Genesis",
      "chapters": [
        [
          "In the beginning God created the heavens and the earth.",
          "The earth was without form and void, and darkness was over the deep.",
          "And God said, \"Let there be light,\" and there was light."
        ],
        [
          "First verse of chapter 2.",
          "Second verse of chapter 2."
        ]
      ]
    },
    {
      "name": "John",
      "chapters": [
        ["In the beginning was the Word, and the Word was with God, and the Word was God."]
      ]
    }
  ]
}
```

[`examples/bible-abc.vbible`](examples/bible-abc.vbible) is a complete file in Verso format: copy it, fill it with your translation, then add it with **Add a Bible…**.

- `bible_code`: the translation code, with at least one unaccented letter or digit; the file name is derived from it.
- `bible_name`: *(optional)* the translation name (for example `Segond 21`), shown in the operator window and in the content manager. The code is shown instead when it is absent.
- `bible_copyright`: *(optional)* the translation's credit (publisher, license), for licenses that require attribution (for example `CC BY-NC-ND`). Shown in the operator window when the translation is selected, and at the bottom of the projection while a verse is on screen.
- `books`: the **ordered** list of books.
  - `name`: the book name, used for reference search.
  - `chapters`: an array of chapters, each one an array of verses.
  - Numbering follows the order: `chapters[0]` is chapter 1, and `chapters[0][0]` is verse 1.

#### Importing a Zefania XML Bible

Zefania XML is the most common Bible exchange format among free presentation programs (OpenLP, FreeShow, Quelea). Verso accepts it when adding a Bible and converts it to `bible-<code>.json`: in **Settings → Bibles**, the **Add a Bible…** button, below the list, opens the **Add a Bible** window. Click **Choose a file…** (the accepted formats are listed just below it) and pick one Zefania `.xml` file: one Bible per import. `.zip` archives are not accepted. The format is recognised from the file content, not its name: some files sold as "OpenSong" are actually Zefania.

Once the file is read, the **Name** and **Code** fields appear. Enter the translation's **Name** and its **Code** (for example a three-letter code such as `OST`), with the same rules as the OpenLyrics import: the name is prefilled from `<title>` (else the `biblename` attribute) and the code from `<identifier>` when it contains at least one unaccented letter or digit, otherwise the field stays empty. **Add** stays disabled while a field is empty, while the code has no unaccented letter or digit, or while a Bible already uses this name or this code: the import never replaces an existing translation. Once the Bible is added, the window closes and "1 Bible added." is shown at the bottom of the "Bibles" window.

| Zefania | Verso |
| --- | --- |
| code entered at import (proposed from `<identifier>`) | `bible_code` |
| name entered at import (proposed from `<title>`, else `biblename`) | `bible_name` |
| `<rights>`, unless it states public domain | `bible_copyright` |
| `BIBLEBOOK` / `b`, in file order | `books` |
| `CHAPTER cnumber` / `c`, `VERS vnumber` / `v` | `chapters`, at the position given by the number |

- **Numbering**: chapter `cnumber="3"` goes to `chapters[2]`, verse `vnumber="5"` to the fifth slot. Verso never renumbers (French versification, which for example counts Psalm titles as verse 1, is kept): a missing number leaves an empty chapter or verse. A range (`vnumber="5" e="7"`) puts the text on verse 5 and leaves 6 and 7 empty; two verses with the same number are joined.
- **Text**: annotations (`GRAM`, Strong's numbers), formatting (`STYLE`) and superscripts (`SUP`) are walked through to keep their text; `BR` becomes a space; notes (`NOTE`), cross-references (`XREF`), section headings (`CAPTION`) and introductions (`PROLOG`) are removed.
- **Book names**: reference search relies on them, while many Zefania files carry English names. For books numbered 1 to 66 (`bnumber`), Verso uses the French names of the Louis Segond ("Genèse" … "Apocalypse"), unless `<language>` starts with `en` (English names: "Genesis" … "Revelation"). For any other language, the file's `bname` is kept. Beyond 66 (deuterocanonical books), the `bname` is kept, otherwise the book is named "Livre N" ("Book N" for English). When two books share a `bnumber`, their `bname` tells them apart, otherwise a rank ("Jean (2)").
- **Encoding**: UTF-8 (with or without BOM), UTF-16 with BOM, otherwise Latin-1 (Windows-1252).

[`examples/zefania-abc.xml`](examples/zefania-abc.xml), imported with the proposed name and code, gives exactly [`examples/bible-abc.vbible`](examples/bible-abc.vbible).

#### Exporting a Bible in Zefania XML format

In **Settings → Bibles**, **Export**, on a Bible's row, then **Zefania XML (.xml)** opens the save dialog. Verso writes a single `.xml` file (zef2005) for the whole Bible, readable by other presentation programs: `<title>` holds the name, `<identifier>` the code and `<rights>` the `bible_copyright` notice when there is one. Each book gets the `bnumber` of its name in the French or English list of the 66 books; any other name gets its position in a 66-book Bible, otherwise a number after 66. `<language>` is `FRE` or `ENG` when every book uses the names of one of these two lists, otherwise `UND` (undetermined language). Empty verses are left out, except the last one of a chapter. The Bible is imported back into Verso unchanged, except for a public domain notice, which the import removes.

**Rights**: many Bibles circulate as Zefania files without permission to distribute them. Only import translations that are in the public domain or whose license allows your use (including projection in church), and check the notice carried into `bible_copyright`.

### Development

```bash
npm install
npm run dev      # run the app in dev mode
npm run build    # production build + installers
npm test         # JavaScript tests (Rust: cargo test, from src-tauri/)
```

Rust tests:

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

#### Microsoft Store build (MSIX)

Installed from the Microsoft Store, Verso shows no SmartScreen warning: the Store signs the package itself, for free. This build is compiled with the `store` Cargo feature, which turns off the built-in updater (the Store installs updates).

- `src-tauri/msix/AppxManifest.xml`: package manifest; the `{{...}}` values are filled in by the script.
- `scripts/build-msix.ps1`: stages `verso.exe`, the resources and the logos, then builds an unsigned `.msix` with `makeappx.exe` (Windows SDK) in `src-tauri/target/msix/`.
- `.github/workflows/msix.yml` runs both steps and uploads the `.msix` as the `verso-msix` workflow artifact (not as a release asset). `release.yml` calls it on each release; it can also be run alone from the Actions tab (**Run workflow**) without creating a GitHub release.

One-time setup:

1. Create a free individual account on [Partner Center](https://storedeveloper.microsoft.com), then **New product → MSIX or PWA app** and reserve the name. "Verso" was taken: the Store name is **Verso Projection**, which the manifest's `DisplayName` must match.
2. On the product's **Product identity** page, copy `Package/Identity/Name`, `Package/Identity/Publisher` and `Package/Properties/PublisherDisplayName` into the repository **variables** (Settings → Secrets and variables → Actions → Variables) `MSSTORE_IDENTITY_NAME`, `MSSTORE_PUBLISHER` and `MSSTORE_PUBLISHER_DISPLAY_NAME`. The job is skipped while they are missing.

For each version, download the `verso-msix` artifact from the workflow run and upload the `.msix` to a new Partner Center submission. The package declares French and English, so the Store listing needs both languages. The package version is the app version followed by `.0` (`0.8.0` → `0.8.0.0`). WebView2 is not bundled: it ships with Windows 11 and up-to-date Windows 10.

The listing content (descriptions, features, keywords, age rating answers, `runFullTrust` justification) is in `store/listing.md` and `store/age-rating.md`, the screenshots in `store/screenshots/` (regenerated with `node store/shoot-store.mjs`). The privacy policy URL to give is https://verso.akurba.com/privacy.html.

Local build on Windows:

```powershell
npm run build -- --no-bundle --features store
./scripts/build-msix.ps1 -IdentityName "<Name>" -Publisher "CN=<...>" -PublisherDisplayName "<name>"
```

The website user guide (https://verso.akurba.com/guide.html) is the part of this README between the `<!-- website:start -->` and `<!-- website:end -->` markers. The site reads it from GitHub on every visit, so editing that part and pushing it to `master` is enough to update it. See `website/README.md`.

### Code structure

```
src/                       frontend (HTML/JS, no build step)
  operator.html            operator window
  projection.html          projection window
  utility.html             Shortcuts window
  assets/js/api.js         every call to the Rust backend
  assets/js/operator.js    operator window startup, loaded last
  assets/js/state.js       shared state, tabs
  assets/js/songs.js, bible.js, media.js   content of the tabs
  assets/js/navigation.js  keyboard navigation and shortcuts
  assets/js/preview.js, projection-window.js   preview, projection window
  assets/js/projection-render.js   slide rendering (preview and projection)
  assets/js/theme.js       light and dark themes (operator, projection)
  assets/js/settings.js    Settings (modal of the operator window)
  assets/js/content-manager.js, content-import.js   content sections of Settings
  assets/js/about.js       About Verso and the report form (modals)
  assets/js/modals.js      modal stack: focus, Esc, click outside
  assets/js/updates.js     update check and installation
  assets/js/utility.js     lightweight utility-window logic
  assets/js/i18n.js        interface translations (English/French)
  assets/fonts/            projection fonts and their licenses (SIL OFL)
  vendor/pdfjs/            pdf.js bundled locally

src-tauri/                 Rust backend
  src/lib.rs               Tauri commands, projection window
  src/menu.rs              native menu, Shortcuts window
  src/monitors.rs          connected screens and their names
  src/storage.rs           file storage, one module per kind of content in src/storage/
  src/library.rs           content included with Verso (read-only, hiding, online updates)
  src/openlyrics.rs        OpenLyrics import/export (XML, .zip)
  src/zefania.rs           Zefania XML Bible import/export
  resources/               bundled collections and Bibles included with Verso + images
  tauri.conf.json          config (windows, CSP, bundle)

website/                   site at https://verso.akurba.com (no build step)
  feedback.php             relays "Report a problem" / "Suggest an idea" by e-mail
```
