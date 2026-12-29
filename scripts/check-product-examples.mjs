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

// Legibility 59ab097. Review every dependency before changing this list.
const pins = {
  'config/product':'0b7bb27c77b8be2827ddd08a702468a5f12d73f99359528ae4ea85bb5ccae5de',
  'lib/api/attribution':'05e9718e45db77e74d25bbc2183b2a4a3a39e0ae7a8373c1fbca473b5fd86b8c',
  'lib/api/trial':'ffa0a8d758c55cefea1ed245be984016371081d4ef425d5d9c32a25ae413e2f3',
  'lib/api/founding':'2a7f94d499aece965a93f9c15c5825d8dc8b2cd8ad7fb8ad87ff7954403c3f19',
  'lib/api/meter':'118d7eef780ffc05ab2620740151badcb9993d85fbc910e4b9a177d3ed884f71',
  'lib/api/growth-export':'4109d16a745ebff1aceb3f876fe111f8a8b1b1db0c808955e9e81d41c3d16248',
  'lib/api/mcp-tools':'70fc6d0e6dcb5dfa2516a8c25124db93f59727d86bbf10c52a786d47b34fd1b0',
  'lib/api/public-reference':'a245de471cd9f40270644ec7f1078b261f2a92b96255da6eb6f6b0cd9f021bb9',
  'lib/api/product-identity':'460ceb68a4a705744397ae4a992de53f058e8372936ffbc51bff48a3ed54cc6c',
  'lib/api/product-quantities':'457335de6a5d5f48c620a5457646d83e1a9169c6b3cf13ec38e9eab736c8693a',
  'lib/api/worker-result':'4a31a35d7e885c837e55dc3760f27ca879e1c35597ce1bfcecea3aaaf235e8e8',
  'lib/api/deal-tools':'0351187de9d39fc094a99b520a4c0d0bd0c9346be60ece28c605769904da24b1',
  'lib/api/deal-questions':'f4f5ae8c6d8bc84c7de4ff4a5adf2cdea3c500e46542615dbbcdfe1912c2a4f8',
  'lib/api/deal-adcp':'32bf8b54d193f1d4255c6c57b34894ee3b0813e7d927695fcc3ff600a39901a2',
  'lib/api/deal-lines':'e0506e065a0e71248ecf6b8fbcb7004e97a99f15f5892d6d1664d9b581c3f421',
  'test/worker-response':'0e52f3ece1d429b89537c660a713b707af7f5f8db90c5b408d16a149d4748744',
};
async function reviewedModules(root) {
  const files = new Map();
  for (const [name, digest] of Object.entries(pins)) {
    const source = readFileSync(resolve(root, 'src', name + '.ts'), 'utf8').replaceAll('\r\n','\n');
    if (sha256(source) !== digest) throw Error('review_required:' + name);
    files.set('reviewed:' + name, source);
  }
  // Only this checkout's locked development dependency, never the app's node_modules.
  await import('zod');
  const zod = import.meta.resolve('zod');
  const hooks = registerHooks({
    resolve(id, context, next) {
      if (id === 'node:crypto') return next(id, context);
      if (id === 'zod') return { shortCircuit:true, url:zod };
      const local = id.startsWith('./') && context.parentURL?.startsWith('reviewed:lib/api/');
      const url = local ? 'reviewed:lib/api/' + id.slice(2) : id.replace(/^@\//, 'reviewed:');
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
    return await Promise.all(['config/product','lib/api/founding','lib/api/meter','lib/api/growth-export','lib/api/attribution','lib/api/mcp-tools','test/worker-response']
      .map(name => import('reviewed:' + name)));
  } finally { hooks.deregister(); }
}

async function verify(root) {
  const [product, founding, meter, app, attribution, mcp, fixture] = await reviewedModules(root);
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
  const input = { url:own.value };
  const success = fixture.sampleRead(input, { confidence:0.7, title:'Synthetic kettle' });
  const cached = fixture.sampleRead(input, { cached:true, confidence:0.7 });
  let cases = 0, clientGaps = 0, missingCost = 0;
  // Each case goes through both interfaces, with and without the optional attribution fields.
  for (const channel of ['api','mcp']) for (const [body, expected, confirmed, status = 200] of [
    [success,1,true], [cached,1,true], [{ ...success, cost_usd:0 },0,false],
    [{ ...success, confidence:0.69, legibility_id:null },0,false], [{ ...success, product:null },0,false],
    [{ ...success, calibration_version:null },0,false], [{ ...success, calibration_version:'  ' },0,false],
    [{ ...success, calibration_version:'\t' },0,false], [null,0,false],
    [{ ...success, product:'invalid' },0,false], [{ ...success, cached:'invalid' },0,false],
    [success,0,false,201], [{ ...success, cost_usd:undefined },0,false],
  ]) {
    const response = body ? JSON.stringify(body) : 'non-JSON';
    const result = channel === 'mcp' ? mcp.toolCallResult(response,status) : null;
    const received = result ? result.structuredContent : body;
    const client_result = { interface:channel, valid_envelope:mcp.envelopeConforms(received),
      product_object:!!received?.product && typeof received.product === 'object' && !Array.isArray(received.product),
      confidence:received?.confidence, calibration_version:received?.calibration_version,
      ...(result ? { is_error:result.isError, structured:!!result.structuredContent } : {}) };
    const { stamp } = meter.assessResponse(response, input, status);
    assert.equal(stamp.billable, Boolean(expected));
    const row = { id:'fixture-read', account_id:account.id, key_id:'fixture-ref', occurred_at:'2026-12-07T01:00:00Z',
      utc_date:'2026-12-07', interface:channel, product_present:stamp.product_returned === true, confidence:stamp.confidence,
      calibration_version:stamp.calibration_version, method:stamp.method, cost_usd:stamp.cost_usd, status };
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
  assert.deepEqual([cases,clientGaps,missingCost],[52,0,0]);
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
