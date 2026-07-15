import * as vscode from "vscode";

// Bumped whenever NOTEPAD_SETTINGS changes so existing profiles re-apply the new
// baseline exactly once. Per-profile globalState makes this run once *per profile*.
const SETUP_VERSION = 12;
const SETUP_KEY = "notepad.setupVersion";

/**
 * The distraction-free "notepad look". Applied automatically on first activation
 * so installing the extension into any (new) profile is all the setup required —
 * no settings.json editing, no CLI. Written at Global scope, which for an active
 * profile means that profile's own settings.
 */
const NOTEPAD_SETTINGS: Record<string, unknown> = {
    "files.defaultLanguage": "plaintext",
    "files.autoSave": "afterDelay",
    "files.autoSaveDelay": 500,

    // Typography — calm, airy, readable for long-form writing.
    "editor.fontFamily": "'JetBrains Mono', 'Cascadia Code', 'Segoe UI', Consolas, monospace",
    "editor.fontLigatures": true,
    "editor.fontSize": 17,
    "editor.lineHeight": 1.7,
    "editor.letterSpacing": 0.3,
    "editor.wordWrap": "on",
    "editor.padding.top": 18,
    "editor.padding.bottom": 18,

    // Tab = 4 spaces, so pressing Tab indents a line into a (coloured) task.
    "editor.insertSpaces": true,
    "editor.tabSize": 4,

    // Motion — smooth, gentle.
    "editor.cursorBlinking": "smooth",
    "editor.cursorSmoothCaretAnimation": "on",
    "editor.smoothScrolling": true,

    // Strip everything that isn't the words.
    "editor.lineNumbers": "off",
    "editor.minimap.enabled": false,
    "editor.glyphMargin": false,
    "editor.folding": false,
    "editor.codeLens": false,
    "editor.stickyScroll.enabled": false,
    "editor.guides.indentation": false,
    "editor.bracketPairColorization.enabled": false,
    "editor.matchBrackets": "never",
    "editor.occurrencesHighlight": "off",
    "editor.selectionHighlight": false,
    "editor.renderLineHighlight": "none",
    "editor.overviewRulerBorder": false,
    "editor.hideCursorInOverviewRuler": true,
    "editor.scrollbar.vertical": "auto",
    // Pause before hover popups so note-content previews feel deliberate (Obsidian-style).
    "workbench.hover.delay": 1000,
    "breadcrumbs.enabled": false,
    "workbench.statusBar.visible": false,
    "workbench.activityBar.location": "default",

    // Don't interrupt prose with autocomplete popups.
    "[plaintext]": { "editor.quickSuggestions": { "other": false, "comments": false, "strings": false } },
    "[markdown]": { "editor.quickSuggestions": { "other": false, "comments": false, "strings": false } },

    // Theme + icons.
    "workbench.colorTheme": "One Dark Pro Flat",
    "workbench.iconTheme": "material-icon-theme",
    // Use the MJML icon for .txt notes (Material's default .txt icon otherwise).
    "material-icon-theme.files.associations": {
        "*.txt": "mjml"
    },
    "window.zoomLevel": 0.5,

    // Brighter sidebar/list text so note titles are easy to read.
    "workbench.colorCustomizations": {
        "sideBar.foreground": "#e8eaed",
        "list.foreground": "#e8eaed",
        "list.hoverForeground": "#ffffff",
        "list.focusForeground": "#ffffff",
        "list.activeSelectionForeground": "#ffffff",
        "list.inactiveSelectionForeground": "#ffffff",
        "list.hoverBackground": "#2a2f3a"
    }
};

// Companion extensions the notepad look expects. Best-effort installed so a single
// extension install is all the setup required — NOT declared as
// extensionDependencies, which would make this extension fail to install on
// machines without marketplace access and break the offline-first design.
const COMPANION_IDS = [
    "zhuangtongfa.material-theme",          // One Dark Pro (provides "One Dark Pro Flat")
    "pkief.material-icon-theme",            // Material Icon Theme (file icons)
    "streetsidesoftware.code-spell-checker" // Code Spell Checker (prose typos)
];

async function ensureCompanions(): Promise<void> {
    for (const id of COMPANION_IDS) {
        try {
            if (vscode.extensions.getExtension(id)) {
                continue; // already installed
            }
            await vscode.commands.executeCommand("workbench.extensions.installExtension", id);
        } catch {
            /* offline / marketplace unavailable — carry on without this one */
        }
    }
}

/** Write the notepad look into the current profile's settings. */
export async function applyNotepadLook(): Promise<void> {
    await ensureCompanions();
    const config = vscode.workspace.getConfiguration();
    for (const [key, value] of Object.entries(NOTEPAD_SETTINGS)) {
        await config.update(key, value, vscode.ConfigurationTarget.Global);
    }
}

/**
 * Apply the look once per profile (idempotent, guarded by SETUP_VERSION).
 *
 * The apply is confirmed with a one-time modal before anything is written or any
 * companion is installed. `globalState` is per-profile, so this asks exactly once
 * in each profile — and, crucially, means an accidental install into your Default
 * / dev profile can NEVER silently change its settings or install extensions: you
 * just click "Not now" and that profile is left completely untouched. Installing
 * into the dedicated Notepad profile is a single confirming click.
 */
export async function runFirstTimeSetup(context: vscode.ExtensionContext): Promise<void> {
    const applied = context.globalState.get<number>(SETUP_KEY) ?? 0;
    if (applied >= SETUP_VERSION) {
        return;
    }

    const choice = await vscode.window.showInformationMessage(
        "Apply the distraction-free Notepad look to this profile?",
        {
            modal: true,
            detail:
                "This changes editor settings and installs the theme, file-icon and spell-check " +
                "extensions — in THIS profile only. Choose this only in a dedicated Notepad " +
                "profile; pick \u201CNot now\u201D if this is your normal dev profile. You can run " +
                "it later with \u201CNotepad: Apply Notepad Look\u201D."
        },
        "Apply"
    );

    // Record the decision either way so we never nag again in this profile.
    await context.globalState.update(SETUP_KEY, SETUP_VERSION);

    if (choice !== "Apply") {
        return;
    }

    await applyNotepadLook();
    vscode.window.setStatusBarMessage("$(book) Notepad look applied", 3000);
}
