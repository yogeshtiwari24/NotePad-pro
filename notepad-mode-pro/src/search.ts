import * as vscode from "vscode";
import { FileManager } from "./fileManager";

// IntelliJ "Search Everywhere" for notes: one palette that matches note titles
// AND their contents, jumping straight to the matching line. Notes are indexed
// once when the palette opens (a personal notebook is small), then filtered
// in memory as you type.

interface Indexed {
    uri: vscode.Uri;
    title: string;
    fileName: string;
    lines: string[];
}

interface Hit extends vscode.QuickPickItem {
    uri: vscode.Uri;
    line: number;
}

const MAX_NOTES = 2000;
const MAX_FILE_BYTES = 512 * 1024;
const MAX_HITS_PER_NOTE = 5;
const MAX_TOTAL_HITS = 300;

export async function searchEverywhere(files: FileManager): Promise<void> {
    const qp = vscode.window.createQuickPick<Hit>();
    qp.placeholder = "Search notes — matches titles and content. Type to find that thing you wrote…";
    qp.matchOnDescription = true;
    qp.busy = true;
    qp.show();

    const index = await buildIndex(files);
    qp.busy = false;
    qp.items = titleItems(index).slice(0, 50);

    qp.onDidChangeValue((value) => {
        const q = value.trim();
        qp.items = q ? results(index, q) : titleItems(index).slice(0, 50);
    });

    qp.onDidAccept(async () => {
        const hit = qp.selectedItems[0];
        qp.hide();
        if (hit) {
            await openAt(hit);
        }
    });

    qp.onDidHide(() => qp.dispose());
}

async function buildIndex(files: FileManager): Promise<Indexed[]> {
    const uris = (await files.listNotes()).slice(0, MAX_NOTES);
    const out: Indexed[] = [];
    await Promise.all(
        uris.map(async (uri) => {
            let text = "";
            try {
                const stat = await vscode.workspace.fs.stat(uri);
                if (stat.size <= MAX_FILE_BYTES) {
                    text = await files.readText(uri);
                }
            } catch {
                /* skip unreadable */
            }
            const lines = text.replace(/\r\n/g, "\n").split("\n");
            const fileName = uri.path.split("/").pop() ?? "";
            const first = (lines.find((l) => l.trim()) ?? "").replace(/^#+\s*/, "").trim();
            out.push({ uri, title: first || fileName, fileName, lines });
        })
    );
    return out;
}

function titleItems(index: Indexed[]): Hit[] {
    return index.map((n) => ({
        label: `$(note) ${n.title}`,
        description: n.fileName,
        uri: n.uri,
        line: 0,
        alwaysShow: true
    }));
}

function results(index: Indexed[], q: string): Hit[] {
    const lower = q.toLowerCase();
    const titleHits: Hit[] = [];
    const contentHits: Hit[] = [];
    let total = 0;

    for (const n of index) {
        const titleMatch =
            n.title.toLowerCase().includes(lower) || n.fileName.toLowerCase().includes(lower);
        if (titleMatch) {
            titleHits.push({
                label: `$(note) ${n.title}`,
                description: n.fileName,
                uri: n.uri,
                line: 0,
                alwaysShow: true
            });
        }

        const titleLine = firstNonEmpty(n.lines);
        let perNote = 0;
        for (let i = 0; i < n.lines.length && perNote < MAX_HITS_PER_NOTE && total < MAX_TOTAL_HITS; i++) {
            const line = n.lines[i];
            if (!line.trim() || !line.toLowerCase().includes(lower)) {
                continue;
            }
            // Skip the title line itself when it already showed as a title hit.
            if (titleMatch && i === titleLine) {
                continue;
            }
            contentHits.push({
                label: `$(search) ${line.trim().slice(0, 120)}`,
                description: `${n.title} : ${i + 1}`,
                uri: n.uri,
                line: i,
                alwaysShow: true
            });
            perNote++;
            total++;
        }
    }
    // Titles first (you usually remember the note), then content hits.
    return [...titleHits, ...contentHits];
}

function firstNonEmpty(lines: string[]): number {
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].trim()) {
            return i;
        }
    }
    return -1;
}

async function openAt(hit: Hit): Promise<void> {
    try {
        const doc = await vscode.workspace.openTextDocument(hit.uri);
        const editor = await vscode.window.showTextDocument(doc);
        if (hit.line > 0) {
            const pos = new vscode.Position(hit.line, 0);
            editor.selection = new vscode.Selection(pos, pos);
            editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
        }
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`Notepad: could not open note - ${msg}`);
    }
}
