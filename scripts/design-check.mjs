import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';

const root = process.cwd();

const scssRules = [
  { pattern: /text-transform\s*:\s*uppercase\b/i, message: 'text-transform: uppercase' },
  { pattern: /(?:linear|radial)-gradient\s*\(/i, message: 'decorative gradient' },
  {
    pattern:
      /font-family[^;{}]*\b(?:monospace|ui-monospace|monaco|menlo|consolas|courier|fira code|jetbrains mono|source code pro)\b/i,
    message: 'monospace font-family',
  },
];

const translationRules = [
  { pattern: / · /, message: 'middle dot separator' },
  { pattern: / — /, message: 'em dash separator' },
  { pattern: /→/, message: 'arrow character' },
];

function findFiles(directory, extension) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return findFiles(path, extension);
    }
    return extname(entry.name) === extension ? [path] : [];
  });
}

function checkFiles(files, rules) {
  return files.flatMap((file) => {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    return rules.flatMap((rule) =>
      lines.flatMap((line, index) =>
        rule.pattern.test(line)
          ? [`${relative(root, file)}:${index + 1} ${rule.message}: ${line.trim()}`]
          : [],
      ),
    );
  });
}

const problems = [
  ...checkFiles(findFiles(resolve(root, 'src'), '.scss'), scssRules),
  ...checkFiles(findFiles(resolve(root, 'src/assets/i18n'), '.json'), translationRules),
];

if (problems.length > 0) {
  console.error('design-check found problems:\n');
  for (const problem of problems) {
    console.error(`- ${problem}`);
  }
  process.exitCode = 1;
} else {
  console.log('design-check: OK');
}
