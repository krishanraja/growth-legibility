// A second Node test reporter. Keep Node's standard output and aggregate thresholds.
// Also require every engine module on disk to be present and pass all three thresholds.
import { readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname,'..');
const metrics = { line:'coveredLinePercent', branch:'coveredBranchPercent', function:'coveredFunctionPercent' };

function engineFiles() {
  return readdirSync(join(root,'src'),{ recursive:true,withFileTypes:true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.mjs'))
    .map(entry => join(entry.parentPath,entry.name)).sort();
}

export function failures({ files,thresholds },required) {
  const results = new Map(files.map(f => [resolve(f.path),f]));
  const errors = [];
  for (const path of required) {
    const name = relative(root,path).split(sep).join('/');
    const file = results.get(path);
    if (!file) { errors.push(name + ' missing from coverage'); continue; }
    for (const [metric,field] of Object.entries(metrics)) {
      const result = file[field], minimum = thresholds[metric];
      if (!Number.isFinite(result) || !Number.isFinite(minimum) || result < minimum) {
        errors.push(`${name} ${metric} coverage below ${minimum}%`);
      }
    }
  }
  return errors;
}

export default async function* coverageFloor(source) {
  let measured = false;
  for await (const event of source) {
    if (event.type !== 'test:coverage') continue;
    measured = true;
    const required = engineFiles();
    const errors = failures(event.data.summary,required);
    if (errors.length) {
      process.exitCode = 1;
      yield 'FAIL: ' + errors.join('\nFAIL: ') + '\n';
    } else {
      yield `PASS: ${required.length} engine modules meet each coverage floor.\n`;
    }
  }
  if (!measured) {
    process.exitCode = 1;
    yield 'FAIL: no engine coverage report.\n';
  }
}
