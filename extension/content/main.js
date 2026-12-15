globalThis.OON = globalThis.OON || {};

// 入口：监听页面变化，调度四点打标，维护统计与存储同步。
OON.main = (function () {
  let statsTimer = null;
  let scanTimer = null;
  let lastDetailKey = "";
  let lastSig = "";

  function statKey(state) {
    return state === "red" ? "red" : state === "green" ? "green" : "yellow";
  }

  function count(result) {
    OON.main.stats[statKey(result.state)] += 1;
  }

  function flushStats() {
    clearTimeout(statsTimer);
    statsTimer = setTimeout(function () {
      OON.store.update({ stats: OON.main.stats });
    }, 400);
  }

  function judgeCard(cardData, settings, overrides) {
    if (!cardData || (!cardData.title && !cardData.company)) return null;
    return OON.judge({
      companyId: cardData.companyId,
      companyName: cardData.company,
      jobTitle: cardData.title,
      jdText: cardData.jdText || "",
      overrides: overrides,
      strict: settings.strict
    });
  }

  // 公司级改判主键：有公司 ID 用 ID，否则归一化公司名
  function companyKeyOf(cardData) {
    if (cardData.companyId) return "c:" + cardData.companyId;
    const norm = OON.normalizeCompany(cardData.company || "");
    return norm ? "n:" + norm : "";
  }

  function tagList(scenarioId) {
    const sc = OON.selectors.scenarios[scenarioId];
    if (!sc) return;
    const cards = document.querySelectorAll(sc.card);
    cards.forEach(function (cardEl) {
      if (cardEl.dataset.oonDone) return;
      const data = scenarioId === "chatList"
        ? OON.extract.extractChatCard(cardEl)
        : OON.extract.extractCard(scenarioId, cardEl);
      if (!data || (!data.title && !data.company)) return;
      if (!data.company) { OON.main.stats.skip += 1; return; }
      const key = companyKeyOf(data);
      const result = OON.judge({
        companyId: data.companyId, companyName: data.company,
        jobTitle: data.title, jdText: "",
        recruiterText: data.recruiterText || "",
        overrides: OON.main.overrides, strict: OON.main.strict
      });
      count(result);
      OON.inject.tagCard(cardEl, data.anchor, result, key, data.company);
      if (scenarioId === "chatList") {
        const w = cardEl.querySelector(".oon-badge-wrap");
        if (w) w.classList.add("oon-chat-badge");
      }
      const cardBadge = cardEl.querySelector(".oon-badge");
      if (cardBadge) cardBadge.dataset.jobTitle = data.title || "";
    });
  }

  function tagJobsDetail() {
    const data = OON.extract.extractJobsDetail();
    if (!data || !data.company) return;
    const key = companyKeyOf(data);
    const detailKey = key + "|" + data.title;
    if (detailKey === lastDetailKey) return;
    lastDetailKey = detailKey;
    const result = OON.judge({
      companyId: data.companyId, companyName: data.company,
      jobTitle: data.title, jdText: data.jdText || "",
      overrides: OON.main.overrides, strict: OON.main.strict
    });
    OON.inject.tagDetail(data.anchor, result, key, data.company);
    const detailBadge = document.querySelector(".oon-badge.oon-big");
    if (detailBadge) {
      detailBadge.dataset.jobTitle = data.title || "";
      detailBadge.dataset.industry = data.industryText || "";
    }
    if (data.jdRoot) {
      const kws = OON.scanKeywords(data.jdText || "");
      OON.inject.highlight(data.jdRoot, kws.strong.concat(kws.weak));
    }
  }

  function tagDetailPage() {
    const data = OON.extract.extractDetailPage();
    if (!data || !data.company) return;
    const key = companyKeyOf(data);
    const detailKey = key + "|" + data.title;
    if (detailKey === lastDetailKey) return;
    lastDetailKey = detailKey;
    const result = OON.judge({
      companyId: data.companyId, companyName: data.company,
      jobTitle: data.title, jdText: data.jdText,
      industryText: data.industryText,
      overrides: OON.main.overrides, strict: OON.main.strict
    });
    OON.inject.tagDetail(data.anchor, result, key, data.company);
    const pageBadge = document.querySelector(".oon-badge.oon-big");
    if (pageBadge) {
      pageBadge.dataset.jobTitle = data.title || "";
      pageBadge.dataset.industry = data.industryText || "";
    }
    if (data.jdRoot) {
      const kws = OON.scanKeywords(data.jdText || "");
      OON.inject.highlight(data.jdRoot, kws.strong.concat(kws.weak));
    }
  }

  async function rescan() {
    const data = await OON.store.get();
    OON.main.strict = !!data.settings.strict;
    OON.main.overrides = data.overrides || {};
    lastSig = JSON.stringify([data.settings, data.overrides]);
    OON.inject.ensureStyle();
    document.body.classList.toggle("oon-off", !data.settings.master);
    if (!data.settings.master) { flushStats(); return; }

    // 按容器存在性路由，不依赖 URL 前缀：Boss 改路由或离线 fixture 都能工作
    tagList("jobsList");
    tagJobsDetail();
    tagList("ucList");
    tagList("chatList");
    tagDetailPage();
    flushStats();
  }

  function schedule() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(rescan, 150);
  }

  function start() {
    OON.main.stats = { red: 0, green: 0, yellow: 0, skip: 0 };
    OON.store.get().then(function () {
      rescan();
      const observer = new MutationObserver(schedule);
      observer.observe(document.documentElement, { childList: true, subtree: true });
      // 只对开关与改判变更重渲染；自己写的 stats 会再次触发 onChanged，
      // 若不比较签名会形成「清空→重打→写统计→清空」的死循环
      OON.store.onChanged(function (data) {
        const sig = JSON.stringify([data.settings, data.overrides]);
        if (sig === lastSig) return;
        lastSig = sig;
        lastDetailKey = "";
        OON.main.stats = { red: 0, green: 0, yellow: 0, skip: 0 };
        OON.inject.clearAll();
        rescan();
      });
    });
  }

  return { start: start, stats: { red: 0, green: 0, yellow: 0, skip: 0 }, rescan: rescan };
})();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", OON.main.start);
} else {
  OON.main.start();
}
