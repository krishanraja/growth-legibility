// Exercise the installed entry point on Node 24. Every child receives an explicit environment
// and a fetch shim with only one possible destination, the synthetic loopback stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DIRECTIVE, standIn, TOKEN } from './standin.mjs';

const run = promisify(execFile);
const root = resolve(import.meta.dirname,'..');
const snapshot = ['--snapshot','fixtures/snapshot.json','--at','2026-10-18T12:00:00Z'];
const fake = { CONTROL_CENTER_ENGINE_TOKEN:TOKEN };
function local(t,base = '') {
  const runtime = join(root,'runtime');
  mkdirSync(runtime,{ recursive:true,mode:0o700 });
  const out = mkdtempSync(join(runtime,'offline-cli-'));
  t.after(() => rmSync(out,{ recursive:true,force:true,maxRetries:5,retryDelay:100 }));
  const preload = join(out,'offline.mjs');
  writeFileSync(preload, `
    const only = process.env.SYNTHETIC_RECEIVER;
    const request = globalThis.fetch;
    globalThis.fetch = async (url,options) => {
      const destination = new URL(url);
      if (!only || !/^http:\\/\\/127\\.0\\.0\\.1:\\d+$/.test(only)
        || !destination.pathname.startsWith('/api/growth/engines/legibility/')) throw Error('offline');
      return request(only + destination.pathname + destination.search,{ ...options,redirect:'error' });
    };
  `,{ mode:0o600 });
  const cli = async (argv,env = {},expected = 0) => {
    const args = ['--disable-warning=ExperimentalWarning','--import',pathToFileURL(preload).href,'src/cli.mjs',...argv];
    const inherited = Object.fromEntries(['SystemRoot','NODE_V8_COVERAGE'].filter(k => process.env[k]).map(k => [k,process.env[k]]));
    const result = await run(process.execPath,args,{ cwd:root,encoding:'utf8',timeout:30000,
      env:{ ...inherited,...env,SYNTHETIC_RECEIVER:base } }).catch(e => e);
    const output = String(result.stdout) + String(result.stderr);
    assert.ok(!output.includes(TOKEN) && !output.includes('private-canary'),'private detail in CLI output');
    assert.equal(result.code ?? 0,expected,output.slice(0,300));
    return result;
  };
  return { out,cli };
}

test('doctor and help expose the operating boundary without printing any environment values', async t => {
  const { cli } = local(t);
  assert.match((await cli([])).stdout,/No sends, posts, paid calls or schedules/);
  const result = await cli(['doctor'],{ ...fake, LEGIBILITY_API_KEY:'private-canary' });
  const d = JSON.parse(result.stdout);
  assert.equal(d.corpus_integrity,'pass');
  assert.equal(d.activation.state,'active');
  assert.equal(d.campaign_activation,'not activated');
  assert.equal(d.credentials.product_api,true);
  assert.equal(d.credentials.control_center_token,true);
  assert.equal(d.credentials.legibility_export_token,false);
});

test('the real entry point refuses incomplete commands and invalid dispatches before any requests', async t => {
  const receiver = await standIn(t);
  const { out,cli } = local(t,receiver.base);
  for (const [options,extra,code] of [
    [['operate'],{},'control_center_engine_token_missing'],
    [['operate'],{ ...fake,CC_ENGINE_ID:'other' },'dispatch_engine_mismatch'],
    [['operate'],{ ...fake,CC_DIRECTIVE_ID:'other' },'dispatch_directive_invalid'],
    [['operate'],{ ...fake,CC_DIRECTIVE_ID:'legibility:2026-02-30' },'dispatch_directive_invalid'],
    [['operate','--foo','1'],fake,'unknown_cli_option'],
    [['run','--at','a','--at','b'],{},'duplicate_cli_argument'],
    [['run','--badkey'],{},'invalid_cli_arguments'],
    [['constructor'],{},'unknown_cli_option'],
    [['deliver'],fake,'run_id_required'],
    [['run'],{},'snapshot_required'],
    [['run','--snapshot','private-canary/missing.json'],{},'engine_failed_private_details_suppressed'],
    [['status'],{},'outbox_report_missing'],
  ]) {
    const result = await cli([...options,'--out',out],extra,1);
    assert.equal(result.stderr.trim(),code);
  }
  assert.equal(receiver.log.length,0);
});

test('a synthetic run is private and status survives another process without authorising delivery', async t => {
  const receiver = await standIn(t);
  const { out,cli } = local(t,receiver.base);
  const result = await cli(['run',...snapshot,'--policy','config/policy.json','--out',out]);
  const summary = JSON.parse(result.stdout), id = summary.control_center_run_id;
  const args = ['--out',out,'--run-id',id];
  const state = JSON.parse((await cli(['status',...args])).stdout);
  assert.deepEqual(state,{run_id:id,status:'pending',attempts:0,last_error:null});
  assert.equal((await cli(['deliver',...args],fake,1)).stderr.trim(),'synthetic_delivery_prohibited');
  assert.deepEqual(JSON.parse((await cli(['status',...args])).stdout),state);
  assert.equal(receiver.log.length,0);
  const report = JSON.parse(readFileSync(join(out,'latest-summary.json'),'utf8'));
  assert.equal(report.run_id,summary.run_id);
});

test('the held CLI reconciles a local stand-in once and suppresses private fragments in the public summary', async t => {
  const directive = { ...DIRECTIVE, ai_answers:{ standing:{ latest:{ asked:3,cited_first:1,as_of:'private-canary' } } },
    library:{ available:false,complete:false,reason:'private-canary' },
    next_action:{ ...DIRECTIVE.next_action,proposal_id:'private-canary' } };
  const receiver = await standIn(t,{ directive, capabilities:cap => ({...cap,activation:{ state:'held' },schema_version:'1.35.0',
    features:{ ...cap.features,ai_answers:true,library:true }}) });
  const { out,cli } = local(t,receiver.base);
  const dispatch = { ...fake,CC_ENGINE_ID:'growth-legibility',CC_DIRECTIVE_ID:DIRECTIVE.directive_id,
    GITHUB_RUN_ID:'550',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:'a'.repeat(40) };
  const summary = JSON.parse((await cli(['operate','--out',out],dispatch)).stdout);
  assert.equal(summary.status,'succeeded');
  assert.equal(summary.journal,'closed');
  assert.equal(summary.activation.state,'held');
  assert.deepEqual(summary.directive,{ directive_id:DIRECTIVE.directive_id,has_next_action:true });
  assert.equal(summary.library.reason,'not_available');
  assert.deepEqual(summary.ai_answers,['AI answers: standing unavailable.']);
  assert.equal(summary.report.readback,'matched');
  assert.equal(summary.report.proposals,0);
  assert.deepEqual(summary.report.holds,['engine_held']);
  assert.match(summary.run_id,/gh550\.1/);
  const replay = await cli(['deliver','--out',out,'--run-id',summary.run_id],fake);
  assert.equal(JSON.parse(replay.stdout).replayed,true);
  assert.equal(receiver.posts(),1);
  const blocked = await cli(['operate','--out',out,'--snapshot','fixtures/snapshot.json'],{ ...fake,GITHUB_RUN_ID:'551' },1);
  assert.equal(JSON.parse(blocked.stdout).error_code,'synthetic_snapshot_refused');
  assert.equal(receiver.posts(),1);
});

test('the released CLI runs when Control Center is active too, and Control Center alone can still hold it', async t => {
  for (const [state,holds] of [['active',false],['held',true]]) {
    const receiver = await standIn(t,{ capabilities:cap => ({ ...cap,activation:{ state } }) });
    const { out,cli } = local(t,receiver.base);
    const summary = JSON.parse((await cli(['operate','--out',out],{ ...fake,GITHUB_RUN_ID:'552' })).stdout);
    assert.equal(summary.status,'succeeded');
    assert.equal(summary.activation.state,state);
    assert.equal(summary.report.holds.includes('engine_held'),holds);
  }
});

test('a default local invocation records a failed preflight without a receiver', async t => {
  const { out,cli } = local(t);
  const result = await cli(['operate','--out',out],fake,1);
  const summary = JSON.parse(result.stdout);
  assert.equal(summary.error_code,'receiver_transport_uncertain');
  assert.equal(summary.journal,'not_started');
  assert.match(summary.run_id,/local[0-9a-f]{12}$/);
});

test('a read-only process refuses the default spool before opening a journal', async () => {
  const env = Object.fromEntries(['SystemRoot','NODE_V8_COVERAGE'].filter(k => process.env[k]).map(k => [k,process.env[k]]));
  const args = ['--permission','--allow-fs-read=.', '--disable-warning=ExperimentalWarning'];
  if (env.NODE_V8_COVERAGE) args.push('--allow-fs-write=' + env.NODE_V8_COVERAGE);
  const result = await run(process.execPath,[...args,'src/cli.mjs','status','--run-id','offline-denied'],
    { cwd:root,env,encoding:'utf8',timeout:30000 }).catch(e => e);
  assert.equal(result.code,1);
  assert.equal(result.stderr.trim(),'engine_failed_private_details_suppressed');
  assert.equal(result.stdout,'');
});

test('a held measurement through the stand-in keeps the private scorecard off stdout', async t => {
  const receiver = await standIn(t,{ capabilities:cap => ({ ...cap, activation:{ state:'held' } }) });
  const { out,cli } = local(t,receiver.base);
  // Emulate only the source wire shape on loopback. All values come from the checked-in fictional fixture.
  const input = JSON.parse(readFileSync(join(root,'fixtures','snapshot.json'),'utf8'));
  input.mode = 'live';
  input.accounts[0].use_case = 'private-canary';
  const file = join(out,'fictional-input.json');
  writeFileSync(file,JSON.stringify(input),{ mode:0o600 });
  const result = await cli(['operate','--snapshot',file,'--out',out],fake);
  const { report } = JSON.parse(result.stdout);
  assert.equal(report.readback,'matched');
  assert.deepEqual(report.holds,['engine_held']);
  assert.equal(report.proposals,0);
  assert.equal(receiver.posts(),1);
  const names = readdirSync(out).filter(f => f.startsWith('gl_') && f.endsWith('.json'));
  assert.equal(names.length,1);
  const privateReport = JSON.parse(readFileSync(join(out,names[0]),'utf8'));
  assert.equal(privateReport.run_id + '.json',names[0]);
  assert.ok(privateReport.scorecard);
});

test('the CLI exits nonzero for an unclosed attempt and keeps the matching report receipt', async t => {
  const receiver = await standIn(t,{ beforePost:() => {
    // A competing terminal record with the same ID and status must remain unchanged.
    const [id,start] = receiver.attempts.entries().next().value;
    receiver.attempts.set(id,{...start,status:'succeeded',phase:'other',finished_at:start.started_at});
  }});
  const { out,cli } = local(t,receiver.base);
  const result = await cli(['operate','--out',out],fake,1);
  const summary = JSON.parse(result.stdout);
  assert.equal(summary.status,'succeeded');
  assert.equal(summary.journal,'unclosed');
  assert.equal(summary.journal_error,'attempt_conflict');
  assert.equal(summary.report.readback,'matched');
  assert.equal(receiver.attempts.get(summary.run_id).phase,'other');
  assert.equal(receiver.log.filter(x => x.route === '/attempts' && x.method === 'POST').length,2);
  assert.equal(receiver.log.filter(x => x.route.startsWith('/attempts/') && x.method === 'GET').length,1);
  const args = ['--out',out,'--run-id',summary.run_id];
  const state = JSON.parse((await cli(['status',...args])).stdout);
  assert.equal(state.status,'delivered');
  assert.equal(state.attempts,1);
  assert.equal(JSON.parse((await cli(['deliver',...args],fake)).stdout).replayed,true);
  assert.equal(receiver.posts(),1);
});
