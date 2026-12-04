import fs from 'node:fs';
import path from 'node:path';
import { getCandidateBrainDirs } from './paths.mjs';

// 基于文件路径的内存缓存（按 mtimeMs + size 命中跳过重复解析）
const transcriptParseCache = new Map();
const MAX_CACHE_ENTRIES = 24;

/**
 * 从日志路径中提取 36 位会话 UUID
 */
export function extractConversationIdFromPath(filePath) {
  const normalized = String(filePath || '').replace(/\\/g, '/');
  const match = normalized.match(/\/brain\/([0-9a-fA-F-]{8,128})\//);
  return match ? match[1] : '';
}

/**
 * 根据会话 ID 查找对应的 transcript.jsonl 文件；未传会话 ID 时查找最近活跃会话
 */
export function resolveTranscriptFile(conversationId = '', options = {}) {
  if (options.explicitTranscriptPath && fs.existsSync(options.explicitTranscriptPath)) {
    return {
      conversationId:
        conversationId || extractConversationIdFromPath(options.explicitTranscriptPath) || 'unknown',
      transcriptPath: options.explicitTranscriptPath,
    };
  }

  const brainDirs = options.brainDirs || getCandidateBrainDirs(options);
  const cleanCid = String(conversationId || '').trim();

  // 指定了会话 ID 时严格匹配对应目录，避免新建空白会话时串台显示其他会话的数据
  if (cleanCid) {
    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(cleanCid)) {
      return null;
    }
    for (const brainDir of brainDirs) {
      const candidate = path.join(brainDir, cleanCid, '.system_generated', 'logs', 'transcript.jsonl');
      if (fs.existsSync(candidate)) {
        return { conversationId: cleanCid, transcriptPath: candidate };
      }
    }
    return null;
  }

  // 严格模式下空会话 ID 不允许回退扫描最近会话，确保新开空白窗口稳定归零
  if (options.allowLatestFallback === false) {
    return null;
  }

  // 未指定会话 ID 时（例如 CLI 或无 CDP 连接时的默认参考），定位最近更新的会话日志
  let newest = null;
  let newestMtime = 0;

  for (const brainDir of brainDirs) {
    let entries = [];
    try {
      entries = fs.readdirSync(brainDir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const candidate = path.join(brainDir, entry.name, '.system_generated', 'logs', 'transcript.jsonl');
      try {
        const stat = fs.statSync(candidate);
        if (stat.mtimeMs > newestMtime) {
          newestMtime = stat.mtimeMs;
          newest = { conversationId: entry.name, transcriptPath: candidate };
        }
      } catch {
        // 忽略尚未生成 transcript.jsonl 的会话目录
      }
    }
  }

  return newest;
}

/**
 * 构造空的上下文占用统计对象
 */
export function createEmptyUsage(conversationId = '', transcriptPath = '') {
  return {
    conversationId: conversationId || '',
    transcriptPath: transcriptPath || '',
    modelName: '',
    inputTokens: 0,
    cacheReadTokens: 0,
    outputTokens: 0,
    promptTokens: 0,
    totalTokens: 0,
    cumulativeOutputTokens: 0,
    cacheHitRate: 0,
    turnCount: 0,
    plannerStepCount: 0,
    stepCount: 0,
    toolCallCount: 0,
    checkpointCount: 0,
    isCompacted: false,
    latestThinkingTokens: 0,
    latestResponseTokens: 0,
    latestThinkingChars: 0,
    latestContentChars: 0,
    isRunning: false,
    isSubagent: false,
    taskState: {
      outcome: 'idle',
      taskLabel: '',
      turnToolCount: 0,
      errorDetail: '',
      eventId: '',
    },
    turns: [],
    history: [],
    steps: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * 解析单个 transcript.jsonl 文件，提取最新一轮上下文窗口占用、缓存命中率与近 30 步趋势
 */
export function parseTranscriptFile(transcriptPath, conversationIdOverride = '') {
  const fallbackCid = conversationIdOverride || extractConversationIdFromPath(transcriptPath);
  if (!transcriptPath || !fs.existsSync(transcriptPath)) {
    return createEmptyUsage(fallbackCid, transcriptPath);
  }

  try {
    const stat = fs.statSync(transcriptPath);
    const fingerprint = `${stat.mtimeMs}:${stat.size}`;
    const STALE_MID_TURN_MS = 30 * 60 * 1000;
    const cached = transcriptParseCache.get(transcriptPath);
    if (cached && cached.fingerprint === fingerprint) {
      const baseRes = cached.result;
      if (baseRes._midTurnOnly && Date.now() - stat.mtimeMs > STALE_MID_TURN_MS) {
        const settledOutcome = baseRes._failedOrError
          ? 'fail'
          : baseRes.plannerStepCount > 0 || baseRes.turnCount > 0
            ? 'success'
            : 'idle';
        return {
          ...baseRes,
          conversationId: fallbackCid || baseRes.conversationId,
          isRunning: false,
          taskState: {
            ...baseRes.taskState,
            outcome: settledOutcome,
            eventId:
              (settledOutcome === 'success' || settledOutcome === 'fail') && baseRes.turnCount > 0
                ? `${fallbackCid || baseRes.conversationId || 'session'}:${baseRes.turnCount}:${settledOutcome}`
                : '',
          },
        };
      }
      return {
        ...baseRes,
        conversationId: fallbackCid || baseRes.conversationId,
      };
    }

    const rawText = fs.readFileSync(transcriptPath, 'utf8');
    const lines = rawText.split(/\r?\n/);

    let latestStepUsage = null;
    let modelName = '';
    let turnCount = 0;
    let plannerStepCount = 0;
    let validLineCount = 0;
    let cumulativeOutputTokens = 0;
    let toolCallCount = 0;
    let checkpointCount = 0;
    let lastNonSystemType = '';
    let lastStepStatus = '';
    let lastStepHasToolCalls = false;
    let currentTurnPrompt = '';
    let lastToolLabel = '';
    let turnToolCount = 0;
    let lastToolHadError = false;
    let turnErrorDetail = '';
    let hasUserRequestTag = false;
    let prevStepTotalTokens = 0;
    let firstUncachedInputTokens = 0;
    let learnedPostCompactBase = 0;
    let lastCompactionSummaryTokens = 0;
    let awaitingPostCompactPlanner = false;
    let currentTurnEntry = null;
    const turns = [];
    const history = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      let step;
      try {
        step = JSON.parse(line);
      } catch {
        continue;
      }
      validLineCount++;

      if (step.type && step.type !== 'SYSTEM_MESSAGE') {
        lastNonSystemType = step.type;
        lastStepStatus = String(step.status || '');
        lastStepHasToolCalls =
          step.type === 'PLANNER_RESPONSE' &&
          Array.isArray(step.tool_calls) &&
          step.tool_calls.length > 0;
      }

      // 统计用户提问轮次，并识别模型切换记录与本轮提问摘要
      if (step.type === 'USER_INPUT') {
        turnCount++;
        lastToolLabel = '';
        turnToolCount = 0;
        lastToolHadError = false;
        turnErrorDetail = '';
        let rawPrompt = '';
        if (typeof step.content === 'string') {
          const match = step.content.match(/changed setting `Model Selection` from .*? to ([^\n.]+)/);
          if (match && match[1]) {
            modelName = match[1].trim();
          }
          const reqMatch = step.content.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
          if (reqMatch || /The user has approved this document\./i.test(step.content)) {
            hasUserRequestTag = true;
          }
          rawPrompt = (reqMatch ? reqMatch[1] : step.content)
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (rawPrompt) {
            currentTurnPrompt = rawPrompt.length > 32 ? `${rawPrompt.slice(0, 31)}…` : rawPrompt;
          } else if (/The user has approved this document\./i.test(step.content)) {
            currentTurnPrompt = '批准实施计划';
          } else {
            currentTurnPrompt = `第 ${turnCount} 轮`;
          }
        } else {
          currentTurnPrompt = `第 ${turnCount} 轮`;
        }
        const baseTotal = latestStepUsage ? latestStepUsage.totalTokens : 0;
        const baseIn = latestStepUsage ? latestStepUsage.inputTokens : 0;
        const baseCache = latestStepUsage ? latestStepUsage.cacheReadTokens : 0;
        const basePrompt = baseIn + baseCache;
        currentTurnEntry = {
          turn: turnCount,
          firstStep: 0,
          lastStep: 0,
          stepCount: 0,
          stepIndex: Number.isInteger(step.step_index) ? step.step_index : validLineCount - 1,
          inputTokens: baseIn,
          cacheReadTokens: baseCache,
          outputTokens: 0,
          cumulativeOutputTokens,
          cacheHitRate: basePrompt > 0 ? Math.round((baseCache / basePrompt) * 1000) / 10 : 0,
          totalTokens: baseTotal,
          deltaTokens: 0,
          promptSnippet: currentTurnPrompt,
          isCompact: /^\/compact\b/i.test(rawPrompt),
          createdAt: step.created_at || null,
          _startTotal: baseTotal,
        };
        turns.push(currentTurnEntry);
      }

      if (step.type === 'GENERIC' && typeof step.content === 'string') {
        const exitMatch = step.content.match(/Command exited with code (\d+)/i);
        if (exitMatch) {
          const exitCode = Number(exitMatch[1]);
          if (exitCode !== 0) {
            lastToolHadError = true;
            turnErrorDetail = `退出码 ${exitCode}`;
          } else {
            lastToolHadError = false;
            turnErrorDetail = '';
          }
        } else if (
          /Encountered error in tool execution/i.test(step.content) ||
          /^\s*(?:SyntaxError|TypeError|ReferenceError|ParseError|Error):/m.test(step.content) ||
          /"isError"\s*:\s*true/i.test(step.content)
        ) {
          lastToolHadError = true;
          turnErrorDetail = '执行报错';
        } else if (/(?:Applied edits|Made \d+ replacement|Created file|Showing lines \d)/i.test(step.content)) {
          lastToolHadError = false;
          turnErrorDetail = '';
        }
      }

      if (step.type === 'CHECKPOINT') {
        checkpointCount++;
        const cpDone = !step.status || step.status === 'DONE' || step.status === 'COMPLETED';
        const cpUsage =
          step.token_usage && typeof step.token_usage === 'object' ? step.token_usage : step;
        const cpSummaryOut = Number(cpUsage.output_tokens) || 0;
        const cpContentChars = typeof step.content === 'string' ? step.content.length : 0;
        if (cpDone && (cpSummaryOut > 0 || cpContentChars > 0)) {
          const summaryTokens =
            cpSummaryOut > 0 ? cpSummaryOut : Math.max(400, Math.round(cpContentChars / 3.2));
          const fallbackBase =
            prevStepTotalTokens >= 40000
              ? 18000
              : prevStepTotalTokens > 0
                ? Math.max(500, Math.round(prevStepTotalTokens * 0.15))
                : 18000;
          const baseOverhead =
            learnedPostCompactBase > 0
              ? learnedPostCompactBase
              : firstUncachedInputTokens > 0
                ? firstUncachedInputTokens
                : fallbackBase;
          const compactedInput = baseOverhead + summaryTokens;
          plannerStepCount++;
          cumulativeOutputTokens += cpSummaryOut;
          const deltaTokens =
            plannerStepCount === 1 ? compactedInput : compactedInput - prevStepTotalTokens;
          prevStepTotalTokens = compactedInput;
          lastCompactionSummaryTokens = summaryTokens;
          awaitingPostCompactPlanner = true;
          latestStepUsage = {
            stepIndex: Number.isInteger(step.step_index) ? step.step_index : plannerStepCount,
            inputTokens: compactedInput,
            cacheReadTokens: 0,
            outputTokens: 0,
            thinkingTokens: 0,
            responseTokens: cpSummaryOut,
            thinkingChars: 0,
            contentChars: cpContentChars,
            totalTokens: compactedInput,
            createdAt: step.created_at || null,
            isCompacted: true,
          };
          history.push({
            step: plannerStepCount,
            turn: Math.max(1, turnCount),
            stepIndex: latestStepUsage.stepIndex,
            inputTokens: compactedInput,
            cacheReadTokens: 0,
            outputTokens: 0,
            cumulativeOutputTokens,
            cacheHitRate: 0,
            totalTokens: compactedInput,
            deltaTokens,
            toolCount: 0,
            model: modelName || '',
            promptSnippet: currentTurnPrompt || '/compact',
            responseSnippet: '已执行上下文压缩 (/compact)',
            isCompact: true,
            createdAt: latestStepUsage.createdAt,
          });
          if (!currentTurnEntry) {
            currentTurnEntry = {
              turn: Math.max(1, turnCount),
              firstStep: plannerStepCount,
              lastStep: plannerStepCount,
              stepCount: 0,
              stepIndex: latestStepUsage.stepIndex,
              inputTokens: compactedInput,
              cacheReadTokens: 0,
              outputTokens: 0,
              cumulativeOutputTokens,
              cacheHitRate: 0,
              totalTokens: compactedInput,
              deltaTokens,
              promptSnippet: currentTurnPrompt || '/compact',
              isCompact: true,
              createdAt: latestStepUsage.createdAt,
              _startTotal: 0,
            };
            turns.push(currentTurnEntry);
          } else {
            if (!currentTurnEntry.firstStep) currentTurnEntry.firstStep = plannerStepCount;
            currentTurnEntry.lastStep = plannerStepCount;
            currentTurnEntry.stepCount += 1;
            currentTurnEntry.stepIndex = latestStepUsage.stepIndex;
            currentTurnEntry.inputTokens = compactedInput;
            currentTurnEntry.cacheReadTokens = 0;
            currentTurnEntry.outputTokens = 0;
            currentTurnEntry.cumulativeOutputTokens = cumulativeOutputTokens;
            currentTurnEntry.cacheHitRate = 0;
            currentTurnEntry.totalTokens = compactedInput;
            currentTurnEntry.deltaTokens = compactedInput - currentTurnEntry._startTotal;
            currentTurnEntry.isCompact = true;
          }
        }
      }

      // 兼容扁平字段（Antigravity 2.34+）与嵌套 token_usage 字段
      if (step.type === 'PLANNER_RESPONSE' || (step.token_usage && step.type !== 'CHECKPOINT')) {
        if (Array.isArray(step.tool_calls) && step.tool_calls.length > 0) {
          toolCallCount += step.tool_calls.length;
          turnToolCount += step.tool_calls.length;
          const tc = step.tool_calls[step.tool_calls.length - 1];
          const tcArgs = tc && tc.args && typeof tc.args === 'object' ? tc.args : {};
          const rawSummary = String(tcArgs.toolSummary || tcArgs.Description || '').replace(/^"|"$/g, '').trim();
          const rawPath = String(tcArgs.Path || '').replace(/^"|"$/g, '').trim();
          const baseName = rawPath ? path.basename(rawPath) : '';
          const rawCmd = String(tcArgs.CommandLine || '').replace(/^"|"$/g, '').replace(/\s+/g, ' ').trim();
          const nameKey = String(tc?.name || '').replace(/^mcp_agy-fast_fast_/, '');
          const labelBody = rawSummary || baseName || (rawCmd ? rawCmd.slice(0, 24) : '') || nameKey;
          if (nameKey === 'run_command' || nameKey === 'run_checks') {
            lastToolLabel = `运行: ${labelBody}`;
          } else if (nameKey === 'edit_file' || nameKey === 'apply_edits' || nameKey === 'write_file') {
            lastToolLabel = `编辑: ${labelBody}`;
          } else if (nameKey === 'read_file' || nameKey === 'read_slices') {
            lastToolLabel = `读取: ${labelBody}`;
          } else if (nameKey === 'batch_search') {
            lastToolLabel = `搜索: ${labelBody}`;
          } else {
            lastToolLabel = labelBody;
          }
          if (lastToolLabel.length > 32) {
            lastToolLabel = `${lastToolLabel.slice(0, 31)}…`;
          }
        }
        const usageSource =
          step.token_usage && typeof step.token_usage === 'object' ? step.token_usage : step;

        const input = Number(usageSource.input_tokens) || 0;
        const cacheRead = Number(usageSource.cache_read_tokens) || 0;
        const output = Number(usageSource.output_tokens) || 0;
        const thinkingTokens = Number(usageSource.thinking_output_tokens ?? usageSource.thinking_tokens) || 0;
        const responseTokens = Number(usageSource.response_output_tokens ?? usageSource.response_tokens) || 0;
        const thinkingChars = typeof step.thinking === 'string' ? step.thinking.length : 0;
        const contentChars = typeof step.content === 'string' ? step.content.length : 0;
        const stepTotal = input + cacheRead + output;
        const rawRespText = typeof step.content === 'string'
          ? step.content
              .replace(/```[\s\S]*?```/g, ' ')
              .replace(/[`*_~#>]+/g, '')
              .replace(/\s+/g, ' ')
              .trim()
          : '';
        const responseSnippet = rawRespText.length > 36 ? `${rawRespText.slice(0, 35)}…` : rawRespText;

        let stepModel = '';
        if (typeof usageSource.model === 'string' && usageSource.model.trim()) {
          stepModel = usageSource.model.trim();
          modelName = stepModel;
        } else if (typeof step.model === 'string' && step.model.trim()) {
          stepModel = step.model.trim();
          modelName = stepModel;
        }

        if (stepTotal > 0) {
          if (firstUncachedInputTokens === 0 && cacheRead === 0 && input > 0) {
            firstUncachedInputTokens = Math.min(28000, input);
          }
          if (awaitingPostCompactPlanner) {
            if (cacheRead === 0 && input > lastCompactionSummaryTokens) {
              learnedPostCompactBase = Math.min(
                36000,
                Math.max(500, input - lastCompactionSummaryTokens)
              );
            }
            awaitingPostCompactPlanner = false;
          }
          plannerStepCount++;
          cumulativeOutputTokens += output;
          const stepPromptTokens = input + cacheRead;
          const stepCacheHitRate =
            stepPromptTokens > 0 ? Math.round((cacheRead / stepPromptTokens) * 1000) / 10 : 0;
          const deltaTokens = plannerStepCount === 1 ? stepTotal : stepTotal - prevStepTotalTokens;
          prevStepTotalTokens = stepTotal;
          latestStepUsage = {
            stepIndex: Number.isInteger(step.step_index) ? step.step_index : plannerStepCount,
            inputTokens: input,
            cacheReadTokens: cacheRead,
            outputTokens: output,
            thinkingTokens,
            responseTokens,
            thinkingChars,
            contentChars,
            totalTokens: stepTotal,
            createdAt: step.created_at || null,
            isCompacted: false,
          };
          history.push({
            step: plannerStepCount,
            turn: Math.max(1, turnCount),
            stepIndex: latestStepUsage.stepIndex,
            inputTokens: input,
            cacheReadTokens: cacheRead,
            outputTokens: output,
            cumulativeOutputTokens,
            cacheHitRate: stepCacheHitRate,
            totalTokens: stepTotal,
            deltaTokens,
            toolCount: Array.isArray(step.tool_calls) ? step.tool_calls.length : 0,
            model: stepModel || modelName || '',
            promptSnippet: currentTurnPrompt,
            responseSnippet,
            createdAt: latestStepUsage.createdAt,
          });
          if (!currentTurnEntry) {
            currentTurnEntry = {
              turn: Math.max(1, turnCount),
              firstStep: plannerStepCount,
              lastStep: plannerStepCount,
              stepCount: 0,
              stepIndex: latestStepUsage.stepIndex,
              inputTokens: input,
              cacheReadTokens: cacheRead,
              outputTokens: output,
              cumulativeOutputTokens,
              cacheHitRate: stepCacheHitRate,
              totalTokens: stepTotal,
              deltaTokens,
              promptSnippet: currentTurnPrompt || '第 1 轮',
              isCompact: false,
              createdAt: latestStepUsage.createdAt,
              _startTotal: 0,
            };
            turns.push(currentTurnEntry);
          }
          if (!currentTurnEntry.firstStep) currentTurnEntry.firstStep = plannerStepCount;
          currentTurnEntry.lastStep = plannerStepCount;
          currentTurnEntry.stepCount += 1;
          currentTurnEntry.stepIndex = latestStepUsage.stepIndex;
          currentTurnEntry.inputTokens = input;
          currentTurnEntry.cacheReadTokens = cacheRead;
          currentTurnEntry.outputTokens = output;
          currentTurnEntry.cumulativeOutputTokens = cumulativeOutputTokens;
          currentTurnEntry.cacheHitRate = stepCacheHitRate;
          currentTurnEntry.totalTokens = stepTotal;
          currentTurnEntry.deltaTokens =
            currentTurnEntry.turn === 1 && currentTurnEntry._startTotal === 0
              ? stepTotal
              : stepTotal - currentTurnEntry._startTotal;
        }
      }
    }

    const inputTokens = latestStepUsage ? latestStepUsage.inputTokens : 0;
    const cacheReadTokens = latestStepUsage ? latestStepUsage.cacheReadTokens : 0;
    const outputTokens = latestStepUsage ? latestStepUsage.outputTokens : 0;
    const promptTokens = inputTokens + cacheReadTokens;
    const totalTokens = promptTokens + outputTokens;
    const cacheHitRate =
      promptTokens > 0 ? Math.round((cacheReadTokens / promptTokens) * 1000) / 10 : 0;

    // 估算或读取最新一步思考/正文输出拆分（若宿主未提供精确值则按字符占比估算）
    let latestThinkingTokens = latestStepUsage ? latestStepUsage.thinkingTokens : 0;
    let latestResponseTokens = latestStepUsage ? latestStepUsage.responseTokens : 0;
    const latestThinkingChars = latestStepUsage ? latestStepUsage.thinkingChars : 0;
    const latestContentChars = latestStepUsage ? latestStepUsage.contentChars : 0;
    if (outputTokens > 0 && latestThinkingTokens === 0 && latestResponseTokens === 0) {
      const charSum = latestThinkingChars + latestContentChars;
      if (charSum > 0) {
        latestThinkingTokens = Math.round((outputTokens * latestThinkingChars) / charSum);
        latestResponseTokens = Math.max(0, outputTokens - latestThinkingTokens);
      } else {
        latestResponseTokens = outputTokens;
      }
    }

    // 精确判断会话是否正处于活跃执行中：包含工具调用执行中（PLANNER_RESPONSE 含 tool_calls）与工具返回后等待模型下一轮（GENERIC）
    const failedStatus = lastStepStatus === 'ERROR' || lastStepStatus === 'FAILED' || lastStepStatus === 'CANCELLED';
    const isStepStreaming =
      !failedStatus &&
      lastStepStatus !== '' &&
      lastStepStatus !== 'DONE' &&
      lastStepStatus !== 'COMPLETED';
    const isMidTurnPending =
      !failedStatus &&
      (lastNonSystemType === 'USER_INPUT' ||
        lastNonSystemType === 'GENERIC' ||
        lastStepHasToolCalls);
    const midTurnFresh = Date.now() - stat.mtimeMs <= STALE_MID_TURN_MS;
    const isRunning = isStepStreaming || (isMidTurnPending && midTurnFresh);

    const outcome = isRunning
      ? 'running'
      : failedStatus || lastToolHadError
        ? 'fail'
        : plannerStepCount > 0 || turnCount > 0
          ? 'success'
          : 'idle';
    const taskEventId =
      !isRunning && (outcome === 'success' || outcome === 'fail') && turnCount > 0
        ? `${fallbackCid || 'session'}:${turnCount}:${outcome}`
        : '';

    const result = {
      conversationId: fallbackCid,
      transcriptPath,
      modelName,
      inputTokens,
      cacheReadTokens,
      outputTokens,
      promptTokens,
      totalTokens,
      cumulativeOutputTokens,
      cacheHitRate,
      turnCount,
      plannerStepCount,
      stepCount: validLineCount,
      toolCallCount,
      checkpointCount,
      isCompacted: Boolean(latestStepUsage?.isCompacted),
      latestThinkingTokens,
      latestResponseTokens,
      latestThinkingChars,
      latestContentChars,
      isRunning,
      _midTurnOnly: !isStepStreaming && isMidTurnPending,
      _failedOrError: Boolean(failedStatus || lastToolHadError),
      isSubagent: validLineCount > 0 && !hasUserRequestTag,
      taskState: {
        outcome,
        taskLabel: lastToolLabel || currentTurnPrompt || '',
        turnToolCount,
        errorDetail: turnErrorDetail,
        eventId: taskEventId,
      },
      turns: turns.map(({ _startTotal, ...rest }) => rest),
      history: history.slice(-30),
      steps: history.slice(-600),
      fileMtimeMs: stat.mtimeMs,
      updatedAt: latestStepUsage?.createdAt || new Date(stat.mtimeMs).toISOString(),
    };

    // 维护固定容量 LRU 缓存
    transcriptParseCache.delete(transcriptPath);
    transcriptParseCache.set(transcriptPath, { fingerprint, result });
    if (transcriptParseCache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = transcriptParseCache.keys().next().value;
      transcriptParseCache.delete(oldestKey);
    }

    return result;
  } catch {
    return createEmptyUsage(fallbackCid, transcriptPath);
  }
}

/**
 * 获取指定会话（或最近活跃会话）的上下文统计结果
 */
export function getConversationUsage(conversationId = '', options = {}) {
  const resolved = resolveTranscriptFile(conversationId, options);
  if (!resolved || !resolved.transcriptPath) {
    return createEmptyUsage(conversationId, '');
  }
  return parseTranscriptFile(resolved.transcriptPath, resolved.conversationId);
}
