# Install Notepad Mode Pro

A distraction-free Notepad for VS Code. It installs into its **own VS Code
"profile"** so it never changes your normal setup. Notes are plain `.txt` files
saved directly in whatever folder you open — that folder is your notebook.

> **A profile** is just a separate VS Code personality (its own theme, settings and
> extensions). Putting this in its own profile means your everyday VS Code stays
> exactly as it is.

---

## Easiest install (no coding, ~2 minutes)

You only need the file **`notepad-mode-pro-<version>.vsix`** that came in this
folder. You do **not** need Node.js or any command line.

**1. Make a "Notepad" profile**
- Open VS Code.
- Bottom-left **gear icon → Profiles → Create Profile…** (or Command Palette with
  `Ctrl+Shift+P` → type *Profiles: Create Profile*).
- Name it `Notepad`, choose **Empty Profile**, click **Create**, then switch into it.

**2. Install the .vsix**
- Click the **Extensions** icon in the left bar (or `Ctrl+Shift+X`).
- Click the **`...`** menu at the top of the Extensions panel → **Install from
  VSIX…**.
- Pick **`notepad-mode-pro-<version>.vsix`** from this folder.

**3. Finish**
- When asked *"Apply the distraction-free Notepad look to this profile?"*, click
  **Apply**. (This only affects the Notepad profile.)
- If it doesn't ask, run Command Palette → **Notepad: Apply Notepad Look**.
- Reload if prompted (Command Palette → *Developer: Reload Window*).

That's it. Open any folder (`File → Open Folder…`) and start typing — the first
line names the file and it saves itself.

> **Tip:** to use a folder as a notepad later, open it and switch to the **Notepad**
> profile (bottom-left gear → Profiles → Notepad). VS Code remembers the pairing.

---

## One-command install (if you have Node.js + the `code` command)

If you're comfortable with a terminal and have **Node.js** and VS Code's **`code`**
command installed, this script builds the `.vsix` and installs it strictly into a
profile for you (creating the profile if needed):

```powershell
# From this folder, in PowerShell:
./build/install.ps1 -ProfileName "Notepad"
```

Then reload that window and click **Apply** on the one-time prompt.

Useful variations:
```powershell
./build/install.ps1 -SkipCompanions          # skip the theme/icon/spell-check add-ons
./build/install.ps1 -PackageOnly             # just build the .vsix, install nothing
./build/install.ps1 -NotesFolder "D:\notes"  # open this folder as the first notebook
```

> The script refuses to install into the **Default** profile, so it can never mess
> up your everyday VS Code.

---

## Updating to a newer build

1. Get the new `.vsix` (or rebuild it — see DEVELOPMENT.md).
2. Repeat the install (UI: *Install from VSIX…* again; or re-run `install.ps1`).
3. Reload the window (Command Palette → *Developer: Reload Window*).

VS Code ignores an install whose version number hasn't changed, so always use a
`.vsix` with a higher version.

---

## Uninstall / undo

- **Remove the extension:** in the Notepad profile, Extensions view → find
  *Notepad Mode Pro* → **Uninstall**. (Or `code --profile "Notepad" --uninstall-extension yogesh.notepad-mode-pro`.)
- **Stop using a folder as a notepad:** open it and switch back to the **Default**
  profile.
- Your Default/dev profile was never touched, so there's nothing to clean up there.

---

## Where notes are saved

Notes are written **directly into the folder you open**, as flat `.txt` files. Open
`my-notes` and write a note → it becomes `my-notes\first-line.txt`. Open a different
folder tomorrow → that's a different notebook. When no folder is open, notes fall
back to a `Notes` folder in your home directory.

Keep the `notepad.saveFolder` setting **empty** (the default) for this. Set it to a
path only if you want every note forced into one fixed folder.

---

## Want to change the code?

See **DEVELOPMENT.md** — a start-from-zero guide (no prior extension experience
needed) covering what every file does, how to run it, and how to make changes.
