// M3 AI 核查服务工：接收内容脚本请求，读取 BYOK 配置，调 OpenAI 兼容接口，按公司缓存。
// 隐私边界：请求体只含公司名/行业/职位名/用户改判历史，永不含 JD。
globalThis.OON = globalThis.OON || {};

importScripts("shared/aiprompt.js"); // 提示词构建与响应解析（SW 运行必需）

OON.background = (function () {
  const CACHE_PREFIX = "oon:aicache:";
  const CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 天

  function getCacheKey(companyName, webSearch) {
    return CACHE_PREFIX + (webSearch ? "s:" : "k:") + companyName;
  }

  async function readCache(key) {
    const wrapper = await new Promise(function (resolve) {
      chrome.storage.local.get([key], function (items) { resolve(items || {}); });
    });
    const hit = wrapper[key];
    if (!hit || !hit.exp || hit.exp < Date.now()) return null;
    return hit.result;
  }

  async function writeCache(key, result) {
    const payload = {};
    payload[key] = { exp: Date.now() + CACHE_TTL, result: result };
    await new Promise(function (resolve) {
      chrome.storage.local.set(payload, resolve);
    });
  }

  async function getSettings() {
    const items = await new Promise(function (resolve) {
      chrome.storage.local.get(["oon:ai"], function (items) { resolve(items || {}); });
    });
    return items["oon:ai"] || null;
  }

  async function callLLM(cfg, prompt) {
    const body = {
      model: cfg.model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2
    };
    // OpenAI 兼容接口；开启联网搜索的供应商通过 extra_body 传参（如智谱 web_search）
    if (cfg.webSearch && cfg.searchParam) {
      try { body[cfg.searchParam.key] = cfg.searchParam.value; } catch (e) { /* 忽略非法配置 */ }
    }
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 60000);
    let res;
    try {
      res = await fetch(cfg.endpoint.replace(/\/+$/, "") + "/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + cfg.apiKey
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });
    } catch (e) {
      clearTimeout(timer);
      return { error: "网络请求失败：" + (e && e.message ? e.message : "超时或断网") };
    }
    clearTimeout(timer);
    if (!res.ok) {
      let detail = "";
      try { detail = (await res.json()).error && (await res.json()).error.message || ""; } catch (e) { /* 忽略非 JSON */ }
      return { error: "接口返回 " + res.status + (detail ? "：" + detail : "") };
    }
    let data;
    try { data = await res.json(); } catch (e) { return { error: "响应不是合法 JSON" }; }
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!content) return { error: "响应缺少 choices[0].message.content" };
    return { content: content };
  }

  async function handleCheck(input) {
    const cfg = await getSettings();
    if (!cfg || !cfg.endpoint || !cfg.apiKey || !cfg.model) {
      return { error: "未配置大模型接口，请在插件设置里填写 endpoint / API Key / 模型名" };
    }
    const cacheKey = getCacheKey(input.companyName, !!cfg.webSearch);
    const cached = await readCache(cacheKey);
    if (cached) return { result: cached, cached: true };

    const prompt = OON.buildCheckPrompt({
      companyName: input.companyName,
      industryText: input.industryText,
      jobTitle: input.jobTitle,
      overrides: input.overrides,
      webSearch: !!cfg.webSearch
    });
    const res = await callLLM(cfg, prompt);
    if (res.error) return { error: res.error };
    const parsed = OON.parseCheckResponse(res.content);
    if (!parsed) return { error: "模型返回无法解析为约定 JSON，请检查模型是否按要求输出" };
    const stateMap = { yes: "red", no: "green", uncertain: "yellow" };
    const result = {
      state: stateMap[parsed.verdict],
      confidence: parsed.confidence,
      reasons: parsed.reasons,
      sources: parsed.sources,
      checkedAt: Date.now()
    };
    await writeCache(cacheKey, result);
    return { result: result };
  }

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || msg.type !== "oon-ai-check") return false;
    handleCheck(msg.payload)
      .then(sendResponse)
      .catch(function (e) {
        sendResponse({ error: "AI 核查异常：" + (e && e.message ? e.message : "未知错误") });
      });
    return true; // 异步响应
  });

  return { handleCheck: handleCheck };
})();
