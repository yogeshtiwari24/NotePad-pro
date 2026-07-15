// Shared checkbox-task parsing, used by the task highlighter (todo.ts) and the
// sidebar progress counts (notesProvider.ts).

// A checkbox task: optional indent, optional "-"/"*" bullet, a [ ] / [x] box, a
// space, then the text. GFM-compatible, so notes stay portable Markdown.
export const CHECKBOX_RE = /^(\s*(?:[-*]\s+)?)\[([ xX])\](\s+)(.*)$/;

export interface TaskCounts {
    open: number;
    total: number;
}

/** Count checkbox tasks in a note, ignoring anything inside fenced code blocks. */
export function countTasks(text: string): TaskCounts {
    let open = 0;
    let total = 0;
    let inFence = false;
    for (const raw of text.split(/\r?\n/)) {
        const t = raw.trim();
        if (t.startsWith("```") || t.startsWith("~~~")) {
            inFence = !inFence;
            continue;
        }
        if (inFence) {
            continue;
        }
        const m = CHECKBOX_RE.exec(raw);
        if (m) {
            total++;
            if (m[2] === " ") {
                open++;
            }
        }
    }
    return { open, total };
}
