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

async function main(exe) {
  if (!exe) throw new Error('使い方: node smoke.mjs <実行ファイル>');
  await checkFuses(exe);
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
