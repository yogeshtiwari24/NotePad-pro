import * as vscode from "vscode";

const DEFAULT_WIDTH = 10;
const MAX_WIDTH = 500; // sane cap so a stray config value can't fill a line with megabytes
const TITLE_FLANK = 5; // glyphs written on each side of a titled divider: "===== Title ====="

// Glyphs that can form a ruler — shared by the command, the renderer and the
// title/preview logic.
const DIVIDER_CHARS = "=-_*~#";

// Escape any character-class metacharacters (notably `-`, which would otherwise be
// read as a RANGE — `=-_` spanning 0x3D–0x5F — so dashes wouldn't match while
// unrelated glyphs like `?` and letters wrongly would).
const DIVIDER_CLASS = DIVIDER_CHARS.replace(/[-\]\\^]/g, "\\$&");

// A PLAIN rule is 3+ of a single divider glyph, nothing else (spaces allowed
// around it). The captured char must repeat, so "-" alone or "# heading" don't match.
const PLAIN_RE = new RegExp(`^\\s*([${DIVIDER_CLASS}])\\1{2,}\\s*$`);

// A TITLED rule is a run of glyphs, a title, then a run of glyphs — e.g.
// "===== Meeting notes =====". Groups: 1 = left run (incl. spaces), 2 = title,
// 3 = right run. The title is trimmed of its surrounding spaces by the pattern.
const TITLED_RE = new RegExp(
    `^(\\s*[${DIVIDER_CLASS}]{2,}\\s+)(\\S.*?\\S|\\S)(\\s+[${DIVIDER_CLASS}]{2,}\\s*)$`
);

/** True if a line is a section divider — a plain rule or a titled rule. */
export function isDividerLine(text: string): boolean {
    return PLAIN_RE.test(text) || TITLED_RE.test(text);
}

/** If the line is a titled divider ("===== Title ====="), return its title; else undefined. */
export function dividerTitle(text: string): string | undefined {
    const m = TITLED_RE.exec(text);
    return m ? m[2] : undefined;
}

/**
 * The line a note should be named and previewed by: the first line carrying real
 * text, skipping blank lines and dividers (plain OR titled). Without this a ruler
 * at the top of a note would be taken as the title, renaming the file to a row of
 * `=`. Returns "" if the note is only blanks and dividers. Callers strip any
 * leading Markdown heading marker themselves.
 */
export function titleLine(text: string): string {
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (line !== "" && !isDividerLine(line)) {
            return line;
        }
    }
    return "";
}

// Characters offered in the palette quick-pick (keybindings pass their own char).
const CHOICES: { char: string; label: string; description: string }[] = [
    { char: "=", label: "═".repeat(8), description: "Heavy rule  =" },
    { char: "-", label: "─".repeat(8), description: "Light rule  -" },
    { char: "_", label: "_".repeat(8), description: "Underline  _" },
    { char: "*", label: "*".repeat(8), description: "Stars  *" },
    { char: "#", label: "#".repeat(8), description: "Hashes  #" },
    { char: "~", label: "~".repeat(8), description: "Wavy  ~" }
];

/**
 * Section dividers, in two flavours:
 *
 *  - On an EMPTY line the chord drops a plain rule (`==========`), rendered as a
 *    clean, thin, full-width horizontal line (the raw glyphs are hidden).
 *  - On a line that already holds TEXT the chord turns that text into a titled
 *    divider (`===== Your text =====`), rendered as a bold, tinted heading with an
 *    underline rule — so section titles catch the eye while you scroll.
 *
 * The file always stores plain characters, so a note stays readable and portable
 * in any editor; the styling is purely on-screen decoration.
 */
export function registerFormatting(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
        vscode.commands.registerCommand("notepad.insertDivider", (arg?: unknown) =>
            insertDivider(arg)
        )
    );
    registerDividerDecorations(context);
}

// ---- On-screen rendering ------------------------------------------------------

const RULE_COLOR = "rgba(130, 150, 175, 0.35)"; // muted full-width line
// A cool blue, deliberately distinct from the gold used for tasks (todo.ts) so a
// section title clearly outranks an ordinary task at a glance.
const TITLE_COLOR = "#82aaff";
const TITLE_PILL = "rgba(130, 170, 255, 0.16)"; // soft rounded band behind the title
const GLYPH_DIM = "0.28"; // the `=` flanking a title fade back so the title leads

// A plain rule: hide the raw glyphs and draw a subtle full-width underline, so
// `==========` reads as one clean horizontal line instead of a row of characters.
const plainRuleDecoration = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    opacity: "0",
    borderColor: RULE_COLOR,
    borderStyle: "solid",
    borderWidth: "0 0 1px 0"
});

// The underline rule beneath a titled divider (title text stays visible).
const titledRuleDecoration = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    borderColor: RULE_COLOR,
    borderStyle: "solid",
    borderWidth: "0 0 1px 0"
});

// The title itself — bold, cool-blue, widely tracked, sitting on a soft rounded
// pill so it reads as a section header and stands out during a scroll.
const titleTextDecoration = vscode.window.createTextEditorDecorationType({
    color: TITLE_COLOR,
    fontWeight: "bold",
    letterSpacing: "0.18em",
    backgroundColor: TITLE_PILL,
    borderRadius: "4px"
});

// The glyph runs on either side of a title, faded so the words lead.
const glyphDimDecoration = vscode.window.createTextEditorDecorationType({
    opacity: GLYPH_DIM
});

const ALL_DECORATIONS = [
    plainRuleDecoration,
    titledRuleDecoration,
    titleTextDecoration,
    glyphDimDecoration
];

/** Whether divider rendering is enabled (config, default on). */
function decorateEnabled(): boolean {
    return vscode.workspace.getConfiguration("notepad").get<boolean>("divider.decorate") ?? true;
}

/** Only style prose notes — never code files that happen to contain `----` lines. */
function isProse(doc: vscode.TextDocument): boolean {
    return doc.languageId === "plaintext" || doc.languageId === "markdown";
}

function clearDecorations(editor: vscode.TextEditor): void {
    for (const d of ALL_DECORATIONS) {
        editor.setDecorations(d, []);
    }
}

function refreshDecorations(editor: vscode.TextEditor | undefined): void {
    if (!editor) {
        return;
    }
    if (!decorateEnabled() || !isProse(editor.document)) {
        clearDecorations(editor);
        return;
    }

    const doc = editor.document;
    const plains: vscode.Range[] = [];
    const titledRules: vscode.Range[] = [];
    const titles: vscode.Range[] = [];
    const dims: vscode.Range[] = [];

    for (let i = 0; i < doc.lineCount; i++) {
        const text = doc.lineAt(i).text;

        const titled = TITLED_RE.exec(text);
        if (titled) {
            const leftLen = titled[1].length;
            const titleEnd = leftLen + titled[2].length;
            // Pad the pill by one surrounding space each side so it isn't cramped.
            const pillStart = Math.max(leftLen - 1, 0);
            const pillEnd = Math.min(titleEnd + 1, text.length);
            titledRules.push(new vscode.Range(i, 0, i, text.length));
            titles.push(new vscode.Range(i, pillStart, i, pillEnd));
            dims.push(new vscode.Range(i, 0, i, pillStart)); // left glyphs
            dims.push(new vscode.Range(i, pillEnd, i, text.length)); // right glyphs
            continue;
        }

        if (PLAIN_RE.test(text)) {
            plains.push(new vscode.Range(i, 0, i, text.length));
        }
    }

    editor.setDecorations(plainRuleDecoration, plains);
    editor.setDecorations(titledRuleDecoration, titledRules);
    editor.setDecorations(titleTextDecoration, titles);
    editor.setDecorations(glyphDimDecoration, dims);
}

function registerDividerDecorations(context: vscode.ExtensionContext): void {
    refreshDecorations(vscode.window.activeTextEditor);

    context.subscriptions.push(
        ...ALL_DECORATIONS,
        vscode.window.onDidChangeActiveTextEditor((editor) => refreshDecorations(editor)),
        vscode.workspace.onDidChangeTextDocument((event) => {
            const editor = vscode.window.activeTextEditor;
            if (editor && event.document === editor.document) {
                refreshDecorations(editor);
            }
        }),
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration("notepad.divider.decorate")) {
                refreshDecorations(vscode.window.activeTextEditor);
            }
        })
    );
}

// ---- Inserting dividers -------------------------------------------------------

function dividerWidth(): number {
    const raw = vscode.workspace.getConfiguration("notepad").get<number>("divider.width");
    const n = typeof raw === "number" && raw > 0 ? Math.floor(raw) : DEFAULT_WIDTH;
    return Math.min(n, MAX_WIDTH);
}

/** A plain rule of the configured width, e.g. "==========". */
function plainRule(ch: string): string {
    return ch.repeat(dividerWidth());
}

/** A titled divider, e.g. "===== MY TITLE =====" (title upper-cased for scanability). */
function titledRule(ch: string, title: string): string {
    const flank = ch.repeat(TITLE_FLANK);
    return `${flank} ${title.toUpperCase()} ${flank}`;
}

/** Extract a single divider character from the keybinding arg, or `undefined`. */
function argChar(arg: unknown): string | undefined {
    const raw =
        typeof arg === "string"
            ? arg
            : arg && typeof arg === "object" && typeof (arg as { char?: unknown }).char === "string"
              ? (arg as { char: string }).char
              : undefined;
    // A ruler is one repeated glyph; take the first character only.
    const ch = raw ? Array.from(raw)[0] : undefined;
    return ch || undefined;
}

async function insertDivider(arg?: unknown): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        return;
    }

    // From a keybinding we get the char directly; from the palette we ask.
    let ch = argChar(arg);
    if (!ch) {
        const picked = await vscode.window.showQuickPick(CHOICES, {
            placeHolder: "Insert a divider (on a line with text it becomes a titled divider)"
        });
        if (!picked) {
            return;
        }
        ch = picked.char;
    }

    const doc = editor.document;
    const single = editor.selections.length === 1;

    if (single) {
        const activeLine = editor.selection.active.line;
        const line = doc.lineAt(activeLine);
        const content = line.text.trim();
        let caretLine: number;

        await editor.edit((builder) => {
            if (content === "") {
                // Empty line → a plain rule fills it; drop a blank line below.
                builder.replace(line.range, plainRule(ch!) + "\n");
                caretLine = activeLine + 1;
            } else if (isDividerLine(content)) {
                // Already a divider → add a fresh plain rule below it.
                builder.insert(line.range.end, "\n" + plainRule(ch!) + "\n");
                caretLine = activeLine + 2;
            } else {
                // Line has text → turn it into a titled divider; blank line below.
                builder.replace(line.range, titledRule(ch!, content) + "\n");
                caretLine = activeLine + 1;
            }
        });

        const pos = new vscode.Position(caretLine!, 0);
        editor.selection = new vscode.Selection(pos, pos);
        editor.revealRange(new vscode.Range(pos, pos));
        return;
    }

    // Multiple cursors: turn each distinct line into a divider (titled if it has
    // text, plain if empty). No caret fuss.
    const seen = new Set<number>();
    await editor.edit((builder) => {
        for (const sel of editor.selections) {
            const ln = sel.active.line;
            if (seen.has(ln)) {
                continue;
            }
            seen.add(ln);
            const line = doc.lineAt(ln);
            const content = line.text.trim();
            if (content === "") {
                builder.replace(line.range, plainRule(ch!));
            } else if (!isDividerLine(content)) {
                builder.replace(line.range, titledRule(ch!, content));
            } else {
                builder.insert(line.range.end, "\n" + plainRule(ch!));
            }
        }
    });
}
