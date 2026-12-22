import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { clientConfirmsTrust } from '../scripts/client-result.mjs';

test('a missing checkout or changed product module stops before import and reveals no source', t => {
  const root = mkdtempSync(join(tmpdir(),'private-example-'));
  t.after(() => rmSync(root,{ recursive:true, force:true }));
  const run = (...args) => spawnSync(process.execPath,['scripts/check-product-examples.mjs',...args],{ encoding:'utf8' });
  assert.equal(run().status,2);
  assert.equal(run(root,root).status,2);
  const missing = run(root);
  assert.equal(missing.status,1);
  assert.equal(missing.stderr.trim(),'offline_example_verification_failed');
  mkdirSync(join(root,'src','config'),{ recursive:true });
  writeFileSync(join(root,'src','config','product.ts'),"console.log('unexpected_module_execution');\n");
  const changed = run(root);
  assert.equal(changed.status,1);
  assert.equal(changed.stdout,'');
  assert.equal(changed.stderr.trim(),'review_required:config/product');
});

test('the client and meter must independently confirm a calibrated product on the same interface', () => {
  const read = { interface:'api', product_present:true, confidence:0.7, calibration_version:'fixture', failure_reason:null };
  const result = { interface:'api', valid_envelope:true, product_object:true, confidence:0.7, calibration_version:'fixture' };
  const accepted = (meter,reply) => clientConfirmsTrust(meter,{ http:200, client_result:reply });
  assert.equal(accepted(read,result),true);
  for (const edit of [{ product_present:false },{ failure_reason:'failed' },{ confidence:0.69 },
    { confidence:1.1 },{ interface:'testbench' },{ calibration_version:'\t' },{ calibration_version:null }]) {
    assert.equal(accepted({ ...read,...edit },{ ...result,...edit }),false);
  }
  const mcp = { ...read, interface:'mcp' };
  const structured = { ...result, interface:'mcp', is_error:false, structured:true };
  assert.equal(accepted(mcp,structured),true);
  assert.equal(accepted(read,structured),false);
  assert.equal(accepted(mcp,result),false);
});
