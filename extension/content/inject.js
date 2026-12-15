globalThis.OON = globalThis.OON || {};

// 注入层：徽章、色条、改判菜单。全部元素带 oon- 前缀，避免与页面样式互相污染。
OON.inject = (function () {

  const COLORS = { red: "#ff4d4f", green: "#00b578", yellow: "#faad14" };
  const BG = { red: "#fff1f0", green: "#e8f7f0", yellow: "#fff7e6" };
  const BORDER = { red: "#ffccc7", green: "#b7ebd5", yellow: "#ffe58f" };

  function ensureStyle() {
    if (document.getElementById("oon-style")) return;
    const style = document.createElement("style");
    style.id = "oon-style";
    style.textContent = [
      ".oon-badge-wrap{position:relative;display:inline-flex;vertical-align:middle;margin-left:8px}",
      ".oon-badge{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:600;padding:3px 10px;border-radius:20px;white-space:nowrap;cursor:pointer;border:1px solid;line-height:1.4;position:relative;font-family:inherit}",
      ".oon-badge .oon-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}",
      ".oon-badge.oon-red{color:#ff4d4f;background:#fff1f0;border-color:#ffccc7}",
      ".oon-badge.oon-red .oon-dot{background:#ff4d4f}",
      ".oon-badge.oon-green{color:#00b578;background:#e8f7f0;border-color:#b7ebd5}",
      ".oon-badge.oon-green .oon-dot{background:#00b578}",
      ".oon-badge.oon-yellow{color:#d48806;background:#fff7e6;border-color:#ffe58f}",
      ".oon-badge.oon-yellow .oon-dot{background:#faad14}",
      ".oon-badge.oon-big{font-size:14px;padding:6px 14px}",
      ".oon-badge.oon-big .oon-dot{width:9px;height:9px}",
      "mark.oon-kw{background:#ffe58f;color:inherit;padding:0 1px;border-radius:2px}",
      ".oon-ai-row{border-top:1px solid #edf0f5;margin-top:6px;padding-top:6px}",
      ".oon-ai-btn{font-size:12.5px;color:#00a5a3;cursor:pointer;padding:5px 8px;border-radius:6px;font-weight:600}",
      ".oon-ai-btn:hover{background:#f0fbfa}",
      ".oon-ai-result{font-size:12px;color:#5b6478;background:#f8fafc;border-radius:6px;padding:6px 8px;margin-bottom:6px;line-height:1.6}",
      ".oon-ai-head b{color:#22283a}",
      ".oon-ai-err{color:#ff4d4f;margin-bottom:6px}",
      ".oon-ai-line{color:#5b6478}",
      ".oon-ai-src{color:#8a93a8;margin-top:4px;font-size:11px}",
      ".oon-ai-actions{display:flex;gap:14px;padding:2px 8px 4px}",
      ".oon-ai-adopt{color:#fff;background:#00b578;border-radius:6px;padding:3px 12px;font-size:12px;cursor:pointer;font-weight:600}",
      ".oon-ai-dismiss{color:#8a93a8;font-size:12px;cursor:pointer;padding:3px 0}",
      ".oon-popover{position:absolute;top:calc(100% + 8px);right:-6px;z-index:10000;background:#fff;border-radius:10px;border:1px solid #edf0f5;box-shadow:0 8px 30px rgba(20,30,50,.16);padding:8px;width:240px;display:none;font-size:13px;text-align:left}",
      ".oon-popover.open{display:block}",
      ".oon-popover.above{top:auto;bottom:calc(100% + 8px)}",
      ".oon-pop-title{font-size:12px;color:#8a93a8;padding:4px 8px 8px;border-bottom:1px solid #edf0f5;margin-bottom:6px;line-height:1.5}",
      ".oon-pop-item{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:7px;cursor:pointer;color:#5b6478}",
      ".oon-pop-item:hover{background:#f4f7fa}",
      ".oon-pop-item .oon-pd{width:8px;height:8px;border-radius:50%;flex-shrink:0}",
      ".oon-pop-item.oon-cur{background:#f0fbfa;color:#22283a;font-weight:600}",
      ".oon-pop-item.oon-cur::after{content:'✓';margin-left:auto;color:#00bebc;font-size:12px}",
      "body.oon-off .oon-badge-wrap{display:none!important}",
      ".user-list-content .oon-badge-wrap{padding:5px 3px;margin:-5px 0 -5px 6px}",
      "mark.oon-kw{background:#ffe58f;color:inherit;padding:0 1px;border-radius:2px}"
    ].join("\n");
    (document.head || document.documentElement).appendChild(style);
  }

  function makeBadge(result, companyKey, big, companyLabel) {
    const wrap = document.createElement("span");
    wrap.className = "oon-badge-wrap";
    wrap.dataset.oonWrap = "1";
    const badge = document.createElement("span");
    badge.className = "oon-badge oon-" + result.state + (big ? " oon-big" : "");
    badge.dataset.companyKey = companyKey;
    badge.dataset.state = result.state;
    badge.dataset.reason = result.reasons.join("；");
    badge.dataset.companyLabel = companyLabel || "";
    badge.title = result.reasons.join("；");
    const dot = document.createElement("i");
    dot.className = "oon-dot";
    badge.appendChild(dot);
    badge.appendChild(document.createTextNode(OON.label[result.state]));
    wrap.appendChild(badge);
    // 点击直接绑在徽章上：在最内层截断冒泡，Boss 挂在 li / 卡片上的跳转监听收不到事件
    wrap.addEventListener("click", function (e) {
      e.stopPropagation();
      closePopover();
      buildPopover(badge, badge.dataset.companyKey, badge.dataset.companyLabel || "");
    });
    ["mousedown", "pointerdown"].forEach(function (evt) {
      wrap.addEventListener(evt, function (e) { e.stopPropagation(); });
    });
    return wrap;
  }

  function makeStrip(state, boxEl) {
    const strip = document.createElement("i");
    strip.className = "oon-strip";
    strip.style.background = COLORS[state];
    if (boxEl) {
      const cs = getComputedStyle(boxEl);
      strip.style.borderRadius = cs.borderRadius;
      const bw = parseFloat(cs.borderLeftWidth) || 0;
      if (bw > 0) {
        strip.style.left = bw + "px";
        strip.style.right = bw + "px";
      }
    }
    return strip;
  }

  // 列表卡打标：徽章插到锚点元素后面
  OON.tagCard = function (cardEl, anchorEl, result, companyKey, companyLabel) {
    if (!cardEl || cardEl.dataset.oonDone) return;
    cardEl.dataset.oonDone = "1";
    cardEl.dataset.oonState = result.state;
    const wrap = makeBadge(result, companyKey, false, companyLabel);
    if (anchorEl && anchorEl !== cardEl) {
      anchorEl.appendChild(wrap);
    } else {
      cardEl.appendChild(wrap);
    }
  };

  // 详情打标：徽章插在标题元素后面，支持替换旧徽章
  OON.tagDetail = function (anchorEl, result, companyKey, companyLabel) {
    if (!anchorEl) return;
    const root = anchorEl.closest(".job-detail-container, .job-banner, body") || document.body;
    const old = root.querySelector(".oon-badge-wrap[data-oon-detail='1']");
    if (old) old.remove();
    const wrap = makeBadge(result, companyKey, true, companyLabel);
    wrap.dataset.oonDetail = "1";
    if (anchorEl.nextSibling) {
      anchorEl.parentNode.insertBefore(wrap, anchorEl.nextSibling);
    } else {
      anchorEl.parentNode.appendChild(wrap);
    }
  };

  // JD 关键词高亮：TreeWalker 遍历文本节点，命中词包 mark；跳过 mark 防重复包裹
  OON.highlight = function (rootEl, keywords) {
    if (!rootEl || !keywords || !keywords.length) return;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        const p = node.parentElement;
        if (!p || !node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const tag = p.tagName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "MARK") return NodeFilter.FILTER_REJECT;
        if (p.closest && p.closest(".oon-badge-wrap, .oon-popover")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      const text = node.nodeValue;
      const ranges = [];
      keywords.forEach(function (k) {
        let from = 0;
        while (true) {
          const i = text.indexOf(k, from);
          if (i === -1) break;
          from = i + k.length;
          ranges.push([i, i + k.length]);
        }
      });
      if (!ranges.length) return;
      ranges.sort(function (a, b) { return a[0] - b[0]; });
      const merged = [];
      ranges.forEach(function (rg) {
        const last = merged[merged.length - 1];
        if (last && rg[0] < last[1]) last[1] = Math.max(last[1], rg[1]);
        else merged.push([rg[0], rg[1]]);
      });
      const frag = document.createDocumentFragment();
      let pos = 0;
      merged.forEach(function (rg) {
        if (rg[0] > pos) frag.appendChild(document.createTextNode(text.slice(pos, rg[0])));
        const mark = document.createElement("mark");
        mark.className = "oon-kw";
        mark.textContent = text.slice(rg[0], rg[1]);
        frag.appendChild(mark);
        pos = rg[1];
      });
      if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
      node.parentNode.replaceChild(frag, node);
    });
  };

  OON.clearAll = function () {
    document.querySelectorAll("mark.oon-kw").forEach(function (mark) {
      const parent = mark.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(mark.textContent), mark);
      parent.normalize();
    });
    document.querySelectorAll("[data-oon-done]").forEach(function (el) {
      delete el.dataset.oonDone;
      delete el.dataset.oonState;
    });
    document.querySelectorAll("[data-oon-wrap],[data-oon-detail],.oon-popover").forEach(function (el) { el.remove(); });
  };

  // 改判菜单：点徽章弹出，写 store 后由 main 的 onChanged 统一重渲染
  let openPopover = null;
  function closePopover() {
    if (openPopover) { openPopover.classList.remove("open"); openPopover.remove(); openPopover = null; }
  }

  const POP_W = 240;
  function buildPopover(badge, companyKey, companyLabel) {
    const store = OON.store;
    closePopover();
    store.get().then(function (data) {
      const cur = data.overrides[companyKey];
      const pop = document.createElement("div");
      pop.className = "oon-popover open";
      pop.style.position = "fixed";
      pop.style.zIndex = "100000";
      const title = document.createElement("div");
      title.className = "oon-pop-title";
      title.textContent = "改判「" + (companyLabel || companyKey) + "」\n标记按公司生效";
      title.style.whiteSpace = "pre-line";
      pop.appendChild(title);
      // 判定明细：列出命中规则，让用户可核对
      const reasons = (badge.dataset.reason || "").split("；").filter(Boolean);
      if (reasons.length) {
        const box = document.createElement("div");
        box.style.cssText = "font-size:12px;color:#5b6478;background:#f8fafc;border-radius:6px;padding:6px 8px;margin-bottom:6px;line-height:1.6";
        reasons.forEach(function (r) {
          const row = document.createElement("div");
          row.textContent = "· " + r;
          box.appendChild(row);
        });
        pop.appendChild(box);
      }
      const options = [["red", "是外包"], ["green", "不是外包"], ["yellow", "不确定"], ["auto", "恢复自动判定"]];
      options.forEach(function (opt) {
        const item = document.createElement("div");
        item.className = "oon-pop-item" + ((opt[0] === "auto" && !cur) || cur === opt[0] ? " oon-cur" : "");
        if (opt[0] !== "auto") {
          const dot = document.createElement("span");
          dot.className = "oon-pd";
          dot.style.background = COLORS[opt[0]];
          item.appendChild(dot);
        } else {
          const dot = document.createElement("span");
          dot.className = "oon-pd";
          dot.style.background = "#8a93a8";
          item.appendChild(dot);
        }
        item.appendChild(document.createTextNode(opt[1]));
        item.addEventListener("click", function (ev) {
          ev.stopPropagation();
          const patch = {};
          if (opt[0] === "auto") delete data.overrides[companyKey];
          else data.overrides[companyKey] = { state: opt[0], company: companyLabel || companyKey, reason: "手动改判" };
          patch.overrides = data.overrides;
          closePopover();
          store.update(patch);
        });
        pop.appendChild(item);
      });
      // M3：AI 核查入口。只发公司名/行业/职位名与改判历史，永不上传 JD。
      const aiRow = document.createElement("div");
      aiRow.className = "oon-ai-row";
      const aiBtn = document.createElement("div");
      aiBtn.className = "oon-ai-btn";
      aiBtn.textContent = "✦ AI 核查这家公司";
      aiBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        runAiCheck(pop, aiRow, badge, companyKey, companyLabel, data.overrides);
      });
      aiRow.appendChild(aiBtn);
      pop.appendChild(aiRow);
      // 挂到 body 上用 fixed 定位：不受卡片 overflow:hidden 裁切，任何布局都完整可见
      document.body.appendChild(pop);
      const rect = badge.getBoundingClientRect();
      const popH = pop.offsetHeight || 210;
      let top = rect.bottom + 8;
      if (top + popH > window.innerHeight - 8) top = Math.max(8, rect.top - popH - 8);
      let left = rect.right - POP_W;
      if (left < 8) left = 8;
      if (left + POP_W > window.innerWidth - 8) left = window.innerWidth - POP_W - 8;
      pop.style.top = Math.round(top) + "px";
      pop.style.left = Math.round(left) + "px";
      openPopover = pop;
    });
  }

  // M3：调 background 做 AI 核查，渲染建议与采纳按钮
  function runAiCheck(pop, aiRow, badge, companyKey, companyLabel, overrides) {
    let ctxOk = true;
    try {
      ctxOk = typeof chrome !== "undefined" && !!chrome.runtime && !!chrome.runtime.sendMessage && !!chrome.runtime.id;
    } catch (e) {
      ctxOk = false; // 插件重载后旧脚本的 chrome API 失效
    }
    if (!ctxOk) {
      aiRow.innerHTML = '<div class="oon-ai-result">插件已更新，请刷新页面后重试</div>';
      return;
    }
    const aiBtn = aiRow.querySelector(".oon-ai-btn");
    aiBtn.textContent = "✦ 核查中…（约 10-30 秒）";
    aiBtn.style.pointerEvents = "none";
    chrome.runtime.sendMessage(
      { type: "oon-ai-check", payload: {
        companyName: companyLabel,
        jobTitle: badge.dataset.jobTitle || "",
        industryText: badge.dataset.industry || "",
        overrides: overrides
      } },
      function (resp) {
        if (chrome.runtime.lastError) resp = { error: "消息通道失败：" + chrome.runtime.lastError.message };
        if (!resp) resp = { error: "未收到后台响应，请刷新扩展后重试" };
        renderAiResult(pop, aiRow, resp, companyKey, companyLabel);
      }
    );
  }

  function renderAiResult(pop, aiRow, resp, companyKey, companyLabel) {
    aiRow.innerHTML = "";
    const box = document.createElement("div");
    box.className = "oon-ai-result";
    if (resp && resp.error) {
      box.innerHTML = '<div class="oon-ai-err">✕ ' + resp.error.replace(/</g, "&lt;") + "</div>";
      const retry = document.createElement("div");
      retry.className = "oon-ai-btn";
      retry.textContent = "✦ 重试";
      aiRow.appendChild(box);
      aiRow.appendChild(retry);
      return;
    }
    const r = resp.result;
    const pct = Math.round((r.confidence || 0) * 100);
    const label = { red: "是外包", green: "不是外包", yellow: "不确定" }[r.state] || r.state;
    const head = document.createElement("div");
    head.className = "oon-ai-head";
    head.innerHTML = "✦ AI 判定：<b>" + label + "</b>（置信 " + pct + "%" + (resp.cached ? "，缓存" : "") + "）";
    box.appendChild(head);
    (r.reasons || []).forEach(function (rs) {
      const row = document.createElement("div");
      row.className = "oon-ai-line";
      row.textContent = "· " + rs;
      box.appendChild(row);
    });
    if ((r.sources || []).length) {
      const src = document.createElement("div");
      src.className = "oon-ai-src";
      src.textContent = "来源：" + r.sources.join("、");
      box.appendChild(src);
    }
    const actions = document.createElement("div");
    actions.className = "oon-ai-actions";
    const adopt = document.createElement("span");
    adopt.className = "oon-ai-adopt";
    adopt.textContent = "采纳";
    adopt.addEventListener("click", function (ev) {
      ev.stopPropagation();
      OON.store.get().then(function (data) {
        data.overrides[companyKey] = {
          state: r.state,
          company: companyLabel,
          reason: "AI 核查（置信 " + pct + "%）：" + (r.reasons || []).join("；")
        };
        OON.store.update({ overrides: data.overrides });
        closePopover();
      });
    });
    const dismiss = document.createElement("span");
    dismiss.className = "oon-ai-dismiss";
    dismiss.textContent = "不采纳";
    dismiss.addEventListener("click", function (ev) { ev.stopPropagation(); aiRow.innerHTML = ""; });
    actions.appendChild(adopt);
    actions.appendChild(dismiss);
    aiRow.appendChild(box);
    aiRow.appendChild(actions);
  }

  window.addEventListener("scroll", function () { closePopover(); }, true);

  document.addEventListener("click", function (e) {
    const badge = e.target.closest ? e.target.closest(".oon-badge") : null;
    if (badge) {
      e.stopPropagation();
      closePopover();
      buildPopover(badge, badge.dataset.companyKey, badge.dataset.companyLabel || "");
      return;
    }
    closePopover();
  });

  return { ensureStyle: ensureStyle, makeBadge: makeBadge, tagCard: OON.tagCard, tagDetail: OON.tagDetail, highlight: OON.highlight, clearAll: OON.clearAll };
})();
