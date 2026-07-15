# Changelog

All notable changes to **Notepad Mode Pro**.

## 0.1.38
- **Checkbox tasks.** Press `Alt+X` (or palette → *Notepad: Toggle Task / Checkbox*)
  to turn the current line(s) into a `[ ]` to-do, toggle done, and back. Open boxes
  are blue, done boxes green, and a completed task's text is struck through and
  dimmed. GFM-compatible, so notes stay portable. The zero-syntax "indent = amber
  task" behaviour still works alongside it.
- **Task progress in the sidebar.** Each note shows `☐ 2/5` while work remains and
  `✓ 5` once everything's done.
- **Section navigation.** Titled dividers now appear in the Outline view, the
  breadcrumb bar and Go-to-Symbol (`Ctrl+Shift+O`); `Alt+O` opens a quick-pick to
  jump between sections.

## 0.1.37
- **Paste Clean** (`Ctrl+Shift+V` / `Cmd+Shift+V`, or palette → *Notepad: Paste
  Clean*). Paste a Markdown answer (Claude / Cursor / ChatGPT) into a note without
  the mess: `**bold**`, `*italic*`, `` `code` ``, `~~strike~~` are unwrapped,
  headings/blockquote markers dropped, code-fence lines removed (contents kept),
  links become `label (url)`, and **Markdown tables are re-aligned into even
  monospace columns** so they stop going ragged.

## 0.1.36
- **Section titles now clearly outrank tasks.** The titled-divider heading moved
  from gold (too close to the amber task colour) to a cool **blue**, sitting on a
  soft **rounded pill** with wider letter-spacing — so a section header reads as a
  header, not another task.
- Titles are **stored upper-cased** on insert (`===== NOTE =====`) for quick
  scanning while scrolling.

## 0.1.35
- **Redesigned dividers.** Dropped the section-background wash (it looked messy and
  bled past the last divider). Now:
  - a **plain divider** (`==========`) renders as a clean, thin, full-width rule —
    the raw glyphs are hidden and a subtle 1px line is drawn across;
  - a **titled divider** is new — put the cursor on a line with text and press
    `Alt+=` / `Alt+-` / `Alt+Shift+-` and it becomes `===== Your text =====`,
    rendered as a **bold gold heading with an underline rule** (the flanking `=`
    fade back) so section titles catch the eye while scrolling.
- The file still stores plain characters, so notes stay portable. Toggle rendering
  with `notepad.divider.decorate` (replaces `notepad.divider.highlightSections`).

## 0.1.34
- **Dividers highlight the *section*, not the ruler.** The divider characters are
  left as plain text (no recolour, no full-width band), and instead the content
  lines sitting **between two dividers** get a subtle background wash so each
  section reads as one block. Toggle with `notepad.divider.highlightSections`
  (default on).
- **Install stays inside one profile.** First activation now asks once, per
  profile, before applying the notepad look or installing companion extensions —
  so an accidental install into your Default / dev profile can no longer silently
  change its settings or add extensions. Click **Not now** and that profile is
  left untouched.
- **New `build/install.ps1`** builds, packages and installs everything **strictly
  into a named profile** (`code --profile`), creating the profile first if needed.
- **Fixed** the extension icon reference (`media/notepad.png` → the `notepad.svg`
  that actually ships) and the stale `notepad.divider.width` description.

## 0.1.33
- **Dividers are now plain text only.** Removed the live cyan rendering — the
  full-width band, the hidden glyphs, and the section wash. `Alt+=` / `Alt+-` /
  `Alt+Shift+-` still insert a `==========` marker, but it stays as raw characters
  in the editor, identical to how it looks in any other text tool. (`notepad.divider.width`
  still controls the marker length.)

## 0.1.32
- **Fixed** the divider matcher, which read its glyph list as a character *range*
  (`=-_` → 0x3D–0x5F). As a result the **`Alt+-` dash ruler never rendered**, while
  stray lines of `?`, `@`, or capital letters were wrongly drawn as dividers. The
  `-` is now a literal, so every advertised ruler (`= - _ * ~ #`) works and nothing
  else is mistaken for one.
- **Fixed** first-line naming so a ruler at the top of a note is no longer taken as
  the filename — a note that opens with `Alt+=` would otherwise be renamed to a row
  of `=` (e.g. `==========.txt`). Naming and the sidebar preview now use the first
  real line, skipping blank lines and rulers.

## 0.1.31
- **Fixed** the rendered divider: it now shows a reliable full-width cyan band
  (glyphs hidden via a separate decoration, since a whole-line decoration ignores
  text colour) instead of leaving the raw `==========` marker visible.
- **Fixed** the caret after inserting a divider — it now lands on a fresh blank line
  *below* the rule, so typing starts the next section instead of running into it.

## 0.1.30
- **Dividers are now rendered as a full-width line** — a short marker is written to
  the file (portable plain text) but drawn in the editor as a crisp cyan rule that
  always spans the whole width and **never wraps**, at any window size.
- `notepad.divider.width` now sets the plain-text **marker** length (default `10`);
  it no longer affects the on-screen width. Markers over 24 chars (e.g. old 500-char
  rules) stay shown as characters — retype them (`Alt+=`) for the clean line.

## 0.1.29
- **`notepad.divider.width` default raised `90` → `500`** for a full-length rule.
  (With word-wrap on, a value wider than the editor wraps onto extra rows.)

## 0.1.28
- **Divider colour** is now a calm **cyan** (bold), distinct from amber tasks.
- **Section wash** — the lines *between two dividers* get a faint cyan background so
  each section reads as one block.
- **Wider default rule** — `notepad.divider.width` default raised `50` → `90` so a
  ruler looks complete (keep it below your editor width so word-wrap doesn't wrap it).

## 0.1.27
- **Section dividers** — press **`Alt+=`** for a ruler of `=`, **`Alt+-`** for `-`,
  or **`Alt+Shift+-`** for `_` (the natural physical keys). On an empty line the
  ruler fills in place; on a line with text it drops onto a fresh line below, so
  you can underline a heading. Width is set by `notepad.divider.width` (default 50),
  and **Notepad: Insert Section Divider** offers a quick-pick (`=`, `-`, `_`, `*`,
  `#`, `~`). Multiple cursors supported.

## 0.1.26
- **Fixed** Search Everywhere: content matches are no longer hidden by VS Code's
  built-in quick-pick filtering (`alwaysShow`), so every hit is reachable.
- Docs refreshed (README, INSTALL) for the current feature set.

## 0.1.25
- **Search Everywhere** (`Ctrl+P`) — one palette that matches note titles *and*
  contents and jumps to the matching line.
- **Pin notes** — keep important notes at the top of the list (📌).
- **Fixed** `isNote` path-boundary bug (a sibling folder like `Notes2` could be
  mistaken for the `Notes` notebook).
- **Fixed** task highlighting no longer colours lines inside fenced code blocks.

## 0.1.24
- Hover preview is now **scrollable** for longer notes (cap raised to 300 lines).
- New-note shortcut changed to **`Ctrl+N`**.

## 0.1.23
- **Tasks, zero syntax** — indent a line (Tab = 4 spaces) to render it as a
  coloured task; un-indent to make it plain text. `Tab` set to 4 spaces.

## 0.1.20
- **Hover preview** — hover a note in the sidebar to preview its content.

## 0.1.19
- Map the **MJML icon** to `.txt` notes.

## 0.1.16
- Added an extension **logo** and made the note-row file icon the default.
- First-line rename now waits until typing settles (`notepad.renameDelay`, 5 s).

## 0.1.15
- Baseline: instant notes, first-line filenames, notes sidebar, autosave,
  Focus Mode, self-configuring profile.
