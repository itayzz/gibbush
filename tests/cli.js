// Command-line entry: jsc -m tests/cli.js
import './env.js';
import './plan.test.js';
import './ultra.test.js';
import './checklist.test.js';
import './state.test.js';
import { results } from './harness.js';
for (const r of results) print(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : '\n     ' + r.error.slice(0, 600)}`);
print(`\n${results.filter(r => r.ok).length}/${results.length} passed`);
