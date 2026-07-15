import * as vscode from "vscode";
import { FileManager } from "./fileManager";

export interface NoteEntry {
    uri: vscode.Uri;
    preview: string;
    mtime: number;
    open: number;
    total: number;
}

const PINS_KEY = "notepad.pinnedNotes";

/** Persisted set of pinned note paths (survives reloads via globalState). */
export class Pins {
    private readonly set: Set<string>;

    constructor(private readonly state: vscode.Memento) {
        this.set = new Set(state.get<string[]>(PINS_KEY, []).map((p) => p.toLowerCase()));
    }

    has(uri: vscode.Uri): boolean {
        return this.set.has(uri.fsPath.toLowerCase());
    }

    /** Toggle pinned state for a note and persist. */
    async toggle(uri: vscode.Uri): Promise<void> {
        const key = uri.fsPath.toLowerCase();
        if (this.set.has(key)) {
            this.set.delete(key);
        } else {
            this.set.add(key);
        }
        await this.state.update(PINS_KEY, [...this.set]);
    }
}

/**
 * Flat, last-edited-first list of notes for the sidebar. Backed by a cached
 * scan of the notes folder and refreshed from a FileSystemWatcher (no polling).
 */
export class NotesProvider implements vscode.TreeDataProvider<NoteEntry>, vscode.Disposable {
    private readonly _onDidChange = new vscode.EventEmitter<void>();
    readonly onDidChangeTreeData = this._onDidChange.event;

    private cache: NoteEntry[] | undefined;
    private watcher: vscode.FileSystemWatcher | undefined;

    constructor(private readonly files: FileManager, private readonly pins: Pins) {
        this.setupWatcher();
    }

    private setupWatcher(): void {
        this.watcher?.dispose();
        const folder = this.files.getNotesFolder();
        const pattern = new vscode.RelativePattern(folder, "*.{md,txt}");
        this.watcher = vscode.workspace.createFileSystemWatcher(pattern);
        this.watcher.onDidCreate(() => this.refresh());
        this.watcher.onDidDelete(() => this.refresh());
        this.watcher.onDidChange(() => this.refresh());
    }

    /** Rebuild the watcher (folder may have changed) and invalidate the cache. */
    reconfigure(): void {
        this.setupWatcher();
        this.refresh();
    }

    refresh(): void {
        this.cache = undefined;
        this._onDidChange.fire();
    }

    getTreeItem(element: NoteEntry): vscode.TreeItem {
        const item = new vscode.TreeItem(
            element.preview || "Untitled Note",
            vscode.TreeItemCollapsibleState.None
        );
        const pinned = this.pins.has(element.uri);
        const parts: string[] = [];
        if (pinned) {
            parts.push("📌");
        }
        const progress = taskProgress(element);
        if (progress) {
            parts.push(progress);
        }
        const when = relativeTime(element.mtime);
        if (when) {
            parts.push(when);
        }
        item.description = parts.join("  ");
        // Leave tooltip undefined so resolveTreeItem() fires on hover and builds
        // a rich content preview lazily (only reads the file when hovered).
        item.contextValue = pinned ? "notePinned" : "note";
        item.command = {
            command: "vscode.open",
            title: "Open Note",
            arguments: [element.uri]
        };

        // Row icon style is configurable; default is clean (no icon).
        const iconPref = vscode.workspace.getConfiguration("notepad").get<string>("noteIcon") ?? "file";
        if (iconPref === "file") {
            item.resourceUri = element.uri; // themed file-type icon (Material)
        } else if (iconPref === "dot") {
            item.iconPath = new vscode.ThemeIcon("circle-filled");
        } else if (iconPref === "pencil") {
            item.iconPath = new vscode.ThemeIcon("pencil");
        }
        // "none": leave icon unset -> clean, text-only rows.
        return item;
    }

    /**
     * Called by VS Code when a note row is hovered. Reads the note's content and
     * shows it as a Markdown hover preview (Obsidian-style). Runs lazily per hover
     * so we never read every note up front.
     */
    async resolveTreeItem(
        item: vscode.TreeItem,
        element: NoteEntry,
        _token: vscode.CancellationToken
    ): Promise<vscode.TreeItem> {
        const md = new vscode.MarkdownString();
        md.supportThemeIcons = true;

        let text = "";
        try {
            text = await this.files.readText(element.uri);
        } catch {
            /* file vanished between listing and hover */
        }

        const body = previewBody(text);
        const isMarkdown = element.uri.path.toLowerCase().endsWith(".md");
        if (isMarkdown) {
            // Render real Markdown (headings, lists, checkboxes) like Obsidian.
            md.appendMarkdown(body);
        } else {
            // Plain text: a code block preserves line breaks and spacing verbatim.
            md.appendCodeblock(body, "text");
        }
        md.appendMarkdown(`\n\n$(clock) ${relativeTime(element.mtime) || "just now"}`);

        item.tooltip = md;
        return item;
    }

    async getChildren(element?: NoteEntry): Promise<NoteEntry[]> {
        if (element) {
            return []; // flat list, no nesting
        }
        if (!this.cache) {
            this.cache = await this.scan();
        }
        return this.cache;
    }

    private async scan(): Promise<NoteEntry[]> {
        const noteFiles = await this.files.listNotes();

        const entries = await Promise.all(
            noteFiles.map(async (uri) => {
                let mtime = 0;
                try {
                    mtime = (await vscode.workspace.fs.stat(uri)).mtime;
                } catch {
                    /* ignore */
                }
                const { preview, open, total } = await this.files.readMeta(uri);
                return { uri, preview, mtime, open, total } as NoteEntry;
            })
        );

        entries.sort((a, b) => b.mtime - a.mtime); // last edited first
        // Stable second pass: pinned notes rise to the top (keeping their
        // last-edited order among themselves).
        entries.sort((a, b) => Number(this.pins.has(b.uri)) - Number(this.pins.has(a.uri)));
        return entries;
    }

    dispose(): void {
        this.watcher?.dispose();
        this._onDidChange.dispose();
    }
}

/** Cap a note's body for the hover preview: first N lines, bounded length.
 *  Generous caps so longer notes fill the popup and it becomes scrollable —
 *  VS Code lets you move the cursor into a hover and scroll it once its content
 *  overflows the max height. */
function previewBody(text: string): string {
    const MAX_LINES = 300;
    const MAX_CHARS = 12000;
    const lines = text.replace(/\r\n/g, "\n").split("\n");
    let truncated = lines.length > MAX_LINES;
    let body = lines.slice(0, MAX_LINES).join("\n");
    if (body.length > MAX_CHARS) {
        body = body.slice(0, MAX_CHARS);
        truncated = true;
    }
    if (!body.trim()) {
        return "(empty note)";
    }
    return truncated ? `${body.replace(/\s+$/, "")}\n…` : body;
}

/** Sidebar task badge: "☐ 2/5" while work remains, "✓ 5" when all are done. */
function taskProgress(entry: NoteEntry): string {
    if (entry.total <= 0) {
        return "";
    }
    return entry.open === 0 ? `✓ ${entry.total}` : `☐ ${entry.open}/${entry.total}`;
}

function relativeTime(mtime: number): string {
    if (!mtime) {
        return "";
    }
    const diff = Date.now() - mtime;
    const sec = Math.round(diff / 1000);
    if (sec < 60) {
        return "just now";
    }
    const min = Math.round(sec / 60);
    if (min < 60) {
        return `${min}m ago`;
    }
    const hr = Math.round(min / 60);
    if (hr < 24) {
        return `${hr}h ago`;
    }
    const day = Math.round(hr / 24);
    if (day < 7) {
        return `${day}d ago`;
    }
    return new Date(mtime).toLocaleDateString();
}
