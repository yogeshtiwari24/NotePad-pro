import * as vscode from "vscode";

const STATE_KEY = "notepad.focusMode.saved";
const ACTIVE_KEY = "notepad.focusMode.active";

/**
 * Focus Mode flips a set of workbench/editor settings to a distraction-free,
 * Notepad-like layout and typography, remembering the previous global values so
 * they can be restored exactly when toggled off (survives window reloads).
 */
export class FocusMode {
    constructor(private readonly context: vscode.ExtensionContext) {}

    isActive(): boolean {
        return this.context.globalState.get<boolean>(ACTIVE_KEY, false);
    }

    async toggle(): Promise<void> {
        if (this.isActive()) {
            await this.disable();
        } else {
            await this.enable();
        }
    }

    private desiredSettings(): Record<string, unknown> {
        const cfg = vscode.workspace.getConfiguration("notepad");
        return {
            "workbench.activityBar.location": "hidden",
            "workbench.statusBar.visible": false,
            "editor.minimap.enabled": false,
            "breadcrumbs.enabled": false,
            "editor.lineNumbers": "off",
            "editor.wordWrap": "on",
            "editor.folding": false,
            "editor.glyphMargin": false,
            "editor.renderLineHighlight": "none",
            "editor.fontFamily": cfg.get<string>("focus.fontFamily"),
            "editor.fontSize": cfg.get<number>("focus.fontSize"),
            "editor.lineHeight": cfg.get<number>("focus.lineHeight")
        };
    }

    private async enable(): Promise<void> {
        const config = vscode.workspace.getConfiguration();
        const desired = this.desiredSettings();

        // Snapshot current global values so we can restore precisely.
        const saved: Record<string, unknown> = {};
        for (const key of Object.keys(desired)) {
            saved[key] = config.inspect(key)?.globalValue;
        }
        await this.context.globalState.update(STATE_KEY, saved);

        for (const [key, value] of Object.entries(desired)) {
            await config.update(key, value, vscode.ConfigurationTarget.Global);
        }

        await this.context.globalState.update(ACTIVE_KEY, true);
        await vscode.commands.executeCommand("setContext", "notepad.focusMode", true);

        // Close the bottom panel/terminal and surface the notes list.
        await safeCommand("workbench.action.closePanel");
        await safeCommand("notepadNotesView.focus");

        vscode.window.setStatusBarMessage("$(screen-full) Notepad Focus Mode on", 2000);
    }

    private async disable(): Promise<void> {
        const config = vscode.workspace.getConfiguration();
        const saved = this.context.globalState.get<Record<string, unknown>>(STATE_KEY, {});
        const keys = Object.keys(this.desiredSettings());

        for (const key of keys) {
            // Restore prior value, or clear the override if there was none.
            await config.update(key, saved[key], vscode.ConfigurationTarget.Global);
        }

        await this.context.globalState.update(ACTIVE_KEY, false);
        await vscode.commands.executeCommand("setContext", "notepad.focusMode", false);
        vscode.window.setStatusBarMessage("$(screen-normal) Notepad Focus Mode off", 2000);
    }

    /** Ensure the context key reflects persisted state on activation. */
    async syncContext(): Promise<void> {
        await vscode.commands.executeCommand("setContext", "notepad.focusMode", this.isActive());
    }
}

async function safeCommand(command: string): Promise<void> {
    try {
        await vscode.commands.executeCommand(command);
    } catch {
        /* command may be unavailable in some layouts; ignore */
    }
}
