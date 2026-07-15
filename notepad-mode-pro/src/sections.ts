import * as vscode from "vscode";
import { FileManager } from "./fileManager";
import { isDividerLine, dividerTitle } from "./format";

/**
 * Turns titled dividers ("===== TITLE =====") into first-class navigation:
 *
 *  - a DocumentSymbolProvider surfaces them in the Outline view, the breadcrumb
 *    bar, and native Go-to-Symbol (`Ctrl+Shift+O`); and
 *  - `notepad.goToSection` (`Alt+O`) opens a quick-pick of section titles and
 *    jumps to the chosen one.
 *
 * Both are scoped to note files only, so ordinary plaintext elsewhere is untouched.
 */
export function registerSections(context: vscode.ExtensionContext, files: FileManager): void {
    context.subscriptions.push(
        vscode.languages.registerDocumentSymbolProvider(
            { language: "plaintext" },
            new SectionSymbols(files)
        ),
        vscode.commands.registerCommand("notepad.goToSection", () => goToSection(files))
    );
}

interface Section {
    title: string;
    line: number;
}

/** Collect every titled divider in a document as (title, line). */
function sections(doc: vscode.TextDocument): Section[] {
    const found: Section[] = [];
    for (let i = 0; i < doc.lineCount; i++) {
        const title = dividerTitle(doc.lineAt(i).text);
        if (title) {
            found.push({ title, line: i });
        }
    }
    return found;
}

class SectionSymbols implements vscode.DocumentSymbolProvider {
    constructor(private readonly files: FileManager) {}

    provideDocumentSymbols(doc: vscode.TextDocument): vscode.DocumentSymbol[] {
        if (!this.files.isNote(doc.uri)) {
            return [];
        }
        // Section boundaries are ANY divider (plain or titled); we only name the
        // titled ones, so each titled section spans until the next divider.
        const dividers: number[] = [];
        for (let i = 0; i < doc.lineCount; i++) {
            if (isDividerLine(doc.lineAt(i).text)) {
                dividers.push(i);
            }
        }
        const symbols: vscode.DocumentSymbol[] = [];
        for (let d = 0; d < dividers.length; d++) {
            const line = dividers[d];
            const title = dividerTitle(doc.lineAt(line).text);
            if (!title) {
                continue;
            }
            const endLine = d + 1 < dividers.length ? dividers[d + 1] - 1 : doc.lineCount - 1;
            const full = new vscode.Range(line, 0, Math.max(endLine, line), lineEnd(doc, endLine));
            const selection = doc.lineAt(line).range;
            symbols.push(
                new vscode.DocumentSymbol(title, "", vscode.SymbolKind.String, full, selection)
            );
        }
        return symbols;
    }
}

function lineEnd(doc: vscode.TextDocument, line: number): number {
    const safe = Math.min(Math.max(line, 0), doc.lineCount - 1);
    return doc.lineAt(safe).text.length;
}

async function goToSection(files: FileManager): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor || !files.isNote(editor.document.uri)) {
        return;
    }
    const found = sections(editor.document);
    if (found.length === 0) {
        vscode.window.showInformationMessage(
            "No section titles yet — put the cursor on a line of text and press Alt+= to make one."
        );
        return;
    }

    const items = found.map((s) => ({
        label: s.title,
        description: `line ${s.line + 1}`,
        line: s.line
    }));
    const picked = await vscode.window.showQuickPick(items, {
        placeHolder: "Jump to section"
    });
    if (!picked) {
        return;
    }
    const pos = new vscode.Position(picked.line, 0);
    editor.selection = new vscode.Selection(pos, pos);
    editor.revealRange(
        new vscode.Range(pos, pos),
        vscode.TextEditorRevealType.InCenterIfOutsideViewport
    );
}
