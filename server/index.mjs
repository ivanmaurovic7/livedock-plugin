#!/usr/bin/env node
// LiveDock for the Claude desktop app: a local MCP server (stdio).
// It reads the app folder on this computer, packs it, and publishes it to
// LiveDock Cloud. Signing in opens the browser once (Google account).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { detect } from './project.mjs';

const SERVER = (process.env.LIVEDOCK_SERVER_URL || 'https://livedock.app').replace(/\/$/, '');
const TOKEN_FILE = path.join(os.homedir(), '.livedock', `cloud-${new URL(SERVER).host.replace(/[^a-z0-9.-]/gi, '_')}.json`);
const VERSION = '0.4.0';
const APP_TOOLS = process.env.LIVEDOCK_APP_TOOLS !== 'false'; // show the published apps' own tools here
const DEFAULT_EXCLUDES = ['./.git', './node_modules', '.DS_Store', './.env', './.env.*', './.livedock-local', '__pycache__', './.venv', './venv', './dist-livedock'];
const SKIP_DIRS = new Set(['node_modules', '.git', '__pycache__', '.venv', 'venv', '.next', 'dist', 'build', '.cache']);

// ---------- helpers ----------
function readToken() { try { return JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8')); } catch { return null; } }
function saveToken(data) {
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true, mode: 0o700 });
  fs.writeFileSync(TOKEN_FILE, JSON.stringify(data, null, 2), { mode: 0o600 });
}
function openBrowser(url) {
  const cmd = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  try { spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore' }).unref(); return true; } catch { return false; }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, p, body, { raw = false, auth = true } = {}) {
  const headers = {};
  const tok = readToken();
  if (auth) {
    if (!tok?.token) throw new Error('Not signed in to LiveDock yet. Use livedock_sign_in first.');
    headers.Authorization = `Bearer ${tok.token}`;
  }
  if (body !== undefined && !raw) headers['Content-Type'] = 'application/json';
  if (raw) headers['Content-Type'] = 'application/gzip';
  const r = await fetch(SERVER + p, { method, headers, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && auth) throw new Error('Your LiveDock sign-in expired or was disconnected. Use livedock_sign_in again.');
  if (!r.ok) throw new Error(data.error || `LiveDock answered ${r.status}`);
  return data;
}

function resolveFolder(folder) {
  if (!folder) throw new Error('Give the app folder (for example ~/Desktop/my-app). livedock_find_projects lists candidates.');
  const p = path.resolve(String(folder).replace(/^~(?=$|[\\/])/, os.homedir()));
  if (!fs.existsSync(p) || !fs.statSync(p).isDirectory()) throw new Error(`Folder not found: ${p}`);
  return p;
}
function insideFolder(root, rel) {
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error('That path is outside the app folder.');
  return full;
}
function loadLiveDockJson(dir) {
  let f = path.join(dir, 'livedock.json');
  if (!fs.existsSync(f)) f = path.join(dir, 'hatch.json'); // name used before the rename
  if (!fs.existsSync(f)) return null;
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error(`livedock.json is not valid JSON: ${e.message}`); }
}

function tree(dir, depth = 3, prefix = '', out = [], max = 300) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  entries.sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
  for (const e of entries) {
    if (out.length >= max) { out.push(`${prefix}…`); break; }
    if (e.name === '.DS_Store' || e.name === '.git') continue;
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) { out.push(`${prefix}${e.name}/ (skipped)`); continue; }
      out.push(`${prefix}${e.name}/`);
      if (depth > 1) tree(path.join(dir, e.name), depth - 1, prefix + '  ', out, max);
    } else {
      let size = 0;
      try { size = fs.statSync(path.join(dir, e.name)).size; } catch {}
      out.push(`${prefix}${e.name}${size > 100000 ? ` (${Math.round(size / 1024)} KB)` : ''}`);
    }
  }
  return out;
}
function readCapped(file, max = 60000) {
  const buf = fs.readFileSync(file);
  if (buf.includes(0)) return '(binary file)';
  const s = buf.toString('utf8');
  return s.length > max ? s.slice(0, max) + `\n… (${s.length - max} more characters)` : s;
}

function tarGz(dir, outFile, { include = ['.'], exclude = [] } = {}) {
  return new Promise((resolve, reject) => {
    const args = ['-czf', outFile, '-C', dir];
    for (const e of exclude) args.push(`--exclude=${e}`);
    args.push(...include);
    const child = spawn('tar', args, { env: { ...process.env, COPYFILE_DISABLE: '1' } });
    let err = '';
    child.stderr.on('data', (b) => { err += b; });
    child.on('error', reject);
    child.on('close', (c) => (c === 0 ? resolve(fs.statSync(outFile).size) : reject(new Error(`Packing failed: ${err.trim() || 'tar exited ' + c}`))));
  });
}

async function waitForJob(jobId, maxMs = 100000) {
  const t0 = Date.now();
  let from = 0;
  const lines = [];
  while (Date.now() - t0 < maxMs) {
    const j = await call('GET', `/api/jobs/${jobId}?from=${from}`);
    from = j.total;
    lines.push(...j.lines);
    if (j.done) return { done: true, error: j.error, result: j.result, log: lines.slice(-12) };
    await sleep(2500);
  }
  return { done: false, job_id: jobId, log: lines.slice(-8), message: 'Still working (the first publish creates a server and takes a few minutes). Call livedock_job_status with this job_id to follow it.' };
}

// ---------- tools ----------
const folder = { type: 'string', description: 'Absolute path of the app folder, e.g. /Users/me/Desktop/my-app (~ works too)' };
const appName = { type: 'string', description: 'App name (as in livedock.json / livedock_list_apps)' };

const TOOLS = [
  { name: 'livedock_sign_in', description: 'Sign this Claude desktop app in to LiveDock. Opens the browser where the user confirms with their Google account. Call again after they confirm if it is still pending.', inputSchema: { type: 'object', properties: {} } },
  { name: 'livedock_account', description: 'Show which LiveDock account is signed in and whether publishing is enabled.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'livedock_find_projects', description: 'Find app folders on this computer (Desktop, Documents, Projects…) so you can pick the one to publish.', inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Optional part of the folder name' } } }, annotations: { readOnlyHint: true } },
  { name: 'livedock_read_project', description: 'Overview of an app folder: file tree, package.json, livedock.json, main server file and API routes. Use it to understand the app and to design MCP tools for it.', inputSchema: { type: 'object', properties: { folder }, required: ['folder'] }, annotations: { readOnlyHint: true } },
  { name: 'livedock_read_file', description: 'Read one text file inside the app folder (for designing tools). .env files are never read.', inputSchema: { type: 'object', properties: { folder, path: { type: 'string', description: 'Path relative to the folder' } }, required: ['folder', 'path'] }, annotations: { readOnlyHint: true } },
  { name: 'livedock_prepare', description: 'Create livedock.json for an app (detects how to run it and which folders hold data). Does nothing if it already exists; returns its content either way.', inputSchema: { type: 'object', properties: { folder }, required: ['folder'] } },
  {
    name: 'livedock_save_config',
    description: 'Save livedock.json (and optionally livedock/tools.mjs with handler functions) in the app folder. Use this to add MCP tools so Claude can work with the app after it is published. Tools are { name, description, access: "read"|"write", input (JSON schema), and either http: { method, path } calling the app\'s own API (GET lists support query/limit, plus "search" and "fields" on the tool) or handler: "functionName" exported from mcp.module with (args, { api }) where api.get/post/put/del call the app }. Writes default to "ask me" in production.',
    inputSchema: { type: 'object', properties: { folder, livedock_json: { type: 'object', description: 'The complete livedock.json' }, tools_module: { type: 'string', description: 'Optional full source of livedock/tools.mjs (ES module)' } }, required: ['folder', 'livedock_json'] },
  },
  { name: 'livedock_publish', description: 'Publish the app in a folder to LiveDock, making this version live at the app\'s address. Publishing again replaces the live version: the app\'s data is backed up first, and if the new version does not start, the previous one stays online. copy_data uploads the local data folders (used only the first time, when the server has no data yet). Returns the address when done, or a job_id to follow.', inputSchema: { type: 'object', properties: { folder, copy_data: { type: 'boolean', description: 'Upload the app\'s local data the first time' } }, required: ['folder'] }, annotations: { title: 'Publish app', readOnlyHint: false, destructiveHint: false } },
  { name: 'livedock_job_status', description: 'Follow a publish that is still running.', inputSchema: { type: 'object', properties: { job_id: { type: 'string' } }, required: ['job_id'] }, annotations: { readOnlyHint: true } },
  { name: 'livedock_list_apps', description: 'List the apps published to LiveDock with their addresses.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'livedock_status', description: 'Whether a published app is running, its version and its address.', inputSchema: { type: 'object', properties: { app: appName }, required: ['app'] }, annotations: { readOnlyHint: true } },
  { name: 'livedock_logs', description: 'Recent output of a published app, for finding errors.', inputSchema: { type: 'object', properties: { app: appName }, required: ['app'] }, annotations: { readOnlyHint: true } },
  { name: 'livedock_open_dashboard', description: 'Open the LiveDock dashboard in the browser (permissions, approvals, backups, domains).', inputSchema: { type: 'object', properties: { app: appName } } },
];

async function run(name, a) {
  switch (name) {
    case 'livedock_sign_in': {
      const tok = readToken();
      if (tok?.token && !tok.pending) {
        try { const me = await call('GET', '/api/me'); return { signedIn: true, email: me.email, canPublish: me.canCreate }; } catch {}
      }
      let pending = tok?.pending;
      if (!pending || pending.exp < Date.now()) {
        const d = await call('POST', '/api/device/start', {}, { auth: false });
        pending = { deviceCode: d.device_code, userCode: d.user_code, url: d.verification_url, exp: Date.now() + d.expires_in * 1000 };
        saveToken({ pending });
        openBrowser(d.verification_url);
      }
      for (let i = 0; i < 18; i++) {
        const r = await call('POST', '/api/device/poll', { device_code: pending.deviceCode }, { auth: false });
        if (r.status === 'approved') { saveToken({ token: r.token, email: r.email, server: SERVER, at: new Date().toISOString() }); return { signedIn: true, email: r.email }; }
        if (r.status === 'expired') { saveToken({}); return { signedIn: false, message: 'The sign-in code expired. Call livedock_sign_in again.' }; }
        await sleep(3000);
      }
      return { signedIn: false, message: `A browser window opened at ${pending.url}. Ask the user to sign in with Google and click Connect (code ${pending.userCode}), then call livedock_sign_in again.` };
    }
    case 'livedock_account': {
      const tok = readToken();
      if (!tok?.token) return { signedIn: false, server: SERVER };
      const me = await call('GET', '/api/me');
      return { signedIn: true, email: me.email, canPublish: me.canCreate, dashboard: me.dashboard, server: SERVER };
    }
    case 'livedock_find_projects': {
      const home = os.homedir();
      const roots = ['Desktop', 'Documents', 'Projects', 'projects', 'Developer', 'dev', 'code', 'Code', 'src', 'Sites', 'repos', 'GitHub'].map((d) => path.join(home, d)).filter((d) => fs.existsSync(d));
      const markers = ['livedock.json', 'package.json', 'requirements.txt', 'pyproject.toml', 'Dockerfile', 'index.html'];
      const found = [];
      const q = (a.query || '').toLowerCase();
      const scan = (dir, depth) => {
        let entries = [];
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const e of entries) {
          if (!e.isDirectory() || e.name.startsWith('.') || SKIP_DIRS.has(e.name) || e.name.endsWith('.app')) continue;
          const p = path.join(dir, e.name);
          const has = markers.filter((m) => fs.existsSync(path.join(p, m)));
          if (has.length) found.push({ folder: p, name: e.name, livedock: has.includes('livedock.json'), kind: has.filter((m) => m !== 'livedock.json').join(', ') });
          else if (depth > 1) scan(p, depth - 1);
        }
      };
      for (const r of roots) scan(r, 2);
      const list = q ? found.filter((f) => f.name.toLowerCase().includes(q) || f.folder.toLowerCase().includes(q)) : found;
      return list.slice(0, 60);
    }
    case 'livedock_read_project': {
      const dir = resolveFolder(a.folder);
      const out = { folder: dir, tree: tree(dir).join('\n') };
      for (const f of ['livedock.json', 'package.json', 'requirements.txt', 'Dockerfile']) if (fs.existsSync(path.join(dir, f))) out[f] = readCapped(path.join(dir, f), 12000);
      const pkg = out['package.json'] ? JSON.parse(out['package.json']) : null;
      const entry = [pkg?.main, 'server.js', 'index.js', 'app.js', 'src/server.js', 'src/index.js', 'app.py', 'main.py'].filter(Boolean).find((f) => fs.existsSync(path.join(dir, f)));
      if (entry) out.mainFile = { path: entry, content: readCapped(path.join(dir, entry), 30000) };
      const readme = ['README.md', 'readme.md'].find((f) => fs.existsSync(path.join(dir, f)));
      if (readme) out.readme = readCapped(path.join(dir, readme), 6000);
      return out;
    }
    case 'livedock_read_file': {
      const dir = resolveFolder(a.folder);
      const f = insideFolder(dir, a.path);
      if (/(^|[\\/])\.env(\.|$)/.test(a.path) || /(^|[\\/])\.env$/.test(a.path)) throw new Error('.env files are not read; they usually hold secrets.');
      if (!fs.existsSync(f) || !fs.statSync(f).isFile()) throw new Error(`No file ${a.path}`);
      return readCapped(f);
    }
    case 'livedock_prepare': {
      const dir = resolveFolder(a.folder);
      const existing = loadLiveDockJson(dir);
      if (existing) return { created: false, livedock_json: existing };
      const { project, notes } = detect(dir);
      fs.writeFileSync(path.join(dir, 'livedock.json'), JSON.stringify(project, null, 2) + '\n');
      return { created: true, livedock_json: project, notes };
    }
    case 'livedock_save_config': {
      const dir = resolveFolder(a.folder);
      const p = a.livedock_json;
      if (!p || typeof p !== 'object' || !/^[a-z][a-z0-9-]{1,30}$/.test(p.name || '')) throw new Error('livedock_json needs a "name" of 2–31 lowercase letters, digits or dashes.');
      for (const t of p.mcp?.tools || []) if (!t.name || (!t.http && !t.handler)) throw new Error(`Tool ${t.name || '(no name)'} needs a name and "http" or "handler".`);
      const written = [];
      if (a.tools_module) {
        const mod = p.mcp?.module || 'livedock/tools.mjs';
        if (!/^livedock\/[A-Za-z0-9_-]+\.mjs$/.test(mod)) throw new Error('The tools module must live at livedock/<name>.mjs.');
        p.mcp.module = mod;
        fs.mkdirSync(path.join(dir, 'livedock'), { recursive: true });
        fs.writeFileSync(insideFolder(dir, mod), a.tools_module);
        written.push(mod);
      }
      fs.writeFileSync(path.join(dir, 'livedock.json'), JSON.stringify(p, null, 2) + '\n');
      written.unshift('livedock.json');
      return { saved: written, tools: (p.mcp?.tools || []).map((t) => t.name), next: 'Publish again (livedock_publish) for the tools to take effect.' };
    }
    case 'livedock_publish': {
      const dir = resolveFolder(a.folder);
      let p = loadLiveDockJson(dir);
      let created = false;
      if (!p) { p = detect(dir).project; fs.writeFileSync(path.join(dir, 'livedock.json'), JSON.stringify(p, null, 2) + '\n'); created = true; }
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'livedock-'));
      try {
        const persistent = (p.persistent || []).map((d) => './' + String(d).replace(/^\.?\/*/, '').replace(/\/+$/, ''));
        const exclude = [...DEFAULT_EXCLUDES, ...persistent, ...(p.exclude || []).map((e) => (e.includes('*') || e.startsWith('./') ? e : './' + e.replace(/^\/+/, '')))];
        const codeFile = path.join(tmp, 'code.tgz');
        const codeBytes = await tarGz(dir, codeFile, { exclude });
        const up = await call('PUT', '/api/uploads', fs.readFileSync(codeFile), { raw: true });
        let dataId = null, dataBytes = 0;
        if (a.copy_data) {
          const present = persistent.filter((d) => fs.existsSync(path.join(dir, d)));
          if (present.length) {
            const dataFile = path.join(tmp, 'data.tgz');
            // ./data/... lands in the server's data folder as data/..., where the app expects it
            dataBytes = await tarGz(dir, dataFile, { include: present, exclude: ['.DS_Store'] });
            dataId = (await call('PUT', '/api/uploads', fs.readFileSync(dataFile), { raw: true })).upload_id;
          }
        }
        const r = await call('POST', `/api/apps/${encodeURIComponent(p.name)}/publish`, { env: 'prod', livedock_json: p, upload_id: up.upload_id, data_upload_id: dataId });
        const job = await waitForJob(r.job);
        return { app: p.name, createdLiveDockJson: created || undefined, uploaded: `${Math.round(codeBytes / 1024)} KB code${dataId ? `, ${Math.round(dataBytes / 1024)} KB data` : ''}`, dashboard: r.dashboard, ...job };
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    }
    case 'livedock_job_status': return waitForJob(a.job_id, 60000);
    case 'livedock_list_apps': return (await call('GET', '/api/apps')).items;
    case 'livedock_status': {
      const r = await call('GET', `/api/apps/${encodeURIComponent(a.app)}/status`);
      const live = r.prod?.published ? r.prod : r.dev?.published ? r.dev : { published: false };
      return { app: a.app, ...live, pendingApprovals: r.pending };
    }
    case 'livedock_logs': {
      const st = await call('GET', `/api/apps/${encodeURIComponent(a.app)}/status`);
      const e = st.prod?.published ? 'prod' : st.dev?.published ? 'dev' : 'prod';
      return (await call('GET', `/api/apps/${encodeURIComponent(a.app)}/${e}/logs?lines=120`)).text;
    }
    case 'livedock_open_dashboard': {
      const url = `${SERVER}/app${a.app ? `#/app/${encodeURIComponent(a.app)}` : ''}`;
      openBrowser(url);
      return { opened: url };
    }
    default: throw new Error(`Unknown tool ${name}`);
  }
}

function out(m) { process.stdout.write(JSON.stringify(m) + '\n'); }
// ---------- the published apps' own tools ----------
// The apps' tools (e.g. accounting__create_client) live on livedock.app, behind the
// same sign-in. Listing them here means a desktop user needs nothing but this extension.
// Every call still goes through livedock.app, so permissions, approvals and the log apply.
const LOCAL = new Set(TOOLS.map((t) => t.name));
let remote = { at: 0, tools: [], sig: '' };
async function cloudMcp(method, params) {
  const tok = readToken();
  if (!tok?.token) return null;
  const r = await fetch(`${SERVER}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${tok.token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(method === 'tools/call' ? 60000 : 10000),
  });
  if (r.status === 401) throw new Error('Your LiveDock sign-in expired or was disconnected. Use livedock_sign_in again.');
  const data = await r.json().catch(() => null);
  if (!data) throw new Error(`LiveDock answered ${r.status}`);
  if (data.error) throw new Error(data.error.message || 'LiveDock error');
  return data.result;
}
async function appTools(force = false) {
  if (!APP_TOOLS) return [];
  if (!force && Date.now() - remote.at < 30000) return remote.tools;
  try {
    const r = await cloudMcp('tools/list', {});
    // keep the apps' tools plus the approval helpers this extension doesn't have itself
    // If the user also added LiveDock as a connector (for their phone), Claude already
    // has these tools from there; livedock.app says so and we list none, to avoid doubles.
    const tools = r?.connectorActive ? [] : (r?.tools || []).filter((t) => !LOCAL.has(t.name));
    remote = { at: Date.now(), tools, sig: tools.map((t) => t.name + (t.description || '').length).sort().join(',') };
  } catch {
    remote.at = Date.now(); // offline or signed out: keep what we had, try again later
  }
  return remote.tools;
}
// Tell Claude when the list changed (a new app was published, a tool was switched off…).
async function refreshAppTools() {
  const before = remote.sig;
  await appTools(true);
  if (remote.sig !== before) out({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' });
}
const CHANGES_TOOLS = new Set(['livedock_sign_in', 'livedock_publish', 'livedock_job_status']);

// ---------- MCP over stdio ----------
const rl = readline.createInterface({ input: process.stdin });

rl.on('line', async (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params = {} } = msg;
  const reply = (result) => id !== undefined && id !== null && out({ jsonrpc: '2.0', id, result });
  try {
    if (method === 'initialize') {
      return reply({
        protocolVersion: params.protocolVersion || '2025-06-18',
        capabilities: { tools: { listChanged: true } },
        serverInfo: { name: 'livedock', version: VERSION },
        instructions: 'LiveDock publishes apps from this computer so they run online and Claude can keep using them. Typical flow: livedock_find_projects (if the folder is unclear) → livedock_publish (copy_data true the first time if the app keeps data) → share the address. Each app has one live version; the user tries changes on their own computer first, and publishing again makes them live (with a backup and automatic fallback). If the app has no MCP tools yet, offer to add them: read the code with livedock_read_project / livedock_read_file, then livedock_save_config, then publish again. If a call says "not signed in", use livedock_sign_in. Tools named <app>__<tool> act inside a published app (e.g. accounting__create_client). If one returns pending_approval, ask the user to approve it in the LiveDock dashboard, then check with that app\'s livedock_check_request tool. Permissions, approvals, backups and domains are in the LiveDock dashboard (livedock_open_dashboard).',
      });
    }
    if (method === 'notifications/initialized') return;
    if (method === 'ping') return reply({});
    if (method === 'tools/list') return reply({ tools: [...TOOLS, ...(await appTools())] });
    if (method === 'tools/call') {
      const name = params.name;
      if (!LOCAL.has(name)) {
        // an app tool: pass it to livedock.app, which applies permissions and approvals
        try {
          const r = await cloudMcp('tools/call', { name, arguments: params.arguments || {} });
          if (!r) return reply({ content: [{ type: 'text', text: 'Error: Not signed in to LiveDock yet. Use livedock_sign_in first.' }], isError: true });
          return reply(r);
        } catch (e) {
          return reply({ content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true });
        }
      }
      try {
        const r = await run(name, params.arguments || {});
        reply({ content: [{ type: 'text', text: typeof r === 'string' ? r : JSON.stringify(r, null, 1) }] });
      } catch (e) {
        reply({ content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true });
      }
      if (CHANGES_TOOLS.has(name)) refreshAppTools().catch(() => {});
      return;
    }
    if (id !== undefined) out({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (e) {
    if (id !== undefined) out({ jsonrpc: '2.0', id, error: { code: -32603, message: e.message } });
  }
});
