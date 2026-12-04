import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCandidateBrainDirs, getPluginPaths } from '../../lib/paths.mjs';
import { createSettingsStore } from '../../lib/settings.mjs';
import { createEmptyUsage, getConversationUsage } from '../../lib/transcript-parser.mjs';
import { enrichUsageWithTelemetry } from '../../lib/ls-telemetry.mjs';
import { getUsageHistoryReport } from '../../lib/usage-history.mjs';
import { getRehydrateStatus, setRehydrateEnabled } from '../../lib/rehydrate-manager.mjs';
import { getPlanningStatus, setPlanningForConversation } from '../../lib/planning-manager.mjs';
import { configureClientLaunchers, getManualLaunchHint } from '../../lib/launcher.mjs';
import { createMarketService } from '../../lib/market-service.mjs';
import { startCdpInjectionHost } from '../../lib/cdp-host.mjs';
import { createDesktopBarManager } from '../../lib/desktop-bar.mjs';
import { renderSidecarDashboardHtml } from '../../lib/dashboard-ui.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..', '..');

/**
 * 读取宿主 Sidecar SDK preload.js（保证右侧辅助面板原生桥接能力可用）
 */
function loadSidecarPreloadJs() {
  const candidates = [
    process.env.ANTIGRAVITY_APP_DATA_DIR &&
      path.join(process.env.ANTIGRAVITY_APP_DATA_DIR, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
    path.join(os.homedir(), '.gemini', 'antigravity', 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
  ].filter(Boolean);

  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        return fs.readFileSync(file, 'utf8');
      }
    } catch {
      // 忽略单个路径读取失败
    }
  }
  return '';
}

/**
 * 读取 HTTP JSON 请求体（限制最大 8 KB）
 */
function readRequestJson(req, maxBytes = 2621440) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > maxBytes) {
        req.destroy();
        reject(new Error('请求体超出上限'));
      }
    });
    req.on('end', () => {
      if (!body.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('JSON 格式无效'));
      }
    });
    req.on('error', reject);
  });
}

/**
 * 启动本地运行态控制端口（供 install/uninstall/status 脚本查询健康度与平滑卸载）
 */
async function startRuntimeControlServer(runtimeDir, version, cdpHost, hooks = {}) {
  fs.mkdirSync(runtimeDir, { recursive: true });

  // 清理已退出进程的陈旧记录文件
  for (const name of fs.readdirSync(runtimeDir)) {
    const m = name.match(/^(\d+)-[a-f0-9]+\.json$/);
    if (!m) continue;
    const pid = Number(m[1]);
    if (pid && pid !== process.pid) {
      let alive = true;
      try {
        process.kill(pid, 0);
      } catch (err) {
        if (err?.code === 'ESRCH') alive = false;
      }
      if (!alive) {
        try {
          fs.unlinkSync(path.join(runtimeDir, name));
        } catch {}
      }
    }
  }

  const secretToken = crypto.randomBytes(20).toString('hex');
  const recordFile = path.join(runtimeDir, `${process.pid}-${crypto.randomBytes(6).toString('hex')}.json`);

  const server = http.createServer(async (req, res) => {
    if (req.headers.authorization !== `Bearer ${secretToken}`) {
      res.writeHead(403).end();
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      const health = await cdpHost.getHealth();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ id: 'context-ring', version, ...health }));
      return;
    }

    if (req.method === 'POST' && req.url === '/detach') {
      hooks.onStop?.();
      await cdpHost.stop({ removeWidgets: true });
      try {
        fs.unlinkSync(recordFile);
      } catch {}
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      setTimeout(() => process.exit(0), 120).unref();
      return;
    }

    if (typeof hooks.onRoute === 'function') {
      const handled = await hooks.onRoute(req, res);
      if (handled) return;
    }

    res.writeHead(404).end();
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  fs.writeFileSync(
    recordFile,
    JSON.stringify({ id: 'context-ring', version, pid: process.pid, port, token: secretToken }),
    { mode: 0o600 }
  );

  return {
    port,
    token: secretToken,
    async closeControl() {
      hooks.onStop?.();
      try {
        fs.unlinkSync(recordFile);
      } catch {}
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

/**
 * Sidecar 主启动流程
 */
async function main() {
  const paths = getPluginPaths(os.homedir());
  const pkgJson = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'package.json'), 'utf8'));
  const version = pkgJson.version || '1.0.0';
  const knownDistrosFile = path.join(PLUGIN_ROOT, '.wsl-distros.json');

  const settingsStore = createSettingsStore(paths.dataDir);
  const marketService = createMarketService({ dataDir: paths.dataDir });
  let desktopBarManager = null;
  let previewSeq = 0;
  let previewMood = '';
  let previewBubble = '';

  function triggerDesktopBarPreview(mood = 'success') {
    const clean = ['idle', 'thinking', 'success', 'fail'].includes(mood) ? mood : 'success';
    const isCat = settingsStore.get().petPreset !== 'tieshankao';
    const name = isCat ? '暹罗猫' : '铁山靠';
    previewSeq++;
    previewMood = clean;
    previewBubble =
      clean === 'success'
        ? `试看：任务顺利完成，${name}开心庆祝！`
        : clean === 'fail'
          ? `试看：任务执行失败，${name}有点委屈...`
          : clean === 'thinking'
            ? `试看：${name}全神贯注运行任务中！`
            : `试看：${name}回到摸鱼待机状态 zZ`;
  }

  function materializeMoodMediaFile(runtimeDir, key, rawVal) {
    if (typeof rawVal !== 'string' || !rawVal) return '';
    const m = rawVal.match(/^data:image\/(png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/=]+)$/i);
    if (!m) return '';
    try {
      const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
      const targetPath = path.join(runtimeDir, `pet-mood-${key}.${ext}`);
      const buf = Buffer.from(m[2], 'base64');
      fs.mkdirSync(runtimeDir, { recursive: true });
      const prevLen = fs.existsSync(targetPath) ? fs.statSync(targetPath).size : -1;
      if (prevLen !== buf.length) {
        fs.writeFileSync(targetPath, buf);
      }
      return targetPath;
    } catch {
      return '';
    }
  }

  const cdpHost = startCdpInjectionHost({
    settingsStore,
    marketService,
    version,
    knownDistrosFile,
    dataDir: paths.dataDir,
    pluginRoot: PLUGIN_ROOT,
    onSettingsChanged: (updated) => {
      desktopBarManager?.syncSettings(updated);
    },
    onDesktopBarPreview: (mood) => {
      triggerDesktopBarPreview(mood);
    },
  });

  const COMPLETION_HOLD_MS = 3 * 60 * 1000;
  const dismissedSessions = new Map();
  const sessionLifecycle = new Map();

  function collectRecentConversationIds(activeWindowCids) {
    const seen = new Set();
    const candidates = [];
    for (const cid of activeWindowCids) {
      if (cid && !seen.has(cid)) {
        seen.add(cid);
        candidates.push({ cid, mtimeMs: Date.now(), inWindow: true });
      }
    }
    const cutoffMs = Date.now() - 6 * 60 * 60 * 1000;
    const diskEntries = [];
    try {
      const brainDirs = getCandidateBrainDirs({ knownDistrosFile });
      for (const brainDir of brainDirs) {
        let dirs = [];
        try { dirs = fs.readdirSync(brainDir, { withFileTypes: true }); } catch { continue; }
        for (const d of dirs) {
          if (!d.isDirectory() || seen.has(d.name)) continue;
          const tp = path.join(brainDir, d.name, '.system_generated', 'logs', 'transcript.jsonl');
          try {
            const st = fs.statSync(tp);
            if (st.mtimeMs >= cutoffMs) {
              diskEntries.push({ cid: d.name, mtimeMs: st.mtimeMs, inWindow: false });
            }
          } catch {}
        }
      }
    } catch {}
    diskEntries.sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const item of diskEntries.slice(0, 16)) {
      if (!seen.has(item.cid)) {
        seen.add(item.cid);
        candidates.push(item);
      }
    }
    return candidates;
  }

  const control = await startRuntimeControlServer(path.join(paths.dataDir, 'runtime'), version, cdpHost, {
    onStop: () => desktopBarManager?.stop(),
    onRoute: async (req, res) => {
      if (req.method === 'GET' && req.url === '/desktop-bar-state') {
        const nowMs = Date.now();
        const s = settingsStore.get();
        const health = await cdpHost.getHealth();
        const wins = Array.isArray(health.windows) ? health.windows : [];
        const sidebarTitles = {};
        const runningSidebarCids = new Set();
        const winByCid = new Map();
        const activeWinCids = [];
        for (const w of wins) {
          if (w.conversationTitles && typeof w.conversationTitles === 'object') {
            Object.assign(sidebarTitles, w.conversationTitles);
          }
          if (Array.isArray(w.runningConversationIds)) {
            for (const rcid of w.runningConversationIds) {
              if (rcid) runningSidebarCids.add(String(rcid).trim());
            }
          }
          const wcid = String(w.activeConversationId || '').trim();
          if (wcid) {
            activeWinCids.push(wcid);
            if (!winByCid.has(wcid) || w.focused) {
              winByCid.set(wcid, w);
            }
          }
        }
        for (const rcid of runningSidebarCids) {
          if (rcid && !activeWinCids.includes(rcid)) activeWinCids.push(rcid);
        }

        const candidateList = collectRecentConversationIds(activeWinCids);
        const allUserSessions = [];
        const autoVisibleSessions = [];

        for (const item of candidateList) {
          const cid = item.cid;
          const winInfo = winByCid.get(cid) || null;
          let usage = getConversationUsage(cid, { knownDistrosFile, allowLatestFallback: false });
          if (!usage || !usage.conversationId) continue;

          // 严格排除后台 subagent 子会话，但绝不误删折叠在侧边栏「更多」或其他项目分组下的真实用户会话
          if (usage.isSubagent && !winInfo && !sidebarTitles[cid] && !runningSidebarCids.has(cid)) continue;

          const mtimeMs = Number(usage.fileMtimeMs || item.mtimeMs || 0);
          const turnCount = Number(usage.turnCount || 0);
          const sidebarRunning = runningSidebarCids.has(cid);
          const winExplicitlyStopped =
            Boolean(winInfo) && !winInfo.isThinking && !sidebarRunning && nowMs - mtimeMs > 5000;
          const isRunningNow = Boolean(
            winInfo?.isThinking || sidebarRunning || (usage.isRunning && !winExplicitlyStopped)
          );

          let life = sessionLifecycle.get(cid);
          if (!life) {
            life = {
              wasRunning: isRunningNow,
              lastTurnCount: turnCount,
              completedAt: !isRunningNow && nowMs - mtimeMs <= COMPLETION_HOLD_MS ? mtimeMs : 0,
            };
            sessionLifecycle.set(cid, life);
          } else {
            if (isRunningNow) {
              life.wasRunning = true;
              life.lastTurnCount = turnCount;
              life.completedAt = 0;
            } else if (life.wasRunning || turnCount > life.lastTurnCount) {
              life.wasRunning = false;
              life.lastTurnCount = turnCount;
              life.completedAt = nowMs;
            }
          }

          const dismissed = dismissedSessions.get(cid);
          let isDismissedNow = false;
          if (dismissed) {
            if (turnCount > dismissed.turnCount) {
              dismissedSessions.delete(cid);
            } else if (!dismissed.wasRunning && isRunningNow) {
              dismissedSessions.delete(cid);
            } else {
              isDismissedNow = true;
            }
          }

          if (winInfo && isRunningNow) {
            try { usage = await enrichUsageWithTelemetry(usage); } catch {}
          }
          const limit = Number(s.contextLimit || usage.contextLimit || 512000);
          const pct = limit > 0 ? Math.min(100, Math.round((Number(usage.totalTokens || 0) / limit) * 100)) : 0;
          const tps = Number(usage.speed?.displayTps || 0);
          const taskState = usage.taskState || { outcome: 'idle', errorDetail: '', eventId: '' };
          const outcome = isRunningNow ? 'running' : String(taskState.outcome || 'idle');
          const firstPrompt =
            (Array.isArray(usage.turns) && usage.turns.length > 0 && usage.turns[0].promptSnippet) ||
            (Array.isArray(usage.history) && usage.history.length > 0 ? usage.history[0].promptSnippet : '');
          const title = String(sidebarTitles[cid] || firstPrompt || `会话 ${cid.slice(0, 6)}`).trim();

          // 胶囊只展示清爽的会话级状态，不展示内部琐碎 subtask 步骤文本
          let statusText = `待机 · ${pct}%`;
          let statusHex = pct >= 85 ? '#EF4444' : '#10B981';
          if (isRunningNow) {
            statusText = '运行中';
            statusHex = '#F59E0B';
          } else if (outcome === 'fail') {
            statusText = '任务失败';
            statusHex = '#EF4444';
          } else if (outcome === 'success') {
            statusText = '已完成';
            statusHex = '#10B981';
          }

          const rowObj = {
            cid,
            title,
            statusText,
            statusHex,
            outcome,
            isThinking: isRunningNow,
            pct,
            tps: Math.round(tps),
            taskEventId: String(taskState.eventId || ''),
            errorDetail: String(taskState.errorDetail || ''),
            inWindow: Boolean(winInfo),
            mtimeMs,
          };

          allUserSessions.push(rowObj);

          // 运行中会话永不自动消失（除非用户手动点 ✕）；仅在运行完成后保留 3 分钟再自动收起
          const finishRef =
            life.completedAt > 0
              ? life.completedAt
              : nowMs - mtimeMs <= COMPLETION_HOLD_MS
                ? mtimeMs
                : 0;
          const withinHoldWindow =
            !isRunningNow && finishRef > 0 && nowMs - finishRef <= COMPLETION_HOLD_MS;
          if (!isDismissedNow && (isRunningNow || withinHoldWindow)) {
            autoVisibleSessions.push(rowObj);
          }
        }

        const sortRows = (a, b) => {
          if (a.isThinking !== b.isThinking) return a.isThinking ? -1 : 1;
          if (a.inWindow !== b.inWindow) return a.inWindow ? -1 : 1;
          return b.mtimeMs - a.mtimeMs;
        };
        autoVisibleSessions.sort(sortRows);
        allUserSessions.sort(sortRows);

        const visibleSessions = autoVisibleSessions.slice(0, 6);
        const recentSessions = allUserSessions.slice(0, 6);

        const anyThinking = allUserSessions.some((x) => x.isThinking);
        const failRow = visibleSessions.find((x) => !x.isThinking && x.outcome === 'fail') || null;
        const okRow = visibleSessions.find((x) => !x.isThinking && x.outcome === 'success') || null;
        const latestEventRow = failRow || okRow || null;
        const isCat = s.petPreset !== 'tieshankao';
        const petQuips = [];
        if (anyThinking) {
          const runRow = allUserSessions.find((x) => x.isThinking);
          petQuips.push(
            isCat
              ? `猫猫正在陪跑「${runRow?.title || '当前会话'}」~`
              : `正在执行：「${runRow?.title || '当前会话'}」`
          );
        } else if (visibleSessions.length > 0) {
          petQuips.push(`「${visibleSessions[0].title}」刚刚结束（任务条保留 3 分钟后自动收起）`);
        } else {
          petQuips.push(
            isCat
              ? '当前没有运行中的任务，猫猫安静待机中~（点右侧 ▾ 可看近期会话）'
              : '当前无运行中任务，点右侧 ▾ 可展开近期会话'
          );
        }
        if (recentSessions.length > 0) {
          petQuips.push(`最近活跃「${recentSessions[0].title}」上下文 ${recentSessions[0].pct}%`);
        }

        const aggOutcome = anyThinking ? 'running' : latestEventRow ? latestEventRow.outcome : 'idle';
        const aggEventId = !anyThinking && latestEventRow?.taskEventId ? latestEventRow.taskEventId : '';
        const eventBubble = latestEventRow
          ? latestEventRow.outcome === 'fail'
            ? `${isCat ? '喵呜…' : ''}「${latestEventRow.title}」执行失败，点击下方会话条可查看`
            : `${isCat ? '喵！' : ''}「${latestEventRow.title}」已完成！`
          : '';

        const runtimeDir = path.join(paths.dataDir, 'runtime');
        const expr = s.petExpressions || {};
        const fallbackCustom = s.thinkingAnimation === 'custom' ? s.thinkingCustomMedia : '';
        const resolveMoodPath = (k, fallbackVal) => {
          const customPath = materializeMoodMediaFile(runtimeDir, k, expr[k] || fallbackVal);
          if (customPath) return customPath;
          if (isCat) {
            const spriteFile = path.join(PLUGIN_ROOT, 'assets', 'pets', `siamese-${k}-sprite.png`);
            if (fs.existsSync(spriteFile)) return `sprite:16:${spriteFile}`;
            const catFile = path.join(PLUGIN_ROOT, 'assets', 'pets', `siamese-${k}.gif`);
            if (fs.existsSync(catFile)) return catFile;
          }
          return '';
        };
        const moodMedia = {
          idle: resolveMoodPath('idle', fallbackCustom),
          thinking: resolveMoodPath('thinking', fallbackCustom),
          success: resolveMoodPath('success', ''),
          fail: resolveMoodPath('fail', ''),
          love: resolveMoodPath('love', expr.success || ''),
        };

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(
          JSON.stringify({
            ok: true,
            showDesktopBar: Boolean(s.enabled !== false && s.showDesktopBar === true),
            isThinking: anyThinking,
            taskOutcome: aggOutcome,
            taskEventId: aggEventId,
            sessions: visibleSessions,
            recentSessions,
            dismissedCount: dismissedSessions.size,
            petQuips,
            eventBubble,
            moodMedia,
            previewSeq,
            previewMood,
            previewBubble,
          })
        );
        return true;
      }

      if (req.method === 'POST' && req.url === '/desktop-bar-action') {
        try {
          const body = await readRequestJson(req);
          const action = String(body?.action || '');
          if (action === 'close') {
            const updated = settingsStore.set({ showDesktopBar: false });
            await cdpHost.broadcastSettings(updated);
            desktopBarManager?.syncSettings(updated);
          } else if (action === 'dismiss-session') {
            const dcid = String(body?.cid || '').trim();
            if (dcid) {
              const curUsage = getConversationUsage(dcid, { knownDistrosFile, allowLatestFallback: false });
              const h = await cdpHost.getHealth();
              const winRunning = Array.isArray(h.windows) && h.windows.some((w) => w.activeConversationId === dcid && w.isThinking);
              dismissedSessions.set(dcid, {
                turnCount: Number(curUsage?.turnCount || 0),
                wasRunning: Boolean(winRunning || curUsage?.isRunning),
                mtimeMs: Number(curUsage?.fileMtimeMs || Date.now()),
              });
            }
          } else if (action === 'restore-sessions') {
            dismissedSessions.clear();
          } else if (action === 'open-session') {
            const ocid = String(body?.cid || '').trim();
            if (ocid) {
              await cdpHost.openConversation(ocid);
            }
          } else if (action === 'move') {
            const updated = settingsStore.set({
              desktopBarPos: { x: body?.x, y: body?.y },
            });
            await cdpHost.broadcastSettings(updated);
          } else if (action === 'preview') {
            triggerDesktopBarPreview(String(body?.mood || 'success'));
          }
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
        return true;
      }
      return false;
    },
  });

  desktopBarManager = createDesktopBarManager({
    dataDir: paths.dataDir,
    pluginRoot: PLUGIN_ROOT,
    controlPort: control.port,
    controlToken: control.token,
  });
  desktopBarManager.syncSettings(settingsStore.get());

  // 监听通过 CLI 等外部途径修改的 settings.json，及时同步桌面悬浮条与已连接窗口
  let lastSettingsSig = JSON.stringify(settingsStore.get());
  const settingsSyncTimer = setInterval(() => {
    try {
      const latest = settingsStore.get();
      desktopBarManager?.syncSettings(latest);
      const nextSig = JSON.stringify(latest);
      if (nextSig !== lastSettingsSig) {
        lastSettingsSig = nextSig;
        void cdpHost.broadcastSettings(latest);
      }
    } catch {}
  }, 2000);
  settingsSyncTimer.unref?.();

  process.on('SIGINT', () => {
    clearInterval(settingsSyncTimer);
    desktopBarManager?.stop();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    clearInterval(settingsSyncTimer);
    desktopBarManager?.stop();
    process.exit(0);
  });
  process.on('exit', () => {
    clearInterval(settingsSyncTimer);
    desktopBarManager?.stop();
  });

  const webPort = Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || 0);
  const uiToken = String(process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN || '');

  if (Number.isInteger(webPort) && webPort > 0 && webPort < 65536) {
    const preloadScript = loadSidecarPreloadJs();

    const uiServer = http.createServer(async (req, res) => {
      const urlObj = new URL(req.url || '/', `http://127.0.0.1:${webPort}`);

      if (urlObj.pathname === '/preload.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(preloadScript);
        return;
      }

      // 校验宿主传入的访问令牌
      const reqToken = req.headers['x-sidecar-token'] || urlObj.searchParams.get('token') || '';
      if (uiToken && reqToken !== uiToken) {
        res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'unauthorized' }));
        return;
      }

      if (req.method === 'GET' && (urlObj.pathname === '/' || urlObj.pathname === '/ui.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderSidecarDashboardHtml({ version }));
        return;
      }

      if (req.method === 'GET' && urlObj.pathname === '/api/state') {
        const health = await cdpHost.getHealth();
        const queryCid = String(urlObj.searchParams.get('conversationId') || '').trim();
        const windows = Array.isArray(health.windows) ? health.windows : [];
        let usage;
        if (queryCid) {
          usage = getConversationUsage(queryCid, { knownDistrosFile, allowLatestFallback: false });
        } else if (windows.length > 0) {
          const focusedWin = windows.find((w) => w.focused) || null;
          let targetWin = focusedWin;
          if (!targetWin) {
            const recentlyFocused = windows
              .filter((w) => Number(w.lastFocusedAt || 0) > 0)
              .sort((a, b) => Number(b.lastFocusedAt || 0) - Number(a.lastFocusedAt || 0))[0];
            targetWin =
              recentlyFocused ||
              (windows.length === 1 ? windows[0] : windows.find((w) => w.activeConversationId) || windows[0]);
          }
          const targetCid = String(targetWin?.activeConversationId || '').trim();
          usage = targetCid
            ? getConversationUsage(targetCid, { knownDistrosFile, allowLatestFallback: false })
            : createEmptyUsage('', '');
        } else {
          usage = getConversationUsage('', { knownDistrosFile, allowLatestFallback: true });
        }

        if (usage && usage.conversationId) {
          usage = await enrichUsageWithTelemetry(usage);
        }

        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(
          JSON.stringify({
            ok: true,
            version,
            settings: settingsStore.get(),
            usage,
            health,
            rehydrate: getRehydrateStatus({ pluginRoot: PLUGIN_ROOT }),
            planning: getPlanningStatus({ pluginRoot: PLUGIN_ROOT, dataDir: paths.dataDir }),
            manualLaunchHint: getManualLaunchHint(),
          })
        );
        return;
      }

      if (req.method === 'GET' && urlObj.pathname === '/api/history') {
        const period = String(urlObj.searchParams.get('period') || '30d');
        const report = getUsageHistoryReport({
          period,
          knownDistrosFile,
          cacheDir: paths.dataDir,
        });
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify({ ok: true, report }));
        return;
      }

      if (req.method === 'POST' && urlObj.pathname === '/api/rehydrate') {
        try {
          const body = await readRequestJson(req);
          const result = setRehydrateEnabled(Boolean(body?.enabled), { pluginRoot: PLUGIN_ROOT });
          if (result.ok) {
            await cdpHost.broadcastRehydrate(result.status);
          }
          res.writeHead(result.ok ? 200 : 400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: result.ok, error: result.error || '', rehydrate: result.status }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
        return;
      }

      if (req.method === 'POST' && urlObj.pathname === '/api/planning') {
        try {
          const body = await readRequestJson(req);
          const result = setPlanningForConversation(
            {
              conversationId: typeof body?.conversationId === 'string' ? body.conversationId : '',
              enabled: Boolean(body?.enabled),
            },
            { pluginRoot: PLUGIN_ROOT, dataDir: paths.dataDir }
          );
          if (result.status) {
            await cdpHost.broadcastPlanning(result.status);
          }
          res.writeHead(result.ok ? 200 : 400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: result.ok, error: result.error || '', planning: result.status }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
        return;
      }

      if (req.method === 'POST' && urlObj.pathname === '/api/settings') {
        try {
          const patch = await readRequestJson(req);
          const updated = settingsStore.set(patch);
          await cdpHost.broadcastSettings(updated);
          desktopBarManager?.syncSettings(updated);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, settings: updated }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
        return;
      }

      if (req.method === 'POST' && urlObj.pathname === '/api/desktop-bar/preview') {
        try {
          const body = await readRequestJson(req);
          triggerDesktopBarPreview(String(body?.mood || 'success'));
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
        return;
      }

      if (req.method === 'POST' && urlObj.pathname === '/api/compact') {
        try {
          const result = await cdpHost.triggerCompact();
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(result));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
        return;
      }

      if (req.method === 'POST' && urlObj.pathname === '/api/reconfigure-shortcuts') {
        const result = configureClientLaunchers({ home: paths.home, dataDir: paths.dataDir });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, result }));
        return;
      }

      if (req.method === 'GET' && urlObj.pathname === '/api/market/snapshot') {
        const force = urlObj.searchParams.get('force') === '1';
        const snapshot = await marketService.getSnapshot({ force });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: true, snapshot }));
        return;
      }

      if (req.method === 'GET' && urlObj.pathname === '/api/market/detail') {
        const secid = String(urlObj.searchParams.get('secid') || '');
        const range = String(urlObj.searchParams.get('range') || '1d');
        const detail = await marketService.getDetail(secid, range);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: true, detail }));
        return;
      }

      if (req.method === 'GET' && urlObj.pathname === '/api/market/search') {
        const q = String(urlObj.searchParams.get('q') || '');
        const results = await marketService.searchSymbols(q);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: true, results }));
        return;
      }

      if (req.method === 'POST' && urlObj.pathname === '/api/market/watchlist') {
        try {
          const body = await readRequestJson(req);
          const action = String(body?.action || 'add');
          const config =
            action === 'remove'
              ? marketService.removeWatchlistItem(body?.secid)
              : marketService.addWatchlistItem(body?.item || body);
          await cdpHost.broadcastMarketConfig(config);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, config }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
        return;
      }

      if (req.method === 'POST' && urlObj.pathname === '/api/market/config') {
        try {
          const patch = await readRequestJson(req);
          const config = marketService.setConfig(patch);
          await cdpHost.broadcastMarketConfig(config);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, config }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
        return;
      }

      res.writeHead(404).end('Not Found');
    });

    uiServer.listen(webPort, '127.0.0.1', () => {
      console.log(`[context-ring] Sidecar 监控工坊已监听 http://127.0.0.1:${webPort}`);
    });
  }
}

main().catch((err) => {
  console.error('[context-ring] Sidecar 启动失败:', err);
  process.exitCode = 1;
});
