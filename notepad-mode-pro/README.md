# Notepad Mode Pro

Turns VS Code into a distraction-free, Notepad-style writing environment: instant
notes, first-line filenames, a clean notes sidebar with content previews, autosave
(no save dialogs), checkbox tasks, section headers, a Markdown-aware clean paste,
and a one-key Focus Mode. Designed to live in its **own VS Code profile** so it
never touches your normal development environment.

**New here?** To install, read **INSTALL.md**. To change the code, read
**DEVELOPMENT.md** (no prior extension experience needed).

---

## Features

| Feature | How it works |
| --- | --- |
| **Instant note** | `Ctrl+N`, the editor-title `New Note` icon, or the sidebar `+`. Immediately creates a real `untitled-N.txt` file in the current folder and opens it — visible right away, Notepad style. |
| **First-line filename** | Type a first line and the file auto-renames to it ~5 s after you stop typing (`notepad.renameDelay`; the timer resets on each keystroke, so it never renames mid-sentence). Reserved characters stripped, Windows device names guarded, spaces → `-`, capped at 50 chars. A leading Markdown `#` is ignored, and divider lines are skipped so a note never gets named `=====`. Name clash → a timestamp is appended. Blank stays `untitled-N`. |
| **The folder is the notebook** | Notes are flat files saved directly in whatever folder you open — no subfolder. Each folder is a self-contained, portable notebook. |
| **`.txt` default, `.md` supported** | New notes are `.txt` by default; switch with `notepad.fileExtension`. Both are always listed and editable. |
| **Autosave, no friction** | Self-enables `files.autoSave` and writes edits ~500 ms after you stop typing. No save dialogs. Empty untitled notes are auto-cleaned when closed. |
| **Notes sidebar** | A flat, last-edited-first list with a count badge, first-line preview + relative time, **task progress** (`☐ 2/5`, `✓ 5`), a friendly empty-state, and inline **rename / delete / pin**. File-watched, no polling. |
| **Hover preview** | Hover a note for ~1 s and a popup shows its content — real Markdown for `.md`, verbatim text for `.txt`. Longer notes make the popup scrollable. Read lazily, per hover. |
| **Checkbox tasks** | `Alt+X` turns the current line(s) into a `[ ]` to-do and toggles done ↔ not. Open boxes are blue, done boxes green, and completed text is struck through and dimmed. GFM-compatible (`- [ ]`). The zero-syntax "indent = amber task" also works: indent a line (Tab = 4 spaces) and it reads as a task. Fenced ` ``` ` code blocks are excluded. |
| **Section dividers & headers** | On an empty line, `Alt+=` / `Alt+-` / `Alt+Shift+-` drop a plain rule (`==========`), rendered as a clean thin full-width line. On a line **with text**, the same keys turn it into a **titled divider** (`===== YOUR TITLE =====`) rendered as a bold heading on a soft pill — so section titles catch the eye while scrolling. Command Palette → **Insert Section Divider** also offers `*`, `#`, `~`. |
| **Section navigation** | Titled dividers appear in the **Outline** view, the breadcrumb bar, and Go-to-Symbol (`Ctrl+Shift+O`). `Alt+O` opens a quick-pick to jump between sections. |
| **Paste Clean** | `Ctrl+Shift+V` pastes a Markdown answer (Claude / Cursor / ChatGPT) without the mess: `**bold**`, `*italic*`, `` `code` ``, `~~strike~~` are unwrapped, headings/blockquote markers dropped, code-fence lines removed (contents kept), links become `label (url)`, and Markdown tables are re-aligned into even monospace columns. |
| **Search Everywhere** | `Ctrl+P` (or the sidebar search icon) opens a palette that matches note **titles _and_ contents** — type a phrase you remember and jump straight to the note and line. |
| **Pin notes** | Pin important notes (inline 📌 on hover, or right-click) to keep them at the top of the list. |
| **Focus Mode** | `Ctrl+Alt+F` hides chrome (status bar, minimap, breadcrumbs, line numbers, folding), enables word wrap, applies typography, closes the panel. Toggling off restores your previous settings exactly. |
| **Self-configuring, per profile** | On first activation in a profile it **asks once** whether to apply the distraction-free look and install its companion extensions — so a single install is the whole setup, and it can never silently change your other profiles. Re-apply anytime via **Notepad: Apply Notepad Look**. |

### Commands

| Command | Default key | |
| --- | --- | --- |
| `notepad.newNote` | `Ctrl+N` | New note |
| `notepad.searchEverywhere` | `Ctrl+P` | Search titles + contents, jump to line |
| `notepad.focusMode.toggle` | `Ctrl+Alt+F` | Toggle Focus Mode |
| `notepad.insertDivider` | `Alt+=` / `Alt+-` / `Alt+Shift+-` | Plain divider, or titled divider if the line has text |
| `notepad.toggleTask` | `Alt+X` | Toggle a `[ ]` / `[x]` checkbox on the current line(s) |
| `notepad.goToSection` | `Alt+O` | Quick-pick jump between section titles |
| `notepad.pasteClean` | `Ctrl+Shift+V` | Paste Markdown as clean text with aligned tables |
| `notepad.pinNote` / `notepad.unpinNote` | — | Pin / unpin a note |
| `notepad.renameNote` | — | Rename note |
| `notepad.deleteNote` | — | Delete note → Recycle Bin |
| `notepad.refreshList` | — | Refresh the notes list |
| `notepad.openNotesFolder` | — | Reveal the notes folder in the OS |
| `notepad.applyLook` | — | Re-apply the notepad look to this profile |

### Companion extensions (optional)

When you accept the one-time setup prompt, these are installed **into that profile
only**, best-effort (skipped if you're offline):

- **One Dark Pro** — color theme (`One Dark Pro Flat`).
- **Material Icon Theme** — file icons (the MJML icon is mapped to `.txt` notes).
- **Code Spell Checker** — underlines typos in prose.

They are not hard dependencies, so the extension installs and runs without them.

---

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `notepad.saveFolder` | `""` | Fixed notes folder. Empty (recommended) → notes save into whatever folder you open. No folder open → `~/Notes`. |
| `notepad.fileExtension` | `"txt"` | Extension for new notes: `txt` or `md`. |
| `notepad.noteIcon` | `"file"` | Sidebar row icon: `none`, `dot`, `pencil`, or `file`. |
| `notepad.openNotesOnStartup` | `true` | Focus the Notes sidebar on window open. |
| `notepad.autosaveDelay` | `500` | Debounce (ms) before writing to disk. |
| `notepad.renameDelay` | `5000` | Idle time (ms) before the first line names the file. |
| `notepad.divider.width` | `10` | Character count for a plain divider (titled dividers use a short fixed run). |
| `notepad.divider.decorate` | `true` | Render dividers on screen (plain rule / titled pill heading). Off = raw characters. |
| `notepad.focus.fontFamily` | `JetBrains Mono, Aptos, Consolas, monospace` | Editor font in Focus Mode. |
| `notepad.focus.fontSize` | `20` | Editor font size in Focus Mode. |
| `notepad.focus.lineHeight` | `36` | Editor line height in Focus Mode. |

---

## Architecture

```
src/
  extension.ts      commands, autosave/rename loop, empty-note cleanup, badge, startup focus
  fileManager.ts    folder resolution, untitled-N creation, filename hardening, read/write/trash, sidebar meta
  notesProvider.ts  TreeDataProvider for the sidebar (cached + file-watched, hover preview, task progress, Pins)
  search.ts         "Search Everywhere" — in-memory title + content index behind a QuickPick
  setup.ts          first-run (per profile, confirmed): apply the notepad look + companion installs
  focusMode.ts      UI/typography toggle with save-and-restore of settings
  todo.ts           task highlighting: amber indented lines + [ ]/[x] checkboxes, plus the toggle command
  tasks.ts          shared checkbox parsing + counting (used by todo.ts and the sidebar)
  format.ts         dividers: insert command + on-screen rendering (plain rule / titled pill)
  paste.ts          "Paste Clean": Markdown → tidy plain text with re-aligned tables
  sections.ts       section outline (DocumentSymbolProvider) + "Go to Section" quick-pick
media/
  notepad.svg       activity-bar icon and extension logo
```

---

## Build

Builds **without npm registry access** — it compiles against the TypeScript
compiler and API types that ship inside your VS Code install.

```bash
node build/build.js          # one-shot compile -> out/
node build/build.js --watch  # rebuild on change
```

Packaging + installing into a profile is a single script; see **INSTALL.md** (and
**DEVELOPMENT.md** for the full dev loop).

---

## Design notes & honest limits

- **The note is a real file from the first keystroke** — no unsaved buffer, so no
  Save dialog. Renames use `WorkspaceEdit.renameFile` (open editors follow).
- **Rename happens once**, `untitled-N` → first line. Named notes aren't renamed on
  later edits.
- **The change listener only touches notes** inside the notes folder — it never
  renames or resaves your other files.
- **Scoped to a profile, not global** — its UI/keybindings/settings never appear in
  your Default/dev profile, and setup is confirmed before it writes anything.
- **Flat, no nesting** — one folder = one notebook; subfolders aren't shown.
- **On-screen styling is decoration only** — dividers, checkboxes and task colours
  are rendered live but the file stays plain, portable text (checkboxes are real
  `- [ ]` Markdown). Divider/task rendering applies to note files only.
- **Search indexes on open** — reads notes into memory each time it opens (fast for
  a personal notebook; capped at 2000 notes / 512 KB each).
