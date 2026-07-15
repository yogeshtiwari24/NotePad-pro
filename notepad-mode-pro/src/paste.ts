import * as vscode from "vscode";

/**
 * "Paste Clean" — paste a Markdown answer (from Claude, Cursor, ChatGPT, …) into a
 * plain-text note without the mess. It reads the clipboard, tidies the Markdown,
 * and inserts the result:
 *
 *  - inline markers are unwrapped: **bold**, *italic*, `code`, ~~strike~~ → plain
 *    text; [label](url) → "label (url)";
 *  - heading (`##`) and blockquote (`>`) markers are dropped, text kept;
 *  - code-fence lines (``` / ~~~) are removed but their contents are preserved
 *    verbatim (no inline stripping inside code);
 *  - Markdown tables are re-aligned into even monospace columns, so a ragged
 *    `| a | bb | ccc |` becomes a clean grid.
 *
 * Bound to Ctrl+Shift+V (Cmd+Shift+V) in a note; also on the palette as
 * "Notepad: Paste Clean".
 */
export function registerPaste(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
        vscode.commands.registerCommand("notepad.pasteClean", pasteClean)
    );
}

async function pasteClean(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        return;
    }
    const raw = await vscode.env.clipboard.readText();
    if (!raw) {
        return;
    }
    const cleaned = tidyMarkdown(raw);

    await editor.edit((builder) => {
        for (const sel of editor.selections) {
            builder.replace(sel, cleaned);
        }
    });
}

/** Convert a Markdown blob into tidy plain text with aligned tables. */
export function tidyMarkdown(md: string): string {
    const lines = md.replace(/\r\n?/g, "\n").split("\n");
    const out: string[] = [];
    let inFence = false;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        // Code fences: drop the marker line, keep the contents untouched.
        if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
            inFence = !inFence;
            continue;
        }
        if (inFence) {
            out.push(line);
            continue;
        }

        // A table = a row with pipes followed by a separator row.
        if (line.includes("|") && i + 1 < lines.length && isSeparatorRow(splitRow(lines[i + 1]))) {
            const block: string[] = [];
            let j = i;
            while (j < lines.length && lines[j].includes("|") && lines[j].trim() !== "") {
                block.push(lines[j]);
                j++;
            }
            out.push(...formatTable(block));
            i = j - 1;
            continue;
        }

        out.push(stripBlock(line));
    }

    // Collapse 3+ blank lines the stripping may leave behind into a single gap.
    return out.join("\n").replace(/\n{3,}/g, "\n\n");
}

/** Strip heading / blockquote markers and inline emphasis from a normal line. */
function stripBlock(line: string): string {
    let s = line.replace(/^\s*#{1,6}\s+/, ""); // heading marker
    s = s.replace(/^(\s*)>\s?/, "$1"); // blockquote marker
    return stripInline(s);
}

/** Unwrap inline Markdown emphasis / code / links, leaving readable text. */
export function stripInline(s: string): string {
    return s
        .replace(/\*\*([^*]+)\*\*/g, "$1") // bold
        .replace(/\*([^*\n]+)\*/g, "$1") // italic (single *, not "* " bullets)
        .replace(/~~([^~]+)~~/g, "$1") // strikethrough
        .replace(/`([^`]+)`/g, "$1") // inline code
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)"); // links -> label (url)
}

// ---- Tables -------------------------------------------------------------------

/** Split a table row into trimmed cells, ignoring the outer pipes. */
function splitRow(line: string): string[] {
    let s = line.trim();
    if (s.startsWith("|")) {
        s = s.slice(1);
    }
    if (s.endsWith("|")) {
        s = s.slice(0, -1);
    }
    return s.split("|").map((c) => c.trim());
}

/** True if every cell is a Markdown alignment marker like `---`, `:--`, `--:`. */
function isSeparatorRow(cells: string[]): boolean {
    return cells.length > 0 && cells.every((c) => /^:?-{1,}:?$/.test(c));
}

type Align = "l" | "r" | "c";

function alignOf(sep: string): Align {
    const left = sep.startsWith(":");
    const right = sep.endsWith(":");
    if (left && right) {
        return "c";
    }
    return right ? "r" : "l";
}

function pad(text: string, width: number, align: Align): string {
    const gap = width - text.length;
    if (gap <= 0) {
        return text;
    }
    if (align === "r") {
        return " ".repeat(gap) + text;
    }
    if (align === "c") {
        const left = Math.floor(gap / 2);
        return " ".repeat(left) + text + " ".repeat(gap - left);
    }
    return text + " ".repeat(gap);
}

/** Re-align a Markdown table block into even monospace columns. */
function formatTable(block: string[]): string[] {
    const header = splitRow(block[0]).map(stripInline);
    const aligns = splitRow(block[1]).map(alignOf);
    const body = block.slice(2).map((r) => splitRow(r).map(stripInline));

    const cols = Math.max(header.length, ...body.map((r) => r.length), aligns.length);
    const at = (row: string[], c: number) => row[c] ?? "";

    const widths: number[] = [];
    for (let c = 0; c < cols; c++) {
        let w = at(header, c).length;
        for (const row of body) {
            w = Math.max(w, at(row, c).length);
        }
        widths[c] = Math.max(3, w); // 3 keeps the separator dashes sensible
    }

    const align = (c: number): Align => aligns[c] ?? "l";

    const renderRow = (row: string[]) =>
        "| " + Array.from({ length: cols }, (_, c) => pad(at(row, c), widths[c], align(c))).join(" | ") + " |";

    const sepCell = (c: number): string => {
        const w = widths[c];
        switch (align(c)) {
            case "r":
                return "-".repeat(Math.max(1, w - 1)) + ":";
            case "c":
                return ":" + "-".repeat(Math.max(1, w - 2)) + ":";
            default:
                return "-".repeat(w);
        }
    };
    const separator = "| " + Array.from({ length: cols }, (_, c) => sepCell(c)).join(" | ") + " |";

    return [renderRow(header), separator, ...body.map(renderRow)];
}
