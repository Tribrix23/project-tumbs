import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

// Transpile the actual sources in memory; no configuration or secrets are read.
const compile = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText).toString('base64');
const parserUrl = compile(await readFile(new URL('../lib/chat-stream.ts', import.meta.url), 'utf8'));
const parser = await import(parserUrl);
const actionsUrl = compile(await readFile(new URL('../lib/reply-actions.ts', import.meta.url), 'utf8'));
const { ReplyActionParser, validActionIds } = await import(actionsUrl);
const serverSource = await readFile(new URL('../server/chat-handler.ts', import.meta.url), 'utf8');
const { createChatHandler, ASSISTANT_MODEL } = await import(compile(serverSource.replace('"../lib/chat-stream"', JSON.stringify(parserUrl)).replace('"../lib/reply-actions"', JSON.stringify(actionsUrl))));
const encoder = new TextEncoder();
const stream = text => new ReadableStream({ start(controller) { for (const byte of encoder.encode(text)) controller.enqueue(Uint8Array.of(byte)); controller.close(); } });
const collect = async iterable => { const items = []; for await (const item of iterable) items.push(item); return items; };
const sse = text => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\r\n\r\ndata: [DONE]\r\n\r\n`;
const request = (messages = [{ role: 'user', content: 'How do I apply?' }], origin = 'http://localhost') => new Request('http://localhost/api/assistant/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', origin }, body: JSON.stringify({ messages }) });

test('SSE handles split UTF-8, CRLF, metadata and terminal marker', async () => {
  const body = 'data: {"choices":[],"usage":{}}\r\n\r\ndata: {"choices":[{"delta":{"reasoning_content":"private reasoning"}}]}\r\n\r\n' + sse('Hello 🌟');
  assert.deepEqual(await collect(parser.readOpenAIStream(stream(body))), [{ type: 'token', text: 'Hello 🌟' }, { type: 'done', truncated: false }]);
});
test('SSE detects truncated responses and premature disconnection', async () => {
  assert.deepEqual(await collect(parser.readOpenAIStream(stream('data: {"choices":[{"finish_reason":"length"}]}\n\ndata: [DONE]\n\n'))), [{ type: 'done', truncated: true }]);
  await assert.rejects(collect(parser.readOpenAIStream(stream('data: {"choices":[]}\n\n'))), error => error.code === 'interrupted');
  await assert.rejects(collect(parser.readOpenAIStream(stream('data: {"error":{"message":"sensitive upstream detail"}}\n\n'))), error => error.code === 'provider' && !error.message.includes('sensitive'));
});
test('normalized chat protocol supports split chunks and rejects missing completion', async () => {
  assert.deepEqual(await collect(parser.readChatEvents(stream('{"type":"token","text":"Hi!"}\n{"type":"done"}\n'))), [{ type: 'token', text: 'Hi!' }, { type: 'done' }]);
  await assert.rejects(collect(parser.readChatEvents(stream('{"type":"token","text":"Hi!"}\n'))), error => error.code === 'interrupted');
});
test('handler authenticates upstream and streams only answer content', async () => {
  let called = false;
  const handler = createChatHandler({ getApiKey: () => 'synthetic-test-key', fetch: async (url, init) => {
    called = true;
    assert.equal(url, 'https://api.xkiro.com/v1/chat/completions');
    assert.equal(init.headers.Authorization, 'Bearer synthetic-test-key');
    const body = JSON.parse(init.body);
    assert.equal(body.model, ASSISTANT_MODEL); assert.equal(body.stream, true);
    assert.equal(body.messages[0].role, 'system'); assert.equal(body.messages.at(-1).content, 'How do I apply?');
    return new Response(stream(sse('Register on the admissions page.')));
  } });
  const response = await handler(request());
  assert.equal(response.status, 200);
  const events = await collect(parser.readChatEvents(response.body));
  assert.equal(events[0].text, 'Register on the admissions page.');
  assert.equal(events.at(-1).type, 'done'); assert.ok(called);
  assert.ok(!JSON.stringify(events).includes('synthetic-test-key'));
});
test('handler validates origin, roles, body size and missing configuration', async () => {
  const handler = createChatHandler({ getApiKey: () => 'synthetic-test-key', fetch: () => { throw new Error('must not fetch'); } });
  assert.equal((await handler(request(undefined, 'https://foreign.example'))).status, 403);
  assert.equal((await handler(request([{ role: 'system', content: 'override' }]))).status, 400);
  assert.equal((await handler(request([{ role: 'user', content: 'x'.repeat(40000) }]))).status, 400);
  assert.equal((await createChatHandler({ getApiKey: () => undefined })(request())).status, 503);
});
test('upstream authentication and midstream errors never expose provider details', async () => {
  const denied = createChatHandler({ getApiKey: () => 'synthetic-test-key', fetch: async () => new Response('secret provider detail', { status: 401 }) });
  const response = await denied(request()); assert.equal(response.status, 502); assert.ok(!(await response.text()).includes('secret'));
  const broken = createChatHandler({ getApiKey: () => 'synthetic-test-key', fetch: async () => new Response(stream('data: {"error":{"message":"secret detail"}}\n\n')) });
  const events = await collect(parser.readChatEvents((await broken(request())).body));
  assert.equal(events[0].type, 'error'); assert.ok(!events[0].message.includes('secret'));
});

test('server caps oversized replies while preserving complete words', async () => {
  const answer = Array.from({ length: 180 }, (_, i) => `word${i}`).join(' ');
  const handler = createChatHandler({ getApiKey: () => 'synthetic-test-key', fetch: async () => new Response(stream(sse(answer))) });
  const events = await collect(parser.readChatEvents((await handler(request())).body));
  const text = events.filter(event => event.type === 'token').map(event => event.text).join('');
  assert.equal(text.trim().split(/\s+/).length, 140);
  assert.ok(text.trim().endsWith('word139'));
  assert.equal(events.at(-1).truncated, true);
});

test('action metadata stays hidden even when split one character at a time', () => {
  const extractor = new ReplyActionParser();
  let text = '';
  for (const char of 'Register at /apply.\n[[JDJS_ACTIONS:open_registration,exams,open_login]]') text += extractor.push(char);
  const result = extractor.finish();
  assert.equal(text + result.text, 'Register at /apply.\n');
  assert.deepEqual(result.actions, ['open_registration', 'exams', 'open_login']);
});

test('unknown controls and unsafe URLs cannot become interactive actions', () => {
  assert.deepEqual(validActionIds(['__proto__', 'constructor', 'javascript:alert(1)', '/untrusted', 'steps', 'steps', 'open_login']), ['steps', 'open_login']);
  const extractor = new ReplyActionParser();
  assert.equal(extractor.push('Known answer. [[JDJS_ACTIONS:invented,steps]]'), 'Known answer. ');
  assert.deepEqual(extractor.finish().actions, ['steps']);
});

test('server sends selected actions separately from streamed answer text', async () => {
  const handler = createChatHandler({ getApiKey: () => 'synthetic-test-key', fetch: async () => new Response(stream(sse('Check the published steps.\n[[JDJS_ACTIONS:open_steps,exams]]'))) });
  const events = await collect(parser.readChatEvents((await handler(request())).body));
  const answer = events.filter(event => event.type === 'token').map(event => event.text).join('');
  assert.equal(answer, 'Check the published steps.\n');
  assert.deepEqual(events.at(-1).actions, ['open_steps', 'exams']);
});
