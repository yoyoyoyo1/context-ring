/**
 * 生成右侧 Sidecar 实时监控与可视化样式工坊页面 HTML
 * 支持双页签：「实时与外观」（3 种形态 + 按模型上限 + 实时速度体检 + 压缩后防失忆开关）与「历史与费用」（多周期统计 + 12 周活跃热力图 + 预估 API 费用）
 */
export function renderSidecarDashboardHtml(options = {}) {
  const version = options.version || '1.0.0';

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Context Ring 上下文工坊</title>
  <script src="/preload.js"></script>
  <style>
    :root {
      --bg: #f8fafc;
      --card: #ffffff;
      --surface-soft: rgba(148, 163, 184, 0.09);
      --border: rgba(148, 163, 184, 0.24);
      --text: #0f172a;
      --muted: #64748b;
      --accent: #0ea5e9;
      --accent-soft: rgba(14, 165, 233, 0.12);
      --ok: #10b981;
      --warn: #f59e0b;
      --danger: #ef4444;
      --hm-0: rgba(148, 163, 184, 0.16);
      --hm-1: #bbf7d0;
      --hm-2: #4ade80;
      --hm-3: #16a34a;
      --hm-4: #15803d;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0f131a;
        --card: #171d27;
        --surface-soft: rgba(255, 255, 255, 0.045);
        --border: rgba(148, 163, 184, 0.16);
        --text: #f1f5f9;
        --muted: #94a3b8;
        --accent: #38bdf8;
        --accent-soft: rgba(56, 189, 248, 0.16);
        --hm-0: rgba(148, 163, 184, 0.12);
        --hm-1: #14532d;
        --hm-2: #166534;
        --hm-3: #22c55e;
        --hm-4: #4ade80;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 14px;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 13px;
      line-height: 1.5;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
      gap: 8px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 15px;
      font-weight: 700;
    }
    .ver {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--accent-soft);
      color: var(--accent);
    }
    .tab-bar {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px;
      padding: 3px;
      border-radius: 11px;
      background: var(--surface-soft);
      border: 1px solid var(--border);
      margin-bottom: 12px;
    }
    .tab-btn {
      border: none;
      background: transparent;
      color: var(--muted);
      font-size: 12px;
      font-weight: 600;
      padding: 6px 8px;
      border-radius: 8px;
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .tab-btn.active {
      background: var(--card);
      color: var(--text);
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
    }
    .tab-panel { display: none; }
    .tab-panel.active { display: block; }
    .banner {
      padding: 10px 12px;
      border-radius: 11px;
      border: 1px solid var(--border);
      background: var(--card);
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      display: inline-block;
      margin-right: 6px;
      background: var(--ok);
    }
    .status-dot.warn { background: var(--warn); }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 13px;
      padding: 13px;
      margin-bottom: 12px;
    }
    .card-title {
      font-size: 12.5px;
      font-weight: 700;
      margin: 0 0 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .hero-stage {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 4px 2px 10px;
    }
    .preview-box {
      width: 78px;
      height: 78px;
      border-radius: 16px;
      background: var(--accent-soft);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .hero-metrics {
      flex: 1;
      min-width: 0;
    }
    .big-pct {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 25px;
      font-weight: 800;
      line-height: 1.1;
    }
    .sub-line {
      color: var(--muted);
      font-size: 11.5px;
      margin-top: 4px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .stack-bar {
      display: flex;
      height: 8px;
      border-radius: 999px;
      overflow: hidden;
      background: rgba(148, 163, 184, 0.2);
      margin-top: 9px;
    }
    .seg-cache { background: #10b981; transition: width 0.3s ease; }
    .seg-input { background: #0ea5e9; transition: width 0.3s ease; }
    .seg-output { background: #8b5cf6; transition: width 0.3s ease; }
    .speed-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 10px;
      padding: 7px 10px;
      border-radius: 10px;
      background: var(--surface-soft);
      border: 1px solid var(--border);
      font-size: 11.5px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .speed-strip.is-hidden { display: none; }
    .speed-left {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 700;
    }
    .speed-meta {
      color: var(--muted);
      font-size: 11px;
    }
    .grade-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 6px;
      font-size: 10.5px;
      font-weight: 800;
      color: #fff;
      background: #10b981;
    }
    .grade-S { background: #059669; }
    .grade-A { background: #0ea5e9; }
    .grade-B { background: #6366f1; }
    .grade-C { background: #f59e0b; }
    .grade-D { background: #ef4444; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
      margin-top: 10px;
    }
    .kpi {
      padding: 8px 10px;
      border-radius: 10px;
      border: 1px solid var(--border);
    }
    .kpi-label {
      font-size: 11px;
      color: var(--muted);
    }
    .kpi-val {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 14px;
      font-weight: 700;
      margin-top: 2px;
    }
    .kpi-sub {
      font-size: 10.5px;
      color: var(--muted);
      margin-top: 2px;
    }
    .style-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 12px;
    }
    .opt-btn {
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text);
      padding: 10px 6px;
      border-radius: 11px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }
    .opt-btn:hover { border-color: var(--accent); }
    .opt-btn.active {
      border-color: var(--accent);
      background: var(--accent-soft);
      color: var(--accent);
    }
    .row-ctrl {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      padding: 8px 0;
      border-top: 1px solid var(--border);
      gap: 8px;
    }
    .pill-group {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .pill-btn {
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text);
      font-size: 11px;
      font-weight: 600;
      padding: 4px 9px;
      border-radius: 999px;
      cursor: pointer;
    }
    .pill-btn:hover { border-color: var(--accent); }
    .pill-btn.active {
      border-color: var(--accent);
      background: var(--accent-soft);
      color: var(--accent);
    }
    .pill-btn.ok-active {
      border-color: rgba(16, 185, 129, 0.5);
      background: rgba(16, 185, 129, 0.14);
      color: #059669;
    }
    @media (prefers-color-scheme: dark) {
      .pill-btn.ok-active { color: #6ee7b7; }
    }
    .model-limit-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 6px;
    }
    .model-limit-tag {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 11px;
      background: var(--surface-soft);
      border: 1px solid var(--border);
    }
    .model-limit-tag button {
      border: none;
      background: transparent;
      color: var(--muted);
      cursor: pointer;
      padding: 0 2px;
      font-weight: 700;
    }
    .rehydrate-note {
      font-size: 11.5px;
      color: var(--muted);
      margin-top: 6px;
      line-height: 1.45;
    }
    .rehydrate-warn {
      margin-top: 6px;
      padding: 6px 9px;
      border-radius: 8px;
      background: rgba(245, 158, 11, 0.12);
      color: #b45309;
      font-size: 11px;
    }
    @media (prefers-color-scheme: dark) {
      .rehydrate-warn { color: #fcd34d; }
    }
    .chart-bars {
      display: flex;
      align-items: flex-end;
      gap: 3px;
      height: 76px;
      padding-top: 8px;
    }
    .bar-col {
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
    .bar-in { background: #0ea5e9; }
    .bar-ca { background: #10b981; }
    .heatmap-wrap {
      display: grid;
      grid-template-columns: repeat(12, minmax(0, 1fr));
      gap: 4px;
      margin-top: 6px;
    }
    .hm-week {
      display: grid;
      grid-template-rows: repeat(7, 1fr);
      gap: 4px;
    }
    .hm-cell {
      width: 100%;
      aspect-ratio: 1 / 1;
      border-radius: 3px;
      background: var(--hm-0);
    }
    .hm-l1 { background: var(--hm-1); }
    .hm-l2 { background: var(--hm-2); }
    .hm-l3 { background: var(--hm-3); }
    .hm-l4 { background: var(--hm-4); }
    .hm-legend {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 8px;
      font-size: 11px;
      color: var(--muted);
    }
    .hm-scale {
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }
    .hm-swatch {
      width: 10px;
      height: 10px;
      border-radius: 2px;
      display: inline-block;
    }
    .model-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .model-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .model-row-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      gap: 8px;
    }
    .model-row-name {
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .model-row-val {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px;
      color: var(--muted);
      flex-shrink: 0;
    }
    .model-bar-track {
      height: 5px;
      border-radius: 999px;
      background: rgba(148, 163, 184, 0.18);
      overflow: hidden;
    }
    .model-bar-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #0ea5e9, #10b981);
    }
    .disclaimer {
      font-size: 11px;
      color: var(--muted);
      margin-top: 8px;
    }
    .hint-code {
      display: block;
      margin-top: 6px;
      padding: 6px 8px;
      border-radius: 7px;
      background: rgba(148, 163, 184, 0.14);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      word-break: break-all;
    }
    @keyframes waveSlide {
      0% { transform: translateX(0); }
      100% { transform: translateX(-28px); }
    }
    .anim-wave { animation: waveSlide 2.4s linear infinite; }
    .mkt-toolbar { display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px; }
    .mkt-search-wrap { position: relative; }
    .mkt-search-input {
      width: 100%; height: 31px; padding: 0 10px; border-radius: 9px;
      border: 1px solid var(--border); background: var(--surface-soft);
      color: var(--text); font-size: 12px; outline: none;
    }
    .mkt-search-input:focus { border-color: var(--accent); }
    .mkt-search-drop {
      position: absolute; left: 0; right: 0; top: 34px; z-index: 30;
      border-radius: 10px; border: 1px solid var(--border);
      background: var(--card); box-shadow: 0 12px 28px rgba(15, 23, 42, 0.2);
      max-height: 210px; overflow-y: auto; display: none;
    }
    .mkt-search-drop.is-open { display: block; }
    .mkt-search-item {
      display: flex; align-items: center; justify-content: space-between;
      gap: 8px; padding: 7px 10px; font-size: 11.5px;
      border-bottom: 1px solid var(--border); cursor: pointer;
    }
    .mkt-search-item:last-child { border-bottom: none; }
    .mkt-search-item:hover { background: var(--accent-soft); }
    .mkt-alert-banner {
      display: none; padding: 8px 10px; border-radius: 10px; margin-bottom: 10px;
      border: 1px solid rgba(245, 158, 11, 0.4); background: rgba(245, 158, 11, 0.12);
      font-size: 11.5px; gap: 6px; flex-wrap: wrap; align-items: center;
    }
    .mkt-alert-banner.is-open { display: flex; }
    .mkt-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
    .mkt-mini-card {
      border: 1px solid var(--border); background: var(--surface-soft);
      color: var(--text); border-radius: 10px; padding: 7px 9px;
      text-align: left; cursor: pointer;
    }
    .mkt-mini-card:hover { border-color: var(--accent); }
    .mkt-mini-card.active { border-color: var(--accent); background: var(--accent-soft); }
    .mkt-mini-head { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); }
    .mkt-mini-price {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 13.5px; font-weight: 800; margin-top: 2px;
    }
    .mkt-mini-chg {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px; font-weight: 700;
    }
    .mkt-watch-list { display: flex; flex-wrap: wrap; gap: 6px; }
    .mkt-watch-chip {
      display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px;
      border-radius: 9px; border: 1px solid var(--border); background: var(--surface-soft);
      font-size: 11.5px; cursor: pointer;
    }
    .mkt-watch-chip.active { border-color: var(--accent); background: var(--accent-soft); }
    .mkt-chip-act {
      border: none; background: transparent; color: var(--muted); cursor: pointer;
      padding: 0 2px; font-size: 11px;
    }
    .mkt-chip-act:hover { color: var(--text); }
    .mkt-chart-box {
      border: 1px solid var(--border); border-radius: 10px; padding: 7px;
      background: var(--surface-soft); margin: 8px 0;
    }
    .mkt-hover-tip {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10.5px; color: var(--muted); min-height: 15px; margin-bottom: 4px;
    }
    .mkt-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-bottom: 8px; }
    .mkt-metric { padding: 6px 7px; border-radius: 8px; background: var(--surface-soft); }
    .mkt-metric-k { font-size: 10px; color: var(--muted); }
    .mkt-metric-v {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px; font-weight: 700; margin-top: 1px;
    }
    .mkt-book {
      border: 1px solid var(--border); border-radius: 10px; padding: 7px 9px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px;
    }
    .mkt-book-row {
      position: relative; display: grid; grid-template-columns: 32px 1fr 54px;
      align-items: center; gap: 4px; padding: 2px 3px;
    }
    .mkt-book-bar {
      position: absolute; right: 0; top: 1px; bottom: 1px; border-radius: 3px;
      opacity: 0.16; pointer-events: none;
    }
    .mkt-book-sep { border-top: 1px dashed var(--border); margin: 4px 0; }
    .mkt-drag-stage {
      position: relative; width: 100%; height: 106px; margin-top: 8px;
      border-radius: 10px; border: 1px dashed var(--border);
      background: var(--surface-soft); overflow: hidden;
      user-select: none; touch-action: none; cursor: crosshair;
    }
    .mkt-drag-stage-top {
      position: absolute; left: 6px; right: 6px; top: 5px; height: 13px;
      border-radius: 4px; background: rgba(148, 163, 184, 0.14);
      font-size: 9px; color: var(--muted); display: flex; align-items: center; justify-content: center; pointer-events: none;
    }
    .mkt-drag-stage-foot {
      position: absolute; left: 12px; right: 12px; bottom: 5px; height: 16px;
      border-radius: 5px; background: rgba(148, 163, 184, 0.14);
      font-size: 9px; color: var(--muted); display: flex; align-items: center; justify-content: center; pointer-events: none;
    }
    .mkt-drag-handle {
      position: absolute; transform: translate(-50%, -50%);
      padding: 2px 6px; border-radius: 999px; color: #fff;
      font-size: 9.5px; font-weight: 700; white-space: nowrap; cursor: grab; opacity: 0.85;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.25);
    }
    .mkt-drag-handle.active {
      z-index: 4; opacity: 1; transform: translate(-50%, -50%) scale(1.08);
      box-shadow: 0 0 0 2px #fff, 0 4px 12px rgba(14, 165, 233, 0.45);
    }
    .mkt-drag-stage-foot.hot {
      background: rgba(14, 165, 233, 0.2); outline: 1px dashed var(--accent); color: var(--text);
    }
    .pet-mood-grid {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 6px;
    }
    @media (max-width: 680px) { .pet-mood-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .pet-mood-card {
      display: flex; flex-direction: column; align-items: center; gap: 4px;
      padding: 8px 6px; border-radius: 9px; border: 1px solid var(--border); background: var(--pill);
      text-align: center;
    }
    .pet-mood-thumb {
      width: 38px; height: 38px; border-radius: 7px; background: rgba(148,163,184,0.12);
      display: flex; align-items: center; justify-content: center; overflow: hidden; font-size: 13px;
    }
    .pet-mood-thumb img { max-width: 36px; max-height: 36px; object-fit: contain; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <span>Context Ring 工坊</span>
      <span class="ver">v${version}</span>
    </div>
    <button class="pill-btn" id="copyCompactBtn" type="button">执行 /compact</button>
  </div>

  <div class="tab-bar" id="mainTabs">
    <button type="button" class="tab-btn active" data-tab="live">实时与外观</button>
    <button type="button" class="tab-btn" data-tab="history">历史用量与费用</button>
    <button type="button" class="tab-btn" data-tab="market">A股与黄金</button>
  </div>

  <div class="tab-panel active" id="tabLive">
    <div class="banner" id="cdpBanner">
      <div>
        <span class="status-dot" id="statusDot"></span>
        <strong id="statusTitle">正在检查输入框连接...</strong>
        <div id="statusDesc" style="font-size:11.5px;color:var(--muted);margin-top:2px;"></div>
      </div>
      <button class="pill-btn" id="fixShortcutBtn" type="button" style="display:none;flex-shrink:0;">修复快捷方式</button>
    </div>

    <div class="card">
      <div class="card-title">
        <span>实时上下文预览</span>
        <span id="modelTag" style="font-size:11px;color:var(--muted);font-weight:500;">--</span>
      </div>
      <div class="hero-stage">
        <div class="preview-box" id="bigPreview"></div>
        <div class="hero-metrics">
          <div class="big-pct" id="bigPct">0.0%</div>
          <div class="sub-line" id="tokenSummary">0 / 512k tokens</div>
          <div class="stack-bar">
            <div class="seg-cache" id="barCache" style="width:0%"></div>
            <div class="seg-input" id="barInput" style="width:0%"></div>
            <div class="seg-output" id="barOutput" style="width:0%"></div>
          </div>
        </div>
      </div>

      <div class="speed-strip is-hidden" id="speedStrip">
        <span class="speed-left">
          <span id="speedTps">⚡ --</span>
          <span class="grade-badge" id="speedGrade" style="display:none;">A</span>
        </span>
        <span class="speed-meta" id="speedMeta">--</span>
      </div>

      <div class="kpi-grid">
        <div class="kpi">
          <div class="kpi-label">缓存命中率</div>
          <div class="kpi-val" id="kpiCache">0%</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">本轮新增输入</div>
          <div class="kpi-val" id="kpiInput">0</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">累计模型输出</div>
          <div class="kpi-val" id="kpiOutput">0</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">轮次 / 步数</div>
          <div class="kpi-val" id="kpiSteps">0 / 0</div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>样式定制（点击即时同步到输入框）</span>
      </div>
      <div class="style-grid" id="styleGrid">
        <button type="button" class="opt-btn" data-style="bottle"><span>🧪</span><span>玻璃瓶</span></button>
        <button type="button" class="opt-btn" data-style="caterpillar"><span>🐛</span><span>毛毛虫</span></button>
        <button type="button" class="opt-btn" data-style="ring"><span>⭕</span><span>极简细环</span></button>
      </div>

      <div class="row-ctrl">
        <span>当前模型上限</span>
        <div class="pill-group" id="limitGroup">
          <button type="button" class="pill-btn" data-limit="0">自动</button>
          <button type="button" class="pill-btn" data-limit="256000">256k</button>
          <button type="button" class="pill-btn" data-limit="512000">512k</button>
          <button type="button" class="pill-btn" data-limit="1000000">1M</button>
        </div>
      </div>
      <div class="model-limit-tags" id="customModelLimits"></div>

      <div class="row-ctrl">
        <span>底栏外置与显示</span>
        <div class="pill-group">
          <button type="button" class="pill-btn" id="toggleFooterQuotaBtn">底栏额度 W/H</button>
          <button type="button" class="pill-btn" id="toggleFooterSpeedBtn">底栏测速</button>
          <button type="button" class="pill-btn" id="toggleFooterPlanningBtn">底栏 Planning</button>
          <button type="button" class="pill-btn" id="toggleFooterMarketBtn">A股/黄金胶囊</button>
          <button type="button" class="pill-btn" id="togglePetBtn">小宠物互动</button>
          <button type="button" class="pill-btn" id="toggleEggsBtn">长思考勋章</button>
          <button type="button" class="pill-btn" id="toggleDesktopBarBtn">桌面人物宠物条</button>
          <button type="button" class="pill-btn" id="togglePctBtn">显示百分比</button>
          <button type="button" class="pill-btn" id="toggleAnimBtn">动态波浪</button>
          <button type="button" class="pill-btn" id="togglePlaceBtn">靠右</button>
        </div>
      </div>

      <div class="row-ctrl" style="flex-direction:column;align-items:stretch;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <span>组件拖拽布局 <span id="mktPosLabel" style="font-size:11px;color:var(--muted);">顶部居中</span></span>
          <div class="pill-group" id="widgetLayoutSelectGroup">
            <button type="button" class="pill-btn" data-layout-widget="context">上下文</button>
            <button type="button" class="pill-btn" data-layout-widget="quota">额度</button>
            <button type="button" class="pill-btn" data-layout-widget="speed">测速</button>
            <button type="button" class="pill-btn" data-layout-widget="planning">Plan</button>
            <button type="button" class="pill-btn active" data-layout-widget="market">A股/黄金</button>
          </div>
        </div>
        <div class="pill-group" id="mktPlaceGroup" style="margin-top:6px;">
          <button type="button" class="pill-btn" id="lockWidgetPosBtn">🔒 位置已固定</button>
          <button type="button" class="pill-btn" data-mkt-place="footer">底栏</button>
          <button type="button" class="pill-btn" data-mkt-place="top-center">顶部居中</button>
          <button type="button" class="pill-btn" data-mkt-place="top-left">顶部靠左</button>
          <button type="button" class="pill-btn" data-mkt-place="top-right">顶部靠右</button>
          <button type="button" class="pill-btn" id="resetLayoutsBtn">重置全部</button>
        </div>
        <div class="mkt-drag-stage" id="mktDragStage" title="按住画布中的任意组件圆球拖动即可调整位置（拖到底栏区即放回底栏）">
          <div class="mkt-drag-stage-top">顶部标题栏</div>
          <div class="mkt-drag-stage-foot" id="mktDragFootZone">底部输入框底栏</div>
          <div class="mkt-drag-handle" data-drag-widget="context" style="background:#10b981;">上下文</div>
          <div class="mkt-drag-handle" data-drag-widget="quota" style="background:#6366f1;">额度</div>
          <div class="mkt-drag-handle" data-drag-widget="speed" style="background:#0ea5e9;">测速</div>
          <div class="mkt-drag-handle" data-drag-widget="planning" style="background:#8b5cf6;">Plan</div>
          <div class="mkt-drag-handle" data-drag-widget="market" style="background:#f59e0b;">行情</div>
        </div>
      </div>

      <div class="row-ctrl" style="flex-direction:column;align-items:stretch;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <span>思考中动画（在对话「正在思考 / steps」栏播放）</span>
          <div class="pill-group" id="thinkAnimGroup">
            <button type="button" class="pill-btn" data-think-anim="tieshankao">⚡ 铁山靠</button>
            <button type="button" class="pill-btn" data-think-anim="coding">💻 敲代码</button>
            <button type="button" class="pill-btn" data-think-anim="cat">🐱 奔跑猫</button>
            <button type="button" class="pill-btn" data-think-anim="rocket">🚀 火箭起飞</button>
            <button type="button" class="pill-btn" data-think-anim="custom">✨ 自定义</button>
            <button type="button" class="pill-btn" data-think-anim="none">关闭</button>
          </div>
        </div>
        <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:6px;">
          <input type="text" class="mkt-search-input" id="thinkCustomTextInput" placeholder="表情如 🏀" style="width:92px;height:26px;" />
          <div class="pill-group" id="thinkMotionGroup">
            <button type="button" class="pill-btn" data-think-motion="bounce">弹跳</button>
            <button type="button" class="pill-btn" data-think-motion="run">从左到右跑</button>
            <button type="button" class="pill-btn" data-think-motion="spin">旋转</button>
            <button type="button" class="pill-btn" data-think-motion="pulse">脉冲</button>
          </div>
          <label class="pill-btn" style="cursor:pointer;">上传 GIF/图<input type="file" accept="image/*" id="thinkUploadInput" style="display:none;" /></label>
          <button type="button" class="pill-btn" id="thinkClearMediaBtn">清除图片</button>
        </div>
      </div>

      <div class="row-ctrl" style="flex-direction:column;align-items:stretch;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <span>桌面宠物 4 态表情包（上方同一人物 GIF · 下方显示运行中任务）</span>
          <div class="pill-group" id="petPresetGroup">
            <button type="button" class="pill-btn" data-pet-preset="siamese">🐱 暹罗猫</button>
            <button type="button" class="pill-btn" data-pet-preset="tieshankao">🕺 铁山靠</button>
          </div>
        </div>
        <div class="pet-mood-grid" id="petMoodGrid">
          <div class="pet-mood-card" data-pet-mood="idle">
            <div class="pet-mood-thumb" id="petThumbIdle">zZ</div>
            <div style="font-size:11px;font-weight:700;">待机摸鱼</div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
              <label class="pill-btn" style="padding:2px 6px;font-size:10px;cursor:pointer;">上传GIF<input type="file" accept="image/gif,image/png,image/jpeg,image/webp" data-pet-up="idle" style="display:none;" /></label>
              <button type="button" class="pill-btn" data-pet-prev="idle" style="padding:2px 6px;font-size:10px;">试看</button>
              <button type="button" class="pill-btn" data-pet-rst="idle" style="padding:2px 6px;font-size:10px;display:none;">默认</button>
            </div>
          </div>
          <div class="pet-mood-card" data-pet-mood="thinking">
            <div class="pet-mood-thumb" id="petThumbThinking">⚡</div>
            <div style="font-size:11px;font-weight:700;">任务运行中</div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
              <label class="pill-btn" style="padding:2px 6px;font-size:10px;cursor:pointer;">上传GIF<input type="file" accept="image/gif,image/png,image/jpeg,image/webp" data-pet-up="thinking" style="display:none;" /></label>
              <button type="button" class="pill-btn" data-pet-prev="thinking" style="padding:2px 6px;font-size:10px;">试看</button>
              <button type="button" class="pill-btn" data-pet-rst="thinking" style="padding:2px 6px;font-size:10px;display:none;">默认</button>
            </div>
          </div>
          <div class="pet-mood-card" data-pet-mood="success">
            <div class="pet-mood-thumb" id="petThumbSuccess">★</div>
            <div style="font-size:11px;font-weight:700;">成功 · 开心</div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
              <label class="pill-btn" style="padding:2px 6px;font-size:10px;cursor:pointer;">上传GIF<input type="file" accept="image/gif,image/png,image/jpeg,image/webp" data-pet-up="success" style="display:none;" /></label>
              <button type="button" class="pill-btn" data-pet-prev="success" style="padding:2px 6px;font-size:10px;">试看</button>
              <button type="button" class="pill-btn" data-pet-rst="success" style="padding:2px 6px;font-size:10px;display:none;">默认</button>
            </div>
          </div>
          <div class="pet-mood-card" data-pet-mood="fail">
            <div class="pet-mood-thumb" id="petThumbFail">!</div>
            <div style="font-size:11px;font-weight:700;">失败 · 伤心</div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
              <label class="pill-btn" style="padding:2px 6px;font-size:10px;cursor:pointer;">上传GIF<input type="file" accept="image/gif,image/png,image/jpeg,image/webp" data-pet-up="fail" style="display:none;" /></label>
              <button type="button" class="pill-btn" data-pet-prev="fail" style="padding:2px 6px;font-size:10px;">试看</button>
              <button type="button" class="pill-btn" data-pet-rst="fail" style="padding:2px 6px;font-size:10px;display:none;">默认</button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>Planning 只读规划模式（按会话独立）</span>
        <button type="button" class="pill-btn" id="planningToggleBtn">未开启</button>
      </div>
      <div class="rehydrate-note" id="planningNote">
        复用原生 <code>/plan</code> 规范并挂载 <code>PreToolUse</code> 只读护栏：开启后自动引导先出计划并拦截工作区代码写入（放行 Artifact 规划文档），切回普通模式即解除并在空闲时自动卸载 Hook。
      </div>
      <div class="rehydrate-warn" id="planningWarn" style="display:none;"></div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>压缩后防失忆（Post-Compact Hook）</span>
        <button type="button" class="pill-btn" id="rehydrateToggleBtn">未开启</button>
      </div>
      <div class="rehydrate-note" id="rehydrateNote">
        纯 Node.js 零依赖 <code>PreInvocation</code> Hook。执行 <code>/compact</code> 压缩上下文后，自动恢复用户需求时间线、近期摘要、活跃文档与工作区文件，避免长对话失忆。
      </div>
      <div class="rehydrate-warn" id="rehydrateWarn" style="display:none;"></div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>近 30 步上下文趋势（绿=缓存 / 蓝=新输入）</span>
      </div>
      <div class="chart-bars" id="historyChart"></div>
    </div>
  </div>

  <div class="tab-panel" id="tabHistory">
    <div class="card">
      <div class="card-title">
        <span>用量统计周期</span>
        <div class="pill-group" id="historyPeriodGroup">
          <button type="button" class="pill-btn" data-period="today">今日</button>
          <button type="button" class="pill-btn" data-period="7d">7天</button>
          <button type="button" class="pill-btn active" data-period="30d">30天</button>
          <button type="button" class="pill-btn" data-period="all">全部</button>
        </div>
      </div>
      <div class="kpi-grid" style="margin-top:4px;">
        <div class="kpi">
          <div class="kpi-label">总 Token 消耗</div>
          <div class="kpi-val" id="histTotalTokens">--</div>
          <div class="kpi-sub" id="histTokenBreakdown">输入 -- · 输出 --</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">预估 API 费用</div>
          <div class="kpi-val" id="histCostUsd">--</div>
          <div class="kpi-sub" id="histCacheSaved">缓存已省 --</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">全局缓存命中率</div>
          <div class="kpi-val" id="histCacheRate">--</div>
          <div class="kpi-sub" id="histCacheTokens">缓存读取 --</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">会话 / 调用次数</div>
          <div class="kpi-val" id="histSessions">--</div>
          <div class="kpi-sub" id="histChannels">桌面 -- · CLI --</div>
        </div>
      </div>
      <div class="disclaimer">基于本地会话日志与公开 Developer API 参考费率估算，不代表实际订阅扣费。</div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>近 12 周活跃热力图</span>
        <span id="heatmapMeta" style="font-size:11px;color:var(--muted);font-weight:500;">--</span>
      </div>
      <div class="heatmap-wrap" id="heatmapGrid"></div>
      <div class="hm-legend">
        <span id="heatmapPeak">峰值 --</span>
        <span class="hm-scale">
          <span>少</span>
          <span class="hm-swatch" style="background:var(--hm-0)"></span>
          <span class="hm-swatch hm-l1"></span>
          <span class="hm-swatch hm-l2"></span>
          <span class="hm-swatch hm-l3"></span>
          <span class="hm-swatch hm-l4"></span>
          <span>多</span>
        </span>
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>模型消耗与参考费用明细</span>
        <button type="button" class="pill-btn" id="refreshHistoryBtn">刷新</button>
      </div>
      <div class="model-list" id="historyModelList">
        <div style="color:var(--muted);font-size:12px;">正在加载历史账本...</div>
      </div>
    </div>
  </div>

  <div class="tab-panel" id="tabMarket">
    <div class="mkt-alert-banner" id="mktAlertBanner"></div>

    <div class="card">
      <div class="mkt-toolbar">
        <div class="mkt-search-wrap">
          <input type="text" class="mkt-search-input" id="mktSearchInput" placeholder="搜索 A股代码 / 名称 / 拼音（如 600519、茅台）..." />
          <div class="mkt-search-drop" id="mktSearchDrop"></div>
        </div>
        <div class="pill-group">
          <button type="button" class="pill-btn" id="mktAlertBtn">异动: ±3%</button>
          <button type="button" class="pill-btn" id="mktNotifyBtn">通知: 关</button>
          <button type="button" class="pill-btn" id="mktSchemeBtn">红涨绿跌</button>
          <button type="button" class="pill-btn" id="mktRefreshBtn">刷新</button>
        </div>
      </div>

      <div class="card-title" style="margin-bottom:6px;">
        <span>沪深主要指数</span>
        <span id="mktUpdatedAt" style="font-size:11px;color:var(--muted);font-weight:500;">--</span>
      </div>
      <div class="mkt-grid-2" id="mktIndicesGrid"></div>

      <div class="card-title" style="margin:10px 0 6px;">
        <span>黄金走势（国内 / 国际）</span>
      </div>
      <div class="mkt-grid-2" id="mktGoldGrid"></div>

      <div class="card-title" style="margin:10px 0 6px;">
        <span>我的自选（点击看走势 · 📌 置顶到底栏）</span>
      </div>
      <div class="mkt-watch-list" id="mktWatchList"></div>
    </div>

    <div class="card">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <div>
          <div style="display:flex;align-items:center;gap:6px;">
            <strong id="mktDetName" style="font-size:15px;">--</strong>
            <span id="mktDetCode" style="font-size:11px;color:var(--muted);">--</span>
          </div>
          <div style="display:flex;align-items:baseline;gap:8px;margin-top:2px;">
            <span id="mktDetPrice" style="font-family:ui-monospace,monospace;font-size:20px;font-weight:800;">--</span>
            <span id="mktDetChg" style="font-family:ui-monospace,monospace;font-size:12px;font-weight:700;">--</span>
          </div>
        </div>
        <div class="pill-group">
          <button type="button" class="pill-btn" id="mktDetWatchBtn">+ 自选</button>
          <button type="button" class="pill-btn" id="mktDetPinBtn">📌 置顶</button>
        </div>
      </div>

      <div class="pill-group" id="mktRangeGroup" style="margin-top:8px;">
        <button type="button" class="pill-btn active" data-range="1d">分时</button>
        <button type="button" class="pill-btn" data-range="5d">5日</button>
        <button type="button" class="pill-btn" data-range="101">日K</button>
        <button type="button" class="pill-btn" data-range="102">周K</button>
      </div>

      <div class="mkt-chart-box" id="mktChartBox">
        <div class="mkt-hover-tip" id="mktHoverTip">悬停走势图查看精确价位与均线</div>
        <div id="mktChartWrap"></div>
      </div>

      <div class="mkt-metrics" id="mktDetMetrics"></div>
      <div class="mkt-book" id="mktDetBook"></div>
    </div>
  </div>

  <script>
    const urlParams = new URLSearchParams(location.search);
    const uiToken = urlParams.get('token') || '';
    let latestState = null;
    let activeTab = 'live';
    let historyPeriod = '30d';
    let marketSnapshot = null;
    let marketDetail = null;
    let marketSelectedSecid = '1.000001';
    let marketSelectedRange = '1d';
    let marketSearchResults = [];
    let marketSearchTimer = null;

    function apiUrl(p) {
      return uiToken ? p + (p.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(uiToken) : p;
    }

    function apiHeaders(extra) {
      const h = Object.assign({ 'Content-Type': 'application/json' }, extra || {});
      if (uiToken) h['x-sidecar-token'] = uiToken;
      return h;
    }

    function esc(text) {
      return String(text || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function fmtCompact(n) {
      const v = Number(n || 0);
      if (v >= 1e9) return (v / 1e9).toFixed(2).replace(/\\.00$/, '') + 'B';
      if (v >= 1e6) return (v / 1e6).toFixed(v % 1e6 === 0 ? 0 : 1).replace(/\\.0$/, '') + 'M';
      if (v >= 1e3) return (v / 1e3).toFixed(v >= 1e5 ? 0 : 1).replace(/\\.0$/, '') + 'k';
      return String(v);
    }

    function fmtUsd(v) {
      const n = Number(v || 0);
      if (n <= 0) return '$0.00';
      if (n < 0.01) return '<$0.01';
      return '$' + n.toFixed(n >= 100 ? 1 : 2);
    }

    function normalizeModelKey(raw) {
      return String(raw || '')
        .trim()
        .replace(/\\s*\\((?:minimal|min|low|medium|med|high|xhigh|extra\\s*high|max|ultra|thinking|adaptive|preview)\\)\\s*$/i, '')
        .replace(/[-_\\s]+(?:minimal|low|medium|high|xhigh|extra[-_\\s]?high|max|ultra)$/i, '')
        .trim()
        .toLowerCase()
        .replace(/[.]+/g, '-')
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
    }

    function resolveLimit(settings, usage) {
      const modelKey = normalizeModelKey(usage?.modelName || '');
      const customMap = settings?.modelContextLimits || {};
      if (modelKey && Number(customMap[modelKey]) > 0) {
        return { limit: Number(customMap[modelKey]), source: '自定', auto: false, modelKey };
      }
      if (Number(settings?.contextLimit || 0) > 0) {
        return { limit: Number(settings.contextLimit), source: '全局', auto: false, modelKey };
      }
      if (Number(usage?.detectedContextLimit || 0) > 0) {
        return { limit: Number(usage.detectedContextLimit), source: '真实上限', auto: true, modelKey };
      }
      if (Number(usage?.catalogContextLimit || 0) > 0) {
        return { limit: Number(usage.catalogContextLimit), source: '模型目录', auto: true, modelKey };
      }
      return { limit: 512000, source: '默认', auto: true, modelKey };
    }

    function pickColor(pct) {
      if (pct >= 85) return { main: '#ef4444', soft: '#fca5a5' };
      if (pct >= 60) return { main: '#f59e0b', soft: '#fcd34d' };
      return { main: '#10b981', soft: '#6ee7b7' };
    }

    function renderBigGraphic(styleMode, pct, colors, animate) {
      const clamped = Math.max(0, Math.min(100, pct));
      if (styleMode === 'ring') {
        const r = 24, c = 2 * Math.PI * r;
        return '<svg width="60" height="60" viewBox="0 0 64 64" fill="none">' +
          '<circle cx="32" cy="32" r="24" stroke="rgba(148,163,184,0.25)" stroke-width="5"/>' +
          '<circle cx="32" cy="32" r="24" stroke="' + colors.main + '" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - clamped / 100)).toFixed(1) + '" transform="rotate(-90 32 32)"/>' +
          '<circle cx="32" cy="32" r="6" fill="' + colors.main + '"/></svg>';
      }
      if (styleMode === 'caterpillar') {
        const cx = 34, cy = 34, R = 21.5;
        const maxSweep = Math.PI * 2 * 0.9;
        const sweep = (clamped / 100) * maxSweep;
        const headAngle = -Math.PI / 2 + sweep;
        let dots = '';
        for (let i = 0; i < 10; i++) {
          const off = (i / 10) * Math.PI * 2;
          if (off > sweep + 0.34 && off < Math.PI * 2 - 0.22) {
            const a = -Math.PI / 2 + off;
            dots += '<circle cx="' + (cx + R * Math.cos(a)).toFixed(1) + '" cy="' + (cy + R * Math.sin(a)).toFixed(1) + '" r="2.8" fill="rgba(148,163,184,0.28)"/>';
          }
        }
        let body = '';
        const usable = Math.max(0, sweep - 0.38);
        if (sweep > 0.28) {
          const cnt = Math.max(1, Math.floor(usable / 0.5) + 1);
          for (let i = 0; i < cnt; i++) {
            const rt = cnt === 1 ? 0 : i / (cnt - 1);
            const a = -Math.PI / 2 + (cnt === 1 ? 0 : rt * usable);
            const br = 5.4 + 1.4 * rt;
            body += '<circle cx="' + (cx + R * Math.cos(a)).toFixed(1) + '" cy="' + (cy + R * Math.sin(a)).toFixed(1) + '" r="' + br.toFixed(1) + '" fill="' + colors.main + '" stroke="var(--card)" stroke-width="1.8"/>';
          }
        }
        const hx = cx + R * Math.cos(headAngle), hy = cy + R * Math.sin(headAngle);
        const deg = (headAngle * 180) / Math.PI + 90;
        return '<svg width="62" height="62" viewBox="0 0 68 68" fill="none">' + dots + body +
          '<g transform="translate(' + hx.toFixed(1) + ' ' + hy.toFixed(1) + ') rotate(' + deg.toFixed(1) + ')">' +
          '<path d="M 4 -4.6 Q 9 -9.2 11.8 -6.4" stroke="' + colors.main + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M 4.8 3.4 Q 9.5 6.8 11.8 4.0" stroke="' + colors.main + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<circle cx="0" cy="0" r="8.0" fill="' + colors.main + '" stroke="var(--card)" stroke-width="1.6"/>' +
          '<circle cx="2.6" cy="-1.4" r="2.4" fill="#fff"/></g></svg>';
      }
      const topY = 52 - (32 * clamped) / 100;
      return '<svg width="54" height="60" viewBox="0 0 56 64" fill="none">' +
        '<defs><clipPath id="pBtl"><rect x="11" y="18" width="34" height="35" rx="13"/></clipPath></defs>' +
        '<rect x="21" y="4" width="14" height="6" rx="2.5" fill="#d97706"/>' +
        '<rect x="19" y="10" width="18" height="7" stroke="rgba(148,163,184,0.5)" stroke-width="2.4"/>' +
        '<g clip-path="url(#pBtl)">' +
        (clamped > 0.4 ? '<path class="' + (animate ? 'anim-wave' : '') + '" d="M -10 ' + topY.toFixed(1) + ' Q -3 ' + (topY - 3.5).toFixed(1) + ' 4 ' + topY.toFixed(1) + ' T 18 ' + topY.toFixed(1) + ' T 32 ' + topY.toFixed(1) + ' T 46 ' + topY.toFixed(1) + ' T 60 ' + topY.toFixed(1) + ' T 74 ' + topY.toFixed(1) + ' V 60 H -10 Z" fill="' + colors.main + '"/>' : '') +
        '</g>' +
        '<rect x="9.5" y="17" width="37" height="37" rx="14" stroke="rgba(148,163,184,0.55)" stroke-width="2.8"/>' +
        '<path d="M16 24 C14.5 29 14.5 40 16 46" stroke="#fff" stroke-opacity="0.55" stroke-width="2.4" stroke-linecap="round"/></svg>';
    }

    async function patchSettings(patch) {
      const resp = await fetch(apiUrl('/api/settings'), {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify(patch),
      });
      if (resp.ok) {
        await refreshState();
      }
    }

    async function refreshState() {
      try {
        const resp = await fetch(apiUrl('/api/state'), { headers: apiHeaders() });
        if (!resp.ok) return;
        const state = await resp.json();
        latestState = state;
        const s = state.settings || {};
        const u = state.usage || {};
        const h = state.health || {};
        const rh = state.rehydrate || {};
        const pl = state.planning || {};

        const dot = document.getElementById('statusDot');
        const stTitle = document.getElementById('statusTitle');
        const stDesc = document.getElementById('statusDesc');
        const fixBtn = document.getElementById('fixShortcutBtn');

        if (h.healthy) {
          dot.className = 'status-dot';
          stTitle.textContent = '已无侵入挂载到 Antigravity 输入框';
          stDesc.textContent = '已连接 ' + h.connectedWindows + ' 个窗口 · 零 app.asar 修改';
          fixBtn.style.display = 'none';
        } else {
          dot.className = 'status-dot warn';
          stTitle.textContent = '尚未连接到客户端本地调试端口';
          stDesc.innerHTML = '请完全退出客户端后从桌面/开始菜单快捷方式重新打开，或运行：<code class="hint-code">' + esc(state.manualLaunchHint || 'antigravity --remote-debugging-port=0') + '</code>';
          fixBtn.style.display = '';
        }

        const resolved = resolveLimit(s, u);
        const limit = resolved.limit;
        const total = Number(u.totalTokens || 0);
        const cache = Number(u.cacheReadTokens || 0);
        const input = Number(u.inputTokens || 0);
        const cumOut = Number(u.cumulativeOutputTokens || 0);
        const out = Number(u.outputTokens || 0);
        const hitRate = Number(u.cacheHitRate || 0);
        const pct = limit > 0 ? (total / limit) * 100 : 0;
        const colors = pickColor(pct);

        document.getElementById('bigPct').textContent = pct.toFixed(1) + '%';
        document.getElementById('bigPct').style.color = colors.main;
        document.getElementById('tokenSummary').textContent =
          fmtCompact(total) + ' / ' + fmtCompact(limit) + ' · ' + resolved.source;
        document.getElementById('modelTag').textContent = u.modelName || '等待会话请求';

        const denom = Math.max(limit, total, 1);
        document.getElementById('barCache').style.width = Math.min(100, (cache / denom) * 100).toFixed(1) + '%';
        document.getElementById('barInput').style.width = Math.min(100, (input / denom) * 100).toFixed(1) + '%';
        document.getElementById('barOutput').style.width = Math.min(100, (out / denom) * 100).toFixed(1) + '%';

        // 实时速度体检条
        const sp = u.speed || null;
        const speedStrip = document.getElementById('speedStrip');
        if (sp && (sp.displayTps || sp.ttftSec !== null || sp.outputTokens > 0)) {
          speedStrip.classList.remove('is-hidden');
          const tpsText = sp.displayTps
            ? '⚡ ' + sp.displayTps.toFixed(1) + ' tok/s'
            : (sp.phase === 'warming' ? '⚡ 预热中' : '⚡ 输出 ' + fmtCompact(sp.outputTokens));
          document.getElementById('speedTps').textContent = tpsText;
          const gradeEl = document.getElementById('speedGrade');
          if (sp.grade) {
            gradeEl.style.display = 'inline-flex';
            gradeEl.className = 'grade-badge grade-' + sp.grade;
            gradeEl.textContent = sp.grade;
            gradeEl.title = '体验评分 ' + (sp.score ?? '--') + ' (' + (sp.gradeLabel || '') + ')';
          } else {
            gradeEl.style.display = 'none';
          }
          const parts = [];
          if (sp.ttftSec !== null && sp.ttftSec !== undefined) parts.push('TTFT ' + sp.ttftSec.toFixed(1) + 's');
          if (sp.durationSec !== null && sp.durationSec !== undefined) parts.push('耗时 ' + sp.durationSec.toFixed(1) + 's');
          if (sp.thinkingTokens > 0 || sp.responseTokens > 0) {
            parts.push('思 ' + fmtCompact(sp.thinkingTokens) + ' / 文 ' + fmtCompact(sp.responseTokens));
          }
          document.getElementById('speedMeta').textContent = parts.join(' · ') || '--';
        } else {
          speedStrip.classList.add('is-hidden');
        }

        document.getElementById('kpiCache').textContent = hitRate.toFixed(1) + '%';
        document.getElementById('kpiInput').textContent = fmtCompact(input);
        document.getElementById('kpiOutput').textContent = fmtCompact(cumOut);
        document.getElementById('kpiSteps').textContent = (u.turnCount || 0) + ' / ' + (u.plannerStepCount || 0);

        document.getElementById('bigPreview').innerHTML = renderBigGraphic(
          s.styleMode || 'bottle',
          pct,
          colors,
          s.animateEffects !== false
        );

        for (const btn of document.querySelectorAll('#styleGrid .opt-btn')) {
          btn.classList.toggle('active', btn.dataset.style === (s.styleMode || 'bottle'));
        }
        for (const btn of document.querySelectorAll('#limitGroup .pill-btn')) {
          const val = Number(btn.dataset.limit);
          const isActive = resolved.auto ? val === 0 : val === limit;
          btn.classList.toggle('active', isActive);
        }

        const customEntries = Object.entries(s.modelContextLimits || {});
        const customWrap = document.getElementById('customModelLimits');
        customWrap.innerHTML = customEntries.length
          ? customEntries.map(([k, v]) =>
              '<span class="model-limit-tag"><span>' + esc(k) + ': ' + fmtCompact(v) + '</span>' +
              '<button type="button" data-clear-model="' + esc(k) + '" title="恢复自动上限">×</button></span>'
            ).join('')
          : '';

        const fqBtn = document.getElementById('toggleFooterQuotaBtn');
        fqBtn.classList.toggle('active', s.showFooterQuota !== false);
        fqBtn.textContent = s.showFooterQuota !== false ? '底栏额度 W/H: 开' : '底栏额度 W/H: 关';

        const fsBtn = document.getElementById('toggleFooterSpeedBtn');
        fsBtn.classList.toggle('active', s.showFooterSpeed !== false);
        fsBtn.textContent = s.showFooterSpeed !== false ? '底栏测速: 开' : '底栏测速: 关';

        const fpBtn = document.getElementById('toggleFooterPlanningBtn');
        fpBtn.classList.toggle('active', s.showFooterPlanning !== false);
        fpBtn.textContent = s.showFooterPlanning !== false ? '底栏 Planning: 开' : '底栏 Planning: 关';

        const fmBtn = document.getElementById('toggleFooterMarketBtn');
        if (fmBtn) {
          fmBtn.classList.toggle('active', s.showFooterMarket !== false);
          fmBtn.textContent = s.showFooterMarket !== false ? 'A股/黄金胶囊: 开' : 'A股/黄金胶囊: 关';
        }
        const petBtn = document.getElementById('togglePetBtn');
        if (petBtn) {
          petBtn.classList.toggle('active', s.enablePetCompanion !== false);
          petBtn.textContent = s.enablePetCompanion !== false ? '小宠物互动: 开' : '小宠物互动: 关';
        }
        const eggsBtn = document.getElementById('toggleEggsBtn');
        if (eggsBtn) {
          eggsBtn.classList.toggle('active', s.enableTelemetryEggs !== false);
          eggsBtn.textContent = s.enableTelemetryEggs !== false ? '长思考勋章: 开' : '长思考勋章: 关';
        }
        const dbBtn = document.getElementById('toggleDesktopBarBtn');
        if (dbBtn) {
          dbBtn.classList.toggle('active', s.showDesktopBar === true);
          dbBtn.textContent = s.showDesktopBar === true ? '桌面人物宠物条: 开' : '桌面人物宠物条: 关';
        }

        const defLayouts = {
          context: { mode: 'footer', xPct: 0.72, yPct: 0.92 },
          quota: { mode: 'footer', xPct: 0.24, yPct: 0.92 },
          speed: { mode: 'footer', xPct: 0.34, yPct: 0.92 },
          planning: { mode: 'footer', xPct: 0.44, yPct: 0.92 },
          market: { mode: 'top-center', xPct: 0.5, yPct: 0.012 },
        };
        const wlAll = Object.assign({}, defLayouts, s.widgetLayouts || {});
        const resolveCoordsFor = (k) => {
          const e = wlAll[k] || defLayouts[k];
          if (e.mode === 'top-center') return { xPct: 0.5, yPct: 0.012 };
          if (e.mode === 'top-left') return { xPct: 0.24, yPct: 0.012 };
          if (e.mode === 'top-right') return { xPct: 0.78, yPct: 0.012 };
          if (e.mode === 'footer') return { xPct: defLayouts[k].xPct, yPct: 0.92 };
          return { xPct: Number(e.xPct ?? 0.5), yPct: Number(e.yPct ?? 0.012) };
        };
        for (const b of document.querySelectorAll('#widgetLayoutSelectGroup [data-layout-widget]')) {
          b.classList.toggle('active', b.getAttribute('data-layout-widget') === selectedLayoutWidget);
        }
        const lockedPos = s.lockWidgetPositions !== false;
        const lockPosBtn = document.getElementById('lockWidgetPosBtn');
        if (lockPosBtn) {
          lockPosBtn.classList.toggle('active', lockedPos);
          lockPosBtn.textContent = lockedPos ? '🔒 位置已固定' : '🔓 屏幕可拖拽';
        }
        const curEntry = wlAll[selectedLayoutWidget] || defLayouts[selectedLayoutWidget];
        const mp = curEntry.mode || 'footer';
        for (const b of document.querySelectorAll('#mktPlaceGroup [data-mkt-place]')) {
          b.classList.toggle('active', b.getAttribute('data-mkt-place') === mp);
        }
        for (const k of Object.keys(defLayouts)) {
          const dh = document.querySelector('#mktDragStage [data-drag-widget="' + k + '"]');
          if (dh) {
            const c = resolveCoordsFor(k);
            dh.style.left = (c.xPct * 100).toFixed(1) + '%';
            dh.style.top = (c.yPct * 100).toFixed(1) + '%';
            dh.classList.toggle('active', k === selectedLayoutWidget);
          }
        }
        const curCoords = resolveCoordsFor(selectedLayoutWidget);
        const plLab = document.getElementById('mktPosLabel');
        if (plLab) {
          const mpNames = { 'top-center': '顶部居中', 'top-left': '顶部靠左', 'top-right': '顶部靠右', footer: '输入框底栏', custom: '自由 ' + Math.round(curCoords.xPct * 100) + '%,' + Math.round(curCoords.yPct * 100) + '%' };
          plLab.textContent = mpNames[mp] || '输入框底栏';
        }

        const pctBtn = document.getElementById('togglePctBtn');
        pctBtn.classList.toggle('active', s.showPercentText !== false);
        pctBtn.textContent = s.showPercentText !== false ? '显示百分比: 开' : '显示百分比: 关';

        const animBtn = document.getElementById('toggleAnimBtn');
        animBtn.classList.toggle('active', s.animateEffects !== false);
        animBtn.textContent = s.animateEffects !== false ? '动态波浪: 开' : '动态波浪: 关';

        const placeBtn = document.getElementById('togglePlaceBtn');
        placeBtn.classList.toggle('active', true);
        placeBtn.textContent = s.placement === 'left' ? '位置: 靠左' : '位置: 靠右';

        const curThink = ['tieshankao', 'coding', 'cat', 'rocket', 'custom', 'none'].includes(s.thinkingAnimation)
          ? s.thinkingAnimation
          : 'tieshankao';
        for (const b of document.querySelectorAll('#thinkAnimGroup [data-think-anim]')) {
          b.classList.toggle('active', b.getAttribute('data-think-anim') === curThink);
        }
        const curMotion = s.thinkingCustomMotion || 'bounce';
        for (const b of document.querySelectorAll('#thinkMotionGroup [data-think-motion]')) {
          b.classList.toggle('active', b.getAttribute('data-think-motion') === curMotion);
        }
        const tInput = document.getElementById('thinkCustomTextInput');
        if (tInput && document.activeElement !== tInput) {
          tInput.value = s.thinkingCustomText || '🏀';
        }
        const curPreset = s.petPreset === 'tieshankao' ? 'tieshankao' : 'siamese';
        for (const pb of document.querySelectorAll('#petPresetGroup [data-pet-preset]')) {
          pb.classList.toggle('active', pb.getAttribute('data-pet-preset') === curPreset);
        }
        const pe = s.petExpressions || {};
        const thumbMap = [
          ['idle', 'petThumbIdle', 'zZ'],
          ['thinking', 'petThumbThinking', '⚡'],
          ['success', 'petThumbSuccess', '★'],
          ['fail', 'petThumbFail', '!'],
        ];
        for (const [k, elId, fallbackTxt] of thumbMap) {
          const val = String(pe[k] || '');
          const th = document.getElementById(elId);
          if (th) {
            if (val) {
              if (th.dataset.sig !== val.slice(0, 48) + val.length) {
                th.dataset.sig = val.slice(0, 48) + val.length;
                th.innerHTML = '';
                const im = document.createElement('img');
                im.src = val;
                th.appendChild(im);
              }
            } else if (th.dataset.sig !== 'default') {
              th.dataset.sig = 'default';
              th.textContent = fallbackTxt;
            }
          }
          const rb = document.querySelector('[data-pet-rst="' + k + '"]');
          if (rb) rb.style.display = val ? 'inline-flex' : 'none';
        }

        // Planning 只读规划模式状态（按当前会话隔离）
        const curCid = String(u.conversationId || '').trim();
        const curPlanOn = curCid
          ? Array.isArray(pl.activeSessionIds) && pl.activeSessionIds.includes(curCid)
          : Boolean(pl.pendingNewSession);
        const curPlanPending = !curCid && curPlanOn;
        const plBtn = document.getElementById('planningToggleBtn');
        plBtn.classList.toggle('ok-active', curPlanOn);
        plBtn.textContent = curPlanPending
          ? '✓ 新会话预挂起'
          : curPlanOn
            ? '✓ 本会话已开启'
            : '未开启 · 启用';
        const plWarn = document.getElementById('planningWarn');
        if (pl.error) {
          plWarn.style.display = 'block';
          plWarn.textContent = '配置提示：' + pl.error;
        } else if (Number(pl.activeCount || 0) > (curPlanOn && curCid ? 1 : 0)) {
          const others = Number(pl.activeCount || 0) - (curPlanOn && curCid ? 1 : 0);
          plWarn.style.display = 'block';
          plWarn.textContent = '当前另有 ' + others + ' 个会话处于 Planning 模式（各会话独立互不干扰）。';
        } else {
          plWarn.style.display = 'none';
        }

        // 压缩后防失忆状态
        const rhBtn = document.getElementById('rehydrateToggleBtn');
        rhBtn.classList.toggle('ok-active', Boolean(rh.enabled));
        rhBtn.textContent = rh.enabled ? '✓ 已开启' : '未开启 · 启用';
        const rhWarn = document.getElementById('rehydrateWarn');
        if (rh.error) {
          rhWarn.style.display = 'block';
          rhWarn.textContent = '配置提示：' + rh.error;
        } else if (rh.externalConflict) {
          rhWarn.style.display = 'block';
          rhWarn.textContent = '提示：检测到 hooks.json 已启用同类 Hook (' + rh.externalHookName + ')，建议只保留其中一个以免重复注入。';
        } else {
          rhWarn.style.display = 'none';
        }

        const hist = Array.isArray(u.history) ? u.history : [];
        const maxStep = Math.max(limit * 0.25, ...hist.map((x) => Number(x.totalTokens || 0)), 1);
        document.getElementById('historyChart').innerHTML = hist.length
          ? hist.map((step) => {
              const caH = Math.max(2, Math.round(((step.cacheReadTokens || 0) / maxStep) * 68));
              const inH = Math.max(1, Math.round(((step.inputTokens || 0) / maxStep) * 68));
              return '<div class="bar-col" title="步 #' + step.step + ': ' + fmtCompact(step.totalTokens) + '">' +
                '<div class="bar-in" style="height:' + inH + 'px"></div>' +
                '<div class="bar-ca" style="height:' + caH + 'px"></div></div>';
            }).join('')
          : '<div style="color:var(--muted);font-size:12px;margin:auto;">暂无历史步数记录</div>';
      } catch {}
    }

    async function refreshHistory() {
      try {
        const resp = await fetch(apiUrl('/api/history?period=' + encodeURIComponent(historyPeriod)), {
          headers: apiHeaders(),
        });
        if (!resp.ok) return;
        const data = await resp.json();
        const report = data?.report;
        if (!report) return;

        const sum = report.summary || {};
        document.getElementById('histTotalTokens').textContent = fmtCompact(sum.totalTokens || 0);
        document.getElementById('histTokenBreakdown').textContent =
          '新输入 ' + fmtCompact(sum.inputTokens || 0) + ' · 输出 ' + fmtCompact(sum.outputTokens || 0);
        document.getElementById('histCostUsd').textContent = fmtUsd(sum.estimatedCostUsd || 0);
        document.getElementById('histCacheSaved').textContent = '缓存已省 ' + fmtUsd(sum.cacheSavedUsd || 0);
        document.getElementById('histCacheRate').textContent = Number(sum.cacheHitRate || 0).toFixed(1) + '%';
        document.getElementById('histCacheTokens').textContent = '缓存读取 ' + fmtCompact(sum.cacheReadTokens || 0);
        document.getElementById('histSessions').textContent = (sum.sessionCount || 0) + ' / ' + (sum.callCount || 0);
        document.getElementById('histChannels').textContent =
          '桌面 ' + (sum.desktopCalls || 0) + ' · CLI ' + (sum.cliCalls || 0);

        // 渲染近 12 周（84 天）活跃热力图
        const hm = report.heatmap || {};
        const days = Array.isArray(hm.days) ? hm.days : [];
        document.getElementById('heatmapMeta').textContent =
          '活跃 ' + (hm.activeDays || 0) + ' 天 · ' + fmtCompact(hm.total84dTokens || 0);
        document.getElementById('heatmapPeak').textContent = '单日峰值 ' + fmtCompact(hm.maxDayTokens || 0);
        let gridHtml = '';
        for (let w = 0; w < 12; w++) {
          let colHtml = '<div class="hm-week">';
          for (let d = 0; d < 7; d++) {
            const item = days[w * 7 + d];
            if (!item) {
              colHtml += '<div class="hm-cell"></div>';
            } else {
              const cls = item.level > 0 ? 'hm-cell hm-l' + item.level : 'hm-cell';
              const tip = item.date + ' · ' + fmtCompact(item.totalTokens) + ' tokens · ' + item.calls + ' 次 · ' + fmtUsd(item.costUsd);
              colHtml += '<div class="' + cls + '" title="' + esc(tip) + '"></div>';
            }
          }
          colHtml += '</div>';
          gridHtml += colHtml;
        }
        document.getElementById('heatmapGrid').innerHTML = gridHtml;

        // 模型消耗排行
        const models = Array.isArray(report.models) ? report.models : [];
        document.getElementById('historyModelList').innerHTML = models.length
          ? models.map((m) =>
              '<div class="model-row">' +
                '<div class="model-row-top">' +
                  '<span class="model-row-name">' + esc(m.displayName) + '</span>' +
                  '<span class="model-row-val">' + fmtCompact(m.totalTokens) + ' · ' + m.cacheHitRate + '% 命中 · ' + (m.priced ? fmtUsd(m.estimatedCostUsd) : '未定价') + '</span>' +
                '</div>' +
                '<div class="model-bar-track"><div class="model-bar-fill" style="width:' + Math.max(2, Math.min(100, m.sharePct || 0)) + '%"></div></div>' +
              '</div>'
            ).join('')
          : '<div style="color:var(--muted);font-size:12px;">该周期暂无记录的会话消耗</div>';
      } catch {}
    }

    document.getElementById('mainTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      activeTab = btn.dataset.tab || 'live';
      for (const b of document.querySelectorAll('#mainTabs .tab-btn')) {
        b.classList.toggle('active', b.dataset.tab === activeTab);
      }
      document.getElementById('tabLive').classList.toggle('active', activeTab === 'live');
      document.getElementById('tabHistory').classList.toggle('active', activeTab === 'history');
      document.getElementById('tabMarket').classList.toggle('active', activeTab === 'market');
      if (activeTab === 'history') {
        refreshHistory();
      } else if (activeTab === 'market') {
        refreshMarketSnapshot(false);
        refreshMarketDetail(marketSelectedSecid, marketSelectedRange);
      }
    });

    document.getElementById('historyPeriodGroup').addEventListener('click', (e) => {
      const btn = e.target.closest('.pill-btn');
      if (!btn) return;
      historyPeriod = btn.dataset.period || '30d';
      for (const b of document.querySelectorAll('#historyPeriodGroup .pill-btn')) {
        b.classList.toggle('active', b.dataset.period === historyPeriod);
      }
      refreshHistory();
    });

    document.getElementById('refreshHistoryBtn').addEventListener('click', () => {
      refreshHistory();
    });

    document.getElementById('styleGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('.opt-btn');
      if (btn) patchSettings({ styleMode: btn.dataset.style });
    });

    document.getElementById('limitGroup').addEventListener('click', (e) => {
      const btn = e.target.closest('.pill-btn');
      if (!btn) return;
      const nextLimit = Number(btn.dataset.limit);
      const modelName = latestState?.usage?.modelName || '';
      if (modelName) {
        patchSettings({
          contextLimit: 0,
          setModelContextLimit: { modelName, limit: nextLimit },
        });
      } else {
        patchSettings({ contextLimit: nextLimit });
      }
    });

    document.getElementById('customModelLimits').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-clear-model]');
      if (!btn) return;
      patchSettings({
        setModelContextLimit: { modelKey: btn.getAttribute('data-clear-model'), limit: 0 },
      });
    });

    document.getElementById('planningToggleBtn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const cid = String(latestState?.usage?.conversationId || '').trim();
      const pl = latestState?.planning || {};
      const curOn = cid
        ? Array.isArray(pl.activeSessionIds) && pl.activeSessionIds.includes(cid)
        : Boolean(pl.pendingNewSession);
      btn.disabled = true;
      btn.textContent = curOn ? '关闭中...' : '启用中...';
      try {
        await fetch(apiUrl('/api/planning'), {
          method: 'POST',
          headers: apiHeaders(),
          body: JSON.stringify({ conversationId: cid, enabled: !curOn }),
        });
        await refreshState();
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('rehydrateToggleBtn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const curEnabled = Boolean(latestState?.rehydrate?.enabled);
      btn.disabled = true;
      btn.textContent = curEnabled ? '关闭中...' : '启用中...';
      try {
        await fetch(apiUrl('/api/rehydrate'), {
          method: 'POST',
          headers: apiHeaders(),
          body: JSON.stringify({ enabled: !curEnabled }),
        });
        await refreshState();
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('toggleFooterQuotaBtn').addEventListener('click', () => {
      const cur = latestState?.settings?.showFooterQuota !== false;
      patchSettings({ showFooterQuota: !cur });
    });

    document.getElementById('toggleFooterSpeedBtn').addEventListener('click', () => {
      const cur = latestState?.settings?.showFooterSpeed !== false;
      patchSettings({ showFooterSpeed: !cur });
    });

    document.getElementById('toggleFooterPlanningBtn').addEventListener('click', () => {
      const cur = latestState?.settings?.showFooterPlanning !== false;
      patchSettings({ showFooterPlanning: !cur });
    });

    document.getElementById('toggleFooterMarketBtn').addEventListener('click', () => {
      const cur = latestState?.settings?.showFooterMarket !== false;
      patchSettings({ showFooterMarket: !cur });
    });
    document.getElementById('togglePetBtn').addEventListener('click', () => {
      const cur = latestState?.settings?.enablePetCompanion !== false;
      patchSettings({ enablePetCompanion: !cur });
    });
    document.getElementById('toggleEggsBtn').addEventListener('click', () => {
      const cur = latestState?.settings?.enableTelemetryEggs !== false;
      patchSettings({ enableTelemetryEggs: !cur });
    });
    document.getElementById('toggleDesktopBarBtn').addEventListener('click', () => {
      const cur = latestState?.settings?.showDesktopBar === true;
      patchSettings({ showDesktopBar: !cur });
    });

    let selectedLayoutWidget = 'market';

    document.getElementById('widgetLayoutSelectGroup').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-layout-widget]');
      if (!btn) return;
      selectedLayoutWidget = btn.getAttribute('data-layout-widget') || 'market';
      refreshState();
    });

    document.getElementById('mktPlaceGroup').addEventListener('click', (e) => {
      if (e.target.closest('#lockWidgetPosBtn')) {
        const curLocked = latestState?.settings?.lockWidgetPositions !== false;
        patchSettings({ lockWidgetPositions: !curLocked });
        return;
      }
      if (e.target.closest('#resetLayoutsBtn')) {
        patchSettings({
          widgetLayouts: {
            context: { mode: 'footer', xPct: 0.72, yPct: 0.92 },
            quota: { mode: 'footer', xPct: 0.24, yPct: 0.92 },
            speed: { mode: 'footer', xPct: 0.34, yPct: 0.92 },
            planning: { mode: 'footer', xPct: 0.44, yPct: 0.92 },
            market: { mode: 'top-center', xPct: 0.5, yPct: 0.012 },
          },
          marketPlacement: 'top-center',
          marketPos: { xPct: 0.5, yPct: 0.012 },
        });
        return;
      }
      const btn = e.target.closest('[data-mkt-place]');
      if (!btn) return;
      const mode = btn.getAttribute('data-mkt-place') || 'top-center';
      const defX = { context: 0.72, quota: 0.24, speed: 0.34, planning: 0.44, market: 0.5 };
      const presets = { 'top-center': { xPct: 0.5, yPct: 0.012 }, 'top-left': { xPct: 0.24, yPct: 0.012 }, 'top-right': { xPct: 0.78, yPct: 0.012 }, footer: { xPct: defX[selectedLayoutWidget] || 0.5, yPct: 0.92 } };
      const pos = presets[mode] || { xPct: 0.5, yPct: 0.012 };
      const patch = { widgetLayouts: { [selectedLayoutWidget]: { mode, xPct: pos.xPct, yPct: pos.yPct } } };
      if (selectedLayoutWidget === 'market') {
        patch.showFooterMarket = true;
        patch.marketPlacement = mode;
        patch.marketPos = pos;
      }
      patchSettings(patch);
    });

    const mktDragStage = document.getElementById('mktDragStage');
    const mktDragFootZone = document.getElementById('mktDragFootZone');
    let mktStageDragging = false;
    let mktStagePos = null;
    const syncMktStagePos = (cx, cy) => {
      const r = mktDragStage.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const xPct = Math.max(0.03, Math.min(0.97, Math.round(((cx - r.left) / r.width) * 1000) / 1000));
      const yPct = Math.max(0.01, Math.min(0.95, Math.round(((cy - r.top) / r.height) * 1000) / 1000));
      const inFoot = yPct >= 0.84;
      mktStagePos = { xPct, yPct, inFoot };
      const dh = mktDragStage.querySelector('[data-drag-widget="' + selectedLayoutWidget + '"]');
      if (dh) {
        dh.style.left = (xPct * 100).toFixed(1) + '%';
        dh.style.top = (yPct * 100).toFixed(1) + '%';
      }
      if (mktDragFootZone) mktDragFootZone.classList.toggle('hot', inFoot);
      document.getElementById('mktPosLabel').textContent = inFoot
        ? '松手放回底栏'
        : '自由 ' + Math.round(xPct * 100) + '%,' + Math.round(yPct * 100) + '%';
    };
    mktDragStage.addEventListener('pointerdown', (e) => {
      const h = e.target.closest('[data-drag-widget]');
      if (h) selectedLayoutWidget = h.getAttribute('data-drag-widget') || selectedLayoutWidget;
      mktStageDragging = true;
      mktDragStage.setPointerCapture?.(e.pointerId);
      syncMktStagePos(e.clientX, e.clientY);
    });
    mktDragStage.addEventListener('pointermove', (e) => {
      if (mktStageDragging) syncMktStagePos(e.clientX, e.clientY);
    });
    const endMktStageDrag = () => {
      if (!mktStageDragging) return;
      mktStageDragging = false;
      if (mktDragFootZone) mktDragFootZone.classList.remove('hot');
      if (mktStagePos) {
        const defX = { context: 0.72, quota: 0.24, speed: 0.34, planning: 0.44, market: 0.5 };
        const entry = mktStagePos.inFoot
          ? { mode: 'footer', xPct: defX[selectedLayoutWidget] || 0.5, yPct: 0.92 }
          : { mode: 'custom', xPct: mktStagePos.xPct, yPct: mktStagePos.yPct };
        const patch = { widgetLayouts: { [selectedLayoutWidget]: entry } };
        if (selectedLayoutWidget === 'market') {
          patch.showFooterMarket = true;
          patch.marketPlacement = entry.mode;
          patch.marketPos = { xPct: entry.xPct, yPct: entry.yPct };
        }
        patchSettings(patch);
      }
    };
    mktDragStage.addEventListener('pointerup', endMktStageDrag);
    mktDragStage.addEventListener('pointercancel', endMktStageDrag);

    document.getElementById('togglePctBtn').addEventListener('click', () => {
      const cur = latestState?.settings?.showPercentText !== false;
      patchSettings({ showPercentText: !cur });
    });

    document.getElementById('toggleAnimBtn').addEventListener('click', () => {
      const cur = latestState?.settings?.animateEffects !== false;
      patchSettings({ animateEffects: !cur });
    });

    document.getElementById('thinkAnimGroup').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-think-anim]');
      if (btn) patchSettings({ thinkingAnimation: btn.getAttribute('data-think-anim') });
    });
    document.getElementById('thinkMotionGroup').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-think-motion]');
      if (btn) patchSettings({ thinkingAnimation: 'custom', thinkingCustomMotion: btn.getAttribute('data-think-motion') });
    });
    document.getElementById('thinkCustomTextInput').addEventListener('change', (e) => {
      const val = String(e.target.value || '').trim().slice(0, 24) || '🏀';
      patchSettings({ thinkingAnimation: 'custom', thinkingCustomText: val });
    });
    document.getElementById('thinkUploadInput').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file || file.size > 1500 * 1024) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
          patchSettings({ thinkingAnimation: 'custom', thinkingCustomMedia: reader.result });
        }
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });
    document.getElementById('thinkClearMediaBtn').addEventListener('click', () => {
      patchSettings({ thinkingCustomMedia: '' });
    });

    const petPresetGroupEl = document.getElementById('petPresetGroup');
    if (petPresetGroupEl) {
      petPresetGroupEl.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pet-preset]');
        if (b) patchSettings({ petPreset: b.getAttribute('data-pet-preset'), showDesktopBar: true });
      });
    }

    const petMoodGridEl = document.getElementById('petMoodGrid');
    if (petMoodGridEl) {
      petMoodGridEl.addEventListener('change', (e) => {
        const up = e.target.closest('[data-pet-up]');
        if (!up) return;
        const k = up.getAttribute('data-pet-up');
        const file = up.files?.[0];
        if (!file || !k || file.size > 1500 * 1024) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
            const nextExpr = Object.assign({}, latestState?.settings?.petExpressions || {}, { [k]: reader.result });
            patchSettings({ petExpressions: nextExpr, showDesktopBar: true });
          }
        };
        reader.readAsDataURL(file);
        up.value = '';
      });
      petMoodGridEl.addEventListener('click', (e) => {
        const prevBtn = e.target.closest('[data-pet-prev]');
        if (prevBtn) {
          const mood = prevBtn.getAttribute('data-pet-prev') || 'success';
          apiPost('/api/desktop-bar/preview', { mood });
          return;
        }
        const rstBtn = e.target.closest('[data-pet-rst]');
        if (rstBtn) {
          const k = rstBtn.getAttribute('data-pet-rst');
          if (k) {
            const nextExpr = Object.assign({}, latestState?.settings?.petExpressions || {}, { [k]: '' });
            patchSettings({ petExpressions: nextExpr });
          }
        }
      });
    }

    document.getElementById('togglePlaceBtn').addEventListener('click', () => {
      const cur = latestState?.settings?.placement === 'left' ? 'right' : 'left';
      patchSettings({ placement: cur });
    });

    document.getElementById('copyCompactBtn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '压缩中...';
      try {
        const resp = await fetch(apiUrl('/api/compact'), { method: 'POST', headers: apiHeaders() });
        const data = await resp.json();
        if (data?.ok) {
          btn.textContent = data.message || '✓ 已执行压缩';
        } else {
          navigator.clipboard?.writeText('/compact').catch(() => {});
          btn.textContent = data?.message || '已复制 /compact';
        }
      } catch {
        navigator.clipboard?.writeText('/compact').catch(() => {});
        btn.textContent = '已复制 /compact';
      } finally {
        btn.disabled = false;
        setTimeout(() => { btn.textContent = '执行 /compact'; }, 1600);
      }
    });

    document.getElementById('fixShortcutBtn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.textContent = '正在修复...';
      await fetch(apiUrl('/api/reconfigure-shortcuts'), { method: 'POST', headers: apiHeaders() });
      btn.textContent = '已修复，请重开客户端';
    });

    function mktColor(chg, scheme) {
      const v = Number(chg);
      if (!Number.isFinite(v) || v === 0) return 'var(--muted)';
      const up = v > 0;
      if (scheme === 'intl') return up ? '#10b981' : '#ef4444';
      return up ? '#ef4444' : '#10b981';
    }
    function mktPrice(v) {
      return v === null || v === undefined || !Number.isFinite(Number(v)) ? '--' : Number(v).toFixed(2);
    }
    function mktPct(v) {
      if (v === null || v === undefined || !Number.isFinite(Number(v))) return '--';
      const n = Number(v);
      return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
    }
    function mktAmount(v) {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) return '--';
      if (n >= 1e8) return (n / 1e8).toFixed(2) + '亿';
      if (n >= 1e4) return (n / 1e4).toFixed(1) + '万';
      return String(Math.round(n));
    }

    function buildMarketSvg(detail, scheme) {
      const series = Array.isArray(detail?.series) ? detail.series : [];
      if (!series.length) {
        return '<div style="height:156px;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:12px;">暂无走势数据</div>';
      }
      const W = 420, H = 160, padL = 4, padR = 42, padT = 6, priceH = 108, volTop = 124, volH = 28;
      const plotW = W - padL - padR;
      const upCol = scheme === 'intl' ? '#10b981' : '#ef4444';
      const dnCol = scheme === 'intl' ? '#ef4444' : '#10b981';
      const maxVol = Math.max(1, ...series.map((p) => Number(p.vol || 0)));

      if (detail.chartType === 'trend') {
        const pre = Number(detail.preClose || series[0].price || 0);
        let minP = Math.min(...series.map((p) => p.price), pre || Infinity);
        let maxP = Math.max(...series.map((p) => p.price), pre || -Infinity);
        if (pre > 0) {
          const hs = Math.max(Math.abs(maxP - pre), Math.abs(pre - minP), pre * 0.002);
          minP = pre - hs;
          maxP = pre + hs;
        } else if (maxP <= minP) {
          maxP = minP + 1;
        }
        const span = Math.max(1e-6, maxP - minP);
        const xOf = (i) => padL + (series.length === 1 ? plotW / 2 : (i / (series.length - 1)) * plotW);
        const yOf = (v) => padT + ((maxP - v) / span) * priceH;
        const pts = series.map((p, i) => xOf(i).toFixed(1) + ',' + yOf(p.price).toFixed(1)).join(' ');
        const avgPts = series.map((p, i) => xOf(i).toFixed(1) + ',' + yOf(p.avg ?? p.price).toFixed(1)).join(' ');
        const col = !pre || series[series.length - 1].price >= pre ? upCol : dnCol;
        const area = padL + ',' + (padT + priceH) + ' ' + pts + ' ' + xOf(series.length - 1).toFixed(1) + ',' + (padT + priceH);
        const baseY = pre > 0 ? yOf(pre) : padT + priceH / 2;
        const vols = series.map((p, i) => {
          const bh = Math.max(1, (Number(p.vol || 0) / maxVol) * volH);
          const prev = i > 0 ? series[i - 1].price : pre || p.price;
          const bw = Math.max(1, plotW / Math.max(series.length, 40));
          return '<rect x="' + (xOf(i) - bw / 2).toFixed(1) + '" y="' + (volTop + volH - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="' + (p.price >= prev ? upCol : dnCol) + '" fill-opacity="0.55"/>';
        }).join('');
        return '<svg id="mktSvg" viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="160" style="display:block;overflow:visible;">' +
          '<line x1="' + padL + '" y1="' + baseY.toFixed(1) + '" x2="' + (padL + plotW) + '" y2="' + baseY.toFixed(1) + '" stroke="rgba(148,163,184,0.45)" stroke-dasharray="3 3"/>' +
          '<polygon points="' + area + '" fill="' + col + '" fill-opacity="0.12"/>' +
          '<polyline fill="none" stroke="#f59e0b" stroke-width="1.1" stroke-dasharray="3 2" points="' + avgPts + '"/>' +
          '<polyline fill="none" stroke="' + col + '" stroke-width="1.6" points="' + pts + '"/>' +
          vols +
          '<text x="' + (W - 2) + '" y="' + (padT + 9) + '" text-anchor="end" font-size="9" fill="' + upCol + '">' + maxP.toFixed(2) + '</text>' +
          '<text x="' + (W - 2) + '" y="' + (padT + priceH) + '" text-anchor="end" font-size="9" fill="' + dnCol + '">' + minP.toFixed(2) + '</text>' +
          '<line id="mktCrossX" x1="0" y1="' + padT + '" x2="0" y2="' + (volTop + volH) + '" stroke="#0ea5e9" stroke-dasharray="2 2" style="display:none"/>' +
          '</svg>';
      }

      const minP = Math.min(...series.map((p) => p.low));
      const maxP = Math.max(...series.map((p) => p.high));
      const span = Math.max(1e-6, maxP - minP);
      const stepW = plotW / Math.max(series.length, 1);
      const cw = Math.max(2, Math.min(7, stepW * 0.64));
      const xOf = (i) => padL + (i + 0.5) * stepW;
      const yOf = (v) => padT + ((maxP - v) / span) * priceH;
      const candles = series.map((p, i) => {
        const cx = xOf(i), col = p.close >= p.open ? upCol : dnCol;
        const bh = Math.max(1, (Number(p.vol || 0) / maxVol) * volH);
        const bodyH = Math.max(1.5, Math.abs(yOf(p.open) - yOf(p.close)));
        return '<line x1="' + cx.toFixed(1) + '" y1="' + yOf(p.high).toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + yOf(p.low).toFixed(1) + '" stroke="' + col + '"/>' +
          '<rect x="' + (cx - cw / 2).toFixed(1) + '" y="' + yOf(Math.max(p.open, p.close)).toFixed(1) + '" width="' + cw.toFixed(1) + '" height="' + bodyH.toFixed(1) + '" fill="' + col + '"/>' +
          '<rect x="' + (cx - cw / 2).toFixed(1) + '" y="' + (volTop + volH - bh).toFixed(1) + '" width="' + cw.toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="' + col + '" fill-opacity="0.5"/>';
      }).join('');
      const maLine = (key, c) => {
        const pts = [];
        for (let i = 0; i < series.length; i++) {
          if (series[i][key] !== null && series[i][key] !== undefined) pts.push(xOf(i).toFixed(1) + ',' + yOf(series[i][key]).toFixed(1));
        }
        return pts.length >= 2 ? '<polyline fill="none" stroke="' + c + '" stroke-width="1.1" points="' + pts.join(' ') + '"/>' : '';
      };
      return '<svg id="mktSvg" viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="160" style="display:block;overflow:visible;">' +
        candles + maLine('ma5', '#f59e0b') + maLine('ma10', '#38bdf8') + maLine('ma20', '#a855f7') +
        '<text x="' + (W - 2) + '" y="' + (padT + 9) + '" text-anchor="end" font-size="9" fill="#94a3b8">' + maxP.toFixed(2) + '</text>' +
        '<text x="' + (W - 2) + '" y="' + (padT + priceH) + '" text-anchor="end" font-size="9" fill="#94a3b8">' + minP.toFixed(2) + '</text>' +
        '<line id="mktCrossX" x1="0" y1="' + padT + '" x2="0" y2="' + (volTop + volH) + '" stroke="#0ea5e9" stroke-dasharray="2 2" style="display:none"/>' +
        '</svg>';
    }

    function renderMarketUi() {
      const snap = marketSnapshot;
      const cfg = snap?.config || { watchlist: [], pinnedSecid: '1.000001', alertsEnabled: true, alertThresholdPct: 3, desktopNotify: false, colorScheme: 'cn' };
      const scheme = cfg.colorScheme || 'cn';

      const th = Number(cfg.alertThresholdPct || 0);
      const alertBtn = document.getElementById('mktAlertBtn');
      alertBtn.classList.toggle('active', cfg.alertsEnabled && th > 0);
      alertBtn.textContent = cfg.alertsEnabled && th > 0 ? '异动: ±' + th + '%' : '异动: 关';
      const notifyBtn = document.getElementById('mktNotifyBtn');
      notifyBtn.classList.toggle('active', Boolean(cfg.desktopNotify));
      notifyBtn.textContent = cfg.desktopNotify ? '通知: 开' : '通知: 关';
      document.getElementById('mktSchemeBtn').textContent = scheme === 'intl' ? '绿涨红跌' : '红涨绿跌';

      const alertBanner = document.getElementById('mktAlertBanner');
      const alerts = Array.isArray(snap?.alerts) ? snap.alerts : [];
      if (alerts.length) {
        alertBanner.classList.add('is-open');
        alertBanner.innerHTML = '<span><strong>⚡ 异动：</strong>' + alerts.map((a) =>
          '<button type="button" class="pill-btn" data-mkt-secid="' + esc(a.secid) + '" style="margin-left:4px;color:' + mktColor(a.changePct, scheme) + '">' + esc(a.name) + ' ' + mktPct(a.changePct) + '</button>'
        ).join('') + '</span>';
      } else {
        alertBanner.classList.remove('is-open');
        alertBanner.innerHTML = '';
      }

      document.getElementById('mktUpdatedAt').textContent = snap?.updatedAt
        ? (snap.stale ? '离线缓存 · ' : '') + new Date(snap.updatedAt).toLocaleTimeString()
        : '--';

      const cardHtml = (list) => (Array.isArray(list) ? list : []).map((q) => {
        const col = mktColor(q.changePct, scheme);
        return '<button type="button" class="mkt-mini-card' + (q.secid === marketSelectedSecid ? ' active' : '') + '" data-mkt-secid="' + esc(q.secid) + '">' +
          '<div class="mkt-mini-head"><span>' + esc(q.name) + '</span><span>' + esc(q.unit || q.marketLabel || '') + '</span></div>' +
          '<div class="mkt-mini-price" style="color:' + col + '">' + mktPrice(q.price) + '</div>' +
          '<div class="mkt-mini-chg" style="color:' + col + '">' + mktPct(q.changePct) + '</div></button>';
      }).join('');

      document.getElementById('mktIndicesGrid').innerHTML = cardHtml(snap?.indices);
      document.getElementById('mktGoldGrid').innerHTML = cardHtml(snap?.gold);
      const wl = Array.isArray(snap?.watchlist) ? snap.watchlist : [];
      document.getElementById('mktWatchList').innerHTML = wl.length
        ? wl.map((q) => {
            const col = mktColor(q.changePct, scheme);
            const isPin = cfg.pinnedSecid === q.secid;
            return '<div class="mkt-watch-chip' + (q.secid === marketSelectedSecid ? ' active' : '') + '" data-mkt-secid="' + esc(q.secid) + '">' +
              '<strong>' + esc(q.name) + '</strong>' +
              '<span style="font-family:ui-monospace,monospace;">' + mktPrice(q.price) + '</span>' +
              '<span style="font-family:ui-monospace,monospace;font-weight:700;color:' + col + '">' + mktPct(q.changePct) + '</span>' +
              '<button type="button" class="mkt-chip-act" data-mkt-pin="' + esc(q.secid) + '">' + (isPin ? '📌' : '📍') + '</button>' +
              '<button type="button" class="mkt-chip-act" data-mkt-rm="' + esc(q.secid) + '">×</button></div>';
          }).join('')
        : '<div style="color:var(--muted);font-size:11.5px;">暂无自选，请在上方搜索添加</div>';

      for (const b of document.querySelectorAll('#mktRangeGroup [data-range]')) {
        b.classList.toggle('active', b.getAttribute('data-range') === marketSelectedRange);
      }

      const det = marketDetail;
      const q = det?.quote || {};
      const detCol = mktColor(q.changePct, scheme);
      document.getElementById('mktDetName').textContent = q.name || '--';
      document.getElementById('mktDetCode').textContent = q.code ? q.code + ' · ' + (q.marketLabel || '') : '--';
      const pEl = document.getElementById('mktDetPrice');
      pEl.textContent = mktPrice(q.price);
      pEl.style.color = detCol;
      const cEl = document.getElementById('mktDetChg');
      cEl.textContent = (q.changeAmt !== null && q.changeAmt !== undefined ? (q.changeAmt > 0 ? '+' : '') + mktPrice(q.changeAmt) : '--') + ' (' + mktPct(q.changePct) + ')';
      cEl.style.color = detCol;

      const inWatch = wl.some((w) => w.secid === (det?.secid || marketSelectedSecid));
      const wBtn = document.getElementById('mktDetWatchBtn');
      wBtn.classList.toggle('ok-active', inWatch);
      wBtn.textContent = inWatch ? '✓ 已自选' : '+ 自选';
      const pBtn = document.getElementById('mktDetPinBtn');
      const isPinned = cfg.pinnedSecid === (det?.secid || marketSelectedSecid);
      pBtn.classList.toggle('active', isPinned);
      pBtn.textContent = isPinned ? '📌 已置顶' : '📌 置顶';

      document.getElementById('mktChartWrap').innerHTML = det ? buildMarketSvg(det, scheme) : '';

      const mList = [
        ['今开', mktPrice(q.open)], ['昨收', mktPrice(q.preClose)], ['最高', mktPrice(q.high)],
        ['最低', mktPrice(q.low)], ['成交额', mktAmount(q.amount)], ['总市值', mktAmount(q.totalCap)],
      ];
      document.getElementById('mktDetMetrics').innerHTML = mList.map(([k, v]) =>
        '<div class="mkt-metric"><div class="mkt-metric-k">' + k + '</div><div class="mkt-metric-v">' + esc(v) + '</div></div>'
      ).join('');

      const ob = det?.orderBook;
      const bookEl = document.getElementById('mktDetBook');
      if (ob) {
        const upCol = scheme === 'intl' ? '#10b981' : '#ef4444';
        const dnCol = scheme === 'intl' ? '#ef4444' : '#10b981';
        const mkRows = (rows, bc) => rows.map((r) => {
          const w = Math.min(100, Math.round(((r.vol || 0) / Math.max(1, ob.maxVol)) * 100));
          const pc = q.preClose && r.price ? (r.price > q.preClose ? upCol : r.price < q.preClose ? dnCol : 'inherit') : 'inherit';
          return '<div class="mkt-book-row"><div class="mkt-book-bar" style="width:' + w + '%;background:' + bc + '"></div><span>' + r.label + '</span><span style="color:' + pc + ';text-align:right;">' + mktPrice(r.price) + '</span><span style="text-align:right;color:var(--muted);">' + (r.vol ?? '--') + '</span></div>';
        }).join('');
        bookEl.innerHTML = '<div style="font-weight:700;margin-bottom:4px;">盘口五档</div>' + mkRows(ob.asks, dnCol) + '<div class="mkt-book-sep"></div>' + mkRows(ob.bids, upCol);
      } else {
        bookEl.innerHTML = '<div style="color:var(--muted);">该品种无个股五档挂单 · 量比 ' + (q.volumeRatio ?? '--') + '</div>';
      }
    }

    async function refreshMarketSnapshot(force) {
      try {
        const resp = await fetch(apiUrl('/api/market/snapshot' + (force ? '?force=1' : '')), { headers: apiHeaders() });
        if (!resp.ok) return;
        const data = await resp.json();
        if (data?.snapshot) {
          marketSnapshot = data.snapshot;
          renderMarketUi();
        }
      } catch {}
    }

    async function refreshMarketDetail(secid, range) {
      marketSelectedSecid = secid || '1.000001';
      marketSelectedRange = range || '1d';
      try {
        const resp = await fetch(apiUrl('/api/market/detail?secid=' + encodeURIComponent(marketSelectedSecid) + '&range=' + encodeURIComponent(marketSelectedRange)), { headers: apiHeaders() });
        if (!resp.ok) return;
        const data = await resp.json();
        if (data?.detail) {
          marketDetail = data.detail;
          renderMarketUi();
        }
      } catch {}
    }

    document.getElementById('mktSearchInput').addEventListener('input', (e) => {
      const q = String(e.target.value || '').trim();
      const drop = document.getElementById('mktSearchDrop');
      if (marketSearchTimer) clearTimeout(marketSearchTimer);
      if (!q) {
        marketSearchResults = [];
        drop.classList.remove('is-open');
        drop.innerHTML = '';
        return;
      }
      marketSearchTimer = setTimeout(async () => {
        try {
          const resp = await fetch(apiUrl('/api/market/search?q=' + encodeURIComponent(q)), { headers: apiHeaders() });
          const data = await resp.json();
          marketSearchResults = Array.isArray(data?.results) ? data.results : [];
          const watchSet = new Set((marketSnapshot?.config?.watchlist || []).map((w) => w.secid));
          drop.innerHTML = marketSearchResults.length
            ? marketSearchResults.map((item) => {
                const added = watchSet.has(item.secid);
                return '<div class="mkt-search-item" data-mkt-view="' + esc(item.secid) + '">' +
                  '<span><strong>' + esc(item.name) + '</strong> <span style="color:var(--muted)">' + esc(item.code) + '</span></span>' +
                  '<button type="button" class="pill-btn' + (added ? ' ok-active' : '') + '" data-mkt-add="' + esc(item.secid) + '">' + (added ? '✓ 已自选' : '+ 自选') + '</button></div>';
              }).join('')
            : '<div class="mkt-search-item" style="color:var(--muted);">未找到匹配结果</div>';
          drop.classList.add('is-open');
        } catch {}
      }, 260);
    });

    document.getElementById('mktSearchDrop').addEventListener('click', async (e) => {
      const addBtn = e.target.closest('[data-mkt-add]');
      if (addBtn) {
        e.stopPropagation();
        const item = marketSearchResults.find((x) => x.secid === addBtn.getAttribute('data-mkt-add'));
        if (!item) return;
        const inList = (marketSnapshot?.config?.watchlist || []).some((w) => w.secid === item.secid);
        await fetch(apiUrl('/api/market/watchlist'), {
          method: 'POST',
          headers: apiHeaders(),
          body: JSON.stringify({ action: inList ? 'remove' : 'add', secid: item.secid, item }),
        });
        await refreshMarketSnapshot(true);
        document.getElementById('mktSearchDrop').classList.remove('is-open');
        return;
      }
      const row = e.target.closest('[data-mkt-view]');
      if (row) {
        document.getElementById('mktSearchDrop').classList.remove('is-open');
        refreshMarketDetail(row.getAttribute('data-mkt-view'), marketSelectedRange);
      }
    });

    document.getElementById('tabMarket').addEventListener('click', async (e) => {
      if (!e.target.closest('.mkt-search-wrap')) {
        document.getElementById('mktSearchDrop').classList.remove('is-open');
      }
      const pinBtn = e.target.closest('[data-mkt-pin]');
      if (pinBtn) {
        e.stopPropagation();
        await fetch(apiUrl('/api/market/config'), { method: 'POST', headers: apiHeaders(), body: JSON.stringify({ pinnedSecid: pinBtn.getAttribute('data-mkt-pin') }) });
        await refreshMarketSnapshot(true);
        return;
      }
      const rmBtn = e.target.closest('[data-mkt-rm]');
      if (rmBtn) {
        e.stopPropagation();
        const sid = rmBtn.getAttribute('data-mkt-rm');
        await fetch(apiUrl('/api/market/watchlist'), { method: 'POST', headers: apiHeaders(), body: JSON.stringify({ action: 'remove', secid: sid }) });
        await refreshMarketSnapshot(true);
        if (marketSelectedSecid === sid) refreshMarketDetail('1.000001', marketSelectedRange);
        return;
      }
      const card = e.target.closest('[data-mkt-secid]');
      if (card) {
        refreshMarketDetail(card.getAttribute('data-mkt-secid'), marketSelectedRange);
      }
    });

    document.getElementById('mktRangeGroup').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-range]');
      if (btn) refreshMarketDetail(marketSelectedSecid, btn.getAttribute('data-range'));
    });

    document.getElementById('mktDetWatchBtn').addEventListener('click', async () => {
      const q = marketDetail?.quote;
      if (!q?.secid) return;
      const inList = (marketSnapshot?.config?.watchlist || []).some((w) => w.secid === q.secid);
      await fetch(apiUrl('/api/market/watchlist'), {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({ action: inList ? 'remove' : 'add', secid: q.secid, item: { secid: q.secid, code: q.code, name: q.name, marketLabel: q.marketLabel } }),
      });
      await refreshMarketSnapshot(true);
    });

    document.getElementById('mktDetPinBtn').addEventListener('click', async () => {
      await fetch(apiUrl('/api/market/config'), { method: 'POST', headers: apiHeaders(), body: JSON.stringify({ pinnedSecid: marketSelectedSecid }) });
      await refreshMarketSnapshot(true);
    });

    document.getElementById('mktAlertBtn').addEventListener('click', async () => {
      const cur = Number(marketSnapshot?.config?.alertThresholdPct ?? 3);
      const cycle = [3, 5, 2, 0];
      const nextVal = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
      await fetch(apiUrl('/api/market/config'), { method: 'POST', headers: apiHeaders(), body: JSON.stringify({ alertsEnabled: nextVal > 0, alertThresholdPct: nextVal }) });
      await refreshMarketSnapshot(true);
    });

    document.getElementById('mktNotifyBtn').addEventListener('click', async () => {
      const cur = Boolean(marketSnapshot?.config?.desktopNotify);
      if (!cur && typeof Notification !== 'undefined' && Notification.permission === 'default') {
        try { await Notification.requestPermission(); } catch {}
      }
      await fetch(apiUrl('/api/market/config'), { method: 'POST', headers: apiHeaders(), body: JSON.stringify({ desktopNotify: !cur }) });
      await refreshMarketSnapshot(true);
    });

    document.getElementById('mktSchemeBtn').addEventListener('click', async () => {
      const next = marketSnapshot?.config?.colorScheme === 'intl' ? 'cn' : 'intl';
      await fetch(apiUrl('/api/market/config'), { method: 'POST', headers: apiHeaders(), body: JSON.stringify({ colorScheme: next }) });
      await refreshMarketSnapshot(true);
      renderMarketUi();
    });

    document.getElementById('mktRefreshBtn').addEventListener('click', () => {
      refreshMarketSnapshot(true);
      refreshMarketDetail(marketSelectedSecid, marketSelectedRange);
    });

    document.getElementById('mktChartBox').addEventListener('mousemove', (e) => {
      const svg = document.getElementById('mktSvg');
      const series = marketDetail?.series || [];
      if (!svg || !series.length) return;
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const plotFrac = ((e.clientX - rect.left) / rect.width) * 420;
      const ratio = Math.max(0, Math.min(1, (plotFrac - 4) / (420 - 46)));
      const idx = Math.min(series.length - 1, Math.max(0, Math.round(ratio * (series.length - 1))));
      const pt = series[idx];
      const cross = document.getElementById('mktCrossX');
      if (cross) {
        const cx = 4 + (series.length === 1 ? 187 : (idx / (series.length - 1)) * (420 - 46));
        cross.setAttribute('x1', cx.toFixed(1));
        cross.setAttribute('x2', cx.toFixed(1));
        cross.style.display = '';
      }
      const tipEl = document.getElementById('mktHoverTip');
      if (tipEl && pt) {
        tipEl.textContent = marketDetail.chartType === 'trend'
          ? pt.time + ' 价 ' + mktPrice(pt.price) + ' 均 ' + mktPrice(pt.avg) + ' ' + mktPct(pt.changePct)
          : pt.time + ' 开' + mktPrice(pt.open) + ' 高' + mktPrice(pt.high) + ' 低' + mktPrice(pt.low) + ' 收' + mktPrice(pt.close);
      }
    });
    document.getElementById('mktChartBox').addEventListener('mouseleave', () => {
      const cross = document.getElementById('mktCrossX');
      if (cross) cross.style.display = 'none';
      document.getElementById('mktHoverTip').textContent = '悬停走势图查看精确价位与均线';
    });

    refreshState();
    setInterval(() => {
      refreshState();
      if (activeTab === 'market') {
        refreshMarketSnapshot(false);
        refreshMarketDetail(marketSelectedSecid, marketSelectedRange);
      }
    }, 3000);
  </script>
</body>
</html>`;
}
