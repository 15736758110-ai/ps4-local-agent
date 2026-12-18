'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { URL } = require('url');

function httpGet(urlStr, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request({ hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: u.pathname + u.search, method: 'GET' }, (res) => {
      let chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8'), headers: res.headers }));
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => { req.destroy(new Error('请求超时')); });
    req.end();
  });
}

function stripHtml(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

const tools = [
  {
    name: 'system_info',
    description: '读取本机系统信息：操作系统、CPU、内存、主机名、运行时长。只读，不改动系统。',
    parameters: { type: 'object', properties: {} },
    async handler() {
      const info = {
        os: `${os.type()} ${os.release()}`,
        cpu: os.cpus()[0] ? os.cpus()[0].model : '未知',
        cores: os.cpus().length,
        memoryGB: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
        freeMemoryGB: Math.round((os.freemem() / 1024 ** 3) * 10) / 10,
        hostname: os.hostname(),
        uptimeHours: Math.round(os.uptime() / 3600)
      };
      return { ok: true, output: JSON.stringify(info, null, 2), data: info };
    }
  },
  {
    name: 'fetch_url',
    description: '访问一个网页并提取正文文本（GET 请求）。用于读取资料、页面内容。',
    parameters: {
      type: 'object',
      required: ['url'],
      properties: {
        url: { type: 'string', description: '要访问的网页地址' }
      }
    },
    async handler(args) {
      const r = await httpGet(args.url, 10000);
      const text = stripHtml(r.body).slice(0, 6000);
      return { ok: true, output: `[${r.status}] ${args.url}\n\n${text}`, data: { status: r.status, text } };
    }
  },
  {
    name: 'http_request',
    description: '通用 HTTP/REST 接口调用：可指定 method、url、请求头、JSON 请求体。用于对接任意第三方 API。',
    parameters: {
      type: 'object',
      required: ['method', 'url'],
      properties: {
        method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] },
        url: { type: 'string' },
        headers: { type: 'object', description: '请求头键值对' },
        body: { type: 'string', description: 'JSON 请求体字符串（可选）' }
      }
    },
    async handler(args) {
      const u = new URL(args.url);
      const lib = u.protocol === 'https:' ? https : http;
      const payload = args.body ? args.body : null;
      const headers = Object.assign({ 'Content-Type': 'application/json' }, args.headers || {});
      if (payload) headers['Content-Length'] = Buffer.byteLength(payload);
      const result = await new Promise((resolve, reject) => {
        const req = lib.request({ hostname: u.hostname, port: u.port || 80, path: u.pathname + u.search, method: args.method, headers }, (res) => {
          let chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8').slice(0, 6000) }));
        });
        req.on('error', reject);
        req.setTimeout(10000, () => req.destroy(new Error('请求超时')));
        if (payload) req.write(payload);
        req.end();
      });
      return { ok: true, output: `[${result.status}] ${args.method} ${args.url}\n${result.body}`, data: result };
    }
  },
  {
    name: 'list_files',
    description: '列出本机指定目录下的文件和子目录（仅限当前用户目录内）。',
    parameters: {
      type: 'object',
      required: ['path'],
      properties: { path: { type: 'string', description: '目录绝对路径' } }
    },
    async handler(args) {
      const home = os.homedir();
      const target = path.resolve(args.path);
      if (!target.startsWith(home)) {
        return { ok: false, output: '拒绝访问：路径不在当前用户目录内' };
      }
      const entries = fs.readdirSync(target, { withFileTypes: true }).slice(0, 200).map((e) => ({
        name: e.name,
        type: e.isDirectory() ? 'dir' : 'file'
      }));
      return { ok: true, output: `${target}\n` + entries.map((e) => `${e.type === 'dir' ? '📁' : '📄'} ${e.name}`).join('\n'), data: entries };
    }
  }
];

const registry = {
  definitions() {
    return tools.map((t) => ({
      type: 'function',
      function: { name: t.name, description: t.description, parameters: t.parameters }
    }));
  },
  async execute(name, args) {
    const t = tools.find((x) => x.name === name);
    if (!t) return { ok: false, output: '未知工具: ' + name };
    try {
      return await t.handler(args || {});
    } catch (e) {
      return { ok: false, output: '工具执行失败: ' + e.message };
    }
  },
  has(name) { return !!tools.find((x) => x.name === name); }
};

module.exports = registry;
