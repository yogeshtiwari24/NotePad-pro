// Minimal ambient declarations for the few Node.js globals this extension uses.
// The full @types/node package is unavailable offline, and we only need these.

declare const process: {
    env: { [key: string]: string | undefined };
    platform: string;
};
