// A tiny test runner with no dependencies. Works in a browser page and in a command-line JS shell.
export const results = [];

export function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
  }
}
export function eq(actual, expected, note = '') {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${note} got ${a}, expected ${b}`);
}
export function ok(value, note = 'expected a truthy value') {
  if (!value) throw new Error(note);
}
// Repeatable random numbers, so a failure can be reproduced.
export function random(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
