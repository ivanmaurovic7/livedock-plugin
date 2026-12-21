// Copied from lib/project.js (the extension ships without the rest of LiveDock).
// livedock.json: the app's own LiveDock settings (kept in the app's folder).
import fs from 'node:fs';
import path from 'node:path';

export const FILE = 'livedock.json';
export const PORTS = { prod: 10000, dev: 10001 };
export const ENVS = ['dev', 'prod'];

export function loadProject(dir) {
  let file = path.join(dir, FILE);
  if (!fs.existsSync(file) && fs.existsSync(path.join(dir, 'hatch.json'))) file = path.join(dir, 'hatch.json'); // name before the rename
  if (!fs.existsSync(file)) {
    const e = new Error(`No ${FILE} in ${dir}. Run "livedock init" there first.`);
    e.code = 'NO_PROJECT';
    throw e;
  }
  const p = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!p.name || !/^[a-z][a-z0-9-]{1,30}$/.test(p.name)) {
    throw new Error(`"name" in ${FILE} must be 2–31 lowercase letters, digits or dashes, starting with a letter.`);
  }
  p.mcp = p.mcp || { tools: [] };
  p.mcp.tools = p.mcp.tools || [];
  return p;
}

export function saveProject(dir, project) {
  fs.writeFileSync(path.join(dir, FILE), JSON.stringify(project, null, 2) + '\n');
}

export function toolMode(tool, env) {
  if (tool[env]) return tool[env];
  return tool.access === 'write' && env === 'prod' ? 'approval' : 'on';
}

function readIf(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch { return null; }
}

/** Looks at a folder and proposes a livedock.json. Returns { project, notes }. */
export function detect(dir) {
  const notes = [];
  const base = path.basename(path.resolve(dir));
  const name = base.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/^(\d)/, 'app-$1').slice(0, 30) || 'app';
  const project = { name, runtime: 'node', start: '', port: 3000, portEnv: 'PORT', persistent: [], exclude: [], region: 'fra1', size: 's-1vcpu-1gb', mcp: { name: base, instructions: '', tools: [] } };

  const pkgRaw = readIf(path.join(dir, 'package.json'));
  const dockerfile = readIf(path.join(dir, 'Dockerfile'));
  const reqs = readIf(path.join(dir, 'requirements.txt'));
  let serverSrc = '';

  if (dockerfile) {
    project.runtime = 'docker';
    const m = /EXPOSE\s+(\d+)/i.exec(dockerfile);
    if (m) project.port = Number(m[1]);
    delete project.start;
    notes.push('Found a Dockerfile, so LiveDock will build it as it is.');
  } else if (pkgRaw) {
    const pkg = JSON.parse(pkgRaw);
    project.runtime = 'node';
    const candidates = [pkg.main, 'server.js', 'index.js', 'app.js', 'src/server.js', 'src/index.js'].filter(Boolean);
    const entry = candidates.find((f) => fs.existsSync(path.join(dir, f)));
    project.start = pkg.scripts?.start ? 'npm start' : entry ? `node ${entry}` : 'npm start';
    serverSrc = entry ? readIf(path.join(dir, entry)) || '' : '';
    if (pkg.scripts?.build) notes.push('package.json has a "build" script; LiveDock runs it during publishing.');
    project.build = pkg.scripts?.build ? 'npm run build' : undefined;
  } else if (reqs || fs.existsSync(path.join(dir, 'pyproject.toml'))) {
    project.runtime = 'python';
    const entry = ['app.py', 'main.py', 'server.py'].find((f) => fs.existsSync(path.join(dir, f)));
    serverSrc = entry ? readIf(path.join(dir, entry)) || '' : '';
    if (/fastapi/i.test(reqs || '') && entry) project.start = `uvicorn ${entry.replace('.py', '')}:app --host 127.0.0.1 --port $PORT`;
    else if (/flask/i.test(reqs || '') && entry) project.start = `gunicorn -b 127.0.0.1:$PORT ${entry.replace('.py', '')}:app`;
    else project.start = entry ? `python ${entry}` : 'python app.py';
    project.port = 8000;
  } else if (fs.existsSync(path.join(dir, 'index.html'))) {
    project.runtime = 'static';
    delete project.start;
    notes.push('Looks like a static site (index.html, no server).');
  } else {
    notes.push('Could not tell what kind of app this is. Edit "runtime" and "start" in livedock.json.');
  }

  if (serverSrc) {
    const m = /(?:PORT\s*\)?\s*\|\|\s*|listen\(\s*)(\d{2,5})/.exec(serverSrc);
    if (m) project.port = Number(m[1]);
    if (!/process\.env\.PORT|os\.environ.*PORT|getenv\(.PORT/.test(serverSrc) && project.runtime !== 'static') {
      notes.push(`The server doesn't seem to read the PORT variable. LiveDock runs dev and prod side by side, so the app must listen on $PORT.`);
    }
    if (/sqlite/i.test(serverSrc)) notes.push('Uses SQLite: make sure the database file is inside a "persistent" folder.');
  }
  for (const d of ['data', 'uploads', 'storage', 'db', 'database']) {
    if (fs.existsSync(path.join(dir, d)) && fs.statSync(path.join(dir, d)).isDirectory()) project.persistent.push(d);
  }
  if (project.persistent.length) notes.push(`Folders kept between deploys: ${project.persistent.join(', ')}.`);
  if (!project.build) delete project.build;
  notes.push('No MCP tools yet: add them under "mcp.tools" (Claude can write them for you).');
  return { project, notes };
}

/** The config the gateway on the server reads for one app environment. */
export function gatewayConfig({ project, env, hosts, codeDir, connectorPasswordHash, release, publicUrl }) {
  const tools = project.mcp.tools.map((t) => ({ ...t, [env]: toolMode(t, env) }));
  return {
    app: project.name,
    env,
    hosts,
    publicUrl,
    release,
    upstream: `http://127.0.0.1:${PORTS[env]}`,
    codeDir,
    connectorPasswordHash,
    mcp: { name: project.mcp.name || project.name, instructions: project.mcp.instructions || '', module: project.mcp.module, tools },
  };
}

export function defaultHosts(name, ip) {
  const dashed = ip.replace(/\./g, '-');
  return { prod: `${name}.${dashed}.sslip.io`, dev: `dev-${name}.${dashed}.sslip.io` };
}
