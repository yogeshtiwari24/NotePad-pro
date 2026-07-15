# Developer Guide — Notepad Mode Pro

A start-from-zero guide for working on this extension. It assumes you've written
some code before but have **never touched a VS Code extension**. By the end you'll
understand what every file does and be able to change the extension confidently.

Read it top to bottom the first time. After that, the **[Cookbook](#8-cookbook--i-want-to)**
is the part you'll come back to.

---


## Table of contents
1. [What a VS Code extension actually is](#1-what-a-vs-code-extension-actually-is)
2. [The mental model: manifest vs code](#2-the-mental-model-manifest-vs-code)
3. [A normal extension's folder structure](#3-a-normal-extensions-folder-structure)
4. [How THIS project is different (important)](#4-how-this-project-is-different-important)
5. [Tour of every file here](#5-tour-of-every-file-here)
6. [Setup: get it building](#6-setup-get-it-building)
7. [Run & debug: the dev loop](#7-run--debug-the-dev-loop)
8. [Cookbook — "I want to…"](#8-cookbook--i-want-to)
9. [Release: build → package → install](#9-release-build--package--install)
10. [Glossary & gotchas](#10-glossary--gotchas)
11. [Troubleshooting](#11-troubleshooting)

---

## 1. What a VS Code extension actually is

VS Code is deliberately small; almost everything (themes, language support, Git,
even most menus) is an **extension**. An extension is just a folder containing:

- a **`package.json`** — the *manifest*. It declares who the extension is and what
  it adds to VS Code (commands, keyboard shortcuts, menus, settings, sidebars…).
- some **JavaScript** — the code that runs when the user triggers those things.

VS Code runs your code in a separate process called the **Extension Host**. When
the extension "wakes up" (its *activation event* fires), VS Code calls a function
named **`activate()`** in your main file. From there you register commands and
event listeners using the **`vscode` API** (the `import * as vscode from "vscode"`
you'll see everywhere).

We write the code in **TypeScript** (`.ts`) — JavaScript with types. VS Code can't
run `.ts` directly, so a *compile* step turns `src/*.ts` into `out/*.js`, and VS
Code loads the `.js`.

To hand the extension to someone, you package the folder into a single **`.vsix`**
file (really just a `.zip`). They install that one file and they're done.

---

## 2. The mental model: manifest vs code

This is the single most useful thing to understand. There are **two halves**, and
almost every feature touches both:

| Half | Where | Answers | Example |
|---|---|---|---|
| **Declaration** | `package.json` → `contributes` | *What* exists and how the user reaches it | "There is a command `notepad.newNote`, bound to `Ctrl+N`, shown as a `+` button." |
| **Implementation** | `src/*.ts` (compiled to `out/`) | *What happens* when it runs | "When `notepad.newNote` runs, create an `untitled-1.txt` and open it." |

If you add a command in code but forget to declare it in `package.json`, the user
can't see or bind it. If you declare it in `package.json` but forget to register it
in code, triggering it does nothing ("command not found"). **You almost always edit
both.**

Flow when the user presses `Ctrl+N`:

```
Ctrl+N ─► package.json keybinding says "run notepad.newNote"
       ─► VS Code looks up who registered "notepad.newNote"
       ─► extension.ts registered it with a callback ─► callback runs ─► new note
```

---

## 3. A normal extension's folder structure

A typical extension made with the official tooling looks like:

```
my-extension/
  package.json         manifest
  src/extension.ts     your code
  out/extension.js     compiled output
  node_modules/        downloaded dependencies (incl. @types/vscode, typescript)
  tsconfig.json        TypeScript compiler settings
  .vscode/             editor config for debugging (launch.json, tasks.json)
```

The normal workflow uses **npm** (`npm install` to download dependencies, a tool
called **`vsce`** to package). **This project does NOT use those** — see the next
section, it matters.

---

## 4. How THIS project is different (important)

This extension is built to work **completely offline** — no `npm install`, no
internet, no `vsce`. That's unusual, so don't be surprised by what's missing:

- **No `node_modules/`.** We don't download anything.
- **No `@types/vscode` / `typescript` packages.** Instead we compile against the
  TypeScript compiler and API types that **already ship inside your VS Code
  install**. That's what `build/build.js` does — it hunts down VS Code's bundled
  `typescript.js` and uses it.
- **The `.vsix` is built by hand** (zipping files in a specific layout) instead of
  by `vsce`. `build/install.ps1` does this for you — it stages the files, generates
  the manifest from `package.json`, and zips it.

So if you've seen other extension tutorials say "run `npm install`" — skip that
here. It would do nothing useful and there's no registry dependency.

Everything you need is already on disk.

---

## 5. Tour of every file here

```
notepad-mode-pro/
  package.json            ← THE MANIFEST. Start here.
  src/                    ← all the TypeScript source (what you edit)
    extension.ts            entry point: activate(), registers commands & events
    fileManager.ts          where notes live, naming rules, read/write/delete
    notesProvider.ts        the sidebar list + hover preview + task progress + Pins
    search.ts               "Search Everywhere" (Ctrl+P)
    todo.ts                 task highlighting: amber indented lines + [ ]/[x] checkboxes
    tasks.ts                shared checkbox parsing + counting
    format.ts               dividers: insert command + on-screen rendering
    paste.ts                "Paste Clean": Markdown → tidy text with aligned tables
    sections.ts             section outline + "Go to Section" quick-pick
    focusMode.ts            Focus Mode on/off with settings save+restore
    setup.ts                first-run: applies the "notepad look" per profile (confirmed)
  out/                    ← compiled .js (generated; don't hand-edit)
  build/
    build.js                the offline compiler (replaces npm/tsc)
    install.ps1             one-command build + package + install into a profile
  types/
    vscode.d.ts             the VS Code API type definitions (copied from VS Code)
    node-shims.d.ts         tiny declarations for the Node bits we use (process.env)
  media/
    notepad.svg             activity-bar (left rail) icon + extension logo
  tsconfig.json           TypeScript settings (strict mode, output to out/)
  .vscode/
    launch.json             the "Run Extension" (F5) debug config
    tasks.json              build tasks used by F5
  README.md               user-facing feature overview
  INSTALL.md              how to install into a profile (beginner-friendly)
  CHANGELOG.md            version history
  DEVELOPMENT.md          ← this file
  notepad-mode-pro-*.vsix the packaged extension (shareable install file)
```

### `package.json` — read this first
The manifest. Key sections:
- `name`, `displayName`, `version`, `publisher`, `icon` — identity. **Bump
  `version` every time you want an install to take effect** (see §9).
- `engines.vscode` — minimum VS Code version.
- `activationEvents: ["onStartupFinished"]` — the extension wakes up shortly after
  the window opens.
- `main: "./out/extension.js"` — the compiled entry file VS Code loads.
- `contributes` — the declaration half:
  - `commands` — every command (id, title, icon).
  - `viewsContainers` + `views` — the "Notepad" activity-bar tab and its "Notes" list.
  - `viewsWelcome` — the "No notes yet" empty-state message.
  - `menus` — where command buttons appear (`view/title` = the toolbar above the
    list; `view/item/context` = right-click / hover buttons on a note; `editor/title`
    = buttons in the editor tab bar).
  - `keybindings` — keyboard shortcuts.
  - `configuration` — the user settings (everything under `notepad.*`).

### `src/extension.ts` — the entry point
Exports `activate(context)` (runs on wake-up) and `deactivate()` (cleanup). Inside
`activate` it:
- creates the helper objects (`FileManager`, `NotesProvider`, `FocusMode`,
  `TodoFeature`, `Pins`),
- creates the sidebar tree view and its note-count badge,
- **registers every command** with `vscode.commands.registerCommand("id", callback)`,
- wires up document events (autosave + auto-rename of untitled notes),
- pushes everything into `context.subscriptions` so VS Code disposes it cleanly.

If you add a command, you register it here.

### `src/fileManager.ts`
All disk logic in one place: which folder is the notebook (`getNotesFolder`),
creating `untitled-N` files, turning a first line into a safe filename
(`sanitize`), collision handling, and `readText`/`write`/`rename`/`moveToTrash`.
`isNote(uri)` decides whether a file counts as one of our notes.

### `src/notesProvider.ts`
Implements VS Code's `TreeDataProvider` — it *is* the sidebar list. `getTreeItem`
builds each row (label, icon, 📌 for pinned). `resolveTreeItem` runs on **hover** to
build the content-preview popup lazily. `scan` reads the folder and sorts (pinned
first, then newest). The `Pins` class (top of the file) persists pinned notes.

### `src/search.ts`
"Search Everywhere". Builds an in-memory index of note titles + contents when the
palette opens, then filters as you type and jumps to the matching line.

### `src/todo.ts`
Watches the active editor and renders tasks with `TextEditorDecorationType`: any
**indented** line (Tab = 4 spaces) becomes an amber task (zero-syntax), and any
`[ ]` / `[x]` **checkbox** line gets a blue/green box with strikethrough on done.
Also registers `notepad.toggleTask` (`Alt+X`).

### `src/tasks.ts`
Tiny shared module: the checkbox regex and a `countTasks(text)` helper. Used by
`todo.ts` (rendering) and `notesProvider.ts` (the `☐ 2/5` sidebar badge).

### `src/format.ts`
Section dividers. `isDividerLine` / `dividerTitle` / `titleLine` classify lines (so
a divider never becomes a filename), the `insertDivider` command writes a plain or
titled divider, and a set of decorations render them on screen (thin rule / pill
heading). Colours live at the top of the file.

### `src/paste.ts`
"Paste Clean" (`notepad.pasteClean`). `tidyMarkdown(text)` unwraps inline Markdown
and re-aligns tables into even monospace columns; the command pastes the result.

### `src/sections.ts`
Turns titled dividers into navigation: a `DocumentSymbolProvider` feeds the Outline
view / breadcrumbs / Go-to-Symbol, and `notepad.goToSection` (`Alt+O`) is a
quick-pick jump. Note-files only.

### `src/focusMode.ts`
Toggles a bundle of editor/workbench settings for distraction-free writing, and
**remembers the previous values** so toggling off restores them exactly.

### `src/setup.ts`
The "install one file and you're done" magic. On first activation **per profile** it
**asks once** (a modal) before applying the whole notepad look (theme, fonts, icons,
MJML `.txt` icon, hover delay, Tab=4-spaces, colours) and installing companion
extensions — so it can never silently change a profile you didn't mean to set up.
Guarded by `SETUP_VERSION` so it runs once — **bump that number whenever you change
the settings** (see §8) so existing profiles re-apply the change.

### `build/build.js`
The offline compiler. Finds VS Code's bundled TypeScript and compiles `src/` →
`out/`. Run with `node build/build.js` (one-shot) or `--watch` (rebuild on save).

### `types/`
`vscode.d.ts` is a copy of the VS Code API types (so the compiler knows what
`vscode.window` etc. are, offline). `node-shims.d.ts` declares the couple of Node
globals we use. You rarely touch these.

---

## 6. Setup: get it building

**Prerequisites**
- **VS Code 1.85+** installed (its `code` command on PATH — check `code --version`).
- **Node.js** (any recent version) — only to run the build script.
- That's it. **No `npm install`.**

**Steps**
1. Copy/clone the `notepad-mode-pro` folder to your machine.
2. Open it in VS Code: `File → Open Folder…`.
3. Compile once:
   ```bash
   node build/build.js
   ```
   You should see `Compiled successfully -> out/`. If it can't find TypeScript, set
   `VSCODE_TS_PATH` to your VS Code's `.../typescript/lib/typescript.js` (the script
   prints guidance).

You're set up.

---

## 7. Run & debug: the dev loop

You have two ways to try changes. Use the first while developing.

### A) F5 — Extension Development Host (fast, recommended)
1. Open the `notepad-mode-pro` folder in VS Code.
2. Press **F5** (or Run → Start Debugging).
3. A **second VS Code window** opens with the extension loaded (this is the
   "Extension Development Host"). Try the extension there.
4. Make a code change → in that dev window run **Developer: Reload Window**
   (`Ctrl+R`) to load it. (`launch.json` compiles first via the build task.)

You can set breakpoints in the `.ts` files in the first window and they'll hit.

### B) Build + install the .vsix (real install)
Use this to test the actual packaged extension or to hand it to your friend. One
command does the whole thing (build → package → install into a profile):

```powershell
./build/install.ps1 -ProfileName "Notepad"
```

See §9 for details. **Key gotcha:** VS Code does **not** hot-swap an updated
extension in a running window — after installing you must **reload the window**, and
the `version` in `package.json` must have changed or the install is silently ignored.

---

## 8. Cookbook — "I want to…"

> Rule of thumb: **feature = declare in `package.json` + implement in `src/`.**
> After any `src/` change, **rebuild** (`node build/build.js`). To see it in a real
> install, **bump the version** and reinstall (§9).

### …change a keyboard shortcut
`package.json` → `contributes.keybindings`. e.g. change New Note from `ctrl+n`:
```json
{ "command": "notepad.newNote", "key": "ctrl+n", "mac": "cmd+n" }
```

### …add a brand-new command (with a button and a shortcut)
1. **Declare** it in `package.json` → `commands`:
   ```json
   { "command": "notepad.myThing", "title": "My Thing", "category": "Notepad", "icon": "$(zap)" }
   ```
   (`$(zap)` is a built-in "codicon" icon; browse names at code.visualstudio.com/api/references/icons-in-labels.)
2. Optionally add a `keybindings` entry and/or a `menus` entry (e.g. under
   `view/title`) so it appears as a button.
3. **Implement** it in `src/extension.ts` inside `activate`:
   ```ts
   const myThing = vscode.commands.registerCommand("notepad.myThing", async () => {
       vscode.window.showInformationMessage("Hello!");
   });
   ```
4. Add `myThing` to the `context.subscriptions.push(...)` list at the bottom.

### …change the task / checkbox colours
`src/todo.ts` → the `createTextEditorDecorationType({...})` calls: `taskDeco` (amber
indented tasks), `boxOpenDeco` (blue `[ ]`), `boxDoneDeco` (green `[x]`),
`doneTextDeco` (struck-through done text).

### …change the divider / section-title colours
`src/format.ts` → the `RULE_COLOR`, `TITLE_COLOR`, `TITLE_PILL`, `GLYPH_DIM`
constants near the top of the "On-screen rendering" section.

### …change what Paste Clean strips or how tables align
`src/paste.ts` → `stripInline()` (inline markers) and `formatTable()` (column
alignment/padding).

### …change how much of a note the hover preview shows
`src/notesProvider.ts` → `previewBody()` → `MAX_LINES` / `MAX_CHARS`.

### …change the default new-note filetype, rename delay, or a setting's default
`package.json` → `contributes.configuration.properties` → the relevant
`notepad.*` entry → its `default`.

### …change the notepad "look" (theme, font, colours, editor behaviour)
`src/setup.ts` → the `NOTEPAD_SETTINGS` object. **Then bump `SETUP_VERSION`** (top
of the same file) by one. That number is how existing profiles know to re-apply the
new settings once. If you forget to bump it, your change won't reach anyone who
already installed a previous version.

### …change which companion extensions get installed
`src/setup.ts` → `COMPANION_IDS`.

### …change the MJML `.txt` icon to something else
`src/setup.ts` → `"material-icon-theme.files.associations": { "*.txt": "mjml" }` —
swap `"mjml"` for another Material icon name. Bump `SETUP_VERSION`.

### …change the logo or activity-bar icon
Replace `media/notepad.svg` (used for both the left-rail icon — monochrome via
`currentColor` — and the extension logo). It's referenced by `package.json`
`icon` and `viewsContainers`.

### …read a user setting from code
```ts
const delay = vscode.workspace.getConfiguration("notepad").get<number>("renameDelay") ?? 5000;
```

---

## 9. Release: build → package → install

When you want to hand a new build to someone (or install it for real):

1. **Bump the version** in `package.json` → `"version"` (VS Code silently no-ops an
   install if the version is unchanged — even with `--force`). Add a line to
   `CHANGELOG.md` while you're here. That's the only place to edit — the packaging
   script reads the version and generates the manifest to match.

2. **Build, package and install — one command:**
   ```powershell
   ./build/install.ps1 -ProfileName "Notepad"
   ```
   It compiles, hand-builds the `.vsix` (no `vsce` needed), creates the profile if
   missing, and installs strictly into it. Then in that window: **Developer: Reload
   Window**.

   Just want the shareable file, no install?
   ```powershell
   ./build/install.ps1 -PackageOnly     # writes notepad-mode-pro-<version>.vsix
   ```

**Handing it to a friend:** give them the `.vsix` (and optionally this whole
folder). They don't need Node or the terminal — they can install it from the
Extensions view (*Install from VSIX…*). Full steps are in **INSTALL.md**.

---

## 10. Glossary & gotchas

- **Activation event** — what wakes the extension. Here: `onStartupFinished`.
- **`activate()` / `deactivate()`** — lifecycle entry/exit in `extension.ts`.
- **Contribution point** — anything under `contributes` in `package.json`
  (commands, menus, keybindings, views, settings).
- **Disposable / `context.subscriptions`** — things that need cleanup (commands,
  listeners, watchers). Push them into `context.subscriptions` and VS Code disposes
  them on deactivate.
- **Codicon** — VS Code's built-in icon font, written `$(name)` (e.g. `$(search)`).
  Always available regardless of icon theme.
- **`globalState`** — small per-profile key/value storage that survives reloads.
  We use it for pinned notes and the setup version.
- **Extension Host reload** — VS Code doesn't hot-swap a changed extension; reload
  the window (`Ctrl+R`) after installing/changing.
- **Version bump rule** — an install with an unchanged version is ignored.
- **`SETUP_VERSION` bump rule** — bump it when you change `NOTEPAD_SETTINGS`, or
  existing profiles won't re-apply.
- **Offline build** — we compile against VS Code's own bundled TypeScript; no npm.

---

## 11. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| `node build/build.js` can't find TypeScript | Set `VSCODE_TS_PATH` to your VS Code's `.../typescript/lib/typescript.js`. |
| Changed code but nothing changed in VS Code | You didn't reload the window, or (for installs) didn't bump the version. |
| "command 'notepad.x' not found" | Declared in `package.json` but not registered in `extension.ts` (or not compiled). |
| A button/shortcut doesn't appear | Registered in code but not declared in `package.json` `menus`/`keybindings`. |
| Settings/theme changes don't reach an existing profile | Bump `SETUP_VERSION` in `setup.ts`. |
| Icons missing on the note rows | The active icon theme (Material) isn't set — run **Notepad: Apply Notepad Look**. |
| Install "succeeded" but old behaviour persists | Version string wasn't bumped, so VS Code ignored the install. |

---

Happy hacking. Start in `package.json` to see *what* exists, then follow a command
into `src/extension.ts` to see *what it does* — everything else branches out from
there.
