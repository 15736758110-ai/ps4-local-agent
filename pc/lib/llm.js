'use strict';
const http = require('http');
const https = require('https');
const { URL } = require('url');

// 通用 OpenAI 兼容客户端：对接 PS4 Garlic LLM，也可指向云端/其他本地后端
function request(method, urlStr, body, apiKey, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const lib = u.protocol === 'https:' ? https : http;
    const payload = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers['Authorization'] = 'Bearer ' + apiKey;
    if (payload) headers['Content-Length'] = Buffer.byteLength(payload);

    const req = lib.request(
      { hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: u.pathname + u.search, method, headers },
      (res) => {
        let chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode >= 400) {
            const err = new Error('LLM HTTP ' + res.statusCode + ': ' + text.slice(0, 300));
            err.statusCode = res.statusCode;
            return reject(err);
          }
          resolve({ status: res.statusCode, text });
        });
      }
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error('请求超时')));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

const llm = {
  // 获取模型列表（Garlic: GET /v1/models）
  async listModels(baseUrl, apiKey) {
    const base = baseUrl.replace(/\/+$/, '');
    const r = await request('GET', base + '/models', null, apiKey, 3000);
    try { return JSON.parse(r.text); } catch { return { raw: r.text }; }
  },

  async health(baseUrl, apiKey) {
    const base = baseUrl.replace(/\/+$/, '');
    try {
      const r = await request('GET', base.replace(/\/v1$/, '') + '/health', null, apiKey, 3000);
      return JSON.parse(r.text);
    } catch (e) {
      return { ok: false, error: e.message };
    }
  },

  // 单次对话；onToken 用于流式回推前端
  async chat({ cfg, messages, tools, onToken, signal }) {
    const base = cfg.baseUrl.replace(/\/+$/, '');
    const body = {
      messages,
      temperature: cfg.temperature ?? 0.7,
      max_tokens: cfg.maxTokens ?? 1024,
      stream: true
    };
    if (cfg.model) body.model = cfg.model;
    if (tools && tools.length) {
      body.tools = tools;
      body.tool_choice = 'auto';
    }
    if (cfg.enableThinking) {
      body.chat_template_kwargs = { enable_thinking: true };
    }

    const payload = JSON.stringify(body);
    const u = new URL(base + '/chat/completions');
    const lib = u.protocol === 'https:' ? https : http;

    return new Promise((resolve, reject) => {
      const headers = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) };
      if (cfg.apiKey) headers['Authorization'] = 'Bearer ' + cfg.apiKey;

      const req = lib.request(
        { hostname: u.hostname, port: u.port || 80, path: u.pathname, method: 'POST', headers },
        (res) => {
          if (res.statusCode >= 400) {
            let chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => reject(new Error('LLM HTTP ' + res.statusCode + ': ' + Buffer.concat(chunks).toString().slice(0, 300))));
            return;
          }

          let content = '';
          let reasoning = '';
          const toolCalls = [];
          let buf = '';

          res.on('data', (c) => {
            buf += c.toString('utf8');
            const lines = buf.split('\n');
            buf = lines.pop();
            for (const line of lines) {
              const s = line.trim();
              if (!s || !s.startsWith('data:')) continue;
              const data = s.slice(5).trim();
              if (data === '[DONE]') continue;
              let json;
              try { json = JSON.parse(data); } catch { continue; }
              const delta = json.choices && json.choices[0] && json.choices[0].delta;
              if (!delta) continue;
              if (delta.content) {
                content += delta.content;
                if (onToken) onToken(delta.content);
              }
              if (delta.reasoning_content) reasoning += delta.reasoning_content;
              if (delta.tool_calls) {
                for (const tc of delta.tool_calls) {
                  const idx = tc.index || 0;
                  if (!toolCalls[idx]) toolCalls[idx] = { id: tc.id || '', type: 'function', function: { name: '', arguments: '' } };
                  if (tc.id) toolCalls[idx].id = tc.id;
                  if (tc.function) {
                    if (tc.function.name) toolCalls[idx].function.name += tc.function.name;
                    if (tc.function.arguments) toolCalls[idx].function.arguments += tc.function.arguments;
                  }
                }
              }
            }
          });

          res.on('end', () => {
            resolve({ content, reasoning, toolCalls: toolCalls.filter(Boolean) });
          });
        }
      );
      req.setTimeout(30000, () => req.destroy(new Error('请求超时')));
      req.on('error', reject);
      if (signal) signal.addEventListener('abort', () => req.destroy());
      req.write(payload);
      req.end();
    });
  }
};

module.exports = llm;
