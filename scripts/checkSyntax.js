const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

/**
 * Lightweight project syntax check used by "npm run check" on all backend and
 * frontend JavaScript. It does not require MongoDB credentials.
 */
const ROOT = path.resolve(__dirname, '..');
const IGNORE = new Set(['node_modules', '.git', 'coverage', 'postman']);

function collect(directory) {
  const results = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (IGNORE.has(entry.name)) continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) results.push(...collect(fullPath));
    else if (entry.isFile() && entry.name.endsWith('.js')) results.push(fullPath);
  }
  return results;
}

const files = collect(ROOT);
let failed = 0;

for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed += 1;
    console.error(`\nSyntax error in ${path.relative(ROOT, file)}`);
    console.error(result.stderr || result.stdout);
  }
}

if (failed) {
  console.error(`\n${failed} JavaScript file(s) failed syntax checks.`);
  process.exit(1);
}

console.log(`Syntax check passed for ${files.length} JavaScript file(s).`);
