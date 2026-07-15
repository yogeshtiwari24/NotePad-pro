// Offline TypeScript build for environments with no npm registry access.
// VS Code ships the TypeScript compiler API (typescript.js) and the vscode API
// type definitions, so we compile against those instead of installed packages.
//
// Usage: node build/build.js [--watch]

const path = require("path");
const fs = require("fs");

const projectDir = path.resolve(__dirname, "..");
const watch = process.argv.includes("--watch");

function findVSCodeTypeScript() {
    // Allow an explicit override.
    if (process.env.VSCODE_TS_PATH && fs.existsSync(process.env.VSCODE_TS_PATH)) {
        return process.env.VSCODE_TS_PATH;
    }

    const roots = [];
    const localAppData = process.env.LOCALAPPDATA;
    const programFiles = process.env["ProgramFiles"];
    if (localAppData) {
        roots.push(path.join(localAppData, "Programs", "Microsoft VS Code"));
    }
    if (programFiles) {
        roots.push(path.join(programFiles, "Microsoft VS Code"));
    }
    // macOS / Linux fallbacks.
    roots.push("/Applications/Visual Studio Code.app/Contents/Resources/app");
    roots.push("/usr/share/code/resources/app");

    const rel = path.join("resources", "app", "extensions", "node_modules", "typescript", "lib", "typescript.js");

    for (const root of roots) {
        if (!fs.existsSync(root)) {
            continue;
        }
        // Direct hit (Linux/mac roots already include resources/app).
        const direct1 = path.join(root, "extensions", "node_modules", "typescript", "lib", "typescript.js");
        const direct2 = path.join(root, rel);
        if (fs.existsSync(direct1)) {
            return direct1;
        }
        if (fs.existsSync(direct2)) {
            return direct2;
        }
        // Windows installs sometimes stage under a hashed subfolder.
        let entries = [];
        try {
            entries = fs.readdirSync(root, { withFileTypes: true });
        } catch {
            continue;
        }
        for (const entry of entries) {
            if (!entry.isDirectory()) {
                continue;
            }
            const candidate = path.join(root, entry.name, rel);
            if (fs.existsSync(candidate)) {
                return candidate;
            }
        }
    }
    return null;
}

const tsPath = findVSCodeTypeScript();
if (!tsPath) {
    console.error(
        "Could not locate VS Code's bundled TypeScript (typescript.js).\n" +
        "Set VSCODE_TS_PATH to the full path of .../typescript/lib/typescript.js and retry."
    );
    process.exit(1);
}

const ts = require(tsPath);
console.log(`Using TypeScript ${ts.version} from:\n  ${tsPath}\n`);

const configPath = path.join(projectDir, "tsconfig.json");
const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
if (configFile.error) {
    console.error(ts.flattenDiagnosticMessageText(configFile.error.messageText, "\n"));
    process.exit(1);
}
const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, projectDir);

function reportDiagnostics(diagnostics) {
    const formatHost = {
        getCanonicalFileName: (f) => f,
        getCurrentDirectory: ts.sys.getCurrentDirectory,
        getNewLine: () => ts.sys.newLine
    };
    if (diagnostics.length) {
        console.log(ts.formatDiagnosticsWithColorAndContext(diagnostics, formatHost));
    }
}

function runOnce() {
    const program = ts.createProgram(parsed.fileNames, parsed.options);
    const emitResult = program.emit();
    const diagnostics = ts.getPreEmitDiagnostics(program).concat(emitResult.diagnostics);
    reportDiagnostics(diagnostics);

    const errors = diagnostics.filter((d) => d.category === ts.DiagnosticCategory.Error);
    if (errors.length) {
        console.error(`\nCompilation failed with ${errors.length} error(s).`);
        return false;
    }
    console.log("Compiled successfully -> out/");
    return true;
}

if (watch) {
    const host = ts.createWatchCompilerHost(
        configPath,
        {},
        ts.sys,
        ts.createEmitAndSemanticDiagnosticsBuilderProgram,
        (d) => reportDiagnostics([d]),
        (d) => reportDiagnostics([d])
    );
    ts.createWatchProgram(host);
} else {
    process.exit(runOnce() ? 0 : 1);
}
