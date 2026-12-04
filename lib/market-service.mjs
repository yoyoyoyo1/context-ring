import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getPluginPaths } from './paths.mjs';

export const PRESET_INDICES = Object.freeze([
  Object.freeze({ secid: '1.000001', code: '000001', name: '上证指数', group: 'index', marketLabel: '指数', unit: '' }),
  Object.freeze({ secid: '0.399001', code: '399001', name: '深证成指', group: 'index', marketLabel: '指数', unit: '' }),
  Object.freeze({ secid: '0.399006', code: '399006', name: '创业板指', group: 'index', marketLabel: '指数', unit: '' }),
  Object.freeze({ secid: '1.000688', code: '000688', name: '科创50', group: 'index', marketLabel: '指数', unit: '' }),
]);

export const PRESET_GOLD = Object.freeze([
  Object.freeze({ secid: '118.AU9999', code: 'AU9999', name: '黄金9999', group: 'gold', marketLabel: '上金所', unit: '元/克' }),
  Object.freeze({ secid: '113.aum', code: 'aum', name: '沪金主连', group: 'gold', marketLabel: '上期所', unit: '元/克' }),
  Object.freeze({ secid: '122.XAU', code: 'XAU', name: '伦敦金现', group: 'gold', marketLabel: '国际', unit: '美元/盎司' }),
  Object.freeze({ secid: '101.GC00Y', code: 'GC00Y', name: 'COMEX黄金', group: 'gold', marketLabel: '期货', unit: '美元/盎司' }),
]);

export const DEFAULT_WATCHLIST = Object.freeze([
  Object.freeze({ secid: '1.600519', code: '600519', name: '贵州茅台', marketLabel: '沪A' }),
  Object.freeze({ secid: '0.300750', code: '300750', name: '宁德时代', marketLabel: '深A' }),
]);

export const DEFAULT_MARKET_CONFIG = Object.freeze({
  watchlist: DEFAULT_WATCHLIST,
  pinnedSecid: '1.000001',
  alertsEnabled: true,
  alertThresholdPct: 3,
  desktopNotify: false,
  colorScheme: 'cn',
});

const SECID_PATTERN = /^\d+\.[A-Za-z0-9_]+$/;
const EASTMONEY_HEADERS = Object.freeze({
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Referer: 'https://quote.eastmoney.com/',
});

function toFiniteNum(value) {
  if (value === null || value === undefined || value === '' || value === '-') {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function normalizeSecid(rawSecid = '') {
  const clean = String(rawSecid || '').trim();
  return SECID_PATTERN.test(clean) ? clean : '';
}

function resolveMarketLabel(secid, fallback = '') {
  if (fallback) return String(fallback).slice(0, 12);
  const [mkt, code = ''] = String(secid || '').split('.');
  if (mkt === '1') return code.startsWith('000') ? '沪指' : '沪A';
  if (mkt === '0') return code.startsWith('399') ? '深指' : code.startsWith('30') ? '创业板' : '深A';
  if (mkt === '118') return '上金所';
  if (mkt === '113') return '上期所';
  if (mkt === '122') return '国际金';
  if (mkt === '101') return 'COMEX';
  return 'A股';
}

function normalizeWatchlistItem(item) {
  if (!item || typeof item !== 'object') return null;
  const secid = normalizeSecid(item.secid || item.QuoteID);
  if (!secid) return null;
  const codeFromSecid = secid.split('.')[1] || '';
  const code = String(item.code || item.Code || codeFromSecid).trim().slice(0, 24);
  const name = String(item.name || item.Name || code || secid).trim().slice(0, 40);
  const marketLabel = resolveMarketLabel(secid, item.marketLabel || item.SecurityTypeName || '');
  return { secid, code, name, marketLabel };
}

export function normalizeMarketConfig(input = {}, { useDefaultWatchlist = false } = {}) {
  const raw = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  let watchlist;
  if (Array.isArray(raw.watchlist)) {
    const seen = new Set();
    watchlist = [];
    for (const item of raw.watchlist) {
      const norm = normalizeWatchlistItem(item);
      if (!norm || seen.has(norm.secid)) continue;
      seen.add(norm.secid);
      watchlist.push(norm);
      if (watchlist.length >= 30) break;
    }
  } else {
    watchlist = useDefaultWatchlist ? DEFAULT_WATCHLIST.map((x) => ({ ...x })) : [];
  }

  const pinnedSecid = normalizeSecid(raw.pinnedSecid) || DEFAULT_MARKET_CONFIG.pinnedSecid;
  const rawThreshold = toFiniteNum(raw.alertThresholdPct);
  const alertThresholdPct =
    rawThreshold !== null && rawThreshold >= 0 && rawThreshold <= 20
      ? Math.round(rawThreshold * 10) / 10
      : DEFAULT_MARKET_CONFIG.alertThresholdPct;

  return {
    watchlist,
    pinnedSecid,
    alertsEnabled:
      typeof raw.alertsEnabled === 'boolean' ? raw.alertsEnabled : DEFAULT_MARKET_CONFIG.alertsEnabled,
    alertThresholdPct,
    desktopNotify:
      typeof raw.desktopNotify === 'boolean' ? raw.desktopNotify : DEFAULT_MARKET_CONFIG.desktopNotify,
    colorScheme: ['cn', 'intl'].includes(raw.colorScheme) ? raw.colorScheme : DEFAULT_MARKET_CONFIG.colorScheme,
  };
}

function parseQuoteItem(row, meta = {}) {
  const mkt = row?.f13 !== undefined && row?.f13 !== null ? String(row.f13) : '';
  const code = String(row?.f12 || meta.code || '').trim();
  const secid = normalizeSecid(meta.secid || (mkt && code ? `${mkt}.${code}` : ''));
  const price = toFiniteNum(row?.f2);
  const preClose = toFiniteNum(row?.f18);
  let changePct = toFiniteNum(row?.f3);
  let changeAmt = toFiniteNum(row?.f4);
  if (changeAmt === null && price !== null && preClose !== null && preClose > 0) {
    changeAmt = Math.round((price - preClose) * 1000) / 1000;
  }
  if (changePct === null && changeAmt !== null && preClose !== null && preClose > 0) {
    changePct = Math.round((changeAmt / preClose) * 10000) / 100;
  }

  return {
    secid,
    code,
    name: String(row?.f14 || meta.name || code || secid).trim(),
    group: meta.group || 'stock',
    marketLabel: meta.marketLabel || resolveMarketLabel(secid),
    unit: meta.unit || '',
    price,
    changePct,
    changeAmt,
    volume: toFiniteNum(row?.f5),
    amount: toFiniteNum(row?.f6),
    turnover: toFiniteNum(row?.f8),
    pe: toFiniteNum(row?.f9),
    pb: toFiniteNum(row?.f23),
    high: toFiniteNum(row?.f15),
    low: toFiniteNum(row?.f16),
    open: toFiniteNum(row?.f17),
    preClose,
    totalCap: toFiniteNum(row?.f20),
  };
}

function parseOrderBook(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const askDefs = [
    ['卖5', 'f31', 'f32'],
    ['卖4', 'f33', 'f34'],
    ['卖3', 'f35', 'f36'],
    ['卖2', 'f37', 'f38'],
    ['卖1', 'f39', 'f40'],
  ];
  const bidDefs = [
    ['买1', 'f19', 'f20'],
    ['买2', 'f17', 'f18'],
    ['买3', 'f15', 'f16'],
    ['买4', 'f13', 'f14'],
    ['买5', 'f11', 'f12'],
  ];

  const asks = askDefs.map(([label, pKey, vKey]) => ({
    label,
    price: toFiniteNum(raw[pKey]),
    vol: toFiniteNum(raw[vKey]),
  }));
  const bids = bidDefs.map(([label, pKey, vKey]) => ({
    label,
    price: toFiniteNum(raw[pKey]),
    vol: toFiniteNum(raw[vKey]),
  }));

  const hasValid = [...asks, ...bids].some((item) => item.price !== null && item.price > 0);
  if (!hasValid) return null;

  const maxVol = Math.max(
    1,
    ...[...asks, ...bids].map((item) => (item.vol !== null && item.vol > 0 ? item.vol : 0))
  );
  return { asks, bids, maxVol };
}

export function parseTrendSeries(trends = [], preClose = null) {
  const base = toFiniteNum(preClose);
  const points = [];
  for (const line of Array.isArray(trends) ? trends : []) {
    const parts = String(line || '').split(',');
    if (parts.length < 3) continue;
    const price = toFiniteNum(parts[2]);
    if (price === null) continue;
    const avg = toFiniteNum(parts[7]) ?? price;
    const vol = toFiniteNum(parts[5]) ?? 0;
    const amount = toFiniteNum(parts[6]) ?? 0;
    const changePct = base && base > 0 ? Math.round(((price - base) / base) * 10000) / 100 : null;
    points.push({
      time: parts[0],
      price,
      avg,
      vol,
      amount,
      changePct,
    });
  }
  return points;
}

export function parseKlineSeries(klines = []) {
  const points = [];
  for (const line of Array.isArray(klines) ? klines : []) {
    const parts = String(line || '').split(',');
    if (parts.length < 6) continue;
    const open = toFiniteNum(parts[1]);
    const close = toFiniteNum(parts[2]);
    const high = toFiniteNum(parts[3]);
    const low = toFiniteNum(parts[4]);
    if (open === null || close === null || high === null || low === null) continue;
    points.push({
      time: parts[0],
      open,
      close,
      high,
      low,
      vol: toFiniteNum(parts[5]) ?? 0,
      amount: toFiniteNum(parts[6]) ?? 0,
      amp: toFiniteNum(parts[7]),
      changePct: toFiniteNum(parts[8]),
      changeAmt: toFiniteNum(parts[9]),
      turnover: toFiniteNum(parts[10]),
      ma5: null,
      ma10: null,
      ma20: null,
    });
  }

  for (let i = 0; i < points.length; i++) {
    for (const [period, key] of [
      [5, 'ma5'],
      [10, 'ma10'],
      [20, 'ma20'],
    ]) {
      if (i + 1 >= period) {
        let sum = 0;
        for (let j = i - period + 1; j <= i; j++) {
          sum += points[j].close;
        }
        points[i][key] = Math.round((sum / period) * 1000) / 1000;
      }
    }
  }
  return points;
}

export function evaluateMarketAlerts(quotes = [], config = DEFAULT_MARKET_CONFIG) {
  if (!config?.alertsEnabled || !config?.alertThresholdPct || config.alertThresholdPct <= 0) {
    return [];
  }
  const threshold = Number(config.alertThresholdPct);
  const alerts = [];
  const seen = new Set();
  for (const q of quotes) {
    if (!q || !q.secid || seen.has(q.secid)) continue;
    if (q.changePct === null || q.changePct === undefined) continue;
    if (Math.abs(q.changePct) >= threshold) {
      seen.add(q.secid);
      alerts.push({
        secid: q.secid,
        code: q.code,
        name: q.name,
        price: q.price,
        changePct: q.changePct,
        direction: q.changePct >= 0 ? 'up' : 'down',
      });
    }
  }
  return alerts;
}

/**
 * 创建 A 股与黄金行情数据服务（基于东方财富公开接口 + 本地自选配置持久化）
 */
export function createMarketService(options = {}) {
  const dataDir = options.dataDir || getPluginPaths(os.homedir()).dataDir;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const configFile = path.join(dataDir, 'market-config.json');

  const snapshotCache = { key: '', ts: 0, value: null };
  const detailCache = new Map();
  const searchCache = new Map();

  function getConfig() {
    try {
      if (!fs.existsSync(configFile)) {
        return normalizeMarketConfig({}, { useDefaultWatchlist: true });
      }
      const parsed = JSON.parse(fs.readFileSync(configFile, 'utf8'));
      return normalizeMarketConfig(parsed, { useDefaultWatchlist: false });
    } catch {
      return normalizeMarketConfig({}, { useDefaultWatchlist: true });
    }
  }

  function saveConfig(nextConfig) {
    const clean = normalizeMarketConfig(nextConfig, { useDefaultWatchlist: false });
    fs.mkdirSync(dataDir, { recursive: true });
    const tempFile = `${configFile}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tempFile, `${JSON.stringify(clean, null, 2)}\n`, 'utf8');
    try {
      fs.renameSync(tempFile, configFile);
    } catch {
      fs.copyFileSync(tempFile, configFile);
      try {
        fs.unlinkSync(tempFile);
      } catch {}
    }
    return clean;
  }

  function setConfig(patch = {}) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new Error('行情设置参数必须是对象');
    }
    const cur = getConfig();
    return saveConfig({ ...cur, ...patch });
  }

  function addWatchlistItem(item) {
    const norm = normalizeWatchlistItem(item);
    if (!norm) {
      throw new Error('无效的证券代码格式');
    }
    const cur = getConfig();
    const exists = cur.watchlist.some((w) => w.secid === norm.secid);
    if (!exists) {
      cur.watchlist.push(norm);
    }
    return saveConfig(cur);
  }

  function removeWatchlistItem(secidRaw) {
    const secid = normalizeSecid(secidRaw);
    const cur = getConfig();
    const nextList = cur.watchlist.filter((w) => w.secid !== secid);
    const nextPinned = cur.pinnedSecid === secid ? DEFAULT_MARKET_CONFIG.pinnedSecid : cur.pinnedSecid;
    return saveConfig({ ...cur, watchlist: nextList, pinnedSecid: nextPinned });
  }

  async function fetchJson(url, timeoutMs = 4500) {
    if (typeof fetchImpl !== 'function') {
      throw new Error('当前运行时缺少 fetch 支持');
    }
    const resp = await fetchImpl(url, {
      headers: EASTMONEY_HEADERS,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return resp.json();
  }

  async function getSnapshot({ force = false } = {}) {
    const config = getConfig();
    const metaBySecid = new Map();
    for (const item of PRESET_INDICES) metaBySecid.set(item.secid, item);
    for (const item of PRESET_GOLD) metaBySecid.set(item.secid, item);
    for (const item of config.watchlist) {
      if (!metaBySecid.has(item.secid)) {
        metaBySecid.set(item.secid, { ...item, group: 'stock', unit: '' });
      }
    }
    if (config.pinnedSecid && !metaBySecid.has(config.pinnedSecid)) {
      metaBySecid.set(config.pinnedSecid, {
        secid: config.pinnedSecid,
        code: config.pinnedSecid.split('.')[1] || config.pinnedSecid,
        name: config.pinnedSecid,
        group: 'stock',
        marketLabel: resolveMarketLabel(config.pinnedSecid),
        unit: '',
      });
    }

    const secids = Array.from(metaBySecid.keys());
    const cacheKey = secids.join(',');
    const now = Date.now();
    if (!force && snapshotCache.value && snapshotCache.key === cacheKey && now - snapshotCache.ts < 4000) {
      const cachedVal = snapshotCache.value;
      const allQuotes = [...cachedVal.indices, ...cachedVal.gold, ...cachedVal.watchlist];
      const pinned = allQuotes.find((q) => q.secid === config.pinnedSecid) || cachedVal.indices[0] || null;
      return {
        ...cachedVal,
        config,
        pinned,
        alerts: evaluateMarketAlerts([...cachedVal.gold, ...cachedVal.watchlist], config),
      };
    }

    try {
      const url = `https://push2.eastmoney.com/api/qt/ulist.np/get?fltt=2&fields=f12,f13,f14,f2,f3,f4,f5,f6,f8,f9,f15,f16,f17,f18,f20,f23&secids=${encodeURIComponent(cacheKey)}`;
      const json = await fetchJson(url);
      const diff = Array.isArray(json?.data?.diff) ? json.data.diff : [];
      const quoteBySecid = new Map();
      for (const row of diff) {
        const sid = `${row?.f13}.${row?.f12}`;
        const meta = metaBySecid.get(sid) || {};
        quoteBySecid.set(sid, parseQuoteItem(row, { ...meta, secid: sid }));
      }

      const mapGroup = (list) =>
        list.map((meta) => quoteBySecid.get(meta.secid) || parseQuoteItem({}, meta));

      const indices = mapGroup(PRESET_INDICES);
      const gold = mapGroup(PRESET_GOLD);
      const watchlist = mapGroup(config.watchlist);
      const allQuotes = [...indices, ...gold, ...watchlist];
      const pinned =
        quoteBySecid.get(config.pinnedSecid) ||
        allQuotes.find((q) => q.secid === config.pinnedSecid) ||
        indices[0] ||
        null;

      const snapshot = {
        ok: true,
        stale: false,
        error: '',
        updatedAt: now,
        indices,
        gold,
        watchlist,
        pinned,
        alerts: evaluateMarketAlerts([...gold, ...watchlist], config),
        config,
      };
      snapshotCache.key = cacheKey;
      snapshotCache.ts = now;
      snapshotCache.value = snapshot;
      return snapshot;
    } catch (err) {
      if (snapshotCache.value) {
        const prev = snapshotCache.value;
        const allQuotes = [...prev.indices, ...prev.gold, ...prev.watchlist];
        const pinned = allQuotes.find((q) => q.secid === config.pinnedSecid) || prev.indices[0] || null;
        return {
          ...prev,
          stale: true,
          error: err?.message || String(err),
          config,
          pinned,
          alerts: evaluateMarketAlerts([...prev.gold, ...prev.watchlist], config),
        };
      }
      const fallbackGroup = (list) => list.map((meta) => parseQuoteItem({}, meta));
      const indices = fallbackGroup(PRESET_INDICES);
      const gold = fallbackGroup(PRESET_GOLD);
      const watchlist = fallbackGroup(config.watchlist);
      return {
        ok: false,
        stale: true,
        error: err?.message || String(err),
        updatedAt: now,
        indices,
        gold,
        watchlist,
        pinned: indices[0] || null,
        alerts: [],
        config,
      };
    }
  }

  async function getDetail(secidRaw, range = '1d') {
    const secid = normalizeSecid(secidRaw) || DEFAULT_MARKET_CONFIG.pinnedSecid;
    const cleanRange = ['1d', '5d', '101', '102'].includes(range) ? range : '1d';
    const cacheKey = `${secid}|${cleanRange}`;
    const ttl = cleanRange === '1d' ? 4000 : 12000;
    const now = Date.now();
    const cached = detailCache.get(cacheKey);
    if (cached && now - cached.ts < ttl) {
      return cached.value;
    }

    const config = getConfig();
    const knownMeta =
      PRESET_INDICES.find((x) => x.secid === secid) ||
      PRESET_GOLD.find((x) => x.secid === secid) ||
      config.watchlist.find((x) => x.secid === secid) ||
      {};

    const detailUrl = `https://push2.eastmoney.com/api/qt/stock/get?fltt=2&invt=2&secid=${encodeURIComponent(secid)}`;
    const listUrl = `https://push2.eastmoney.com/api/qt/ulist.np/get?fltt=2&fields=f12,f13,f14,f2,f3,f4,f5,f6,f8,f9,f15,f16,f17,f18,f20,f23&secids=${encodeURIComponent(secid)}`;
    const chartUrl =
      cleanRange === '1d' || cleanRange === '5d'
        ? `https://push2his.eastmoney.com/api/qt/stock/trends2/get?fields1=f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13&fields2=f51,f52,f53,f54,f55,f56,f57,f58&iscr=0&ndays=${cleanRange === '5d' ? 5 : 1}&secid=${encodeURIComponent(secid)}`
        : `https://push2his.eastmoney.com/api/qt/stock/kline/get?fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61&klt=${cleanRange}&fqt=1&end=20500101&lmt=80&secid=${encodeURIComponent(secid)}`;

    try {
      const [detailRes, listRes, chartRes] = await Promise.all([
        fetchJson(detailUrl).catch(() => null),
        fetchJson(listUrl).catch(() => null),
        fetchJson(chartUrl),
      ]);

      const rawStock = detailRes?.data || {};
      const listRow = Array.isArray(listRes?.data?.diff) ? listRes.data.diff[0] : null;
      const baseQuote = parseQuoteItem(listRow || {}, { ...knownMeta, secid });

      const price = toFiniteNum(rawStock.f43) ?? baseQuote.price;
      const preClose = toFiniteNum(rawStock.f60) ?? baseQuote.preClose ?? toFiniteNum(chartRes?.data?.preClose);
      let changeAmt = baseQuote.changeAmt;
      let changePct = baseQuote.changePct;
      if (price !== null && preClose !== null && preClose > 0) {
        if (changeAmt === null) changeAmt = Math.round((price - preClose) * 1000) / 1000;
        if (changePct === null) changePct = Math.round(((price - preClose) / preClose) * 10000) / 100;
      }

      const quote = {
        ...baseQuote,
        code: String(rawStock.f57 || baseQuote.code || secid.split('.')[1] || '').trim(),
        name: String(rawStock.f58 || baseQuote.name || secid).trim(),
        price,
        high: toFiniteNum(rawStock.f44) ?? baseQuote.high,
        low: toFiniteNum(rawStock.f45) ?? baseQuote.low,
        open: toFiniteNum(rawStock.f46) ?? baseQuote.open,
        preClose,
        avgPrice: toFiniteNum(rawStock.f71),
        limitUp: toFiniteNum(rawStock.f51),
        limitDown: toFiniteNum(rawStock.f52),
        volumeRatio: toFiniteNum(rawStock.f50),
        volume: toFiniteNum(rawStock.f47) ?? baseQuote.volume,
        amount: toFiniteNum(rawStock.f48) ?? baseQuote.amount,
        totalCap: toFiniteNum(rawStock.f116) ?? baseQuote.totalCap,
        floatCap: toFiniteNum(rawStock.f117),
        changeAmt,
        changePct,
      };

      const isTrend = cleanRange === '1d' || cleanRange === '5d';
      const series = isTrend
        ? parseTrendSeries(chartRes?.data?.trends, preClose)
        : parseKlineSeries(chartRes?.data?.klines);

      const result = {
        ok: true,
        stale: false,
        error: '',
        secid,
        range: cleanRange,
        chartType: isTrend ? 'trend' : 'kline',
        preClose,
        quote,
        orderBook: parseOrderBook(rawStock),
        series,
        inWatchlist: config.watchlist.some((w) => w.secid === secid),
        isPinned: config.pinnedSecid === secid,
      };
      detailCache.set(cacheKey, { ts: now, value: result });
      return result;
    } catch (err) {
      if (cached) {
        return { ...cached.value, stale: true, error: err?.message || String(err) };
      }
      return {
        ok: false,
        stale: true,
        error: err?.message || String(err),
        secid,
        range: cleanRange,
        chartType: cleanRange === '1d' || cleanRange === '5d' ? 'trend' : 'kline',
        preClose: null,
        quote: parseQuoteItem({}, { ...knownMeta, secid }),
        orderBook: null,
        series: [],
        inWatchlist: config.watchlist.some((w) => w.secid === secid),
        isPinned: config.pinnedSecid === secid,
      };
    }
  }

  async function searchSymbols(queryRaw = '') {
    const query = String(queryRaw || '').trim();
    if (!query) return [];
    const cacheKey = query.toLowerCase();
    const now = Date.now();
    const cached = searchCache.get(cacheKey);
    if (cached && now - cached.ts < 60000) {
      return cached.value;
    }

    const url = `https://searchapi.eastmoney.com/api/suggest/get?input=${encodeURIComponent(query)}&type=14&count=12`;
    try {
      const json = await fetchJson(url);
      const rows = Array.isArray(json?.QuotationCodeTable?.Data) ? json.QuotationCodeTable.Data : [];
      const allowedMarkets = new Set(['1', '0', '118', '113', '122', '101']);
      const list = [];
      const seen = new Set();
      for (const r of rows) {
        const secid = normalizeSecid(r?.QuoteID);
        const mkt = String(r?.MktNum || '');
        if (!secid || !allowedMarkets.has(mkt) || seen.has(secid)) continue;
        seen.add(secid);
        list.push({
          secid,
          code: String(r.Code || '').trim(),
          name: String(r.Name || '').trim(),
          pinyin: String(r.PinYin || '').trim(),
          marketLabel: String(r.SecurityTypeName || resolveMarketLabel(secid)).trim(),
        });
        if (list.length >= 10) break;
      }
      searchCache.set(cacheKey, { ts: now, value: list });
      return list;
    } catch {
      return [];
    }
  }

  return {
    configFile,
    getConfig,
    setConfig,
    addWatchlistItem,
    removeWatchlistItem,
    getSnapshot,
    getDetail,
    searchSymbols,
  };
}
