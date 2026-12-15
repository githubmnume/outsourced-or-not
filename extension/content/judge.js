globalThis.OON = globalThis.OON || {};

// 判定引擎：纯函数，无 DOM 依赖，node --test 直接覆盖。
OON.label = { red: "是外包", green: "不是外包", yellow: "不确定" };

(function () {
  const SUFFIX_RE = /(股份)?有限公司$|(信息技术|信息科技|网络科技|数字科技|科技|软件|信息|技术|网络|数字|服务|股份|集团)+$/;
  const PAREN_RE = /[（(][^）)]*[）)]/g;

  // 归一化：去空白、去括号别名、迭代剥尾缀。中软国际（成都）有限公司 → 中软国际
  // keepSuffix=true 用于公司库名：库名是人工整备的品牌名，保留原样防短名误伤。
  OON.normalizeCompany = function (name, keepSuffix) {
    if (!name) return "";
    let cur = String(name).replace(PAREN_RE, "").replace(/\s+/g, "");
    if (keepSuffix) return cur;
    let prev = null;
    while (prev !== cur) {
      prev = cur;
      const stripped = cur.replace(SUFFIX_RE, "");
      if (stripped === cur || stripped.length < 4) break;
      cur = stripped;
    }
    return cur;
  };

  // 公司 ID：/gongsi/ 或 /gongsi/job/ 链接里的稳定主键
  OON.extractCompanyId = function (href) {
    if (!href) return "";
    const m = String(href).match(/\/gongsi\/(?:job\/)?([A-Za-z0-9~_-]+)\.html/);
    return m ? m[1] : "";
  };

  function companyOf(entry) { return entry && typeof entry === "string" ? entry : entry.n; }

  OON.companyLibNames = (OON.companies || []).map(function (e) {
    const names = [companyOf(e)].concat(e.a || []);
    return names.map(function (n) { return OON.normalizeCompany(n, true); }).filter(Boolean);
  });

  // 库命中返回命中的库名。正向包含要求库名 ≥3 字，2 字短名只允许全等；
  // 反方向包含要求已归一化公司名 ≥ 4 字防误伤。
  OON.matchCompany = function (norm) {
    if (!norm) return null;
    for (const names of OON.companyLibNames) {
      for (const L of names) {
        if (norm.indexOf(L) > -1 && (L.length >= 3 || norm === L)) return L;
        if (norm.length >= 4 && L.indexOf(norm) > -1) return L;
      }
    }
    return null;
  };

  function negatedAt(text, index) {
    const start = Math.max(0, index - (OON.negationWindow || 12));
    let window = text.slice(start, index);
    // 不跨分句：截断到最近一个标点之后，避免前面分句的否定词污染当前命中
    const punct = /[，。；！？、,.!?]/;
    let cut = -1;
    for (let i = window.length - 1; i >= 0; i--) {
      if (punct.test(window[i])) { cut = i; break; }
    }
    if (cut > -1) window = window.slice(cut + 1);
    return OON.negationTokens.some(function (t) { return window.indexOf(t) > -1; });
  }

  // 关键词扫描：先跳过否定语境的命中，strong 优先于 weak。
  OON.scanKeywords = function (text) {
    const out = { strong: [], weak: [], negated: [] };
    if (!text) return out;
    const scan = function (list, bucket) {
      list.forEach(function (k) {
        let from = 0;
        while (true) {
          const i = text.indexOf(k, from);
          if (i === -1) break;
          from = i + k.length;
          if (negatedAt(text, i)) { out.negated.push(k); break; }
          if (bucket.indexOf(k) === -1) bucket.push(k);
          break;
        }
      });
    };
    scan(OON.strongKeywords, out.strong);
    if (out.strong.length === 0) scan(OON.weakKeywords, out.weak);
    return out;
  };

  OON.judge = function (input) {
    const companyId = input.companyId || "";
    const companyName = input.companyName || "";
    const strict = !!input.strict;
    const overrides = input.overrides || {};
    const norm = OON.normalizeCompany(companyName);

    // 手动改判优先。兼容两种存储格式：字符串（旧版）/ 对象 {state, company, reason}（M3，few-shot 用）
    const manualRaw = [companyId ? "c:" + companyId : null, norm ? "n:" + norm : null]
      .filter(Boolean)
      .map(function (k) { return overrides[k]; })
      .find(function (v) { return v; });
    if (manualRaw) {
      const manualKey = typeof manualRaw === "string" ? manualRaw : manualRaw.state;
      return {
        state: manualKey, manual: true, reasons: ["手动改判（公司级）：" + (companyName || companyId) + " → " + OON.label[manualKey]]
      };
    }

    // 2. 公司库命中：确定性证据，直接红
    const libHit = OON.matchCompany(norm);
    if (libHit) {
      return { state: "red", manual: false, reasons: ["命中外包公司库：" + libHit] };
    }

    // 3. 行业信号：人力资源服务行业的招聘方即人力供应商，直接红
    const industryText = input.industryText || "";
    if (industryText.indexOf("人力资源") > -1) {
      return { state: "red", manual: false, reasons: ["公司行业为人力资源服务（供应商）"] };
    }

    // 4. 职位名 + JD 关键词扫描（innerText 取的可见文本）
    const scan = OON.scanKeywords((input.jobTitle || "") + "\n" + (input.jdText || ""));
    if (scan.strong.length) {
      return { state: "red", manual: false, reasons: scan.strong.map(function (k) { return "JD 强外包词命中：「" + k + "」"; }) };
    }

    // 5. 黄标归集：匿名公司、猎头渠道、公司名弱信号、JD 弱信号——同色合并理由
    const yellowReasons = [];
    if (norm.charAt(0) === "某" && norm.length >= 2) {
      yellowReasons.push("匿名公司（以「某」开头），无法识别主体");
    }
    if ((input.recruiterText || "").indexOf("猎头") > -1) {
      yellowReasons.push("猎头渠道会话，岗位归属取决于甲方");
    }
    const cnWeak = (OON.companyWeakTokens || []).find(function (t) { return norm.indexOf(t) > -1; });
    if (cnWeak) {
      yellowReasons.push("公司名含「" + cnWeak + "」，疑似人力或外包供应商");
    }
    if (scan.weak.length) {
      scan.weak.forEach(function (k) { yellowReasons.push("JD 弱信号：「" + k + "」"); });
    }
    if (yellowReasons.length) {
      return { state: "yellow", manual: false, reasons: yellowReasons };
    }

    // 6. 无命中：宽松默认绿，严格模式黄
    if (strict) {
      return { state: "yellow", manual: false, reasons: ["严格模式：公司库与 JD 均无命中 → 标黄待确认"] };
    }
    return { state: "green", manual: false, reasons: ["公司库与 JD 均无命中，宽松模式默认不是外包"] };
  };
})();
