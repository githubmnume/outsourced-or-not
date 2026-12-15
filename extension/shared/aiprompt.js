globalThis.OON = globalThis.OON || {};

// M3 AI 核查：提示词构建与响应解析。纯函数，node --test 直接覆盖。
// 隐私边界：只发公司名/行业/职位名/用户改判历史，永不上传 JD 内容。
OON.aiprompt = (function () {

  const SCHEMA_HINT = [
    "只输出一个 JSON 对象，不要输出任何其他文字，不要用 markdown 代码块。",
    '格式：{"is_outsourcing":"yes|no|uncertain","confidence":0到1的数字,"reasons":["每条一句话"],"sources":["来源域名或页面名"]}',
    'is_outsourcing 含义：yes=人力外包/派遣供应商，no=产品自研公司，uncertain=资料不足无法判断。',
    "资料不足时必须返回 uncertain，禁止猜测。"
  ].join("\n");

  const CRITERIA = [
    "判定标准：",
    "- 强证据（供应商）：持《人力资源服务许可证》或《劳务派遣经营许可证》；主营业务是社保代理/岗位外包/劳务派遣/人力资源服务；对外提供外包交付。",
    "- 强证据（自研）：公司有自己的产品线且招聘岗位服务于自研产品；公开资料无人力服务资质。",
    "- 注意：经营范围里出现「人力资源管理咨询」等宽泛表述不能作为供应商证据，几乎所科技公司都有。",
    "- 反向证据：人力服务商自家直招的技术岗可能服务于其自研平台，需说明这一不确定性。",
    "- 资料不足（查不到工商信息、官网或可靠报道）→ uncertain。"
  ].join("\n");

  function normalizeOverrides(overrides) {
    const out = [];
    const keys = Object.keys(overrides || {}).slice(0, 10);
    keys.forEach(function (k) {
      const v = overrides[k];
      if (!v || typeof v !== "object") return; // 字符串格式（旧版手动库）无公司名，跳过
      const stateMap = { red: "是外包", green: "不是外包", yellow: "不确定" };
      const label = stateMap[v.state];
      if (!label || !v.company) return;
      out.push("- " + v.company + " → " + label + (v.reason ? "（" + v.reason + "）" : ""));
    });
    return out;
  }

  OON.buildCheckPrompt = function (input) {
    const lines = [];
    lines.push("你是一名招聘岗位合规分析器。用户在招聘网站上遇到一家公司，需要判断它是否为人力外包/派遣类供应商。");
    lines.push(SCHEMA_HINT);
    lines.push(CRITERIA);
    const few = normalizeOverrides(input.overrides);
    if (few.length) {
      lines.push("以下是用户已确认的历史判定，你的结论应与之一致（同一集团/品牌旗下公司按用户口径处理）：");
      lines.push(few.join("\n"));
    }
    if (input.webSearch) {
      lines.push("请基于你的知识并对不确定的信息进行检索核验（工商信息、官网、资质许可、可靠报道）。");
    } else {
      lines.push("仅基于你的既有知识判断，不要联网检索。");
    }
    lines.push("待判定公司：");
    lines.push("公司名：" + (input.companyName || "未知"));
    if (input.industryText) lines.push("行业标签：" + input.industryText);
    if (input.jobTitle) lines.push("在招职位：" + input.jobTitle);
    return lines.join("\n");
  };

  // 从模型回复中提取 JSON。容错：剥离 markdown 代码块、截取首个平衡的 {...}。
  OON.parseCheckResponse = function (text) {
    if (!text) return null;
    let t = String(text).trim();
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) t = fence[1].trim();
    const start = t.indexOf("{");
    if (start === -1) return null;
    let depth = 0, end = -1, inStr = false, esc = false;
    for (let i = start; i < t.length; i++) {
      const ch = t[i];
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === "{") depth++;
      else if (ch === "}") { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end === -1) return null;
    let obj;
    try { obj = JSON.parse(t.slice(start, end + 1)); } catch (e) { return null; }
    const v = obj.is_outsourcing;
    const conf = typeof obj.confidence === "number" ? Math.max(0, Math.min(1, obj.confidence)) : null;
    if (["yes", "no", "uncertain"].indexOf(v) === -1 || conf === null) return null;
    return {
      verdict: v,
      confidence: conf,
      reasons: Array.isArray(obj.reasons) ? obj.reasons.map(String).slice(0, 5) : [],
      sources: Array.isArray(obj.sources) ? obj.sources.map(String).slice(0, 5) : []
    };
  };

  return { buildCheckPrompt: OON.buildCheckPrompt, parseCheckResponse: OON.parseCheckResponse };
})();
