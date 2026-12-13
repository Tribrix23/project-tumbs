import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../../app/assistant/voice/route.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, esModuleInterop: true } }).outputText;
const { GET } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));

test('all greeting routes serve their matching original MP3 bytes', async () => {
  for (const clip of ['vin', 'need-a-hand', 'having-problems']) {
    const response = await GET(new Request(`http://localhost/assistant/voice?clip=${clip}`));
    const expected = await readFile(new URL(`../voices/${clip}.mp3`, import.meta.url));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'audio/mpeg');
    assert.equal(response.headers.get('Content-Length'), String(expected.length));
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected);
  }
});

test('voice route rejects unknown names and path traversal', async () => {
  for (const clip of ['', '__proto__', 'constructor', '../logo.png', '/etc/passwd', 'missing']) {
    assert.equal((await GET(new Request(`http://localhost/assistant/voice?clip=${encodeURIComponent(clip)}`))).status, 404);
  }
});
