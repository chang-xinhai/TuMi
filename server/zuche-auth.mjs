// Local Chrome CDP login bridge for 神州租车 (www.zuche.com)
// Uses an isolated local profile (data/zuche-chrome-profile) on port 19334 so the user
// can sign in to their own Shenzhou account to view real member prices & confirmed order totals.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './store.mjs';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ZUCHE_PROFILE_DIR = path.join(DATA_DIR, 'zuche-chrome-profile');
const CDP_PORT = 19334;
const ZUCHE_URL = 'https://www.zuche.com/';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromeProc = null;
let browserMode = null;
let cachedCookieHeader = null;
let cachedAt = 0;

function isChromeAvailable() {
  return fs.existsSync(CHROME_PATH);
}

async function findCdpPageWs() {
  try {
    const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`, {
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) return null;
    const targets = await res.json();
    const page =
      targets.find((t) => t.type === 'page' && String(t.url || '').includes('zuche.com')) ||
      targets.find((t) => t.type === 'page');
    return page?.webSocketDebuggerUrl || null;
  } catch {
    return null;
  }
}

async function stopChrome() {
  if (chromeProc && !chromeProc.killed) {
    try {
      chromeProc.kill('SIGTERM');
    } catch {}
    await sleep(350);
  }
  chromeProc = null;
  browserMode = null;
}

async function ensureChrome({ visible = false } = {}) {
  if (!isChromeAvailable()) {
    throw new Error('未检测到本地 Google Chrome (/Applications/Google Chrome.app)');
  }
  fs.mkdirSync(ZUCHE_PROFILE_DIR, { recursive: true });

  const existingWs = await findCdpPageWs();
  if (existingWs) {
    if (!visible || browserMode === 'visible') return existingWs;
    await stopChrome();
  }

  const args = [
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${ZUCHE_PROFILE_DIR}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1120,780',
  ];
  if (!visible) args.push('--headless=new', '--disable-gpu');
  args.push(ZUCHE_URL);

  chromeProc = spawn(CHROME_PATH, args, { stdio: 'ignore', detached: false });
  browserMode = visible ? 'visible' : 'headless';
  chromeProc.on('exit', () => {
    chromeProc = null;
    browserMode = null;
  });

  for (let i = 0; i < 30; i++) {
    const ws = await findCdpPageWs();
    if (ws) return ws;
    await sleep(300);
  }
  throw new Error('无法连接本地神州 Chrome 调试端口');
}

export async function openZucheLoginWindow() {
  cachedCookieHeader = null;
  await ensureChrome({ visible: true });
  return {
    opened: true,
    url: ZUCHE_URL,
    message: '已在本地打开神州租车窗口，请点击右上角登录您的账号后，回到这里点击“验证并同步会员价”。',
  };
}

export async function closeZucheBrowser({ clearProfile = false } = {}) {
  cachedCookieHeader = null;
  cachedAt = 0;
  await stopChrome();
  if (clearProfile && fs.existsSync(ZUCHE_PROFILE_DIR)) {
    fs.rmSync(ZUCHE_PROFILE_DIR, { recursive: true, force: true });
  }
  return { ok: true };
}

export async function readZucheCookieHeader({ forceRefresh = false } = {}) {
  if (!fs.existsSync(ZUCHE_PROFILE_DIR)) return null;
  if (!forceRefresh && cachedCookieHeader && Date.now() - cachedAt < 5 * 60 * 1000) {
    return cachedCookieHeader;
  }

  let wsUrl = await findCdpPageWs();
  let spawnedHeadless = false;
  if (!wsUrl) {
    wsUrl = await ensureChrome({ visible: false });
    spawnedHeadless = true;
    await sleep(1200);
  }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('CDP 超时')), 6000);
    ws.onopen = () => { clearTimeout(t); resolve(); };
    ws.onerror = (e) => { clearTimeout(t); reject(e); };
  });

  let id = 1;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const data = JSON.parse(ev.data);
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const mid = id++;
      pending.set(mid, resolve);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });

  try {
    const res = await send('Network.getAllCookies');
    const cookies = (res?.result?.cookies || []).filter((c) =>
      String(c.domain || '').toLowerCase().includes('zuche.com')
    );
    if (!cookies.length) return null;
    const header = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    cachedCookieHeader = header;
    cachedAt = Date.now();
    return header;
  } finally {
    try { ws.close(); } catch {}
    if (spawnedHeadless) await stopChrome();
  }
}

export async function verifyZucheLogin({ forceRefresh = true } = {}) {
  const cookieHeader = await readZucheCookieHeader({ forceRefresh });
  if (!cookieHeader) {
    return { loggedIn: false, cookieHeader: null, message: '未检测到神州登录态，当前使用游客公开价' };
  }
  // Verify session cleanly via Shenzhou's user info / confirm gateway check
  try {
    const res = await fetch('https://www.zuche.com/api/gw.do?uri=/action/carrctapi/order/cityList/v1', {
      method: 'POST',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Referer: 'https://www.zuche.com/',
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        Cookie: cookieHeader,
      },
      body: 'data=%7B%7D',
      signal: AbortSignal.timeout(8000),
    });
    const hasAuthCookie = /(?:token|uid|member|login|user|session|sid|zuche_)/i.test(cookieHeader);
    if (res.ok && hasAuthCookie) {
      return {
        loggedIn: true,
        cookieHeader,
        message: '已连接本地神州账号会话（查询将自动携带您的会员 Cookie 并支持实付核价）',
      };
    }
  } catch {}
  return {
    loggedIn: false,
    cookieHeader: null,
    message: '已打开神州窗口，但尚未检测到登录凭证，请在浏览器完成登录后再试',
  };
}

export async function checkZucheSession() {
  const profileExists = fs.existsSync(ZUCHE_PROFILE_DIR);
  const ws = await findCdpPageWs();
  return {
    chromeAvailable: isChromeAvailable(),
    profileExists,
    windowOpen: Boolean(ws && browserMode === 'visible'),
    loggedIn: Boolean(cachedCookieHeader),
  };
}
