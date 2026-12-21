// The command-line shell has no TextEncoder, so this adds the one method the calendar needs.
globalThis.TextEncoder ||= class {
  encode(s) { return Array.from(unescape(encodeURIComponent(s)), c => c.charCodeAt(0)); }
};
