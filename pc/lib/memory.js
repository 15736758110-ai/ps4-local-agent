'use strict';
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const MEMORY_FILE = path.join(DATA_DIR, 'memory.json');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function load() {
  ensureDir();
  if (!fs.existsSync(MEMORY_FILE)) {
    return { facts: [], sessions: {} };
  }
  try {
    return JSON.parse(fs.readFileSync(MEMORY_FILE, 'utf8'));
  } catch (e) {
    return { facts: [], sessions: {} };
  }
}

function save(data) {
  ensureDir();
  fs.writeFileSync(MEMORY_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9\u4e00-\u9fa5]+/)
    .filter(Boolean);
}

const memory = {
  addFact(text, meta = {}) {
    const data = load();
    const fact = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      text: String(text).trim(),
      createdAt: new Date().toISOString(),
      ...meta
    };
    data.facts.unshift(fact);
    const cfg = require('../config.json');
    const max = (cfg.memory && cfg.memory.maxFacts) || 200;
    data.facts = data.facts.slice(0, max);
    save(data);
    return fact;
  },

  recall(query, topK = 6) {
    const data = load();
    const qTokens = new Set(tokenize(query));
    if (qTokens.size === 0) return [];
    const scored = data.facts.map((f) => {
      const t = new Set(tokenize(f.text));
      let score = 0;
      qTokens.forEach((q) => { if (t.has(q)) score += 1; });
      return { fact: f, score };
    }).filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    return scored.slice(0, topK).map((x) => x.fact);
  },

  listFacts() {
    return load().facts;
  },

  removeFact(id) {
    const data = load();
    data.facts = data.facts.filter((f) => f.id !== id);
    save(data);
  },

  clearFacts() {
    const data = load();
    data.facts = [];
    save(data);
  },

  // 判断一句话是否值得进入长期记忆：只记稳定事实（身份/设备/偏好/账号等），
  // 普通寒暄、工具指令、一次性提问不入库，避免记忆被噪声填满。
  shouldRemember(text) {
    const t = String(text || '');
    if (t.length < 6) return false;
    const factHints = ['我是', '我叫', '我的', '我用', '我家', '我住', '记住', '偏好', '喜欢', '不爱', '讨厌', '账号', '密码', '地址', '电话', '手机', '电脑', '设备', '生日', '职业', '工作', '设置', '型号', '品牌'];
    const isFact = factHints.some((k) => t.includes(k));
    // 纯工具指令/一次性提问不记
    const cmdHints = ['调用', '工具', '告诉我', '列出', '抓取', '访问', '查询', '查一下', '多少', '是什么'];
    const looksLikeCmd = cmdHints.some((k) => t.includes(k));
    return isFact && !(looksLikeCmd && t.length < 24);
  },

  // 会话历史：按 sessionId 存消息轨迹（大脑无状态，每轮由主控全量带上）
  saveSession(sessionId, messages) {
    const data = load();
    data.sessions[sessionId] = messages;
    save(data);
  },

  loadSession(sessionId) {
    const data = load();
    return data.sessions[sessionId] || [];
  },

  listSessions() {
    return Object.keys(load().sessions);
  }
};

module.exports = memory;
