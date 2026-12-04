/**
 * Context Ring — 无侵入多形态输入框上下文监控组件
 *
 * 特点：
 * 1. 零 DOM 原型污染（不修改 document.querySelectorAll），与其他插件安全共存；
 * 2. 通过 CDP Runtime.addBinding ('__contextRingHost') 零端口获取实时会话数据与同步设置；
 * 3. 悬浮卡片内置「思考等级星云滑块」，真实联动 Antigravity 当前模型的 Low/Medium/High/XHigh 思考等级；
 * 4. 悬浮卡片右上角提供「设置」按钮，点击打开双页签设置与用量看板，自由定制 3 种精选形态、按模型上限、压缩后防失忆 Hook，并查看历史用量热力图与预估 API 费用。
 */
(function installContextRingWidget() {
  const WIDGET_VERSION = window.__CONTEXT_RING_EXPECTED_VERSION__ || '1.0.0';
  const forceReload = Boolean(window.__CONTEXT_RING_FORCE_RELOAD__);
  window.__CONTEXT_RING_FORCE_RELOAD__ = false;

  // 若同版本已安装且未要求重载，直接同步最新引导配置后退出
  if (!forceReload && window.__CONTEXT_RING_INSTALLED__ && window.__CONTEXT_RING_VERSION__ === WIDGET_VERSION) {
    if (window.__CONTEXT_RING_BOOT_SETTINGS__ && typeof window.__contextRingReceiveSettings === 'function') {
      window.__contextRingReceiveSettings(window.__CONTEXT_RING_BOOT_SETTINGS__);
    }
    return;
  }

  // 若存在旧版本实例，先干净卸载旧节点、事件与定时器
  if (typeof window.__CONTEXT_RING_CLEANUP__ === 'function') {
    try {
      window.__CONTEXT_RING_CLEANUP__();
    } catch {
      // 忽略旧版清理异常
    }
  }

  window.__CONTEXT_RING_INSTALLED__ = true;
  window.__CONTEXT_RING_VERSION__ = WIDGET_VERSION;
  window.__CONTEXT_RING_MOUNTED_COUNT__ = 0;
  window.__CONTEXT_RING_ACTIVE_CID__ = '';

  const STYLE_TAG_ID = 'agy-context-ring-styles';
  const POPOVER_ID = 'agy-context-ring-popover';
  const QUOTA_TIP_ID = 'agy-context-ring-quota-tip';
  const SETTINGS_MODAL_ID = 'agy-context-ring-settings-modal';
  const HOST_CLASS = 'agy-context-ring-host';
  const QUOTA_HOST_CLASS = 'agy-context-ring-quota-host';
  const SPEED_HOST_CLASS = 'agy-context-ring-speed-host';
  const PLANNING_HOST_CLASS = 'agy-context-ring-planning-host';
  const MARKET_HOST_CLASS = 'agy-context-ring-market-host';
  const MARKET_FLOAT_ID = 'agy-context-ring-market-float';
  const FLOAT_HOST_CLASS = 'cr-float-host';
  const DRAG_GHOST_ID = 'agy-context-ring-drag-ghost';
  const STREAM_THINK_HOST_CLASS = 'cr-stream-think-host';
  const PET_IDLE_HOST_CLASS = 'cr-pet-idle-host';
  const LONG_THINK_MEDAL_CLASS = 'cr-long-think-medal';
  const STEP_CHIP_ANIM_CLASS = 'cr-step-chip-animating';

  const WIDGET_LAYOUT_META = [
    { key: 'context', label: '上下文图标', short: '上下文', color: '#10b981', defaultMode: 'footer', xPct: 0.72, yPct: 0.92 },
    { key: 'quota', label: '额度 W/H', short: '额度', color: '#6366f1', defaultMode: 'footer', xPct: 0.24, yPct: 0.92 },
    { key: 'speed', label: '测速 tok/s', short: '测速', color: '#0ea5e9', defaultMode: 'footer', xPct: 0.34, yPct: 0.92 },
    { key: 'planning', label: 'Planning', short: 'Plan', color: '#8b5cf6', defaultMode: 'footer', xPct: 0.44, yPct: 0.92 },
    { key: 'market', label: 'A股/黄金', short: '行情', color: '#f59e0b', defaultMode: 'top-center', xPct: 0.5, yPct: 0.012 },
  ];

  const DEFAULT_WIDGET_LAYOUTS = {
    context: { mode: 'footer', xPct: 0.72, yPct: 0.92 },
    quota: { mode: 'footer', xPct: 0.24, yPct: 0.92 },
    speed: { mode: 'footer', xPct: 0.34, yPct: 0.92 },
    planning: { mode: 'footer', xPct: 0.44, yPct: 0.92 },
    market: { mode: 'top-center', xPct: 0.5, yPct: 0.012 },
  };

  const STYLE_OPTIONS = [
    { id: 'bottle', label: '玻璃瓶装水', desc: '双层波浪液面与上升气泡' },
    { id: 'caterpillar', label: '盘圈毛毛虫', desc: '圆珠身体沿圆环爬行生长' },
    { id: 'ring', label: '极简细环', desc: '清爽细圆环 + 呼吸光点' },
  ];

  const THINKING_ANIM_OPTIONS = [
    { id: 'tieshankao', label: '铁山靠', desc: '透明抠图人物 + 律动特效' },
    { id: 'coding', label: '敲代码', desc: '屏幕前双手狂敲键盘' },
    { id: 'cat', label: '奔跑猫', desc: '小猫从左到右疾驰奔跑' },
    { id: 'rocket', label: '火箭起飞', desc: '点火喷焰呼啸冲天飞起' },
    { id: 'custom', label: '自定义', desc: '任意表情 / GIF / 图片' },
    { id: 'none', label: '关闭动画', desc: '使用原生默认状态图标' },
  ];

  const THINKING_MOTION_OPTIONS = [
    { id: 'bounce', label: '弹跳' },
    { id: 'run', label: '从左到右跑' },
    { id: 'spin', label: '旋转' },
    { id: 'pulse', label: '脉冲' },
  ];

  const PET_MOOD_OPTIONS = [
    { id: 'idle', label: '待机摸鱼', desc: '空闲时播放' },
    { id: 'thinking', label: '任务运行中', desc: '执行命令/思考时' },
    { id: 'success', label: '任务成功 · 开心', desc: '完成时庆祝' },
    { id: 'fail', label: '任务失败 · 伤心', desc: '报错失败时委屈' },
  ];

  const LIMIT_OPTIONS = [
    { value: 0, label: '自动' },
    { value: 256000, label: '256k' },
    { value: 512000, label: '512k' },
    { value: 1000000, label: '1M' },
  ];

  // 标准思考等级排序与 Antigravity 融合色阶（蓝青 -> 主题蓝 -> 靛蓝 -> 星云紫）
  const EFFORT_META = {
    minimal: { rank: 0, short: 'Min', display: 'Minimal', color: '#64748b', gradient: 'linear-gradient(90deg, #94a3b8, #64748b)' },
    low: { rank: 1, short: 'Low', display: 'Low', color: '#0284c7', gradient: 'linear-gradient(90deg, #7dd3fc, #38bdf8)' },
    medium: { rank: 2, short: 'Med', display: 'Medium', color: '#2f75c3', gradient: 'linear-gradient(90deg, #60a5fa, #2f75c3)' },
    high: { rank: 3, short: 'High', display: 'High', color: '#4f46e5', gradient: 'linear-gradient(90deg, #2f75c3, #4f46e5)' },
    xhigh: { rank: 4, short: 'XHigh', display: 'XHigh', color: '#6d5df6', gradient: 'linear-gradient(90deg, #2f75c3, #4f46e5, #7c3aed)' },
    'extra high': { rank: 4, short: 'XHigh', display: 'XHigh', color: '#6d5df6', gradient: 'linear-gradient(90deg, #2f75c3, #4f46e5, #7c3aed)' },
    max: { rank: 5, short: 'Max', display: 'Max', color: '#7c3aed', gradient: 'linear-gradient(90deg, #2f75c3, #6366f1, #7c3aed)' },
    ultra: { rank: 6, short: 'Ultra', display: 'Ultra', color: '#8b5cf6', gradient: 'linear-gradient(90deg, #2f75c3, #6366f1, #9333ea)' },
  };

  function normalizeModelKey(rawModelName) {
    return String(rawModelName || '')
      .trim()
      .replace(/\s*\((?:minimal|min|low|medium|med|high|xhigh|extra\s*high|max|ultra|thinking|adaptive|preview)\)\s*$/i, '')
      .replace(/[-_\s]+(?:minimal|low|medium|high|xhigh|extra[-_\s]?high|max|ultra)$/i, '')
      .trim()
      .toLowerCase()
      .replace(/[.]+/g, '-')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80);
  }

  function normalizeWidgetStyle(rawStyle) {
    return ['bottle', 'caterpillar', 'ring'].includes(rawStyle) ? rawStyle : 'bottle';
  }

  // 当前运行态配置与会话统计缓存
  let currentSettings = Object.assign(
    {
      enabled: true,
      styleMode: 'bottle',
      palette: 'auto',
      contextLimit: 0,
      modelContextLimits: {},
      showPercentText: true,
      showFooterQuota: true,
      showFooterSpeed: true,
      showFooterPlanning: true,
      showFooterMarket: true,
      marketPlacement: 'top-center',
      marketPos: { xPct: 0.5, yPct: 0.012 },
      widgetLayouts: JSON.parse(JSON.stringify(DEFAULT_WIDGET_LAYOUTS)),
      lockWidgetPositions: true,
      enablePetCompanion: true,
      enableTelemetryEggs: true,
      showDesktopBar: true,
      desktopBarPos: { x: null, y: null },
      petPreset: 'siamese',
      petExpressions: { idle: '', thinking: '', success: '', fail: '' },
      thinkingAnimation: 'tieshankao',
      thinkingCustomText: '🏀',
      thinkingCustomMotion: 'bounce',
      thinkingCustomMedia: '',
      animateEffects: true,
      placement: 'right',
    },
    window.__CONTEXT_RING_BOOT_SETTINGS__ || {}
  );
  const VALID_THINKING_ANIMS = ['tieshankao', 'coding', 'cat', 'rocket', 'custom', 'none'];
  function normalizeThinkingAnim(v) {
    return VALID_THINKING_ANIMS.includes(v) ? v : 'tieshankao';
  }
  currentSettings.styleMode = normalizeWidgetStyle(currentSettings.styleMode);
  currentSettings.thinkingAnimation = normalizeThinkingAnim(currentSettings.thinkingAnimation);
  if (!currentSettings.modelContextLimits || typeof currentSettings.modelContextLimits !== 'object') {
    currentSettings.modelContextLimits = {};
  }
  if (!currentSettings.widgetLayouts || typeof currentSettings.widgetLayouts !== 'object') {
    currentSettings.widgetLayouts = JSON.parse(JSON.stringify(DEFAULT_WIDGET_LAYOUTS));
  }

  let rehydrateStatus = {
    enabled: false,
    registered: false,
    externalConflict: false,
    externalHookName: '',
    error: '',
  };
  let planningStatus = Object.assign(
    {
      hookRegistered: false,
      hookMode: 'off',
      activeSessionIds: [],
      activeCount: 0,
      pendingNewSession: false,
      pendingArmedAt: 0,
      exitNoticeCount: 0,
      hasNativePlanPrompt: false,
      error: '',
    },
    window.__CONTEXT_RING_BOOT_PLANNING__ && typeof window.__CONTEXT_RING_BOOT_PLANNING__ === 'object'
      ? window.__CONTEXT_RING_BOOT_PLANNING__
      : {}
  );
  if (!Array.isArray(planningStatus.activeSessionIds)) {
    planningStatus.activeSessionIds = [];
  }
  let planningToggleInFlight = false;
  let planningBootFetched = Boolean(window.__CONTEXT_RING_BOOT_PLANNING__);
  let nativePlanPromptSynced = Boolean(planningStatus.hasNativePlanPrompt);
  let activeSettingsTab = 'appearance';
  let historyPeriod = '30d';
  let historyReport = null;
  let historyLoading = false;
  let marketSnapshot = null;
  let marketDetail = null;
  let marketSelectedSecid = '1.000001';
  let marketSelectedRange = '1d';
  let marketSearchResults = [];
  let marketSearchQuery = '';
  let marketSearchTimer = null;
  let marketLoading = false;
  let marketDetailLoading = false;
  let marketError = '';
  let selectedLayoutWidget = 'market';
  const alertedMarketKeys = new Set();
  const clientModelCatalogLimits = new Map();
  let clientCatalogFetchedAt = 0;
  let clientCatalogPromise = null;

  const usageCache = new Map();
  const pendingRpc = new Map();
  let rpcSeq = 0;
  let uidCounter = 0;

  let activeFooterEl = null;
  let lastOpenedFooterEl = null;
  let popoverPinned = false;
  let hidePopoverTimer = null;
  let lastPopoverFingerprint = '';
  let lastModalSvgSig = '';
  let lastModalThinkSig = '';
  let lastModalTrendSig = '';
  let thinkingPreviewActive = false;
  let previewRafId = 0;
  let settingsPreviewPct = null;
  let selectedStepNumber = null;
  let selectedTurnNumber = null;
  let selectedStepCid = '';
  let stepMenuMode = 'turns';

  /**
   * 计算当前模型实际生效的上下文上限（优先级：按模型自定义 > 全局手动 > 宿主真实探测 > 模型目录 > 512k）
   */
  function resolveEffectiveLimitForUi(usageData, fallbackModelLabel = '') {
    const modelName = String(fallbackModelLabel || usageData?.modelName || '').trim();
    const modelKey = normalizeModelKey(modelName);
    const customMap = currentSettings.modelContextLimits || {};
    if (modelKey && Number(customMap[modelKey]) > 0) {
      return { limit: Number(customMap[modelKey]), source: '自定', auto: false, modelKey, modelName };
    }
    if (Number(currentSettings.contextLimit || 0) > 0) {
      return { limit: Number(currentSettings.contextLimit), source: '全局', auto: false, modelKey, modelName };
    }
    const detected = Number(usageData?.detectedContextLimit || 0);
    if (detected >= 16000) {
      return { limit: detected, source: '自动', auto: true, modelKey, modelName, detected };
    }
    const catalog =
      Number(usageData?.catalogContextLimit || 0) ||
      (modelKey ? Number(clientModelCatalogLimits.get(modelKey) || 0) : 0) ||
      (modelName ? Number(clientModelCatalogLimits.get(modelName.toLowerCase()) || 0) : 0);
    if (catalog >= 16000) {
      return { limit: catalog, source: '自动', auto: true, modelKey, modelName, detected: catalog };
    }
    return { limit: 512000, source: '自动', auto: true, modelKey, modelName, detected: 0 };
  }

  /**
   * 比较两份设置对象是否完全一致（避免同值广播触发冗余重绘）
   */
  function isSameSettings(a, b) {
    if (!a || !b) return false;
    return (
      a.enabled === b.enabled &&
      normalizeWidgetStyle(a.styleMode) === normalizeWidgetStyle(b.styleMode) &&
      a.palette === b.palette &&
      Number(a.contextLimit) === Number(b.contextLimit) &&
      JSON.stringify(a.modelContextLimits || {}) === JSON.stringify(b.modelContextLimits || {}) &&
      a.showPercentText === b.showPercentText &&
      (a.showFooterQuota !== false) === (b.showFooterQuota !== false) &&
      (a.showFooterSpeed !== false) === (b.showFooterSpeed !== false) &&
      (a.showFooterPlanning !== false) === (b.showFooterPlanning !== false) &&
      (a.showFooterMarket !== false) === (b.showFooterMarket !== false) &&
      (a.marketPlacement || 'top-center') === (b.marketPlacement || 'top-center') &&
      Number(a.marketPos?.xPct ?? 0.5) === Number(b.marketPos?.xPct ?? 0.5) &&
      Number(a.marketPos?.yPct ?? 0.012) === Number(b.marketPos?.yPct ?? 0.012) &&
      JSON.stringify(a.widgetLayouts || {}) === JSON.stringify(b.widgetLayouts || {}) &&
      (a.lockWidgetPositions !== false) === (b.lockWidgetPositions !== false) &&
      (a.enablePetCompanion !== false) === (b.enablePetCompanion !== false) &&
      (a.enableTelemetryEggs !== false) === (b.enableTelemetryEggs !== false) &&
      (a.showDesktopBar === true) === (b.showDesktopBar === true) &&
      normalizeThinkingAnim(a.thinkingAnimation) === normalizeThinkingAnim(b.thinkingAnimation) &&
      (a.thinkingCustomText || '🏀') === (b.thinkingCustomText || '🏀') &&
      (a.thinkingCustomMotion || 'bounce') === (b.thinkingCustomMotion || 'bounce') &&
      (a.thinkingCustomMedia || '') === (b.thinkingCustomMedia || '') &&
      a.animateEffects === b.animateEffects &&
      a.placement === b.placement
    );
  }

  /**
   * 接收来自 Node 侧 CDP 宿主的 RPC 响应
   */
  window.__contextRingResolveRpc = function resolveRpc(payload) {
    if (!payload || !pendingRpc.has(payload.id)) return;
    const item = pendingRpc.get(payload.id);
    clearTimeout(item.timer);
    pendingRpc.delete(payload.id);
    item.resolve(payload);
  };

  /**
   * 接收来自右侧 Sidecar 面板或其他窗口广播的设置变更
   */
  window.__contextRingReceiveSettings = function receiveSettings(nextSettings) {
    if (!nextSettings || typeof nextSettings !== 'object') return;
    const merged = Object.assign({}, currentSettings, nextSettings, {
      styleMode: normalizeWidgetStyle(nextSettings.styleMode ?? currentSettings.styleMode),
      thinkingAnimation: normalizeThinkingAnim(nextSettings.thinkingAnimation ?? currentSettings.thinkingAnimation),
      modelContextLimits:
        nextSettings.modelContextLimits && typeof nextSettings.modelContextLimits === 'object'
          ? Object.assign({}, nextSettings.modelContextLimits)
          : Object.assign({}, currentSettings.modelContextLimits || {}),
    });
    if (isSameSettings(currentSettings, merged)) return;
    currentSettings = merged;
    lastPopoverFingerprint = '';
    syncAllComposerFooters(false);
    if (activeFooterEl) {
      renderPopoverData(activeFooterEl, true);
    }
    if (isSettingsModalOpen()) {
      renderSettingsPageContent();
    }
  };

  /**
   * 接收来自宿主的压缩后防失忆 Hook 状态广播
   */
  window.__contextRingReceiveRehydrate = function receiveRehydrate(nextStatus) {
    if (!nextStatus || typeof nextStatus !== 'object') return;
    rehydrateStatus = Object.assign({}, rehydrateStatus, nextStatus);
    lastPopoverFingerprint = '';
    if (activeFooterEl) {
      renderPopoverData(activeFooterEl, true);
    }
    if (isSettingsModalOpen()) {
      renderSettingsPageContent();
    }
  };

  /**
   * 接收来自宿主的 Planning 模式最新状态广播
   */
  window.__contextRingReceivePlanning = function receivePlanning(nextStatus) {
    if (!nextStatus || typeof nextStatus !== 'object') return;
    planningStatus = Object.assign({}, planningStatus, nextStatus, {
      activeSessionIds: Array.isArray(nextStatus.activeSessionIds) ? nextStatus.activeSessionIds.slice() : [],
    });
    planningBootFetched = true;
    if (planningStatus.hasNativePlanPrompt) nativePlanPromptSynced = true;
    lastPopoverFingerprint = '';
    refreshAllFooterPlanningBadges();
    if (activeFooterEl) {
      renderPopoverData(activeFooterEl, true);
    }
    if (isSettingsModalOpen()) {
      renderSettingsPageContent();
    }
  };

  /**
   * 接收来自宿主的 A股与黄金行情自选配置广播
   */
  window.__contextRingReceiveMarketConfig = function receiveMarketConfig(nextConfig) {
    if (!nextConfig || typeof nextConfig !== 'object') return;
    if (marketSnapshot) {
      marketSnapshot = Object.assign({}, marketSnapshot, { config: nextConfig });
    }
    void ensureMarketSnapshotFresh(true);
    if (isSettingsModalOpen() && activeSettingsTab === 'market') {
      void loadMarketDetailIntoModal(marketSelectedSecid, marketSelectedRange);
    }
  };

  /**
   * 通过 CDP Runtime.addBinding 调用本地 Node 宿主方法
   */
  function callHostRpc(method, params) {
    return new Promise((resolve) => {
      if (typeof window.__contextRingHost !== 'function') {
        resolve({ ok: false, error: 'host-binding-unavailable' });
        return;
      }
      const id = ++rpcSeq;
      const timer = setTimeout(() => {
        pendingRpc.delete(id);
        resolve({ ok: false, error: 'rpc-timeout' });
      }, 6500);

      pendingRpc.set(id, { resolve, timer });
      try {
        window.__contextRingHost(JSON.stringify({ id, method, params: params || {} }));
      } catch {
        clearTimeout(timer);
        pendingRpc.delete(id);
        resolve({ ok: false, error: 'rpc-send-failed' });
      }
    });
  }

  /**
   * 统一更新本地设置并异步持久化到 settings.json（支持按模型上限增量乐观更新）
   */
  function applySettingPatch(patch) {
    const nextLimits = Object.assign({}, currentSettings.modelContextLimits || {});
    if (patch.modelContextLimits && typeof patch.modelContextLimits === 'object') {
      Object.keys(nextLimits).forEach((k) => delete nextLimits[k]);
      Object.assign(nextLimits, patch.modelContextLimits);
    }
    if (patch.setModelContextLimit && typeof patch.setModelContextLimit === 'object') {
      const targetKey = normalizeModelKey(
        patch.setModelContextLimit.modelKey || patch.setModelContextLimit.modelName || ''
      );
      const targetLim = Number(patch.setModelContextLimit.limit);
      if (targetKey) {
        if (!targetLim || targetLim <= 0) delete nextLimits[targetKey];
        else nextLimits[targetKey] = Math.round(targetLim);
      }
    }
    const nextLayouts = {};
    for (const meta of WIDGET_LAYOUT_META) {
      nextLayouts[meta.key] = Object.assign(
        {},
        DEFAULT_WIDGET_LAYOUTS[meta.key],
        currentSettings.widgetLayouts?.[meta.key] || {},
        patch.widgetLayouts?.[meta.key] || {}
      );
    }
    if (patch.marketPlacement !== undefined || patch.marketPos !== undefined) {
      nextLayouts.market = Object.assign(
        {},
        nextLayouts.market,
        patch.marketPlacement !== undefined ? { mode: patch.marketPlacement } : {},
        patch.marketPos && typeof patch.marketPos === 'object' ? patch.marketPos : {}
      );
    }
    const merged = Object.assign({}, currentSettings, patch, {
      styleMode: normalizeWidgetStyle(patch.styleMode ?? currentSettings.styleMode),
      modelContextLimits: nextLimits,
      widgetLayouts: nextLayouts,
      marketPlacement: nextLayouts.market.mode,
      marketPos: { xPct: nextLayouts.market.xPct, yPct: nextLayouts.market.yPct },
    });
    delete merged.setModelContextLimit;
    if (isSameSettings(currentSettings, merged)) return;
    currentSettings = merged;
    lastPopoverFingerprint = '';
    syncAllComposerFooters(false);
    if (activeFooterEl) {
      renderPopoverData(activeFooterEl, true);
    }
    if (isSettingsModalOpen()) {
      renderSettingsPageContent();
    }
    void callHostRpc('settings.set', { patch });
  }

  /**
   * 检测当前页面是否为深色主题
   */
  function isDarkTheme() {
    const root = document.documentElement;
    const body = document.body;
    if (
      root?.classList.contains('dark') ||
      body?.classList.contains('dark') ||
      body?.classList.contains('theme-dark')
    ) {
      return true;
    }
    if (body?.classList.contains('theme-light')) {
      return false;
    }
    try {
      return getComputedStyle(root).colorScheme === 'dark';
    } catch {
      return true;
    }
  }

  /**
   * 统一采用绿 / 琥珀 / 红三级自动语义告警配色（<60% 绿，60%-85% 琥珀，>=85% 红）
   */
  function resolveThemeColors(pct) {
    if (pct >= 85) {
      return { main: '#ef4444', soft: '#fca5a5', deep: '#dc2626', level: 'danger' };
    }
    if (pct >= 60) {
      return { main: '#f59e0b', soft: '#fcd34d', deep: '#d97706', level: 'warn' };
    }
    return { main: '#10b981', soft: '#6ee7b7', deep: '#059669', level: 'ok' };
  }

  /**
   * 格式化紧凑 Token 数字（例如 316867 -> 317k）
   */
  function formatCompactTokens(value) {
    const num = Number(value || 0);
    if (num >= 1000000) {
      const m = (num / 1000000).toFixed(num % 1000000 === 0 ? 0 : 1);
      return (m.endsWith('.0') ? m.slice(0, -2) : m) + 'M';
    }
    if (num >= 1000) {
      const k = (num / 1000).toFixed(num >= 100000 ? 0 : 1);
      return (k.endsWith('.0') ? k.slice(0, -2) : k) + 'k';
    }
    return String(num);
  }

  /**
   * 格式化带千分位的精确数字
   */
  function formatExactNumber(value) {
    return Number(value || 0).toLocaleString();
  }

  /**
   * 注入组件、悬浮卡片（含星云思考滑块）及独立设置页面的全部样式
   */
  function ensureStylesInjected() {
    if (document.getElementById(STYLE_TAG_ID)) return;
    const styleEl = document.createElement('style');
    styleEl.id = STYLE_TAG_ID;
    styleEl.textContent = `
      .${HOST_CLASS} {
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
        margin: 0 2px;
        position: relative;
        user-select: none;
      }
      .${QUOTA_HOST_CLASS} {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        height: 24px;
        padding: 0 5px;
        margin-left: 2px;
        border-radius: 9999px;
        flex-shrink: 0;
        cursor: pointer;
        user-select: none;
        transition: background-color 0.16s ease, opacity 0.16s ease;
      }
      .${QUOTA_HOST_CLASS}:empty {
        display: none;
      }
      .${QUOTA_HOST_CLASS}:hover {
        background: var(--secondary, rgba(148, 163, 184, 0.14));
      }
      .${SPEED_HOST_CLASS} {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 24px;
        padding: 0 6px;
        margin-left: 2px;
        border-radius: 9999px;
        flex-shrink: 0;
        cursor: default;
        user-select: none;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11.5px;
        font-weight: 600;
        line-height: 1;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.02em;
        color: var(--secondary-foreground, #64748b);
        transition: background-color 0.16s ease, color 0.16s ease;
      }
      .${SPEED_HOST_CLASS}:empty {
        display: none;
      }
      .${SPEED_HOST_CLASS}:hover {
        background: var(--secondary, rgba(148, 163, 184, 0.14));
      }
      .${SPEED_HOST_CLASS}[data-grade="S"],
      .${SPEED_HOST_CLASS}[data-grade="A"] { color: #059669; }
      .dark .${SPEED_HOST_CLASS}[data-grade="S"],
      .dark .${SPEED_HOST_CLASS}[data-grade="A"] { color: #34d399; }
      .${SPEED_HOST_CLASS}[data-grade="B"] { color: #0284c7; }
      .dark .${SPEED_HOST_CLASS}[data-grade="B"] { color: #38bdf8; }
      .${SPEED_HOST_CLASS}[data-grade="C"] { color: #d97706; }
      .dark .${SPEED_HOST_CLASS}[data-grade="C"] { color: #fbbf24; }
      .${SPEED_HOST_CLASS}[data-grade="D"] { color: #dc2626; }
      .dark .${SPEED_HOST_CLASS}[data-grade="D"] { color: #f87171; }
      .${SPEED_HOST_CLASS} svg {
        display: block;
        flex-shrink: 0;
      }
      @keyframes cr-pet-bob {
        0%, 100% { transform: translateY(0px); }
        50% { transform: translateY(-1.5px); }
      }
      @keyframes cr-pet-pop {
        0% { transform: scale(1); }
        35% { transform: scale(1.24) rotate(-6deg); }
        70% { transform: scale(0.95) rotate(4deg); }
        100% { transform: scale(1) rotate(0deg); }
      }
      .${PET_IDLE_HOST_CLASS} {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        height: 22px;
        padding: 0 6px;
        margin-left: 4px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.08);
        color: inherit;
        font-size: 11px;
        line-height: 1;
        cursor: pointer;
        user-select: none;
        order: 4;
        flex-shrink: 0;
        transition: background-color 0.15s ease, border-color 0.15s ease;
      }
      .${PET_IDLE_HOST_CLASS}:hover {
        background: rgba(14, 165, 233, 0.12);
        border-color: rgba(14, 165, 233, 0.4);
      }
      .${PET_IDLE_HOST_CLASS} .cr-pet-avatar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        animation: cr-pet-bob 2.2s ease-in-out infinite;
      }
      .${PET_IDLE_HOST_CLASS}.is-popped .cr-pet-avatar {
        animation: cr-pet-pop 0.42s ease-out 1;
      }
      .${PET_IDLE_HOST_CLASS} .cr-pet-zzz {
        font-size: 9.5px;
        opacity: 0.65;
        font-weight: 600;
      }
      .cr-pet-bubble {
        position: absolute;
        left: 50%;
        bottom: calc(100% + 7px);
        transform: translateX(-50%) translateY(4px);
        padding: 5px 10px;
        border-radius: 10px;
        background: #0f172a;
        color: #f8fafc;
        font-size: 11px;
        font-weight: 500;
        white-space: nowrap;
        max-width: 300px;
        overflow: hidden;
        text-overflow: ellipsis;
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.25);
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.16s ease, transform 0.16s ease;
        z-index: 99990;
      }
      .dark .cr-pet-bubble {
        background: #f8fafc;
        color: #0f172a;
      }
      .cr-pet-bubble.is-open {
        opacity: 1;
        transform: translateX(-50%) translateY(0px);
      }
      .${LONG_THINK_MEDAL_CLASS} {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        height: 20px;
        padding: 0 7px;
        margin-left: 5px;
        border: 1px solid rgba(245, 158, 11, 0.35);
        border-radius: 999px;
        background: rgba(245, 158, 11, 0.11);
        color: #b45309;
        font-size: 10.5px;
        font-weight: 600;
        cursor: pointer;
        user-select: none;
        order: 3;
        flex-shrink: 0;
      }
      .dark .${LONG_THINK_MEDAL_CLASS} {
        color: #fbbf24;
        background: rgba(245, 158, 11, 0.16);
      }
      .${PLANNING_HOST_CLASS} {
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
        margin-left: 3px;
        user-select: none;
      }
      .cr-plan-pill-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 23px;
        padding: 0 7px;
        border-radius: 9999px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--secondary-foreground, #64748b);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
        font-size: 11px;
        font-weight: 600;
        line-height: 1;
        letter-spacing: -0.01em;
        cursor: pointer;
        outline: none;
        transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
      }
      .cr-plan-pill-btn:hover {
        background: var(--secondary, rgba(148, 163, 184, 0.14));
        color: var(--foreground, #0f172a);
      }
      .dark .cr-plan-pill-btn:hover {
        color: #f1f5f9;
      }
      .cr-plan-pill-btn[data-active="1"] {
        background: rgba(99, 102, 241, 0.12);
        border-color: rgba(99, 102, 241, 0.34);
        color: #4f46e5;
      }
      .cr-plan-pill-btn[data-active="1"]:hover {
        background: rgba(99, 102, 241, 0.18);
        border-color: rgba(99, 102, 241, 0.48);
        color: #4338ca;
      }
      .dark .cr-plan-pill-btn[data-active="1"] {
        background: rgba(129, 140, 248, 0.18);
        border-color: rgba(129, 140, 248, 0.42);
        color: #a5b4fc;
      }
      .dark .cr-plan-pill-btn[data-active="1"]:hover {
        background: rgba(129, 140, 248, 0.25);
        border-color: rgba(129, 140, 248, 0.56);
        color: #c7d2fe;
      }
      .cr-plan-pill-btn[data-pending="1"] {
        border-style: dashed;
      }
      .cr-plan-pill-btn:disabled {
        opacity: 0.6;
        cursor: wait;
      }
      .cr-plan-pill-dot {
        width: 5px;
        height: 5px;
        border-radius: 9999px;
        background: currentColor;
        display: none;
        flex-shrink: 0;
        box-shadow: 0 0 6px currentColor;
      }
      .cr-plan-pill-btn[data-active="1"] .cr-plan-pill-dot {
        display: inline-block;
      }
      .cr-plan-pill-btn svg {
        display: block;
        flex-shrink: 0;
      }
      .${MARKET_HOST_CLASS} {
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
        margin-left: 3px;
        user-select: none;
      }
      .cr-market-pill-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 23px;
        padding: 0 7px;
        border-radius: 9999px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: transparent;
        color: var(--secondary-foreground, #475569);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "PingFang SC", sans-serif;
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 1;
        cursor: pointer;
        outline: none;
        transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
      }
      .cr-market-pill-btn:hover {
        background: var(--secondary, rgba(148, 163, 184, 0.14));
        border-color: rgba(148, 163, 184, 0.36);
      }
      .dark .cr-market-pill-btn {
        color: #cbd5e1;
        border-color: rgba(148, 163, 184, 0.2);
      }
      .cr-market-pill-btn[data-trend="up"] .cr-mkt-pill-chg { color: #dc2626; }
      .dark .cr-market-pill-btn[data-trend="up"] .cr-mkt-pill-chg { color: #f87171; }
      .cr-market-pill-btn[data-trend="down"] .cr-mkt-pill-chg { color: #059669; }
      .dark .cr-market-pill-btn[data-trend="down"] .cr-mkt-pill-chg { color: #34d399; }
      .cr-market-pill-btn[data-intl="1"][data-trend="up"] .cr-mkt-pill-chg { color: #059669; }
      .dark .cr-market-pill-btn[data-intl="1"][data-trend="up"] .cr-mkt-pill-chg { color: #34d399; }
      .cr-market-pill-btn[data-intl="1"][data-trend="down"] .cr-mkt-pill-chg { color: #dc2626; }
      .dark .cr-market-pill-btn[data-intl="1"][data-trend="down"] .cr-mkt-pill-chg { color: #f87171; }
      .cr-mkt-alert-dot {
        width: 5px;
        height: 5px;
        border-radius: 9999px;
        background: #f59e0b;
        box-shadow: 0 0 6px #f59e0b;
        display: none;
      }
      .cr-market-pill-btn[data-alert="1"] .cr-mkt-alert-dot {
        display: inline-block;
      }
      #${MARKET_FLOAT_ID},
      .${FLOAT_HOST_CLASS} {
        position: fixed;
        z-index: 99980;
        display: inline-flex;
        align-items: center;
        user-select: none;
        touch-action: none;
        -webkit-app-region: no-drag;
        padding: 2px 7px;
        min-height: 26px;
        border-radius: 9999px;
        background: rgba(255, 255, 255, 0.88);
        border: 1px solid rgba(148, 163, 184, 0.28);
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.08);
        backdrop-filter: blur(8px);
        cursor: grab;
      }
      #${MARKET_FLOAT_ID}.is-dark,
      .${FLOAT_HOST_CLASS}.is-dark {
        background: rgba(24, 30, 42, 0.88);
        border-color: rgba(148, 163, 184, 0.24);
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.34);
      }
      #${MARKET_FLOAT_ID}.is-dragging,
      .${FLOAT_HOST_CLASS}.is-dragging {
        cursor: grabbing;
        box-shadow: 0 8px 22px rgba(14, 165, 233, 0.28);
        border-color: #0ea5e9;
      }
      #${MARKET_FLOAT_ID} {
        padding: 0;
        background: transparent;
        border: none;
        box-shadow: none;
      }
      #${MARKET_FLOAT_ID} .cr-market-pill-btn {
        height: 24px;
        padding: 0 9px;
        background: rgba(255, 255, 255, 0.88);
        border: 1px solid rgba(148, 163, 184, 0.28);
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.08);
        backdrop-filter: blur(8px);
        cursor: grab;
        -webkit-app-region: no-drag;
      }
      #${MARKET_FLOAT_ID}.is-dark .cr-market-pill-btn {
        background: rgba(24, 30, 42, 0.86);
        border-color: rgba(148, 163, 184, 0.24);
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.34);
      }
      #${MARKET_FLOAT_ID}.is-dragging .cr-market-pill-btn {
        cursor: grabbing;
        box-shadow: 0 8px 22px rgba(14, 165, 233, 0.28);
        border-color: #0ea5e9;
      }
      .${FLOAT_HOST_CLASS} .${HOST_CLASS},
      .${FLOAT_HOST_CLASS} .${QUOTA_HOST_CLASS},
      .${FLOAT_HOST_CLASS} .${SPEED_HOST_CLASS},
      .${FLOAT_HOST_CLASS} .${PLANNING_HOST_CLASS} {
        margin: 0;
      }
      #${DRAG_GHOST_ID} {
        position: fixed;
        z-index: 99999;
        pointer-events: none;
        transform: translate(-50%, -50%);
        padding: 3px 9px;
        border-radius: 9999px;
        background: rgba(14, 165, 233, 0.92);
        color: #ffffff;
        font-size: 11px;
        font-weight: 700;
        box-shadow: 0 6px 20px rgba(14, 165, 233, 0.38);
        white-space: nowrap;
      }
      .agy-composer-footer.cr-footer-drop-target {
        outline: 1.5px dashed #0ea5e9 !important;
        outline-offset: 2px;
        border-radius: 10px;
      }
      .cr-mkt-drag-stage {
        position: relative;
        width: 268px;
        height: 136px;
        border-radius: 12px;
        border: 1px dashed rgba(148, 163, 184, 0.42);
        background: rgba(148, 163, 184, 0.07);
        overflow: hidden;
        user-select: none;
        touch-action: none;
        cursor: crosshair;
      }
      .cr-mkt-drag-stage-top {
        position: absolute;
        left: 6px;
        right: 6px;
        top: 5px;
        height: 14px;
        border-radius: 5px;
        background: rgba(148, 163, 184, 0.14);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 9px;
        opacity: 0.72;
        pointer-events: none;
      }
      .cr-mkt-drag-stage-foot {
        position: absolute;
        left: 16px;
        right: 16px;
        bottom: 6px;
        height: 20px;
        border-radius: 6px;
        background: rgba(148, 163, 184, 0.14);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 9px;
        opacity: 0.72;
        pointer-events: none;
        transition: background-color 0.14s ease, outline-color 0.14s ease;
      }
      .cr-mkt-drag-stage-foot.is-hot {
        background: rgba(14, 165, 233, 0.2);
        outline: 1px dashed #0ea5e9;
        opacity: 1;
      }
      .cr-mkt-drag-handle {
        position: absolute;
        transform: translate(-50%, -50%);
        padding: 2px 6px;
        border-radius: 999px;
        color: #ffffff;
        font-size: 9.5px;
        font-weight: 700;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.25);
        cursor: grab;
        opacity: 0.85;
        transition: transform 0.12s ease, opacity 0.12s ease;
      }
      .cr-mkt-drag-handle.is-active {
        z-index: 4;
        opacity: 1;
        transform: translate(-50%, -50%) scale(1.08);
        box-shadow: 0 0 0 2px #ffffff, 0 4px 12px rgba(14, 165, 233, 0.45);
      }
      .cr-plan-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 6px 9px;
        margin-bottom: 10px;
        border-radius: 9px;
        border: 1px solid rgba(15, 23, 42, 0.08);
        background: rgba(15, 23, 42, 0.025);
        transition: border-color 0.16s ease, background-color 0.16s ease;
      }
      #${POPOVER_ID}.is-dark .cr-plan-bar {
        border-color: rgba(255, 255, 255, 0.08);
        background: rgba(255, 255, 255, 0.035);
      }
      .cr-plan-bar.is-on {
        border-color: rgba(99, 102, 241, 0.34);
        background: rgba(99, 102, 241, 0.08);
      }
      #${POPOVER_ID}.is-dark .cr-plan-bar.is-on {
        border-color: rgba(129, 140, 248, 0.36);
        background: rgba(129, 140, 248, 0.12);
      }
      .cr-plan-bar-left {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        font-size: 11px;
        font-weight: 600;
        color: var(--foreground, #0f172a);
      }
      #${POPOVER_ID}.is-dark .cr-plan-bar-left {
        color: #f1f5f9;
      }
      .cr-plan-bar-sub {
        font-size: 10px;
        font-weight: 500;
        color: var(--muted-foreground, #64748b);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .cr-plan-bar.is-on .cr-plan-bar-sub {
        color: #4f46e5;
      }
      #${POPOVER_ID}.is-dark .cr-plan-bar.is-on .cr-plan-bar-sub {
        color: #a5b4fc;
      }
      .cr-plan-pop-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
        border: 1px solid rgba(99, 102, 241, 0.28);
        background: rgba(99, 102, 241, 0.08);
        color: #4f46e5;
        font-size: 10.5px;
        font-weight: 600;
        padding: 3.5px 8px;
        border-radius: 7px;
        cursor: pointer;
        transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
      }
      #${POPOVER_ID}.is-dark .cr-plan-pop-btn {
        border-color: rgba(129, 140, 248, 0.34);
        background: rgba(129, 140, 248, 0.14);
        color: #c7d2fe;
      }
      .cr-plan-pop-btn.is-on {
        background: #4f46e5;
        border-color: #4f46e5;
        color: #ffffff;
      }
      #${POPOVER_ID}.is-dark .cr-plan-pop-btn.is-on {
        background: #6366f1;
        border-color: #6366f1;
        color: #ffffff;
      }
      .cr-plan-pop-btn:hover:not(:disabled) {
        filter: brightness(1.06);
      }
      .cr-plan-pop-btn:disabled {
        opacity: 0.65;
        cursor: wait;
      }
      .cr-trigger-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 28px;
        padding: 0 7px;
        border-radius: 9999px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--secondary-foreground, #64748b);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11.5px;
        font-weight: 600;
        line-height: 1;
        cursor: pointer;
        outline: none;
        transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
      }
      .cr-trigger-btn:hover,
      .cr-trigger-btn.is-open {
        background: var(--secondary, rgba(148, 163, 184, 0.14));
        color: var(--foreground, #0f172a);
      }
      .cr-trigger-btn[data-level="warn"] .cr-pct-text { color: #d97706; }
      .dark .cr-trigger-btn[data-level="warn"] .cr-pct-text { color: #fbbf24; }
      .cr-trigger-btn[data-level="danger"] .cr-pct-text { color: #dc2626; }
      .dark .cr-trigger-btn[data-level="danger"] .cr-pct-text { color: #f87171; }
      .cr-graphic-slot {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .cr-pct-text {
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.02em;
      }
      @container input-footer (max-width: 430px) {
        .cr-pct-text { display: none !important; }
        .cr-trigger-btn { padding: 0 5px; }
      }

      /* 玻璃水瓶波浪与气泡动画 */
      @keyframes cr-wave-shift {
        0% { transform: translateX(0); }
        100% { transform: translateX(-14px); }
      }
      @keyframes cr-bubble-up {
        0% { transform: translateY(0) scale(0.85); opacity: 0; }
        25% { opacity: 0.85; }
        100% { transform: translateY(-7px) scale(1.1); opacity: 0; }
      }
      /* 环形毛毛虫节段呼吸蠕动动画 */
      @keyframes cr-bug-pulse {
        0%, 100% { transform: scale(0.93); }
        50% { transform: scale(1.08); }
      }
      /* 中心呼吸光点 */
      @keyframes cr-core-pulse {
        0%, 100% { opacity: 0.72; transform: scale(0.95); }
        50% { opacity: 1; transform: scale(1.12); }
      }
      /* 星云滑块微星闪烁 */
      @keyframes cr-star-twinkle {
        0%, 100% { opacity: 0.45; transform: scale(0.85); }
        50% { opacity: 1; transform: scale(1.15); }
      }

      .cr-anim-on .cr-wave-front { animation: cr-wave-shift 2.2s linear infinite; }
      .cr-anim-on .cr-wave-back { animation: cr-wave-shift 3.4s linear infinite reverse; }
      .cr-anim-on .cr-bubble-1 { animation: cr-bubble-up 2.4s ease-in infinite; }
      .cr-anim-on .cr-bubble-2 { animation: cr-bubble-up 2.9s ease-in 1.1s infinite; }
      .cr-anim-on .cr-bug-seg {
        transform-box: fill-box;
        transform-origin: center;
        animation: cr-bug-pulse 1.6s ease-in-out infinite;
      }
      .cr-anim-on .cr-ring-core {
        transform-origin: center;
        animation: cr-core-pulse 2.2s ease-in-out infinite;
      }

      /* 思考中动画关键帧：铁山靠 / 敲代码 / 奔跑猫 / 火箭 / 自定义动作 */
      @keyframes cr-code-hand {
        0%, 100% { transform: translateY(0px); }
        50% { transform: translateY(-2.2px); }
      }
      @keyframes cr-run-ltr {
        0% { transform: translateX(-22px) translateY(0px); opacity: 0.15; }
        12% { opacity: 1; }
        30% { transform: translateX(-8px) translateY(-2.2px) rotate(3deg); }
        52% { transform: translateX(4px) translateY(0.4px) rotate(-2deg); }
        76% { transform: translateX(15px) translateY(-2.1px) rotate(3deg); opacity: 1; }
        100% { transform: translateX(26px) translateY(0px); opacity: 0.1; }
      }
      @keyframes cr-cat-leg-a {
        0%, 100% { transform: rotate(-26deg); }
        50% { transform: rotate(24deg); }
      }
      @keyframes cr-cat-leg-b {
        0%, 100% { transform: rotate(24deg); }
        50% { transform: rotate(-26deg); }
      }
      @keyframes cr-cat-tail {
        0%, 100% { transform: rotate(-16deg); }
        50% { transform: rotate(18deg); }
      }
      @keyframes cr-rkt-fly {
        0% { transform: translateY(22px) scale(0.9); opacity: 0.15; }
        14% { transform: translateY(3px) scale(1); opacity: 1; }
        22% { transform: translate(-0.8px, 3.6px) scale(1); }
        30% { transform: translate(0.8px, 2.2px) scale(1); }
        42% { transform: translateY(-2px) scale(1.02); opacity: 1; }
        88% { transform: translateY(-28px) scale(0.95); opacity: 0.95; }
        100% { transform: translateY(-34px) scale(0.9); opacity: 0; }
      }
      @keyframes cr-rkt-stars {
        0% { transform: translateY(-14px); opacity: 0.25; }
        50% { opacity: 0.95; }
        100% { transform: translateY(22px); opacity: 0.15; }
      }
      @keyframes cr-rkt-smoke {
        0%, 18% { transform: scale(0.4); opacity: 0; }
        32% { transform: scale(1.05); opacity: 0.72; }
        65%, 100% { transform: scale(1.65) translateY(4px); opacity: 0; }
      }
      @keyframes cr-rkt-flame {
        0%, 100% { transform: scaleY(0.95); opacity: 0.9; }
        50% { transform: scaleY(1.45); opacity: 1; }
      }
      @keyframes cr-think-bounce {
        0%, 100% { transform: translateY(0px) scale(1); }
        50% { transform: translateY(-3.5px) scale(1.06); }
      }
      @keyframes cr-think-run-ltr {
        0% { transform: translateX(-20px) translateY(0px) rotate(-4deg); opacity: 0.2; }
        15% { opacity: 1; }
        38% { transform: translateX(-4px) translateY(-2.5px) rotate(4deg); }
        68% { transform: translateX(9px) translateY(0px) rotate(-3deg); opacity: 1; }
        100% { transform: translateX(22px) translateY(-1.5px) rotate(4deg); opacity: 0.15; }
      }
      @keyframes cr-think-spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      @keyframes cr-think-pulse {
        0%, 100% { transform: scale(0.9); opacity: 0.82; }
        50% { transform: scale(1.16); opacity: 1; }
      }
      .cr-code-hand-l { animation: cr-code-hand 0.38s ease-in-out infinite; }
      .cr-code-hand-r { animation: cr-code-hand 0.38s ease-in-out 0.19s infinite; }
      .cr-code-spark { transform-box: fill-box; transform-origin: center; animation: cr-star-twinkle 0.85s ease-in-out infinite; }
      .cr-cat-runner { transform-box: fill-box; transform-origin: center; animation: cr-run-ltr 1.85s linear infinite; }
      .cr-cat-leg-a { transform-box: fill-box; transform-origin: 50% 0%; animation: cr-cat-leg-a 0.46s ease-in-out infinite; }
      .cr-cat-leg-b { transform-box: fill-box; transform-origin: 50% 0%; animation: cr-cat-leg-b 0.46s ease-in-out infinite; }
      .cr-cat-tail { transform-box: fill-box; transform-origin: 0% 80%; animation: cr-cat-tail 0.62s ease-in-out infinite; }
      .cr-rkt-ship { transform-box: fill-box; transform-origin: center; animation: cr-rkt-fly 2.8s cubic-bezier(0.38, 0.02, 0.72, 1) infinite; }
      .cr-rkt-stars { transform-box: fill-box; transform-origin: center; animation: cr-rkt-stars 1.25s linear infinite; }
      .cr-rkt-smoke { transform-box: fill-box; transform-origin: center; animation: cr-rkt-smoke 2.8s ease-out infinite; }
      .cr-rkt-flame { transform-box: fill-box; transform-origin: top center; animation: cr-rkt-flame 0.28s ease-in-out infinite; }
      @keyframes cr-tsk-torso {
        0%, 100% { transform: translate(-1.8px, 0px) rotate(-14deg); }
        32% { transform: translate(3.2px, 0.9px) rotate(17deg); }
        48% { transform: translate(1.0px, 0.2px) rotate(5deg); }
        76% { transform: translate(-2.2px, 0.4px) rotate(-17deg); }
      }
      @keyframes cr-tsk-stance {
        0%, 100% { transform: scaleY(1); }
        32% { transform: scaleY(0.91); }
        76% { transform: scaleY(0.95); }
      }
      @keyframes cr-tsk-impact {
        0%, 22%, 52%, 100% { opacity: 0; transform: scale(0.5); }
        34% { opacity: 1; transform: scale(1.15); }
      }
      .cr-tsk-torso { transform-box: fill-box; transform-origin: 50% 95%; animation: cr-tsk-torso 0.88s cubic-bezier(0.35, 0.05, 0.25, 1) infinite; }
      .cr-tsk-stance { transform-box: fill-box; transform-origin: 50% 100%; animation: cr-tsk-stance 0.88s ease-in-out infinite; }
      .cr-tsk-impact { transform-box: fill-box; transform-origin: center; animation: cr-tsk-impact 0.88s ease-out infinite; }
      @keyframes cr-tsk-groove {
        0%, 100% { transform: translate3d(0, 0px, 0) scale(1, 1) rotate(-1.5deg); }
        30% { transform: translate3d(1px, -1.6px, 0) scale(1.05, 0.96) rotate(2deg); }
        62% { transform: translate3d(-0.8px, 0.4px, 0) scale(0.98, 1.03) rotate(-2deg); }
      }
      @keyframes cr-tsk-shadow-pulse {
        0%, 100% { transform: scaleX(0.9); opacity: 0.34; }
        30% { transform: scaleX(1.18); opacity: 0.56; }
        62% { transform: scaleX(0.96); opacity: 0.4; }
      }
      .cr-tsk-cutout-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        overflow: visible;
      }
      .cr-tsk-floor-shadow {
        position: absolute;
        left: 18%;
        right: 18%;
        bottom: -1px;
        height: 3px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.38);
        filter: blur(1px);
        animation: cr-tsk-shadow-pulse 0.78s ease-in-out infinite;
        pointer-events: none;
      }
      .dark .cr-tsk-floor-shadow {
        background: rgba(251, 146, 60, 0.32);
      }
      .cr-tsk-cutout-img {
        display: block;
        object-fit: contain;
        filter: drop-shadow(0 1px 2px rgba(15, 23, 42, 0.28));
        transform-origin: 50% 92%;
        animation: cr-tsk-groove 0.78s ease-in-out infinite;
      }
      .dark .cr-tsk-cutout-img {
        filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.65));
      }
      .cr-think-motion-bounce { display: inline-flex; align-items: center; justify-content: center; animation: cr-think-bounce 0.72s ease-in-out infinite; }
      .cr-think-motion-run { display: inline-flex; align-items: center; justify-content: center; animation: cr-think-run-ltr 1.8s linear infinite; }
      .cr-think-motion-spin { display: inline-flex; align-items: center; justify-content: center; animation: cr-think-spin 1.5s linear infinite; }
      .cr-think-motion-pulse { display: inline-flex; align-items: center; justify-content: center; animation: cr-think-pulse 1.05s ease-in-out infinite; }
      .cr-trigger-btn.is-thinking {
        background: rgba(249, 115, 22, 0.1);
        box-shadow: inset 0 0 0 1px rgba(249, 115, 22, 0.28);
      }
      .dark .cr-trigger-btn.is-thinking {
        background: rgba(251, 146, 60, 0.14);
        box-shadow: inset 0 0 0 1px rgba(251, 146, 60, 0.34);
      }
      .${STREAM_THINK_HOST_CLASS} {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        flex-shrink: 0;
        order: -1;
        margin-right: 4px;
        vertical-align: middle;
        pointer-events: none;
      }
      .${STREAM_THINK_HOST_CLASS}.is-on-chip {
        width: 22px;
        height: 22px;
        margin-right: 2px;
      }
      .${STREAM_THINK_HOST_CLASS}.is-wide {
        width: auto;
        min-width: 24px;
      }
      .${STEP_CHIP_ANIM_CLASS} > svg {
        display: none !important;
      }
      .cr-think-live-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.12);
        border: 1px solid rgba(148, 163, 184, 0.22);
        font-size: 11px;
        color: inherit;
        white-space: nowrap;
      }
      .cr-think-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 9px;
      }
      @media (max-width: 600px) {
        .cr-think-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      .cr-think-custom-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 10px;
        padding-top: 10px;
        border-top: 1px solid rgba(148, 163, 184, 0.16);
      }
      .cr-pet-mood-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
      }
      @media (max-width: 680px) {
        .cr-pet-mood-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      .cr-pet-mood-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 5px;
        padding: 9px 7px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(148, 163, 184, 0.05);
        text-align: center;
      }
      .cr-pet-mood-thumb {
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        background: rgba(15, 23, 42, 0.06);
        overflow: hidden;
      }
      .dark .cr-pet-mood-thumb {
        background: rgba(255, 255, 255, 0.06);
      }
      .cr-pet-mood-thumb img {
        max-width: 42px;
        max-height: 42px;
        object-fit: contain;
        display: block;
      }
      .cr-pet-mood-actions {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 4px;
      }

      /* 悬浮详情卡片（原生 Antigravity 卡片材质 + 统一凹槽与浮块语言） */
      #${POPOVER_ID} {
        position: fixed;
        left: 0;
        top: 0;
        z-index: 99995;
        width: 306px;
        padding: 13px 14px 12px;
        border-radius: 16px;
        background: var(--card, #ffffff);
        color: var(--foreground, #0a0a0c);
        box-shadow: 0 0 0 1px rgba(10, 10, 12, 0.08), 0 12px 28px -4px rgba(10, 10, 12, 0.12), 0 2px 6px rgba(10, 10, 12, 0.04);
        contain: layout style;
        font-family: "Google Sans Flex", "Google Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        font-size: 12px;
        opacity: 0;
        pointer-events: none;
        transform: translateY(5px) scale(0.985);
        transition: opacity 0.15s ease, transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);
      }
      #${POPOVER_ID}.is-dark {
        background: var(--card, #181a20);
        color: var(--foreground, #f4f4f5);
        box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.09), 0 16px 36px rgba(0, 0, 0, 0.52), 0 3px 8px rgba(0, 0, 0, 0.28);
      }
      #${POPOVER_ID}.is-open {
        opacity: 1;
        pointer-events: auto;
        transform: translateY(0) scale(1);
      }
      .cr-pop-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 10px;
      }
      .cr-pop-hero {
        display: flex;
        align-items: baseline;
        gap: 7px;
        min-width: 0;
      }
      .cr-pop-pct {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 18px;
        font-weight: 800;
        letter-spacing: -0.03em;
        line-height: 1;
      }
      .cr-pop-cap {
        font-size: 11px;
        color: var(--muted-foreground, #71717a);
        white-space: nowrap;
      }
      .cr-pop-head-right {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .cr-step-picker {
        position: relative;
        display: inline-flex;
        align-items: center;
      }
      .cr-pop-steps-tag {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        border: 1px solid transparent;
        font-family: inherit;
        font-size: 10.5px;
        font-weight: 500;
        color: var(--muted-foreground, #71717a);
        padding: 2px 6px;
        border-radius: 999px;
        background: var(--muted, rgba(10, 10, 12, 0.04));
        cursor: pointer;
        outline: none;
        transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
      }
      .cr-pop-steps-tag:hover:not(:disabled) {
        background: var(--secondary, rgba(10, 10, 12, 0.08));
        color: var(--foreground, #0a0a0c);
      }
      .cr-pop-steps-tag:disabled {
        cursor: default;
        opacity: 0.72;
      }
      #${POPOVER_ID}.is-dark .cr-pop-steps-tag {
        background: rgba(255, 255, 255, 0.06);
        color: #a1a1aa;
      }
      #${POPOVER_ID}.is-dark .cr-pop-steps-tag:hover:not(:disabled) {
        background: rgba(255, 255, 255, 0.11);
        color: #f4f4f5;
      }
      .cr-pop-steps-tag.is-replaying {
        background: rgba(99, 102, 241, 0.12);
        border-color: rgba(99, 102, 241, 0.32);
        color: #4f46e5;
        font-weight: 650;
      }
      #${POPOVER_ID}.is-dark .cr-pop-steps-tag.is-replaying {
        background: rgba(129, 140, 248, 0.18);
        border-color: rgba(129, 140, 248, 0.38);
        color: #a5b4fc;
      }
      .cr-step-caret {
        width: 10px;
        height: 10px;
        opacity: 0.7;
        flex-shrink: 0;
        transition: transform 0.14s ease;
      }
      .cr-pop-steps-tag[aria-expanded="true"] .cr-step-caret {
        transform: rotate(180deg);
      }
      .cr-step-menu {
        position: absolute;
        right: 0;
        top: calc(100% + 6px);
        z-index: 35;
        width: 268px;
        max-height: 256px;
        overflow-y: auto;
        padding: 4px;
        border-radius: 12px;
        background: var(--card, #ffffff);
        color: var(--foreground, #0a0a0c);
        box-shadow: 0 0 0 1px rgba(10, 10, 12, 0.09), 0 12px 26px -4px rgba(10, 10, 12, 0.16), 0 2px 6px rgba(10, 10, 12, 0.06);
        opacity: 0;
        pointer-events: none;
        transform: translateY(-4px) scale(0.985);
        transition: opacity 0.12s ease, transform 0.14s cubic-bezier(0.16, 1, 0.3, 1);
        scrollbar-width: thin;
      }
      .cr-step-menu.is-open {
        opacity: 1;
        pointer-events: auto;
        transform: translateY(0) scale(1);
      }
      #${POPOVER_ID}.is-dark .cr-step-menu {
        background: var(--card, #1d2028);
        color: #f4f4f5;
        box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.11), 0 16px 34px rgba(0, 0, 0, 0.56);
      }
      .cr-step-menu::-webkit-scrollbar {
        width: 5px;
      }
      .cr-step-menu::-webkit-scrollbar-thumb {
        border-radius: 999px;
        background: rgba(113, 113, 122, 0.28);
      }
      .cr-step-option {
        width: 100%;
        border: none;
        border-radius: 8px;
        background: transparent;
        color: inherit;
        font-family: inherit;
        font-size: 11px;
        font-weight: 500;
        padding: 5.5px 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        text-align: left;
        cursor: pointer;
        transition: background-color 0.12s ease, color 0.12s ease;
      }
      .cr-step-option:hover {
        background: var(--muted, rgba(10, 10, 12, 0.055));
      }
      #${POPOVER_ID}.is-dark .cr-step-option:hover {
        background: rgba(255, 255, 255, 0.08);
      }
      .cr-step-option.is-active {
        background: rgba(99, 102, 241, 0.11);
        color: #4f46e5;
        font-weight: 650;
      }
      #${POPOVER_ID}.is-dark .cr-step-option.is-active {
        background: rgba(129, 140, 248, 0.16);
        color: #a5b4fc;
      }
      .cr-step-opt-left {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
        flex: 1;
      }
      .cr-step-opt-id {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
        font-weight: 700;
        flex-shrink: 0;
      }
      .cr-step-opt-prompt {
        font-size: 10px;
        color: var(--muted-foreground, #71717a);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
      }
      .cr-step-opt-right {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
      }
      .cr-step-delta {
        font-size: 9.5px;
        font-weight: 650;
        padding: 1px 4px;
        border-radius: 4px;
        color: var(--muted-foreground, #71717a);
        background: rgba(113, 113, 122, 0.1);
      }
      .cr-step-delta.is-spike {
        color: #d97706;
        background: rgba(245, 158, 11, 0.14);
      }
      #${POPOVER_ID}.is-dark .cr-step-delta.is-spike {
        color: #fbbf24;
        background: rgba(245, 158, 11, 0.18);
      }
      .cr-step-delta.is-drop {
        color: #059669;
        background: rgba(16, 185, 129, 0.14);
      }
      #${POPOVER_ID}.is-dark .cr-step-delta.is-drop {
        color: #34d399;
        background: rgba(16, 185, 129, 0.18);
      }
      .cr-step-live-dot {
        width: 6px;
        height: 6px;
        border-radius: 999px;
        background: #10b981;
        flex-shrink: 0;
      }
      .cr-step-replay-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 5px 8px;
        margin-bottom: 10px;
        border-radius: 9px;
        border: 1px solid rgba(99, 102, 241, 0.26);
        background: rgba(99, 102, 241, 0.08);
        font-size: 10.5px;
        line-height: 1.25;
      }
      #${POPOVER_ID}.is-dark .cr-step-replay-bar {
        border-color: rgba(129, 140, 248, 0.3);
        background: rgba(129, 140, 248, 0.12);
      }
      .cr-step-replay-bar.is-hidden {
        display: none;
      }
      .cr-step-replay-info {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
        font-weight: 600;
        color: #4f46e5;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #${POPOVER_ID}.is-dark .cr-step-replay-info {
        color: #c7d2fe;
      }
      .cr-step-replay-actions {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        flex-shrink: 0;
      }
      .cr-step-nav-btn {
        border: 1px solid rgba(99, 102, 241, 0.28);
        background: rgba(255, 255, 255, 0.72);
        color: #4f46e5;
        font-family: inherit;
        font-size: 10px;
        font-weight: 650;
        padding: 2px 5.5px;
        border-radius: 6px;
        cursor: pointer;
        line-height: 1.2;
      }
      #${POPOVER_ID}.is-dark .cr-step-nav-btn {
        background: rgba(30, 34, 46, 0.72);
        border-color: rgba(129, 140, 248, 0.34);
        color: #c7d2fe;
      }
      .cr-step-nav-btn:hover:not(:disabled) {
        background: #4f46e5;
        border-color: #4f46e5;
        color: #ffffff;
      }
      .cr-step-nav-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
      .cr-step-fork-btn {
        border-color: rgba(16, 185, 129, 0.36);
        background: rgba(16, 185, 129, 0.11);
        color: #059669;
      }
      #${POPOVER_ID}.is-dark .cr-step-fork-btn {
        border-color: rgba(52, 211, 153, 0.4);
        background: rgba(16, 185, 129, 0.16);
        color: #6ee7b7;
      }
      .cr-step-fork-btn:hover:not(:disabled) {
        background: #059669;
        border-color: #059669;
        color: #ffffff;
      }
      .cr-step-fork-btn.is-err {
        border-color: rgba(239, 68, 68, 0.42);
        background: rgba(239, 68, 68, 0.12);
        color: #dc2626;
      }
      #${POPOVER_ID}.is-dark .cr-step-fork-btn.is-err {
        color: #fca5a5;
      }
      .cr-step-menu-tabs {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 2px;
        border-radius: 7px;
        background: rgba(113, 113, 122, 0.12);
      }
      #${POPOVER_ID}.is-dark .cr-step-menu-tabs {
        background: rgba(255, 255, 255, 0.08);
      }
      .cr-step-tab-btn {
        border: none;
        border-radius: 5px;
        background: transparent;
        color: var(--muted-foreground, #71717a);
        font-family: inherit;
        font-size: 9.5px;
        font-weight: 600;
        padding: 2px 6px;
        cursor: pointer;
        transition: background-color 0.12s ease, color 0.12s ease;
      }
      .cr-step-tab-btn.is-active {
        background: #ffffff;
        color: var(--foreground, #0a0a0c);
        box-shadow: 0 1px 2px rgba(10, 10, 12, 0.1);
      }
      #${POPOVER_ID}.is-dark .cr-step-tab-btn.is-active {
        background: #2b303c;
        color: #f4f4f5;
      }
      @keyframes crJumpHighlightPulse {
        0% { box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.65), 0 0 18px rgba(99, 102, 241, 0.25); }
        100% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0), 0 0 0 rgba(99, 102, 241, 0); }
      }
      .cr-jump-highlight {
        border-radius: 10px;
        animation: crJumpHighlightPulse 1.3s ease-out;
      }
      .cr-open-settings-btn {
        width: 25px;
        height: 25px;
        padding: 0;
        border: none;
        border-radius: 8px;
        background: transparent;
        color: var(--muted-foreground, #71717a);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: color 0.14s ease, background-color 0.14s ease, transform 0.2s ease;
      }
      .cr-open-settings-btn:hover {
        color: var(--foreground, #0a0a0c);
        background: var(--secondary, rgba(10, 10, 12, 0.06));
        transform: rotate(28deg);
      }
      #${POPOVER_ID}.is-dark .cr-open-settings-btn:hover {
        color: #f4f4f5;
        background: rgba(255, 255, 255, 0.09);
      }

      /* 原创微刻度分段胶囊用量槽 */
      .cr-gauge-track {
        position: relative;
        display: flex;
        align-items: stretch;
        gap: 2px;
        height: 10px;
        padding: 2px;
        border-radius: 999px;
        background: var(--muted, rgba(10, 10, 12, 0.045));
        box-shadow: inset 0 1px 2px rgba(10, 10, 12, 0.06);
        margin-bottom: 9px;
        overflow: hidden;
      }
      #${POPOVER_ID}.is-dark .cr-gauge-track {
        background: rgba(255, 255, 255, 0.06);
        box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.35);
      }
      .cr-gauge-mark {
        position: absolute;
        top: 1px;
        bottom: 1px;
        width: 1px;
        background: rgba(10, 10, 12, 0.08);
        pointer-events: none;
      }
      #${POPOVER_ID}.is-dark .cr-gauge-mark {
        background: rgba(255, 255, 255, 0.09);
      }
      .cr-seg-cache,
      .cr-seg-input,
      .cr-seg-output {
        height: 100%;
        border-radius: 999px;
        transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .cr-seg-cache { background: #10b981; }
      .cr-seg-input { background: var(--primary, #2f75c3); }
      .cr-seg-output { background: #7c6af6; }

      /* 三列紧凑指标胶囊 */
      .cr-stat-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 6px;
        margin-bottom: 11px;
      }
      .cr-stat-chip {
        padding: 6px 8px;
        border-radius: 10px;
        background: var(--muted, rgba(10, 10, 12, 0.038));
      }
      #${POPOVER_ID}.is-dark .cr-stat-chip {
        background: rgba(255, 255, 255, 0.045);
      }
      .cr-stat-label {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 10px;
        color: var(--muted-foreground, #71717a);
        margin-bottom: 2px;
      }
      .cr-dot { width: 6px; height: 6px; border-radius: 999px; flex-shrink: 0; }
      .cr-stat-val {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11.5px;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* 紧凑单行生成速度体检条（有数据时自动显现） */
      .cr-speed-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 5px 8px;
        margin-bottom: 10px;
        border-radius: 9px;
        background: var(--muted, rgba(10, 10, 12, 0.036));
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
        line-height: 1.25;
      }
      #${POPOVER_ID}.is-dark .cr-speed-bar {
        background: rgba(255, 255, 255, 0.045);
      }
      .cr-speed-bar.is-hidden {
        display: none;
      }
      .cr-speed-left {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-weight: 700;
        color: var(--foreground, #0a0a0c);
        white-space: nowrap;
      }
      #${POPOVER_ID}.is-dark .cr-speed-left {
        color: #f4f4f5;
      }
      .cr-speed-grade {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 15px;
        height: 15px;
        padding: 0 4px;
        border-radius: 5px;
        font-size: 9.5px;
        font-weight: 800;
        color: #ffffff;
        background: #10b981;
      }
      .cr-speed-grade.is-S { background: #059669; }
      .cr-speed-grade.is-A { background: #0ea5e9; }
      .cr-speed-grade.is-B { background: #6366f1; }
      .cr-speed-grade.is-C { background: #f59e0b; }
      .cr-speed-grade.is-D { background: #ef4444; }
      .cr-speed-meta {
        color: var(--muted-foreground, #71717a);
        font-size: 10px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #${POPOVER_ID}.is-dark .cr-speed-meta {
        color: #a1a1aa;
      }
      .cr-rehydrate-dot {
        display: none;
        width: 6px;
        height: 6px;
        border-radius: 999px;
        background: #10b981;
        box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.25);
        flex-shrink: 0;
      }
      .cr-rehydrate-dot.is-on {
        display: inline-block;
      }

      /* 融合式磁吸思考深度滑轨（单行一体化，支持点击与拖拽） */
      .cr-effort-box {
        margin-bottom: 11px;
      }
      .cr-effort-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 6px;
      }
      .cr-effort-caption {
        font-size: 11px;
        font-weight: 600;
        color: var(--muted-foreground, #71717a);
        flex-shrink: 0;
      }
      /* 右侧按系列去重的紧凑模型切换器（左侧带周额度与 5h 额度双圆环） */
      .cr-model-picker {
        position: relative;
        max-width: 210px;
        min-width: 0;
      }
      .cr-effort-model-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        max-width: 100%;
        padding: 2px 6px 2px 6px;
        border: 1px solid transparent;
        border-radius: 7px;
        background: transparent;
        color: var(--muted-foreground, #71717a);
        font-family: inherit;
        font-size: 10.5px;
        font-weight: 500;
        line-height: 1.35;
        cursor: pointer;
        transition: color 0.14s ease, background-color 0.14s ease, border-color 0.14s ease;
      }
      .cr-effort-model-btn:hover,
      .cr-effort-model-btn.is-open {
        color: var(--foreground, #0a0a0c);
        background: var(--secondary, rgba(10, 10, 12, 0.055));
        border-color: rgba(10, 10, 12, 0.08);
      }
      #${POPOVER_ID}.is-dark .cr-effort-model-btn:hover,
      #${POPOVER_ID}.is-dark .cr-effort-model-btn.is-open {
        color: #f4f4f5;
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.11);
      }
      .cr-effort-model-btn.is-static {
        cursor: default;
        padding-right: 4px;
      }
      .cr-effort-model-btn.is-static:hover {
        color: var(--muted-foreground, #71717a);
        background: transparent;
        border-color: transparent;
      }
      .cr-effort-model-btn.is-static .cr-model-caret {
        display: none;
      }
      .cr-model-btn-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .cr-model-caret {
        width: 10px;
        height: 10px;
        flex-shrink: 0;
        opacity: 0.72;
        transition: transform 0.16s ease, opacity 0.14s ease;
      }
      .cr-effort-model-btn.is-open .cr-model-caret {
        transform: rotate(180deg);
        opacity: 1;
      }
      .cr-quota-pair {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        flex-shrink: 0;
      }
      .cr-quota-pair:empty {
        display: none;
      }
      .cr-quota-ring-svg {
        display: block;
        flex-shrink: 0;
      }
      /* 悬停秒出迷你额度气泡（独立挂于顶层避免被下拉菜单滚动容器裁切） */
      #${QUOTA_TIP_ID} {
        position: fixed;
        z-index: 2147483647;
        pointer-events: none;
        padding: 6px 9px;
        border-radius: 10px;
        background: var(--card, #ffffff);
        color: var(--foreground, #0a0a0c);
        box-shadow: 0 0 0 1px rgba(10, 10, 12, 0.09), 0 10px 24px -4px rgba(10, 10, 12, 0.16), 0 2px 6px rgba(10, 10, 12, 0.05);
        font-family: "Google Sans Flex", "Google Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        font-size: 10.5px;
        line-height: 1.35;
        display: flex;
        flex-direction: column;
        gap: 3px;
        opacity: 0;
        transform: translateY(3px) scale(0.98);
        transition: opacity 0.1s ease, transform 0.12s cubic-bezier(0.16, 1, 0.3, 1);
      }
      #${QUOTA_TIP_ID}.is-dark {
        background: var(--card, #1d2028);
        color: #f4f4f5;
        box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.12), 0 14px 30px rgba(0, 0, 0, 0.56);
      }
      #${QUOTA_TIP_ID}.is-open {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
      .cr-qtip-row {
        display: flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
      }
      .cr-qtip-dot {
        width: 6px;
        height: 6px;
        border-radius: 999px;
        flex-shrink: 0;
      }
      .cr-qtip-name {
        color: var(--muted-foreground, #71717a);
        font-weight: 500;
        min-width: 34px;
      }
      #${QUOTA_TIP_ID}.is-dark .cr-qtip-name {
        color: #a1a1aa;
      }
      .cr-qtip-pct {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        min-width: 28px;
      }
      .cr-qtip-reset {
        color: var(--muted-foreground, #71717a);
        font-size: 10px;
      }
      #${QUOTA_TIP_ID}.is-dark .cr-qtip-reset {
        color: #a1a1aa;
      }
      /* 模型系列下拉浮层（默认向上展开避免触碰窗口底边） */
      .cr-model-menu {
        position: absolute;
        right: 0;
        bottom: calc(100% + 6px);
        z-index: 30;
        width: 256px;
        max-height: 256px;
        overflow-y: auto;
        padding: 4px;
        border-radius: 12px;
        background: var(--card, #ffffff);
        color: var(--foreground, #0a0a0c);
        box-shadow: 0 0 0 1px rgba(10, 10, 12, 0.09), 0 12px 26px -4px rgba(10, 10, 12, 0.16), 0 2px 6px rgba(10, 10, 12, 0.06);
        opacity: 0;
        pointer-events: none;
        transform: translateY(4px) scale(0.985);
        transition: opacity 0.12s ease, transform 0.14s cubic-bezier(0.16, 1, 0.3, 1);
        scrollbar-width: thin;
      }
      .cr-model-menu.is-down {
        top: calc(100% + 6px);
        bottom: auto;
        transform: translateY(-4px) scale(0.985);
      }
      .cr-model-menu.is-open {
        opacity: 1;
        pointer-events: auto;
        transform: translateY(0) scale(1);
      }
      #${POPOVER_ID}.is-dark .cr-model-menu {
        background: var(--card, #1d2028);
        color: #f4f4f5;
        box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.11), 0 16px 34px rgba(0, 0, 0, 0.56);
      }
      .cr-model-menu::-webkit-scrollbar {
        width: 5px;
      }
      .cr-model-menu::-webkit-scrollbar-thumb {
        border-radius: 999px;
        background: rgba(113, 113, 122, 0.28);
      }
      .cr-model-option {
        width: 100%;
        border: none;
        border-radius: 8px;
        background: transparent;
        color: inherit;
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 500;
        padding: 6px 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        text-align: left;
        cursor: pointer;
        transition: background-color 0.12s ease, color 0.12s ease;
      }
      .cr-model-option:hover {
        background: var(--muted, rgba(10, 10, 12, 0.055));
      }
      #${POPOVER_ID}.is-dark .cr-model-option:hover {
        background: rgba(255, 255, 255, 0.08);
      }
      .cr-model-option.is-active {
        background: rgba(47, 117, 195, 0.11);
        color: var(--primary, #2f75c3);
        font-weight: 650;
      }
      #${POPOVER_ID}.is-dark .cr-model-option.is-active {
        background: rgba(96, 165, 250, 0.16);
        color: #93c5fd;
      }
      .cr-model-menu-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 3px 8px 4px;
        margin-bottom: 2px;
        border-bottom: 1px solid rgba(113, 113, 122, 0.12);
        font-size: 9.5px;
        font-weight: 600;
        color: var(--muted-foreground, #71717a);
        opacity: 0.85;
        user-select: none;
      }
      #${POPOVER_ID}.is-dark .cr-model-menu-head {
        border-bottom-color: rgba(255, 255, 255, 0.08);
      }
      .cr-model-option-left {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        flex: 1;
      }
      .cr-model-option-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
      }
      .cr-model-option-right {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .cr-model-option-meta {
        font-size: 10px;
        font-weight: 500;
        color: var(--muted-foreground, #71717a);
        opacity: 0.85;
      }
      .cr-model-option.is-active .cr-model-option-meta {
        color: inherit;
        opacity: 0.8;
      }
      .cr-model-option-check {
        width: 12px;
        height: 12px;
        opacity: 0;
        flex-shrink: 0;
      }
      .cr-model-option.is-active .cr-model-option-check {
        opacity: 1;
      }
      .cr-effort-rail {
        position: relative;
        height: 32px;
        padding: 3px;
        border-radius: 11px;
        background: var(--muted, rgba(10, 10, 12, 0.045));
        box-shadow: inset 0 0 0 1px rgba(10, 10, 12, 0.055);
        cursor: pointer;
        touch-action: none;
        overflow: hidden;
      }
      #${POPOVER_ID}.is-dark .cr-effort-rail {
        background: rgba(255, 255, 255, 0.055);
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.07);
      }
      .cr-effort-rail.is-single {
        cursor: default;
        opacity: 0.8;
      }
      /* 底部精致能量进度光带 */
      .cr-effort-energy {
        position: absolute;
        left: 3px;
        bottom: 0;
        height: 2.5px;
        border-radius: 999px;
        background: linear-gradient(90deg, #2f75c3, #4f46e5);
        pointer-events: none;
        transition: width 0.2s cubic-bezier(0.22, 1, 0.36, 1), background 0.2s ease;
      }
      /* 磁吸纯白/深灰浮块 */
      .cr-effort-pill {
        position: absolute;
        top: 3px;
        bottom: 3px;
        left: 3px;
        border-radius: 8px;
        background: #ffffff;
        box-shadow: 0 1px 3px rgba(10, 10, 12, 0.1), 0 0 0 1px rgba(10, 10, 12, 0.05);
        pointer-events: none;
        transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), width 0.18s ease;
      }
      #${POPOVER_ID}.is-dark .cr-effort-pill {
        background: #282c37;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.36), 0 0 0 1px rgba(255, 255, 255, 0.08);
      }
      .cr-effort-rail.is-dragging .cr-effort-pill,
      .cr-effort-rail.is-dragging .cr-effort-energy {
        transition: none;
      }
      .cr-effort-grid {
        position: relative;
        z-index: 1;
        display: grid;
        height: 100%;
      }
      .cr-effort-step {
        border: none;
        background: transparent;
        color: var(--muted-foreground, #71717a);
        font-size: 11px;
        font-weight: 600;
        padding: 0 2px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        cursor: pointer;
        user-select: none;
        transition: color 0.15s ease;
      }
      .cr-effort-step:hover {
        color: var(--foreground, #0a0a0c);
      }
      #${POPOVER_ID}.is-dark .cr-effort-step:hover {
        color: #f4f4f5;
      }
      .cr-effort-step.is-active {
        color: var(--foreground, #0a0a0c);
        font-weight: 700;
      }
      #${POPOVER_ID}.is-dark .cr-effort-step.is-active {
        color: #ffffff;
      }
      .cr-effort-dot {
        width: 5px;
        height: 5px;
        border-radius: 999px;
        opacity: 0.35;
        transition: opacity 0.15s ease, transform 0.15s ease;
      }
      .cr-effort-step.is-active .cr-effort-dot {
        opacity: 1;
        transform: scale(1.15);
      }

      /* 底部统一风格分段栏 */
      .cr-pop-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .cr-limit-group {
        display: inline-flex;
        gap: 2px;
        padding: 2px;
        border-radius: 9px;
        background: var(--muted, rgba(10, 10, 12, 0.045));
        box-shadow: inset 0 0 0 1px rgba(10, 10, 12, 0.045);
      }
      #${POPOVER_ID}.is-dark .cr-limit-group {
        background: rgba(255, 255, 255, 0.055);
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
      }
      .cr-limit-btn {
        border: none;
        background: transparent;
        color: var(--muted-foreground, #71717a);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
        font-weight: 600;
        padding: 4px 6.5px;
        border-radius: 7px;
        cursor: pointer;
        transition: color 0.14s ease, background-color 0.14s ease, box-shadow 0.14s ease;
      }
      .cr-limit-btn:hover {
        color: var(--foreground, #0a0a0c);
      }
      #${POPOVER_ID}.is-dark .cr-limit-btn:hover {
        color: #f4f4f5;
      }
      .cr-limit-btn.is-active {
        background: #ffffff;
        color: var(--foreground, #0a0a0c);
        box-shadow: 0 1px 2px rgba(10, 10, 12, 0.1), 0 0 0 1px rgba(10, 10, 12, 0.04);
      }
      #${POPOVER_ID}.is-dark .cr-limit-btn.is-active {
        background: #282c37;
        color: #ffffff;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.32);
      }
      .cr-compact-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border: 1px solid rgba(47, 117, 195, 0.24);
        background: rgba(47, 117, 195, 0.08);
        color: #1d5ca3;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
        font-weight: 600;
        padding: 4px 9px;
        border-radius: 8px;
        cursor: pointer;
        transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
      }
      #${POPOVER_ID}.is-dark .cr-compact-btn {
        border-color: rgba(96, 165, 250, 0.28);
        background: rgba(96, 165, 250, 0.12);
        color: #93c5fd;
      }
      .cr-compact-btn:hover:not(:disabled) {
        background: rgba(47, 117, 195, 0.15);
        border-color: rgba(47, 117, 195, 0.38);
        color: #164984;
      }
      #${POPOVER_ID}.is-dark .cr-compact-btn:hover:not(:disabled) {
        background: rgba(96, 165, 250, 0.2);
        border-color: rgba(96, 165, 250, 0.44);
        color: #dbeafe;
      }
      .cr-compact-btn:disabled {
        opacity: 0.65;
        cursor: wait;
      }
      .cr-compact-btn.is-done {
        border-color: rgba(16, 185, 129, 0.34);
        background: rgba(16, 185, 129, 0.12);
        color: #059669;
      }
      #${POPOVER_ID}.is-dark .cr-compact-btn.is-done {
        border-color: rgba(52, 211, 153, 0.38);
        background: rgba(16, 185, 129, 0.18);
        color: #6ee7b7;
      }
      .cr-compact-btn.is-warn {
        border-color: rgba(217, 119, 6, 0.34);
        background: rgba(217, 119, 6, 0.12);
        color: #b45309;
      }
      #${POPOVER_ID}.is-dark .cr-compact-btn.is-warn {
        border-color: rgba(251, 191, 36, 0.36);
        background: rgba(217, 119, 6, 0.18);
        color: #fcd34d;
      }
      .cr-compact-btn svg {
        width: 11px;
        height: 11px;
        flex-shrink: 0;
      }

      /* 独立样式与监控设置页面（无全屏模糊，确保 60fps 流畅切换） */
      #${SETTINGS_MODAL_ID} {
        position: fixed;
        inset: 0;
        z-index: 99998;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: rgba(15, 23, 42, 0.42);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      }
      #${SETTINGS_MODAL_ID}.is-dark {
        background: rgba(0, 0, 0, 0.56);
      }
      #${SETTINGS_MODAL_ID}:not(.is-open) * {
        animation: none !important;
      }
      #${SETTINGS_MODAL_ID}.is-open {
        display: flex;
      }
      .cr-page-shell {
        width: min(760px, 100%);
        max-height: min(86vh, 720px);
        overflow-y: auto;
        border-radius: 18px;
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: #f8fafc;
        color: #0f172a;
        box-shadow: 0 24px 64px rgba(15, 23, 42, 0.24);
        padding: 20px 22px 22px;
        contain: layout style paint;
      }
      #${SETTINGS_MODAL_ID}.is-dark .cr-page-shell {
        border-color: rgba(148, 163, 184, 0.18);
        background: #121721;
        color: #f1f5f9;
        box-shadow: 0 28px 72px rgba(0, 0, 0, 0.62);
      }
      .cr-page-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding-bottom: 14px;
        margin-bottom: 16px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.2);
      }
      .cr-page-title-wrap {
        display: flex;
        align-items: center;
        gap: 9px;
      }
      .cr-page-title {
        font-size: 16px;
        font-weight: 800;
        letter-spacing: -0.02em;
      }
      .cr-page-badge {
        font-size: 11px;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(14, 165, 233, 0.14);
        color: #0284c7;
      }
      #${SETTINGS_MODAL_ID}.is-dark .cr-page-badge {
        background: rgba(56, 189, 248, 0.18);
        color: #7dd3fc;
      }
      .cr-page-close-btn {
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: transparent;
        color: inherit;
        font-size: 12px;
        font-weight: 600;
        padding: 5px 12px;
        border-radius: 9px;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      .cr-page-close-btn:hover {
        background: rgba(148, 163, 184, 0.16);
      }
      .cr-page-sec {
        background: #ffffff;
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 14px;
        padding: 15px 16px;
        margin-bottom: 14px;
      }
      #${SETTINGS_MODAL_ID}.is-dark .cr-page-sec {
        background: #18202c;
        border-color: rgba(148, 163, 184, 0.14);
      }
      .cr-page-sec-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 12px;
      }
      .cr-page-sec-title {
        font-size: 13.5px;
        font-weight: 700;
      }
      .cr-preview-ctrl {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 11.5px;
        opacity: 0.85;
      }
      .cr-preview-ctrl input[type="range"] {
        width: 110px;
        accent-color: #0ea5e9;
        cursor: pointer;
      }
      .cr-shape-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
      }
      .cr-page-tabs {
        display: inline-flex;
        gap: 4px;
        padding: 3px;
        border-radius: 10px;
        background: rgba(148, 163, 184, 0.14);
      }
      #${SETTINGS_MODAL_ID}.is-dark .cr-page-tabs {
        background: rgba(255, 255, 255, 0.06);
      }
      .cr-page-tab {
        border: none;
        background: transparent;
        color: inherit;
        opacity: 0.72;
        font-size: 12px;
        font-weight: 700;
        padding: 5px 12px;
        border-radius: 8px;
        cursor: pointer;
        transition: background-color 0.15s ease, opacity 0.15s ease;
      }
      .cr-page-tab:hover { opacity: 0.95; }
      .cr-page-tab.is-active {
        opacity: 1;
        background: #ffffff;
        color: #0f172a;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
      }
      #${SETTINGS_MODAL_ID}.is-dark .cr-page-tab.is-active {
        background: #243042;
        color: #f8fafc;
      }
      .cr-tab-pane { display: none; }
      .cr-tab-pane.is-active { display: block; }
      .cr-custom-limits {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 6px;
      }
      .cr-custom-limits:empty { display: none; }
      .cr-limit-tag {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        padding: 3px 9px;
        border-radius: 999px;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(148, 163, 184, 0.08);
      }
      .cr-limit-tag button {
        border: none;
        background: transparent;
        color: inherit;
        opacity: 0.7;
        cursor: pointer;
        font-weight: 700;
        padding: 0 2px;
      }
      .cr-rehydrate-desc {
        font-size: 11.5px;
        opacity: 0.75;
        line-height: 1.45;
        margin-top: 4px;
      }
      .cr-rehydrate-alert {
        margin-top: 7px;
        padding: 6px 10px;
        border-radius: 8px;
        background: rgba(245, 158, 11, 0.13);
        color: #b45309;
        font-size: 11.5px;
      }
      #${SETTINGS_MODAL_ID}.is-dark .cr-rehydrate-alert {
        color: #fcd34d;
      }
      .cr-page-pill.is-ok {
        border-color: rgba(16, 185, 129, 0.45);
        background: rgba(16, 185, 129, 0.14);
        color: #059669;
      }
      #${SETTINGS_MODAL_ID}.is-dark .cr-page-pill.is-ok {
        color: #6ee7b7;
      }
      .cr-hist-kpi-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
      }
      @media (max-width: 680px) {
        .cr-hist-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      .cr-hist-kpi {
        padding: 10px 12px;
        border-radius: 11px;
        border: 1px solid rgba(148, 163, 184, 0.2);
        background: rgba(148, 163, 184, 0.05);
      }
      .cr-hist-kpi-label {
        font-size: 11px;
        opacity: 0.7;
      }
      .cr-hist-kpi-val {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 16px;
        font-weight: 800;
        margin-top: 3px;
      }
      .cr-hist-kpi-sub {
        font-size: 10.5px;
        opacity: 0.65;
        margin-top: 2px;
      }
      .cr-hm-grid {
        display: grid;
        grid-template-columns: repeat(12, minmax(0, 1fr));
        gap: 5px;
      }
      .cr-hm-week {
        display: grid;
        grid-template-rows: repeat(7, 1fr);
        gap: 5px;
      }
      .cr-hm-cell {
        width: 100%;
        aspect-ratio: 1 / 1;
        border-radius: 3px;
        background: rgba(148, 163, 184, 0.16);
      }
      .cr-hm-cell.l1 { background: #bbf7d0; }
      .cr-hm-cell.l2 { background: #4ade80; }
      .cr-hm-cell.l3 { background: #16a34a; }
      .cr-hm-cell.l4 { background: #15803d; }
      #${SETTINGS_MODAL_ID}.is-dark .cr-hm-cell { background: rgba(148, 163, 184, 0.12); }
      #${SETTINGS_MODAL_ID}.is-dark .cr-hm-cell.l1 { background: #14532d; }
      #${SETTINGS_MODAL_ID}.is-dark .cr-hm-cell.l2 { background: #166534; }
      #${SETTINGS_MODAL_ID}.is-dark .cr-hm-cell.l3 { background: #22c55e; }
      #${SETTINGS_MODAL_ID}.is-dark .cr-hm-cell.l4 { background: #4ade80; }
      .cr-hm-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-top: 8px;
        font-size: 11px;
        opacity: 0.72;
      }
      .cr-hist-models {
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .cr-hist-model-row {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .cr-hist-model-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
      }
      .cr-hist-model-name { font-weight: 700; }
      .cr-hist-model-val {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11px;
        opacity: 0.74;
      }
      .cr-hist-model-bar {
        height: 5px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.18);
        overflow: hidden;
      }
      .cr-hist-model-fill {
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, #0ea5e9, #10b981);
      }
      .cr-hist-disclaimer {
        margin-top: 9px;
        font-size: 11px;
        opacity: 0.65;
      }
      .cr-shape-card {
        position: relative;
        border: 1.5px solid rgba(148, 163, 184, 0.24);
        background: rgba(248, 250, 252, 0.65);
        color: inherit;
        border-radius: 13px;
        padding: 13px 8px 11px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 7px;
        cursor: pointer;
        text-align: center;
        transition: border-color 0.16s ease, background-color 0.16s ease, transform 0.14s ease;
      }
      #${SETTINGS_MODAL_ID}.is-dark .cr-shape-card {
        background: rgba(15, 23, 42, 0.45);
        border-color: rgba(148, 163, 184, 0.16);
      }
      .cr-shape-card:hover {
        border-color: #0ea5e9;
        transform: translateY(-1px);
      }
      .cr-shape-card.is-active {
        border-color: #0ea5e9;
        background: rgba(14, 165, 233, 0.1);
        box-shadow: 0 0 0 2px rgba(14, 165, 233, 0.16);
      }
      .cr-shape-preview {
        width: 54px;
        height: 54px;
        display: flex;
        align-items: center;
        justify-content: center;
        contain: layout style paint;
      }
      .cr-shape-name {
        font-size: 12.5px;
        font-weight: 700;
      }
      .cr-shape-desc {
        font-size: 10.5px;
        opacity: 0.68;
        line-height: 1.3;
      }
      .cr-pref-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        padding: 9px 0;
        border-top: 1px solid rgba(148, 163, 184, 0.15);
      }
      .cr-pref-row:first-of-type {
        border-top: none;
        padding-top: 2px;
      }
      .cr-pref-label {
        font-size: 12.5px;
        font-weight: 600;
      }
      .cr-pill-row {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .cr-page-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: transparent;
        color: inherit;
        font-size: 11.5px;
        font-weight: 600;
        padding: 5px 11px;
        border-radius: 999px;
        cursor: pointer;
        transition: border-color 0.14s ease, background-color 0.14s ease;
      }
      .cr-page-pill:hover {
        border-color: #0ea5e9;
      }
      .cr-page-pill.is-active {
        border-color: #0ea5e9;
        background: rgba(14, 165, 233, 0.15);
        color: #0284c7;
      }
      #${SETTINGS_MODAL_ID}.is-dark .cr-page-pill.is-active {
        color: #7dd3fc;
      }
      .cr-swatch-dots {
        display: inline-flex;
        gap: 2px;
      }
      .cr-swatch-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
      }
      .cr-trend-bars {
        display: flex;
        align-items: flex-end;
        gap: 4px;
        height: 70px;
        padding-top: 6px;
      }
      .cr-trend-col {
        flex: 1;
        min-width: 4px;
        height: 100%;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        border-radius: 3px;
        overflow: hidden;
        background: rgba(148, 163, 184, 0.12);
      }
      .cr-trend-in { background: #0ea5e9; }
      .cr-trend-ca { background: #10b981; }

      /* A股与黄金行情页签样式 */
      .cr-mkt-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 10px;
      }
      .cr-mkt-search-wrap {
        position: relative;
        flex: 1;
        min-width: 210px;
      }
      .cr-mkt-search-input {
        width: 100%;
        height: 32px;
        padding: 0 10px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.3);
        background: rgba(255, 255, 255, 0.85);
        color: inherit;
        font-size: 12px;
        outline: none;
      }
      #${SETTINGS_MODAL_ID}.is-dark .cr-mkt-search-input {
        background: rgba(15, 23, 42, 0.65);
        border-color: rgba(148, 163, 184, 0.24);
      }
      .cr-mkt-search-input:focus {
        border-color: #0ea5e9;
      }
      .cr-mkt-search-drop {
        position: absolute;
        left: 0;
        right: 0;
        top: 35px;
        z-index: 20;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: #ffffff;
        box-shadow: 0 12px 30px rgba(15, 23, 42, 0.16);
        max-height: 230px;
        overflow-y: auto;
        display: none;
      }
      #${SETTINGS_MODAL_ID}.is-dark .cr-mkt-search-drop {
        background: #1e2636;
        border-color: rgba(148, 163, 184, 0.2);
      }
      .cr-mkt-search-drop.is-open { display: block; }
      .cr-mkt-search-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 7px 10px;
        font-size: 12px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.12);
      }
      .cr-mkt-search-item:last-child { border-bottom: none; }
      .cr-mkt-search-item:hover { background: rgba(14, 165, 233, 0.08); }
      .cr-mkt-alert-banner {
        display: none;
        padding: 8px 11px;
        border-radius: 10px;
        margin-bottom: 10px;
        border: 1px solid rgba(245, 158, 11, 0.38);
        background: rgba(245, 158, 11, 0.12);
        font-size: 11.5px;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 6px;
      }
      .cr-mkt-alert-banner.is-open { display: flex; }
      .cr-mkt-grid-4 {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
      }
      @media (max-width: 640px) {
        .cr-mkt-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      .cr-mkt-mini-card {
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(148, 163, 184, 0.045);
        color: inherit;
        border-radius: 10px;
        padding: 8px 9px;
        text-align: left;
        cursor: pointer;
        transition: border-color 0.14s ease, background-color 0.14s ease;
      }
      .cr-mkt-mini-card:hover { border-color: #0ea5e9; }
      .cr-mkt-mini-card.is-selected {
        border-color: #0ea5e9;
        background: rgba(14, 165, 233, 0.11);
      }
      .cr-mkt-mini-name {
        font-size: 11px;
        opacity: 0.78;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
      }
      .cr-mkt-mini-price {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 14px;
        font-weight: 800;
        margin-top: 2px;
      }
      .cr-mkt-mini-chg {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11px;
        font-weight: 700;
        margin-top: 1px;
      }
      .cr-mkt-watch-list {
        display: flex;
        flex-wrap: wrap;
        gap: 7px;
      }
      .cr-mkt-watch-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 8px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(148, 163, 184, 0.05);
        font-size: 11.5px;
        cursor: pointer;
      }
      .cr-mkt-watch-chip.is-selected {
        border-color: #0ea5e9;
        background: rgba(14, 165, 233, 0.11);
      }
      .cr-mkt-chip-act {
        border: none;
        background: transparent;
        color: inherit;
        opacity: 0.65;
        cursor: pointer;
        padding: 0 2px;
        font-size: 11px;
      }
      .cr-mkt-chip-act:hover { opacity: 1; }
      .cr-mkt-detail-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 10px;
      }
      .cr-mkt-big-price {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 22px;
        font-weight: 800;
        line-height: 1.1;
      }
      .cr-mkt-chart-box {
        position: relative;
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 11px;
        padding: 8px;
        background: rgba(148, 163, 184, 0.04);
      }
      .cr-mkt-hover-tip {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
        min-height: 16px;
        margin-bottom: 4px;
        opacity: 0.85;
      }
      .cr-mkt-detail-body {
        display: grid;
        grid-template-columns: 1fr 220px;
        gap: 12px;
        margin-top: 10px;
      }
      @media (max-width: 680px) {
        .cr-mkt-detail-body { grid-template-columns: 1fr; }
      }
      .cr-mkt-metrics {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 7px;
      }
      .cr-mkt-metric {
        padding: 6px 8px;
        border-radius: 8px;
        background: rgba(148, 163, 184, 0.06);
        font-size: 11px;
      }
      .cr-mkt-metric-k { opacity: 0.68; font-size: 10px; }
      .cr-mkt-metric-v {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-weight: 700;
        margin-top: 2px;
      }
      .cr-mkt-book {
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 10px;
        padding: 7px 9px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
      }
      .cr-mkt-book-row {
        position: relative;
        display: grid;
        grid-template-columns: 30px 1fr 48px;
        align-items: center;
        gap: 4px;
        padding: 2px 3px;
      }
      .cr-mkt-book-bar {
        position: absolute;
        right: 0;
        top: 1px;
        bottom: 1px;
        border-radius: 3px;
        opacity: 0.15;
        pointer-events: none;
      }
      .cr-mkt-book-sep {
        border-top: 1px dashed rgba(148, 163, 184, 0.3);
        margin: 4px 0;
      }
    `;
    document.head.appendChild(styleEl);
  }

  /**
   * 渲染 3 种精选形态的矢量 SVG（玻璃水瓶装水 / 盘圈毛毛虫 / 极简细环）
   */
  function buildShapeSvg(styleMode, pct, cacheHitRate, colors, uid, size = 20) {
    const clamped = Math.max(0, Math.min(100, pct));
    const dark = isDarkTheme();
    const trackStroke = dark ? 'rgba(148, 163, 184, 0.25)' : 'rgba(100, 116, 139, 0.22)';

    // 1. 极简细环（Ring）
    if (styleMode === 'ring') {
      const r = 7;
      const c = 2 * Math.PI * r;
      const offset = c * (1 - clamped / 100);
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <circle cx="9" cy="9" r="${r}" stroke="${trackStroke}" stroke-width="1.9"/>
          ${
            clamped > 0
              ? `<circle cx="9" cy="9" r="${r}" stroke="${colors.main}" stroke-width="2.1"
            stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
            transform="rotate(-90 9 9)"/>`
              : ''
          }
          <circle class="cr-ring-core" cx="9" cy="9" r="2.0" fill="${colors.main}"/>
        </svg>
      `;
    }

    // 2. 盘圈环形毛毛虫（Caterpillar：圆珠身体沿圆周逐节生长 + 触角眨眼虫头沿圆弧爬行）
    if (styleMode === 'caterpillar') {
      const cx = 11;
      const cy = 11;
      const orbitR = 6.9;
      const maxSweep = Math.PI * 2 * 0.9;
      const sweep = (clamped / 100) * maxSweep;
      const headAngle = -Math.PI / 2 + sweep;
      const sepStroke = dark ? '#181d27' : '#ffffff';
      const eyeColor = dark ? '#0f172a' : '#ffffff';

      const trackDots = [];
      const slotCount = 10;
      for (let i = 0; i < slotCount; i++) {
        const offset = (i / slotCount) * Math.PI * 2;
        if (offset > sweep + 0.34 && offset < Math.PI * 2 - 0.22) {
          const a = -Math.PI / 2 + offset;
          const tx = cx + orbitR * Math.cos(a);
          const ty = cy + orbitR * Math.sin(a);
          trackDots.push(`<circle cx="${tx.toFixed(2)}" cy="${ty.toFixed(2)}" r="0.95" fill="${trackStroke}"/>`);
        }
      }

      const bodyNodes = [];
      const usableArc = Math.max(0, sweep - 0.38);
      if (sweep > 0.28) {
        const segStep = 0.5;
        const segCount = Math.max(1, Math.floor(usableArc / segStep) + 1);
        for (let i = 0; i < segCount; i++) {
          const ratio = segCount === 1 ? 0 : i / (segCount - 1);
          const segOffset = segCount === 1 ? 0 : ratio * usableArc;
          const a = -Math.PI / 2 + segOffset;
          const bx = cx + orbitR * Math.cos(a);
          const by = cy + orbitR * Math.sin(a);
          const br = 1.75 + 0.45 * ratio;
          const delay = (i * 0.11).toFixed(2);
          bodyNodes.push(
            `<circle class="cr-bug-seg" style="animation-delay:${delay}s" cx="${bx.toFixed(2)}" cy="${by.toFixed(2)}" r="${br.toFixed(2)}" fill="${colors.main}" stroke="${sepStroke}" stroke-width="0.6"/>`
          );
        }
      }

      const hx = cx + orbitR * Math.cos(headAngle);
      const hy = cy + orbitR * Math.sin(headAngle);
      const headDeg = (headAngle * 180) / Math.PI + 90;

      return `
        <svg width="${size}" height="${size}" viewBox="0 0 22 22" fill="none" aria-hidden="true">
          ${trackDots.join('')}
          ${bodyNodes.join('')}
          <g transform="translate(${hx.toFixed(2)} ${hy.toFixed(2)}) rotate(${headDeg.toFixed(1)})">
            <path d="M 1.3 -1.5 Q 2.9 -3.0 3.8 -2.1" stroke="${colors.main}" stroke-width="1.1" stroke-linecap="round"/>
            <path d="M 1.6 1.1 Q 3.1 2.2 3.8 1.3" stroke="${colors.main}" stroke-width="1.1" stroke-linecap="round"/>
            <circle cx="0" cy="0" r="2.6" fill="${colors.main}" stroke="${sepStroke}" stroke-width="0.55"/>
            <circle cx="0.85" cy="-0.45" r="0.85" fill="${eyeColor}"/>
          </g>
        </svg>
      `;
    }

    // 3. 默认经典款：玻璃水瓶装水（Bottle）
    const btlW = Math.round(size * 0.9);
    const clipId = `cr-btl-${uid}`;
    const gradId = `cr-liq-${uid}`;
    const liquidTopY = 17.5 - (11.5 * clamped) / 100;
    const glassStroke = dark ? 'rgba(203, 213, 225, 0.52)' : 'rgba(71, 85, 105, 0.45)';
    const corkColor = dark ? '#d97706' : '#b45309';
    const showBubbles = clamped >= 10;

    return `
      <svg width="${btlW}" height="${size}" viewBox="0 0 18 20" fill="none" aria-hidden="true">
        <defs>
          <clipPath id="${clipId}">
            <rect x="3.1" y="5.8" width="11.8" height="12.0" rx="4.6"/>
          </clipPath>
          <linearGradient id="${gradId}" x1="9" y1="6" x2="9" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${colors.soft}"/>
            <stop offset="100%" stop-color="${colors.main}"/>
          </linearGradient>
        </defs>
        <rect x="6.7" y="1.0" width="4.6" height="2.1" rx="0.8" fill="${corkColor}"/>
        <path d="M6.2 3.1 H11.8 V5.4 H6.2 Z" stroke="${glassStroke}" stroke-width="1.15" fill="rgba(148,163,184,0.08)"/>
        <g clip-path="url(#${clipId})">
          <rect x="3" y="5.6" width="12" height="12.5" fill="rgba(148, 163, 184, 0.08)"/>
          ${
            clamped > 0.4
              ? `
            <path class="cr-wave-back" d="M -4 ${liquidTopY.toFixed(2)} Q -0.5 ${(liquidTopY - 1.3).toFixed(2)} 3 ${liquidTopY.toFixed(2)} T 10 ${liquidTopY.toFixed(2)} T 17 ${liquidTopY.toFixed(2)} T 24 ${liquidTopY.toFixed(2)} T 31 ${liquidTopY.toFixed(2)} V 20 H -4 Z"
              fill="${colors.soft}" fill-opacity="0.45"/>
            <path class="cr-wave-front" d="M -4 ${(liquidTopY + 0.35).toFixed(2)} Q -0.5 ${(liquidTopY + 1.5).toFixed(2)} 3 ${(liquidTopY + 0.35).toFixed(2)} T 10 ${(liquidTopY + 0.35).toFixed(2)} T 17 ${(liquidTopY + 0.35).toFixed(2)} T 24 ${(liquidTopY + 0.35).toFixed(2)} T 31 ${(liquidTopY + 0.35).toFixed(2)} V 20 H -4 Z"
              fill="url(#${gradId})"/>
          `
              : ''
          }
          ${
            showBubbles
              ? `
            <circle class="cr-bubble-1" cx="7.3" cy="15.8" r="0.9" fill="#ffffff" fill-opacity="0.72"/>
            <circle class="cr-bubble-2" cx="10.9" cy="16.4" r="0.7" fill="#ffffff" fill-opacity="0.65"/>
          `
              : ''
          }
        </g>
        <rect x="2.6" y="5.3" width="12.8" height="13.0" rx="5.0" stroke="${glassStroke}" stroke-width="1.25"/>
        <path d="M5.0 7.6 C4.4 9.2 4.4 13.0 5.0 15.2" stroke="#ffffff" stroke-opacity="${dark ? '0.42' : '0.68'}" stroke-width="1.05" stroke-linecap="round"/>
      </svg>
    `;
  }

  function sanitizeCustomMediaSrc(rawMedia) {
    const val = String(rawMedia || '').trim();
    if (!val || val.length > 2200000) return '';
    if (/^data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(val)) return val;
    if (/^https?:\/\/[^\s"'<>]+$/i.test(val)) return val;
    return '';
  }

  /**
   * 渲染「模型思考中」定制动画（铁山靠 / 敲代码 / 奔跑猫 / 火箭起飞 / 自定义表情或 GIF）
   */
  function buildThinkingAnimHtml(animMode, size = 22, opts = null) {
    const mode = normalizeThinkingAnim(animMode || currentSettings.thinkingAnimation);
    const dark = isDarkTheme();
    const ink = dark ? '#e2e8f0' : '#1e293b';

    if (mode === 'coding') {
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="14" y="6" width="14" height="11" rx="2" fill="${dark ? '#0f172a' : '#1e293b'}" stroke="#38bdf8" stroke-width="1.4"/>
          <path d="M16.5 9.8 H23.5 M16.5 12.6 H25.5" stroke="#38bdf8" stroke-width="1.3" stroke-linecap="round"/>
          <circle class="cr-code-spark" cx="25.5" cy="4.2" r="1.4" fill="#fbbf24"/>
          <circle cx="8.5" cy="10.2" r="3.2" fill="${ink}"/>
          <path d="M5.5 14.6 C5.5 13.8 6.2 13.2 7.0 13.2 H10.2 C11.1 13.2 11.8 13.9 11.8 14.8 L11.4 22.5 H5.8 Z" fill="#0ea5e9"/>
          <path class="cr-code-hand-l" d="M8.5 16.5 L14.5 19.6" stroke="${ink}" stroke-width="1.9" stroke-linecap="round"/>
          <path class="cr-code-hand-r" d="M11.2 16.0 L17.6 19.6" stroke="${ink}" stroke-width="1.9" stroke-linecap="round"/>
          <rect x="4" y="21.5" width="24" height="2.4" rx="1.2" fill="rgba(148,163,184,0.45)"/>
        </svg>
      `;
    }

    if (mode === 'cat') {
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" aria-hidden="true" style="overflow:hidden;border-radius:5px;">
          <line x1="2" y1="26.5" x2="30" y2="26.5" stroke="${dark ? 'rgba(148,163,184,0.28)' : 'rgba(100,116,139,0.25)'}" stroke-width="1" stroke-dasharray="3 2.5"/>
          <g class="cr-cat-runner">
            <path d="M1.5 16.5 H5.5 M2.8 20.0 H6.5" stroke="#fbbf24" stroke-width="1.2" stroke-linecap="round" opacity="0.7"/>
            <path class="cr-cat-tail" d="M8.8 18.8 Q4.5 14.2 6.8 10.6" stroke="#f59e0b" stroke-width="2.1" stroke-linecap="round"/>
            <path class="cr-cat-leg-b" d="M11.0 21.5 L9.2 26.2" stroke="#b45309" stroke-width="2.0" stroke-linecap="round"/>
            <path class="cr-cat-leg-a" d="M18.2 21.5 L20.5 26.2" stroke="#b45309" stroke-width="2.0" stroke-linecap="round"/>
            <ellipse cx="14.5" cy="19.4" rx="6.0" ry="4.0" fill="#f59e0b"/>
            <circle cx="20.4" cy="13.8" r="3.9" fill="#fbbf24"/>
            <polygon points="17.3,11.2 18.0,7.4 20.1,10.3" fill="#f59e0b"/>
            <polygon points="20.8,10.3 23.0,7.4 23.6,11.2" fill="#f59e0b"/>
            <circle cx="21.5" cy="13.5" r="0.75" fill="#0f172a"/>
            <path class="cr-cat-leg-a" d="M12.2 21.8 L10.8 26.4" stroke="#f59e0b" stroke-width="2.0" stroke-linecap="round"/>
            <path class="cr-cat-leg-b" d="M19.5 21.6 L22.0 26.2" stroke="#f59e0b" stroke-width="2.0" stroke-linecap="round"/>
          </g>
        </svg>
      `;
    }

    if (mode === 'rocket') {
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" aria-hidden="true" style="overflow:hidden;border-radius:5px;">
          <g class="cr-rkt-stars">
            <line x1="6" y1="5" x2="6" y2="9.5" stroke="#38bdf8" stroke-width="1.2" stroke-linecap="round" opacity="0.75"/>
            <line x1="26" y1="8" x2="26" y2="12.5" stroke="#fbbf24" stroke-width="1.2" stroke-linecap="round" opacity="0.8"/>
            <circle cx="9" cy="19" r="0.9" fill="#94a3b8"/>
            <circle cx="23.5" cy="23" r="0.8" fill="#38bdf8"/>
          </g>
          <g class="cr-rkt-smoke">
            <circle cx="13" cy="27.5" r="2.6" fill="rgba(148,163,184,0.55)"/>
            <circle cx="19" cy="27.5" r="2.6" fill="rgba(148,163,184,0.55)"/>
            <circle cx="16" cy="28.5" r="3.1" fill="rgba(226,232,240,0.65)"/>
          </g>
          <g class="cr-rkt-ship">
            <path d="M16 3.5 C20.4 7.8 21.0 14.0 20.0 19.8 H12.0 C11.0 14.0 11.6 7.8 16 3.5 Z" fill="#e2e8f0" stroke="${ink}" stroke-width="1.2"/>
            <path d="M16 3.5 C18.1 5.7 19.1 8.0 19.5 9.9 H12.5 C12.9 8.0 13.9 5.7 16 3.5 Z" fill="#ef4444"/>
            <circle cx="16" cy="13.6" r="2.1" fill="#38bdf8" stroke="#0284c7" stroke-width="0.8"/>
            <path d="M12.0 16.0 L8.4 20.4 H12.0 Z M20.0 16.0 L23.6 20.4 H20.0 Z" fill="#ef4444"/>
            <g class="cr-rkt-flame">
              <path d="M13.0 20.0 L16 30.2 L19.0 20.0 Z" fill="#f97316"/>
              <path d="M14.3 20.0 L16 27.2 L17.7 20.0 Z" fill="#fde047"/>
            </g>
          </g>
        </svg>
      `;
    }

    if (mode === 'tieshankao') {
      const gifSrc =
        typeof window.__CONTEXT_RING_TIESHANKAO_SRC__ === 'string' &&
        window.__CONTEXT_RING_TIESHANKAO_SRC__.startsWith('data:image/')
          ? window.__CONTEXT_RING_TIESHANKAO_SRC__
          : '';
      if (gifSrc) {
        const displayH = Math.round(size * 1.12);
        return `<span class="cr-tsk-cutout-wrap" style="width:${displayH}px;height:${displayH}px;"><span class="cr-tsk-floor-shadow"></span><img class="cr-tsk-cutout-img" src="${gifSrc}" alt="铁山靠" style="width:${displayH}px;height:${displayH}px;"/></span>`;
      }
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <ellipse cx="16" cy="29.4" rx="7.8" ry="1.2" fill="${dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.16)'}"/>
          <g class="cr-tsk-stance">
            <path d="M13.5 18.0 L9.8 23.0 L9.2 28.4" stroke="#71717a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M18.5 18.0 L22.2 23.0 L22.8 28.4" stroke="#71717a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M7.6 28.6 H10.6 M21.4 28.6 H24.4" stroke="#18181b" stroke-width="2.2" stroke-linecap="round"/>
            <rect x="11.6" y="16.4" width="8.8" height="2.6" rx="1.1" fill="#71717a"/>
          </g>
          <g class="cr-tsk-torso">
            <path d="M10.5 10.6 C10.5 9.6 11.4 9.0 12.6 9.0 H19.4 C20.6 9.0 21.5 9.6 21.5 10.6 L20.4 17.4 H11.6 Z" fill="#18181b" stroke="${dark ? '#475569' : '#09090b'}" stroke-width="0.7"/>
            <path d="M13.2 9.2 L16.0 13.4 L18.8 9.2 M16.0 13.4 V17.2" stroke="#f8fafc" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M11.0 11.2 L8.8 14.8 L12.2 15.8 M21.0 11.2 L23.2 14.8 L19.8 15.8" stroke="#18181b" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="17.2" cy="6.2" r="3.2" fill="#e7c6a5"/>
            <path d="M13.8 5.8 C14.0 3.0 19.6 2.6 20.6 5.5 C21.0 6.8 19.8 7.5 18.8 6.4 C17.6 5.0 14.8 5.2 13.8 5.8 Z" fill="#3f2a1d"/>
            <g class="cr-tsk-impact">
              <path d="M24.2 8.2 L27.6 6.8 M24.8 11.4 L28.6 11.4 M24.0 14.4 L27.2 16.0" stroke="#f97316" stroke-width="1.5" stroke-linecap="round"/>
            </g>
          </g>
        </svg>
      `;
    }

    if (mode === 'custom') {
      const motion = opts?.motion || currentSettings.thinkingCustomMotion || 'bounce';
      const motionCls = `cr-think-motion-${['bounce', 'run', 'spin', 'pulse'].includes(motion) ? motion : 'bounce'}`;
      const media = sanitizeCustomMediaSrc(opts?.media ?? currentSettings.thinkingCustomMedia);
      const wrapClip = (inner) =>
        motion === 'run'
          ? `<span style="display:inline-flex;width:${size}px;height:${size}px;overflow:hidden;border-radius:4px;align-items:center;justify-content:center;">${inner}</span>`
          : inner;
      if (media) {
        return wrapClip(
          `<span class="${motionCls}" style="width:${size}px;height:${size}px;"><img src="${escapeHtml(media)}" alt="" style="width:${size}px;height:${size}px;object-fit:contain;border-radius:4px;display:block;"/></span>`
        );
      }
      const text = String(opts?.text ?? currentSettings.thinkingCustomText ?? '🏀').trim().slice(0, 12) || '🏀';
      const fs = Math.max(12, Math.round(size * 0.72));
      return wrapClip(
        `<span class="${motionCls}" style="width:${size}px;height:${size}px;font-size:${fs}px;line-height:1;">${escapeHtml(text)}</span>`
      );
    }

    return '';
  }

  let isMutatingStreamThink = false;

  function hasActiveStreamDomThinking() {
    if (typeof document === 'undefined' || !document.body) return false;
    try {
      if (document.querySelector?.('[data-testid="input-cancel-button"]')) return true;
      if (document.querySelector?.('[data-turn-content="latest"] .animate-shimmer-text')) return true;
    } catch {}
    return false;
  }

  function isComposerThinking(footerEl, usageData) {
    if (thinkingPreviewActive) return true;
    if (usageData?.speed?.phase === 'warming') return true;
    if (hasActiveStreamDomThinking()) return true;
    try {
      const ctrl = footerEl ? getComposerCompactController(footerEl) : null;
      if (ctrl && ctrl.isRunning) return true;
    } catch {}
    return false;
  }

  function isAnyStreamThinkingActive() {
    if (thinkingPreviewActive || hasActiveStreamDomThinking()) return true;
    if (typeof document === 'undefined' || !document.body) return false;
    const footers = Array.from(document.body.getElementsByClassName('agy-composer-footer'));
    for (const f of footers) {
      const ctx = extractComposerContext(f);
      const u = ctx.conversationId ? usageCache.get(ctx.conversationId) || null : null;
      if (u?.speed?.phase === 'warming') return true;
      try {
        const ctrl = getComposerCompactController(f);
        if (ctrl && ctrl.isRunning) return true;
      } catch {}
    }
    return false;
  }

  /**
   * 在对话流思考状态栏（「正在思考 / 用时 / X/Y steps」圆形状态指示处）挂载定制思考动画，
   * 仅使用安全追加节点 + CSS order:-1 与隐藏原生 svg，避免破坏 React 节点调和
   */
  let petQuipIndex = 0;
  let petBubbleTimer = null;
  let activeThinkingStartAt = 0;
  let lastLongThinkMs = 0;
  let lastLongThinkDismissed = false;

  function parseWorkedDurationSeconds(text) {
    const str = String(text || '');
    const mMin = str.match(/(\d+)\s*分\s*(\d+)?\s*秒?/);
    if (mMin) return Number(mMin[1]) * 60 + Number(mMin[2] || 0);
    const mSec = str.match(/(\d+)\s*秒/);
    if (mSec) return Number(mSec[1]);
    const mEnMin = str.match(/(\d+)\s*m\s*(\d+)?\s*s?/i);
    if (mEnMin) return Number(mEnMin[1]) * 60 + Number(mEnMin[2] || 0);
    const mEnSec = str.match(/(\d+)\s*s/i);
    if (mEnSec) return Number(mEnSec[1]);
    return 0;
  }

  function buildPetIdleAvatarHtml(thinkMode) {
    if (thinkMode === 'tieshankao') {
      const gifSrc =
        typeof window.__CONTEXT_RING_TIESHANKAO_SRC__ === 'string' &&
        window.__CONTEXT_RING_TIESHANKAO_SRC__.startsWith('data:image/')
          ? window.__CONTEXT_RING_TIESHANKAO_SRC__
          : '';
      if (gifSrc) {
        return `<img src="${gifSrc}" alt="" style="width:16px;height:16px;object-fit:contain;display:block;filter:drop-shadow(0 1px 1px rgba(0,0,0,0.2));"/>`;
      }
      return '🕺';
    }
    if (thinkMode === 'cat') return '🐱';
    if (thinkMode === 'rocket') return '🚀';
    if (thinkMode === 'coding') return '💻';
    if (thinkMode === 'custom') {
      const media = sanitizeCustomMediaSrc(currentSettings.thinkingCustomMedia);
      if (media) return `<img src="${escapeHtml(media)}" alt="" style="width:15px;height:15px;object-fit:contain;border-radius:3px;display:block;"/>`;
      return escapeHtml(String(currentSettings.thinkingCustomText || '🏀').trim().slice(0, 6) || '🏀');
    }
    return '🐾';
  }

  function pickPetCompanionMessage() {
    const messages = [];
    const activeCid = window.__CONTEXT_RING_ACTIVE_CID__ || '';
    const usage = activeCid ? usageCache.get(activeCid) : null;
    if (usage) {
      const resolved = resolveEffectiveLimitForUi(usage, usage.modelName || '');
      const limit = resolved.limit || 512000;
      const total = Number(usage.totalTokens || 0);
      const pct = limit > 0 ? Math.round((total / limit) * 100) : 0;
      const hit = Math.round(Number(usage.cacheHitRate || 0));
      if (pct >= 80) {
        messages.push(`瓶子快满啦 (${pct}%)，要不要点 /compact 减减压？`);
      } else {
        messages.push(`当前上下文 ${pct}%（${formatCompactTokens(total)}），缓存命中 ${hit}% 稳稳的`);
      }
      const tps = Number(usage.speed?.displayTps || 0);
      if (tps > 0) {
        messages.push(`最近输出速率 ${tps.toFixed(1)} tok/s，状态丝滑~`);
      }
    }
    if (marketSnapshot) {
      const pinned = marketSnapshot.config?.pinnedSecid || '1.000001';
      const all = [
        ...(marketSnapshot.indices || []),
        ...(marketSnapshot.gold || []),
        ...(marketSnapshot.watchlist || []),
      ];
      const item = all.find((x) => x.secid === pinned) || all[0];
      if (item && Number.isFinite(Number(item.price))) {
        const chg = Number(item.changePct || 0);
        const sign = chg > 0 ? '+' : '';
        const mood = chg >= 1.5 ? '吃肉行情冲呀！' : chg <= -1.5 ? '稳住心态，关灯吃面 🍜' : '平稳震荡盯盘中';
        messages.push(`${item.name} ${Number(item.price).toFixed(2)} (${sign}${chg.toFixed(2)}%) · ${mood}`);
      }
    }
    messages.push('摸鱼待机中…写代码别忘了喝口水 ☕');
    const chosen = messages[petQuipIndex % messages.length];
    petQuipIndex++;
    return chosen;
  }

  function showPetBubble(petHost) {
    if (!petHost) return;
    let bubble = petHost.querySelector('.cr-pet-bubble');
    if (!bubble) {
      bubble = document.createElement('span');
      bubble.className = 'cr-pet-bubble';
      petHost.appendChild(bubble);
    }
    bubble.textContent = pickPetCompanionMessage();
    bubble.classList.add('is-open');
    petHost.classList.remove('is-popped');
    void petHost.offsetWidth;
    petHost.classList.add('is-popped');
    if (petBubbleTimer) clearTimeout(petBubbleTimer);
    petBubbleTimer = setTimeout(() => {
      petBubbleTimer = null;
      bubble.classList.remove('is-open');
    }, 4200);
  }

  function syncStreamThinkingAnimations() {
    if (typeof document === 'undefined' || !document.body) return;
    const thinkMode = normalizeThinkingAnim(currentSettings.thinkingAnimation);
    const isThinkingNow = Boolean(isAnyStreamThinkingActive());
    const active = Boolean(currentSettings.enabled && thinkMode !== 'none' && isThinkingNow);

    if (isThinkingNow && !thinkingPreviewActive) {
      if (!activeThinkingStartAt) {
        activeThinkingStartAt = Date.now();
        lastLongThinkDismissed = false;
        lastLongThinkMs = 0;
      }
    } else if (!isThinkingNow && activeThinkingStartAt) {
      const elapsed = Date.now() - activeThinkingStartAt;
      activeThinkingStartAt = 0;
      if (elapsed >= 45000) {
        lastLongThinkMs = elapsed;
      }
    }

    const targets = new Map();
    const chipTargets = new Set();

    if (active && 'function' === typeof document.querySelectorAll) {
      if (thinkingPreviewActive) {
        const chips = Array.from(document.querySelectorAll('[data-testid="step-plan-chip"]'));
        const lastChip = chips.length ? chips[chips.length - 1] : null;
        if (lastChip) {
          targets.set(lastChip, true);
          chipTargets.add(lastChip);
        } else {
          const workedList = Array.from(document.querySelectorAll('[data-testid="worked-for-collapsible"]'));
          const lastWorked = workedList.length ? workedList[workedList.length - 1] : null;
          if (lastWorked) {
            targets.set(lastWorked, false);
          } else {
            const groups = Array.from(document.querySelectorAll('[data-testid="tool-group-collapsible"]'));
            if (groups.length) targets.set(groups[groups.length - 1], false);
          }
        }
      } else {
        const latestTurn =
          document.querySelector?.('[data-turn-content="latest"]') ||
          Array.from(document.querySelectorAll('[data-testid="agent-response"]')).pop() ||
          null;
        if (latestTurn && typeof latestTurn.querySelectorAll === 'function') {
          for (const chip of Array.from(latestTurn.querySelectorAll('[data-testid="step-plan-chip"]'))) {
            targets.set(chip, true);
            chipTargets.add(chip);
          }
          for (const sh of Array.from(latestTurn.querySelectorAll('.animate-shimmer-text'))) {
            const hostTarget =
              sh.closest?.('[data-testid="tool-group-collapsible"], button, .flex, .inline-flex') || sh.parentElement;
            if (
              hostTarget &&
              !hostTarget.closest?.(`.${STREAM_THINK_HOST_CLASS}`) &&
              !chipTargets.has(hostTarget) &&
              !targets.has(hostTarget)
            ) {
              targets.set(hostTarget, false);
            }
          }
          if (targets.size === 0) {
            const workedList = Array.from(latestTurn.querySelectorAll('[data-testid="worked-for-collapsible"]'));
            const lastWorked = workedList.length ? workedList[workedList.length - 1] : null;
            if (lastWorked) targets.set(lastWorked, false);
          }
        }
      }
    }

    let idleRowTarget = null;
    let medalRowTarget = null;
    let medalLabel = '';
    if (!isThinkingNow && currentSettings.enabled && 'function' === typeof document.querySelectorAll) {
      const workedList = Array.from(document.querySelectorAll('[data-testid="worked-for-collapsible"]'));
      const lastWorked = workedList.length ? workedList[workedList.length - 1] : null;
      const chips = Array.from(document.querySelectorAll('[data-testid="step-plan-chip"]'));
      const lastChip = chips.length ? chips[chips.length - 1] : null;
      const rowCandidate = lastWorked?.parentElement || lastChip?.parentElement || null;
      if (rowCandidate && currentSettings.enablePetCompanion !== false && thinkMode !== 'none') {
        idleRowTarget = rowCandidate;
      }
      if (rowCandidate && currentSettings.enableTelemetryEggs !== false && !lastLongThinkDismissed) {
        const workedSec = parseWorkedDurationSeconds(lastWorked?.textContent || '');
        const durSec = Math.max(workedSec, Math.round(lastLongThinkMs / 1000));
        if (durSec >= 60) {
          medalRowTarget = rowCandidate;
          medalLabel = durSec >= 180 ? '🏅 深度思考' : '☕ 辛苦回血';
        }
      }
    }

    isMutatingStreamThink = true;
    try {
      for (const chip of Array.from(document.body.getElementsByClassName(STEP_CHIP_ANIM_CLASS))) {
        if (!chipTargets.has(chip)) {
          chip.classList.remove(STEP_CHIP_ANIM_CLASS);
        }
      }
      for (const oldHost of Array.from(document.body.getElementsByClassName(STREAM_THINK_HOST_CLASS))) {
        const p = oldHost.parentElement;
        if (!p || !targets.has(p)) {
          oldHost.remove();
        }
      }
      for (const oldPet of Array.from(document.body.getElementsByClassName(PET_IDLE_HOST_CLASS))) {
        if (oldPet.parentElement !== idleRowTarget) {
          oldPet.remove();
        }
      }
      for (const oldMedal of Array.from(document.body.getElementsByClassName(LONG_THINK_MEDAL_CLASS))) {
        if (oldMedal.parentElement !== medalRowTarget) {
          oldMedal.remove();
        }
      }

      if (idleRowTarget) {
        let petHost = null;
        for (const ch of Array.from(idleRowTarget.children || [])) {
          if (ch.classList?.contains(PET_IDLE_HOST_CLASS)) {
            petHost = ch;
            break;
          }
        }
        const petSig = `${thinkMode}|${currentSettings.thinkingCustomText || ''}|${currentSettings.thinkingCustomMedia || ''}|${window.__CONTEXT_RING_TIESHANKAO_SRC__ ? 1 : 0}`;
        if (!petHost) {
          petHost = document.createElement('button');
          petHost.type = 'button';
          petHost.className = `${PET_IDLE_HOST_CLASS} no-focus-agent-input`;
          petHost.title = '待机小宠物：点击查看实时播报';
          petHost.addEventListener('click', (e) => {
            e.stopPropagation();
            showPetBubble(petHost);
          });
          idleRowTarget.appendChild(petHost);
        }
        if (petHost.dataset.crPetSig !== petSig) {
          petHost.dataset.crPetSig = petSig;
          petHost.innerHTML = `<span class="cr-pet-avatar">${buildPetIdleAvatarHtml(thinkMode)}</span><span class="cr-pet-zzz">zZ</span><span class="cr-pet-bubble"></span>`;
        }
      }

      if (medalRowTarget && medalLabel) {
        let medalEl = null;
        for (const ch of Array.from(medalRowTarget.children || [])) {
          if (ch.classList?.contains(LONG_THINK_MEDAL_CLASS)) {
            medalEl = ch;
            break;
          }
        }
        if (!medalEl) {
          medalEl = document.createElement('button');
          medalEl.type = 'button';
          medalEl.className = `${LONG_THINK_MEDAL_CLASS} no-focus-agent-input`;
          medalEl.title = '长思考完成勋章（点击收起）';
          medalEl.addEventListener('click', (e) => {
            e.stopPropagation();
            lastLongThinkDismissed = true;
            medalEl.remove();
          });
          medalRowTarget.appendChild(medalEl);
        }
        if (medalEl.textContent !== medalLabel) {
          medalEl.textContent = medalLabel;
        }
      }

      if (!active || targets.size === 0) return;

      for (const [container, isChip] of targets.entries()) {
        const sig = [
          thinkMode,
          currentSettings.thinkingCustomText || '🏀',
          currentSettings.thinkingCustomMotion || 'bounce',
          currentSettings.thinkingCustomMedia || '',
          isDarkTheme() ? 1 : 0,
          isChip ? 1 : 0,
          window.__CONTEXT_RING_TIESHANKAO_SRC__ ? 1 : 0,
        ].join('|');

        let host = null;
        for (const ch of Array.from(container.children || [])) {
          if (ch.classList?.contains(STREAM_THINK_HOST_CLASS)) {
            host = ch;
            break;
          }
        }
        if (!host) {
          host = document.createElement('span');
          host.className = STREAM_THINK_HOST_CLASS;
          host.classList?.add(STREAM_THINK_HOST_CLASS);
          host.setAttribute('aria-hidden', 'true');
          container.appendChild(host);
        }
        host.classList.toggle('is-on-chip', isChip);
        host.classList.toggle('is-wide', false);
        if (isChip) {
          container.classList.add(STEP_CHIP_ANIM_CLASS);
        }
        if (host.dataset.crThinkSig !== sig) {
          host.dataset.crThinkSig = sig;
          host.innerHTML = buildThinkingAnimHtml(thinkMode, isChip ? 22 : 24);
        }
      }
    } finally {
      isMutatingStreamThink = false;
    }
  }

  /**
   * 对插入 HTML 的纯文本做安全转义，避免特殊模型名称破坏 DOM 结构
   */
  function escapeHtml(text) {
    return String(text ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // 原生 LanguageServer 配额查询缓存（直接复用页面内已认证 RPC 客户端，零子进程开销）
  const QUOTA_CACHE_TTL_MS = 25000;
  let cachedLsClient = null;
  let quotaGroupsCache = [];
  let quotaFetchedAt = 0;
  let quotaFetchPromise = null;
  let quotaCacheVersion = 0;

  /**
   * 在对象及其浅层属性中递归检索包含 retrieveUserQuotaSummary 方法的客户端实例
   */
  function inspectObjectForQuotaClient(obj, depth) {
    if (!obj || (typeof obj !== 'object' && typeof obj !== 'function') || depth > 2) {
      return null;
    }
    if (obj === window || obj === document || obj.nodeType) {
      return null;
    }
    if (typeof obj.retrieveUserQuotaSummary === 'function') {
      return obj;
    }
    const proto = Object.getPrototypeOf(obj);
    if (proto && typeof proto.retrieveUserQuotaSummary === 'function') {
      return obj;
    }
    for (const key of Object.keys(obj)) {
      let val;
      try {
        val = obj[key];
      } catch {
        continue;
      }
      if (!val || (typeof val !== 'object' && typeof val !== 'function')) continue;
      if (typeof val.retrieveUserQuotaSummary === 'function') {
        return val;
      }
      if (depth < 2) {
        const nested = inspectObjectForQuotaClient(val, depth + 1);
        if (nested) return nested;
      }
    }
    return null;
  }

  /**
   * 从输入框模型选择器 React Fiber 树向上定位并缓存原生 LanguageServer 客户端
   */
  function getLanguageServerClient(footerEl) {
    if (cachedLsClient && typeof cachedLsClient.retrieveUserQuotaSummary === 'function') {
      return cachedLsClient;
    }

    const card = footerEl?.closest?.('.surface-composer-card');
    const anchor =
      (card && card.querySelector('[data-testid="model-selector-trigger"]')) ||
      document.querySelector('[data-testid="model-selector-trigger"]') ||
      footerEl;
    if (!anchor) return null;

    const fiberKey = Object.keys(anchor).find(
      (key) => key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$')
    );
    if (!fiberKey) return null;

    let cursor = anchor[fiberKey];
    let steps = 0;
    while (cursor && steps < 60) {
      steps++;
      let found = inspectObjectForQuotaClient(cursor.memoizedProps, 0);
      if (!found && cursor.dependencies?.firstContext) {
        let ctx = cursor.dependencies.firstContext;
        let ctxSteps = 0;
        while (ctx && ctxSteps < 30 && !found) {
          found = inspectObjectForQuotaClient(ctx.memoizedValue, 0);
          ctx = ctx.next;
          ctxSteps++;
        }
      }
      if (found) {
        cachedLsClient = found;
        return found;
      }
      cursor = cursor.return;
    }
    return null;
  }

  /**
   * 在对象及其浅层属性中按谓词检索宿主服务实例（用于查找 Router、Fork 等原生控制器）
   */
  function inspectObjectForMatch(obj, depth, predicate) {
    if (!obj || (typeof obj !== 'object' && typeof obj !== 'function') || depth > 2) {
      return null;
    }
    if (obj === window || obj === document || obj.nodeType) {
      return null;
    }
    if (predicate(obj)) return obj;
    for (const key of Object.keys(obj)) {
      let val;
      try {
        val = obj[key];
      } catch {
        continue;
      }
      if (!val || (typeof val !== 'object' && typeof val !== 'function')) continue;
      if (predicate(val)) return val;
      if (depth < 2) {
        const nested = inspectObjectForMatch(val, depth + 1, predicate);
        if (nested) return nested;
      }
    }
    return null;
  }

  /**
   * 从 React Fiber 树中检索宿主语言服务客户端与路由导航实例（零第三方插件依赖）
   */
  function getConversationForkTools(footerEl) {
    const card = footerEl?.closest?.('.surface-composer-card');
    const anchors = [
      card?.querySelector?.('[data-testid="model-selector-trigger"]'),
      card?.querySelector?.('[contenteditable="true"]'),
      document.querySelector('[data-testid="model-selector-trigger"]'),
      footerEl,
      document.body,
    ].filter(Boolean);

    let lsClient = cachedLsClient || null;
    let router = null;
    const isLs = (v) => Boolean(v && typeof v.forkConversation === 'function');
    const isRouter = (v) => Boolean(v && typeof v.navigate === 'function' && typeof v.buildRouteTree === 'function');

    for (const anchor of anchors) {
      const fiberKey = Object.keys(anchor).find(
        (key) => key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$')
      );
      if (!fiberKey) continue;

      let cursor = anchor[fiberKey];
      let steps = 0;
      while (cursor && steps < 65 && (!lsClient || !isLs(lsClient) || !router)) {
        steps++;
        const sources = [cursor.memoizedProps];
        let ctx = cursor.dependencies?.firstContext;
        let ctxSteps = 0;
        while (ctx && ctxSteps < 32) {
          sources.push(ctx.memoizedValue);
          ctx = ctx.next;
          ctxSteps++;
        }
        for (const src of sources) {
          if (!lsClient || !isLs(lsClient)) {
            const foundLs = inspectObjectForMatch(src, 0, isLs);
            if (foundLs) {
              lsClient = foundLs;
              if (typeof foundLs.retrieveUserQuotaSummary === 'function') cachedLsClient = foundLs;
            }
          }
          if (!router) {
            const foundRouter = inspectObjectForMatch(src, 0, isRouter);
            if (foundRouter) router = foundRouter;
          }
        }
        cursor = cursor.return;
      }
      if (lsClient && isLs(lsClient) && router) break;
    }

    return { lsClient: isLs(lsClient) ? lsClient : null, router };
  }

  /**
   * 兼容解析 Protobuf Timestamp 对象与 ISO 字符串为毫秒时间戳
   */
  function parseQuotaResetTimeMs(resetTime) {
    if (!resetTime) return NaN;
    if (typeof resetTime === 'string') return Date.parse(resetTime);
    if (typeof resetTime === 'number') return resetTime;
    if (typeof resetTime === 'object' && resetTime.seconds !== undefined) {
      const sec = Number(resetTime.seconds);
      const nanos = Number(resetTime.nanos || 0);
      if (Number.isFinite(sec) && sec > 0) {
        return sec * 1000 + Math.floor(nanos / 1e6);
      }
    }
    return NaN;
  }

  /**
   * 格式化配额重置剩余倒计时文案
   */
  function formatQuotaResetCountdown(resetMs) {
    if (!Number.isFinite(resetMs)) return '';
    const diffMs = resetMs - Date.now();
    if (diffMs <= 0) return '即将重置';
    const totalMin = Math.ceil(diffMs / 60000);
    const days = Math.floor(totalMin / (24 * 60));
    const hours = Math.floor((totalMin % (24 * 60)) / 60);
    const mins = totalMin % 60;
    if (days > 0) {
      return hours > 0 ? `${days}天${hours}小时后重置` : `${days}天后重置`;
    }
    if (hours > 0) {
      return mins > 0 ? `${hours}小时${mins}分后重置` : `${hours}小时后重置`;
    }
    return `${Math.max(1, mins)}分钟后重置`;
  }

  /**
   * 解析单个 QuotaSummaryBucket（兼容 Protobuf oneof remaining 与扁平 remainingFraction）
   */
  function parseQuotaSummaryBucket(bucket) {
    if (!bucket || typeof bucket !== 'object') return null;
    const hint = `${bucket.bucketId || ''} ${bucket.displayName || ''} ${bucket.window || ''}`.toLowerCase();
    let windowType = '';
    if (bucket.window === 'weekly' || /week/.test(hint)) {
      windowType = 'weekly';
    } else if (bucket.window === '5h' || /5h|five|hour/.test(hint)) {
      windowType = '5h';
    }
    if (!windowType) return null;

    const resetMs = parseQuotaResetTimeMs(bucket.resetTime);
    let fraction = null;
    if (typeof bucket.remainingFraction === 'number' && Number.isFinite(bucket.remainingFraction)) {
      fraction = bucket.remainingFraction;
    } else if (
      bucket.remaining &&
      bucket.remaining.case === 'remainingFraction' &&
      typeof bucket.remaining.value === 'number'
    ) {
      fraction = bucket.remaining.value;
    } else if (bucket.disabled === true || (Number.isFinite(resetMs) && resetMs > Date.now())) {
      fraction = 0;
    }
    if (fraction === null) return null;

    const clamped = Math.max(0, Math.min(1, fraction));
    const pct = Math.round(clamped * 100);
    const resetText = clamped < 0.9995 ? formatQuotaResetCountdown(resetMs) : '';
    return { window: windowType, pct, resetMs, resetText };
  }

  /**
   * 将原生 RetrieveUserQuotaSummary 响应解析为模型池映射表（优先采用官方分组描述中的模型清单）
   */
  function parseQuotaGroupsFromSummary(rawSummary) {
    const resp = rawSummary?.response || rawSummary;
    if (!resp || typeof resp !== 'object') return [];

    let rawGroups = Array.isArray(resp.groups) ? resp.groups : [];
    if (rawGroups.length === 0 && Array.isArray(resp.buckets) && resp.buckets.length > 0) {
      rawGroups = [{ displayName: 'All Models', description: '', buckets: resp.buckets }];
    }

    const parsedGroups = [];
    for (const group of rawGroups) {
      const buckets = Array.isArray(group?.buckets) ? group.buckets : [];
      let weekly = null;
      let fiveHour = null;
      for (const b of buckets) {
        const parsed = parseQuotaSummaryBucket(b);
        if (!parsed) continue;
        if (parsed.window === 'weekly') weekly = parsed;
        else if (parsed.window === '5h') fiveHour = parsed;
      }
      if (!weekly && !fiveHour) continue;

      const exactModels = new Set();
      const desc = String(group?.description || '');
      const listMatch = desc.match(/models within this group:\s*([^\n.]+(?:\.\d+[^\n.]*)*)/i) ||
        desc.match(/models within this group:\s*(.+)$/i);
      if (listMatch && listMatch[1]) {
        for (const token of listMatch[1].split(',')) {
          const cleanName = token.replace(/\.$/, '').trim().toLowerCase();
          if (cleanName) exactModels.add(cleanName);
        }
      }

      const headerText = `${group?.displayName || ''} ${desc}`.toLowerCase();
      let keywords = [];
      if (headerText.includes('gemini')) {
        keywords = ['gemini', 'orchestrator', 'neon', 'carbon', 'argon', 'hydrogen', 'flash'];
      } else if (headerText.includes('claude') || headerText.includes('gpt') || headerText.includes('3p')) {
        keywords = ['claude', 'opus', 'sonnet', 'haiku', 'gpt', 'oss', 'o1', 'o3', 'o4'];
      }

      parsedGroups.push({
        title: String(group?.displayName || '模型池'),
        exactModels,
        keywords,
        weekly,
        fiveHour,
      });
    }
    return parsedGroups;
  }

  /**
   * 异步刷新模型池周额度与 5 小时额度缓存（带并发去重与 25s TTL）
   */
  async function ensureQuotaSummaryFresh(force = false, footerEl = null) {
    const now = Date.now();
    if (!force && quotaGroupsCache.length > 0 && now - quotaFetchedAt < QUOTA_CACHE_TTL_MS) {
      return quotaGroupsCache;
    }
    if (quotaFetchPromise) return quotaFetchPromise;

    const client = getLanguageServerClient(footerEl || activeFooterEl || lastOpenedFooterEl);
    if (!client) return quotaGroupsCache;

    quotaFetchPromise = Promise.resolve()
      .then(() => client.retrieveUserQuotaSummary({}))
      .then((raw) => {
        const parsed = parseQuotaGroupsFromSummary(raw);
        if (parsed.length > 0) {
          quotaGroupsCache = parsed;
          quotaFetchedAt = Date.now();
          quotaCacheVersion++;
          lastPopoverFingerprint = '';
          if (activeFooterEl && document.body.contains(activeFooterEl)) {
            renderPopoverData(activeFooterEl, true);
          }
          refreshAllFooterQuotaBadges();
        }
        return quotaGroupsCache;
      })
      .catch(() => quotaGroupsCache)
      .finally(() => {
        quotaFetchPromise = null;
      });

    return quotaFetchPromise;
  }

  /**
   * 异步拉取宿主可用模型目录以缓存各模型官方真实上下文上限（60s TTL，供自动上限模式使用）
   */
  async function ensureAvailableModelsFresh(footerEl = null) {
    const now = Date.now();
    if (clientModelCatalogLimits.size > 0 && now - clientCatalogFetchedAt < 60000) {
      return clientModelCatalogLimits;
    }
    if (clientCatalogPromise) return clientCatalogPromise;

    const client = getLanguageServerClient(footerEl || activeFooterEl || lastOpenedFooterEl);
    if (!client || typeof client.getAvailableModels !== 'function') {
      return clientModelCatalogLimits;
    }

    clientCatalogPromise = Promise.resolve()
      .then(() => client.getAvailableModels({}))
      .then((raw) => {
        const modelsObj = raw?.response?.models || raw?.models || {};
        if (modelsObj && typeof modelsObj === 'object') {
          for (const [id, info] of Object.entries(modelsObj)) {
            const maxTok = Number(info?.maxTokens || info?.maxContextTokens || 0);
            if (!Number.isFinite(maxTok) || maxTok < 16000) continue;
            const rounded = Math.round(maxTok);
            const display = String(info?.displayName || '').trim();
            const keys = [
              id.toLowerCase(),
              display.toLowerCase(),
              normalizeModelKey(display || id),
              normalizeModelKey(id),
            ].filter(Boolean);
            for (const k of keys) {
              clientModelCatalogLimits.set(k, rounded);
            }
          }
          clientCatalogFetchedAt = Date.now();
          lastPopoverFingerprint = '';
          if (activeFooterEl && document.body.contains(activeFooterEl)) {
            renderPopoverData(activeFooterEl, true);
          }
        }
        return clientModelCatalogLimits;
      })
      .catch(() => clientModelCatalogLimits)
      .finally(() => {
        clientCatalogPromise = null;
      });

    return clientCatalogPromise;
  }

  /**
   * 根据模型系列名称匹配所属配额池的周额度与 5 小时额度
   */
  function resolveQuotaPairForFamily(familyName) {
    if (!familyName || quotaGroupsCache.length === 0) return null;
    const lower = String(familyName).trim().toLowerCase();

    for (const group of quotaGroupsCache) {
      if (group.exactModels.has(lower)) {
        return { weekly: group.weekly, fiveHour: group.fiveHour };
      }
    }
    for (const group of quotaGroupsCache) {
      for (const exact of group.exactModels) {
        if (lower.startsWith(exact) || exact.startsWith(lower)) {
          return { weekly: group.weekly, fiveHour: group.fiveHour };
        }
      }
    }
    for (const group of quotaGroupsCache) {
      if (group.keywords.some((kw) => lower.includes(kw))) {
        return { weekly: group.weekly, fiveHour: group.fiveHour };
      }
    }
    return quotaGroupsCache.length === 1
      ? { weekly: quotaGroupsCache[0].weekly, fiveHour: quotaGroupsCache[0].fiveHour }
      : null;
  }

  /**
   * 根据剩余额度百分比返回自动告警颜色（充裕绿 -> 偏低琥珀黄 -> 告急/耗尽红）
   */
  function resolveQuotaRingColor(pct) {
    if (pct >= 40) return '#10b981';
    if (pct >= 15) return '#f59e0b';
    return '#ef4444';
  }

  /**
   * 绘制单个表盘风微型剩余额度圆环 SVG（中心内嵌 W / 5 微标，0% 时淡红底环 + 红字警示）
   */
  function buildSingleQuotaRingSvg(bucket, badge, sizePx, dark) {
    if (!bucket) return '';
    const pct = Math.max(0, Math.min(100, Number(bucket.pct || 0)));
    const color = resolveQuotaRingColor(pct);
    const r = 7.1;
    const c = 2 * Math.PI * r;
    const trackColor =
      pct <= 0
        ? 'rgba(239, 68, 68, 0.36)'
        : dark
          ? 'rgba(255, 255, 255, 0.16)'
          : 'rgba(113, 113, 122, 0.22)';
    const textColor =
      pct < 15
        ? '#ef4444'
        : dark
          ? '#e4e4e7'
          : '#3f3f46';
    const fontSize = badge === 'W' ? '6.4' : '6.8';
    const badgeText = `<text x="9" y="9" dy="0.35em" text-anchor="middle" fill="${textColor}" font-size="${fontSize}" font-weight="750" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif">${badge}</text>`;

    if (pct <= 0) {
      return `<svg class="cr-quota-ring-svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="${r}" stroke="${trackColor}" stroke-width="1.9"/>${badgeText}</svg>`;
    }

    const dash = ((pct / 100) * c).toFixed(2);
    return `<svg class="cr-quota-ring-svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="${r}" stroke="${trackColor}" stroke-width="1.9"/><circle cx="9" cy="9" r="${r}" stroke="${color}" stroke-width="1.9" stroke-dasharray="${dash} ${c.toFixed(2)}" stroke-linecap="round" transform="rotate(-90 9 9)"/>${badgeText}</svg>`;
  }

  /**
   * 生成模型名左侧的「W 周额度 + H 五小时额度」双圆环 HTML 与悬停说明文案
   */
  function buildQuotaPairVisual(familyName, sizePx, dark) {
    const pair = resolveQuotaPairForFamily(familyName);
    if (!pair || (!pair.weekly && !pair.fiveHour)) {
      return { html: '', tooltip: '', pair: null };
    }

    const weeklySvg = buildSingleQuotaRingSvg(pair.weekly, 'W', sizePx, dark);
    const fiveHourSvg = buildSingleQuotaRingSvg(pair.fiveHour, 'H', sizePx, dark);
    const tipParts = [];
    if (pair.weekly) {
      tipParts.push(
        `周额度剩余 ${pair.weekly.pct}%${pair.weekly.resetText ? `（${pair.weekly.resetText}）` : ''}`
      );
    }
    if (pair.fiveHour) {
      tipParts.push(
        `5小时额度剩余 ${pair.fiveHour.pct}%${pair.fiveHour.resetText ? `（${pair.fiveHour.resetText}）` : ''}`
      );
    }

    return {
      html: `${weeklySvg}${fiveHourSvg}`,
      tooltip: tipParts.join(' | '),
      pair,
    };
  }

  /**
   * 获取或创建全局唯一的悬停秒出额度迷你气泡
   */
  function getOrCreateQuotaTip() {
    let tip = document.getElementById(QUOTA_TIP_ID);
    if (tip) return tip;
    tip = document.createElement('div');
    tip.id = QUOTA_TIP_ID;
    tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
    return tip;
  }

  /**
   * 立即隐藏迷你额度气泡
   */
  function hideQuotaTip() {
    const tip = document.getElementById(QUOTA_TIP_ID);
    if (tip) tip.classList.remove('is-open');
  }

  /**
   * 悬停模型名称时秒出展示周额度与 5 小时额度明细气泡（下拉项优先靠左防遮挡，按钮默认居中在上方）
   */
  function showQuotaTip(anchorEl, familyName) {
    const pair = resolveQuotaPairForFamily(familyName);
    if (!anchorEl || !pair || (!pair.weekly && !pair.fiveHour)) {
      hideQuotaTip();
      return;
    }

    const tip = getOrCreateQuotaTip();
    tip.classList.toggle('is-dark', isDarkTheme());

    const rows = [];
    if (pair.weekly) {
      const wColor = resolveQuotaRingColor(pair.weekly.pct);
      const pctStyle = pair.weekly.pct < 15 ? ` style="color:${wColor}"` : '';
      rows.push(
        `<div class="cr-qtip-row"><span class="cr-qtip-dot" style="background:${wColor}"></span><span class="cr-qtip-name">周额度</span><span class="cr-qtip-pct"${pctStyle}>${pair.weekly.pct}%</span>${pair.weekly.resetText ? `<span class="cr-qtip-reset">${escapeHtml(pair.weekly.resetText)}</span>` : ''}</div>`
      );
    }
    if (pair.fiveHour) {
      const hColor = resolveQuotaRingColor(pair.fiveHour.pct);
      const pctStyle = pair.fiveHour.pct < 15 ? ` style="color:${hColor}"` : '';
      rows.push(
        `<div class="cr-qtip-row"><span class="cr-qtip-dot" style="background:${hColor}"></span><span class="cr-qtip-name">5h额度</span><span class="cr-qtip-pct"${pctStyle}>${pair.fiveHour.pct}%</span>${pair.fiveHour.resetText ? `<span class="cr-qtip-reset">${escapeHtml(pair.fiveHour.resetText)}</span>` : ''}</div>`
      );
    }

    tip.innerHTML = rows.join('');
    tip.classList.add('is-open');

    const rect = anchorEl.getBoundingClientRect();
    const tipW = tip.offsetWidth || 180;
    const tipH = tip.offsetHeight || 46;
    const isMenuOption = anchorEl.classList.contains('cr-model-option');

    let left;
    let top;
    if (isMenuOption && rect.left - tipW - 10 >= 8) {
      // 下拉列表中优先贴齐该行左侧弹出，避免遮挡上下相邻的模型名称
      left = rect.left - tipW - 10;
      top = Math.max(8, Math.min(window.innerHeight - tipH - 8, rect.top + rect.height / 2 - tipH / 2));
    } else {
      left = rect.left + rect.width / 2 - tipW / 2;
      left = Math.max(8, Math.min(window.innerWidth - tipW - 8, left));
      top = rect.top - tipH - 7;
      if (top < 8) {
        top = rect.bottom + 7;
      }
    }
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  /**
   * 悬停底栏测速胶囊时秒出生成速度、首字延迟与思考/回复拆分明细气泡
   */
  function showSpeedTip(anchorEl, speedData) {
    if (!anchorEl || !speedData || (!speedData.displayTps && speedData.ttftSec === null && !speedData.outputTokens)) {
      hideQuotaTip();
      return;
    }
    const tip = getOrCreateQuotaTip();
    tip.classList.toggle('is-dark', isDarkTheme());

    const gradeColors = { S: '#10b981', A: '#10b981', B: '#0ea5e9', C: '#f59e0b', D: '#ef4444' };
    const dotColor = gradeColors[speedData.grade] || '#64748b';
    const rows = [];
    if (speedData.grade || speedData.score !== null) {
      const gradeText = [speedData.grade, speedData.gradeLabel].filter(Boolean).join(' · ') || '测速';
      const scoreText = speedData.score !== null && speedData.score !== undefined ? `${speedData.score} 分` : '';
      rows.push(
        `<div class="cr-qtip-row"><span class="cr-qtip-dot" style="background:${dotColor}"></span><span class="cr-qtip-name">体验</span><span class="cr-qtip-pct" style="color:${dotColor}">${escapeHtml(gradeText)}</span>${scoreText ? `<span class="cr-qtip-reset">${escapeHtml(scoreText)}</span>` : ''}</div>`
      );
    }
    if (speedData.displayTps) {
      const e2eText =
        speedData.tps && speedData.streamingTps && Math.abs(speedData.tps - speedData.streamingTps) >= 1
          ? `端到端 ${speedData.tps.toFixed(1)} tok/s`
          : '';
      rows.push(
        `<div class="cr-qtip-row"><span class="cr-qtip-dot" style="background:#0ea5e9"></span><span class="cr-qtip-name">流式</span><span class="cr-qtip-pct">${speedData.displayTps.toFixed(1)} tok/s</span>${e2eText ? `<span class="cr-qtip-reset">${escapeHtml(e2eText)}</span>` : ''}</div>`
      );
    }
    if (speedData.ttftSec !== null && speedData.ttftSec !== undefined) {
      const durText =
        speedData.durationSec !== null && speedData.durationSec !== undefined
          ? `总耗时 ${speedData.durationSec.toFixed(1)}s`
          : '';
      rows.push(
        `<div class="cr-qtip-row"><span class="cr-qtip-dot" style="background:#8b5cf6"></span><span class="cr-qtip-name">首字</span><span class="cr-qtip-pct">${speedData.ttftSec.toFixed(2)}s</span>${durText ? `<span class="cr-qtip-reset">${escapeHtml(durText)}</span>` : ''}</div>`
      );
    }
    if (speedData.thinkingTokens > 0 || speedData.responseTokens > 0) {
      rows.push(
        `<div class="cr-qtip-row"><span class="cr-qtip-dot" style="background:#10b981"></span><span class="cr-qtip-name">拆分</span><span class="cr-qtip-pct">思 ${formatCompactTokens(speedData.thinkingTokens)}</span><span class="cr-qtip-reset">文 ${formatCompactTokens(speedData.responseTokens)}</span></div>`
      );
    }

    if (rows.length === 0) {
      hideQuotaTip();
      return;
    }

    tip.innerHTML = rows.join('');
    tip.classList.add('is-open');

    const rect = anchorEl.getBoundingClientRect();
    const tipW = tip.offsetWidth || 190;
    const tipH = tip.offsetHeight || 56;
    let left = rect.left + rect.width / 2 - tipW / 2;
    left = Math.max(8, Math.min(window.innerWidth - tipW - 8, left));
    let top = rect.top - tipH - 7;
    if (top < 8) top = rect.bottom + 7;
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  /**
   * 判断指定会话 ID（或空白新会话）当前是否处于 Planning 模式
   */
  function isPlanningActiveForCid(cid) {
    const clean = String(cid || '').trim();
    if (!clean) {
      return Boolean(planningStatus.pendingNewSession);
    }
    return Array.isArray(planningStatus.activeSessionIds) && planningStatus.activeSessionIds.includes(clean);
  }

  /**
   * 从当前输入框 React Fiber 中静默提取 Antigravity 原生 /plan 指令的 modelFacingText
   */
  function extractNativePlanModelFacingText(footerEl) {
    const card = footerEl?.closest?.('.surface-composer-card');
    const candidates = [
      card?.querySelector?.('[contenteditable="true"]'),
      footerEl,
      document.querySelector('.surface-composer-card [contenteditable="true"]'),
    ].filter(Boolean);

    for (const node of candidates) {
      const fiberKey = Object.keys(node).find(
        (key) => key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$')
      );
      if (!fiberKey) continue;

      let cursor = node[fiberKey];
      let depth = 0;
      while (cursor && depth < 42) {
        const props = cursor.memoizedProps;
        if (props && Array.isArray(props.slashCommandItems)) {
          const planItem =
            props.slashCommandItems.find((item) => item?.info?.name === 'plan' || item?.title === 'plan') || null;
          const text = typeof planItem?.info?.modelFacingText === 'string' ? planItem.info.modelFacingText.trim() : '';
          if (text) return text;
        }
        cursor = cursor.return;
        depth++;
      }
    }
    return '';
  }

  /**
   * 首次发现宿主原生 /plan 文本时，静默同步一份给本地 Hook 复用
   */
  function maybeSyncNativePlanPrompt(footerEl) {
    if (nativePlanPromptSynced || !footerEl) return;
    const text = extractNativePlanModelFacingText(footerEl);
    if (!text) return;
    nativePlanPromptSynced = true;
    void callHostRpc('planning.syncPrompt', { nativePlanText: text });
  }

  /**
   * 切换指定输入框对应会话（或空白新会话）的 Planning 只读规划模式
   */
  async function togglePlanningModeForFooter(footerEl) {
    if (planningToggleInFlight) {
      return { ok: false, busy: true };
    }
    const targetFooter =
      footerEl ||
      activeFooterEl ||
      lastOpenedFooterEl ||
      (document.body && document.body.getElementsByClassName('agy-composer-footer')[0]) ||
      null;
    const ctx = targetFooter ? extractComposerContext(targetFooter) : { conversationId: '' };
    const cid = String(ctx.conversationId || '').trim();
    const nextEnabled = !isPlanningActiveForCid(cid);
    const nativePlanText = nextEnabled && targetFooter ? extractNativePlanModelFacingText(targetFooter) : '';

    planningToggleInFlight = true;
    try {
      const resp = await callHostRpc('planning.set', {
        conversationId: cid,
        enabled: nextEnabled,
        nativePlanText,
      });
      if (resp && resp.planning && typeof resp.planning === 'object') {
        planningStatus = Object.assign({}, planningStatus, resp.planning, {
          activeSessionIds: Array.isArray(resp.planning.activeSessionIds) ? resp.planning.activeSessionIds.slice() : [],
        });
        planningBootFetched = true;
        if (planningStatus.hasNativePlanPrompt) nativePlanPromptSynced = true;
      } else if (!resp?.ok && resp?.error) {
        planningStatus = Object.assign({}, planningStatus, { error: String(resp.error) });
      }
      lastPopoverFingerprint = '';
      refreshAllFooterPlanningBadges();
      if (activeFooterEl) {
        renderPopoverData(activeFooterEl, true);
      }
      if (isSettingsModalOpen()) {
        renderSettingsPageContent();
      }
      return {
        ok: Boolean(resp?.ok),
        error: resp?.error || '',
        enabled: isPlanningActiveForCid(cid),
      };
    } finally {
      planningToggleInFlight = false;
    }
  }

  /**
   * 悬停底栏 Planning 胶囊时秒出当前会话模式与只读护栏状态气泡
   */
  function showPlanningTip(anchorEl, cid) {
    if (!anchorEl) {
      hideQuotaTip();
      return;
    }
    const tip = getOrCreateQuotaTip();
    tip.classList.toggle('is-dark', isDarkTheme());

    const cleanCid = String(cid || '').trim();
    const isOn = isPlanningActiveForCid(cleanCid);
    const isPending = !cleanCid && isOn;
    const dotColor = isOn ? '#6366f1' : '#64748b';
    const rows = [
      `<div class="cr-qtip-row"><span class="cr-qtip-dot" style="background:${dotColor}"></span><span class="cr-qtip-name">模式</span><span class="cr-qtip-pct" style="color:${isOn ? '#6366f1' : 'inherit'}">${isOn ? 'Planning 规划中' : '普通执行模式'}</span><span class="cr-qtip-reset">${isPending ? '新会话预挂起' : cleanCid ? '按会话独立' : '空白新会话'}</span></div>`,
      `<div class="cr-qtip-row"><span class="cr-qtip-dot" style="background:${isOn ? '#10b981' : '#94a3b8'}"></span><span class="cr-qtip-name">护栏</span><span class="cr-qtip-pct">${isOn ? '拦截工作区写入' : '未启用拦截'}</span><span class="cr-qtip-reset">${isOn ? '放行计划文档 · 点击切回' : '点击一键开启'}</span></div>`,
    ];

    if (planningStatus.error) {
      rows.push(
        `<div class="cr-qtip-row"><span class="cr-qtip-dot" style="background:#f59e0b"></span><span class="cr-qtip-name">提示</span><span class="cr-qtip-pct" style="color:#d97706">${escapeHtml(planningStatus.error)}</span></div>`
      );
    } else if (!isOn && Number(planningStatus.activeCount || 0) > 0) {
      rows.push(
        `<div class="cr-qtip-row"><span class="cr-qtip-dot" style="background:#818cf8"></span><span class="cr-qtip-name">其他</span><span class="cr-qtip-pct">${planningStatus.activeCount} 个会话规划中</span><span class="cr-qtip-reset">不影响本会话</span></div>`
      );
    }

    tip.innerHTML = rows.join('');
    tip.classList.add('is-open');

    const rect = anchorEl.getBoundingClientRect();
    const tipW = tip.offsetWidth || 216;
    const tipH = tip.offsetHeight || 56;
    let left = rect.left + rect.width / 2 - tipW / 2;
    left = Math.max(8, Math.min(window.innerWidth - tipW - 8, left));
    let top = rect.top - tipH - 7;
    if (top < 8) top = rect.bottom + 7;
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  /**
   * 依据 A股（红涨绿跌）或国际（绿涨红跌）习惯返回涨跌色值
   */
  function getMarketTrendColor(chgPct, colorScheme = 'cn') {
    const val = Number(chgPct);
    if (!Number.isFinite(val) || val === 0) return '#64748b';
    const isUp = val > 0;
    const dark = isDarkTheme();
    if (colorScheme === 'intl') {
      return isUp ? (dark ? '#34d399' : '#059669') : (dark ? '#f87171' : '#dc2626');
    }
    return isUp ? (dark ? '#f87171' : '#dc2626') : (dark ? '#34d399' : '#059669');
  }

  function formatMarketPrice(val, digits = 2) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '--';
    return Number(val).toFixed(digits);
  }

  function formatMarketPct(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '--';
    const n = Number(val);
    return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
  }

  function formatMarketAmount(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return '--';
    if (n >= 1e8) return `${(n / 1e8).toFixed(2)}亿`;
    if (n >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
    return String(Math.round(n));
  }

  /**
   * 渲染分时 / 日K / 周K 高清交互式 SVG 走势图
   */
  function buildMarketChartSvg(detail, colorScheme = 'cn') {
    const series = Array.isArray(detail?.series) ? detail.series : [];
    if (!series.length) {
      return '<div style="height:175px;display:flex;align-items:center;justify-content:center;opacity:0.6;font-size:12px;">暂无走势数据</div>';
    }
    const W = 540;
    const H = 180;
    const padL = 6;
    const padR = 46;
    const padT = 8;
    const priceH = 122;
    const volTop = 142;
    const volH = 32;
    const plotW = W - padL - padR;
    const upColor = colorScheme === 'intl' ? '#10b981' : '#ef4444';
    const downColor = colorScheme === 'intl' ? '#ef4444' : '#10b981';

    const maxVol = Math.max(1, ...series.map((p) => Number(p.vol || 0)));

    if (detail.chartType === 'trend') {
      const preClose = Number(detail.preClose || series[0].price || 0);
      let minP = Math.min(...series.map((p) => p.price), preClose || Infinity);
      let maxP = Math.max(...series.map((p) => p.price), preClose || -Infinity);
      if (preClose > 0) {
        const halfSpan = Math.max(Math.abs(maxP - preClose), Math.abs(preClose - minP), preClose * 0.002);
        minP = preClose - halfSpan;
        maxP = preClose + halfSpan;
      } else if (maxP <= minP) {
        maxP = minP + 1;
      }
      const span = Math.max(1e-6, maxP - minP);
      const xOf = (i) => padL + (series.length === 1 ? plotW / 2 : (i / (series.length - 1)) * plotW);
      const yOf = (v) => padT + ((maxP - v) / span) * priceH;

      const linePts = series.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.price).toFixed(1)}`).join(' ');
      const avgPts = series.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.avg ?? p.price).toFixed(1)}`).join(' ');
      const lastP = series[series.length - 1];
      const trendCol = !preClose || lastP.price >= preClose ? upColor : downColor;
      const areaPts = `${padL},${padT + priceH} ${linePts} ${xOf(series.length - 1).toFixed(1)},${padT + priceH}`;
      const baseLineY = preClose > 0 ? yOf(preClose) : padT + priceH / 2;

      const volBars = series
        .map((p, i) => {
          const bh = Math.max(1, (Number(p.vol || 0) / maxVol) * volH);
          const prevP = i > 0 ? series[i - 1].price : preClose || p.price;
          const vc = p.price >= prevP ? upColor : downColor;
          const bw = Math.max(1, plotW / Math.max(series.length, 40));
          return `<rect x="${(xOf(i) - bw / 2).toFixed(1)}" y="${(volTop + volH - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${vc}" fill-opacity="0.55"/>`;
        })
        .join('');

      return `
        <svg viewBox="0 0 ${W} ${H}" width="100%" height="180" data-role="mkt-svg" style="display:block;overflow:visible;">
          <line x1="${padL}" y1="${baseLineY.toFixed(1)}" x2="${padL + plotW}" y2="${baseLineY.toFixed(1)}" stroke="rgba(148,163,184,0.45)" stroke-dasharray="3 3" stroke-width="1"/>
          <polygon points="${areaPts}" fill="${trendCol}" fill-opacity="0.12"/>
          <polyline fill="none" stroke="#f59e0b" stroke-width="1.1" stroke-dasharray="3 2" points="${avgPts}"/>
          <polyline fill="none" stroke="${trendCol}" stroke-width="1.7" points="${linePts}"/>
          ${volBars}
          <text x="${W - 4}" y="${padT + 9}" text-anchor="end" font-size="9.5" fill="${upColor}">${maxP.toFixed(2)}</text>
          <text x="${W - 4}" y="${baseLineY.toFixed(1)}" text-anchor="end" font-size="9.5" fill="#94a3b8">${preClose > 0 ? preClose.toFixed(2) : ''}</text>
          <text x="${W - 4}" y="${padT + priceH}" text-anchor="end" font-size="9.5" fill="${downColor}">${minP.toFixed(2)}</text>
          <line data-role="mkt-cross-x" x1="0" y1="${padT}" x2="0" y2="${volTop + volH}" stroke="#0ea5e9" stroke-width="1" stroke-dasharray="2 2" style="display:none"/>
        </svg>
      `;
    }

    // K 线蜡烛图 + MA5 / MA10 / MA20
    const minP = Math.min(...series.map((p) => p.low));
    const maxP = Math.max(...series.map((p) => p.high));
    const span = Math.max(1e-6, maxP - minP);
    const stepW = plotW / Math.max(series.length, 1);
    const candleW = Math.max(2, Math.min(8, stepW * 0.64));
    const xOf = (i) => padL + (i + 0.5) * stepW;
    const yOf = (v) => padT + ((maxP - v) / span) * priceH;

    const candles = series
      .map((p, i) => {
        const cx = xOf(i);
        const isUp = p.close >= p.open;
        const col = isUp ? upColor : downColor;
        const yHigh = yOf(p.high);
        const yLow = yOf(p.low);
        const yTop = yOf(Math.max(p.open, p.close));
        const bodyH = Math.max(1.5, Math.abs(yOf(p.open) - yOf(p.close)));
        const bh = Math.max(1, (Number(p.vol || 0) / maxVol) * volH);
        return (
          `<line x1="${cx.toFixed(1)}" y1="${yHigh.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${yLow.toFixed(1)}" stroke="${col}" stroke-width="1"/>` +
          `<rect x="${(cx - candleW / 2).toFixed(1)}" y="${yTop.toFixed(1)}" width="${candleW.toFixed(1)}" height="${bodyH.toFixed(1)}" fill="${col}"/>` +
          `<rect x="${(cx - candleW / 2).toFixed(1)}" y="${(volTop + volH - bh).toFixed(1)}" width="${candleW.toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}" fill-opacity="0.5"/>`
        );
      })
      .join('');

    const buildMa = (key, color) => {
      const pts = [];
      for (let i = 0; i < series.length; i++) {
        if (series[i][key] !== null && series[i][key] !== undefined) {
          pts.push(`${xOf(i).toFixed(1)},${yOf(series[i][key]).toFixed(1)}`);
        }
      }
      return pts.length >= 2 ? `<polyline fill="none" stroke="${color}" stroke-width="1.15" points="${pts.join(' ')}"/>` : '';
    };

    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="180" data-role="mkt-svg" style="display:block;overflow:visible;">
        ${candles}
        ${buildMa('ma5', '#f59e0b')}
        ${buildMa('ma10', '#38bdf8')}
        ${buildMa('ma20', '#a855f7')}
        <text x="${W - 4}" y="${padT + 9}" text-anchor="end" font-size="9.5" fill="#94a3b8">${maxP.toFixed(2)}</text>
        <text x="${W - 4}" y="${padT + priceH}" text-anchor="end" font-size="9.5" fill="#94a3b8">${minP.toFixed(2)}</text>
        <line data-role="mkt-cross-x" x1="0" y1="${padT}" x2="0" y2="${volTop + volH}" stroke="#0ea5e9" stroke-width="1" stroke-dasharray="2 2" style="display:none"/>
      </svg>
    `;
  }

  /**
   * 悬停底栏行情胶囊时秒出指数/黄金/自选行情速览
   */
  function showMarketTip(anchorEl) {
    if (!anchorEl) {
      hideQuotaTip();
      return;
    }
    const snap = marketSnapshot;
    if (!snap) {
      void ensureMarketSnapshotFresh(false);
      return;
    }
    const tip = getOrCreateQuotaTip();
    tip.classList.toggle('is-dark', isDarkTheme());
    const scheme = snap.config?.colorScheme || 'cn';
    const items = [
      ...(Array.isArray(snap.indices) ? snap.indices.slice(0, 2) : []),
      ...(Array.isArray(snap.gold) ? snap.gold.slice(0, 2) : []),
      ...(Array.isArray(snap.watchlist) ? snap.watchlist.slice(0, 3) : []),
    ];
    const rows = items.map((q) => {
      const col = getMarketTrendColor(q.changePct, scheme);
      return `<div class="cr-qtip-row"><span class="cr-qtip-dot" style="background:${col}"></span><span class="cr-qtip-name">${escapeHtml(q.name)}</span><span class="cr-qtip-pct" style="color:${col}">${formatMarketPct(q.changePct)}</span><span class="cr-qtip-reset">${formatMarketPrice(q.price)}</span></div>`;
    });
    if (rows.length === 0) {
      hideQuotaTip();
      return;
    }
    tip.innerHTML = rows.join('');
    tip.classList.add('is-open');

    const rect = anchorEl.getBoundingClientRect();
    const tipW = tip.offsetWidth || 210;
    const tipH = tip.offsetHeight || 96;
    let left = rect.left + rect.width / 2 - tipW / 2;
    left = Math.max(8, Math.min(window.innerWidth - tipW - 8, left));
    let top = rect.top - tipH - 7;
    if (top < 8) top = rect.bottom + 7;
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  function maybeFireMarketDesktopAlerts(snap) {
    if (!snap?.config?.desktopNotify || !Array.isArray(snap.alerts) || !snap.alerts.length) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    for (const al of snap.alerts) {
      const key = `${al.secid}|${al.direction}`;
      if (alertedMarketKeys.has(key)) continue;
      alertedMarketKeys.add(key);
      try {
        new Notification(`Context Ring 行情异动: ${al.name}`, {
          body: `${al.name} (${al.code}) 当前 ${formatMarketPrice(al.price)} (${formatMarketPct(al.changePct)})`,
        });
      } catch {}
    }
  }

  let marketFetchInFlight = false;
  async function ensureMarketSnapshotFresh(force = false) {
    if (marketFetchInFlight) return;
    marketFetchInFlight = true;
    marketLoading = true;
    try {
      const resp = await callHostRpc('market.snapshot', { force });
      if (resp && resp.ok && resp.snapshot) {
        marketSnapshot = resp.snapshot;
        marketError = resp.snapshot.error || '';
        maybeFireMarketDesktopAlerts(marketSnapshot);
        refreshAllFooterMarketBadges();
      } else if (resp && resp.error) {
        marketError = resp.error.includes('未知请求方法')
          ? '后台 Sidecar 正在切换新版本，请稍候点击右上角「刷新」（或重开客户端）'
          : resp.error;
      }
    } finally {
      marketLoading = false;
      marketFetchInFlight = false;
      if (isSettingsModalOpen() && activeSettingsTab === 'market') {
        renderMarketTabContent();
      }
    }
  }

  async function loadMarketDetailIntoModal(secid = marketSelectedSecid, range = marketSelectedRange) {
    marketSelectedSecid = secid || '1.000001';
    marketSelectedRange = range || '1d';
    marketDetailLoading = true;
    renderMarketTabContent();
    const resp = await callHostRpc('market.detail', {
      secid: marketSelectedSecid,
      range: marketSelectedRange,
    });
    marketDetailLoading = false;
    if (resp && resp.ok && resp.detail) {
      marketDetail = resp.detail;
      if (resp.detail.error && !marketError) marketError = resp.detail.error;
    } else if (resp && resp.error) {
      marketError = resp.error.includes('未知请求方法')
        ? '后台 Sidecar 正在切换新版本，请稍候点击「刷新」（或重开客户端）'
        : resp.error;
    }
    if (isSettingsModalOpen() && activeSettingsTab === 'market') {
      renderMarketTabContent();
    }
  }

  async function cyclePinnedMarketSymbol() {
    const snap = marketSnapshot;
    if (!snap) return;
    const pool = [
      ...(snap.indices || []).slice(0, 2),
      ...(snap.gold || []).slice(0, 2),
      ...(snap.watchlist || []),
    ].filter((x) => x && x.secid);
    if (!pool.length) return;
    const curId = snap.config?.pinnedSecid || '1.000001';
    const idx = pool.findIndex((x) => x.secid === curId);
    const nextItem = pool[(idx + 1) % pool.length];
    const resp = await callHostRpc('market.config.set', { patch: { pinnedSecid: nextItem.secid } });
    if (resp && resp.ok && resp.config) {
      marketSnapshot = Object.assign({}, marketSnapshot, { config: resp.config, pinned: nextItem });
      refreshAllFooterMarketBadges();
    }
  }

  /**
   * 解析模型名称中的系列名与思考等级后缀（仅识别标准思考等级，保留 Orchestrator (Neon) 等独立变体名）
   */
  function parseModelFamilyAndEffort(label) {
    const raw = String(label || '').trim();
    const match = raw.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    if (match) {
      const effortKey = match[2].trim().toLowerCase();
      const meta = EFFORT_META[effortKey] || null;
      if (meta) {
        return { family: match[1].trim(), effortKey, meta };
      }
    }
    return { family: raw, effortKey: '', meta: null };
  }

  /**
   * 从当前输入框的模型选择器 React Fiber 读取去重模型系列、思考等级列表与原生切换回调
   */
  function getThinkingEffortController(footerEl) {
    const card = footerEl?.closest?.('.surface-composer-card');
    const triggerBtn =
      (card && card.querySelector('[data-testid="model-selector-trigger"]')) ||
      document.querySelector('[data-testid="model-selector-trigger"]');
    if (!triggerBtn) return null;

    const fiberKey = Object.keys(triggerBtn).find(
      (key) => key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$')
    );
    if (!fiberKey) return null;

    let cursor = triggerBtn[fiberKey];
    let depth = 0;
    while (cursor && depth < 32) {
      const props = cursor.memoizedProps;
      if (props && typeof props.setSelectedModel === 'function' && Array.isArray(props.modelOptions)) {
        const selected = props.selectedModel || null;
        const selectedInfo = parseModelFamilyAndEffort(selected?.label || '');
        if (!selectedInfo.family) return null;

        // 按原生出现顺序聚合去重模型系列，并整理每个系列下的思考等级档位
        const familyMap = new Map();
        for (const opt of props.modelOptions) {
          if (!opt || opt.disabled) continue;
          const info = parseModelFamilyAndEffort(opt.label);
          if (!info.family) continue;

          let entry = familyMap.get(info.family);
          if (!entry) {
            entry = {
              family: info.family,
              levelMap: new Map(),
              defaultOption: opt,
              tagTitle: opt.tagTitle || '',
            };
            familyMap.set(info.family, entry);
          }

          if (info.meta) {
            if (!entry.levelMap.has(info.meta.rank)) {
              entry.levelMap.set(info.meta.rank, {
                rank: info.meta.rank,
                short: info.meta.short,
                display: info.meta.display,
                color: info.meta.color,
                gradient: info.meta.gradient,
                option: opt,
              });
            }
          } else {
            entry.defaultOption = opt;
          }
        }

        const families = Array.from(familyMap.values()).map((entry) => ({
          family: entry.family,
          levels: Array.from(entry.levelMap.values()).sort((a, b) => a.rank - b.rank),
          defaultOption: entry.defaultOption,
          tagTitle: entry.tagTitle,
        }));

        const currentFamilyEntry = families.find((item) => item.family === selectedInfo.family) || null;
        const levels = currentFamilyEntry ? currentFamilyEntry.levels : [];
        const currentIdx = levels.findIndex(
          (item) =>
            (selected?.value !== undefined && item.option.value === selected.value) ||
            item.option.label === selected?.label
        );

        return {
          family: selectedInfo.family,
          selectedLabel: selected?.label || '',
          currentRank: selectedInfo.meta ? selectedInfo.meta.rank : null,
          levels,
          currentIdx: currentIdx >= 0 ? currentIdx : 0,
          families,
          setSelectedModel: props.setSelectedModel,
        };
      }
      cursor = cursor.return;
      depth++;
    }
    return null;
  }

  /**
   * 切换模型系列时挑选最匹配的思考深度档位（优先同档位，次选最接近档位，无分级则返回默认项）
   */
  function pickBestOptionForFamily(targetFamily, preferredRank) {
    if (!targetFamily) return null;
    const levels = targetFamily.levels || [];
    if (levels.length === 0) {
      return targetFamily.defaultOption || null;
    }

    if (typeof preferredRank === 'number') {
      const exact = levels.find((item) => item.rank === preferredRank);
      if (exact) return exact.option;

      // 优先选择与当前思考深度最接近的档位（同距离优先偏高档位）
      let best = levels[0];
      let bestDist = Math.abs(best.rank - preferredRank);
      for (let i = 1; i < levels.length; i++) {
        const dist = Math.abs(levels[i].rank - preferredRank);
        if (dist < bestDist || (dist === bestDist && levels[i].rank > best.rank)) {
          best = levels[i];
          bestDist = dist;
        }
      }
      return best.option;
    }

    const medium = levels.find((item) => item.rank === 2);
    if (medium) return medium.option;
    const high = levels.find((item) => item.rank === 3);
    if (high) return high.option;
    return levels[0].option;
  }

  let compactSubmitting = false;

  /**
   * 从当前输入框 React Fiber 读取原生 AgentInputBox 提交控制器与 /compact 指令定义
   */
  function getComposerCompactController(footerEl) {
    const card = footerEl?.closest?.('.surface-composer-card');
    const candidates = [
      card?.querySelector?.('[contenteditable="true"]'),
      footerEl,
      document.querySelector('.surface-composer-card [contenteditable="true"]'),
    ].filter(Boolean);

    for (const node of candidates) {
      const fiberKey = Object.keys(node).find(
        (key) => key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$')
      );
      if (!fiberKey) continue;

      let cursor = node[fiberKey];
      let depth = 0;
      while (cursor && depth < 42) {
        const props = cursor.memoizedProps;
        if (props && typeof props.handleSubmit === 'function') {
          const slashItems = Array.isArray(props.slashCommandItems) ? props.slashCommandItems : [];
          const compactItem =
            slashItems.find((item) => item?.info?.name === 'compact' || item?.title === 'compact') || null;

          return {
            handleSubmit: props.handleSubmit,
            cascadeId: typeof props.cascadeId === 'string' ? props.cascadeId : '',
            isRunning: Boolean(props.isRunning),
            canQueue: props.canQueue !== false,
            compactItem,
          };
        }
        cursor = cursor.return;
        depth++;
      }
    }

    return null;
  }

  /**
   * 直接触发当前会话的原生 /compact 上下文压缩（保留输入框草稿；失败时优雅降级为复制指令）
   */
  async function executeCompactCommand(footerEl) {
    if (compactSubmitting) {
      return { ok: false, busy: true, message: '压缩中...' };
    }

    const ctrl = getComposerCompactController(footerEl);
    if (!ctrl) {
      navigator.clipboard?.writeText('/compact').catch(() => {});
      return { ok: false, fallbackCopied: true, message: '已复制 /compact' };
    }

    // 空白新会话没有历史消息，避免误触发空会话提交
    if (!ctrl.cascadeId) {
      return { ok: false, warn: true, message: '暂无会话历史' };
    }

    // 运行中且不支持排队时提示等待本轮完成
    if (ctrl.isRunning && !ctrl.canQueue) {
      return { ok: false, warn: true, message: '运行中，请稍候' };
    }

    // 优先复用客户端实时下发的 SlashCommandInfo 原生 protobuf 对象
    const slashInfo = ctrl.compactItem?.info || {
      $typeName: 'exa.codeium_common_pb.SlashCommandInfo',
      name: 'compact',
      modelFacingText: '',
      type: 1,
      icon: 'collapse_all',
      displayName: '',
      logo: '',
    };

    const items = [
      {
        $typeName: 'exa.codeium_common_pb.TextOrScopeItem',
        chunk: {
          case: 'item',
          value: {
            $typeName: 'exa.codeium_common_pb.ContextScopeItem',
            scopeItem: {
              case: 'slashCommand',
              value: {
                $typeName: 'exa.codeium_common_pb.SlashCommandScopeItem',
                info: slashInfo,
                argumentValues: {},
              },
            },
          },
        },
      },
    ];

    compactSubmitting = true;
    try {
      // 传入空操作 clearEditor，避免清空用户当前正在输入的未发送草稿
      await ctrl.handleSubmit(items, [], () => {});
      return {
        ok: true,
        queued: ctrl.isRunning,
        message: ctrl.isRunning ? '✓ 已排队压缩' : '✓ 已执行压缩',
      };
    } catch {
      navigator.clipboard?.writeText('/compact').catch(() => {});
      return { ok: false, fallbackCopied: true, message: '已复制 /compact' };
    } finally {
      compactSubmitting = false;
    }
  }

  /**
   * 构造严格归零的空白会话统计对象
   */
  function createEmptyWidgetUsage(modelName = '') {
    return {
      conversationId: '',
      totalTokens: 0,
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      cumulativeOutputTokens: 0,
      cacheHitRate: 0,
      turnCount: 0,
      plannerStepCount: 0,
      turns: [],
      history: [],
      steps: [],
      modelName: modelName || 'Model',
    };
  }

  /**
   * 判断输入框节点当前是否在视口布局中可见（用于区分活跃输入框与后台隐藏节点）
   */
  function isElementVisible(el) {
    if (!el || !document.body || !document.body.contains(el)) return false;
    try {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    } catch {
      return false;
    }
  }

  /**
   * 从输入框节点向上提取当前会话 ID 与模型名称（严格以当前输入框控制器为准，避免空白新会话串台）
   */
  function extractComposerContext(footerEl) {
    let conversationId = '';
    let modelLabel = '';
    let explicitBlankComposer = false;

    const card = footerEl?.closest?.('.surface-composer-card') || null;
    const fiberNodes = [];
    const editorEl = card?.querySelector?.('[contenteditable="true"]') || null;
    if (editorEl) fiberNodes.push(editorEl);
    if (footerEl && footerEl !== editorEl) fiberNodes.push(footerEl);

    for (const node of fiberNodes) {
      const fiberKey = Object.keys(node).find(
        (key) => key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$')
      );
      if (!fiberKey) continue;

      let cursor = node[fiberKey];
      let depth = 0;
      let hitBlankController = false;

      while (cursor && depth < 36) {
        const props = cursor.memoizedProps;
        if (props && typeof props === 'object') {
          const isComposerController = typeof props.handleSubmit === 'function';
          const hasCidProp =
            Object.prototype.hasOwnProperty.call(props, 'cascadeId') ||
            Object.prototype.hasOwnProperty.call(props, 'conversationId');

          if (!conversationId && !explicitBlankComposer && !hitBlankController) {
            const rawCascadeId = typeof props.cascadeId === 'string' ? props.cascadeId.trim() : '';
            const rawConversationId = typeof props.conversationId === 'string' ? props.conversationId.trim() : '';
            const rawCid = rawCascadeId.length >= 8 ? rawCascadeId : rawConversationId;

            if (rawCid.length >= 8) {
              conversationId = rawCid;
            } else if (isComposerController && hasCidProp) {
              // 当前 AgentInputBox 显式声明无会话 ID（空白新会话），禁止继续向上层组件或 URL 拾取旧会话
              hitBlankController = true;
              explicitBlankComposer = true;
            }
          }

          if (!modelLabel && props.currentModelConfig && typeof props.currentModelConfig.label === 'string') {
            modelLabel = props.currentModelConfig.label;
          }
        }
        if ((conversationId || explicitBlankComposer || hitBlankController) && modelLabel) break;
        cursor = cursor.return;
        depth++;
      }

      if ((conversationId || explicitBlankComposer) && modelLabel) break;
    }

    if (!conversationId && !explicitBlankComposer) {
      const pathMatch = String(location.pathname || '').match(/^\/c\/([a-zA-Z0-9_-]{8,128})/);
      if (pathMatch) conversationId = pathMatch[1];
    }

    if (!modelLabel && card) {
      const modelBtn = card.querySelector('[data-testid="model-selector-trigger"]');
      if (modelBtn && modelBtn.textContent) {
        modelLabel = modelBtn.textContent.trim();
      }
    }

    return { conversationId, modelLabel, explicitBlankComposer };
  }

  /**
   * 更新融合式磁吸思考深度滑轨的浮块位置与底部能量光带
   */
  function updateEffortSliderVisual(pop, levels, idx) {
    const level = levels[idx] || levels[0];
    if (!level) return;

    const count = Math.max(1, levels.length);
    const rail = pop.querySelector('[data-role="effort-rail"]');
    const pill = pop.querySelector('[data-role="effort-pill"]');
    const energy = pop.querySelector('[data-role="effort-energy"]');

    const innerWidth = Math.max(40, (rail?.clientWidth || 268) - 6);
    const segWidth = innerWidth / count;

    if (pill) {
      pill.style.width = `${segWidth.toFixed(1)}px`;
      pill.style.transform = `translateX(${(idx * segWidth).toFixed(1)}px)`;
    }
    if (energy) {
      energy.style.width = `${((idx + 1) * segWidth).toFixed(1)}px`;
      energy.style.background = level.gradient;
    }
    for (const stepBtn of pop.querySelectorAll('.cr-effort-step')) {
      stepBtn.classList.toggle('is-active', Number(stepBtn.dataset.idx) === idx);
    }
  }

  /**
   * 关闭悬浮卡片内的模型系列下拉菜单
   */
  function closeModelMenu(pop) {
    hideQuotaTip();
    if (!pop) return;
    const btn = pop.querySelector('[data-role="model-picker-btn"]');
    const menu = pop.querySelector('[data-role="model-menu"]');
    if (btn) {
      btn.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    }
    if (menu) {
      menu.classList.remove('is-open');
    }
  }

  /**
   * 打开悬浮卡片内的模型系列下拉菜单，并按视口剩余空间自动选择向上或向下展开
   */
  function openModelMenu(pop) {
    if (!pop) return;
    const box = pop.querySelector('[data-role="effort-box"]');
    const controller = box?._effortController;
    if (!controller || controller.families.length <= 1) return;

    const btn = pop.querySelector('[data-role="model-picker-btn"]');
    const menu = pop.querySelector('[data-role="model-menu"]');
    if (!btn || !menu) return;

    // 展开菜单期间锁定悬浮卡片，并异步确保额度快照处于最新状态
    popoverPinned = true;
    void ensureQuotaSummaryFresh(false, activeFooterEl || lastOpenedFooterEl);
    const rect = btn.getBoundingClientRect();
    const shouldOpenDown = rect.top < 268 && window.innerHeight - rect.bottom > rect.top;
    menu.classList.toggle('is-down', shouldOpenDown);

    btn.classList.add('is-open');
    btn.setAttribute('aria-expanded', 'true');
    menu.classList.add('is-open');

    const activeOpt = menu.querySelector('.cr-model-option.is-active');
    if (activeOpt) {
      activeOpt.scrollIntoView({ block: 'nearest' });
    }
  }

  /**
   * 切换模型系列下拉菜单的展开/收起状态
   */
  function toggleModelMenu(pop) {
    if (!pop) return;
    const menu = pop.querySelector('[data-role="model-menu"]');
    if (menu?.classList.contains('is-open')) {
      closeModelMenu(pop);
    } else {
      openModelMenu(pop);
    }
  }

  /**
   * 渲染悬浮卡片中的模型切换器（含周/5h 额度双圆环）与融合式思考深度滑轨
   */
  function renderThinkingEffortControl(pop, footerEl) {
    const box = pop.querySelector('[data-role="effort-box"]');
    if (!box) return;

    const controller = getThinkingEffortController(footerEl);
    box._effortController = controller;

    if (!controller || controller.families.length === 0) {
      closeModelMenu(pop);
      box.style.display = 'none';
      return;
    }

    box.style.display = '';
    const dark = isDarkTheme();
    const hasLevels = controller.levels.length > 0;
    const isSingle = controller.levels.length < 2;

    const captionEl = pop.querySelector('[data-role="effort-caption"]');
    if (captionEl) captionEl.textContent = hasLevels ? '思考深度' : '当前模型';

    const modelEl = pop.querySelector('[data-role="effort-model"]');
    if (modelEl) modelEl.textContent = controller.family;

    const currentQuota = buildQuotaPairVisual(controller.family, 15, dark);
    const currentQuotaSlot = pop.querySelector('[data-role="current-model-quota"]');
    if (currentQuotaSlot && currentQuotaSlot.innerHTML !== currentQuota.html) {
      currentQuotaSlot.innerHTML = currentQuota.html;
    }

    const pickerBtn = pop.querySelector('[data-role="model-picker-btn"]');
    if (pickerBtn) {
      const canSwitchModel = controller.families.length > 1;
      pickerBtn.classList.toggle('is-static', !canSwitchModel);
      pickerBtn.disabled = !canSwitchModel;
      pickerBtn.setAttribute('data-quota-family', controller.family);
      pickerBtn.removeAttribute('title');
      pickerBtn.setAttribute(
        'aria-label',
        `${controller.selectedLabel || controller.family}${currentQuota.tooltip ? ` (${currentQuota.tooltip})` : ''}`
      );
    }

    // 增量渲染去重后的模型系列列表（整行悬停即可秒出周/5h额度气泡）
    const menuEl = pop.querySelector('[data-role="model-menu"]');
    if (menuEl) {
      const familiesSig = [
        dark ? 1 : 0,
        quotaCacheVersion,
        ...controller.families.map((f) => `${f.family}:${f.levels.length}`),
      ].join('|');
      if (menuEl.dataset.sig !== familiesSig) {
        menuEl.dataset.sig = familiesSig;
        const headHtml =
          quotaGroupsCache.length > 0
            ? `<div class="cr-model-menu-head"><span>W 周 / H 五小时</span><span>档位</span></div>`
            : '';
        menuEl.innerHTML =
          headHtml +
          controller.families
            .map((item) => {
              const levelHint = item.levels.length > 1 ? `${item.levels.length}档` : '';
              const safeFamily = escapeHtml(item.family);
              const qVis = buildQuotaPairVisual(item.family, 16, dark);
              return `
                <button type="button" class="cr-model-option" role="option" data-family="${safeFamily}" data-quota-family="${safeFamily}">
                  <span class="cr-model-option-left">
                    <span class="cr-quota-pair">${qVis.html}</span>
                    <span class="cr-model-option-name">${safeFamily}</span>
                  </span>
                  <span class="cr-model-option-right">
                    ${levelHint ? `<span class="cr-model-option-meta">${levelHint}</span>` : ''}
                    <svg class="cr-model-option-check" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M2.5 6.2L5 8.6L9.5 3.6" />
                    </svg>
                  </span>
                </button>
              `;
            })
            .join('');
      }
      for (const optBtn of menuEl.querySelectorAll('.cr-model-option')) {
        const isActive = optBtn.getAttribute('data-family') === controller.family;
        optBtn.classList.toggle('is-active', isActive);
        optBtn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      }
    }

    const rail = pop.querySelector('[data-role="effort-rail"]');
    if (!hasLevels) {
      if (rail) rail.style.display = 'none';
      return;
    }

    if (rail) {
      rail.style.display = '';
      rail.classList.toggle('is-single', isSingle);
    }

    const gridEl = pop.querySelector('[data-role="effort-grid"]');
    const sig = controller.levels.map((l) => l.short).join('|');
    if (gridEl.dataset.sig !== sig) {
      gridEl.dataset.sig = sig;
      gridEl.style.gridTemplateColumns = `repeat(${controller.levels.length}, minmax(0, 1fr))`;
      gridEl.innerHTML = controller.levels
        .map(
          (item, idx) =>
            `<button type="button" class="cr-effort-step" data-idx="${idx}"><span class="cr-effort-dot" style="background:${item.color}"></span><span>${item.short}</span></button>`
        )
        .join('');
    }

    updateEffortSliderVisual(pop, controller.levels, controller.currentIdx);
  }

  /**
   * 执行原生模型系列切换（自动匹配最接近思考等级）并刷新卡片显示
   */
  function commitModelFamilySelection(pop, targetFamilyName) {
    const box = pop.querySelector('[data-role="effort-box"]');
    const controller = box?._effortController;
    closeModelMenu(pop);
    if (!controller || !targetFamilyName) return;
    if (targetFamilyName === controller.family) return;

    const targetFamily = controller.families.find((item) => item.family === targetFamilyName);
    const pickedOption = pickBestOptionForFamily(targetFamily, controller.currentRank);
    if (!pickedOption) return;

    try {
      controller.setSelectedModel(pickedOption);
      lastPopoverFingerprint = '';
      setTimeout(() => {
        if (activeFooterEl) renderPopoverData(activeFooterEl, true);
        refreshAllFooterQuotaBadges();
      }, 90);
      setTimeout(() => {
        if (activeFooterEl) renderPopoverData(activeFooterEl, true);
        refreshAllFooterQuotaBadges();
      }, 240);
    } catch {
      // 忽略模型切换异常
    }
  }

  /**
   * 执行原生思考等级切换并刷新卡片显示
   */
  function commitThinkingEffortIndex(pop, targetIdx) {
    const box = pop.querySelector('[data-role="effort-box"]');
    const controller = box?._effortController;
    if (!controller || !controller.levels[targetIdx]) return;

    const picked = controller.levels[targetIdx];
    updateEffortSliderVisual(pop, controller.levels, targetIdx);

    if (targetIdx === controller.currentIdx) return;
    try {
      controller.setSelectedModel(picked.option);
      controller.currentIdx = targetIdx;
      lastPopoverFingerprint = '';
      setTimeout(() => {
        if (activeFooterEl) renderPopoverData(activeFooterEl, true);
      }, 90);
    } catch {
      // 忽略模型切换异常
    }
  }

  /**
   * 创建或获取全局唯一的悬浮详情卡片（原生 Antigravity 精密仪表卡风格）
   */
  function getOrCreatePopover() {
    let pop = document.getElementById(POPOVER_ID);
    if (pop) return pop;

    pop = document.createElement('div');
    pop.id = POPOVER_ID;
    pop.className = 'no-focus-agent-input';
    pop.innerHTML = `
      <div class="cr-pop-head">
        <div class="cr-pop-hero">
          <span class="cr-pop-pct" data-role="pct">0.0%</span>
          <span class="cr-pop-cap" data-role="summary">0 / 512k</span>
        </div>
        <div class="cr-pop-head-right">
          <div class="cr-step-picker" data-role="step-picker">
            <button type="button" class="cr-pop-steps-tag" data-role="val-steps" aria-haspopup="listbox" aria-expanded="false" title="点击选择历史某一步查看上下文快照">
              <span data-role="val-steps-text">0 轮 · 0 步</span>
              <svg class="cr-step-caret" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 4.5L6 7.5L9 4.5" />
              </svg>
            </button>
            <div class="cr-step-menu" data-role="step-menu" role="listbox" aria-label="选择历史步骤快照"></div>
          </div>
          <button type="button" class="cr-open-settings-btn" data-role="open-settings-btn" title="打开样式与监控设置页面" aria-label="打开 Context Ring 设置">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3.2"/>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
            </svg>
          </button>
        </div>
      </div>

      <div class="cr-gauge-track">
        <div class="cr-seg-cache" data-role="seg-cache" style="width:0%"></div>
        <div class="cr-seg-input" data-role="seg-input" style="width:0%"></div>
        <div class="cr-seg-output" data-role="seg-output" style="width:0%"></div>
        <span class="cr-gauge-mark" style="left:60%"></span>
        <span class="cr-gauge-mark" style="left:85%"></span>
      </div>

      <div class="cr-stat-grid">
        <div class="cr-stat-chip" data-role="chip-cache">
          <div class="cr-stat-label"><span class="cr-dot" style="background:#10b981"></span><span>缓存命中</span></div>
          <div class="cr-stat-val" data-role="val-cache">0%</div>
        </div>
        <div class="cr-stat-chip" data-role="chip-input">
          <div class="cr-stat-label"><span class="cr-dot" style="background:var(--primary, #2f75c3)"></span><span>新增输入</span></div>
          <div class="cr-stat-val" data-role="val-input">0</div>
        </div>
        <div class="cr-stat-chip" data-role="chip-output">
          <div class="cr-stat-label"><span class="cr-dot" style="background:#7c6af6"></span><span>累计输出</span></div>
          <div class="cr-stat-val" data-role="val-output">0</div>
        </div>
      </div>

      <div class="cr-step-replay-bar is-hidden" data-role="step-replay-bar">
        <span class="cr-step-replay-info" data-role="step-replay-info">回放中</span>
        <div class="cr-step-replay-actions">
          <button type="button" class="cr-step-nav-btn" data-role="step-prev-btn" title="跳到上一轮">‹</button>
          <button type="button" class="cr-step-nav-btn" data-role="step-next-btn" title="跳到下一轮">›</button>
          <button type="button" class="cr-step-nav-btn cr-step-fork-btn" data-role="step-fork-btn" title="从当前回放位置创建分支会话并接续聊天（保留原会话）">分支继续</button>
          <button type="button" class="cr-step-nav-btn" data-role="step-live-btn" title="恢复实时最新数据">最新</button>
        </div>
      </div>

      <div class="cr-speed-bar is-hidden" data-role="speed-bar">
        <span class="cr-speed-left">
          <span data-role="speed-tps">⚡ --</span>
          <span class="cr-speed-grade" data-role="speed-grade" style="display:none;">A</span>
        </span>
        <span class="cr-speed-meta" data-role="speed-meta">--</span>
      </div>

      <div class="cr-effort-box" data-role="effort-box">
        <div class="cr-effort-head">
          <span class="cr-effort-caption" data-role="effort-caption">思考深度</span>
          <div class="cr-model-picker" data-role="model-picker">
            <button type="button" class="cr-effort-model-btn" data-role="model-picker-btn" aria-haspopup="listbox" aria-expanded="false" title="点击切换模型系列">
              <span class="cr-quota-pair" data-role="current-model-quota"></span>
              <span class="cr-model-btn-label" data-role="effort-model">Model</span>
              <svg class="cr-model-caret" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 4.5L6 7.5L9 4.5" />
              </svg>
            </button>
            <div class="cr-model-menu" data-role="model-menu" role="listbox" aria-label="选择模型系列"></div>
          </div>
        </div>
        <div class="cr-effort-rail" data-role="effort-rail">
          <div class="cr-effort-energy" data-role="effort-energy"></div>
          <div class="cr-effort-pill" data-role="effort-pill"></div>
          <div class="cr-effort-grid" data-role="effort-grid"></div>
        </div>
      </div>

      <div class="cr-plan-bar" data-role="plan-bar">
        <div class="cr-plan-bar-left">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2.5" y="2" width="11" height="12" rx="2" />
            <path d="M5.5 5.5h5" />
            <path d="M5.5 8.5h5" />
            <path d="M5.5 11.2h3" />
          </svg>
          <span>Planning</span>
          <span class="cr-plan-bar-sub" data-role="plan-bar-sub">普通模式</span>
        </div>
        <button type="button" class="cr-plan-pop-btn" data-role="plan-toggle-btn" title="按会话独立开启或关闭 Planning 只读规划模式">开启</button>
      </div>

      <div class="cr-pop-foot">
        <div class="cr-limit-group" data-role="limit-group">
          ${LIMIT_OPTIONS.map((opt) => `<button type="button" class="cr-limit-btn" data-limit="${opt.value}">${opt.label}</button>`).join('')}
        </div>
        <button type="button" class="cr-compact-btn" data-role="compact-btn" title="点击直接执行 /compact 压缩当前会话上下文">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 3.5L8 6.5L11 3.5" />
            <path d="M5 12.5L8 9.5L11 12.5" />
            <path d="M2.5 8H13.5" />
          </svg>
          <span data-role="compact-label">/compact</span>
          <span class="cr-rehydrate-dot" data-role="rehydrate-dot" title="已开启压缩后防失忆"></span>
        </button>
      </div>
    `;

    pop.addEventListener('mouseenter', () => {
      if (hidePopoverTimer) {
        clearTimeout(hidePopoverTimer);
        hidePopoverTimer = null;
      }
    });

    pop.addEventListener('mouseleave', () => {
      hideQuotaTip();
      if (!popoverPinned) {
        schedulePopoverHide();
      }
    });

    // 悬停当前模型按钮或下拉列表任意一行模型名时秒出迷你额度气泡
    pop.addEventListener('mouseover', (e) => {
      const targetEl = e.target.closest?.('[data-quota-family]');
      if (!targetEl) return;
      // 展开模型菜单时悬停底部触发按钮不重复弹气泡，避免遮挡展开中的菜单
      if (targetEl.getAttribute('data-role') === 'model-picker-btn') {
        const menu = pop.querySelector('[data-role="model-menu"]');
        if (menu?.classList.contains('is-open')) return;
      }
      const familyName = targetEl.getAttribute('data-quota-family');
      if (familyName) showQuotaTip(targetEl, familyName);
    });
    pop.addEventListener('mouseout', (e) => {
      const targetEl = e.target.closest?.('[data-quota-family]');
      if (!targetEl) return;
      if (e.relatedTarget && targetEl.contains(e.relatedTarget)) return;
      hideQuotaTip();
    });

    // 点击卡片内部非模型/步骤选择器区域时，自动收起展开的下拉菜单
    pop.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('[data-role="model-picker"]')) {
        closeModelMenu(pop);
      }
      if (!e.target.closest('[data-role="step-picker"]')) {
        closeStepMenu(pop);
      }
    });

    // 右上角「轮 · 步」按钮：展开/收起历史步骤快照选择菜单
    pop.querySelector('[data-role="val-steps"]').addEventListener('click', (e) => {
      e.stopPropagation();
      hideQuotaTip();
      toggleStepMenu(pop, activeFooterEl || lastOpenedFooterEl);
    });

    // 历史步骤下拉列表点击选择（支持「按轮跳转 / 按步快照」切换 + 平滑滚动定位到对话）
    pop.querySelector('[data-role="step-menu"]').addEventListener('click', (e) => {
      e.stopPropagation();
      const tabBtn = e.target.closest('[data-step-tab]');
      if (tabBtn) {
        const nextMode = tabBtn.getAttribute('data-step-tab');
        if (nextMode === 'turns' || nextMode === 'steps') {
          stepMenuMode = nextMode;
          openStepMenu(pop, activeFooterEl || lastOpenedFooterEl);
        }
        return;
      }
      const opt = e.target.closest('.cr-step-option');
      if (!opt) return;
      const targetFooter = activeFooterEl || lastOpenedFooterEl;
      const rawStep = opt.getAttribute('data-step');
      if (rawStep === 'latest') {
        selectedStepNumber = null;
        selectedTurnNumber = null;
        scrollConversationToBottom(targetFooter);
      } else {
        const parsed = Number(rawStep);
        const turnNum = Number(opt.getAttribute('data-turn') || 0);
        const isTurnOpt = opt.getAttribute('data-turn-mode') === '1';
        if (isTurnOpt && turnNum > 0) {
          selectedTurnNumber = turnNum;
          selectedStepNumber = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
        } else {
          selectedTurnNumber = null;
          selectedStepNumber = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
        }
        const { conversationId, modelLabel } = extractComposerContext(targetFooter);
        const data =
          (conversationId ? usageCache.get(conversationId) : null) || createEmptyWidgetUsage(modelLabel);
        const stepsList = getUsageStepSnapshots(data);
        const stepObj =
          selectedStepNumber !== null
            ? stepsList.find((s) => Number(s.step) === selectedStepNumber) || null
            : null;
        const effectiveTurn = turnNum || Number(stepObj?.turn || 0);
        const totalTurns = Number(opt.getAttribute('data-total-turns') || data.turnCount || 0);
        const promptHint = opt.getAttribute('data-prompt') || stepObj?.promptSnippet || '';
        if (!isTurnOpt && stepMenuMode === 'steps' && stepObj) {
          scrollConversationToStep(stepObj, stepsList, totalTurns, targetFooter);
        } else {
          scrollConversationToTurn(effectiveTurn, promptHint, totalTurns, targetFooter);
        }
      }
      popoverPinned = true;
      closeStepMenu(pop);
      lastPopoverFingerprint = '';
      if (targetFooter) {
        renderPopoverData(targetFooter, true);
      }
    });

    // 快照回放条：上一步 / 下一步 / 回到最新
    pop.querySelector('[data-role="step-prev-btn"]').addEventListener('click', (e) => {
      e.stopPropagation();
      stepReplayByOffset(-1);
    });
    pop.querySelector('[data-role="step-next-btn"]').addEventListener('click', (e) => {
      e.stopPropagation();
      stepReplayByOffset(1);
    });
    pop.querySelector('[data-role="step-fork-btn"]').addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      if (btn.disabled) return;
      const targetFooter = activeFooterEl || lastOpenedFooterEl;
      btn.disabled = true;
      btn.classList.remove('is-err');
      btn.textContent = '分支中...';
      try {
        const res = await forkConversationFromReplay(targetFooter);
        if (res && res.ok) {
          btn.textContent = '✓ 已分支';
          setTimeout(() => {
            btn.textContent = '分支继续';
          }, 800);
        } else {
          btn.classList.add('is-err');
          btn.textContent = res?.message || '分支失败';
          setTimeout(() => {
            btn.classList.remove('is-err');
            btn.textContent = '分支继续';
          }, 1800);
        }
      } finally {
        btn.disabled = false;
      }
    });
    pop.querySelector('[data-role="step-live-btn"]').addEventListener('click', (e) => {
      e.stopPropagation();
      selectedStepNumber = null;
      selectedTurnNumber = null;
      lastPopoverFingerprint = '';
      const targetFooter = activeFooterEl || lastOpenedFooterEl;
      scrollConversationToBottom(targetFooter);
      if (targetFooter) {
        renderPopoverData(targetFooter, true);
      }
    });

    // 右上角设置按钮：关闭小卡片并打开专属样式设置页面
    pop.querySelector('[data-role="open-settings-btn"]').addEventListener('click', (e) => {
      e.stopPropagation();
      lastOpenedFooterEl = activeFooterEl || lastOpenedFooterEl;
      closePopoverNow();
      openSettingsPage();
    });

    // 模型系列切换按钮：展开/收起去重模型系列浮层
    pop.querySelector('[data-role="model-picker-btn"]').addEventListener('click', (e) => {
      e.stopPropagation();
      hideQuotaTip();
      toggleModelMenu(pop);
    });

    // 模型系列列表项点击与滚动处理
    const modelMenuEl = pop.querySelector('[data-role="model-menu"]');
    modelMenuEl.addEventListener('scroll', hideQuotaTip, { passive: true });
    modelMenuEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const optionBtn = e.target.closest('.cr-model-option');
      if (!optionBtn) return;
      const familyName = optionBtn.getAttribute('data-family');
      if (!familyName) return;
      commitModelFamilySelection(pop, familyName);
    });

    // 融合式磁吸思考深度滑轨：同时支持点击任意档位与水平滑动拖拽
    const effortRail = pop.querySelector('[data-role="effort-rail"]');
    let draggingEffort = false;
    let dragPickedIdx = 0;

    function calcIdxFromClientX(clientX) {
      const box = pop.querySelector('[data-role="effort-box"]');
      const ctrl = box?._effortController;
      if (!ctrl || ctrl.levels.length < 2) return 0;
      const rect = effortRail.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(0.9999, (clientX - rect.left) / Math.max(1, rect.width)));
      return Math.min(ctrl.levels.length - 1, Math.floor(ratio * ctrl.levels.length));
    }

    effortRail.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const box = pop.querySelector('[data-role="effort-box"]');
      const ctrl = box?._effortController;
      if (!ctrl || ctrl.levels.length < 2) return;
      draggingEffort = true;
      popoverPinned = true;
      effortRail.classList.add('is-dragging');
      effortRail.setPointerCapture?.(e.pointerId);
      dragPickedIdx = calcIdxFromClientX(e.clientX);
      updateEffortSliderVisual(pop, ctrl.levels, dragPickedIdx);
    });

    effortRail.addEventListener('pointermove', (e) => {
      if (!draggingEffort) return;
      const box = pop.querySelector('[data-role="effort-box"]');
      const ctrl = box?._effortController;
      if (!ctrl || ctrl.levels.length < 2) return;
      dragPickedIdx = calcIdxFromClientX(e.clientX);
      updateEffortSliderVisual(pop, ctrl.levels, dragPickedIdx);
    });

    function finishEffortDrag(e) {
      if (!draggingEffort) return;
      draggingEffort = false;
      effortRail.classList.remove('is-dragging');
      try {
        effortRail.releasePointerCapture?.(e.pointerId);
      } catch {}
      commitThinkingEffortIndex(pop, dragPickedIdx);
    }

    effortRail.addEventListener('pointerup', finishEffortDrag);
    effortRail.addEventListener('pointercancel', finishEffortDrag);

    // 切换 自动 / 256k / 512k / 1M 上限并按当前模型记忆持久化
    pop.querySelector('[data-role="limit-group"]').addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.target.closest('.cr-limit-btn');
      if (!btn) return;
      const nextLimit = Number(btn.getAttribute('data-limit'));
      if (!Number.isFinite(nextLimit) || nextLimit < 0) return;
      const targetFooter = activeFooterEl || lastOpenedFooterEl;
      const ctx = extractComposerContext(targetFooter);
      const cached = ctx.conversationId ? usageCache.get(ctx.conversationId) : null;
      const activeModel = ctx.modelLabel || cached?.modelName || '';
      if (activeModel && activeModel !== 'Model') {
        applySettingPatch({
          contextLimit: 0,
          setModelContextLimit: { modelName: activeModel, limit: nextLimit },
        });
      } else {
        applySettingPatch({ contextLimit: nextLimit });
      }
    });

    // 点击一键切换当前会话的 Planning 只读规划模式
    pop.querySelector('[data-role="plan-toggle-btn"]').addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      if (btn.disabled) return;
      btn.disabled = true;
      btn.textContent = '切换中...';
      try {
        await togglePlanningModeForFooter(activeFooterEl || lastOpenedFooterEl);
      } finally {
        btn.disabled = false;
        if (activeFooterEl) {
          renderPopoverData(activeFooterEl, true);
        }
      }
    });

    // 点击直接执行 /compact 压缩当前会话（不可用时自动降级复制）
    let compactResetTimer = null;
    pop.querySelector('[data-role="compact-btn"]').addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      const labelEl = btn.querySelector('[data-role="compact-label"]') || btn;
      if (btn.disabled) return;

      if (compactResetTimer) {
        clearTimeout(compactResetTimer);
        compactResetTimer = null;
      }

      btn.disabled = true;
      btn.classList.remove('is-done', 'is-warn');
      labelEl.textContent = '压缩中...';

      const targetFooter = activeFooterEl || lastOpenedFooterEl;
      const result = await executeCompactCommand(targetFooter);

      btn.disabled = false;
      labelEl.textContent = result.message || '/compact';
      if (result.ok) {
        selectedStepNumber = null;
        selectedTurnNumber = null;
        lastPopoverFingerprint = '';
        for (const delayMs of [900, 2200, 4200, 7000, 11000]) {
          setTimeout(() => {
            void syncAllComposerFooters(true);
          }, delayMs);
        }
        btn.classList.add('is-done');
        compactResetTimer = setTimeout(() => {
          btn.classList.remove('is-done', 'is-warn');
          labelEl.textContent = '/compact';
          closePopoverNow();
        }, 720);
      } else {
        if (result.warn) btn.classList.add('is-warn');
        compactResetTimer = setTimeout(() => {
          btn.classList.remove('is-done', 'is-warn');
          labelEl.textContent = '/compact';
        }, 1600);
      }
    });

    document.body.appendChild(pop);
    return pop;
  }

  /**
   * 获取会话可用于步级回放的完整步骤列表（兼容仅有 history 字段的旧缓存）
   */
  function getUsageStepSnapshots(usageData) {
    if (Array.isArray(usageData?.steps) && usageData.steps.length > 0) {
      return usageData.steps;
    }
    if (Array.isArray(usageData?.history) && usageData.history.length > 0) {
      return usageData.history;
    }
    return [];
  }

  /**
   * 格式化单步 Token 增减量（含暴涨 / 压缩下降高亮类别）
   */
  function formatStepDeltaInfo(deltaTokens) {
    const num = Number(deltaTokens || 0);
    if (!Number.isFinite(num) || num === 0) {
      return { text: '+0', cls: '' };
    }
    const absText = formatCompactTokens(Math.abs(num));
    if (num > 0) {
      return { text: `+${absText}`, cls: num >= 15000 ? 'is-spike' : '' };
    }
    return { text: `-${absText}`, cls: num <= -5000 ? 'is-drop' : '' };
  }

  /**
   * 收起历史步骤选择下拉菜单
   */
  function closeStepMenu(pop) {
    const targetPop = pop || document.getElementById(POPOVER_ID);
    if (!targetPop) return;
    const menu = targetPop.querySelector('[data-role="step-menu"]');
    const btn = targetPop.querySelector('[data-role="val-steps"]');
    if (menu) menu.classList.remove('is-open');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  /**
   * 对跳转定位到的消息节点施加短暂高亮脉冲，便于视觉聚焦
   */
  function flashJumpHighlight(el) {
    if (!el || !el.classList) return;
    el.classList.remove('cr-jump-highlight');
    void el.offsetWidth;
    el.classList.add('cr-jump-highlight');
    setTimeout(() => {
      try {
        el.classList.remove('cr-jump-highlight');
      } catch {}
    }, 1350);
  }

  /**
   * 查找当前对话的主滚动容器（严格对齐当前输入框所在列，排除侧边栏、右侧面板与本插件浮层）
   */
  function findActiveChatScrollContainer(footerEl) {
    const composerCard = footerEl?.closest?.('.surface-composer-card') || null;
    const cardRect = composerCard ? composerCard.getBoundingClientRect() : null;

    function isScrollableCandidate(el) {
      if (!el || !isElementVisible(el)) return false;
      if (el.closest?.(`#${POPOVER_ID}, #${SETTINGS_MODAL_ID}, .surface-composer-card`)) return false;
      if (el.scrollHeight <= el.clientHeight + 20 || el.clientHeight < 140 || el.clientWidth < 220) return false;
      const ov = typeof getComputedStyle === 'function' ? String(getComputedStyle(el)?.overflowY || '') : '';
      if (ov !== 'auto' && ov !== 'scroll' && ov !== 'overlay') return false;
      if (cardRect && cardRect.width > 0) {
        const r = el.getBoundingClientRect();
        const overlap = Math.min(r.right, cardRect.right) - Math.max(r.left, cardRect.left);
        if (overlap < Math.min(120, cardRect.width * 0.45)) return false;
        if (r.top > cardRect.bottom) return false;
      }
      return true;
    }

    let scope = composerCard?.parentElement || null;
    while (scope && scope !== document.documentElement) {
      if (isScrollableCandidate(scope)) return scope;
      const candidates = Array.from(scope.querySelectorAll?.('div, main, section') || []).filter(isScrollableCandidate);
      if (candidates.length > 0) {
        candidates.sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));
        return candidates[0];
      }
      scope = scope.parentElement;
    }

    const all = Array.from(document.body?.querySelectorAll?.('main, section, div') || []).filter(isScrollableCandidate);
    if (all.length === 0) return null;
    all.sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight));
    return all[0];
  }

  /**
   * 探测 Antigravity 画布左侧的原生圆点轮次导航条（相对当前聊天列定位，避免被侧边栏宽度干扰）
   */
  function findNativeLeftTurnDots(totalTurns, footerEl) {
    if (!document.body || !Number.isFinite(totalTurns) || totalTurns < 2) return null;
    const scrollEl = findActiveChatScrollContainer(footerEl);
    const scrollRect = scrollEl ? scrollEl.getBoundingClientRect() : null;
    const candidates = Array.from(document.body.querySelectorAll?.('div, nav, aside, ul') || []);
    for (const box of candidates) {
      if (!isElementVisible(box)) continue;
      if (box.closest?.(`#${POPOVER_ID}, #${SETTINGS_MODAL_ID}, .surface-composer-card`)) continue;
      const boxRect = box.getBoundingClientRect();
      if (boxRect.width > 64) continue;
      if (scrollRect && (boxRect.right < scrollRect.left - 80 || boxRect.left > scrollRect.left + 120)) continue;
      const clickables = Array.from(box.children || []).filter((child) => {
        if (!isElementVisible(child)) return false;
        const tag = String(child.tagName || '').toUpperCase();
        const role = child.getAttribute?.('role') || '';
        const r = child.getBoundingClientRect();
        return (tag === 'BUTTON' || role === 'button' || child.querySelector?.('button')) && r.width <= 32 && r.height <= 32;
      });
      if (clickables.length !== totalTurns) continue;
      let verticalOrdered = true;
      for (let i = 1; i < clickables.length; i++) {
        if (clickables[i].getBoundingClientRect().top <= clickables[i - 1].getBoundingClientRect().top) {
          verticalOrdered = false;
          break;
        }
      }
      if (verticalOrdered) {
        return clickables.map((el) => (String(el.tagName || '').toUpperCase() === 'BUTTON' ? el : el.querySelector?.('button') || el));
      }
    }
    return null;
  }

  /**
   * 在对话滚动容器内按文本摘要查找最贴合的消息节点并平滑居中高亮
   */
  function scrollToTextSnippetInChat(scrollEl, snippet) {
    if (!scrollEl) return false;
    const needle = String(snippet || '')
      .replace(/…+$/, '')
      .replace(/[`*_~#>]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 22);
    if (needle.length < 2) return false;

    const blocks = Array.from(scrollEl.querySelectorAll?.('div, p, article, section, li, span') || []);
    let bestMatch = null;
    let bestLen = Infinity;
    for (const el of blocks) {
      if (!isElementVisible(el)) continue;
      if (el.closest?.(`#${POPOVER_ID}, #${SETTINGS_MODAL_ID}, .surface-composer-card`)) continue;
      const txt = String(el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt || txt.length > 1800 || !txt.includes(needle)) continue;
      if (txt.length < bestLen) {
        bestLen = txt.length;
        bestMatch = el;
      }
    }
    if (!bestMatch) return false;

    const highlightTarget = bestMatch.closest?.('article, [data-turn], [data-message-id], p, div') || bestMatch;
    if (typeof highlightTarget.scrollIntoView === 'function') {
      highlightTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      const targetRect = highlightTarget.getBoundingClientRect();
      const containerRect = scrollEl.getBoundingClientRect();
      const nextTop = scrollEl.scrollTop + (targetRect.top - containerRect.top) - scrollEl.clientHeight * 0.35;
      scrollEl.scrollTo?.({ top: Math.max(0, Math.round(nextTop)), behavior: 'smooth' });
    }
    flashJumpHighlight(highlightTarget);
    return true;
  }

  /**
   * 平滑滚动对话画布定位到指定轮次（多级策略：原生左栏圆点 → 提问文本锚点 → 比例位置）
   */
  function scrollConversationToTurn(turnNumber, promptSnippet, totalTurns, footerEl) {
    const cleanTurn = Math.max(1, Number(turnNumber || 1));
    const cleanTotal = Math.max(cleanTurn, Number(totalTurns || 1));

    const nativeDots = findNativeLeftTurnDots(cleanTotal, footerEl);
    if (nativeDots && nativeDots[cleanTurn - 1]) {
      try {
        nativeDots[cleanTurn - 1].click();
        return true;
      } catch {}
    }

    const scrollEl = findActiveChatScrollContainer(footerEl);
    if (!scrollEl) return false;

    if (scrollToTextSnippetInChat(scrollEl, promptSnippet)) {
      return true;
    }

    const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    if (maxScroll > 0) {
      const ratio = cleanTotal <= 1 ? 0 : (cleanTurn - 1) / (cleanTotal - 1);
      scrollEl.scrollTo?.({ top: Math.round(maxScroll * ratio), behavior: 'smooth' });
      return true;
    }
    return false;
  }

  /**
   * 平滑滚动对话画布定位到指定步骤（回放条 < / > 与「按步」列表共用：正文锚点 → 步级比例滚动 → 轮次兜底）
   */
  function scrollConversationToStep(stepObj, stepsList, totalTurns, footerEl) {
    if (!stepObj) return false;
    const scrollEl = findActiveChatScrollContainer(footerEl);

    if (scrollEl && stepObj.responseSnippet && scrollToTextSnippetInChat(scrollEl, stepObj.responseSnippet)) {
      return true;
    }

    if (scrollEl && Array.isArray(stepsList) && stepsList.length > 1) {
      const idx = stepsList.findIndex((s) => Number(s.step) === Number(stepObj.step));
      const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
      if (idx >= 0 && maxScroll > 0) {
        const ratio = idx / (stepsList.length - 1);
        scrollEl.scrollTo?.({ top: Math.round(maxScroll * ratio), behavior: 'smooth' });
        return true;
      }
    }

    if (stepObj.turn) {
      return scrollConversationToTurn(stepObj.turn, stepObj.promptSnippet || '', totalTurns, footerEl);
    }
    return false;
  }

  /**
   * 恢复实时最新时平滑滚回对话底部
   */
  function scrollConversationToBottom(footerEl) {
    const scrollEl = findActiveChatScrollContainer(footerEl);
    if (scrollEl) {
      scrollEl.scrollTo?.({ top: scrollEl.scrollHeight, behavior: 'smooth' });
    }
  }

  /**
   * 将步级快照按轮次聚合为「轮次目录」（每轮展示提问摘要、步数区间与轮末上下文总量）
   */
  function buildTurnDirectoryFromSteps(stepsList) {
    const map = new Map();
    for (let i = 0; i < stepsList.length; i++) {
      const item = stepsList[i];
      const turnNum = Number(item.turn || 0);
      if (turnNum <= 0) continue;
      let entry = map.get(turnNum);
      if (!entry) {
        entry = {
          turn: turnNum,
          firstStep: Number(item.step || i + 1),
          lastStep: Number(item.step || i + 1),
          stepCount: 0,
          totalTokens: 0,
          promptSnippet: '',
          lastItem: item,
        };
        map.set(turnNum, entry);
      }
      entry.lastStep = Number(item.step || i + 1);
      entry.stepCount += 1;
      entry.totalTokens = Number(item.totalTokens || 0);
      if (item.promptSnippet && !entry.promptSnippet) {
        entry.promptSnippet = item.promptSnippet;
      }
      entry.lastItem = item;
    }
    return Array.from(map.values()).sort((a, b) => a.turn - b.turn);
  }

  /**
   * 获取会话完整轮次目录（优先使用服务端未截断的完整 turns 列表，旧缓存降级从 steps 聚合）
   */
  function getUsageTurnSnapshots(usageData, stepsList) {
    if (Array.isArray(usageData?.turns) && usageData.turns.length > 0) {
      return usageData.turns;
    }
    return buildTurnDirectoryFromSteps(stepsList || getUsageStepSnapshots(usageData));
  }

  /**
   * 统一解析当前选中的轮次或步骤快照（即使早期轮次超出 steps 窗口或为 /compact 轮也能精确回放与分支）
   */
  function resolveSelectedReplaySnapshot(stepsList, turnsList) {
    if (selectedTurnNumber !== null) {
      const turnIdx = turnsList.findIndex((t) => Number(t.turn) === Number(selectedTurnNumber));
      if (turnIdx >= 0) {
        const t = turnsList[turnIdx];
        const matchedStepIdx =
          Number(t.lastStep) > 0
            ? stepsList.findIndex((s) => Number(s.step) === Number(t.lastStep))
            : -1;
        const matchedStep = matchedStepIdx >= 0 ? stepsList[matchedStepIdx] : null;
        const snapshot = Object.assign({}, matchedStep || {}, {
          step: Number(t.lastStep || matchedStep?.step || t.turn),
          turn: Number(t.turn),
          stepIndex: Number.isInteger(t.stepIndex)
            ? t.stepIndex
            : Number.isInteger(matchedStep?.stepIndex)
              ? matchedStep.stepIndex
              : -1,
          totalTokens: Number(t.totalTokens ?? matchedStep?.totalTokens ?? 0),
          inputTokens: Number(t.inputTokens ?? matchedStep?.inputTokens ?? 0),
          cacheReadTokens: Number(t.cacheReadTokens ?? matchedStep?.cacheReadTokens ?? 0),
          outputTokens: Number(t.outputTokens ?? matchedStep?.outputTokens ?? 0),
          cumulativeOutputTokens: Number(
            t.cumulativeOutputTokens ?? matchedStep?.cumulativeOutputTokens ?? 0
          ),
          cacheHitRate:
            t.cacheHitRate !== undefined
              ? Number(t.cacheHitRate)
              : Number(matchedStep?.cacheHitRate ?? 0),
          deltaTokens:
            t.deltaTokens !== undefined ? Number(t.deltaTokens) : matchedStep?.deltaTokens,
          promptSnippet: t.promptSnippet || matchedStep?.promptSnippet || '',
          isCompact: Boolean(t.isCompact || matchedStep?.isCompact),
        });
        return {
          isReplaying: true,
          isTurnReplay: true,
          selectedObj: snapshot,
          selectedStepIdx: matchedStepIdx,
          activeTurnIdx: turnIdx,
        };
      }
      selectedTurnNumber = null;
    }

    if (selectedStepNumber !== null) {
      const stepIdx = stepsList.findIndex((s) => Number(s.step) === Number(selectedStepNumber));
      if (stepIdx >= 0) {
        const s = stepsList[stepIdx];
        const turnIdx = s.turn ? turnsList.findIndex((t) => Number(t.turn) === Number(s.turn)) : -1;
        return {
          isReplaying: true,
          isTurnReplay: stepMenuMode === 'turns' && turnIdx >= 0,
          selectedObj: s,
          selectedStepIdx: stepIdx,
          activeTurnIdx: turnIdx,
        };
      }
      selectedStepNumber = null;
    }

    return {
      isReplaying: false,
      isTurnReplay: false,
      selectedObj: null,
      selectedStepIdx: -1,
      activeTurnIdx: -1,
    };
  }

  /**
   * 展开历史步骤/轮次选择下拉菜单（支持按轮跳转定位与按步上下文快照回放）
   */
  function openStepMenu(pop, footerEl) {
    if (!pop) return;
    closeModelMenu(pop);
    const { conversationId, modelLabel } = extractComposerContext(footerEl);
    const data =
      (conversationId ? usageCache.get(conversationId) : null) || createEmptyWidgetUsage(modelLabel);
    const stepsList = getUsageStepSnapshots(data);
    const turnsList = getUsageTurnSnapshots(data, stepsList);
    if (stepsList.length === 0 && turnsList.length === 0) return;

    const menu = pop.querySelector('[data-role="step-menu"]');
    const btn = pop.querySelector('[data-role="val-steps"]');
    if (!menu || !btn) return;

    const resolvedLimit = resolveEffectiveLimitForUi(data, modelLabel);
    const limit = resolvedLimit.limit || 512000;
    const hasTurns = turnsList.length > 0;
    const effectiveMode = hasTurns ? stepMenuMode : 'steps';
    const totalTurns = Math.max(Number(data.turnCount || 0), turnsList.length);
    const latestStep = stepsList[stepsList.length - 1];
    const latestPct = limit > 0 ? ((Number(data.totalTokens || 0) / limit) * 100).toFixed(1) : '0.0';
    const replayState = resolveSelectedReplaySnapshot(stepsList, turnsList);
    const checkSvg =
      '<svg class="cr-model-option-check" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.2L5 8.7L9.5 3.6" /></svg>';

    const headRight = hasTurns
      ? `<div class="cr-step-menu-tabs"><button type="button" class="cr-step-tab-btn ${effectiveMode === 'turns' ? 'is-active' : ''}" data-step-tab="turns">按轮 (${turnsList.length})</button><button type="button" class="cr-step-tab-btn ${effectiveMode === 'steps' ? 'is-active' : ''}" data-step-tab="steps">按步 (${stepsList.length})</button></div>`
      : '<span>总计 / 增量</span>';

    const rows = [
      `<div class="cr-model-menu-head"><span>点击定位并回放</span>${headRight}</div>`,
      `<button type="button" class="cr-step-option ${!replayState.isReplaying ? 'is-active' : ''}" role="option" data-step="latest" title="滚回对话底部并恢复实时上下文统计">
        <span class="cr-step-opt-left">
          <span class="cr-step-live-dot" aria-hidden="true"></span>
          <span class="cr-step-opt-id">实时最新</span>
          <span class="cr-step-opt-prompt">第 ${Number(latestStep?.step || data.plannerStepCount || 0)} 步</span>
        </span>
        <span class="cr-step-opt-right">
          <span>${formatCompactTokens(data.totalTokens || 0)}</span>
          <span class="cr-step-delta">${latestPct}%</span>
          ${checkSvg}
        </span>
      </button>`,
    ];

    if (effectiveMode === 'turns') {
      for (let i = turnsList.length - 1; i >= 0; i--) {
        const turnEntry = turnsList[i];
        const turnTotal = Number(turnEntry.totalTokens || 0);
        const pctStr = limit > 0 ? ((turnTotal / limit) * 100).toFixed(1) : '0.0';
        const isSelected =
          replayState.isReplaying &&
          (selectedTurnNumber !== null
            ? Number(selectedTurnNumber) === Number(turnEntry.turn)
            : Number(turnEntry.firstStep) > 0 &&
              selectedStepNumber !== null &&
              selectedStepNumber >= Number(turnEntry.firstStep) &&
              selectedStepNumber <= Number(turnEntry.lastStep));
        const promptText = turnEntry.promptSnippet || `第 ${turnEntry.turn} 轮对话`;
        const rangeLabel = turnEntry.isCompact
          ? '已压缩'
          : Number(turnEntry.firstStep) <= 0
            ? `R${turnEntry.turn}`
            : turnEntry.firstStep === turnEntry.lastStep
              ? `#${turnEntry.firstStep}`
              : `#${turnEntry.firstStep}-${turnEntry.lastStep}`;
        const rangeCls = turnEntry.isCompact ? 'is-drop' : '';
        const tipText = `第 ${turnEntry.turn} 轮 (${rangeLabel}) · ${formatExactNumber(turnTotal)} (${pctStr}%) · ${promptText}`;

        rows.push(
          `<button type="button" class="cr-step-option ${isSelected ? 'is-active' : ''}" role="option" data-turn-mode="1" data-step="${Number(turnEntry.lastStep || 0)}" data-turn="${turnEntry.turn}" data-total-turns="${totalTurns}" data-prompt="${escapeHtml(turnEntry.promptSnippet || '')}" title="${escapeHtml(tipText)}">
            <span class="cr-step-opt-left">
              <span class="cr-step-opt-id">R${turnEntry.turn}</span>
              <span class="cr-step-opt-prompt">${escapeHtml(promptText)}</span>
            </span>
            <span class="cr-step-opt-right">
              <span>${formatCompactTokens(turnTotal)}</span>
              <span class="cr-step-delta ${rangeCls}">${escapeHtml(rangeLabel)}</span>
              ${checkSvg}
            </span>
          </button>`
        );
      }
    } else {
      for (let i = stepsList.length - 1; i >= 0; i--) {
        const item = stepsList[i];
        const stepNum = Number(item.step || i + 1);
        const turnNum = Number(item.turn || 0);
        const totalVal = Number(item.totalTokens || 0);
        const pctStr = limit > 0 ? ((totalVal / limit) * 100).toFixed(1) : '0.0';
        const prevTotal = i > 0 ? Number(stepsList[i - 1].totalTokens || 0) : 0;
        const deltaVal = item.deltaTokens !== undefined ? Number(item.deltaTokens) : i === 0 ? totalVal : totalVal - prevTotal;
        const deltaInfo = formatStepDeltaInfo(deltaVal);
        const isSelected = replayState.isReplaying && Number(replayState.selectedObj?.step) === stepNum && selectedTurnNumber === null;
        const labelPrefix = turnNum > 0 ? `R${turnNum} · #${stepNum}` : `#${stepNum}`;
        const promptHint = item.promptSnippet ? escapeHtml(item.promptSnippet) : '';
        const tipParts = [
          turnNum > 0 ? `第 ${turnNum} 轮 · 步 #${stepNum}` : `步 #${stepNum}`,
          `总计 ${formatExactNumber(totalVal)} (${pctStr}%)`,
          `增量 ${deltaInfo.text}`,
        ];
        if (item.cacheHitRate !== undefined) tipParts.push(`缓存命中 ${Number(item.cacheHitRate).toFixed(1)}%`);
        if (item.promptSnippet) tipParts.push(`提问: ${item.promptSnippet}`);

        rows.push(
          `<button type="button" class="cr-step-option ${isSelected ? 'is-active' : ''}" role="option" data-step="${stepNum}" data-turn="${turnNum || 1}" data-total-turns="${totalTurns || 1}" data-prompt="${escapeHtml(item.promptSnippet || '')}" title="${escapeHtml(tipParts.join(' · '))}">
            <span class="cr-step-opt-left">
              <span class="cr-step-opt-id">${escapeHtml(labelPrefix)}</span>
              ${promptHint ? `<span class="cr-step-opt-prompt">${promptHint}</span>` : ''}
            </span>
            <span class="cr-step-opt-right">
              <span>${formatCompactTokens(totalVal)}</span>
              <span class="cr-step-delta ${deltaInfo.cls}">${escapeHtml(deltaInfo.text)}</span>
              ${checkSvg}
            </span>
          </button>`
        );
      }
    }

    menu.innerHTML = rows.join('');
    popoverPinned = true;
    menu.classList.add('is-open');
    btn.setAttribute('aria-expanded', 'true');
    const activeOpt = menu.querySelector('.cr-step-option.is-active:not([data-step="latest"])');
    if (activeOpt && typeof activeOpt.scrollIntoView === 'function') {
      activeOpt.scrollIntoView({ block: 'nearest' });
    }
  }

  /**
   * 切换历史步骤选择菜单展开状态
   */
  function toggleStepMenu(pop, footerEl) {
    if (!pop) return;
    const menu = pop.querySelector('[data-role="step-menu"]');
    if (menu?.classList.contains('is-open')) {
      closeStepMenu(pop);
    } else {
      openStepMenu(pop, footerEl);
    }
  }

  /**
   * 在当前会话轮次目录中向前/向后整轮切换回放快照，并同步滚动定位对话页面（无轮次数据时降级按步）
   */
  function stepReplayByOffset(offset) {
    const targetFooter = activeFooterEl || lastOpenedFooterEl;
    if (!targetFooter) return;
    const { conversationId, modelLabel } = extractComposerContext(targetFooter);
    const data =
      (conversationId ? usageCache.get(conversationId) : null) || createEmptyWidgetUsage(modelLabel);
    const stepsList = getUsageStepSnapshots(data);
    const turnsList = getUsageTurnSnapshots(data, stepsList);
    if (stepsList.length === 0 && turnsList.length === 0) return;

    const replayState = resolveSelectedReplaySnapshot(stepsList, turnsList);
    if (turnsList.length > 0 && (stepMenuMode === 'turns' || selectedTurnNumber !== null)) {
      stepMenuMode = 'turns';
      const currentTurnIdx = replayState.isReplaying
        ? replayState.activeTurnIdx
        : turnsList.length - 1;
      if (currentTurnIdx < 0) {
        selectedStepNumber = null;
        selectedTurnNumber = null;
        scrollConversationToBottom(targetFooter);
      } else {
        const nextTurnIdx = currentTurnIdx + offset;
        if (nextTurnIdx >= turnsList.length) {
          selectedStepNumber = null;
          selectedTurnNumber = null;
          scrollConversationToBottom(targetFooter);
        } else {
          const clampedTurn = turnsList[Math.max(0, nextTurnIdx)];
          selectedTurnNumber = Number(clampedTurn.turn);
          selectedStepNumber = Number(clampedTurn.lastStep) > 0 ? Number(clampedTurn.lastStep) : null;
          const totalTurns = Math.max(Number(data.turnCount || 0), turnsList.length);
          scrollConversationToTurn(clampedTurn.turn, clampedTurn.promptSnippet || '', totalTurns, targetFooter);
        }
      }
      lastPopoverFingerprint = '';
      renderPopoverData(targetFooter, true);
      return;
    }

    const currentIdx = replayState.isReplaying
      ? replayState.selectedStepIdx
      : stepsList.length - 1;
    if (currentIdx < 0) {
      selectedStepNumber = null;
      selectedTurnNumber = null;
      scrollConversationToBottom(targetFooter);
    } else {
      const nextIdx = currentIdx + offset;
      if (nextIdx >= stepsList.length) {
        selectedStepNumber = null;
        selectedTurnNumber = null;
        scrollConversationToBottom(targetFooter);
      } else {
        const clamped = Math.max(0, nextIdx);
        const stepObj = stepsList[clamped];
        selectedTurnNumber = null;
        selectedStepNumber = Number(stepObj.step);
        const totalTurns = Math.max(Number(data.turnCount || 0), Number(stepObj.turn || 1));
        scrollConversationToStep(stepObj, stepsList, totalTurns, targetFooter);
      }
    }
    lastPopoverFingerprint = '';
    renderPopoverData(targetFooter, true);
  }

  /**
   * 精确计算从某一步/某一轮创建分支会话时的截断 stepIndex（完整保留该步自身的工具调用返回结果，避免拦腰截断）
   */
  async function resolveForkAtStepIndex(lsClient, conversationId, selectedStepObj, stepsList, mode = 'steps') {
    const rawStepIdx = Number(selectedStepObj?.stepIndex);
    if (!Number.isInteger(rawStepIdx) || rawStepIdx < 0) return -1;

    const selectedListIdx = Array.isArray(stepsList)
      ? stepsList.findIndex((s) => Number(s.step) === Number(selectedStepObj.step))
      : -1;
    const isLastTrackedStep =
      selectedListIdx >= 0 && selectedListIdx === stepsList.length - 1;

    if (lsClient && typeof lsClient.getCascadeTrajectory === 'function') {
      try {
        const trajRes = await lsClient.getCascadeTrajectory({ cascadeId: conversationId });
        const trajSteps = Array.isArray(trajRes?.trajectory?.steps) ? trajRes.trajectory.steps : [];
        if (trajSteps.length > 0) {
          const getIdx = (s, fallback) =>
            Number.isInteger(s?.metadata?.stepIndex)
              ? s.metadata.stepIndex
              : Number.isInteger(s?.stepIndex)
                ? s.stepIndex
                : fallback;
          const isUserStep = (s) =>
            s?.step?.case === 'userInput' || s?.type === 'USER_INPUT';
          const isPlannerOrUserStep = (s) =>
            isUserStep(s) || s?.step?.case === 'plannerResponse' || s?.type === 'PLANNER_RESPONSE';

          for (let i = 0; i < trajSteps.length; i++) {
            const s = trajSteps[i];
            const idx = getIdx(s, i);
            if (idx <= rawStepIdx) continue;
            if (mode === 'turns') {
              if (isUserStep(s)) return Math.max(0, idx - 1);
            } else if (isPlannerOrUserStep(s)) {
              return Math.max(0, idx - 1);
            }
          }
          return -1;
        }
      } catch {
        // 轨迹接口不可用时回退使用本地 stepsList 相邻步边界
      }
    }

    if (isLastTrackedStep) return -1;
    const nextStepObj = selectedListIdx >= 0 ? stepsList[selectedListIdx + 1] : null;
    if (nextStepObj && Number.isInteger(nextStepObj.stepIndex) && nextStepObj.stepIndex > rawStepIdx) {
      return Math.max(0, nextStepObj.stepIndex - 1);
    }
    return rawStepIdx;
  }

  /**
   * 从当前回放位置调用原生 forkConversation 创建新分支会话并自动跳转过去
   */
  let replayForkSubmitting = false;
  async function forkConversationFromReplay(footerEl) {
    if (replayForkSubmitting) return { ok: false, message: '分支中...' };
    const targetFooter = footerEl || activeFooterEl || lastOpenedFooterEl;
    if (!targetFooter) return { ok: false, message: '未找到会话' };

    const { conversationId, modelLabel } = extractComposerContext(targetFooter);
    if (!conversationId) return { ok: false, message: '暂无会话' };

    const data = usageCache.get(conversationId) || createEmptyWidgetUsage(modelLabel);
    const stepsList = getUsageStepSnapshots(data);
    const turnsList = getUsageTurnSnapshots(data, stepsList);
    const replayState = resolveSelectedReplaySnapshot(stepsList, turnsList);
    const selectedStepObj = replayState.selectedObj;
    if (!selectedStepObj) return { ok: false, message: '请先选一步' };

    replayForkSubmitting = true;
    try {
      const { lsClient, router } = getConversationForkTools(targetFooter);
      const forkAtStepIndex = await resolveForkAtStepIndex(
        lsClient,
        conversationId,
        selectedStepObj,
        stepsList,
        replayState.isTurnReplay ? 'turns' : stepMenuMode
      );

      let newCid = '';
      if (lsClient && typeof lsClient.forkConversation === 'function') {
        let resp = null;
        try {
          resp = await lsClient.forkConversation({
            sourceCascadeId: conversationId,
            forkAtStepIndex,
            targetForkWorkspace: 1,
          });
        } catch (err) {
          const msg = String(err?.message || err || '');
          if (
            /invoked subagents/i.test(msg) &&
            typeof lsClient.startCascade === 'function'
          ) {
            const sqId =
              typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                ? crypto.randomUUID()
                : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
            let started = false;
            try {
              await lsClient.startCascade({
                cascadeId: sqId,
                trajectoryType: 22,
                source: 1,
                baseTrajectoryIdentifier: { identifier: { case: 'cascadeId', value: conversationId } },
              });
              started = true;
              resp = await lsClient.forkConversation({
                sourceCascadeId: sqId,
                forkAtStepIndex,
                targetForkWorkspace: 1,
              });
            } finally {
              if (started && typeof lsClient.deleteCascadeTrajectory === 'function') {
                try {
                  await lsClient.deleteCascadeTrajectory(sqId);
                } catch {}
              }
            }
          } else {
            throw err;
          }
        }
        newCid = String(resp?.newCascadeId || '').trim();
      } else if (typeof globalThis.__agyNativeAdapter?.fork === 'function') {
        const adapterRes = await globalThis.__agyNativeAdapter.fork(conversationId, forkAtStepIndex, {
          exact: true,
          autoRename: true,
        });
        newCid = String(adapterRes?.conversationId || '').trim();
      } else {
        return { ok: false, message: '不支持分支' };
      }

      if (!newCid) {
        return { ok: false, message: '未返回新会话' };
      }

      selectedStepNumber = null;
      selectedTurnNumber = null;
      closePopoverNow();

      if (router && typeof router.navigate === 'function') {
        await router.navigate({ to: `/c/${newCid}` });
      } else if (typeof history !== 'undefined' && typeof history.pushState === 'function') {
        history.pushState(null, '', `/c/${newCid}`);
        window.dispatchEvent(new Event('popstate'));
      }

      setTimeout(() => {
        void syncAllComposerFooters(true);
      }, 180);

      return { ok: true, conversationId: newCid, forkAtStepIndex };
    } catch {
      return { ok: false, message: '分支失败' };
    } finally {
      replayForkSubmitting = false;
    }
  }

  /**
   * 填充并定位悬浮详情卡片
   */
  function renderPopoverData(footerEl, forceRender) {
    const pop = getOrCreatePopover();
    pop.classList.toggle('is-dark', isDarkTheme());

    const { conversationId, modelLabel } = extractComposerContext(footerEl);
    if (conversationId !== selectedStepCid) {
      selectedStepCid = conversationId;
      selectedStepNumber = null;
      selectedTurnNumber = null;
      closeStepMenu(pop);
    }

    const data =
      (conversationId ? usageCache.get(conversationId) : null) || createEmptyWidgetUsage(modelLabel);
    const stepsList = getUsageStepSnapshots(data);
    const turnsList = getUsageTurnSnapshots(data, stepsList);
    const replayState = resolveSelectedReplaySnapshot(stepsList, turnsList);
    const selectedIdx = replayState.selectedStepIdx;
    const selectedStepObj = replayState.selectedObj;

    const resolvedLimit = resolveEffectiveLimitForUi(data, modelLabel);
    const limit = resolvedLimit.limit;
    const isReplaying = replayState.isReplaying;
    const total = Number(isReplaying ? selectedStepObj.totalTokens : data.totalTokens || 0);
    const cacheRead = Number(isReplaying ? selectedStepObj.cacheReadTokens : data.cacheReadTokens || 0);
    const freshInput = Number(isReplaying ? selectedStepObj.inputTokens : data.inputTokens || 0);
    const outTokens = Number(isReplaying ? selectedStepObj.outputTokens : data.outputTokens || 0);
    const cumOut = Number(
      isReplaying
        ? selectedStepObj.cumulativeOutputTokens || selectedStepObj.outputTokens
        : data.cumulativeOutputTokens || 0
    );
    const stepPromptDenom = cacheRead + freshInput;
    const hitRate = isReplaying
      ? selectedStepObj.cacheHitRate !== undefined
        ? Number(selectedStepObj.cacheHitRate)
        : stepPromptDenom > 0
          ? Math.round((cacheRead / stepPromptDenom) * 1000) / 10
          : 0
      : Number(data.cacheHitRate || 0);
    const pct = limit > 0 ? (total / limit) * 100 : 0;
    const colors = resolveThemeColors(pct);
    const sp = isReplaying ? null : data.speed || null;

    const activeTurnIdx = replayState.activeTurnIdx;
    const isTurnReplay = replayState.isTurnReplay;
    const totalTurnsCount = Math.max(Number(data.turnCount || 0), turnsList.length);

    const fingerprint = [
      conversationId,
      selectedTurnNumber !== null ? `T${selectedTurnNumber}` : selectedStepNumber === null ? 'live' : selectedStepNumber,
      stepMenuMode,
      stepsList.length,
      turnsList.length,
      total,
      cacheRead,
      freshInput,
      outTokens,
      cumOut,
      hitRate,
      Number(data.turnCount || 0),
      Number(data.plannerStepCount || 0),
      data.isCompacted ? 1 : 0,
      limit,
      resolvedLimit.auto ? 1 : 0,
      resolvedLimit.source,
      currentSettings.palette,
      modelLabel || data.modelName,
      quotaCacheVersion,
      rehydrateStatus.enabled ? 1 : 0,
      isPlanningActiveForCid(conversationId) ? 1 : 0,
      planningStatus.pendingNewSession ? 1 : 0,
      Number(planningStatus.activeCount || 0),
      planningStatus.error || '',
      sp ? `${sp.displayTps || ''}:${sp.ttftSec || ''}:${sp.grade || ''}:${sp.thinkingTokens || 0}:${sp.responseTokens || 0}` : '',
      isDarkTheme() ? 1 : 0,
    ].join('|');

    if (forceRender || fingerprint !== lastPopoverFingerprint) {
      lastPopoverFingerprint = fingerprint;

      const pctEl = pop.querySelector('[data-role="pct"]');
      pctEl.textContent = `${pct.toFixed(1)}%`;
      pctEl.style.color = colors.main;

      const summaryEl = pop.querySelector('[data-role="summary"]');
      summaryEl.textContent = isTurnReplay
        ? `${formatCompactTokens(total)} / ${formatCompactTokens(limit)} · 第 ${selectedStepObj.turn} 轮`
        : isReplaying
          ? `${formatCompactTokens(total)} / ${formatCompactTokens(limit)} · 步 #${selectedStepObj.step}`
          : data.isCompacted
            ? `${formatCompactTokens(total)} / ${formatCompactTokens(limit)} · 已压缩`
            : `${formatCompactTokens(total)} / ${formatCompactTokens(limit)} · ${resolvedLimit.source}`;
      summaryEl.title = isTurnReplay
        ? `历史快照 第 ${selectedStepObj.turn} 轮（步 #${selectedStepObj.step}）：${formatExactNumber(total)} / ${formatExactNumber(limit)} tokens`
        : isReplaying
          ? `历史快照 步 #${selectedStepObj.step}：${formatExactNumber(total)} / ${formatExactNumber(limit)} tokens`
          : data.isCompacted
            ? `已完成 /compact 上下文压缩，预计占用：${formatExactNumber(total)} / ${formatExactNumber(limit)} tokens`
            : resolvedLimit.auto
              ? `自动识别上下文上限：${formatExactNumber(limit)} tokens`
              : `当前模型自定义/手动上限：${formatExactNumber(limit)} tokens`;

      const denom = Math.max(limit, total, 1);
      const cachePct = Math.min(100, (cacheRead / denom) * 100);
      const inputPct = Math.min(100, (freshInput / denom) * 100);
      const outPct = Math.min(100, (outTokens / denom) * 100);

      const segCache = pop.querySelector('[data-role="seg-cache"]');
      const segInput = pop.querySelector('[data-role="seg-input"]');
      const segOut = pop.querySelector('[data-role="seg-output"]');
      segCache.style.width = `${cachePct.toFixed(2)}%`;
      segCache.style.display = cachePct > 0.1 ? '' : 'none';
      segInput.style.width = `${inputPct.toFixed(2)}%`;
      segInput.style.display = inputPct > 0.1 ? '' : 'none';
      segOut.style.width = `${outPct.toFixed(2)}%`;
      segOut.style.display = outPct > 0.1 ? '' : 'none';

      pop.querySelector('[data-role="val-cache"]').textContent = `${hitRate.toFixed(1)}%`;
      pop.querySelector('[data-role="chip-cache"]').title = `缓存命中: ${formatExactNumber(cacheRead)} tokens (${hitRate.toFixed(1)}%)`;

      pop.querySelector('[data-role="val-input"]').textContent = formatCompactTokens(freshInput);
      pop.querySelector('[data-role="chip-input"]').title = isReplaying
        ? `该步新增输入: ${formatExactNumber(freshInput)} tokens`
        : `本轮新增输入: ${formatExactNumber(freshInput)} tokens`;

      pop.querySelector('[data-role="val-output"]').textContent = formatCompactTokens(cumOut || outTokens);
      pop.querySelector('[data-role="chip-output"]').title = isReplaying
        ? `该步输出 ${formatExactNumber(outTokens)} / 截至该步累计输出 ${formatExactNumber(cumOut)}`
        : `本轮输出 ${formatExactNumber(outTokens)} / 累计输出 ${formatExactNumber(cumOut)}`;

      const stepsBtn = pop.querySelector('[data-role="val-steps"]');
      const stepsTextEl = pop.querySelector('[data-role="val-steps-text"]') || stepsBtn;
      if (stepsTextEl) {
        stepsTextEl.textContent = isTurnReplay
          ? `第 ${selectedStepObj.turn} / ${totalTurnsCount} 轮`
          : isReplaying
            ? `步 #${selectedStepObj.step} / ${Number(data.plannerStepCount || stepsList.length)}`
            : `${Number(data.turnCount || 0)} 轮 · ${Number(data.plannerStepCount || 0)} 步`;
      }
      if (stepsBtn) {
        const noHistory = stepsList.length === 0 && turnsList.length === 0;
        stepsBtn.disabled = noHistory;
        stepsBtn.classList.toggle('is-replaying', isReplaying);
        stepsBtn.title = noHistory
          ? '当前暂无步骤记录'
          : isTurnReplay
            ? `正在查看 第 ${selectedStepObj.turn} 轮快照，点击可切换其他轮次或回到最新`
            : isReplaying
              ? `正在查看 步 #${selectedStepObj.step} 快照，点击可切换其他步骤或回到最新`
              : `点击选择历史某一轮查看上下文快照并跳转定位（共 ${turnsList.length || stepsList.length} 项可选）`;
      }

      // 历史轮次/步骤快照回放条
      const replayBar = pop.querySelector('[data-role="step-replay-bar"]');
      if (replayBar) {
        if (isReplaying) {
          replayBar.classList.remove('is-hidden');
          const prevTurnTotal =
            activeTurnIdx > 0 ? Number(turnsList[activeTurnIdx - 1].totalTokens || 0) : 0;
          const prevStepTotal =
            selectedIdx > 0 ? Number(stepsList[selectedIdx - 1].totalTokens || 0) : 0;
          const deltaVal = isTurnReplay
            ? activeTurnIdx === 0
              ? total
              : total - prevTurnTotal
            : selectedStepObj.deltaTokens !== undefined
              ? Number(selectedStepObj.deltaTokens)
              : selectedIdx === 0
                ? total
                : total - prevStepTotal;
          const deltaInfo = formatStepDeltaInfo(deltaVal);
          const turnPrefix = selectedStepObj.turn ? `R${selectedStepObj.turn} · ` : '';
          const replayInfoEl = pop.querySelector('[data-role="step-replay-info"]');
          if (replayInfoEl) {
            const labelHtml = isTurnReplay
              ? `<span>回放 第 ${selectedStepObj.turn} 轮</span>`
              : `<span>回放 ${escapeHtml(turnPrefix)}步 #${selectedStepObj.step}</span>`;
            replayInfoEl.innerHTML = `${labelHtml}<span class="cr-step-delta ${deltaInfo.cls}">${escapeHtml(deltaInfo.text)}</span>`;
            replayInfoEl.title = selectedStepObj.promptSnippet
              ? `第 ${selectedStepObj.turn || 1} 轮提问：${selectedStepObj.promptSnippet}`
              : `正在查看 第 ${selectedStepObj.turn || 1} 轮（步 #${selectedStepObj.step}）上下文快照`;
          }
          const prevBtn = pop.querySelector('[data-role="step-prev-btn"]');
          const nextBtn = pop.querySelector('[data-role="step-next-btn"]');
          const forkBtn = pop.querySelector('[data-role="step-fork-btn"]');
          if (prevBtn) prevBtn.disabled = turnsList.length > 0 ? activeTurnIdx <= 0 : selectedIdx <= 0;
          if (nextBtn) nextBtn.disabled = false;
          if (forkBtn) {
            forkBtn.disabled = !conversationId;
            const turnHint = selectedStepObj.turn ? `第 ${selectedStepObj.turn} 轮` : `步 #${selectedStepObj.step}`;
            forkBtn.title = `从${turnHint}分支出新会话并接续聊天`;
          }
        } else {
          replayBar.classList.add('is-hidden');
        }
      }

      // 实时生成速度体检条
      const speedBar = pop.querySelector('[data-role="speed-bar"]');
      if (speedBar) {
        if (sp && (sp.displayTps || sp.ttftSec !== null || sp.outputTokens > 0)) {
          speedBar.classList.remove('is-hidden');
          const tpsEl = pop.querySelector('[data-role="speed-tps"]');
          const gradeEl = pop.querySelector('[data-role="speed-grade"]');
          const metaEl = pop.querySelector('[data-role="speed-meta"]');

          tpsEl.textContent = sp.displayTps
            ? `⚡ ${sp.displayTps.toFixed(1)} tok/s`
            : sp.phase === 'warming'
              ? '⚡ 预热中'
              : `⚡ 输出 ${formatCompactTokens(sp.outputTokens)}`;

          if (sp.grade) {
            gradeEl.style.display = 'inline-flex';
            gradeEl.className = `cr-speed-grade is-${sp.grade}`;
            gradeEl.textContent = sp.grade;
          } else {
            gradeEl.style.display = 'none';
          }

          const metaParts = [];
          if (sp.ttftSec !== null && sp.ttftSec !== undefined) {
            metaParts.push(`TTFT ${sp.ttftSec.toFixed(1)}s`);
          }
          if (sp.thinkingTokens > 0 || sp.responseTokens > 0) {
            metaParts.push(`思 ${formatCompactTokens(sp.thinkingTokens)} · 文 ${formatCompactTokens(sp.responseTokens)}`);
          }
          metaEl.textContent = metaParts.join(' · ') || '--';

          const tipLines = [];
          if (sp.streamingTps) tipLines.push(`流式速度: ${sp.streamingTps} tok/s`);
          if (sp.tps) tipLines.push(`端到端速度: ${sp.tps} tok/s`);
          if (sp.ttftSec !== null && sp.ttftSec !== undefined) tipLines.push(`首字延迟 TTFT: ${sp.ttftSec}s`);
          if (sp.durationSec !== null && sp.durationSec !== undefined) tipLines.push(`总耗时: ${sp.durationSec}s`);
          if (sp.thinkingTokens > 0 || sp.responseTokens > 0) {
            tipLines.push(`输出拆分: 思考 ${formatExactNumber(sp.thinkingTokens)} / 正文 ${formatExactNumber(sp.responseTokens)}`);
          }
          if (sp.score !== null && sp.score !== undefined) {
            tipLines.push(`响应体验分: ${sp.score} (${sp.grade || ''}${sp.gradeLabel ? ' · ' + sp.gradeLabel : ''})`);
          }
          speedBar.title = tipLines.join('\n');
        } else {
          speedBar.classList.add('is-hidden');
        }
      }

      for (const btn of pop.querySelectorAll('.cr-limit-btn')) {
        const val = Number(btn.getAttribute('data-limit'));
        btn.classList.toggle('is-active', resolvedLimit.auto ? val === 0 : val === limit);
      }

      const compactBtn = pop.querySelector('[data-role="compact-btn"]');
      const rhDot = pop.querySelector('[data-role="rehydrate-dot"]');
      if (rhDot) rhDot.classList.toggle('is-on', Boolean(rehydrateStatus.enabled));
      if (compactBtn) {
        compactBtn.title = rehydrateStatus.enabled
          ? '点击直接执行 /compact 压缩当前会话（已开启防失忆自动恢复）'
          : '点击直接执行 /compact 压缩当前会话上下文';
      }

      const planBar = pop.querySelector('[data-role="plan-bar"]');
      const planSub = pop.querySelector('[data-role="plan-bar-sub"]');
      const planBtn = pop.querySelector('[data-role="plan-toggle-btn"]');
      const planOn = isPlanningActiveForCid(conversationId);
      const planPending = !conversationId && planOn;
      if (planBar) planBar.classList.toggle('is-on', planOn);
      if (planSub) {
        if (planningStatus.error) {
          planSub.textContent = '配置异常';
        } else if (planPending) {
          planSub.textContent = '新会话预挂起';
        } else if (planOn) {
          planSub.textContent = '只读护栏生效';
        } else {
          planSub.textContent = '普通模式';
        }
      }
      if (planBtn) {
        planBtn.classList.toggle('is-on', planOn);
        planBtn.textContent = planOn ? '已开启 · 切回' : '开启规划';
        planBtn.title = planningStatus.error
          ? `Planning 护栏异常：${planningStatus.error}`
          : planOn
            ? '当前会话已启用只读护栏（允许生成计划文档），点击切回普通执行模式'
            : '仅为当前会话开启 Planning 只读规划模式，不影响其他会话';
      }

      renderThinkingEffortControl(pop, footerEl);
    }

    // 紧贴触发按钮上方居中对齐，并做视口边界防溢出裁剪（兼容顶部/自由悬浮态）
    const hostEl =
      document.getElementById(getWidgetFloatId('context')) ||
      footerEl?.querySelector(`.${HOST_CLASS}`);
    if (hostEl) {
      const rect = hostEl.getBoundingClientRect();
      const popWidth = 306;
      const popHeight = pop.offsetHeight || 296;
      let left = rect.left + rect.width / 2 - popWidth / 2;
      left = Math.max(10, Math.min(window.innerWidth - popWidth - 10, left));
      let top = rect.top - popHeight - 8;
      if (top < 10) {
        top = rect.bottom + 8;
      }
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    }
  }

  /**
   * 检查独立样式设置页面当前是否处于打开状态
   */
  function isSettingsModalOpen() {
    const modal = document.getElementById(SETTINGS_MODAL_ID);
    return Boolean(modal && modal.classList.contains('is-open'));
  }

  function formatUsd(val) {
    const n = Number(val || 0);
    if (n <= 0) return '$0.00';
    if (n < 0.01) return '<$0.01';
    return '$' + n.toFixed(n >= 100 ? 1 : 2);
  }

  /**
   * 拉取指定周期的历史用量与费用报告并渲染到设置页「历史用量与费用」页签
   */
  async function loadHistoryReportIntoModal(period = historyPeriod) {
    historyPeriod = period || '30d';
    historyLoading = true;
    renderHistoryTabContent();
    const resp = await callHostRpc('history.get', { period: historyPeriod });
    historyLoading = false;
    if (resp && resp.ok && resp.report) {
      historyReport = resp.report;
    }
    if (isSettingsModalOpen()) {
      renderHistoryTabContent();
    }
  }

  function renderHistoryTabContent() {
    const modal = document.getElementById(SETTINGS_MODAL_ID);
    if (!modal) return;

    for (const b of modal.querySelectorAll('[data-role="hist-period-row"] [data-period]')) {
      b.classList.toggle('is-active', b.getAttribute('data-period') === historyPeriod);
    }

    const report = historyReport;
    if (!report) {
      modal.querySelector('[data-role="hist-total"]').textContent = historyLoading ? '加载中...' : '--';
      return;
    }

    const sum = report.summary || {};
    modal.querySelector('[data-role="hist-total"]').textContent = formatCompactTokens(sum.totalTokens || 0);
    modal.querySelector('[data-role="hist-total-sub"]').textContent =
      `新输入 ${formatCompactTokens(sum.inputTokens || 0)} · 输出 ${formatCompactTokens(sum.outputTokens || 0)}`;
    modal.querySelector('[data-role="hist-cost"]').textContent = formatUsd(sum.estimatedCostUsd || 0);
    modal.querySelector('[data-role="hist-saved"]').textContent = `缓存已省 ${formatUsd(sum.cacheSavedUsd || 0)}`;
    modal.querySelector('[data-role="hist-cache"]').textContent = `${Number(sum.cacheHitRate || 0).toFixed(1)}%`;
    modal.querySelector('[data-role="hist-cache-sub"]').textContent =
      `缓存读取 ${formatCompactTokens(sum.cacheReadTokens || 0)}`;
    modal.querySelector('[data-role="hist-sessions"]').textContent =
      `${sum.sessionCount || 0} / ${sum.callCount || 0}`;
    modal.querySelector('[data-role="hist-channels"]').textContent =
      `桌面 ${sum.desktopCalls || 0} · CLI ${sum.cliCalls || 0}`;

    const hm = report.heatmap || {};
    const days = Array.isArray(hm.days) ? hm.days : [];
    modal.querySelector('[data-role="hist-hm-meta"]').textContent =
      `活跃 ${hm.activeDays || 0} 天 · 峰值 ${formatCompactTokens(hm.maxDayTokens || 0)}`;

    let hmHtml = '';
    for (let w = 0; w < 12; w++) {
      let col = '<div class="cr-hm-week">';
      for (let d = 0; d < 7; d++) {
        const item = days[w * 7 + d];
        if (!item) {
          col += '<div class="cr-hm-cell"></div>';
        } else {
          const lvl = item.level > 0 ? ` l${item.level}` : '';
          const tip = `${item.date} · ${formatCompactTokens(item.totalTokens)} tokens · ${item.calls} 次 · ${formatUsd(item.costUsd)}`;
          col += `<div class="cr-hm-cell${lvl}" title="${escapeHtml(tip)}"></div>`;
        }
      }
      col += '</div>';
      hmHtml += col;
    }
    modal.querySelector('[data-role="hist-hm-grid"]').innerHTML = hmHtml;

    const models = Array.isArray(report.models) ? report.models : [];
    modal.querySelector('[data-role="hist-models"]').innerHTML = models.length
      ? models
          .map(
            (m) => `
          <div class="cr-hist-model-row">
            <div class="cr-hist-model-top">
              <span class="cr-hist-model-name">${escapeHtml(m.displayName)}</span>
              <span class="cr-hist-model-val">${formatCompactTokens(m.totalTokens)} · 命中 ${m.cacheHitRate}% · ${
                m.priced ? formatUsd(m.estimatedCostUsd) : '未定价'
              }</span>
            </div>
            <div class="cr-hist-model-bar">
              <div class="cr-hist-model-fill" style="width:${Math.max(2, Math.min(100, m.sharePct || 0))}%"></div>
            </div>
          </div>`
          )
          .join('')
      : '<div style="opacity:0.65;font-size:12px;">该周期暂无记录的会话 Token 消耗</div>';
  }

  /**
   * 创建或获取独立样式与监控设置页面视图（双页签：外观与设置 / 历史用量与费用）
   */
  function getOrCreateSettingsModal() {
    let modal = document.getElementById(SETTINGS_MODAL_ID);
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = SETTINGS_MODAL_ID;
    modal.className = 'no-focus-agent-input';
    modal.innerHTML = `
      <div class="cr-page-shell" role="dialog" aria-modal="true" aria-label="Context Ring 样式与用量看板">
        <div class="cr-page-topbar">
          <div class="cr-page-title-wrap">
            <span class="cr-page-title">Context Ring</span>
            <span class="cr-page-badge">v${WIDGET_VERSION}</span>
          </div>
          <div class="cr-page-tabs" data-role="page-tabs">
            <button type="button" class="cr-page-tab is-active" data-tab="appearance">外观与设置</button>
            <button type="button" class="cr-page-tab" data-tab="history">历史用量与费用</button>
            <button type="button" class="cr-page-tab" data-tab="market">A股与黄金</button>
          </div>
          <button type="button" class="cr-page-close-btn" data-role="close-settings-btn">← 返回会话</button>
        </div>

        <div class="cr-tab-pane is-active" data-pane="appearance">
          <div class="cr-page-sec">
            <div class="cr-page-sec-head">
              <span class="cr-page-sec-title">选择外观形状（点击即时同步到输入框）</span>
              <div class="cr-preview-ctrl">
                <span data-role="preview-pct-label">实时水位</span>
                <input type="range" min="0" max="100" step="1" data-role="preview-range" />
                <button type="button" class="cr-page-pill" data-role="preview-reset-btn" style="padding:2px 8px;font-size:10.5px;">实时</button>
              </div>
            </div>
            <div class="cr-shape-grid" data-role="shape-grid">
              ${STYLE_OPTIONS.map(
                (opt) => `
                <button type="button" class="cr-shape-card" data-style="${opt.id}">
                  <div class="cr-shape-preview" data-preview-style="${opt.id}"></div>
                  <div class="cr-shape-name">${opt.label}</div>
                  <div class="cr-shape-desc">${opt.desc}</div>
                </button>`
              ).join('')}
            </div>
          </div>

          <div class="cr-page-sec">
            <div class="cr-page-sec-head">
              <span class="cr-page-sec-title">思考中定制动画（在对话「正在思考 / steps」栏播放，不影响底栏容量图标）</span>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="cr-think-live-pill" data-role="modal-think-live-pill"></span>
                <button type="button" class="cr-page-pill" data-role="modal-think-preview-btn">▶ 试播效果</button>
              </div>
            </div>
            <div class="cr-think-grid" data-role="think-anim-grid">
              ${THINKING_ANIM_OPTIONS.map(
                (opt) => `
                <button type="button" class="cr-shape-card" data-think-anim="${opt.id}">
                  <div class="cr-shape-preview" data-preview-think="${opt.id}"></div>
                  <div class="cr-shape-name">${opt.label}</div>
                  <div class="cr-shape-desc">${opt.desc}</div>
                </button>`
              ).join('')}
            </div>
            <div class="cr-think-custom-row" data-role="think-custom-row">
              <span style="font-size:11.5px;font-weight:600;">自定义内容：</span>
              <input type="text" class="cr-mkt-search-input" data-role="think-custom-text" placeholder="表情/文字如 🏀 或 ⛹️" style="width:120px;height:28px;" />
              <div class="cr-pill-row" data-role="think-motion-row">
                ${THINKING_MOTION_OPTIONS.map(
                  (m) => `<button type="button" class="cr-page-pill" data-think-motion="${m.id}" style="padding:3px 9px;font-size:11px;">${m.label}</button>`
                ).join('')}
              </div>
              <input type="text" class="cr-mkt-search-input" data-role="think-custom-media" placeholder="或粘贴 GIF/图片 URL（留空用文字）" style="flex:1;min-width:170px;height:28px;" />
              <label class="cr-page-pill" style="padding:4px 9px;font-size:11px;cursor:pointer;">
                上传 GIF/图
                <input type="file" accept="image/*" data-role="think-upload-input" style="display:none;" />
              </label>
              <button type="button" class="cr-page-pill" data-role="think-clear-media" style="padding:4px 9px;font-size:11px;">清除图片</button>
            </div>
          </div>

          <div class="cr-page-sec">
            <div class="cr-page-sec-head" style="margin-bottom:6px;flex-wrap:wrap;gap:6px;">
              <span class="cr-page-sec-title">桌面宠物 4 态表情包（上方同一人物 GIF · 下方显示运行中任务）</span>
              <div class="cr-pill-row" data-role="pet-preset-row">
                <button type="button" class="cr-page-pill" data-pet-preset="siamese">🐱 暹罗猫 (4态GIF)</button>
                <button type="button" class="cr-page-pill" data-pet-preset="tieshankao">🕺 铁山靠</button>
              </div>
            </div>
            <div class="cr-pet-mood-grid" data-role="pet-mood-grid">
              ${PET_MOOD_OPTIONS.map(
                (m) => `
                <div class="cr-pet-mood-card" data-pet-mood-card="${m.id}">
                  <div class="cr-pet-mood-thumb" data-pet-mood-thumb="${m.id}"></div>
                  <div class="cr-shape-name" style="font-size:11.5px;">${m.label}</div>
                  <div class="cr-shape-desc" style="font-size:10px;">${m.desc}</div>
                  <div class="cr-pet-mood-actions">
                    <label class="cr-page-pill" style="padding:2px 7px;font-size:10.5px;cursor:pointer;">
                      上传GIF
                      <input type="file" accept="image/gif,image/png,image/jpeg,image/webp" data-pet-mood-upload="${m.id}" style="display:none;" />
                    </label>
                    <button type="button" class="cr-page-pill" data-pet-mood-preview="${m.id}" style="padding:2px 7px;font-size:10.5px;">试看</button>
                    <button type="button" class="cr-page-pill" data-pet-mood-reset="${m.id}" style="padding:2px 7px;font-size:10.5px;display:none;">默认</button>
                  </div>
                </div>`
              ).join('')}
            </div>
          </div>

          <div class="cr-page-sec">
            <div class="cr-page-sec-head" style="margin-bottom:6px;">
              <span class="cr-page-sec-title">模型上下文上限与显示偏好</span>
              <span style="font-size:11.5px;opacity:0.7;" data-role="modal-model-tag">--</span>
            </div>

            <div class="cr-pref-row">
              <span class="cr-pref-label">当前模型窗口上限</span>
              <div class="cr-pill-row" data-role="modal-limit-row">
                ${LIMIT_OPTIONS.map((opt) => `<button type="button" class="cr-page-pill" data-limit="${opt.value}">${opt.label}</button>`).join('')}
              </div>
            </div>
            <div class="cr-custom-limits" data-role="modal-custom-limits"></div>

            <div class="cr-pref-row">
              <span class="cr-pref-label">输入框底栏外置与动效</span>
              <div class="cr-pill-row">
                <button type="button" class="cr-page-pill" data-role="modal-toggle-footer-quota">底栏额度 W/H</button>
                <button type="button" class="cr-page-pill" data-role="modal-toggle-footer-speed">底栏测速 tok/s</button>
                <button type="button" class="cr-page-pill" data-role="modal-toggle-footer-planning">底栏 Planning</button>
                <button type="button" class="cr-page-pill" data-role="modal-toggle-footer-market">A股/黄金胶囊</button>
                <button type="button" class="cr-page-pill" data-role="modal-toggle-pet">小宠物互动</button>
                <button type="button" class="cr-page-pill" data-role="modal-toggle-eggs">长思考勋章</button>
                <button type="button" class="cr-page-pill" data-role="modal-toggle-desktop-bar" title="在 Windows 桌面最顶层显示透明铁山靠人物与状态悬浮条（可拖出客户端窗口外）">桌面人物宠物条</button>
                <button type="button" class="cr-page-pill" data-role="modal-toggle-pct">显示百分比</button>
                <button type="button" class="cr-page-pill" data-role="modal-toggle-anim">动态效果</button>
                <button type="button" class="cr-page-pill" data-role="modal-toggle-place">输入框靠右</button>
              </div>
            </div>

            <div class="cr-pref-row">
              <div style="flex:1;min-width:220px;">
                <div class="cr-pref-label" data-role="modal-layout-heading">组件位置与固定开关（当前已锁定位置防误拖，可在右侧画布拖放或点解锁）</div>
                <div class="cr-pill-row" data-role="modal-widget-select-row" style="margin-top:6px;">
                  ${WIDGET_LAYOUT_META.map(
                    (m) => `<button type="button" class="cr-page-pill" data-layout-widget="${m.key}"><span style="display:inline-block;width:6px;height:6px;border-radius:99px;background:${m.color}"></span>${m.label}</button>`
                  ).join('')}
                </div>
                <div class="cr-pill-row" data-role="modal-mkt-place-row" style="margin-top:6px;">
                  <button type="button" class="cr-page-pill" data-role="modal-toggle-lock-pos">🔒 位置已固定</button>
                  <button type="button" class="cr-page-pill" data-mkt-place="footer">放回底栏</button>
                  <button type="button" class="cr-page-pill" data-mkt-place="top-center">顶部居中</button>
                  <button type="button" class="cr-page-pill" data-mkt-place="top-left">顶部靠左</button>
                  <button type="button" class="cr-page-pill" data-mkt-place="top-right">顶部靠右</button>
                  <button type="button" class="cr-page-pill" data-role="modal-reset-layouts">重置全部</button>
                </div>
                <div class="cr-rehydrate-desc" data-role="modal-mkt-pos-label" style="margin-top:6px;">当前位置：顶部居中</div>
              </div>
              <div class="cr-mkt-drag-stage" data-role="modal-mkt-drag-stage" title="直接按住画布中的任意组件圆球拖动即可自由调整窗口位置（拖入底部条即放回底栏）">
                <div class="cr-mkt-drag-stage-top">顶部标题栏</div>
                <div class="cr-mkt-drag-stage-foot" data-role="modal-drag-foot-zone">底部输入框底栏</div>
                ${WIDGET_LAYOUT_META.map(
                  (m) => `<div class="cr-mkt-drag-handle" data-drag-widget="${m.key}" style="background:${m.color}">${m.short}</div>`
                ).join('')}
              </div>
            </div>

            <div class="cr-pref-row">
              <div style="flex:1;min-width:200px;">
                <div class="cr-pref-label">Planning 只读规划模式（按会话独立 · Hook 护栏）</div>
                <div class="cr-rehydrate-desc">复用原生 <code>/plan</code> 规范并挂载 <code>PreToolUse</code> 只读护栏：开启后禁止修改工作区代码（放行 Artifact 规划文档），切回即放行并在空闲时自动卸载 Hook。</div>
                <div class="cr-rehydrate-alert" data-role="modal-planning-alert" style="display:none;"></div>
              </div>
              <button type="button" class="cr-page-pill" data-role="modal-planning-btn">未开启 · 本会话启用</button>
            </div>

            <div class="cr-pref-row">
              <div style="flex:1;min-width:200px;">
                <div class="cr-pref-label">压缩后防失忆（Post-Compact Rehydration）</div>
                <div class="cr-rehydrate-desc">纯 Node.js 零依赖 <code>PreInvocation</code> Hook：执行 <code>/compact</code> 压缩后自动恢复用户需求时间线、近期摘要与工作区活跃文件。</div>
                <div class="cr-rehydrate-alert" data-role="modal-rehydrate-alert" style="display:none;"></div>
              </div>
              <button type="button" class="cr-page-pill" data-role="modal-rehydrate-btn">未开启 · 启用</button>
            </div>
          </div>

          <div class="cr-page-sec" style="margin-bottom:0;">
            <div class="cr-page-sec-head" style="margin-bottom:6px;">
              <span class="cr-page-sec-title">当前会话近 30 步上下文趋势（绿=缓存 / 蓝=新增输入）</span>
              <span style="font-size:11.5px;opacity:0.7;" data-role="modal-session-meta">--</span>
            </div>
            <div class="cr-trend-bars" data-role="modal-trend-bars"></div>
          </div>
        </div>

        <div class="cr-tab-pane" data-pane="history">
          <div class="cr-page-sec">
            <div class="cr-page-sec-head">
              <span class="cr-page-sec-title">多周期 Token 消耗与预估 API 费用</span>
              <div class="cr-pill-row" data-role="hist-period-row">
                <button type="button" class="cr-page-pill" data-period="today">今日</button>
                <button type="button" class="cr-page-pill" data-period="7d">近 7 天</button>
                <button type="button" class="cr-page-pill is-active" data-period="30d">近 30 天</button>
                <button type="button" class="cr-page-pill" data-period="all">全部</button>
                <button type="button" class="cr-page-pill" data-role="hist-refresh-btn">刷新</button>
              </div>
            </div>
            <div class="cr-hist-kpi-grid">
              <div class="cr-hist-kpi">
                <div class="cr-hist-kpi-label">总 Token 消耗</div>
                <div class="cr-hist-kpi-val" data-role="hist-total">--</div>
                <div class="cr-hist-kpi-sub" data-role="hist-total-sub">--</div>
              </div>
              <div class="cr-hist-kpi">
                <div class="cr-hist-kpi-label">预估 API 费用</div>
                <div class="cr-hist-kpi-val" data-role="hist-cost">--</div>
                <div class="cr-hist-kpi-sub" data-role="hist-saved">缓存已省 --</div>
              </div>
              <div class="cr-hist-kpi">
                <div class="cr-hist-kpi-label">全局缓存命中率</div>
                <div class="cr-hist-kpi-val" data-role="hist-cache">--</div>
                <div class="cr-hist-kpi-sub" data-role="hist-cache-sub">--</div>
              </div>
              <div class="cr-hist-kpi">
                <div class="cr-hist-kpi-label">会话 / 调用</div>
                <div class="cr-hist-kpi-val" data-role="hist-sessions">--</div>
                <div class="cr-hist-kpi-sub" data-role="hist-channels">--</div>
              </div>
            </div>
            <div class="cr-hist-disclaimer">基于本地会话日志与公开 Developer API 参考费率估算，不代表实际订阅扣费。</div>
          </div>

          <div class="cr-page-sec">
            <div class="cr-page-sec-head" style="margin-bottom:8px;">
              <span class="cr-page-sec-title">近 12 周活跃热力图</span>
              <span style="font-size:11.5px;opacity:0.72;" data-role="hist-hm-meta">--</span>
            </div>
            <div class="cr-hm-grid" data-role="hist-hm-grid"></div>
            <div class="cr-hm-foot">
              <span>悬停任意方块可查看当日消耗与估算费用</span>
              <span>低 ▫️ 🟩 深绿 高</span>
            </div>
          </div>

          <div class="cr-page-sec" style="margin-bottom:0;">
            <div class="cr-page-sec-head" style="margin-bottom:8px;">
              <span class="cr-page-sec-title">模型消耗与参考费用排行</span>
            </div>
            <div class="cr-hist-models" data-role="hist-models">
              <div style="opacity:0.65;font-size:12px;">切换到本页签即可自动加载</div>
            </div>
          </div>
        </div>

        <div class="cr-tab-pane" data-pane="market">
          <div class="cr-mkt-alert-banner" data-role="mkt-alert-banner"></div>

          <div class="cr-page-sec">
            <div class="cr-mkt-toolbar">
              <div class="cr-mkt-search-wrap">
                <input type="text" class="cr-mkt-search-input" data-role="mkt-search-input" placeholder="搜索 A股代码 / 名称 / 拼音（如 600519、茅台）..." />
                <div class="cr-mkt-search-drop" data-role="mkt-search-results"></div>
              </div>
              <div class="cr-pill-row">
                <button type="button" class="cr-page-pill" data-role="mkt-alert-btn">异动: ±3%</button>
                <button type="button" class="cr-page-pill" data-role="mkt-notify-btn">桌面通知: 关</button>
                <button type="button" class="cr-page-pill" data-role="mkt-scheme-btn">红涨绿跌</button>
                <button type="button" class="cr-page-pill" data-role="mkt-refresh-btn">刷新</button>
              </div>
            </div>

            <div class="cr-page-sec-head" style="margin-bottom:6px;">
              <span class="cr-page-sec-title" style="font-size:12px;">沪深核心指数</span>
              <span style="font-size:11px;opacity:0.68;" data-role="mkt-updated-at">--</span>
            </div>
            <div class="cr-mkt-grid-4" data-role="mkt-indices"></div>

            <div class="cr-page-sec-head" style="margin:10px 0 6px;">
              <span class="cr-page-sec-title" style="font-size:12px;">黄金走势（国内现货/期货 + 国际金）</span>
            </div>
            <div class="cr-mkt-grid-4" data-role="mkt-gold"></div>

            <div class="cr-page-sec-head" style="margin:10px 0 6px;">
              <span class="cr-page-sec-title" style="font-size:12px;">我的自选股（点击查看详情 · 📌 置顶到底栏）</span>
            </div>
            <div class="cr-mkt-watch-list" data-role="mkt-watchlist"></div>
          </div>

          <div class="cr-page-sec" style="margin-bottom:0;" data-role="mkt-detail-card">
            <div class="cr-mkt-detail-head">
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong style="font-size:15px;" data-role="mkt-det-name">--</strong>
                  <span style="font-size:11px;opacity:0.7;" data-role="mkt-det-code">--</span>
                </div>
                <div style="display:flex;align-items:baseline;gap:10px;margin-top:4px;">
                  <span class="cr-mkt-big-price" data-role="mkt-det-price">--</span>
                  <span style="font-family:ui-monospace,monospace;font-size:12.5px;font-weight:700;" data-role="mkt-det-chg">--</span>
                </div>
              </div>
              <div class="cr-pill-row">
                <button type="button" class="cr-page-pill" data-role="mkt-det-watch-btn">+ 加入自选</button>
                <button type="button" class="cr-page-pill" data-role="mkt-det-pin-btn">📌 置顶底栏</button>
                <div class="cr-pill-row" data-role="mkt-range-row">
                  <button type="button" class="cr-page-pill is-active" data-range="1d">分时</button>
                  <button type="button" class="cr-page-pill" data-range="5d">5日</button>
                  <button type="button" class="cr-page-pill" data-range="101">日K</button>
                  <button type="button" class="cr-page-pill" data-range="102">周K</button>
                </div>
              </div>
            </div>

            <div class="cr-mkt-chart-box">
              <div class="cr-mkt-hover-tip" data-role="mkt-hover-tip">悬停走势图查看精确价位与均线</div>
              <div data-role="mkt-chart-wrap"></div>
            </div>

            <div class="cr-mkt-detail-body">
              <div class="cr-mkt-metrics" data-role="mkt-det-metrics"></div>
              <div class="cr-mkt-book" data-role="mkt-det-book"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    // 点击遮罩或返回按钮关闭设置页
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        closeSettingsPage();
      }
    });
    modal.querySelector('[data-role="close-settings-btn"]').addEventListener('click', () => {
      closeSettingsPage();
    });

    // 双页签切换
    modal.querySelector('[data-role="page-tabs"]').addEventListener('click', (e) => {
      const tabBtn = e.target.closest('[data-tab]');
      if (!tabBtn) return;
      activeSettingsTab = tabBtn.getAttribute('data-tab') || 'appearance';
      for (const b of modal.querySelectorAll('[data-role="page-tabs"] [data-tab]')) {
        b.classList.toggle('is-active', b.getAttribute('data-tab') === activeSettingsTab);
      }
      for (const pane of modal.querySelectorAll('.cr-tab-pane')) {
        pane.classList.toggle('is-active', pane.getAttribute('data-pane') === activeSettingsTab);
      }
      if (activeSettingsTab === 'history') {
        void loadHistoryReportIntoModal(historyPeriod);
      } else if (activeSettingsTab === 'market') {
        void ensureMarketSnapshotFresh(false);
        void loadMarketDetailIntoModal(marketSelectedSecid, marketSelectedRange);
      }
    });

    // 历史用量周期切换与刷新
    modal.querySelector('[data-role="hist-period-row"]').addEventListener('click', (e) => {
      const refreshBtn = e.target.closest('[data-role="hist-refresh-btn"]');
      if (refreshBtn) {
        void loadHistoryReportIntoModal(historyPeriod);
        return;
      }
      const periodBtn = e.target.closest('[data-period]');
      if (!periodBtn) return;
      void loadHistoryReportIntoModal(periodBtn.getAttribute('data-period') || '30d');
    });

    // 选择 3 种精选形状
    modal.querySelector('[data-role="shape-grid"]').addEventListener('click', (e) => {
      const card = e.target.closest('.cr-shape-card');
      if (!card) return;
      const nextStyle = card.getAttribute('data-style');
      if (nextStyle) applySettingPatch({ styleMode: nextStyle });
    });

    // 思考中动画选择、试播与自定义上传
    modal.querySelector('[data-role="modal-think-preview-btn"]').addEventListener('click', () => {
      thinkingPreviewActive = !thinkingPreviewActive;
      syncAllComposerFooters(false);
      renderSettingsPageContent();
    });
    modal.querySelector('[data-role="think-anim-grid"]').addEventListener('click', (e) => {
      const card = e.target.closest('[data-think-anim]');
      if (!card) return;
      const anim = card.getAttribute('data-think-anim');
      if (anim) applySettingPatch({ thinkingAnimation: anim });
    });
    modal.querySelector('[data-role="think-motion-row"]').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-think-motion]');
      if (!btn) return;
      const motion = btn.getAttribute('data-think-motion');
      if (motion) applySettingPatch({ thinkingAnimation: 'custom', thinkingCustomMotion: motion });
    });
    modal.querySelector('[data-role="think-custom-text"]').addEventListener('input', (e) => {
      const val = String(e.target.value || '').trim().slice(0, 24) || '🏀';
      applySettingPatch({ thinkingAnimation: 'custom', thinkingCustomText: val });
    });
    modal.querySelector('[data-role="think-custom-media"]').addEventListener('change', (e) => {
      const val = sanitizeCustomMediaSrc(e.target.value);
      applySettingPatch({ thinkingAnimation: 'custom', thinkingCustomMedia: val });
    });
    modal.querySelector('[data-role="think-upload-input"]').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 1500 * 1024) {
        alert('图片大小请控制在 1.5MB 以内（推荐使用 GIF / WebP / PNG）');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const res = sanitizeCustomMediaSrc(reader.result);
        if (res) {
          applySettingPatch({ thinkingAnimation: 'custom', thinkingCustomMedia: res });
        }
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });
    modal.querySelector('[data-role="think-clear-media"]').addEventListener('click', () => {
      applySettingPatch({ thinkingCustomMedia: '' });
    });

    const petPresetRowEl = modal.querySelector('[data-role="pet-preset-row"]');
    if (petPresetRowEl) {
      petPresetRowEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-pet-preset]');
        if (!btn) return;
        const preset = btn.getAttribute('data-pet-preset') || 'siamese';
        applySettingPatch({ petPreset: preset, showDesktopBar: true });
      });
    }

    // 桌面宠物 4 态表情包上传 / 试看 / 重置
    const petMoodGridEl = modal.querySelector('[data-role="pet-mood-grid"]');
    if (petMoodGridEl) {
      petMoodGridEl.addEventListener('change', (e) => {
        const input = e.target.closest('[data-pet-mood-upload]');
        if (!input) return;
        const moodId = input.getAttribute('data-pet-mood-upload');
        const file = input.files?.[0];
        if (!file || !moodId) return;
        if (file.size > 1500 * 1024) {
          alert('GIF/图片大小请控制在 1.5MB 以内');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const res = sanitizeCustomMediaSrc(reader.result);
          if (res) {
            const nextExpr = Object.assign({}, currentSettings.petExpressions || {}, { [moodId]: res });
            applySettingPatch({ petExpressions: nextExpr, showDesktopBar: true });
          }
        };
        reader.readAsDataURL(file);
        input.value = '';
      });
      petMoodGridEl.addEventListener('click', (e) => {
        const prevBtn = e.target.closest('[data-pet-mood-preview]');
        if (prevBtn) {
          const moodId = prevBtn.getAttribute('data-pet-mood-preview') || 'success';
          if (currentSettings.showDesktopBar !== true) {
            applySettingPatch({ showDesktopBar: true });
          }
          void callHostRpc('desktopBar.preview', { mood: moodId });
          return;
        }
        const rstBtn = e.target.closest('[data-pet-mood-reset]');
        if (rstBtn) {
          const moodId = rstBtn.getAttribute('data-pet-mood-reset');
          if (moodId) {
            const nextExpr = Object.assign({}, currentSettings.petExpressions || {}, { [moodId]: '' });
            applySettingPatch({ petExpressions: nextExpr });
          }
        }
      });
    }

    // 预览水位滑块（经 rAF 合帧限频，避免拖动高频重建 SVG）
    modal.querySelector('[data-role="preview-range"]').addEventListener('input', (e) => {
      settingsPreviewPct = Number(e.target.value);
      if (previewRafId) return;
      previewRafId = requestAnimationFrame(() => {
        previewRafId = 0;
        renderSettingsPageContent();
      });
    });
    modal.querySelector('[data-role="preview-reset-btn"]').addEventListener('click', () => {
      settingsPreviewPct = null;
      renderSettingsPageContent();
    });

    // 上限切换（按当前模型记忆或全局回退）
    modal.querySelector('[data-role="modal-limit-row"]').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-limit]');
      if (!btn) return;
      const nextLimit = Number(btn.getAttribute('data-limit'));
      const allFooters = Array.from(document.body.getElementsByClassName('agy-composer-footer'));
      const footerRef =
        (activeFooterEl && isElementVisible(activeFooterEl) ? activeFooterEl : null) ||
        (lastOpenedFooterEl && isElementVisible(lastOpenedFooterEl) ? lastOpenedFooterEl : null) ||
        allFooters.find((el) => isElementVisible(el)) ||
        allFooters[0] ||
        null;
      const ctx = extractComposerContext(footerRef);
      const cached = ctx.conversationId ? usageCache.get(ctx.conversationId) : null;
      const activeModel = ctx.modelLabel || cached?.modelName || '';
      if (activeModel && activeModel !== 'Model') {
        applySettingPatch({
          contextLimit: 0,
          setModelContextLimit: { modelName: activeModel, limit: nextLimit },
        });
      } else {
        applySettingPatch({ contextLimit: nextLimit });
      }
    });

    // 清除单模型自定义上限
    modal.querySelector('[data-role="modal-custom-limits"]').addEventListener('click', (e) => {
      const clearBtn = e.target.closest('[data-clear-model]');
      if (!clearBtn) return;
      applySettingPatch({
        setModelContextLimit: { modelKey: clearBtn.getAttribute('data-clear-model'), limit: 0 },
      });
    });

    // 压缩后防失忆一键启停
    modal.querySelector('[data-role="modal-rehydrate-btn"]').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const nextEnabled = !rehydrateStatus.enabled;
      btn.disabled = true;
      btn.textContent = nextEnabled ? '启用中...' : '关闭中...';
      try {
        const resp = await callHostRpc('rehydrate.set', { enabled: nextEnabled });
        if (resp && resp.rehydrate) {
          rehydrateStatus = Object.assign({}, rehydrateStatus, resp.rehydrate);
        }
      } finally {
        btn.disabled = false;
        lastPopoverFingerprint = '';
        renderSettingsPageContent();
      }
    });

    // 当前会话 Planning 只读规划模式一键启停
    modal.querySelector('[data-role="modal-planning-btn"]').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (btn.disabled) return;
      const allFooters = Array.from(document.body.getElementsByClassName('agy-composer-footer'));
      const footerRef =
        (activeFooterEl && isElementVisible(activeFooterEl) ? activeFooterEl : null) ||
        (lastOpenedFooterEl && isElementVisible(lastOpenedFooterEl) ? lastOpenedFooterEl : null) ||
        allFooters.find((el) => isElementVisible(el)) ||
        allFooters[0] ||
        null;
      btn.disabled = true;
      btn.textContent = '切换中...';
      try {
        await togglePlanningModeForFooter(footerRef);
      } finally {
        btn.disabled = false;
        renderSettingsPageContent();
      }
    });

    // 显示开关与位置切换
    modal.querySelector('[data-role="modal-toggle-footer-quota"]').addEventListener('click', () => {
      applySettingPatch({ showFooterQuota: currentSettings.showFooterQuota === false });
    });
    modal.querySelector('[data-role="modal-toggle-footer-speed"]').addEventListener('click', () => {
      applySettingPatch({ showFooterSpeed: currentSettings.showFooterSpeed === false });
    });
    modal.querySelector('[data-role="modal-toggle-footer-planning"]').addEventListener('click', () => {
      applySettingPatch({ showFooterPlanning: currentSettings.showFooterPlanning === false });
    });
    modal.querySelector('[data-role="modal-toggle-footer-market"]').addEventListener('click', () => {
      applySettingPatch({ showFooterMarket: currentSettings.showFooterMarket === false });
    });
    modal.querySelector('[data-role="modal-toggle-pet"]').addEventListener('click', () => {
      applySettingPatch({ enablePetCompanion: currentSettings.enablePetCompanion === false });
    });
    modal.querySelector('[data-role="modal-toggle-eggs"]').addEventListener('click', () => {
      applySettingPatch({ enableTelemetryEggs: currentSettings.enableTelemetryEggs === false });
    });
    modal.querySelector('[data-role="modal-toggle-desktop-bar"]').addEventListener('click', () => {
      applySettingPatch({ showDesktopBar: !(currentSettings.showDesktopBar === true) });
    });
    modal.querySelector('[data-role="modal-toggle-pct"]').addEventListener('click', () => {
      applySettingPatch({ showPercentText: !currentSettings.showPercentText });
    });
    modal.querySelector('[data-role="modal-toggle-anim"]').addEventListener('click', () => {
      applySettingPatch({ animateEffects: !currentSettings.animateEffects });
    });
    modal.querySelector('[data-role="modal-toggle-place"]').addEventListener('click', () => {
      applySettingPatch({ placement: currentSettings.placement === 'left' ? 'right' : 'left' });
    });

    // 全部 5 个组件的布局选择与画布自由拖拽
    modal.querySelector('[data-role="modal-widget-select-row"]').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-layout-widget]');
      if (!btn) return;
      selectedLayoutWidget = btn.getAttribute('data-layout-widget') || 'market';
      renderSettingsPageContent();
    });

    modal.querySelector('[data-role="modal-mkt-place-row"]').addEventListener('click', (e) => {
      const lockBtn = e.target.closest('[data-role="modal-toggle-lock-pos"]');
      if (lockBtn) {
        applySettingPatch({ lockWidgetPositions: !(currentSettings.lockWidgetPositions !== false) });
        return;
      }
      const resetBtn = e.target.closest('[data-role="modal-reset-layouts"]');
      if (resetBtn) {
        applySettingPatch({
          widgetLayouts: JSON.parse(JSON.stringify(DEFAULT_WIDGET_LAYOUTS)),
          marketPlacement: 'top-center',
          marketPos: { xPct: 0.5, yPct: 0.012 },
        });
        return;
      }
      const btn = e.target.closest('[data-mkt-place]');
      if (!btn) return;
      const mode = btn.getAttribute('data-mkt-place') || 'top-center';
      const curMeta = WIDGET_LAYOUT_META.find((m) => m.key === selectedLayoutWidget) || WIDGET_LAYOUT_META[4];
      const presets = {
        'top-center': { xPct: 0.5, yPct: 0.012 },
        'top-left': { xPct: 0.24, yPct: 0.012 },
        'top-right': { xPct: 0.78, yPct: 0.012 },
        footer: { xPct: curMeta.xPct, yPct: 0.92 },
      };
      const pos = presets[mode] || getWidgetLayout(selectedLayoutWidget);
      patchWidgetLayout(selectedLayoutWidget, { mode, xPct: pos.xPct, yPct: pos.yPct });
    });

    const dragStage = modal.querySelector('[data-role="modal-mkt-drag-stage"]');
    const dragFootZone = modal.querySelector('[data-role="modal-drag-foot-zone"]');
    const posLabel = modal.querySelector('[data-role="modal-mkt-pos-label"]');
    let stageDragging = false;
    let stageLatestPos = null;
    const updateStageFromClient = (clientX, clientY) => {
      const rect = dragStage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const xPct = Math.max(0.03, Math.min(0.97, Math.round(((clientX - rect.left) / rect.width) * 1000) / 1000));
      const yPct = Math.max(0.01, Math.min(0.95, Math.round(((clientY - rect.top) / rect.height) * 1000) / 1000));
      const inFoot = yPct >= 0.84;
      stageLatestPos = { xPct, yPct, inFoot };
      const activeHandle = dragStage.querySelector(`[data-drag-widget="${selectedLayoutWidget}"]`);
      if (activeHandle) {
        activeHandle.style.left = `${(xPct * 100).toFixed(1)}%`;
        activeHandle.style.top = `${(yPct * 100).toFixed(1)}%`;
      }
      if (dragFootZone) dragFootZone.classList.toggle('is-hot', inFoot);
      const meta = WIDGET_LAYOUT_META.find((m) => m.key === selectedLayoutWidget);
      if (posLabel) {
        posLabel.textContent = inFoot
          ? `${meta?.label || ''}：松手放回输入框底栏`
          : `${meta?.label || ''}：自由定位 X ${Math.round(xPct * 100)}% · Y ${Math.round(yPct * 100)}%`;
      }
      if (!inFoot) {
        const floatHost = document.getElementById(getWidgetFloatId(selectedLayoutWidget));
        if (floatHost) positionFloatingHostAtCoords(floatHost, { xPct, yPct });
      }
    };
    dragStage.addEventListener('pointerdown', (e) => {
      const handleEl = e.target.closest('[data-drag-widget]');
      if (handleEl) {
        selectedLayoutWidget = handleEl.getAttribute('data-drag-widget') || selectedLayoutWidget;
        renderSettingsPageContent();
      }
      stageDragging = true;
      dragStage.setPointerCapture?.(e.pointerId);
      updateStageFromClient(e.clientX, e.clientY);
    });
    dragStage.addEventListener('pointermove', (e) => {
      if (!stageDragging) return;
      updateStageFromClient(e.clientX, e.clientY);
    });
    const finishStageDrag = () => {
      if (!stageDragging) return;
      stageDragging = false;
      if (dragFootZone) dragFootZone.classList.remove('is-hot');
      if (stageLatestPos) {
        if (stageLatestPos.inFoot) {
          const curMeta = WIDGET_LAYOUT_META.find((m) => m.key === selectedLayoutWidget);
          patchWidgetLayout(selectedLayoutWidget, {
            mode: 'footer',
            xPct: curMeta?.xPct ?? 0.5,
            yPct: 0.92,
          });
        } else {
          patchWidgetLayout(selectedLayoutWidget, {
            mode: 'custom',
            xPct: stageLatestPos.xPct,
            yPct: stageLatestPos.yPct,
          });
        }
      }
    };
    dragStage.addEventListener('pointerup', finishStageDrag);
    dragStage.addEventListener('pointercancel', finishStageDrag);

    // A股与黄金页签交互绑定
    const searchInput = modal.querySelector('[data-role="mkt-search-input"]');
    const searchDrop = modal.querySelector('[data-role="mkt-search-results"]');
    searchInput.addEventListener('input', (e) => {
      marketSearchQuery = String(e.target.value || '').trim();
      if (marketSearchTimer) clearTimeout(marketSearchTimer);
      if (!marketSearchQuery) {
        marketSearchResults = [];
        searchDrop.classList.remove('is-open');
        searchDrop.innerHTML = '';
        return;
      }
      marketSearchTimer = setTimeout(async () => {
        const resp = await callHostRpc('market.search', { query: marketSearchQuery });
        marketSearchResults = Array.isArray(resp?.results) ? resp.results : [];
        renderMarketSearchDropdown();
      }, 260);
    });

    searchDrop.addEventListener('click', async (e) => {
      const addBtn = e.target.closest('[data-mkt-add]');
      if (addBtn) {
        e.stopPropagation();
        const item = marketSearchResults.find((x) => x.secid === addBtn.getAttribute('data-mkt-add'));
        if (!item) return;
        const inList = (marketSnapshot?.config?.watchlist || []).some((w) => w.secid === item.secid);
        const resp = await callHostRpc(inList ? 'market.watchlist.remove' : 'market.watchlist.add', {
          secid: item.secid,
          item,
        });
        if (resp?.ok && resp.config) {
          if (marketSnapshot) marketSnapshot.config = resp.config;
          await ensureMarketSnapshotFresh(true);
          renderMarketSearchDropdown();
        }
        return;
      }
      const viewRow = e.target.closest('[data-mkt-view]');
      if (viewRow) {
        const secid = viewRow.getAttribute('data-mkt-view');
        searchDrop.classList.remove('is-open');
        if (secid) void loadMarketDetailIntoModal(secid, marketSelectedRange);
      }
    });

    modal.querySelector('[data-pane="market"]').addEventListener('click', async (e) => {
      if (!e.target.closest('.cr-mkt-search-wrap')) {
        searchDrop.classList.remove('is-open');
      }
      const pinBtn = e.target.closest('[data-mkt-pin]');
      if (pinBtn) {
        e.stopPropagation();
        const secid = pinBtn.getAttribute('data-mkt-pin');
        if (!secid) return;
        const resp = await callHostRpc('market.config.set', { patch: { pinnedSecid: secid } });
        if (resp?.ok && resp.config) {
          if (marketSnapshot) marketSnapshot.config = resp.config;
          await ensureMarketSnapshotFresh(true);
        }
        return;
      }
      const rmBtn = e.target.closest('[data-mkt-rm]');
      if (rmBtn) {
        e.stopPropagation();
        const secid = rmBtn.getAttribute('data-mkt-rm');
        if (!secid) return;
        const resp = await callHostRpc('market.watchlist.remove', { secid });
        if (resp?.ok && resp.config) {
          if (marketSnapshot) marketSnapshot.config = resp.config;
          await ensureMarketSnapshotFresh(true);
          if (marketSelectedSecid === secid) {
            void loadMarketDetailIntoModal('1.000001', marketSelectedRange);
          }
        }
        return;
      }
      const pickCard = e.target.closest('[data-mkt-secid]');
      if (pickCard) {
        const secid = pickCard.getAttribute('data-mkt-secid');
        if (secid) void loadMarketDetailIntoModal(secid, marketSelectedRange);
      }
    });

    modal.querySelector('[data-role="mkt-range-row"]').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-range]');
      if (!btn) return;
      const range = btn.getAttribute('data-range') || '1d';
      void loadMarketDetailIntoModal(marketSelectedSecid, range);
    });

    modal.querySelector('[data-role="mkt-det-watch-btn"]').addEventListener('click', async () => {
      const q = marketDetail?.quote;
      if (!q?.secid) return;
      const inList = (marketSnapshot?.config?.watchlist || []).some((w) => w.secid === q.secid);
      const resp = await callHostRpc(inList ? 'market.watchlist.remove' : 'market.watchlist.add', {
        secid: q.secid,
        item: { secid: q.secid, code: q.code, name: q.name, marketLabel: q.marketLabel },
      });
      if (resp?.ok && resp.config) {
        if (marketSnapshot) marketSnapshot.config = resp.config;
        await ensureMarketSnapshotFresh(true);
        if (marketDetail) marketDetail.inWatchlist = !inList;
        renderMarketTabContent();
      }
    });

    modal.querySelector('[data-role="mkt-det-pin-btn"]').addEventListener('click', async () => {
      const secid = marketDetail?.secid || marketSelectedSecid;
      if (!secid) return;
      const resp = await callHostRpc('market.config.set', { patch: { pinnedSecid: secid } });
      if (resp?.ok && resp.config) {
        if (marketSnapshot) marketSnapshot.config = resp.config;
        await ensureMarketSnapshotFresh(true);
        renderMarketTabContent();
      }
    });

    modal.querySelector('[data-role="mkt-alert-btn"]').addEventListener('click', async () => {
      const cur = Number(marketSnapshot?.config?.alertThresholdPct ?? 3);
      const cycle = [3, 5, 2, 0];
      const nextVal = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
      const resp = await callHostRpc('market.config.set', {
        patch: { alertsEnabled: nextVal > 0, alertThresholdPct: nextVal },
      });
      if (resp?.ok && resp.config) {
        if (marketSnapshot) marketSnapshot.config = resp.config;
        await ensureMarketSnapshotFresh(true);
      }
    });

    modal.querySelector('[data-role="mkt-notify-btn"]').addEventListener('click', async () => {
      const cur = Boolean(marketSnapshot?.config?.desktopNotify);
      if (!cur && typeof Notification !== 'undefined' && Notification.permission === 'default') {
        try {
          await Notification.requestPermission();
        } catch {}
      }
      const resp = await callHostRpc('market.config.set', { patch: { desktopNotify: !cur } });
      if (resp?.ok && resp.config) {
        if (marketSnapshot) marketSnapshot.config = resp.config;
        renderMarketTabContent();
      }
    });

    modal.querySelector('[data-role="mkt-scheme-btn"]').addEventListener('click', async () => {
      const cur = marketSnapshot?.config?.colorScheme === 'intl' ? 'intl' : 'cn';
      const next = cur === 'cn' ? 'intl' : 'cn';
      const resp = await callHostRpc('market.config.set', { patch: { colorScheme: next } });
      if (resp?.ok && resp.config) {
        if (marketSnapshot) marketSnapshot.config = resp.config;
        refreshAllFooterMarketBadges();
        renderMarketTabContent();
      }
    });

    modal.querySelector('[data-role="mkt-refresh-btn"]').addEventListener('click', () => {
      void ensureMarketSnapshotFresh(true);
      void loadMarketDetailIntoModal(marketSelectedSecid, marketSelectedRange);
    });

    const chartWrap = modal.querySelector('[data-role="mkt-chart-wrap"]');
    chartWrap.addEventListener('mousemove', (e) => {
      const svg = chartWrap.querySelector('[data-role="mkt-svg"]');
      const series = marketDetail?.series || [];
      if (!svg || !series.length) return;
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const plotFrac = ((e.clientX - rect.left) / rect.width) * 540;
      const ratio = Math.max(0, Math.min(1, (plotFrac - 6) / (540 - 52)));
      const idx = Math.min(series.length - 1, Math.max(0, Math.round(ratio * (series.length - 1))));
      const pt = series[idx];
      const cross = svg.querySelector('[data-role="mkt-cross-x"]');
      if (cross) {
        const cx = 6 + (series.length === 1 ? 244 : (idx / (series.length - 1)) * (540 - 52));
        cross.setAttribute('x1', cx.toFixed(1));
        cross.setAttribute('x2', cx.toFixed(1));
        cross.style.display = '';
      }
      const tipEl = modal.querySelector('[data-role="mkt-hover-tip"]');
      if (tipEl && pt) {
        if (marketDetail.chartType === 'trend') {
          tipEl.textContent = `${pt.time}  价 ${formatMarketPrice(pt.price)}  均 ${formatMarketPrice(pt.avg)}  涨跌 ${formatMarketPct(pt.changePct)}  量 ${formatMarketAmount(pt.vol)}`;
        } else {
          tipEl.textContent = `${pt.time}  开 ${formatMarketPrice(pt.open)} 高 ${formatMarketPrice(pt.high)} 低 ${formatMarketPrice(pt.low)} 收 ${formatMarketPrice(pt.close)} (${formatMarketPct(pt.changePct)})`;
        }
      }
    });
    chartWrap.addEventListener('mouseleave', () => {
      const cross = chartWrap.querySelector('[data-role="mkt-cross-x"]');
      if (cross) cross.style.display = 'none';
      const tipEl = modal.querySelector('[data-role="mkt-hover-tip"]');
      if (tipEl) tipEl.textContent = '悬停走势图查看精确价位与均线';
    });

    document.body.appendChild(modal);
    return modal;
  }

  /**
   * 渲染独立样式设置页面内的 3 种动态大号形状卡片、防失忆状态与趋势图
   */
  function renderSettingsPageContent() {
    const modal = getOrCreateSettingsModal();
    modal.classList.toggle('is-dark', isDarkTheme());

    const allFooters = Array.from(document.body.getElementsByClassName('agy-composer-footer'));
    const footerRef =
      (activeFooterEl && isElementVisible(activeFooterEl) ? activeFooterEl : null) ||
      (lastOpenedFooterEl && isElementVisible(lastOpenedFooterEl) ? lastOpenedFooterEl : null) ||
      allFooters.find((el) => isElementVisible(el)) ||
      allFooters[0] ||
      null;
    const { conversationId, modelLabel } = extractComposerContext(footerRef);
    const data =
      (conversationId ? usageCache.get(conversationId) : null) || createEmptyWidgetUsage(modelLabel);
    const resolvedLimit = resolveEffectiveLimitForUi(data, modelLabel);
    const limit = resolvedLimit.limit;
    const realPct = limit > 0 ? Math.min(100, (Number(data.totalTokens || 0) / limit) * 100) : 0;
    const previewPct = settingsPreviewPct === null ? realPct : settingsPreviewPct;
    const hitRate = Number(data.cacheHitRate || 88);
    const colors = resolveThemeColors(previewPct);

    const rangeEl = modal.querySelector('[data-role="preview-range"]');
    rangeEl.value = String(Math.round(previewPct));
    modal.querySelector('[data-role="preview-pct-label"]').textContent =
      settingsPreviewPct === null ? `实时 ${realPct.toFixed(1)}%` : `预览 ${Math.round(previewPct)}%`;

    const grid = modal.querySelector('[data-role="shape-grid"]');
    grid.classList.toggle('cr-anim-on', Boolean(currentSettings.animateEffects));

    // 仅切换高亮状态 class，不销毁卡片 DOM；仅在水位/配色/深浅模式变化时增量更新 SVG
    for (const card of grid.querySelectorAll('.cr-shape-card')) {
      card.classList.toggle('is-active', card.getAttribute('data-style') === currentSettings.styleMode);
    }

    const svgSig = [
      Math.round(previewPct),
      Math.round(hitRate),
      currentSettings.palette,
      isDarkTheme() ? 1 : 0,
    ].join('|');

    if (svgSig !== lastModalSvgSig) {
      lastModalSvgSig = svgSig;
      for (const opt of STYLE_OPTIONS) {
        const slot = grid.querySelector(`[data-preview-style="${opt.id}"]`);
        if (slot) {
          slot.innerHTML = buildShapeSvg(opt.id, previewPct, hitRate, colors, `modal-${opt.id}`, 44);
        }
      }
    }

    const thinkGrid = modal.querySelector('[data-role="think-anim-grid"]');
    const curThink = normalizeThinkingAnim(currentSettings.thinkingAnimation);
    for (const card of thinkGrid.querySelectorAll('[data-think-anim]')) {
      card.classList.toggle('is-active', card.getAttribute('data-think-anim') === curThink);
    }
    const prevThinkBtn = modal.querySelector('[data-role="modal-think-preview-btn"]');
    if (prevThinkBtn) {
      prevThinkBtn.classList.toggle('is-active', thinkingPreviewActive);
      prevThinkBtn.textContent = thinkingPreviewActive ? '⏹ 停止试播' : '▶ 试播效果';
    }
    const thinkSig = [
      curThink,
      currentSettings.thinkingCustomText || '🏀',
      currentSettings.thinkingCustomMotion || 'bounce',
      currentSettings.thinkingCustomMedia || '',
      isDarkTheme() ? 1 : 0,
    ].join('|');
    if (thinkSig !== lastModalThinkSig) {
      lastModalThinkSig = thinkSig;
      const livePill = modal.querySelector('[data-role="modal-think-live-pill"]');
      if (livePill) {
        livePill.innerHTML =
          curThink === 'none'
            ? '<span style="opacity:0.7;">○ 4/4 steps（原生默认）</span>'
            : `${buildThinkingAnimHtml(curThink, 18)}<span>正在思考 · 4/4 steps</span>`;
      }
      for (const opt of THINKING_ANIM_OPTIONS) {
        const slot = thinkGrid.querySelector(`[data-preview-think="${opt.id}"]`);
        if (slot) {
          slot.innerHTML =
            opt.id === 'none'
              ? '<span style="font-size:18px;opacity:0.55;">⏸</span>'
              : buildThinkingAnimHtml(opt.id, 36);
        }
      }
    }
    const textInput = modal.querySelector('[data-role="think-custom-text"]');
    if (textInput && document.activeElement !== textInput) {
      textInput.value = currentSettings.thinkingCustomText || '🏀';
    }
    const mediaInput = modal.querySelector('[data-role="think-custom-media"]');
    if (mediaInput && document.activeElement !== mediaInput) {
      const mVal = currentSettings.thinkingCustomMedia || '';
      mediaInput.value = mVal.startsWith('data:') ? '(已上传本地图片)' : mVal;
    }
    const curMotion = currentSettings.thinkingCustomMotion || 'bounce';
    for (const mb of modal.querySelectorAll('[data-role="think-motion-row"] [data-think-motion]')) {
      mb.classList.toggle('is-active', mb.getAttribute('data-think-motion') === curMotion);
    }

    const curPreset = currentSettings.petPreset === 'tieshankao' ? 'tieshankao' : 'siamese';
    for (const pb of modal.querySelectorAll('[data-role="pet-preset-row"] [data-pet-preset]')) {
      pb.classList.toggle('is-active', pb.getAttribute('data-pet-preset') === curPreset);
    }
    const petExprMap = currentSettings.petExpressions || {};
    const siameseMap = window.__CONTEXT_RING_SIAMESE_ASSETS__ || {};
    const defaultTskSrc = window.__CONTEXT_RING_TIESHANKAO_SRC__ || '';
    for (const m of PET_MOOD_OPTIONS) {
      const val = String(petExprMap[m.id] || '');
      const presetSrc = curPreset === 'siamese' ? siameseMap[m.id] || '' : defaultTskSrc;
      const thumb = modal.querySelector(`[data-pet-mood-thumb="${m.id}"]`);
      if (thumb) {
        const nextSig = val
          ? `${m.id}|${val.length}|${val.slice(0, 32)}`
          : `${m.id}|${curPreset}|${presetSrc ? 1 : 0}`;
        if (thumb.dataset.crThumbSig !== nextSig) {
          thumb.dataset.crThumbSig = nextSig;
          const imgSrc = val || presetSrc;
          thumb.innerHTML = imgSrc
            ? `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(m.label)}" />`
            : `<span style="font-size:18px;">${m.id === 'success' ? '★' : m.id === 'fail' ? '!' : m.id === 'thinking' ? '⚡' : 'zZ'}</span>`;
        }
      }
      const rstBtn = modal.querySelector(`[data-pet-mood-reset="${m.id}"]`);
      if (rstBtn) {
        rstBtn.style.display = val ? 'inline-flex' : 'none';
      }
    }

    modal.querySelector('[data-role="modal-model-tag"]').textContent =
      `${resolvedLimit.modelName || '全局默认'} · 当前 ${formatCompactTokens(limit)} (${resolvedLimit.source})`;

    for (const btn of modal.querySelectorAll('[data-role="modal-limit-row"] [data-limit]')) {
      const val = Number(btn.getAttribute('data-limit'));
      btn.classList.toggle('is-active', resolvedLimit.auto ? val === 0 : val === limit);
    }

    const customEntries = Object.entries(currentSettings.modelContextLimits || {});
    modal.querySelector('[data-role="modal-custom-limits"]').innerHTML = customEntries.length
      ? customEntries
          .map(
            ([k, v]) =>
              `<span class="cr-limit-tag"><span>${escapeHtml(k)}: ${formatCompactTokens(v)}</span><button type="button" data-clear-model="${escapeHtml(k)}" title="恢复自动上限">×</button></span>`
          )
          .join('')
      : '';

    const rhBtn = modal.querySelector('[data-role="modal-rehydrate-btn"]');
    if (rhBtn) {
      rhBtn.classList.toggle('is-ok', Boolean(rehydrateStatus.enabled));
      rhBtn.textContent = rehydrateStatus.enabled ? '✓ 已开启 · 点击停用' : '未开启 · 一键启用';
    }
    const rhAlert = modal.querySelector('[data-role="modal-rehydrate-alert"]');
    if (rhAlert) {
      if (rehydrateStatus.error) {
        rhAlert.style.display = 'block';
        rhAlert.textContent = `状态异常：${rehydrateStatus.error}`;
      } else if (rehydrateStatus.externalConflict) {
        rhAlert.style.display = 'block';
        rhAlert.textContent = `检测到 hooks.json 已启用同类 Hook (${rehydrateStatus.externalHookName})，建议仅开启其一以避免重复注入。`;
      } else {
        rhAlert.style.display = 'none';
      }
    }

    const footerQuotaBtn = modal.querySelector('[data-role="modal-toggle-footer-quota"]');
    const footerQuotaOn = currentSettings.showFooterQuota !== false;
    footerQuotaBtn.classList.toggle('is-active', footerQuotaOn);
    footerQuotaBtn.textContent = footerQuotaOn ? '底栏额度 W/H：开' : '底栏额度 W/H：关';

    const footerSpeedBtn = modal.querySelector('[data-role="modal-toggle-footer-speed"]');
    const footerSpeedOn = currentSettings.showFooterSpeed !== false;
    footerSpeedBtn.classList.toggle('is-active', footerSpeedOn);
    footerSpeedBtn.textContent = footerSpeedOn ? '底栏测速 tok/s：开' : '底栏测速 tok/s：关';

    const footerPlanBtn = modal.querySelector('[data-role="modal-toggle-footer-planning"]');
    const footerPlanOn = currentSettings.showFooterPlanning !== false;
    footerPlanBtn.classList.toggle('is-active', footerPlanOn);
    footerPlanBtn.textContent = footerPlanOn ? '底栏 Planning：开' : '底栏 Planning：关';

    const footerMktBtn = modal.querySelector('[data-role="modal-toggle-footer-market"]');
    if (footerMktBtn) {
      const footerMktOn = currentSettings.showFooterMarket !== false;
      footerMktBtn.classList.toggle('is-active', footerMktOn);
      footerMktBtn.textContent = footerMktOn ? 'A股/黄金胶囊：开' : 'A股/黄金胶囊：关';
    }
    const petBtn = modal.querySelector('[data-role="modal-toggle-pet"]');
    if (petBtn) {
      const petOn = currentSettings.enablePetCompanion !== false;
      petBtn.classList.toggle('is-active', petOn);
      petBtn.textContent = petOn ? '小宠物互动：开' : '小宠物互动：关';
    }
    const eggsBtn = modal.querySelector('[data-role="modal-toggle-eggs"]');
    if (eggsBtn) {
      const eggsOn = currentSettings.enableTelemetryEggs !== false;
      eggsBtn.classList.toggle('is-active', eggsOn);
      eggsBtn.textContent = eggsOn ? '长思考勋章：开' : '长思考勋章：关';
    }
    const deskBtn = modal.querySelector('[data-role="modal-toggle-desktop-bar"]');
    if (deskBtn) {
      const deskOn = currentSettings.showDesktopBar === true;
      deskBtn.classList.toggle('is-active', deskOn);
      deskBtn.textContent = deskOn ? '桌面人物宠物条：开' : '桌面人物宠物条：关';
    }

    const locked = currentSettings.lockWidgetPositions !== false;
    const lockPosBtn = modal.querySelector('[data-role="modal-toggle-lock-pos"]');
    if (lockPosBtn) {
      lockPosBtn.classList.toggle('is-active', locked);
      lockPosBtn.textContent = locked ? '🔒 位置已固定' : '🔓 屏幕可拖拽';
    }
    const layoutHeading = modal.querySelector('[data-role="modal-layout-heading"]');
    if (layoutHeading) {
      layoutHeading.textContent = locked
        ? '组件位置与固定开关（当前已锁定位置防误拖，可在右侧画布拖放或点解锁）'
        : '组件位置与自由拖拽（已解锁：可直接按住屏幕上的组件或右侧画布拖放）';
    }
    for (const wb of modal.querySelectorAll('[data-role="modal-widget-select-row"] [data-layout-widget]')) {
      wb.classList.toggle('is-active', wb.getAttribute('data-layout-widget') === selectedLayoutWidget);
    }
    const activeLayout = getWidgetLayout(selectedLayoutWidget);
    const curPlace = activeLayout.mode || 'footer';
    for (const pb of modal.querySelectorAll('[data-role="modal-mkt-place-row"] [data-mkt-place]')) {
      pb.classList.toggle('is-active', pb.getAttribute('data-mkt-place') === curPlace);
    }
    for (const meta of WIDGET_LAYOUT_META) {
      const handleEl = modal.querySelector(`[data-drag-widget="${meta.key}"]`);
      if (handleEl) {
        const c = resolveWidgetCoords(meta.key);
        handleEl.style.left = `${(c.xPct * 100).toFixed(1)}%`;
        handleEl.style.top = `${(c.yPct * 100).toFixed(1)}%`;
        handleEl.classList.toggle('is-active', meta.key === selectedLayoutWidget);
      }
    }
    const coords = resolveWidgetCoords(selectedLayoutWidget);
    const activeMeta = WIDGET_LAYOUT_META.find((m) => m.key === selectedLayoutWidget);
    const posLabel = modal.querySelector('[data-role="modal-mkt-pos-label"]');
    if (posLabel) {
      const placeNames = {
        'top-center': '顶部居中',
        'top-left': '顶部靠左',
        'top-right': '顶部靠右',
        footer: '输入框底栏',
        custom: `自由定位 (X ${Math.round(coords.xPct * 100)}% · Y ${Math.round(coords.yPct * 100)}%)`,
      };
      posLabel.textContent = `${activeMeta?.label || ''}：${placeNames[curPlace] || '输入框底栏'}`;
    }

    const modalPlanBtn = modal.querySelector('[data-role="modal-planning-btn"]');
    const modalPlanAlert = modal.querySelector('[data-role="modal-planning-alert"]');
    const curPlanOn = isPlanningActiveForCid(conversationId);
    const curPlanPending = !conversationId && curPlanOn;
    if (modalPlanBtn) {
      modalPlanBtn.classList.toggle('is-ok', curPlanOn);
      modalPlanBtn.textContent = curPlanPending
        ? '✓ 新会话预挂起 · 点击取消'
        : curPlanOn
          ? '✓ 本会话已开启 · 点击关闭'
          : '未开启 · 本会话启用';
    }
    if (modalPlanAlert) {
      if (planningStatus.error) {
        modalPlanAlert.style.display = 'block';
        modalPlanAlert.textContent = `状态异常：${planningStatus.error}`;
      } else if (Number(planningStatus.activeCount || 0) > (curPlanOn && conversationId ? 1 : 0)) {
        const others = Number(planningStatus.activeCount || 0) - (curPlanOn && conversationId ? 1 : 0);
        modalPlanAlert.style.display = 'block';
        modalPlanAlert.textContent = `当前另有 ${others} 个会话处于 Planning 模式（各会话独立互不干扰）。`;
      } else {
        modalPlanAlert.style.display = 'none';
      }
    }

    const pctBtn = modal.querySelector('[data-role="modal-toggle-pct"]');
    pctBtn.classList.toggle('is-active', Boolean(currentSettings.showPercentText));
    pctBtn.textContent = currentSettings.showPercentText ? '显示百分比：开' : '显示百分比：关';

    const animBtn = modal.querySelector('[data-role="modal-toggle-anim"]');
    animBtn.classList.toggle('is-active', Boolean(currentSettings.animateEffects));
    animBtn.textContent = currentSettings.animateEffects ? '动态效果：开' : '动态效果：关';

    const placeBtn = modal.querySelector('[data-role="modal-toggle-place"]');
    placeBtn.classList.toggle('is-active', true);
    placeBtn.textContent = currentSettings.placement === 'left' ? '位置：输入框靠左' : '位置：输入框靠右';

    const sp = data.speed;
    const speedSuffix = sp?.displayTps ? ` · ${sp.displayTps.toFixed(1)} tok/s` : '';
    modal.querySelector('[data-role="modal-session-meta"]').textContent =
      `${formatCompactTokens(data.totalTokens || 0)} / ${formatCompactTokens(limit)} · 缓存命中 ${(data.cacheHitRate || 0).toFixed(1)}%${speedSuffix}`;

    const hist = Array.isArray(data.history) ? data.history : [];
    const lastHist = hist.length ? hist[hist.length - 1] : null;
    const trendSig = `${conversationId}|${limit}|${hist.length}|${lastHist?.step || 0}|${lastHist?.totalTokens || 0}`;
    if (trendSig !== lastModalTrendSig) {
      lastModalTrendSig = trendSig;
      const maxStep = Math.max(limit * 0.25, ...hist.map((x) => Number(x.totalTokens || 0)), 1);
      modal.querySelector('[data-role="modal-trend-bars"]').innerHTML = hist.length
        ? hist
            .map((step) => {
              const caH = Math.max(2, Math.round(((step.cacheReadTokens || 0) / maxStep) * 62));
              const inH = Math.max(1, Math.round(((step.inputTokens || 0) / maxStep) * 62));
              return `<div class="cr-trend-col" title="步 #${step.step}: ${formatCompactTokens(step.totalTokens)}"><div class="cr-trend-in" style="height:${inH}px"></div><div class="cr-trend-ca" style="height:${caH}px"></div></div>`;
            })
            .join('')
        : '<div style="opacity:0.6;font-size:12px;margin:auto;">暂无历史步数记录</div>';
    }
  }

  function renderMarketSearchDropdown() {
    const modal = document.getElementById(SETTINGS_MODAL_ID);
    if (!modal) return;
    const drop = modal.querySelector('[data-role="mkt-search-results"]');
    if (!drop) return;
    const watchSet = new Set((marketSnapshot?.config?.watchlist || []).map((w) => w.secid));
    if (!marketSearchResults.length) {
      drop.innerHTML = marketSearchQuery
        ? '<div class="cr-mkt-search-item" style="opacity:0.65;">未找到匹配的 A股 / 黄金品种</div>'
        : '';
      drop.classList.toggle('is-open', Boolean(marketSearchQuery));
      return;
    }
    drop.innerHTML = marketSearchResults
      .map((item) => {
        const added = watchSet.has(item.secid);
        return `
          <div class="cr-mkt-search-item" data-mkt-view="${escapeHtml(item.secid)}" style="cursor:pointer;">
            <span><strong>${escapeHtml(item.name)}</strong> <span style="opacity:0.68;">${escapeHtml(item.code)} · ${escapeHtml(item.marketLabel)}</span></span>
            <button type="button" class="cr-page-pill ${added ? 'is-ok' : ''}" data-mkt-add="${escapeHtml(item.secid)}" style="padding:2px 8px;font-size:10.5px;">${added ? '✓ 已自选' : '+ 自选'}</button>
          </div>`;
      })
      .join('');
    drop.classList.add('is-open');
  }

  /**
   * 渲染设置弹窗「A股与黄金」页签内容
   */
  function renderMarketTabContent() {
    const modal = document.getElementById(SETTINGS_MODAL_ID);
    if (!modal) return;
    const snap = marketSnapshot;
    const cfg = snap?.config || {
      watchlist: [],
      pinnedSecid: '1.000001',
      alertsEnabled: true,
      alertThresholdPct: 3,
      desktopNotify: false,
      colorScheme: 'cn',
    };
    const scheme = cfg.colorScheme || 'cn';

    const alertBtn = modal.querySelector('[data-role="mkt-alert-btn"]');
    if (alertBtn) {
      const th = Number(cfg.alertThresholdPct || 0);
      alertBtn.classList.toggle('is-active', cfg.alertsEnabled && th > 0);
      alertBtn.textContent = cfg.alertsEnabled && th > 0 ? `异动: ±${th}%` : '异动: 关';
    }
    const notifyBtn = modal.querySelector('[data-role="mkt-notify-btn"]');
    if (notifyBtn) {
      notifyBtn.classList.toggle('is-active', Boolean(cfg.desktopNotify));
      notifyBtn.textContent = cfg.desktopNotify ? '桌面通知: 开' : '桌面通知: 关';
    }
    const schemeBtn = modal.querySelector('[data-role="mkt-scheme-btn"]');
    if (schemeBtn) {
      schemeBtn.textContent = scheme === 'intl' ? '绿涨红跌' : '红涨绿跌';
    }

    const alertBanner = modal.querySelector('[data-role="mkt-alert-banner"]');
    if (alertBanner) {
      const alerts = Array.isArray(snap?.alerts) ? snap.alerts : [];
      if (alerts.length > 0) {
        alertBanner.classList.add('is-open');
        alertBanner.innerHTML =
          `<span><strong>⚡ 异动提醒（≥±${cfg.alertThresholdPct}%）：</strong>` +
          alerts
            .map(
              (a) =>
                `<button type="button" class="cr-page-pill" data-mkt-secid="${escapeHtml(a.secid)}" style="padding:1px 7px;font-size:10.5px;margin-left:4px;color:${getMarketTrendColor(a.changePct, scheme)}">${escapeHtml(a.name)} ${formatMarketPct(a.changePct)}</button>`
            )
            .join('') +
          '</span>';
      } else {
        alertBanner.classList.remove('is-open');
        alertBanner.innerHTML = '';
      }
    }

    const updatedEl = modal.querySelector('[data-role="mkt-updated-at"]');
    if (updatedEl) {
      updatedEl.textContent = marketError
        ? `提示：${marketError}`
        : snap?.updatedAt
          ? `${snap.stale ? '离线缓存 · ' : ''}${new Date(snap.updatedAt).toLocaleTimeString()}`
          : marketLoading
            ? '加载中...'
            : '--';
    }

    const renderMiniCards = (list) =>
      (Array.isArray(list) ? list : [])
        .map((q) => {
          const col = getMarketTrendColor(q.changePct, scheme);
          const sel = q.secid === marketSelectedSecid ? 'is-selected' : '';
          return `
            <button type="button" class="cr-mkt-mini-card ${sel}" data-mkt-secid="${escapeHtml(q.secid)}">
              <div class="cr-mkt-mini-name"><span>${escapeHtml(q.name)}</span><span>${escapeHtml(q.unit || q.marketLabel || '')}</span></div>
              <div class="cr-mkt-mini-price" style="color:${col}">${formatMarketPrice(q.price)}</div>
              <div class="cr-mkt-mini-chg" style="color:${col}">${formatMarketPct(q.changePct)}</div>
            </button>`;
        })
        .join('');

    const emptyHint = marketError
      ? `<div style="color:#d97706;font-size:12px;">${escapeHtml(marketError)}</div>`
      : '<div style="opacity:0.6;font-size:12px;">正在获取指数...</div>';

    const idxWrap = modal.querySelector('[data-role="mkt-indices"]');
    if (idxWrap) idxWrap.innerHTML = renderMiniCards(snap?.indices) || emptyHint;

    const goldWrap = modal.querySelector('[data-role="mkt-gold"]');
    if (goldWrap) goldWrap.innerHTML = renderMiniCards(snap?.gold) || (marketError ? emptyHint : '<div style="opacity:0.6;font-size:12px;">正在获取黄金报价...</div>');

    const watchWrap = modal.querySelector('[data-role="mkt-watchlist"]');
    if (watchWrap) {
      const wl = Array.isArray(snap?.watchlist) ? snap.watchlist : [];
      watchWrap.innerHTML = wl.length
        ? wl
            .map((q) => {
              const col = getMarketTrendColor(q.changePct, scheme);
              const sel = q.secid === marketSelectedSecid ? 'is-selected' : '';
              const isPin = cfg.pinnedSecid === q.secid;
              return `
                <div class="cr-mkt-watch-chip ${sel}" data-mkt-secid="${escapeHtml(q.secid)}">
                  <strong>${escapeHtml(q.name)}</strong>
                  <span style="font-family:ui-monospace,monospace;">${formatMarketPrice(q.price)}</span>
                  <span style="font-family:ui-monospace,monospace;font-weight:700;color:${col}">${formatMarketPct(q.changePct)}</span>
                  <button type="button" class="cr-mkt-chip-act" data-mkt-pin="${escapeHtml(q.secid)}" title="置顶到底栏">${isPin ? '📌' : '📍'}</button>
                  <button type="button" class="cr-mkt-chip-act" data-mkt-rm="${escapeHtml(q.secid)}" title="移出自选">×</button>
                </div>`;
            })
            .join('')
        : '<div style="opacity:0.65;font-size:12px;">暂无自选股，请在上方搜索代码或名称加入自选</div>';
    }

    for (const rb of modal.querySelectorAll('[data-role="mkt-range-row"] [data-range]')) {
      rb.classList.toggle('is-active', rb.getAttribute('data-range') === marketSelectedRange);
    }

    const det = marketDetail;
    const q = det?.quote || {};
    const detCol = getMarketTrendColor(q.changePct, scheme);
    modal.querySelector('[data-role="mkt-det-name"]').textContent = q.name || (marketDetailLoading ? '加载中...' : '--');
    modal.querySelector('[data-role="mkt-det-code"]').textContent = q.code
      ? `${q.code} · ${q.marketLabel || ''}${q.unit ? ` (${q.unit})` : ''}`
      : '--';
    const priceEl = modal.querySelector('[data-role="mkt-det-price"]');
    priceEl.textContent = formatMarketPrice(q.price);
    priceEl.style.color = detCol;
    const chgEl = modal.querySelector('[data-role="mkt-det-chg"]');
    chgEl.textContent = `${q.changeAmt !== null && q.changeAmt !== undefined ? (q.changeAmt > 0 ? '+' : '') + formatMarketPrice(q.changeAmt) : '--'} (${formatMarketPct(q.changePct)})`;
    chgEl.style.color = detCol;

    const watchBtn = modal.querySelector('[data-role="mkt-det-watch-btn"]');
    const inWatch = (cfg.watchlist || []).some((w) => w.secid === (det?.secid || marketSelectedSecid));
    if (watchBtn) {
      watchBtn.classList.toggle('is-ok', inWatch);
      watchBtn.textContent = inWatch ? '✓ 已自选' : '+ 加入自选';
    }
    const pinBtn = modal.querySelector('[data-role="mkt-det-pin-btn"]');
    const isPinned = cfg.pinnedSecid === (det?.secid || marketSelectedSecid);
    if (pinBtn) {
      pinBtn.classList.toggle('is-active', isPinned);
      pinBtn.textContent = isPinned ? '📌 已置顶底栏' : '📌 置顶底栏';
    }

    modal.querySelector('[data-role="mkt-chart-wrap"]').innerHTML = det
      ? buildMarketChartSvg(det, scheme)
      : `<div style="height:175px;display:flex;align-items:center;justify-content:center;opacity:0.7;font-size:12px;">${marketError ? escapeHtml(marketError) : '正在加载走势图...'}</div>`;

    const metricItems = [
      ['今开', formatMarketPrice(q.open)],
      ['昨收', formatMarketPrice(q.preClose)],
      ['最高', formatMarketPrice(q.high)],
      ['最低', formatMarketPrice(q.low)],
      ['成交额', formatMarketAmount(q.amount)],
      ['换手 / PE', `${q.turnover !== null && q.turnover !== undefined ? q.turnover.toFixed(2) + '%' : '--'} / ${q.pe !== null && q.pe !== undefined && q.pe > 0 ? q.pe.toFixed(1) : '--'}`],
      ['涨停价', formatMarketPrice(q.limitUp)],
      ['跌停价', formatMarketPrice(q.limitDown)],
      ['总市值', formatMarketAmount(q.totalCap)],
    ];
    modal.querySelector('[data-role="mkt-det-metrics"]').innerHTML = metricItems
      .map(
        ([k, v]) =>
          `<div class="cr-mkt-metric"><div class="cr-mkt-metric-k">${k}</div><div class="cr-mkt-metric-v">${escapeHtml(v)}</div></div>`
      )
      .join('');

    const bookEl = modal.querySelector('[data-role="mkt-det-book"]');
    if (bookEl) {
      const ob = det?.orderBook;
      if (ob) {
        const upCol = scheme === 'intl' ? '#10b981' : '#ef4444';
        const downCol = scheme === 'intl' ? '#ef4444' : '#10b981';
        const renderBookRows = (rows, barCol) =>
          rows
            .map((r) => {
              const pctW = Math.min(100, Math.round(((r.vol || 0) / Math.max(1, ob.maxVol)) * 100));
              const pCol =
                q.preClose && r.price
                  ? r.price > q.preClose
                    ? upCol
                    : r.price < q.preClose
                      ? downCol
                      : 'inherit'
                  : 'inherit';
              return `<div class="cr-mkt-book-row"><div class="cr-mkt-book-bar" style="width:${pctW}%;background:${barCol}"></div><span>${r.label}</span><span style="color:${pCol};text-align:right;">${formatMarketPrice(r.price)}</span><span style="text-align:right;opacity:0.8;">${r.vol ?? '--'}</span></div>`;
            })
            .join('');
        bookEl.innerHTML =
          `<div style="font-weight:700;margin-bottom:4px;font-size:11px;">盘口五档</div>` +
          renderBookRows(ob.asks, downCol) +
          '<div class="cr-mkt-book-sep"></div>' +
          renderBookRows(ob.bids, upCol);
      } else {
        bookEl.innerHTML =
          '<div style="font-weight:700;margin-bottom:4px;font-size:11px;">盘口摘要</div>' +
          `<div style="opacity:0.7;line-height:1.5;">该品种（指数/黄金现货）无个股五档挂单。<br/>量比：${q.volumeRatio ?? '--'}<br/>均价：${formatMarketPrice(q.avgPrice)}</div>`;
      }
    }
  }

  /**
   * 打开独立样式与监控设置页面（支持直接定位到指定页签）
   */
  function openSettingsPage(initialTab = '') {
    settingsPreviewPct = null;
    const modal = getOrCreateSettingsModal();
    if (initialTab && ['appearance', 'history', 'market'].includes(initialTab)) {
      activeSettingsTab = initialTab;
      for (const b of modal.querySelectorAll('[data-role="page-tabs"] [data-tab]')) {
        b.classList.toggle('is-active', b.getAttribute('data-tab') === activeSettingsTab);
      }
      for (const pane of modal.querySelectorAll('.cr-tab-pane')) {
        pane.classList.toggle('is-active', pane.getAttribute('data-pane') === activeSettingsTab);
      }
    }
    renderSettingsPageContent();
    modal.classList.add('is-open');
    void callHostRpc('rehydrate.status', {}).then((resp) => {
      if (resp && resp.ok && resp.rehydrate) {
        rehydrateStatus = Object.assign({}, rehydrateStatus, resp.rehydrate);
        if (isSettingsModalOpen()) renderSettingsPageContent();
      }
    });
    if (activeSettingsTab === 'history') {
      void loadHistoryReportIntoModal(historyPeriod);
    } else if (activeSettingsTab === 'market') {
      void ensureMarketSnapshotFresh(false);
      void loadMarketDetailIntoModal(marketSelectedSecid, marketSelectedRange);
    }
  }

  /**
   * 关闭独立样式与监控设置页面
   */
  function closeSettingsPage() {
    const modal = document.getElementById(SETTINGS_MODAL_ID);
    if (modal) modal.classList.remove('is-open');
  }

  /**
   * 展开指定输入框对应的详情卡片
   */
  function openPopover(footerEl, pinOpen) {
    if (hidePopoverTimer) {
      clearTimeout(hidePopoverTimer);
      hidePopoverTimer = null;
    }
    activeFooterEl = footerEl;
    lastOpenedFooterEl = footerEl;
    if (pinOpen) popoverPinned = true;

    const pop = getOrCreatePopover();
    void ensureQuotaSummaryFresh(false, footerEl);
    void ensureAvailableModelsFresh(footerEl);
    renderPopoverData(footerEl, true);
    pop.classList.add('is-open');

    const btn = footerEl?.querySelector('.cr-trigger-btn');
    if (btn) btn.classList.add('is-open');
  }

  /**
   * 立即关闭悬浮详情卡片
   */
  function closePopoverNow() {
    if (hidePopoverTimer) {
      clearTimeout(hidePopoverTimer);
      hidePopoverTimer = null;
    }
    popoverPinned = false;
    selectedStepNumber = null;
    const pop = document.getElementById(POPOVER_ID);
    if (pop) {
      closeModelMenu(pop);
      closeStepMenu(pop);
      pop.classList.remove('is-open');
    }
    for (const btn of document.getElementsByClassName('cr-trigger-btn')) {
      btn.classList.remove('is-open');
    }
    activeFooterEl = null;
  }

  /**
   * 鼠标移出后延迟收起卡片，方便光标平滑移入卡片内部操作按钮
   */
  function schedulePopoverHide() {
    if (hidePopoverTimer) clearTimeout(hidePopoverTimer);
    hidePopoverTimer = setTimeout(() => {
      if (!popoverPinned) closePopoverNow();
    }, 180);
  }

  /**
   * 提取当前输入框对应的纯净模型系列名（优先使用 React 控制器，兜底去除末尾思考等级词）
   */
  function resolveFooterModelFamily(footerEl, fallbackModelLabel = '') {
    const controller = getThinkingEffortController(footerEl);
    if (controller && controller.family) return controller.family;
    const parsed = parseModelFamilyAndEffort(fallbackModelLabel);
    const raw = String(parsed.family || fallbackModelLabel || '').trim();
    if (!raw) return '';
    return raw.replace(/\s+(?:minimal|low|med|medium|high|xhigh|extra\s+high|max|ultra)$/i, '').trim();
  }

  /**
   * 定位输入框底栏模型选择器所在的最内层横向 flex 容器及其直接包裹锚点
   */
  function resolveFooterLeftFlexAnchor(footerEl) {
    const leftGroup = footerEl?.children?.[0] || footerEl;
    if (!leftGroup) return { targetContainer: null, anchor: null };
    const modelBtn =
      footerEl.querySelector('[data-testid="model-selector-trigger"]') ||
      footerEl.closest?.('.surface-composer-card')?.querySelector?.('[data-testid="model-selector-trigger"]') ||
      null;
    let anchor = modelBtn;
    let targetContainer = leftGroup;
    while (anchor && anchor.parentElement && anchor.parentElement !== leftGroup) {
      const parent = anchor.parentElement;
      const parentDisplay =
        typeof getComputedStyle === 'function' ? String(getComputedStyle(parent)?.display || '') : '';
      if (parentDisplay.includes('flex')) {
        targetContainer = parent;
        break;
      }
      anchor = parent;
    }
    return { targetContainer, anchor };
  }

  const widgetDragSuppressUntil = Object.create(null);

  function getWidgetFloatId(key) {
    return key === 'market' ? MARKET_FLOAT_ID : `agy-context-ring-float-${key}`;
  }

  function getWidgetLayout(key) {
    const def = DEFAULT_WIDGET_LAYOUTS[key] || { mode: 'footer', xPct: 0.5, yPct: 0.92 };
    if (key === 'market' && !currentSettings.widgetLayouts?.market) {
      const mMode = currentSettings.marketPlacement || def.mode;
      const mPos = currentSettings.marketPos || def;
      return {
        mode: mMode,
        xPct: Number(mPos.xPct ?? def.xPct),
        yPct: Number(mPos.yPct ?? def.yPct),
      };
    }
    const entry = currentSettings.widgetLayouts?.[key];
    return {
      mode: entry?.mode || def.mode,
      xPct: Number(entry?.xPct ?? def.xPct),
      yPct: Number(entry?.yPct ?? def.yPct),
    };
  }

  function resolveWidgetCoords(key) {
    const layout = getWidgetLayout(key);
    if (layout.mode === 'top-center') return { xPct: 0.5, yPct: 0.012 };
    if (layout.mode === 'top-left') return { xPct: 0.24, yPct: 0.012 };
    if (layout.mode === 'top-right') return { xPct: 0.78, yPct: 0.012 };
    if (layout.mode === 'footer') {
      const def = DEFAULT_WIDGET_LAYOUTS[key] || { xPct: 0.5, yPct: 0.92 };
      return { xPct: def.xPct, yPct: 0.92 };
    }
    return {
      xPct: Math.max(0.02, Math.min(0.98, Number(layout.xPct ?? 0.5))),
      yPct: Math.max(0.005, Math.min(0.96, Number(layout.yPct ?? 0.012))),
    };
  }

  function patchWidgetLayout(key, nextEntry) {
    const cur = getWidgetLayout(key);
    const mergedEntry = {
      mode: nextEntry.mode || cur.mode,
      xPct: Number(nextEntry.xPct ?? cur.xPct),
      yPct: Number(nextEntry.yPct ?? cur.yPct),
    };
    const patch = {
      widgetLayouts: { [key]: mergedEntry },
    };
    if (key === 'market') {
      patch.marketPlacement = mergedEntry.mode;
      patch.marketPos = { xPct: mergedEntry.xPct, yPct: mergedEntry.yPct };
    }
    applySettingPatch(patch);
  }

  function positionFloatingHostAtCoords(floatHost, coords) {
    if (!floatHost || floatHost.classList.contains('is-dragging')) return;
    const vw = Math.max(320, window.innerWidth || 1280);
    const vh = Math.max(240, window.innerHeight || 800);
    const w = floatHost.offsetWidth || 100;
    const h = floatHost.offsetHeight || 26;
    const left = Math.max(8, Math.min(vw - w - 8, Math.round(coords.xPct * vw - w / 2)));
    const top = Math.max(4, Math.min(vh - h - 4, Math.round(coords.yPct * vh)));
    floatHost.style.left = `${left}px`;
    floatHost.style.top = `${top}px`;
  }

  function repositionAllFloatingHosts() {
    for (const meta of WIDGET_LAYOUT_META) {
      const el = document.getElementById(getWidgetFloatId(meta.key));
      if (el) positionFloatingHostAtCoords(el, resolveWidgetCoords(meta.key));
    }
  }

  function resolvePrimaryComposerFooter() {
    if (activeFooterEl && document.body?.contains(activeFooterEl) && isElementVisible(activeFooterEl)) {
      return activeFooterEl;
    }
    if (lastOpenedFooterEl && document.body?.contains(lastOpenedFooterEl) && isElementVisible(lastOpenedFooterEl)) {
      return lastOpenedFooterEl;
    }
    const footers = document.body ? Array.from(document.body.getElementsByClassName('agy-composer-footer')) : [];
    return footers.find((el) => isElementVisible(el)) || footers[0] || null;
  }

  function findComposerFooterAtPoint(clientX, clientY) {
    if (!document.body) return null;
    const footers = Array.from(document.body.getElementsByClassName('agy-composer-footer'));
    for (const f of footers) {
      if (!isElementVisible(f) || typeof f.getBoundingClientRect !== 'function') continue;
      const r = f.getBoundingClientRect();
      if (clientX >= r.left - 8 && clientX <= r.right + 8 && clientY >= r.top - 16 && clientY <= r.bottom + 14) {
        return f;
      }
    }
    return null;
  }

  function isWidgetClickSuppressed(key) {
    return Date.now() < Number(widgetDragSuppressUntil[key] || 0);
  }

  function attachUniversalWidgetDrag(dragEl, key, { isFloating = false } = {}) {
    if (!dragEl || dragEl.dataset.crDragBound === `${key}:${isFloating ? 1 : 0}`) return;
    dragEl.dataset.crDragBound = `${key}:${isFloating ? 1 : 0}`;
    const meta = WIDGET_LAYOUT_META.find((m) => m.key === key) || { label: key };

    dragEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (currentSettings.lockWidgetPositions !== false) return;
      const startX = e.clientX;
      const startY = e.clientY;
      const floatHost = isFloating ? document.getElementById(getWidgetFloatId(key)) : null;
      const origRect = floatHost?.getBoundingClientRect?.() || dragEl.getBoundingClientRect?.() || { left: startX, top: startY };
      let moved = false;
      let lastCoords = null;
      let hoveredFooter = null;

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!moved && Math.hypot(dx, dy) < 6) return;
        moved = true;
        hideQuotaTip();
        closePopoverNow();

        const vw = Math.max(320, window.innerWidth || 1280);
        const vh = Math.max(240, window.innerHeight || 800);

        hoveredFooter = findComposerFooterAtPoint(ev.clientX, ev.clientY);
        if (document.body) {
          for (const f of Array.from(document.body.getElementsByClassName('agy-composer-footer'))) {
            f.classList.toggle('cr-footer-drop-target', f === hoveredFooter);
          }
        }

        if (floatHost) {
          floatHost.classList.add('is-dragging');
          const w = floatHost.offsetWidth || 100;
          const h = floatHost.offsetHeight || 26;
          const left = Math.max(8, Math.min(vw - w - 8, origRect.left + dx));
          const top = Math.max(4, Math.min(vh - h - 4, origRect.top + dy));
          floatHost.style.left = `${Math.round(left)}px`;
          floatHost.style.top = `${Math.round(top)}px`;
          lastCoords = {
            xPct: Math.max(0.02, Math.min(0.98, Math.round(((left + w / 2) / vw) * 1000) / 1000)),
            yPct: Math.max(0.005, Math.min(0.96, Math.round((top / vh) * 1000) / 1000)),
          };
        } else {
          let ghost = document.getElementById(DRAG_GHOST_ID);
          if (!ghost && document.body) {
            ghost = document.createElement('div');
            ghost.id = DRAG_GHOST_ID;
            document.body.appendChild(ghost);
          }
          if (ghost) {
            ghost.textContent = hoveredFooter ? `${meta.label} · 松手放回底栏` : `${meta.label} · 自由放置`;
            ghost.style.left = `${Math.round(ev.clientX)}px`;
            ghost.style.top = `${Math.round(ev.clientY)}px`;
          }
          lastCoords = {
            xPct: Math.max(0.02, Math.min(0.98, Math.round((ev.clientX / vw) * 1000) / 1000)),
            yPct: Math.max(0.005, Math.min(0.96, Math.round(((ev.clientY - 12) / vh) * 1000) / 1000)),
          };
        }
      };

      const onEnd = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onEnd);
        window.removeEventListener('pointercancel', onEnd);
        document.getElementById(DRAG_GHOST_ID)?.remove();
        if (document.body) {
          for (const f of Array.from(document.body.getElementsByClassName('agy-composer-footer'))) {
            f.classList.remove('cr-footer-drop-target');
          }
        }
        if (floatHost) floatHost.classList.remove('is-dragging');
        if (moved && lastCoords) {
          widgetDragSuppressUntil[key] = Date.now() + 280;
          if (hoveredFooter) {
            patchWidgetLayout(key, { mode: 'footer', xPct: meta.xPct ?? 0.5, yPct: 0.92 });
          } else {
            patchWidgetLayout(key, { mode: 'custom', xPct: lastCoords.xPct, yPct: lastCoords.yPct });
          }
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onEnd);
      window.addEventListener('pointercancel', onEnd);
    });
  }

  function ensureFloatingHostElement(key, createContentFn) {
    if (!document.body) return null;
    const floatId = getWidgetFloatId(key);
    let floatHost = document.getElementById(floatId);
    if (!floatHost) {
      floatHost = document.createElement('div');
      floatHost.id = floatId;
      floatHost.className = `${key === 'market' ? '' : FLOAT_HOST_CLASS} no-focus-agent-input notranslate`.trim();
      floatHost.setAttribute('data-testid', `context-ring-float-${key}`);
      floatHost.setAttribute('translate', 'no');
      floatHost.appendChild(createContentFn());
      document.body.appendChild(floatHost);
    }
    floatHost.classList.toggle('is-dark', isDarkTheme());
    positionFloatingHostAtCoords(floatHost, resolveWidgetCoords(key));
    return floatHost;
  }

  /**
   * 创建或更新 W / H 双圆环额度徽章（支持底栏内与顶部/自由悬浮态）
   */
  function createQuotaHostNode(isFloating) {
    const el = document.createElement('div');
    el.className = `${QUOTA_HOST_CLASS} cr-quota-pair no-focus-agent-input`;
    el.setAttribute('data-testid', 'context-ring-quota-badges');
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '-1');
    el.addEventListener('mouseenter', () => {
      const fam = el.dataset.quotaFamily || '';
      if (fam) showQuotaTip(el, fam);
    });
    el.addEventListener('mouseleave', () => {
      hideQuotaTip();
    });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isWidgetClickSuppressed('quota')) return;
      const targetFooter = resolvePrimaryComposerFooter();
      void ensureQuotaSummaryFresh(true, targetFooter).then(() => {
        const fam = el.dataset.quotaFamily || '';
        if (fam && el.matches?.(':hover')) {
          showQuotaTip(el, fam);
        }
      });
    });
    attachUniversalWidgetDrag(el, 'quota', { isFloating });
    return el;
  }

  function mountOrUpdateFooterQuota(footerEl, fallbackModelLabel = '') {
    let quotaHostEl = footerEl.querySelector(`.${QUOTA_HOST_CLASS}`);
    const floatId = getWidgetFloatId('quota');
    const isFloating = getWidgetLayout('quota').mode !== 'footer';

    if (!currentSettings.enabled || currentSettings.showFooterQuota === false) {
      if (quotaHostEl) quotaHostEl.remove();
      document.getElementById(floatId)?.remove();
      return;
    }

    let renderTarget = null;
    if (isFloating) {
      if (quotaHostEl) quotaHostEl.remove();
      const floatHost = ensureFloatingHostElement('quota', () => createQuotaHostNode(true));
      renderTarget = floatHost?.querySelector(`.${QUOTA_HOST_CLASS}`) || null;
    } else {
      document.getElementById(floatId)?.remove();
      const { targetContainer, anchor } = resolveFooterLeftFlexAnchor(footerEl);
      if (!targetContainer) return;
      if (!quotaHostEl) {
        quotaHostEl = createQuotaHostNode(false);
      }
      if (anchor && anchor.parentElement === targetContainer) {
        const childrenArr = Array.from(targetContainer.children || []);
        const anchorIdx = childrenArr.indexOf(anchor);
        const currentIdx = childrenArr.indexOf(quotaHostEl);
        const needsMove = quotaHostEl.parentElement !== targetContainer || (anchorIdx >= 0 && currentIdx < anchorIdx);
        if (needsMove) {
          let insertIdx = anchorIdx + 1;
          while (insertIdx < childrenArr.length && childrenArr[insertIdx]?.hasAttribute?.('data-agy-powertools-root')) {
            insertIdx++;
          }
          const refNode = insertIdx < childrenArr.length ? childrenArr[insertIdx] : null;
          targetContainer.insertBefore(quotaHostEl, refNode);
        }
      } else if (quotaHostEl.parentElement !== targetContainer) {
        targetContainer.appendChild(quotaHostEl);
      }
      renderTarget = quotaHostEl;
    }

    if (!renderTarget) return;
    const familyName = resolveFooterModelFamily(footerEl, fallbackModelLabel);
    const dark = isDarkTheme();
    const renderSig = `${familyName}|${quotaCacheVersion}|${dark ? 1 : 0}`;
    if (renderTarget.dataset.renderSig !== renderSig) {
      renderTarget.dataset.renderSig = renderSig;
      renderTarget.dataset.quotaFamily = familyName;
      const qVis = buildQuotaPairVisual(familyName, 16, dark);
      renderTarget.innerHTML = qVis.html;
      renderTarget.setAttribute(
        'aria-label',
        qVis.tooltip ? `${familyName} ${qVis.tooltip}` : `${familyName || '当前模型'} 额度`
      );
    }
    if (isFloating) {
      const floatHost = document.getElementById(floatId);
      if (floatHost) floatHost.style.display = renderTarget.innerHTML ? 'inline-flex' : 'none';
    }
  }

  function createSpeedHostNode(isFloating) {
    const el = document.createElement('div');
    el.className = `${SPEED_HOST_CLASS} no-focus-agent-input`;
    el.setAttribute('data-testid', 'context-ring-speed-badge');
    el.addEventListener('mouseenter', () => {
      if (el._speedData) {
        showSpeedTip(el, el._speedData);
      }
    });
    el.addEventListener('mouseleave', () => {
      hideQuotaTip();
    });
    attachUniversalWidgetDrag(el, 'speed', { isFloating });
    return el;
  }

  /**
   * 挂载或更新实时生成速度胶囊（支持底栏内与顶部/自由悬浮态）
   */
  function mountOrUpdateFooterSpeed(footerEl, usageData) {
    let speedHostEl = footerEl.querySelector(`.${SPEED_HOST_CLASS}`);
    const floatId = getWidgetFloatId('speed');
    const isFloating = getWidgetLayout('speed').mode !== 'footer';

    if (!currentSettings.enabled || currentSettings.showFooterSpeed === false) {
      if (speedHostEl) speedHostEl.remove();
      document.getElementById(floatId)?.remove();
      return;
    }

    let renderTarget = null;
    if (isFloating) {
      if (speedHostEl) speedHostEl.remove();
      const floatHost = ensureFloatingHostElement('speed', () => createSpeedHostNode(true));
      renderTarget = floatHost?.querySelector(`.${SPEED_HOST_CLASS}`) || null;
    } else {
      document.getElementById(floatId)?.remove();
      const { targetContainer, anchor } = resolveFooterLeftFlexAnchor(footerEl);
      if (!targetContainer) return;
      if (!speedHostEl) {
        speedHostEl = createSpeedHostNode(false);
      }
      const quotaHostEl = footerEl.querySelector(`.${QUOTA_HOST_CLASS}`);
      const refAnchor =
        quotaHostEl && quotaHostEl.parentElement === targetContainer
          ? quotaHostEl
          : anchor && anchor.parentElement === targetContainer
            ? anchor
            : null;
      if (refAnchor) {
        const childrenArr = Array.from(targetContainer.children || []);
        const refIdx = childrenArr.indexOf(refAnchor);
        const currentIdx = childrenArr.indexOf(speedHostEl);
        const needsMove = speedHostEl.parentElement !== targetContainer || (refIdx >= 0 && currentIdx < refIdx);
        if (needsMove) {
          let insertIdx = refIdx + 1;
          while (insertIdx < childrenArr.length && childrenArr[insertIdx]?.hasAttribute?.('data-agy-powertools-root')) {
            insertIdx++;
          }
          const nextNode = insertIdx < childrenArr.length ? childrenArr[insertIdx] : null;
          targetContainer.insertBefore(speedHostEl, nextNode);
        }
      } else if (speedHostEl.parentElement !== targetContainer) {
        targetContainer.appendChild(speedHostEl);
      }
      renderTarget = speedHostEl;
    }

    if (!renderTarget) return;
    const sp = usageData?.speed || null;
    renderTarget._speedData = sp;
    const hasSpeed = Boolean(sp && (sp.displayTps || sp.phase === 'warming'));
    const grade = hasSpeed && sp.grade ? String(sp.grade) : '';
    const textVal = hasSpeed ? (sp.displayTps ? `${sp.displayTps.toFixed(1)} tok/s` : '预热中') : '';
    const renderSig = `${textVal}|${grade}`;

    if (renderTarget.dataset.renderSig !== renderSig) {
      renderTarget.dataset.renderSig = renderSig;
      if (!textVal) {
        renderTarget.innerHTML = '';
        renderTarget.removeAttribute?.('data-grade');
        renderTarget.removeAttribute?.('aria-label');
      } else {
        if (grade) renderTarget.setAttribute('data-grade', grade);
        else renderTarget.removeAttribute?.('data-grade');
        renderTarget.innerHTML = `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8.5" r="5.5"/><path d="M8 8.5L10.8 5.7"/><path d="M6.2 2h3.6"/></svg><span>${escapeHtml(textVal)}</span>`;
        renderTarget.setAttribute('aria-label', `生成速度 ${textVal}${grade ? ` (${grade})` : ''}`);
      }
    }
    if (isFloating) {
      const floatHost = document.getElementById(floatId);
      if (floatHost) floatHost.style.display = textVal ? 'inline-flex' : 'none';
    }
  }

  function createPlanningHostNode(isFloating) {
    const el = document.createElement('div');
    el.className = `${PLANNING_HOST_CLASS} no-focus-agent-input notranslate`;
    el.setAttribute('data-testid', 'context-ring-planning-host');
    el.setAttribute('translate', 'no');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cr-plan-pill-btn notranslate';
    btn.setAttribute('data-testid', 'context-ring-planning-toggle');
    btn.setAttribute('translate', 'no');
    btn.innerHTML =
      '<span class="cr-plan-pill-dot" aria-hidden="true"></span>' +
      '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="2" width="11" height="12" rx="2"/><path d="M5.5 5.5h5"/><path d="M5.5 8.5h5"/><path d="M5.5 11.2h3"/></svg>' +
      '<span class="cr-plan-pill-label" translate="no">Planning</span>';
    el.appendChild(btn);

    btn.addEventListener('mouseenter', () => {
      showPlanningTip(btn, el.dataset.planCid || '');
    });
    btn.addEventListener('mouseleave', () => {
      hideQuotaTip();
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isWidgetClickSuppressed('planning') || btn.disabled) return;
      const targetFooter = resolvePrimaryComposerFooter();
      btn.disabled = true;
      void togglePlanningModeForFooter(targetFooter).finally(() => {
        btn.disabled = false;
        if (btn.matches?.(':hover')) {
          showPlanningTip(btn, el.dataset.planCid || '');
        }
      });
    });
    attachUniversalWidgetDrag(btn, 'planning', { isFloating });
    return el;
  }

  /**
   * 挂载或更新 Planning 模式切换胶囊（支持底栏内与顶部/自由悬浮态）
   */
  function mountOrUpdateFooterPlanning(footerEl, activeCid = '') {
    let planHostEl = footerEl.querySelector(`.${PLANNING_HOST_CLASS}`);
    const floatId = getWidgetFloatId('planning');
    const isFloating = getWidgetLayout('planning').mode !== 'footer';

    if (!currentSettings.enabled || currentSettings.showFooterPlanning === false) {
      if (planHostEl) planHostEl.remove();
      document.getElementById(floatId)?.remove();
      return;
    }

    let renderTarget = null;
    if (isFloating) {
      if (planHostEl) planHostEl.remove();
      const floatHost = ensureFloatingHostElement('planning', () => createPlanningHostNode(true));
      renderTarget = floatHost?.querySelector(`.${PLANNING_HOST_CLASS}`) || null;
    } else {
      document.getElementById(floatId)?.remove();
      const { targetContainer, anchor } = resolveFooterLeftFlexAnchor(footerEl);
      if (!targetContainer) return;
      if (!planHostEl) {
        planHostEl = createPlanningHostNode(false);
      }
      const speedHostEl = footerEl.querySelector(`.${SPEED_HOST_CLASS}`);
      const quotaHostEl = footerEl.querySelector(`.${QUOTA_HOST_CLASS}`);
      const refAnchor =
        speedHostEl && speedHostEl.parentElement === targetContainer
          ? speedHostEl
          : quotaHostEl && quotaHostEl.parentElement === targetContainer
            ? quotaHostEl
            : anchor && anchor.parentElement === targetContainer
              ? anchor
              : null;
      if (refAnchor) {
        const childrenArr = Array.from(targetContainer.children || []);
        const refIdx = childrenArr.indexOf(refAnchor);
        const currentIdx = childrenArr.indexOf(planHostEl);
        const needsMove = planHostEl.parentElement !== targetContainer || (refIdx >= 0 && currentIdx < refIdx);
        if (needsMove) {
          let insertIdx = refIdx + 1;
          while (insertIdx < childrenArr.length && childrenArr[insertIdx]?.hasAttribute?.('data-agy-powertools-root')) {
            insertIdx++;
          }
          const nextNode = insertIdx < childrenArr.length ? childrenArr[insertIdx] : null;
          targetContainer.insertBefore(planHostEl, nextNode);
        }
      } else if (planHostEl.parentElement !== targetContainer) {
        targetContainer.appendChild(planHostEl);
      }
      renderTarget = planHostEl;
    }

    if (!renderTarget) return;
    const cleanCid = String(activeCid || '').trim();
    const isOn = isPlanningActiveForCid(cleanCid);
    const isPending = !cleanCid && isOn;
    const renderSig = `${cleanCid}|${isOn ? 1 : 0}|${isPending ? 1 : 0}|${planningStatus.error ? 1 : 0}`;
    if (renderTarget.dataset.renderSig !== renderSig) {
      renderTarget.dataset.renderSig = renderSig;
      renderTarget.dataset.planCid = cleanCid;
      const btn = renderTarget.querySelector('.cr-plan-pill-btn');
      const labelEl = renderTarget.querySelector('.cr-plan-pill-label');
      if (btn) {
        btn.setAttribute('data-active', isOn ? '1' : '0');
        btn.setAttribute('data-pending', isPending ? '1' : '0');
        btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
        btn.setAttribute(
          'aria-label',
          isPending
            ? 'Planning 模式已为新会话预挂起，点击取消'
            : isOn
              ? 'Planning 只读规划模式已开启，点击切回普通模式'
              : '开启当前会话的 Planning 只读规划模式'
        );
      }
      if (labelEl) {
        labelEl.textContent = 'Planning';
      }
    }
  }

  /**
   * 刷新页面上全部输入框底栏或悬浮层中的 W / H 额度双圆环
   */
  function refreshAllFooterQuotaBadges() {
    if (!document.body) return;
    const footers = Array.from(document.body.getElementsByClassName('agy-composer-footer'));
    for (const footerEl of footers) {
      if (!document.body.contains(footerEl)) continue;
      mountOrUpdateFooterQuota(footerEl);
    }
  }

  /**
   * 刷新页面上全部输入框底栏或悬浮层中的 Planning 模式切换胶囊
   */
  function refreshAllFooterPlanningBadges() {
    if (!document.body) return;
    const footers = Array.from(document.body.getElementsByClassName('agy-composer-footer'));
    for (const footerEl of footers) {
      if (!document.body.contains(footerEl)) continue;
      const ctx = extractComposerContext(footerEl);
      mountOrUpdateFooterPlanning(footerEl, ctx.conversationId);
    }
  }

  function resolveMarketPlacementCoords() {
    const mode = currentSettings.marketPlacement || 'top-center';
    if (mode === 'top-left') return { xPct: 0.24, yPct: 0.012 };
    if (mode === 'top-right') return { xPct: 0.78, yPct: 0.012 };
    if (mode === 'footer') return { xPct: 0.35, yPct: 0.93 };
    if (mode === 'custom' && currentSettings.marketPos) {
      return {
        xPct: Math.max(0.02, Math.min(0.98, Number(currentSettings.marketPos.xPct ?? 0.5))),
        yPct: Math.max(0.005, Math.min(0.96, Number(currentSettings.marketPos.yPct ?? 0.012))),
      };
    }
    return { xPct: 0.5, yPct: 0.012 };
  }

  function applyMarketPillVisual(hostEl) {
    const pinned = marketSnapshot?.pinned || marketSnapshot?.indices?.[0] || null;
    const scheme = marketSnapshot?.config?.colorScheme === 'intl' ? 'intl' : 'cn';
    const hasAlert = Array.isArray(marketSnapshot?.alerts) && marketSnapshot.alerts.length > 0;
    const chgVal = pinned?.changePct;
    const trend =
      chgVal === null || chgVal === undefined || chgVal === 0 ? 'flat' : chgVal > 0 ? 'up' : 'down';
    const shortName = pinned?.name
      ? pinned.name.replace(/指数|成指|主连/g, '').slice(0, 5)
      : 'A股/黄金';
    const textHtml = pinned && pinned.price !== null
      ? `${escapeHtml(shortName)} ${formatMarketPrice(pinned.price, pinned.price >= 1000 ? 0 : 2)} <span class="cr-mkt-pill-chg">${formatMarketPct(chgVal)}</span>`
      : 'A股/黄金';
    const renderSig = `${pinned?.secid || ''}|${pinned?.price ?? ''}|${chgVal ?? ''}|${scheme}|${hasAlert ? 1 : 0}`;
    if (hostEl.dataset.renderSig !== renderSig) {
      hostEl.dataset.renderSig = renderSig;
      const btn = hostEl.querySelector('.cr-market-pill-btn');
      const textEl = hostEl.querySelector('.cr-mkt-pill-text');
      if (btn) {
        btn.setAttribute('data-trend', trend);
        btn.setAttribute('data-intl', scheme === 'intl' ? '1' : '0');
        btn.setAttribute('data-alert', hasAlert ? '1' : '0');
        btn.setAttribute('aria-label', '打开 A股与黄金行情面板（可拖拽调整位置，右键切换置顶标的）');
      }
      if (textEl) {
        textEl.innerHTML = textHtml;
      }
    }
  }

  function createMarketPillButton(isFloating = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cr-market-pill-btn notranslate';
    btn.setAttribute('data-testid', 'context-ring-market-toggle');
    btn.setAttribute('translate', 'no');
    btn.innerHTML =
      '<span class="cr-mkt-alert-dot" aria-hidden="true"></span>' +
      '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12l4-4 3 2.5L14 4"/><path d="M11 4h3v3"/></svg>' +
      '<span class="cr-mkt-pill-text">A股/黄金</span>';

    btn.addEventListener('mouseenter', () => {
      showMarketTip(btn);
    });
    btn.addEventListener('mouseleave', () => {
      hideQuotaTip();
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isWidgetClickSuppressed('market')) return;
      hideQuotaTip();
      openSettingsPage('market');
    });
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      void cyclePinnedMarketSymbol();
    });
    attachUniversalWidgetDrag(btn, 'market', { isFloating });

    if (!marketSnapshot && !marketFetchInFlight) {
      setTimeout(() => {
        void ensureMarketSnapshotFresh(false);
      }, 120);
    }
    return btn;
  }

  /**
   * 挂载或更新顶部 / 自由悬浮态的 A股/黄金 行情胶囊
   */
  function mountOrUpdateFloatingMarket(previewCoords = null) {
    let floatHost = document.getElementById(MARKET_FLOAT_ID);
    const placeMode = getWidgetLayout('market').mode;
    if (!document.body || !currentSettings.enabled || currentSettings.showFooterMarket === false || (!previewCoords && placeMode === 'footer')) {
      if (floatHost) floatHost.remove();
      return;
    }

    if (!floatHost) {
      floatHost = document.createElement('div');
      floatHost.id = MARKET_FLOAT_ID;
      floatHost.className = 'no-focus-agent-input notranslate';
      floatHost.setAttribute('data-testid', 'context-ring-market-float');
      floatHost.setAttribute('translate', 'no');
      floatHost.appendChild(createMarketPillButton(true));
      document.body.appendChild(floatHost);
    }

    floatHost.classList.toggle('is-dark', isDarkTheme());
    applyMarketPillVisual(floatHost);
    positionFloatingHostAtCoords(floatHost, previewCoords || resolveWidgetCoords('market'));
  }

  /**
   * 在单个 .agy-composer-footer 或顶部悬浮层挂载/更新 A股/黄金行情胶囊
   */
  function mountOrUpdateFooterMarket(footerEl) {
    mountOrUpdateFloatingMarket();

    let mktHostEl = footerEl.querySelector(`.${MARKET_HOST_CLASS}`);
    const placeMode = getWidgetLayout('market').mode;
    if (!currentSettings.enabled || currentSettings.showFooterMarket === false || placeMode !== 'footer') {
      if (mktHostEl) mktHostEl.remove();
      return;
    }

    const { targetContainer, anchor } = resolveFooterLeftFlexAnchor(footerEl);
    if (!targetContainer) return;

    if (!mktHostEl) {
      mktHostEl = document.createElement('div');
      mktHostEl.className = `${MARKET_HOST_CLASS} no-focus-agent-input notranslate`;
      mktHostEl.setAttribute('data-testid', 'context-ring-market-host');
      mktHostEl.setAttribute('translate', 'no');
      mktHostEl.appendChild(createMarketPillButton(false));
    }

    const planHostEl = footerEl.querySelector(`.${PLANNING_HOST_CLASS}`);
    const speedHostEl = footerEl.querySelector(`.${SPEED_HOST_CLASS}`);
    const quotaHostEl = footerEl.querySelector(`.${QUOTA_HOST_CLASS}`);
    const refAnchor =
      planHostEl && planHostEl.parentElement === targetContainer
        ? planHostEl
        : speedHostEl && speedHostEl.parentElement === targetContainer
          ? speedHostEl
          : quotaHostEl && quotaHostEl.parentElement === targetContainer
            ? quotaHostEl
            : anchor && anchor.parentElement === targetContainer
              ? anchor
              : null;

    if (refAnchor) {
      const childrenArr = Array.from(targetContainer.children || []);
      const refIdx = childrenArr.indexOf(refAnchor);
      const currentIdx = childrenArr.indexOf(mktHostEl);
      const needsMove = mktHostEl.parentElement !== targetContainer || (refIdx >= 0 && currentIdx < refIdx);
      if (needsMove) {
        let insertIdx = refIdx + 1;
        while (insertIdx < childrenArr.length && childrenArr[insertIdx]?.hasAttribute?.('data-agy-powertools-root')) {
          insertIdx++;
        }
        const nextNode = insertIdx < childrenArr.length ? childrenArr[insertIdx] : null;
        targetContainer.insertBefore(mktHostEl, nextNode);
      }
    } else if (mktHostEl.parentElement !== targetContainer) {
      targetContainer.appendChild(mktHostEl);
    }

    applyMarketPillVisual(mktHostEl);
  }

  /**
   * 刷新页面上全部 A股/黄金行情胶囊（顶部悬浮态或底栏态）
   */
  function refreshAllFooterMarketBadges() {
    mountOrUpdateFloatingMarket();
    if (!document.body) return;
    const footers = Array.from(document.body.getElementsByClassName('agy-composer-footer'));
    for (const footerEl of footers) {
      if (!document.body.contains(footerEl)) continue;
      mountOrUpdateFooterMarket(footerEl);
    }
  }

  function createContextHostNode(isFloating) {
    const el = document.createElement('div');
    el.className = `${HOST_CLASS} no-focus-agent-input`;
    el.dataset.uid = String(++uidCounter);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cr-trigger-btn';
    btn.setAttribute('data-testid', 'context-ring-trigger');
    btn.setAttribute('aria-label', 'Context Ring 上下文占用');
    btn.innerHTML = `<span class="cr-graphic-slot"></span><span class="cr-pct-text">0%</span>`;
    el.appendChild(btn);

    btn.addEventListener('mouseenter', () => {
      const targetFooter = resolvePrimaryComposerFooter();
      if (targetFooter) openPopover(targetFooter, false);
    });
    btn.addEventListener('mouseleave', () => {
      if (!popoverPinned) schedulePopoverHide();
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isWidgetClickSuppressed('context')) return;
      const targetFooter = resolvePrimaryComposerFooter();
      const pop = document.getElementById(POPOVER_ID);
      if (pop?.classList.contains('is-open') && popoverPinned && activeFooterEl === targetFooter) {
        closePopoverNow();
      } else if (targetFooter) {
        openPopover(targetFooter, true);
      }
    });
    attachUniversalWidgetDrag(btn, 'context', { isFloating });
    return el;
  }

  /**
   * 挂载或更新 Context Ring 主监控图标（支持底栏内与顶部/自由悬浮态）
   */
  function mountOrUpdateFooter(footerEl, usageData, activeModelLabel = '', activeCid = '') {
    let hostEl = footerEl.querySelector(`.${HOST_CLASS}`);
    const floatId = getWidgetFloatId('context');
    const isFloating = getWidgetLayout('context').mode !== 'footer';

    if (!currentSettings.enabled) {
      if (hostEl) hostEl.remove();
      document.getElementById(floatId)?.remove();
      mountOrUpdateFooterQuota(footerEl, activeModelLabel);
      mountOrUpdateFooterSpeed(footerEl, null);
      mountOrUpdateFooterPlanning(footerEl, activeCid);
      mountOrUpdateFooterMarket(footerEl);
      return false;
    }

    let renderTarget = null;
    if (isFloating) {
      if (hostEl) hostEl.remove();
      const floatHost = ensureFloatingHostElement('context', () => createContextHostNode(true));
      renderTarget = floatHost?.querySelector(`.${HOST_CLASS}`) || null;
    } else {
      document.getElementById(floatId)?.remove();
      if (!hostEl) {
        hostEl = createContextHostNode(false);
      }
      const children = footerEl.children;
      const targetContainer =
        currentSettings.placement === 'left' && children[0]
          ? children[0]
          : children[children.length - 1] || footerEl;
      if (hostEl.parentElement !== targetContainer) {
        if (currentSettings.placement === 'left') {
          targetContainer.appendChild(hostEl);
        } else {
          targetContainer.insertBefore(hostEl, targetContainer.firstChild || null);
        }
      }
      renderTarget = hostEl;
    }

    if (renderTarget) {
      const resolvedLimit = resolveEffectiveLimitForUi(usageData, usageData?.modelName || '');
      const limit = resolvedLimit.limit;
      const total = Number(usageData?.totalTokens || 0);
      const hitRate = Number(usageData?.cacheHitRate || 0);
      const pct = limit > 0 ? (total / limit) * 100 : 0;
      const colors = resolveThemeColors(pct);

      const btn = renderTarget.querySelector('.cr-trigger-btn');
      btn.dataset.level = colors.level;
      btn.classList.toggle('cr-anim-on', Boolean(currentSettings.animateEffects));
      btn.classList.remove('is-thinking');

      const uid = renderTarget.dataset.uid || '1';
      const renderSig = [
        currentSettings.styleMode,
        currentSettings.palette,
        currentSettings.showPercentText ? 1 : 0,
        currentSettings.animateEffects ? 1 : 0,
        pct.toFixed(1),
        hitRate.toFixed(0),
        isDarkTheme() ? 1 : 0,
      ].join('|');

      if (renderTarget.dataset.renderSig !== renderSig) {
        renderTarget.dataset.renderSig = renderSig;
        const slot = btn.querySelector('.cr-graphic-slot');
        const pctText = btn.querySelector('.cr-pct-text');
        slot.innerHTML = buildShapeSvg(currentSettings.styleMode, pct, hitRate, colors, uid, 20);
        pctText.textContent = pct <= 0 ? '0%' : pct >= 10 ? `${Math.round(pct)}%` : `${pct.toFixed(1)}%`;
        pctText.style.display = currentSettings.showPercentText ? '' : 'none';
      }
    }

    mountOrUpdateFooterQuota(footerEl, activeModelLabel || usageData?.modelName || '');
    mountOrUpdateFooterSpeed(footerEl, usageData);
    mountOrUpdateFooterPlanning(footerEl, activeCid);
    mountOrUpdateFooterMarket(footerEl);

    return true;
  }

  /**
   * 扫描页面上全部输入框底栏并刷新上下文统计（使用 getElementsByClassName 规避其他插件对 querySelectorAll 的劫持）
   */
  let remoteFetchInFlight = false;
  async function syncAllComposerFooters(fetchRemote = true) {
    if (!document.body) return;
    ensureStylesInjected();
    syncStreamThinkingAnimations();

    const footers = Array.from(document.body.getElementsByClassName('agy-composer-footer'));
    let mountedCount = 0;
    let visibleDetectedCid = '';
    let hasVisibleFooter = false;
    let fallbackDetectedCid = '';
    let needsImmediateRemoteFetch = false;

    for (const footerEl of footers) {
      if (!document.body.contains(footerEl)) continue;
      const initialCtx = extractComposerContext(footerEl);
      let activeCid = initialCtx.conversationId;
      let activeModel = initialCtx.modelLabel;

      if (activeCid) {
        if (fetchRemote && currentSettings.enabled) {
          const resp = await callHostRpc('usage.get', { conversationId: activeCid, modelName: activeModel });
          if (resp && resp.ok && resp.usage) {
            const respCid = String(resp.usage.conversationId || '').trim();
            if (!respCid || respCid === activeCid) {
              let mergedUsage = resp.usage;
              if (!mergedUsage.speed) {
                const prev = usageCache.get(activeCid);
                const seed = window.__CONTEXT_RING_SEED_USAGE__;
                const fallbackSpeed =
                  prev?.speed ||
                  (seed && seed.conversationId === activeCid ? seed.speed : null) ||
                  null;
                if (fallbackSpeed) {
                  mergedUsage = Object.assign({}, mergedUsage, { speed: fallbackSpeed });
                }
              }
              usageCache.set(activeCid, mergedUsage);
            }
            if (resp.settings) {
              currentSettings = Object.assign({}, currentSettings, resp.settings, {
                styleMode: normalizeWidgetStyle(resp.settings.styleMode ?? currentSettings.styleMode),
                modelContextLimits:
                  resp.settings.modelContextLimits && typeof resp.settings.modelContextLimits === 'object'
                    ? Object.assign({}, resp.settings.modelContextLimits)
                    : Object.assign({}, currentSettings.modelContextLimits || {}),
              });
            }
            if (resp.rehydrate && typeof resp.rehydrate === 'object') {
              rehydrateStatus = Object.assign({}, rehydrateStatus, resp.rehydrate);
            }
            if (resp.planning && typeof resp.planning === 'object') {
              planningStatus = Object.assign({}, planningStatus, resp.planning, {
                activeSessionIds: Array.isArray(resp.planning.activeSessionIds) ? resp.planning.activeSessionIds.slice() : [],
              });
              planningBootFetched = true;
              if (planningStatus.hasNativePlanPrompt) nativePlanPromptSynced = true;
            }
          } else if (!usageCache.has(activeCid) && window.__CONTEXT_RING_SEED_USAGE__) {
            const seed = window.__CONTEXT_RING_SEED_USAGE__;
            if (seed && seed.conversationId && seed.conversationId === activeCid) {
              usageCache.set(activeCid, seed);
            }
          }

          // RPC 异步返回后重新核验当前输入框会话 ID，防止切换会话瞬间旧请求回写覆盖新空白窗口
          if (!document.body.contains(footerEl)) continue;
          const latestCtx = extractComposerContext(footerEl);
          activeCid = latestCtx.conversationId;
          activeModel = latestCtx.modelLabel || activeModel;
        } else if (currentSettings.enabled && !usageCache.has(activeCid)) {
          needsImmediateRemoteFetch = true;
        }
      } else if (fetchRemote && currentSettings.enabled) {
        const planResp = await callHostRpc('planning.get', {});
        if (planResp && planResp.ok && planResp.planning && typeof planResp.planning === 'object') {
          planningStatus = Object.assign({}, planningStatus, planResp.planning, {
            activeSessionIds: Array.isArray(planResp.planning.activeSessionIds) ? planResp.planning.activeSessionIds.slice() : [],
          });
          planningBootFetched = true;
          if (planningStatus.hasNativePlanPrompt) nativePlanPromptSynced = true;
        }
      }

      if (currentSettings.enabled && !nativePlanPromptSynced) {
        maybeSyncNativePlanPrompt(footerEl);
      }

      const visible = isElementVisible(footerEl);
      if (visible) {
        if (!hasVisibleFooter) {
          hasVisibleFooter = true;
          visibleDetectedCid = activeCid;
        } else if (!visibleDetectedCid && activeCid) {
          visibleDetectedCid = activeCid;
        }
      } else if (!fallbackDetectedCid && activeCid) {
        fallbackDetectedCid = activeCid;
      }

      // 空白新会话（activeCid 为空）严格渲染 0%，绝不读取任何缓存或历史会话
      const renderUsage = activeCid
        ? usageCache.get(activeCid) || createEmptyWidgetUsage(activeModel)
        : createEmptyWidgetUsage(activeModel);
      if (mountOrUpdateFooter(footerEl, renderUsage, activeModel, activeCid)) {
        mountedCount++;
      }
      if (fetchRemote && currentSettings.enabled) {
        void ensureQuotaSummaryFresh(false, footerEl);
      }
    }

    let detectedCid = hasVisibleFooter ? visibleDetectedCid : fallbackDetectedCid;
    if (!detectedCid && !hasVisibleFooter) {
      const match = String(location.pathname || '').match(/^\/c\/([a-zA-Z0-9_-]{8,128})/);
      if (match) detectedCid = match[1];
    }

    window.__CONTEXT_RING_MOUNTED_COUNT__ = mountedCount;
    window.__CONTEXT_RING_ACTIVE_CID__ = detectedCid;

    if (activeFooterEl && !document.body.contains(activeFooterEl)) {
      closePopoverNow();
    } else if (activeFooterEl) {
      renderPopoverData(activeFooterEl, false);
    }
    syncStreamThinkingAnimations();
    if (isSettingsModalOpen() && settingsPreviewPct === null) {
      renderSettingsPageContent();
    }

    if (needsImmediateRemoteFetch && !fetchRemote && !remoteFetchInFlight) {
      remoteFetchInFlight = true;
      void syncAllComposerFooters(true).finally(() => {
        remoteFetchInFlight = false;
      });
    }
  }

  // 点击外部空白处关闭已固定的详情卡片
  function onDocumentPointerDown(e) {
    const pop = document.getElementById(POPOVER_ID);
    if (!pop || !pop.classList.contains('is-open')) return;
    if (pop.contains(e.target) || e.target.closest(`.${HOST_CLASS}`) || e.target.closest(`#${getWidgetFloatId('context')}`)) return;
    closePopoverNow();
  }

  // 按 Esc 快速退出设置页、模型下拉菜单或悬浮卡片
  function onDocumentKeyDown(e) {
    if (e.key !== 'Escape') return;
    if (isSettingsModalOpen()) {
      closeSettingsPage();
      return;
    }
    const pop = document.getElementById(POPOVER_ID);
    const stepMenu = pop?.querySelector('[data-role="step-menu"]');
    if (stepMenu?.classList.contains('is-open')) {
      closeStepMenu(pop);
      return;
    }
    const modelMenu = pop?.querySelector('[data-role="model-menu"]');
    if (modelMenu?.classList.contains('is-open')) {
      closeModelMenu(pop);
      return;
    }
    if (activeFooterEl) {
      closePopoverNow();
    }
  }

  function onRouteNavigation() {
    void syncAllComposerFooters(true);
  }

  function onWindowResize() {
    repositionAllFloatingHosts();
  }

  document.addEventListener('pointerdown', onDocumentPointerDown);
  document.addEventListener('keydown', onDocumentKeyDown);
  window.addEventListener('popstate', onRouteNavigation);
  window.addEventListener('hashchange', onRouteNavigation);
  window.addEventListener('resize', onWindowResize);

  let domSyncTimer = null;
  const domObserver = new MutationObserver((records) => {
    if (isMutatingStreamThink) return;
    // 忽略本插件自身弹窗、卡片、流内动画宿主和按钮内部的 DOM 变动，避免连锁触发全页扫描
    const hasExternalMutation = records.some((rec) => {
      const target = rec.target;
      if (!target || target.nodeType !== 1) return false;
      const isStreamAnimOnly =
        (rec.addedNodes?.length || rec.removedNodes?.length) &&
        Array.from(rec.addedNodes || []).every(
          (n) =>
            n.nodeType === 1 &&
            (n.classList?.contains(STREAM_THINK_HOST_CLASS) ||
              n.classList?.contains(PET_IDLE_HOST_CLASS) ||
              n.classList?.contains(LONG_THINK_MEDAL_CLASS))
        ) &&
        Array.from(rec.removedNodes || []).every(
          (n) =>
            n.nodeType === 1 &&
            (n.classList?.contains(STREAM_THINK_HOST_CLASS) ||
              n.classList?.contains(PET_IDLE_HOST_CLASS) ||
              n.classList?.contains(LONG_THINK_MEDAL_CLASS))
        );
      if (isStreamAnimOnly) return false;
      if (
        target.closest?.(`#${SETTINGS_MODAL_ID}`) ||
        target.closest?.(`#${POPOVER_ID}`) ||
        target.closest?.(`#${MARKET_FLOAT_ID}`) ||
        target.closest?.(`#${DRAG_GHOST_ID}`) ||
        target.closest?.(`.${FLOAT_HOST_CLASS}`) ||
        target.closest?.(`.${STREAM_THINK_HOST_CLASS}`) ||
        target.closest?.(`.${PET_IDLE_HOST_CLASS}`) ||
        target.closest?.(`.${LONG_THINK_MEDAL_CLASS}`) ||
        target.closest?.(`.${HOST_CLASS}`) ||
        target.closest?.(`.${QUOTA_HOST_CLASS}`) ||
        target.closest?.(`.${SPEED_HOST_CLASS}`) ||
        target.closest?.(`.${PLANNING_HOST_CLASS}`) ||
        target.closest?.(`.${MARKET_HOST_CLASS}`)
      ) {
        return false;
      }
      return true;
    });
    if (!hasExternalMutation || domSyncTimer) return;
    domSyncTimer = setTimeout(() => {
      domSyncTimer = null;
      void syncAllComposerFooters(false);
    }, 180);
  });

  if (document.body) {
    domObserver.observe(document.body, { childList: true, subtree: true });
  }

  const pollInterval = setInterval(() => {
    void syncAllComposerFooters(true);
  }, 2600);

  const marketPollInterval = setInterval(() => {
    const modalOpenMarket = isSettingsModalOpen() && activeSettingsTab === 'market';
    if (currentSettings.enabled && (currentSettings.showFooterMarket !== false || modalOpenMarket)) {
      void ensureMarketSnapshotFresh(false);
      if (modalOpenMarket) {
        void loadMarketDetailIntoModal(marketSelectedSecid, marketSelectedRange);
      }
    }
  }, 6000);

  void syncAllComposerFooters(true);
  mountOrUpdateFloatingMarket();
  setTimeout(() => {
    const firstFooter = document.body && document.body.getElementsByClassName('agy-composer-footer')[0];
    if (firstFooter) {
      void ensureQuotaSummaryFresh(false, firstFooter);
      void ensureAvailableModelsFresh(firstFooter);
    }
  }, 400);

  /**
   * 暴露给 Sidecar 面板远程调用的一键执行 /compact 入口
   */
  window.__CONTEXT_RING_TRIGGER_COMPACT__ = async function triggerCompactFromHost() {
    const targetFooter =
      activeFooterEl ||
      lastOpenedFooterEl ||
      (document.body && document.body.getElementsByClassName('agy-composer-footer')[0]) ||
      null;
    return executeCompactCommand(targetFooter);
  };

  /**
   * 暴露给 Sidecar / 桌面悬浮条调用的一键切换会话入口
   */
  window.__CONTEXT_RING_NAVIGATE_CONVERSATION__ = async function navigateConversationFromHost(targetCid) {
    const cid = String(targetCid || '').trim();
    if (!cid) return { ok: false, error: '空会话 ID' };
    try {
      const targetFooter =
        activeFooterEl ||
        lastOpenedFooterEl ||
        (document.body && document.body.getElementsByClassName('agy-composer-footer')[0]) ||
        null;
      const { router } = getConversationForkTools(targetFooter);
      if (router && typeof router.navigate === 'function') {
        await router.navigate({ to: `/c/${cid}` });
      } else {
        const directLink =
          'function' === typeof document.querySelector
            ? document.querySelector(`a[href="/c/${cid}"], [data-conversation-id="${cid}"] a, [data-conversation-id="${cid}"]`)
            : null;
        if (directLink && typeof directLink.click === 'function') {
          directLink.click();
        } else if (typeof history !== 'undefined' && typeof history.pushState === 'function') {
          history.pushState(null, '', `/c/${cid}`);
          window.dispatchEvent(new Event('popstate'));
        }
      }
      setTimeout(() => {
        void syncAllComposerFooters(true);
      }, 150);
      return { ok: true, cid };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  };

  /**
   * 完整清理函数（供热更新或插件卸载时无痕剥离所有 DOM 与事件）
   */
  window.__CONTEXT_RING_CLEANUP__ = function cleanupContextRing() {
    clearInterval(pollInterval);
    clearInterval(marketPollInterval);
    if (petBubbleTimer) clearTimeout(petBubbleTimer);
    if (domSyncTimer) clearTimeout(domSyncTimer);
    if (marketSearchTimer) clearTimeout(marketSearchTimer);
    if (hidePopoverTimer) clearTimeout(hidePopoverTimer);
    if (previewRafId) cancelAnimationFrame(previewRafId);
    domObserver.disconnect();
    document.removeEventListener('pointerdown', onDocumentPointerDown);
    document.removeEventListener('keydown', onDocumentKeyDown);
    window.removeEventListener('popstate', onRouteNavigation);
    window.removeEventListener('hashchange', onRouteNavigation);
    window.removeEventListener('resize', onWindowResize);

    for (const item of pendingRpc.values()) {
      clearTimeout(item.timer);
    }
    pendingRpc.clear();

    document.getElementById(SETTINGS_MODAL_ID)?.remove();
    document.getElementById(DRAG_GHOST_ID)?.remove();
    for (const meta of WIDGET_LAYOUT_META) {
      document.getElementById(getWidgetFloatId(meta.key))?.remove();
    }
    document.getElementById(QUOTA_TIP_ID)?.remove();
    document.getElementById(POPOVER_ID)?.remove();
    document.getElementById(STYLE_TAG_ID)?.remove();
    if (document.body) {
      for (const el of Array.from(document.body.getElementsByClassName(HOST_CLASS))) {
        el.remove();
      }
      for (const el of Array.from(document.body.getElementsByClassName(QUOTA_HOST_CLASS))) {
        el.remove();
      }
      for (const el of Array.from(document.body.getElementsByClassName(SPEED_HOST_CLASS))) {
        el.remove();
      }
      for (const el of Array.from(document.body.getElementsByClassName(PLANNING_HOST_CLASS))) {
        el.remove();
      }
      for (const el of Array.from(document.body.getElementsByClassName(MARKET_HOST_CLASS))) {
        el.remove();
      }
      for (const el of Array.from(document.body.getElementsByClassName(STREAM_THINK_HOST_CLASS))) {
        el.remove();
      }
      for (const el of Array.from(document.body.getElementsByClassName(PET_IDLE_HOST_CLASS))) {
        el.remove();
      }
      for (const el of Array.from(document.body.getElementsByClassName(LONG_THINK_MEDAL_CLASS))) {
        el.remove();
      }
      for (const el of Array.from(document.body.getElementsByClassName(STEP_CHIP_ANIM_CLASS))) {
        el.classList.remove(STEP_CHIP_ANIM_CLASS);
      }
    }

    delete window.__CONTEXT_RING_TRIGGER_COMPACT__;
    delete window.__CONTEXT_RING_NAVIGATE_CONVERSATION__;
    delete window.__contextRingReceiveRehydrate;
    delete window.__contextRingReceivePlanning;
    delete window.__contextRingReceiveMarketConfig;
    window.__CONTEXT_RING_INSTALLED__ = false;
    window.__CONTEXT_RING_MOUNTED_COUNT__ = 0;
  };
})();
