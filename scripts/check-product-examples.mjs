// Optional local interoperability check. No checkout is fetched and no generated command is executed.
// Only these reviewed pure modules from the companion checkout may load, all verified before import.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { resolve } from 'node:path';
import { sha256 } from '../src/guards/wire.mjs';
import { composeSnapshot } from '../src/lib/export-client.mjs';
import { buildReport, publicSummary } from '../src/orchestrator.mjs';
import { clientConfirmsTrust } from './client-result.mjs';
import { dollars } from './return-comparison.mjs';

const pins = {
  'config/product':'d307c3cae67913c5bfaa77f7bf9a901d5133696a40988b1de00f6e07bc24b933',
  'lib/api/attribution':'28456dccd826d2d0db7db9359f4925e8ecca09300ec5659c02ce84fa2497ba84',
  'lib/api/trial':'55b7ae43f604dcaa47be1efb252a54238537fc61026340deeb26ff29c03f21a0',
  'lib/api/founding':'5f6685b07d80c1cac3e6e63fec35b3f79c665da134f07d5585485b35ad7fc3fe',
  'lib/api/meter':'3caa1a26657177b5bd7b262dbe50395fb59eafcd8866e2149d3ab737665be6eb',
  'lib/api/growth-export':'e3422167709d8f7cce858d402c1d15ed9f0d0bc79cabf7cbcf605367433c428f',
  'lib/api/mcp-tools':'41cdfe6895ad6788aaf80e5a29b65b3bdc0d7636c7699ee5ae593538f412bc00',
};
async function reviewedModules(root) {
  const files = new Map();
  for (const [name, digest] of Object.entries(pins)) {
    const source = readFileSync(resolve(root, 'src', name + '.ts'), 'utf8').replaceAll('\r\n','\n');
    if (sha256(source) !== digest) throw Error('review_required:' + name);
    files.set('reviewed:' + name, source);
  }
  const hooks = registerHooks({
    resolve(id, context, next) {
      if (id === 'node:crypto') return next(id, context);
      const url = id.replace(/^@\//, 'reviewed:');
      if (!files.has(url)) throw Error('unreviewed_import');
      return { shortCircuit:true, url };
    },
    load(url, context, next) {
      if (url === 'node:crypto') return next(url, context);
      if (!files.has(url)) throw Error('unreviewed_module');
      return { shortCircuit:true, format:'module', source:stripTypeScriptTypes(files.get(url)) };
    },
  });
  try {
    return await Promise.all(['config/product','lib/api/founding','lib/api/meter','lib/api/growth-export','lib/api/attribution','lib/api/mcp-tools']
      .map(name => import('reviewed:' + name)));
  } finally { hooks.deregister(); }
}

async function verify(root) {
  const [product, founding, meter, app, attribution, mcp] = await reviewedModules(root);
  const marker = 'OFFLINE_PLACEHOLDER';
  const demo = founding.parseFoundingInput(product.DEMO_GTIN);
  const own = founding.parseFoundingInput('https://catalogue.example/item');
  assert.equal(founding.isRealInput(demo), false);
  assert.equal(founding.isRealInput(own), true);
  const base = mcp.mcpManifest(null).rest_api.base_url;
  assert.equal(base, 'https://legibility.io/api/v1');
  // Parse strings as data. Neither a shell nor a network client is involved.
  for (const [cmd, input] of [[product.demoCurl(marker),demo],[founding.curlFor(own,marker),own]]) {
    assert.ok(cmd.startsWith('curl -X POST ' + base + '/read_product '));
    assert.ok(cmd.includes('authorization: Bearer ' + marker));
    assert.ok(cmd.includes('content-type: application/json'));
    assert.deepEqual(JSON.parse(cmd.match(/-d '([^']+)'$/)[1]), { [input.kind]:input.value });
  }
  const service = JSON.parse(founding.mcpConfigFor(marker)).mcpServers.legibility;
  assert.equal(service.url, 'https://legibility.io/api/mcp');
  assert.equal(service.headers.Authorization, 'Bearer ' + marker);
  const tool = mcp.TOOLS.find(t => t.name === 'read_product');
  for (const input of [demo,own]) assert.equal(tool.inputSchema.properties[input.kind].type,'string');
  const policy = JSON.parse(readFileSync(new URL('../config/policy.json', import.meta.url)));
  const start = new Date('2026-12-07T00:00:00Z'), end = new Date('2026-12-08T00:00:00Z');
  const landing = attribution.landingTouch({ search:'?utm_source=synthetic-private-source&utm_medium=docs', referrer:null, now:start });
  const account = { id:'fixture', email_verified:true, relevant_context:true, use_case:'Synthetic integration',
    is_internal:false, enrolled_at:start.toISOString(), api_key_created_at:'2026-12-07T00:05:00Z', acquisition_source:attribution.channelLabel(landing),
    enrolment_touch:landing, first_key_touch:{ ...landing, client:'Synthetic client' } };
  const success = { product:{ title:'Synthetic' }, confidence:0.7, calibration_version:'test-calibration', method:'jsonld', cost_usd:0.001 };
  let cases = 0, clientGaps = 0, missingCost = 0;
  // Each case goes through both interfaces, with and without the optional attribution fields.
  for (const channel of ['api','mcp']) for (const [body, expected, confirmed, status = 200] of [
    [success,1,true], [{ ...success, cost_usd:0 },1,true],
    [{ ...success, confidence:0.69 },0,false], [{ ...success, product:null },0,false],
    [{ ...success, calibration_version:null },0,false], [{ ...success, calibration_version:'  ' },0,false],
    [{ ...success, calibration_version:'\t' },0,false], [null,0,false],
    [{ ...success, product:'invalid' },1,false], [{ ...success, cached:'invalid' },1,false],
    [success,1,false,201], [{ ...success, cost_usd:undefined },1,true],
  ]) {
    const response = body ? JSON.stringify(body) : 'non-JSON';
    const result = channel === 'mcp' ? mcp.toolCallResult(response,status) : null;
    const received = result ? result.structuredContent : body;
    const client_result = { interface:channel, valid_envelope:mcp.envelopeConforms(received),
      product_object:!!received?.product && typeof received.product === 'object' && !Array.isArray(received.product),
      confidence:received?.confidence, calibration_version:received?.calibration_version,
      ...(result ? { is_error:result.isError, structured:!!result.structuredContent } : {}) };
    const stamp = meter.stampFromResponse(response, { url:own.value });
    const row = { id:'fixture-read', account_id:account.id, key_id:'fixture-ref', occurred_at:'2026-12-07T01:00:00Z',
      utc_date:'2026-12-07', interface:channel, product_present:stamp.product_returned === true, confidence:stamp.confidence,
      calibration_version:stamp.calibration_version, method:stamp.method, cost_usd:stamp.cost_usd, status };
    // Billing alone can pass without calibration. That case must still fail the growth trust check.
    if (row.confidence === 0.7 && row.product_present && !row.calibration_version?.trim()) assert.equal(stamp.billable, true);
    for (const include of [false, true]) {
      const raw = app.buildExport({ rows:{ accounts:[account], reads:[row], events:[], settlements:[] },
        counts:{ accounts:1, reads:1, events:0, settlements:0 }, start, end, capturedAt:end,
        appRevision:'synthetic', idKey:'', fields:{ attribution:include } });
      // The producer labels every result live. Downgrade the fictional in-memory result before capture.
      const snapshot = composeSnapshot({ ...raw, mode:'synthetic' }, { testMode:true });
      const report = buildReport(snapshot, policy, end.toISOString(), 'e'.repeat(64));
      assert.equal(report.mode, 'synthetic');
      assert.equal(report.scorecard.metrics.weekly_builders.value, expected);
      assert.equal(report.scorecard.metrics.weekly_trusted_keys.value, include ? expected : null);
      const read = snapshot.reads[0];
      assert.equal(clientConfirmsTrust(read,{ http:status,client_result }),confirmed);
      if (expected && !confirmed) {
        if (result) assert.equal(result.isError,true);
        clientGaps++;
      }
      // A missing cost becomes zero in the stamp. Only the independent source can confirm a real zero.
      if (confirmed && !dollars(body.cost_usd)) {
        assert.equal(read.cost_usd,0);
        missingCost++;
      } else if (confirmed) assert.equal(read.cost_usd,body.cost_usd);
      assert.ok(report.scorecard.channels.some(c => c.source === attribution.channelLabel(landing)));
      assert.ok(!JSON.stringify(publicSummary(report)).includes(landing.utm_source));
      cases++;
    }
  }
  assert.deepEqual([cases,clientGaps,missingCost],[48,12,4]);
  return { mode:'synthetic', verified_modules:Object.keys(pins).length, generated_examples:3,
    meter_export_cases:cases, trusted_meter_without_client_proof:clientGaps, confirmed_result_without_source_cost:missingCost,
    live_trusted_result:'unverified', acquisition_credit:null };
}

if (process.argv.length !== 3) {
  console.error('Usage: npm run verify:examples -- PATH_TO_REVIEWED_APP_CHECKOUT');
  process.exitCode = 2;
} else {
  try { console.log(JSON.stringify(await verify(process.argv[2]), null, 2)); }
  catch (e) {
    // Never print assertion inputs, paths, raw rows or response bodies.
    console.error(/^review_required:[a-z/-]+$/.test(e?.message) ? e.message : 'offline_example_verification_failed');
    process.exitCode = 1;
  }
}
