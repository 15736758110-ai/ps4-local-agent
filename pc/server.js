'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const llm = require('./lib/llm');
const tools = require('./lib/tools');
const memory = require('./lib/memory');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function publicIpv4() {
  const ifs = os.networkInterfaces();
  for (const name of Object.keys(ifs)) {
    for (const it of ifs[name]) {
      if (it.family === 'IPv4' && !it.internal && !/Tailscale|zt|ZeroTier/i.test(name)) {
        return it.address;
      }
    }
  }
  return '127.0.0.1';
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve) => {
    let chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const t = Buffer.concat(chunks).toString('utf8');
      try { resolve(t ? JSON.parse(t) : {}); } catch { resolve({}); }
    });
  });
}

const SYSTEM_PROMPT = [
  '你运行在一台 PC 的 Agent 执行端背后。PS4 上的本地模型是推理大脑，你通过工具调用在本机完成实际操作。',
  '可用工具由主控提供：系统信息、网页抓取、通用 HTTP 接口调用、目录列举。',
  '规则：优先调用工具获取真实信息，不要凭空编造；工具结果回填后再继续推理；遇到有风险的操作（删除、改系统、提权）先说明并等待确认。',
  '回复用简体中文，简洁直接。'
].join('\n');

// 组装一轮请求的消息序列
function buildMessages(sessionId, userText) {
  const history = memory.loadSession(sessionId);
  const recalled = memory.recall(userText, cfg.memory.recallTopK).map((f) => '- ' + f.text);
  const sys = SYSTEM_PROMPT + (recalled.length ? '\n\n长期记忆：\n' + recalled.join('\n') : '');
  const messages = [{ role: 'system', content: sys }, ...history];
  messages.push({ role: 'user', content: userText });
  return messages;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;

  try {
    // ---- 配置 ----
    if (p === '/api/config' && req.method === 'GET') return sendJson(res, 200, cfg);
    if (p === '/api/config' && req.method === 'POST') {
      const body = await readBody(req);
      Object.assign(cfg.llm, body.llm || {});
      Object.assign(cfg.tools, body.tools || {});
      fs.writeFileSync(path.join(ROOT, 'config.json'), JSON.stringify(cfg, null, 2));
      return sendJson(res, 200, cfg);
    }

    // ---- 后端健康 / 模型 ----
    if (p === '/api/health') {
      try {
        const h = await llm.health(cfg.llm.baseUrl, cfg.llm.apiKey);
        return sendJson(res, 200, h);
      } catch (e) {
        return sendJson(res, 200, { ok: false, error: e.message });
      }
    }
    if (p === '/api/models') {
      try {
        const m = await llm.listModels(cfg.llm.baseUrl, cfg.llm.apiKey);
        return sendJson(res, 200, m);
      } catch (e) {
        return sendJson(res, 200, { ok: false, error: e.message, models: [] });
      }
    }

    // ---- 记忆 ----
    if (p === '/api/memory' && req.method === 'GET') return sendJson(res, 200, { facts: memory.listFacts() });
    if (p === '/api/memory' && req.method === 'POST') {
      const b = await readBody(req);
      const f = memory.addFact(b.text, b.meta || {});
      return sendJson(res, 200, f);
    }
    const delMem = p.match(/^\/api\/memory\/([\w]+)$/);
    if (delMem && req.method === 'DELETE') {
      memory.removeFact(delMem[1]);
      return sendJson(res, 200, { ok: true });
    }

    // ---- 会话列表（侧边栏历史）----
    if (p === '/api/sessions' && req.method === 'GET') {
      const ids = memory.listSessions();
      const list = ids.map((id) => {
        const hist = memory.loadSession(id);
        const first = hist.find((m) => m.role === 'user');
        return { id, title: first ? String(first.content).slice(0, 24) : '未命名会话' };
      });
      return sendJson(res, 200, { sessions: list });
    }

    // 读取单个会话的历史消息（用于切换会话时回填界面）
    const oneSession = p.match(/^\/api\/sessions\/([\w-]+)$/);
    if (oneSession && req.method === 'GET') {
      const hist = memory.loadSession(oneSession[1]);
      return sendJson(res, 200, { messages: hist });
    }

    // ---- 扫码页（二维码图形 + 文字链接）----
    if (p === '/qr') {
      const ip = publicIpv4();
      const link = `http://${ip}:${cfg.server.port}/`;
      const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>扫码接入</title>
<style>
  body{font-family:system-ui,-apple-system,"Microsoft YaHei",sans-serif;max-width:420px;margin:36px auto;text-align:center;color:#1f2329}
  h2{font-size:20px}
  #qr{margin:18px 0}#qr img{width:220px;height:220px;border:1px solid #e5e7eb;border-radius:12px;padding:10px}
  a{color:#4f6ef7}p{color:#555;font-size:14px;line-height:1.7}
</style></head><body>
<h2>手机接入 Agent</h2>
<div id="qr"></div>
<p>在同一 Wi-Fi 下扫码直连；或手机浏览器打开：<br><a href="${link}">${link}</a></p>
<script src="/vendor/qrcode.js"></script>
<script>
  var link = ${JSON.stringify(link)};
  var qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  document.getElementById('qr').innerHTML = qr.createImgTag(6, 4);
</script>
</body></html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    // ---- 聊天（SSE Agent 循环）----
    if (p === '/api/chat' && req.method === 'POST') {
      const body = await readBody(req);
      const sessionId = body.sessionId || 'default';
      const userText = String(body.text || '').trim();
      if (!userText) return sendJson(res, 400, { error: '空消息' });

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
      });
      const sse = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

      const messages = buildMessages(sessionId, userText);
      const toolsDef = tools.definitions();
      const MAX_ROUNDS = 8;
      let finalText = '';

      try {
        for (let round = 0; round < MAX_ROUNDS; round++) {
          const out = await llm.chat({
            cfg: cfg.llm,
            messages,
            tools: toolsDef,
            onToken: (t) => { sse('token', { text: t }); finalText += t; }
          });

          if (out.reasoning) sse('reasoning', { text: out.reasoning });

          if (!out.toolCalls || !out.toolCalls.length) {
            messages.push({ role: 'assistant', content: out.content });
            break;
          }

          // 执行每个工具调用并回填
          messages.push({ role: 'assistant', content: out.content || '', tool_calls: out.toolCalls });
          for (const tc of out.toolCalls) {
            let args = {};
            try { args = JSON.parse(tc.function.arguments || '{}'); } catch { args = {}; }
            sse('tool_start', { name: tc.function.name, args });
            const r = await tools.execute(tc.function.name, args);
            sse('tool_result', { name: tc.function.name, ok: r.ok, output: r.output });
            messages.push({
              role: 'tool',
              tool_call_id: tc.id,
              name: tc.function.name,
              content: r.output
            });
          }
        }

        // 落会话历史 + 抽取稳定事实记忆（寒暄/工具指令不入长期记忆）
        memory.saveSession(sessionId, messages);
        if (memory.shouldRemember(userText)) memory.addFact(userText, { type: 'user_input' });

        sse('done', { text: finalText, rounds: MAX_ROUNDS });
      } catch (e) {
        sse('error', { message: e.message });
      }
      res.end();
      return;
    }

    // ---- 静态文件 ----
    let filePath = path.join(PUBLIC, decodeURIComponent(p === '/' ? 'index.html' : p));
    if (!filePath.startsWith(PUBLIC)) filePath = path.join(PUBLIC, 'index.html');
    fs.readFile(filePath, (err, data) => {
      if (err) { res.writeHead(404); return res.end('404'); }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(data);
    });
  } catch (e) {
    sendJson(res, 500, { error: e.message });
  }
});

server.listen(cfg.server.port, cfg.server.host, () => {
  const ip = publicIpv4();
  console.log(`Local Agent PC 已启动: http://127.0.0.1:${cfg.server.port}  局域网: http://${ip}:${cfg.server.port}`);
});
