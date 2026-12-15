globalThis.OON = globalThis.OON || {};

// 选择器按场景映射，全部来自 2026-12-11 登录态实测钉板。
// 字段值是选择器数组，按顺序取第一个命中的。Boss 改版时先改这里。
OON.selectors = {
  scenarios: {
    jobsList: {
      card: "ul.rec-job-list li.job-card-box",
      fields: {
        title: ["a.job-name"],
        company: ["span.boss-name"],
        companyLink: ["a.boss-info[href*='/gongsi/']"],
        salary: ["span.job-salary"],
        insertAnchor: [".job-title"]
      }
    },
    jobsDetail: {
      root: ".job-detail-container",
      fields: {
        title: [".job-detail-info span.job-name", ".job-detail-info h1"],
        companyAttr: [".boss-info-attr"],
        activeCard: ["ul.rec-job-list li.job-card-box .job-card-wrap.active"],
        jd: [".job-detail-body p.desc"],
        insertAnchor: [".job-detail-info"]
      }
    },
    ucList: {
      card: "ul.user-jobs-ul li.item-boss",
      fields: {
        title: ["div.job-name"],
        company: [".company-info .text"],
        jobLink: ["a[href*='/job_detail/']"],
        insertAnchor: [".info-primary", ".job-info"]
      }
    },
    detailPage: {
      pathPrefix: "/job_detail/",
      fields: {
        title: ["h1", ".job-banner .name"],
        jd: [".job-detail-section .job-sec-text"],
        companyLink: ["a[href*='/gongsi/job/']"],
        company: [".sider-company .company-info", ".company-info"],
        industry: [".sider-company .info-company", ".info-company"],
        insertAnchor: [".job-banner .name", "h1"]
      }
    },
    chatList: {
      card: ".user-list-content li",
      fields: {} // chat 场景走 extractChatCard 专用提取
    }
  }
};
