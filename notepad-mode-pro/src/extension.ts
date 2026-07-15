import * as vscode from "vscode";
import { FileManager } from "./fileManager";
import { NotesProvider, NoteEntry, Pins } from "./notesProvider";
import { FocusMode } from "./focusMode";
import { TodoFeature } from "./todo";
import { searchEverywhere } from "./search";
import { runFirstTimeSetup, applyNotepadLook } from "./setup";
import { registerFormatting, titleLine } from "./format";
import { registerPaste } from "./paste";
import { registerSections } from "./sections";

// Debounce timers: content-save (fast) and untitled->name rename (slower).
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
const renameTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function activate(context: vscode.ExtensionContext) {
    const files = new FileManager();
    const pins = new Pins(context.globalState);
    const notes = new NotesProvider(files, pins);
    const focus = new FocusMode(context);
    const todo = new TodoFeature(files);

    const treeView = vscode.window.createTreeView("notepadNotesView", {
        treeDataProvider: notes,
        showCollapseAll: false
    });

    void focus.syncContext();
    void runFirstTimeSetup(context);
    registerFormatting(context);
    registerPaste(context);
    registerSections(context, files);

    if (vscode.workspace.getConfiguration("notepad").get<boolean>("openNotesOnStartup") ?? true) {
        void vscode.commands.executeCommand("notepadNotesView.focus");
    }

    // Live count badge on the Notes view.
    const updateBadge = async () => {
        try {
            const items = await notes.getChildren();
            treeView.badge = items.length
                ? { value: items.length, tooltip: `${items.length} note${items.length === 1 ? "" : "s"}` }
                : undefined;
        } catch {
            /* ignore */
        }
    };
    const onTree = notes.onDidChangeTreeData(() => void updateBadge());
    void updateBadge();

    // ---- Commands ---------------------------------------------------------

    let creating = false;
    const newNote = vscode.commands.registerCommand("notepad.newNote", async () => {
        if (creating) {
            return;
        }
        creating = true;
        try {
            const fileUri = await files.createUntitledNote();
            const doc = await vscode.workspace.openTextDocument(fileUri);
            await vscode.window.showTextDocument(doc);
            notes.refresh();
        } catch (err) {
            vscode.window.showErrorMessage(`Notepad: could not create note - ${message(err)}`);
        } finally {
            creating = false;
        }
    });

    const toggleFocus = vscode.commands.registerCommand("notepad.focusMode.toggle", () => focus.toggle());

    const refreshList = vscode.commands.registerCommand("notepad.refreshList", () => notes.refresh());

    const searchNotes = vscode.commands.registerCommand("notepad.searchEverywhere", () =>
        searchEverywhere(files)
    );

    const togglePin = async (item?: NoteEntry) => {
        const uri = item?.uri ?? vscode.window.activeTextEditor?.document.uri;
        if (!uri || !files.isNote(uri)) {
            return;
        }
        await pins.toggle(uri);
        notes.refresh();
    };
    const pinNote = vscode.commands.registerCommand("notepad.pinNote", togglePin);
    const unpinNote = vscode.commands.registerCommand("notepad.unpinNote", togglePin);

    const openFolder = vscode.commands.registerCommand("notepad.openNotesFolder", async () => {
        const folder = await files.ensureNotesFolder();
        await vscode.commands.executeCommand("revealFileInOS", folder);
    });

    const applyLook = vscode.commands.registerCommand("notepad.applyLook", async () => {
        await applyNotepadLook();
        vscode.window.showInformationMessage("Notepad: distraction-free look applied to this profile.");
    });

    const deleteNote = vscode.commands.registerCommand("notepad.deleteNote", async (item?: NoteEntry) => {
        const uri = item?.uri ?? vscode.window.activeTextEditor?.document.uri;
        if (!uri || !files.isNote(uri)) {
            return;
        }
        try {
            await files.moveToTrash(uri);
            notes.refresh();
            vscode.window.setStatusBarMessage("$(trash) Note moved to Recycle Bin", 2500);
        } catch (err) {
            vscode.window.showErrorMessage(`Notepad: could not delete note - ${message(err)}`);
        }
    });

    const renameNote = vscode.commands.registerCommand("notepad.renameNote", async (item?: NoteEntry) => {
        const uri = item?.uri ?? vscode.window.activeTextEditor?.document.uri;
        if (!uri || !files.isNote(uri)) {
            return;
        }
        const current = (uri.path.split("/").pop() ?? "").replace(/\.(txt|md)$/i, "");
        const input = await vscode.window.showInputBox({
            prompt: "Rename note",
            value: current,
            validateInput: (v) => (v.trim() ? undefined : "Name cannot be empty")
        });
        if (!input) {
            return;
        }
        try {
            const target = await files.noteUriFor(input);
            if (target.toString() !== uri.toString()) {
                const edit = new vscode.WorkspaceEdit();
                edit.renameFile(uri, target, { overwrite: false });
                await vscode.workspace.applyEdit(edit);
                notes.refresh();
            }
        } catch (err) {
            vscode.window.showErrorMessage(`Notepad: could not rename note - ${message(err)}`);
        }
    });

    // ---- Document events --------------------------------------------------

    const onChange = vscode.workspace.onDidChangeTextDocument((event) => {
        const doc = event.document;
        if (!files.isNote(doc.uri)) {
            return;
        }
        // Content saves quickly; naming waits.
        scheduleSave(doc, notes);

        if (files.isUntitledName(basename(doc.uri))) {
            // Name the note only after typing settles. Every keystroke resets
            // the timer (see scheduleRename), so we never grab a half-typed
            // first line or rename the moment you press Enter — the rename
            // fires once you've paused for `notepad.renameDelay` ms.
            scheduleRename(doc, files, notes);
        }
    });

    const onClose = vscode.workspace.onDidCloseTextDocument(async (doc) => {
        clearTimer(saveTimers, doc.uri);
        clearTimer(renameTimers, doc.uri);
        if (!files.isNote(doc.uri) || !files.isUntitledName(basename(doc.uri))) {
            return;
        }
        // On close, finalize an untitled note: delete if empty, else name it.
        try {
            const text = (await files.readText(doc.uri)).trim();
            if (!text) {
                await files.hardDelete(doc.uri);
                notes.refresh();
                return;
            }
            const first = titleLine(text).replace(/^#+\s*/, "").trim();
            if (first) {
                const target = await files.noteUriFor(first);
                if (target.toString() !== doc.uri.toString()) {
                    await files.rename(doc.uri, target);
                    notes.refresh();
                }
            }
        } catch {
            /* already gone / raced */
        }
    });

    // ---- Reactions to configuration changes ------------------------------

    const onConfig = vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration("notepad.saveFolder")) {
            notes.reconfigure();
        }
        if (e.affectsConfiguration("notepad.noteIcon")) {
            notes.refresh();
        }
    });

    context.subscriptions.push(
        treeView,
        notes,
        todo,
        onTree,
        newNote,
        toggleFocus,
        refreshList,
        searchNotes,
        pinNote,
        unpinNote,
        openFolder,
        applyLook,
        deleteNote,
        renameNote,
        onChange,
        onClose,
        onConfig
    );
}

export function deactivate() {
    for (const t of saveTimers.values()) {
        clearTimeout(t);
    }
    for (const t of renameTimers.values()) {
        clearTimeout(t);
    }
    saveTimers.clear();
    renameTimers.clear();
}

function basename(uri: vscode.Uri): string {
    return uri.path.split("/").pop() ?? "";
}

/**
 * The note's title line, with a leading Markdown heading marker removed. Skips
 * blank lines and divider rulers so an `Alt+=` ruler at the top of a note never
 * becomes the filename.
 */
function firstLineName(doc: vscode.TextDocument): string {
    return titleLine(doc.getText()).replace(/^#+\s*/, "");
}

function clearTimer(map: Map<string, ReturnType<typeof setTimeout>>, uri: vscode.Uri): void {
    const key = uri.toString();
    const t = map.get(key);
    if (t) {
        clearTimeout(t);
        map.delete(key);
    }
}

function scheduleSave(doc: vscode.TextDocument, notes: NotesProvider): void {
    const key = doc.uri.toString();
    const delay = vscode.workspace.getConfiguration("notepad").get<number>("autosaveDelay") ?? 500;
    clearTimeout(saveTimers.get(key));
    saveTimers.set(
        key,
        setTimeout(async () => {
            saveTimers.delete(key);
            if (!doc.isClosed && doc.isDirty) {
                try {
                    await doc.save();
                    notes.refresh();
                } catch {
                    /* retry on next edit */
                }
            }
        }, delay)
    );
}

function scheduleRename(doc: vscode.TextDocument, files: FileManager, notes: NotesProvider): void {
    const key = doc.uri.toString();
    const delay = vscode.workspace.getConfiguration("notepad").get<number>("renameDelay") ?? 2000;
    clearTimeout(renameTimers.get(key));
    renameTimers.set(
        key,
        setTimeout(() => {
            renameTimers.delete(key);
            void promote(doc, files, notes);
        }, delay)
    );
}

/** Rename an untitled note to match its (settled) first line. */
async function promote(doc: vscode.TextDocument, files: FileManager, notes: NotesProvider): Promise<void> {
    if (doc.isClosed || !files.isNote(doc.uri) || !files.isUntitledName(basename(doc.uri))) {
        return;
    }
    const name = firstLineName(doc);
    if (!name) {
        return;
    }
    try {
        if (doc.isDirty) {
            await doc.save();
        }
        const target = await files.noteUriFor(name);
        if (target.toString() !== doc.uri.toString()) {
            const edit = new vscode.WorkspaceEdit();
            edit.renameFile(doc.uri, target, { overwrite: false });
            await vscode.workspace.applyEdit(edit);
        }
        notes.refresh();
    } catch {
        /* rename raced or failed; the next edit reschedules */
    }
}

function message(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}
