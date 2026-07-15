import * as vscode from "vscode";
import { FileManager } from "./fileManager";
import { CHECKBOX_RE } from "./tasks";

// A plain "task" is simply an indented line: 4+ spaces or a tab, followed by
// content. No checkbox, no syntax — press Tab, type, and the line reads as a
// coloured task. Un-indent and it's ordinary note text again.
const TASK_RE = /^(?: {3,}|\t+)\S/;

/**
 * Frictionless tasks for notes, in two flavours that live side by side:
 *
 *  - an INDENTED line is highlighted amber (zero syntax), and
 *  - a CHECKBOX line (`[ ]` / `[x]`, optionally after a "-" bullet) renders as a
 *    real to-do: the open box is blue, a done box is green, and a completed task's
 *    text is struck through and dimmed. Toggle with `Alt+X` (or the palette).
 *
 * Live as you type; only ever touches note files.
 */
export class TodoFeature implements vscode.Disposable {
    private readonly taskDeco: vscode.TextEditorDecorationType;
    private readonly boxOpenDeco: vscode.TextEditorDecorationType;
    private readonly boxDoneDeco: vscode.TextEditorDecorationType;
    private readonly doneTextDeco: vscode.TextEditorDecorationType;
    private readonly disposables: vscode.Disposable[] = [];
    private debounce: ReturnType<typeof setTimeout> | undefined;

    constructor(private readonly files: FileManager) {
        this.taskDeco = vscode.window.createTextEditorDecorationType({
            fontWeight: "bold",
            light: { color: "#b45309" }, // amber-700
            dark: { color: "#e5c07b" } // One Dark Pro yellow
        });
        this.boxOpenDeco = vscode.window.createTextEditorDecorationType({
            fontWeight: "bold",
            color: "#82aaff" // blue — an open box invites a click
        });
        this.boxDoneDeco = vscode.window.createTextEditorDecorationType({
            fontWeight: "bold",
            color: "#9ece6a" // green — done
        });
        this.doneTextDeco = vscode.window.createTextEditorDecorationType({
            textDecoration: "line-through",
            color: "#6b7280", // muted — completed work recedes
            opacity: "0.7"
        });

        this.disposables.push(
            this.taskDeco,
            this.boxOpenDeco,
            this.boxDoneDeco,
            this.doneTextDeco,
            vscode.commands.registerCommand("notepad.toggleTask", () => this.toggleTask()),
            vscode.window.onDidChangeActiveTextEditor((e) => this.decorate(e)),
            vscode.window.onDidChangeVisibleTextEditors((eds) => eds.forEach((e) => this.decorate(e))),
            vscode.workspace.onDidChangeTextDocument((ev) => {
                const ed = vscode.window.activeTextEditor;
                if (ed && ev.document === ed.document) {
                    this.schedule(ed);
                }
            })
        );

        vscode.window.visibleTextEditors.forEach((e) => this.decorate(e));
    }

    private schedule(ed: vscode.TextEditor): void {
        clearTimeout(this.debounce);
        this.debounce = setTimeout(() => this.decorate(ed), 120);
    }

    private decorate(ed: vscode.TextEditor | undefined): void {
        if (!ed) {
            return;
        }
        // Only decorate notes, never the user's other files.
        if (!this.files.isNote(ed.document.uri)) {
            ed.setDecorations(this.taskDeco, []);
            ed.setDecorations(this.boxOpenDeco, []);
            ed.setDecorations(this.boxDoneDeco, []);
            ed.setDecorations(this.doneTextDeco, []);
            return;
        }
        const doc = ed.document;
        const tasks: vscode.Range[] = [];
        const openBoxes: vscode.Range[] = [];
        const doneBoxes: vscode.Range[] = [];
        const doneText: vscode.Range[] = [];
        const max = Math.min(doc.lineCount, 5000); // notes are small; cap for safety
        let inFence = false;
        for (let i = 0; i < max; i++) {
            const text = doc.lineAt(i).text;
            // Don't colour indented lines inside fenced code blocks (```/~~~) —
            // pasted code is indented but isn't a task.
            const fence = text.trim();
            if (fence.startsWith("```") || fence.startsWith("~~~")) {
                inFence = !inFence;
                continue;
            }
            if (inFence) {
                continue;
            }

            const box = CHECKBOX_RE.exec(text);
            if (box) {
                const boxStart = box[1].length;
                const boxEnd = boxStart + 3; // "[ ]" is 3 chars
                const textStart = boxEnd + box[3].length;
                const done = box[2] !== " ";
                (done ? doneBoxes : openBoxes).push(new vscode.Range(i, boxStart, i, boxEnd));
                if (done) {
                    doneText.push(new vscode.Range(i, textStart, i, text.length));
                }
                continue; // a checkbox line is a task in its own right, not an amber one
            }

            if (TASK_RE.test(text)) {
                const start = text.search(/\S/); // colour the text, not the indent
                tasks.push(new vscode.Range(i, start, i, text.length));
            }
        }
        ed.setDecorations(this.taskDeco, tasks);
        ed.setDecorations(this.boxOpenDeco, openBoxes);
        ed.setDecorations(this.boxDoneDeco, doneBoxes);
        ed.setDecorations(this.doneTextDeco, doneText);
    }

    /**
     * Toggle a checkbox on each selected line: an open box becomes done and back;
     * a line without a box gains one (after any indent / bullet); a blank line
     * becomes a fresh open task.
     */
    private async toggleTask(): Promise<void> {
        const ed = vscode.window.activeTextEditor;
        if (!ed) {
            return;
        }
        const doc = ed.document;
        const seen = new Set<number>();
        await ed.edit((builder) => {
            for (const sel of ed.selections) {
                const ln = sel.active.line;
                if (seen.has(ln)) {
                    continue;
                }
                seen.add(ln);
                const line = doc.lineAt(ln);
                const text = line.text;
                const box = CHECKBOX_RE.exec(text);
                if (box) {
                    const next = box[2] === " " ? "x" : " ";
                    builder.replace(line.range, `${box[1]}[${next}]${box[3]}${box[4]}`);
                } else if (text.trim() === "") {
                    builder.replace(line.range, "[ ] ");
                } else {
                    const lead = /^(\s*(?:[-*]\s+)?)/.exec(text)?.[1] ?? "";
                    builder.replace(line.range, `${lead}[ ] ${text.slice(lead.length)}`);
                }
            }
        });
    }

    dispose(): void {
        clearTimeout(this.debounce);
        for (const d of this.disposables) {
            d.dispose();
        }
    }
}
