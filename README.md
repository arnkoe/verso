# Verso

*[Français](README.fr.md)*

Verso is free software to project songs, Bible passages, PDFs and images during worship, on a large screen or a video projector. For Windows and Mac, in English and French.

![The Verso operator window, with a song being projected](website/img/songs-en.webp)

- **User guide** (also on [versoprojection.app](https://versoprojection.app/guide.html)): [installing](#installing-verso), [updating](#updating-verso), [using Verso](#using-verso), [your content](#your-songs-bibles-and-documents), [settings](#settings), [help and contact](#help-and-contact)
- **File formats**, to prepare or convert songbooks and Bibles: [Verso](#verso-format), [OpenLyrics](#openlyrics), [Zefania XML](#zefania-xml)
- **Development**: [commands](#development), [code structure](#code-structure), [Microsoft Store build](#microsoft-store-build-msix)

<!-- website:start -->

## Installing Verso

Go to **[versoprojection.app](https://versoprojection.app)** and click the download button: it picks the right option for your computer.

### On Windows

The button opens the **[Microsoft Store](https://apps.microsoft.com/detail/9NWQB0RHD7SQ)**, where Verso is called **Verso Projection**. There is no warning during installation, and the Store takes care of updates.

### On Mac

The button downloads the `.dmg` file that suits your Mac.

1. Open the downloaded `.dmg` file.
2. In the window that opens, **drag the Verso icon onto the Applications folder**.
3. Open Verso from the Applications folder. If macOS asks for confirmation because the app was downloaded from the Internet, click **Open**.

Verso is signed and checked by Apple. Later updates are installed from within Verso.

### From GitHub

The installation files are also on the [**Releases** page](https://github.com/arnkoe/verso/releases/latest), in the **Assets** section at the bottom of the latest release.

| Your computer | File to download |
| --- | --- |
| Windows | the one whose name ends in `setup.exe` |
| Recent Mac (Apple Silicon, since 2020) | the `.dmg` whose name contains `aarch64` |
| Older Mac (Intel chip) | the `.dmg` whose name contains `x64` |

To find out which Mac you have: Apple menu (top left) → **About This Mac**. The "Chip" or "Processor" line tells you. Then install it as described [above](#on-mac).

On Windows, when you run the `setup.exe` file, a **blue window** may appear: "Windows protected your PC". **This is normal: it is not a virus.** Verso is a small, free program that has not bought Microsoft's expensive certificate. To continue:

1. Click **"More info"**.
2. Click the **"Run anyway"** button that appears.

Installation then continues normally. You only need to do this once: later updates are installed from within Verso.

## Updating Verso

Installed from the Microsoft Store, Verso is updated by the Store. Otherwise, it quietly checks for a newer version at startup:

1. An **Update available** link appears in the main window, below the empty-state message. It opens **Settings**.
2. On the **Updates** row, the **Install and restart** button installs the new version and restarts Verso. The update status is shown on that row, next to the version number.

You can also run the check yourself, in the **General** section of Settings.

## Using Verso

You work in the **operator** window on your computer; whatever you choose there appears full screen on the projector, in a second window.

The operator window has four tabs: **Songs**, **Bible**, **PDF** and **Images**. It works the same way everywhere: search for an item or pick it from the list, select it, and it appears on the projector. Everything can be done with the mouse as well as the keyboard.

The interface is available in **English** (the default) and **French**; you can switch language at any time in [Settings](#settings).

### Browsing the lists

While the search field is empty:

- the **Songs** tab lists your songbooks. Click a songbook to see all its songs; with a single songbook, its songs are shown directly;
- the **Bible** tab lists the books of the chosen translation. Click a book to see the grid of its chapters.

Above the list, the row showing the name of the songbook or book goes back to the previous list (**Esc** on the keyboard).

### Searching

- **Songs**: the search covers the open songbook, or all of them when none is open. It is forgiving: it ignores accents, apostrophes and punctuation, accepts several words, and finds a song by its number as well as by its opening words (incipit).
- **Bible**: inside an open book, a number on its own means one of its chapters; text that contains a book name (`john 3`) searches the whole Bible.
- **PDF** and **Images**: the search looks at file names and is just as forgiving.

The cross in the field clears the search.

### Projecting

The buttons are below the projection preview:

| Button | Keyboard | Effect |
| --- | --- | --- |
| **Previous** and **Next** | `↑` and `↓` | project the verse, stanza or page before and after |
| **Project** | `Cmd/Ctrl P` | opens the projection window on the screen chosen in [Settings](#projection) |
| **Hide** | `Cmd/Ctrl M` | temporarily replaces the projected content with a white screen |

The shortcuts of **Project** and **Hide** are shown on the buttons. They also work when the projection window is active: `Cmd/Ctrl M` clears the screen without closing or minimizing the window, and `Cmd/Ctrl P` restores the last projected content.

To close the projection window, move the mouse over the preview and click the cross, or press **Esc** in that window.

When you reopen Verso, it brings back what was being projected last time.

### Keyboard shortcuts

Keyboard shortcuts let you switch tabs, search and project without the mouse. The full, always up-to-date list opens from **Help → Keyboard Shortcuts**, or with the **Keyboard shortcuts** button shown in the main window while no content is selected. It closes with its close button, with **Esc**, with `Cmd/Ctrl W` or with a click outside.

## Your songs, Bibles and documents

### Content included with Verso

Verso comes with free content, ready to use:

- the **Reflets 4** and **Hymnes et Cantiques (révisés)** songbooks;
- the **Darby**, **Darby révisée** (Bibles et Publications Chrétiennes, CC BY-NC-ND 4.0) and **Louis Segond 1910** Bibles.

These songbooks and Bibles are the same for everyone and cannot be edited or deleted.

- **Updates**: Verso keeps them up to date by itself. When it starts, it downloads the published corrections from GitHub, without asking you anything and without sending any information about you or your content. Without an Internet connection, it keeps the version already installed. Your own songbooks and Bibles are never changed by these updates.
- **A mistake in a song?** Open it and click **Report an error**: the report form opens with the song's reference already filled in. Describe the mistake, then click **Send**: the correction will benefit everyone.
- **Not using some of it?** Untick **Show** in **Settings → Songbooks** (or **Bibles**): it disappears from the search and from the choice of translations. Tick the box again to bring it back.

If you had edited one of these songbooks with an earlier version of Verso, the version included with Verso replaces yours. Bibles already present are recognized by their internal code, even if the file is not named `bible-<code>.json`. On the first installation, Verso also adds two projection images if no compatible image is present yet; you can delete them.

### Adding PDFs and images

Drag them onto the operator window, whatever tab is shown, or click the **+** button to the right of the search field in the **PDF** and **Images** tabs.

- Verso copies them into its `pdf` or `images` folder, shows the tab of the first file added and selects it, without changing what is projected.
- Files of any other type are ignored.
- A file with the same name as one already present replaces it; if it is on screen, its new version appears as soon as you project it again.

You can also add and delete them in [Settings](#songbooks-bibles-pdf-and-images), or put them directly into the `pdf` or `images` folder of the [Verso folder](#the-verso-folder).

### Adding a songbook or a Bible

In **Settings → Songbooks** (or **Bibles**), below the list, click **Add a songbook…** (or **Add a Bible…**), then **Choose files…** (**Choose a file…** for a Bible). The window adds one songbook or one Bible at a time; the accepted formats are listed below the button.

| Format | Files to choose | Name and code |
| --- | --- | --- |
| **Verso** (`.vsongs` for a songbook, `.vbible` for a Bible) | one file | those of the file: the **Name** and **Code** fields are hidden |
| **OpenLyrics** (songbook) | the songbook's `.xml` files, several at once, or a `.zip` archive containing them | to fill in once the files are chosen; with a single file, its name is suggested as the **Name** |
| **Zefania XML** (Bible) | one `.xml` file (`.zip` archives are not accepted) | prefilled from the file when it gives them: check or complete them |

The code is shown before the song number (`ALF 12`), or is used to pick the translation in the Bible tab.

- A **Verso file** can replace a songbook or Bible that has the same code: Verso asks before doing so. If it is content included with Verso, the file is refused.
- An **OpenLyrics** or **Zefania** import never replaces existing content: **Add** stays disabled until both fields are filled, and while a songbook or Bible already uses this name or this code. The result is shown at the bottom of the window ("128 songs added.", "1 Bible added.").

> Only import Bibles that are in the public domain or whose license allows projection in church: many Zefania files circulate without permission to distribute them.

### Renaming, exporting or deleting

In **Settings → Songbooks** (or **Bibles**), the row of each of your own songbooks and Bibles offers:

- **Edit**: opens a window with its **Name** and **Code**. Change either or both, then click **Save**. A name or code already used by another songbook or Bible is refused. The songs and verses do not change, and the current projection is not interrupted.
- **Export**: opens a menu of two formats. **Verso** (`.vsongs` or `.vbible`) passes the songbook or Bible on to another Verso user; **OpenLyrics (.zip)** for a songbook, or **Zefania XML (.xml)** for a Bible, is for opening it in other presentation software. **Esc** or a click elsewhere closes the menu without exporting.
- **Delete**.

Content included with Verso cannot be edited or deleted: you can only choose whether to show it.

### Editing a song

When a song from one of your own songbooks is open, the **Edit** button (above the verse list) opens a text area for fixing the lyrics without touching the songbook file. **Save** writes the changes to the songbook; **Cancel** closes the area without changing anything.

For a song included with Verso, the **Report an error** button takes its place (see [Content included with Verso](#content-included-with-verso)).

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

### The Verso folder

Verso keeps everything in a folder named **`Verso`**, inside your account's application data. You don't need to know where it is: in **Settings → General**, click **Open in Finder** (or **Open in Explorer** on Windows) next to "Verso folder".

| Item | Contents |
| --- | --- |
| `songbooks` | your songbooks (one file per songbook) |
| `bibles` | your Bible translations (one file per translation) |
| `pdf` | the PDF documents to project |
| `images` | the images to project |
| `settings.json` | your settings: the projection screen, the default Bible (the last one chosen), the language, the layout and font of the projected text, the light or dark themes. They are kept when Verso is updated. |

## Settings

Open Settings from **Verso → Settings…** (`⌘,`) on macOS, **File → Settings…** (`Ctrl+,`) on Windows, or the **Help** menu on Linux. They open on top of the main window, with their sections on the left, and close with their close button, with **Esc** or with a click outside.

While they are open, the projection stays as it is: the main window's shortcuts, including `Cmd/Ctrl P` and `Cmd/Ctrl M`, have no effect.

### General

- The interface language, which the menus follow too.
- The light or dark theme of the operator (main window).
- Access to the [Verso folder](#the-verso-folder).
- Updates: the installed version, the manual check and the installation of a new version.

### Projection

- **Projection screen**: chosen from the drop-down menu. The choice is remembered, even while the screen is unplugged: Verso uses another screen in the meantime, then returns to the chosen one once it is plugged back in and you click **Project**.
- **Text alignment**: left or centered. It applies to the reference, the text and the credit of songs and verses.
- **Vertical text position**: at the top, below the reference, or in the middle of the screen.
- **Projection theme**: light or dark, chosen separately from the operator's. The dark theme shows songs and verses in white on black; PDFs and images keep their own colors, on a black background.
- **Text font**: **Sans serif** (Figtree, the default) or **Serif** (Source Serif 4). Both are bundled with Verso, so the text looks the same on macOS and Windows.

These changes show immediately on the projector and in the preview, even while projecting.

### Songbooks, Bibles, PDF and Images

Each section shows the list of your items: you can **Delete** them, and add more with the button below the list (**Add a songbook…**, **Add a Bible…**, **Add PDFs…** or **Add images…**).

For your own songbooks and Bibles, see [Adding a songbook or a Bible](#adding-a-songbook-or-a-bible) and [Renaming, exporting or deleting](#renaming-exporting-or-deleting). Each of your songbooks shows the date it was added. The songbooks and Bibles [included with Verso](#content-included-with-verso) have their own section, with the date they were last updated on your computer; you can only choose whether to **Show** them.

## Help and contact

### Reporting a problem or suggesting an idea

In the **Help** menu, choose **Report a Problem…** or **Suggest an Idea…**. A short form opens:

1. Describe the problem or the idea.
2. Optionally add your e-mail address, to get a reply.
3. Attach up to 5 files: with **Attach files…**, by dropping them on the form, or by pasting a screenshot you copied (`Cmd Ctrl Shift 4` on Mac, `Win Shift S` on Windows). Click a file's cross to remove it.
4. Click **Send** (or press `Cmd/Ctrl Enter`).

Good to know:

- **Accepted files**: screenshots (PNG, JPEG, WebP), PDF, text, XML, JSON, Verso files (`.vsongs`, `.vbible`) and ZIP, 10 MB per file and 20 MB in all. Large screenshots are reduced before sending.
- **What is sent**: the message reaches the author by e-mail with the attached files, the Verso version and the system name; nothing else is sent. An Internet connection is required.
- **Closing**: once you have started a message, a click outside no longer closes the form. Use its close button, **Cancel** or **Esc**.

### About Verso

**About Verso** (**Help** menu, and **Verso** menu on macOS) opens on top of the main window and closes the same way as Settings. It shows the version and the contact address. When an update is available, a button installs it; to check manually, go to **Settings → General**.

<!-- website:end -->

## File formats

This part and the next one are for people comfortable with JSON files or code. You do **not** need them for everyday use of Verso.

Adding and exporting are done in Settings: see [Adding a songbook or a Bible](#adding-a-songbook-or-a-bible) and [Renaming, exporting or deleting](#renaming-exporting-or-deleting). This part describes what the files contain.

| Format | For | Files | Example |
| --- | --- | --- | --- |
| [Verso](#verso-format) | songbooks and Bibles | one `.vsongs` per songbook, one `.vbible` per Bible (JSON) | [`songbook-abc.vsongs`](examples/songbook-abc.vsongs), [`bible-abc.vbible`](examples/bible-abc.vbible) |
| [OpenLyrics](#openlyrics) | songbooks | one `.xml` per song, or a `.zip` archive | [`openlyrics-abc.xml`](examples/openlyrics-abc.xml) |
| [Zefania XML](#zefania-xml) | Bibles | one `.xml` per Bible | [`zefania-abc.xml`](examples/zefania-abc.xml) |

### Verso format

Songbooks and Bibles are exchanged in Verso format: one `.vsongs` file per songbook, one `.vbible` file per translation. The file holds the JSON described in the next two sections, preceded by two fields:

- `format`: `verso-songbook` for a songbook, `verso-bible` for a Bible. Verso refuses a songbook added as a Bible, and the other way around.
- `format_version`: the format version, `1` for now. Verso refuses a file from a newer version than its own.

Both fields are optional: older `.json` files without them are accepted too.

When a file is added:

- The songbook or Bible keeps the name and code from its file, and replaces the installed one with the same code once you confirm. Content included with Verso cannot be replaced: the codes `HEC`, `REF`, `DRB`, `DRR` and `LSG` are reserved.
- The content is stored in the `songbooks` or `bibles` folder of the Verso folder, as a `songbook-<code>.json` or `bible-<code>.json` file, without the two fields. `<code>` is the code in lowercase, without accents or punctuation, with spaces replaced by hyphens: `songbook-abc.json` for the code `ABC`, `bible-s21.json` for the code `S21`. Verso gives the file this name by itself, when it is added and when you change the code in Settings.
- Fields that Verso does not know are kept.

Export does not write `songbook_added_at`, which Verso fills in when the file is added.

### Songbook structure

The file holds the songbook's code and name, then the list of songs:

```json
{
  "songbook_code": "ABC",
  "songbook_name": "My songbook",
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

- `songbook_code`: the songbook code, with at least one unaccented letter or digit; the file name is derived from it.
- `songbook_name`: the songbook name.
- `songbook_added_at`: the date and time the songbook was added to Verso (RFC 3339, UTC), shown under its name in **Settings → Songbooks**. Verso fills it in by itself when a songbook is added or imported, and the first time an older songbook without it is listed (it then takes the file's current date).
- `songs`: the list of songs. Each song has:
  - `title`: the title, shown and used for search.
  - `author`: the author, or `null` if unknown. Shown at the bottom of the projection while a verse of the song is on screen, followed by `copyright` when present.
  - `copyright` (optional): the copyright notice.
  - `ccli` (optional): the song's CCLI number, a whole number. Kept and exported, never shown.
  - `source_number`: the song's number in the songbook (or `null`).
  - `verses`: the **ordered** list of the song's sections. Each section has:
    - `type`: section type. Values: `"verse"`, `"chorus"`, `"bridge"`, `"intro"`, `"outro"`, `"prechorus"`, `"middle"`, `"solo"`, `"other"`; verse by default and for any unknown value. Each type has its own label in the verse list and on the projection.
    - `number`: verse number (optional).
    - `text`: the lyrics. JSON does not allow a real line break inside a text value, so each line break is written `\n`.

[`examples/songbook-abc.vsongs`](examples/songbook-abc.vsongs) is a complete file in Verso format: copy it, fill it with your own songs, then add it with **Add a songbook…**.

### Bible structure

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

- `bible_code`: the translation code, with at least one unaccented letter or digit; the file name is derived from it.
- `bible_name` (optional): the translation name (for example `Segond 21`), shown in the operator window and in the content manager. The code is shown instead when it is absent.
- `bible_copyright` (optional): the translation's credit (publisher, license), for licenses that require attribution (for example `CC BY-NC-ND`). Shown in the operator window when the translation is selected, and at the bottom of the projection while a verse is on screen.
- `books`: the **ordered** list of books.
  - `name`: the book name, used for reference search.
  - `chapters`: an array of chapters, each one an array of verses.
  - Numbering follows the order: `chapters[0]` is chapter 1, and `chapters[0][0]` is verse 1.

[`examples/bible-abc.vbible`](examples/bible-abc.vbible) is a complete file in Verso format: copy it, fill it with your translation, then add it with **Add a Bible…**.

### OpenLyrics

[OpenLyrics](https://docs.openlyrics.org) is an open XML format for songs (one `.xml` file per song), used by OpenLP among others. Verso keeps its own format and uses OpenLyrics only to exchange songs.

**Import**

- Verso reads the chosen `.xml` files, or those of a `.zip` archive, subfolders included.
- Import always creates a new songbook; it never adds songs to an existing one.
- With a single file, its name without the extension is suggested as the **Name** (`Songs-ALF.zip` gives `Songs-ALF`); a name you typed yourself is kept if you choose other files.
- The result also gives the number of ignored files (unreadable XML, or not an OpenLyrics song).
- With several languages, only the first one is imported. With several `<songbook>`, Verso uses the one named like the new songbook, otherwise the first.
- Not kept: chords (the lyrics are kept), comments, themes, key, tempo and the other properties.
- Songs without a number are found by their title or first line.
- Encodings read: UTF-8, UTF-16 with BOM, otherwise Latin-1 (Windows-1252).

**Export**: Verso writes a `.zip` archive with one OpenLyrics file per song, whatever the number of songs.

**Field mapping**

| OpenLyrics | Verso |
| --- | --- |
| first `<title>` | `title` |
| every `<author>` | `author`, separated by commas (a single `<author>` on export) |
| `<copyright>` | `copyright` |
| `<ccliNo>` | `ccli` |
| `<songbook name entry>` | `source_number`, only when `entry` is a plain whole number not already used by another song of the same import; otherwise the song has no number |
| `<lines>` and `<br/>` | `text`, one line per `<br/>` |
| `<verseOrder>` | followed: a repeated section (a chorus, for example) is copied each time, as in Verso songbooks. Without `<verseOrder>`, the file order is kept. On export, `<verseOrder>` is written and a repeated section is written once. |
| `v1`, `c`, `p`, `b`, `i`, `e`, `o` | `verse` (with its number), `chorus`, `prechorus`, `bridge`, `intro`, `outro`, `other` |
| `m`, `s` | `middle`, `solo`; exported as `o`, because OpenLyrics 0.9 keeps `m` and `s` for instrumental parts |

[`examples/openlyrics-abc.xml`](examples/openlyrics-abc.xml) is the first song of the example songbook in OpenLyrics format.

### Zefania XML

Zefania XML is the most common Bible exchange format among free presentation programs (OpenLP, FreeShow, Quelea). Verso accepts it when adding a Bible and converts it to `bible-<code>.json`.

**Import**

- One Bible per import, in a single `.xml` file; `.zip` archives are not accepted.
- The format is recognised from the file content, not its name: some files sold as "OpenSong" are actually Zefania.
- The **Name** is prefilled from `<title>` (else the `biblename` attribute), and the **Code** from `<identifier>` when it contains at least one unaccented letter or digit; otherwise the field stays empty. The code can be a three-letter code such as `OST`.
- **Add** stays disabled while a field is empty, while the code has no unaccented letter or digit, or while a Bible already uses this name or this code: the import never replaces an existing translation.
- Once the Bible is added, the window closes and "1 Bible added." is shown at the bottom of the "Bibles" window.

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

**Export**: Verso writes a single `.xml` file (zef2005) for the whole Bible, readable by other presentation programs.

- `<title>` holds the name, `<identifier>` the code and `<rights>` the `bible_copyright` notice when there is one.
- Each book gets the `bnumber` of its name in the French or English list of the 66 books; any other name gets its position in a 66-book Bible, otherwise a number after 66.
- `<language>` is `FRE` or `ENG` when every book uses the names of one of these two lists, otherwise `UND` (undetermined language).
- Empty verses are left out, except the last one of a chapter.
- The Bible is imported back into Verso unchanged, except for a public domain notice, which the import removes.

**Rights**: many Bibles circulate as Zefania files without permission to distribute them. Only import translations that are in the public domain or whose license allows your use (including projection in church), and check the notice carried into `bible_copyright`.

## Development

```bash
npm install
npm run dev      # run the app in dev mode
npm run build    # production build + installers
npm test         # JavaScript tests
cargo test --manifest-path src-tauri/Cargo.toml   # Rust tests
```

The website user guide (https://versoprojection.app/guide.html) is the part of this README between the `<!-- website:start -->` and `<!-- website:end -->` markers. The site reads it from GitHub on every visit, so editing that part and pushing it to `master` is enough to update it. See `website/README.md`.

### Code structure

```
src/                       frontend (HTML/JS, no build step)
  operator.html            operator window
  projection.html          projection window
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
  assets/js/about.js       About Verso, keyboard shortcuts and the report form (modals)
  assets/js/modals.js      modal stack: focus, Esc, click outside
  assets/js/updates.js     update check and installation
  assets/js/i18n.js        interface translations (English/French)
  assets/fonts/            projection fonts and their licenses (SIL OFL)
  vendor/pdfjs/            pdf.js bundled locally

src-tauri/                 Rust backend
  src/lib.rs               Tauri commands, projection window
  src/menu.rs              native menu
  src/monitors.rs          connected screens and their names
  src/storage.rs           file storage, one module per kind of content in src/storage/
  src/library.rs           content included with Verso (read-only, hiding, online updates)
  src/openlyrics.rs        OpenLyrics import/export (XML, .zip)
  src/zefania.rs           Zefania XML Bible import/export
  resources/               bundled songbooks and Bibles included with Verso + images
  tauri.conf.json          config (windows, CSP, bundle)

website/                   site at https://versoprojection.app (no build step)
  feedback.php             relays "Report a problem" / "Suggest an idea" by e-mail
```

### Microsoft Store build (MSIX)

Installed from the Microsoft Store, Verso shows no SmartScreen warning: the Store signs the package itself, for free. This build is compiled with the `store` Cargo feature, which turns off the built-in updater (the Store installs updates).

- `src-tauri/msix/AppxManifest.xml`: package manifest; the `{{...}}` values are filled in by the script.
- `scripts/build-msix.ps1`: stages `verso.exe`, the resources and the logos, then builds an unsigned `.msix` with `makeappx.exe` (Windows SDK) in `src-tauri/target/msix/`.
- `.github/workflows/msix.yml` runs both steps and uploads the `.msix` as the `verso-msix` workflow artifact (not as a release asset). `release.yml` calls it on each release; it can also be run alone from the Actions tab (**Run workflow**) without creating a GitHub release.

**One-time setup**

1. Create a free individual account on [Partner Center](https://storedeveloper.microsoft.com), then **New product → MSIX or PWA app** and reserve the name. "Verso" was taken: the Store name is **Verso Projection**, which the manifest's `DisplayName` must match.
2. On the product's **Product identity** page, copy `Package/Identity/Name`, `Package/Identity/Publisher` and `Package/Properties/PublisherDisplayName` into the repository **variables** (Settings → Secrets and variables → Actions → Variables) `MSSTORE_IDENTITY_NAME`, `MSSTORE_PUBLISHER` and `MSSTORE_PUBLISHER_DISPLAY_NAME`. The job is skipped while they are missing.

**For each version**

- Download the `verso-msix` artifact from the workflow run and upload the `.msix` to a new Partner Center submission.
- The package declares French and English, so the Store listing needs both languages.
- The package version is the app version followed by `.0` (`0.8.0` → `0.8.0.0`).
- WebView2 is not bundled: it ships with Windows 11 and up-to-date Windows 10.

The listing content (descriptions, features, keywords, age rating answers, `runFullTrust` justification) is in `store/listing.md` and `store/age-rating.md`, the screenshots in `store/screenshots/` (regenerated with `node store/shoot-store.mjs`). The privacy policy URL to give is https://versoprojection.app/privacy.html.

**Local build on Windows**

```powershell
npm run build -- --no-bundle --features store
./scripts/build-msix.ps1 -IdentityName "<Name>" -Publisher "CN=<...>" -PublisherDisplayName "<name>"
```
