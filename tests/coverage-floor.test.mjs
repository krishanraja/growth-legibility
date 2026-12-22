import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { failures } from '../scripts/coverage-floor.mjs';

const first = resolve('src','sample.mjs'), second = resolve('src','nested','another.mjs');
const file = (path,patch = {}) => ({ path,coveredLinePercent:100,coveredBranchPercent:100,coveredFunctionPercent:100,...patch });
const check = (...files) => failures({ files,thresholds:{line:85,branch:85,function:85} },[first,second]);

test('a missing engine module fails even with perfect aggregate coverage', () => {
  assert.deepEqual(check(file(first)),['src/nested/another.mjs missing from coverage']);
});

test('each coverage floor uses the unrounded percentage for each engine file independently', () => {
  assert.deepEqual(check(file(first),file(second,{coveredLinePercent:85,coveredBranchPercent:85,coveredFunctionPercent:85})),[]);
  assert.deepEqual(check(file(first,{coveredLinePercent:84.9999}),file(second,{coveredBranchPercent:84,coveredFunctionPercent:NaN})),[
    'src/sample.mjs line coverage below 85%',
    'src/nested/another.mjs branch coverage below 85%',
    'src/nested/another.mjs function coverage below 85%',
  ]);
});
