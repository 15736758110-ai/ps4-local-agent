'use strict';

const $ = (id) => document.getElementById(id);
let sessionId = localStorage.getItem('agent_session') || 'default';
localStorage.setItem('agent_session', sessionId);

const chat = $('chat');
const emptyState = $('emptyState');
const sessionList = $('sessionList');

// ---------- 工具与消息渲染 ----------
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function addMsg(role, text) {
  emptyState && emptyState.remove();
  const div = document.createElement('div');
  div.className = 'msg ' + role;
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;
  if (role === 'assistant') {
    const av = document.createElement('div');
    av.className = 'avatar'; av.textContent = '🧄';
    div.appendChild(av);
  }
  div.appendChild(bubble);
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
  return bubble;
}

function addToolCard(name, args, ok, output) {
  const card = document.createElement('div');
  card.className = 'tool-card';
  card.innerHTML = `<div class="t-head"><span>🔧 ${escapeHtml(name)}</span><span>${ok ? '✅' : '⚠️'}</span></div>
    <pre>${escapeHtml(JSON.stringify(args, null, 2))}</pre>
    ${output ? `<pre>${escapeHtml(output)}</pre>` : ''}`;
  chat.appendChild(card);
  chat.scrollTop = chat.scrollHeight;
  return card;
}

function addThinkCard(text) {
  const el = document.createElement('details');
  el.className = 'think-card';
  el.innerHTML = `<summary>💭 思考过程</summary><pre>${escapeHtml(text)}</pre>`;
  chat.appendChild(el);
  chat.scrollTop = chat.scrollHeight;
  return el;
}

// ---------- 配置与状态 ----------
async function loadConfig() {
  const r = await fetch('/api/config');
  return r.json();
}

async function refreshStatus() {
  try {
    const h = await fetch('/api/health').then((r) => r.json());
    const dot = $('connDot');
    if (h && (h.busy === false || h.status === 'ok' || h.statusCode)) {
      dot.className = 'dot on'; $('connText').textContent = '已连接';
    } else {
      dot.className = 'dot off'; $('connText').textContent = '后端未响应';
    }
  } catch {
    $('connDot').className = 'dot off'; $('connText').textContent = '后端未响应';
  }
  try {
    const m = await fetch('/api/models').then((r) => r.json());
    const list = m.data || m.models || [];
    if (list.length) $('modelText').textContent = list.map((x) => x.id || x.name).join(', ');
  } catch {}
}

// ---------- 会话列表 ----------
async function loadSessions() {
  const r = await fetch('/api/sessions').then((x) => x.json());
  sessionList.innerHTML = '';
  (r.sessions || []).forEach((s) => {
    const btn = document.createElement('button');
    btn.className = 'btn session-item' + (s.id === sessionId ? ' active' : '');
    btn.textContent = s.title;
    btn.onclick = () => switchSession(s.id);
    sessionList.appendChild(btn);
  });
}

async function renderHistory(id) {
  const r = await fetch('/api/sessions/' + id).then((x) => x.json());
  chat.innerHTML = '';
  const msgs = r.messages || [];
  msgs.forEach((m) => {
    if (m.role === 'user' || m.role === 'assistant') {
      if (m.content) addMsg(m.role, m.content);
    }
  });
  if (!msgs.length) chat.appendChild(emptyState);
}

async function switchSession(id) {
  sessionId = id;
  localStorage.setItem('agent_session', id);
  await renderHistory(id);
  loadSessions();
  toggleSidebar(false);
}

// ---------- 聊天 ----------
async function send() {
  const input = $('input');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  addMsg('user', text);

  const assistantBubble = addMsg('assistant', '');
  let thinkingEl = null;
  let toolCards = {};

  const resp = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, text })
  });

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.startsWith('event:')) continue;
      const evt = line.slice(6).trim();
      const dataLine = lines[i + 1];
      if (!dataLine || !dataLine.startsWith('data:')) continue;
      let data = {};
      try { data = JSON.parse(dataLine.slice(5).trim()); } catch {}

      if (evt === 'token') {
        assistantBubble.textContent += data.text || '';
      } else if (evt === 'reasoning') {
        if (!thinkingEl) thinkingEl = addThinkCard('');
        thinkingEl.querySelector('pre').textContent += data.text || '';
      } else if (evt === 'tool_start') {
        toolCards[data.name] = addToolCard(data.name, data.args, true, '执行中…');
      } else if (evt === 'tool_result') {
        const card = toolCards[data.name];
        if (card) card.querySelector('pre:last-child').textContent = data.output || '';
      } else if (evt === 'error') {
        assistantBubble.textContent += '\n⚠️ ' + (data.message || '错误');
      }
      chat.scrollTop = chat.scrollHeight;
    }
  }
  loadSessions();
}

// ---------- 设置 ----------
async function openSettings() {
  const cfg = await loadConfig();
  $('cfgBaseUrl').value = cfg.llm.baseUrl || '';
  $('cfgApiKey').value = cfg.llm.apiKey || '';
  $('cfgModel').value = cfg.llm.model || '';
  $('cfgTemp').value = cfg.llm.temperature ?? 0.7;
  $('settingsModal').classList.add('show');
}

async function saveSettings() {
  const body = {
    llm: {
      baseUrl: $('cfgBaseUrl').value.trim(),
      apiKey: $('cfgApiKey').value.trim(),
      model: $('cfgModel').value.trim(),
      temperature: parseFloat($('cfgTemp').value) || 0.7
    }
  };
  await fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  $('settingsModal').classList.remove('show');
  refreshStatus();
}

// ---------- 记忆 ----------
async function openMemory() {
  const r = await fetch('/api/memory').then((x) => x.json());
  const list = $('memoryList');
  list.innerHTML = '';
  (r.facts || []).forEach((f) => {
    const item = document.createElement('div');
    item.className = 'memory-item';
    item.innerHTML = `<span>${escapeHtml(f.text)}</span><button data-id="${f.id}">删除</button>`;
    item.querySelector('button').onclick = async () => {
      await fetch('/api/memory/' + f.id, { method: 'DELETE' });
      openMemory();
    };
    list.appendChild(item);
  });
  $('memoryModal').classList.add('show');
}

// ---------- 事件绑定 ----------
function toggleSidebar(open) { document.body.classList.toggle('sidebar-open', open); }
$('btnMenu').onclick = () => toggleSidebar(!document.body.classList.contains('sidebar-open'));
$('sidebarMask').onclick = () => toggleSidebar(false);

$('btnSend').onclick = send;
$('input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
});
$('btnNewChat').onclick = () => {
  sessionId = 's' + Date.now();
  localStorage.setItem('agent_session', sessionId);
  chat.innerHTML = '';
  chat.appendChild(emptyState);
  loadSessions();
};
$('btnSettings').onclick = openSettings;
$('btnCancelSettings').onclick = () => $('settingsModal').classList.remove('show');
$('btnSaveSettings').onclick = saveSettings;
$('btnMemory').onclick = openMemory;
document.querySelectorAll('.modal-mask').forEach((m) => m.addEventListener('click', (e) => {
  if (e.target === m) m.classList.remove('show');
}));

refreshStatus();
loadSessions();
setInterval(refreshStatus, 15000);
