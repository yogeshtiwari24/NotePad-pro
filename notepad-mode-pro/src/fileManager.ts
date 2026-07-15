import * as vscode from "vscode";
import { titleLine } from "./format";
import { countTasks } from "./tasks";

// Only used as a fallback when no folder is open. When a folder IS open, that
// folder itself is the notebook and notes are written directly into it.
const FALLBACK_DIR_NAME = "Notes";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Owns everything to do with where notes live and how they are named:
 * folder resolution, filename sanitisation, collision handling, and reads/writes.
 */
export class FileManager {
    /** Resolve the folder notes are stored in (config > workspace > home). */
    getNotesFolder(): vscode.Uri {
        const configured = vscode.workspace
            .getConfiguration("notepad")
            .get<string>("saveFolder");

        if (configured && configured.trim()) {
            return vscode.Uri.file(configured.trim());
        }

        // The opened folder IS the notebook: notes are written directly into it,
        // with no subfolder, so opening a folder never adds clutter to it.
        const workspace = vscode.workspace.workspaceFolders?.[0]?.uri;
        if (workspace) {
            return workspace;
        }

        // No folder open: fall back to a plain "Notes" folder in the home dir.
        const home = process.env.USERPROFILE || process.env.HOME || ".";
        return vscode.Uri.joinPath(vscode.Uri.file(home), FALLBACK_DIR_NAME);
    }

    async ensureNotesFolder(): Promise<vscode.Uri> {
        const folder = this.getNotesFolder();
        await vscode.workspace.fs.createDirectory(folder);
        return folder;
    }

    /** Configured file extension for new notes ("txt" default, or "md"). */
    noteExt(): string {
        const raw = vscode.workspace.getConfiguration("notepad").get<string>("fileExtension");
        return raw === "md" ? "md" : "txt";
    }

    /** True if the given document is a note file living directly in the notes folder. */
    isNote(uri: vscode.Uri): boolean {
        if (uri.scheme !== "file") {
            return false;
        }
        const lower = uri.path.toLowerCase();
        if (!lower.endsWith(".txt") && !lower.endsWith(".md")) {
            return false;
        }
        // Compare the *parent directory* exactly (flat notebook), so a sibling
        // folder sharing a name prefix — e.g. "Notes2" vs "Notes" — is never
        // mistaken for the notebook (the old startsWith check had this bug).
        const slash = uri.path.lastIndexOf("/");
        const parent = uri.with({ path: slash > 0 ? uri.path.slice(0, slash) : "/" });
        return normDir(parent.fsPath) === normDir(this.getNotesFolder().fsPath);
    }

    /** List the note files (`.txt`/`.md`) directly in the notes folder. */
    async listNotes(): Promise<vscode.Uri[]> {
        const folder = this.getNotesFolder();
        let dir: [string, vscode.FileType][];
        try {
            dir = await vscode.workspace.fs.readDirectory(folder);
        } catch {
            return [];
        }
        return dir
            .filter(([name, type]) => {
                if (type !== vscode.FileType.File) {
                    return false;
                }
                const l = name.toLowerCase();
                return l.endsWith(".md") || l.endsWith(".txt");
            })
            .map(([name]) => vscode.Uri.joinPath(folder, name));
    }

    /**
     * Build a safe base filename from the first line of a note.
     * Removes reserved characters, collapses spaces to dashes, caps length.
     */
    sanitize(firstLine: string): string {
        const withoutReserved = firstLine.replace(/[\/\\?%*:|"<>]/g, "");
        const noControls = Array.from(withoutReserved)
            .filter((ch) => ch.charCodeAt(0) > 31)
            .join("");
        let cleaned = noControls
            .trim()
            .replace(/\s+/g, "-")
            .replace(/-+/g, "-")
            .replace(/^-+|-+$/g, "");
        cleaned = cleaned.slice(0, 50).replace(/-+$/g, "");
        // Windows: a filename may not end with a dot or a space.
        cleaned = cleaned.replace(/[ .]+$/g, "");
        // Windows: these device names are reserved and cannot be filenames.
        if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(cleaned)) {
            cleaned = `_${cleaned}`;
        }
        return cleaned || "untitled-note";
    }

    /**
     * Create an empty `untitled-N.txt` file (lowest free N) in the notes folder
     * and return its Uri. This is a real file on disk from the moment a note is
     * created, so it shows up in the Explorer immediately (Notepad style).
     */
    async createUntitledNote(): Promise<vscode.Uri> {
        const folder = await this.ensureNotesFolder();
        const ext = this.noteExt();
        let n = 1;
        let target = vscode.Uri.joinPath(folder, `untitled-${n}.${ext}`);
        while (await this.exists(target)) {
            n += 1;
            target = vscode.Uri.joinPath(folder, `untitled-${n}.${ext}`);
        }
        await this.write(target, "");
        return target;
    }

    /** True if a filename is one of our auto-generated `untitled-N` names. */
    isUntitledName(name: string): boolean {
        return /^untitled-\d+\.(md|txt)$/i.test(name);
    }

    /**
     * Compute a unique target Uri for a note named after its first line.
     * On collision, appends a compact timestamp rather than overwriting.
     */
    async noteUriFor(firstLine: string): Promise<vscode.Uri> {
        const folder = await this.ensureNotesFolder();
        const base = this.sanitize(firstLine);
        const ext = this.noteExt();

        let target = vscode.Uri.joinPath(folder, `${base}.${ext}`);
        if (await this.exists(target)) {
            target = vscode.Uri.joinPath(folder, `${base}-${timestamp()}.${ext}`);
        }
        return target;
    }

    async write(uri: vscode.Uri, content: string): Promise<void> {
        await vscode.workspace.fs.writeFile(uri, encoder.encode(content));
    }

    async readText(uri: vscode.Uri): Promise<string> {
        const bytes = await vscode.workspace.fs.readFile(uri);
        return decoder.decode(bytes);
    }

    /** Rename a note file on disk (used when finalizing a closed untitled note). */
    async rename(from: vscode.Uri, to: vscode.Uri): Promise<void> {
        await vscode.workspace.fs.rename(from, to, { overwrite: false });
    }

    /** Move a note to the OS Recycle Bin (recoverable). */
    async moveToTrash(uri: vscode.Uri): Promise<void> {
        await vscode.workspace.fs.delete(uri, { useTrash: true });
    }

    /** Permanently remove a note (used only for empty untitled cleanup). */
    async hardDelete(uri: vscode.Uri): Promise<void> {
        await vscode.workspace.fs.delete(uri, { useTrash: false });
    }

    async readFirstLine(uri: vscode.Uri): Promise<string> {
        try {
            const bytes = await vscode.workspace.fs.readFile(uri);
            const text = decoder.decode(bytes);
            // First real line — skip blank lines and divider rulers so a note that
            // opens with an `Alt+=` rule previews by its actual title, not `====`.
            // Drop a leading Markdown heading marker so the preview reads cleanly.
            return titleLine(text).replace(/^#+\s*/, "");
        } catch {
            return "";
        }
    }

    /** Read a note's sidebar metadata in one pass: preview title + task counts. */
    async readMeta(uri: vscode.Uri): Promise<{ preview: string; open: number; total: number }> {
        try {
            const bytes = await vscode.workspace.fs.readFile(uri);
            const text = decoder.decode(bytes);
            const preview = titleLine(text).replace(/^#+\s*/, "");
            const { open, total } = countTasks(text);
            return { preview, open, total };
        } catch {
            return { preview: "", open: 0, total: 0 };
        }
    }

    async exists(uri: vscode.Uri): Promise<boolean> {
        try {
            await vscode.workspace.fs.stat(uri);
            return true;
        } catch {
            return false;
        }
    }
}

/** Normalise a directory path for comparison: strip trailing separators, lowercase. */
function normDir(p: string): string {
    return p.replace(/[\\/]+$/, "").toLowerCase();
}

/** Compact, filename-safe timestamp: YYYYMMDD-HHMMSS. */
function timestamp(): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, "0");
    return (
        `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}` +
        `-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
    );
}
