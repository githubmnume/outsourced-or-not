globalThis.OON = globalThis.OON || {};

// DOM 解析：从卡片/详情提取公司 ID、公司名、职位名、JD。选择器全部来自 selectors.js。
OON.extract = (function () {

  function first(scenario, fieldName, rootEl) {
    const list = scenario.fields && scenario.fields[fieldName];
    if (!list) return null;
    for (const sel of list) {
      const el = (rootEl || document).querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function visibleText(el) {
    if (!el) return "";
    return (el.innerText || "").trim();
  }

  function firstLine(text) {
    if (!text) return "";
    return text.split("\n").map(function (s) { return s.trim(); }).filter(Boolean)[0] || "";
  }

  // 公司名清洗：boss-info-attr「公司 · HR」取 · 前段；多行取首行
  function cleanCompanyName(text) {
    if (!text) return "";
    const cut = text.split("·")[0];
    return firstLine(cut).trim();
  }

  // jobs 详情面板的公司信息来自当前选中的卡片（面板本身不带 gongsi 链接）
  function fromActiveCard() {
    const sc = OON.selectors.scenarios.jobsDetail;
    const card = first(sc, "activeCard");
    if (!card) return { companyId: "", companyName: "", jobTitle: "" };
    const listSc = OON.selectors.scenarios.jobsList;
    const companyEl = first(listSc, "company", card);
    const linkEl = first(listSc, "companyLink", card);
    const titleEl = first(listSc, "title", card);
    return {
      companyId: OON.extractCompanyId(linkEl ? linkEl.getAttribute("href") : ""),
      companyName: visibleText(companyEl),
      jobTitle: visibleText(titleEl)
    };
  }

  OON.extractCard = function (scenarioId, cardEl) {
    const sc = OON.selectors.scenarios[scenarioId];
    if (!sc || !cardEl) return null;
    const titleEl = first(sc, "title", cardEl);
    const title = visibleText(titleEl);
    let company = "";
    if (scenarioId === "ucList") {
      const raw = visibleText(first(sc, "company", cardEl));
      company = firstLine(raw);
    } else {
      company = visibleText(first(sc, "company", cardEl));
    }
    const linkEl = first(sc, "companyLink", cardEl);
    const jobLinkEl = first(sc, "jobLink", cardEl);
    const companyId = OON.extractCompanyId(
      linkEl ? linkEl.getAttribute("href") : ""
    );
    return {
      title: title,
      company: company,
      companyId: companyId,
      jobLink: jobLinkEl ? jobLinkEl.getAttribute("href") : "",
      anchor: first(sc, "insertAnchor", cardEl) || cardEl
    };
  };

  // jobs 页右侧详情面板：标题取面板，公司取当前激活卡片，激活卡缺失时用 boss-info-attr
  OON.extractJobsDetail = function () {
    const sc = OON.selectors.scenarios.jobsDetail;
    const root = document.querySelector(sc.root);
    if (!root) return null;
    const titleEl = first(sc, "title", root);
    const title = visibleText(titleEl);
    if (!title) return null;
    const active = fromActiveCard();
    let companyName = active.companyName;
    let companyId = active.companyId;
    if (!companyName) {
      const attr = visibleText(first(sc, "companyAttr", root));
      companyName = cleanCompanyName(attr);
    }
    const jdEl = first(sc, "jd", root);
    return {
      title: title,
      company: companyName,
      companyId: companyId,
      jdText: jdEl ? jdEl.innerText : "",
      jdRoot: jdEl,
      anchor: first(sc, "insertAnchor", root) || root,
      root: root
    };
  };

  // 沟通页会话项：.name-box 内 SPAN 顺序固定为 [招聘者名, 公司名, 角色]
  // 公司无链接 → 改判主键走归一化公司名；角色含「猎头」→ 黄标信号
  // 锚点：.title-box 标题行，徽章内联插在角色文字后，跟随文档流
  OON.extractChatCard = function (li) {
    const nb = li.querySelector(".name-box");
    if (!nb) return null;
    const spans = nb.querySelectorAll("span");
    const recruiter = spans[0] ? spans[0].textContent.trim() : "";
    const company = spans[1] ? spans[1].textContent.trim() : "";
    const role = spans[2] ? spans[2].textContent.trim() : "";
    if (!company) return null;
    return {
      title: "",
      company: company,
      companyId: "",
      recruiterText: company + " " + role,
      anchor: li.querySelector(".title-box")
    };
  };

  // 独立详情页：公司名优先取 /gongsi/ 链接文本，回退 .company-info 且不得等于职位名
  // 存在性路由：.job-sec-text 只有独立详情页才有（jobs 详情面板用 p.desc）
  OON.extractDetailPage = function () {
    const sc = OON.selectors.scenarios.detailPage;
    if (!document.querySelector(sc.fields.jd[0])) return null;
    const titleEl = first(sc, "title");
    const title = visibleText(titleEl);
    if (!title) return null;
    const linkEl = first(sc, "companyLink");
    const companyId = OON.extractCompanyId(linkEl ? linkEl.getAttribute("href") : "");
    let company = "";
    // 公司名候选：主卡区 .company-info 首行；链接文本只当 ID 来源，文本常是「查看全部职位」不可信
    const infos = Array.from(document.querySelectorAll(".company-info"));
    const good = infos.map(function (e) { return firstLine(visibleText(e)); })
      .find(function (t) {
        return t && t !== title && t.length <= 30 && !/查看|更多|全部|招聘/.test(t);
      });
    if (good) company = good;
    const jdEl = first(sc, "jd");
    const industryEl = first(sc, "industry");
    return {
      title: title,
      company: company,
      companyId: companyId,
      jdText: jdEl ? jdEl.innerText : "",
      industryText: industryEl ? industryEl.innerText.trim() : "",
      jdRoot: jdEl,
      anchor: titleEl,
      root: document.querySelector(".job-detail-section")
    };
  };

  return {
    extractCard: OON.extractCard,
    extractChatCard: OON.extractChatCard,
    extractJobsDetail: OON.extractJobsDetail,
    extractDetailPage: OON.extractDetailPage
  };
})();
