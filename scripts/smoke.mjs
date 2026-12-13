/**
 * 配る物（fuses を切ったアプリ）の起動と守りの確かめ: node smoke.mjs <実行ファイル>
 * Playwright の _electron は --inspect が要り fuses と両立しないので、--remote-debugging-port の CDP でつなぐ。
 * 正本は dealroom の apps/html-slide-editor-desktop/scripts/smoke.mjs。公開リポジトリ koromo-ai/html-slide-editor には同じものを置く。
 * 依存: playwright-core・@electron/fuses（版は dealroom のアプリの devDependencies と同じ）。
 */
import { spawn } from 'node:child_process';
import { FuseState, FuseV1Options, getCurrentFuseWire } from '@electron/fuses';
import { chromium } from 'playwright-core';

const TIMEOUT_MS = 60_000;
const HOST_URL = 'app://editor/host/index.html';
const DISABLED_FUSES = [
  'RunAsNode',
  'EnableNodeOptionsEnvironmentVariable',
  'EnableNodeCliInspectArguments',
  'GrantFileProtocolExtraPrivileges',
];

function check(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`ok: ${message}`);
}

async function checkFuses(exe) {
  const wire = await getCurrentFuseWire(exe);
  for (const name of DISABLED_FUSES)
    check(
      wire[FuseV1Options[name]] === FuseState.DISABLE,
      `fuse ${name} が Disable`
    );
}

/** port 0 で起こし、stderr の「DevTools listening on ws://127.0.0.1:<port>/…」からポートを読む */
function launch(exe) {
  const child = spawn(exe, ['--remote-debugging-port=0'], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  const port = new Promise((resolve, reject) => {
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      const match = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(stderr);
      if (match) resolve(Number(match[1]));
    });
    child.on('error', reject);
    child.on('exit', (code) =>
      reject(new Error(`アプリが終わった（${code}）: ${stderr}`))
    );
  });
  return { child, port };
}

/** 窓は DevTools の待ち受けより後にできるので、host のページが出るまで待つ */
async function findHost(browser) {
  for (let i = 0; i < 100; i++) {
    const page = browser
      .contexts()
      .flatMap((c) => c.pages())
      .find((p) => p.url() === HOST_URL);
    if (page) return page;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`${HOST_URL} のページが出ない`);
}

async function checkEditor(port) {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  try {
    const page = await findHost(browser);
    console.log(`ok: host が ${HOST_URL}`);
    const ui = page.frameLocator('#editor');
    await ui.locator('.empty-card[data-cmd="file.sample"]').click();
    await ui.locator('#thumbs .thumb').nth(4).waitFor();
    console.log('ok: サンプルを開けた（5枚）');
    // sandbox の iframe は Playwright の url() が空になるので、main frame 以外で探す
    const frame = page.frames().find((f) => f !== page.mainFrame());
    const [origin, desktopType] = await frame.evaluate(() => [
      self.origin,
      typeof window.desktop,
    ]);
    check(origin === 'null', `エディタの origin が 'null'（${origin}）`);
    check(desktopType === 'undefined', 'エディタに window.desktop が無い');
  } finally {
    await browser.close();
  }
}

/** --mcp で起こし、initialize と tools/list に答え、stdin を閉じると終わる */
async function checkMcp(exe) {
  const child = spawn(exe, ['--mcp'], { stdio: ['pipe', 'pipe', 'ignore'] });
  const timer = setTimeout(() => child.kill(), TIMEOUT_MS);
  const replies = [];
  let buffer = '';
  const exited = new Promise((resolve) => child.on('exit', resolve));
  const got = (n) =>
    new Promise((resolve, reject) => {
      child.stdout.on('data', (chunk) => {
        buffer += chunk;
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          // Windows の Electron は stdout に空白だけの行を混ぜることがある。MCP の SDK と同じく読み飛ばし、何だったかは残す
          if (!line.trim()) {
            if (line) console.log(`note: --mcp の空白だけの行を飛ばした（${JSON.stringify(line)}）`);
            continue;
          }
          replies.push(JSON.parse(line));
        }
        if (replies.length >= n) resolve();
      });
      child.on('exit', (code) =>
        reject(new Error(`--mcp が答える前に終わった（${code}）`))
      );
    });
  const send = (message) =>
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  try {
    const both = got(2);
    send({
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'smoke', version: '1' },
      },
    });
    send({ id: 2, method: 'tools/list' });
    await both;
    const name = replies.find((r) => r.id === 1)?.result?.serverInfo?.name;
    check(Boolean(name), `--mcp の initialize に答える（${name}）`);
    const tools = replies.find((r) => r.id === 2)?.result?.tools ?? [];
    check(
      tools.some((t) => t.name === 'take_screenshot'),
      `--mcp の tools/list（${tools.length} 個）`
    );
    child.stdin.end();
    check((await exited) === 0, 'stdin を閉じると --mcp が終わる');
  } finally {
    clearTimeout(timer);
    child.kill();
  }
}

async function main(exe) {
  if (!exe) throw new Error('使い方: node smoke.mjs <実行ファイル>');
  await checkFuses(exe);
  await checkMcp(exe);
  const { child, port } = launch(exe);
  const timer = setTimeout(() => child.kill(), TIMEOUT_MS);
  try {
    await checkEditor(await port);
  } finally {
    clearTimeout(timer);
    child.kill();
  }
}

main(process.argv[2]).then(
  () => process.exit(0),
  (error) => {
    console.error(`NG: ${error.message}`);
    process.exit(1);
  }
);
