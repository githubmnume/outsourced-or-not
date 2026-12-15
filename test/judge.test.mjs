import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../extension/", import.meta.url);
const load = (p) => { new Function(readFileSync(new URL(p, root), "utf8"))(); };

load("data/companies.js");
load("data/keywords.js");
load("content/judge.js");

const J = (input) => OON.judge(input);

test("extractCompanyId 解析 /gongsi/ 与 /gongsi/job/ 两种链接", () => {
  assert.equal(OON.extractCompanyId("/gongsi/d9bb5e1e64fcd8191nN8390~.html?from=top-card"), "d9bb5e1e64fcd8191nN8390~");
  assert.equal(OON.extractCompanyId("/gongsi/job/57516d195c7b21a21nd92dq0E1Q~.html"), "57516d195c7b21a21nd92dq0E1Q~");
  assert.equal(OON.extractCompanyId("/job_detail/abc.html"), "");
  assert.equal(OON.extractCompanyId(""), "");
});

test("normalizeCompany 去括号别名与尾缀", () => {
  assert.equal(OON.normalizeCompany("中软国际（成都）有限公司"), "中软国际");
  assert.equal(OON.normalizeCompany("软通动力信息技术有限公司"), "软通动力");
  assert.equal(OON.normalizeCompany("信雅达科技股份有限公司"), "信雅达科技");
  assert.equal(OON.normalizeCompany("字节跳动"), "字节跳动");
});

test("公司库命中标红", () => {
  const r = J({ companyName: "中软国际（成都）有限公司" });
  assert.equal(r.state, "red");
  assert.match(r.reasons.join(""), /外包公司库/);
});

test("反向包含有 4 字下限，防误伤短名", () => {
  const r = J({ companyName: "山东软件工程有限公司" });
  assert.equal(r.state, "green");
});

test("JD 强外包词命中标红", () => {
  const r = J({ companyName: "某科技公司", jdText: "团队采用驻场开发模式，需配合客户迭代节奏。" });
  assert.equal(r.state, "red");
  assert.match(r.reasons.join(""), /驻场/);
});

test("负向语境跳过：不接受外包、无需驻场", () => {
  const r1 = J({ companyName: "成都云梯科技有限公司", jdText: "本岗位不接受外包，是甲方直招岗位。" });
  assert.equal(r1.state, "green");
  const r2 = J({ companyName: "成都云梯科技有限公司", jobTitle: "Java开发", jdText: "工作地点灵活，无需驻场，团队氛围好。" });
  assert.equal(r2.state, "green");
});

test("弱信号标黄：华为OD、项目制", () => {
  const r1 = J({ companyName: "某科技公司", jobTitle: "Java开发工程师（华为OD）" });
  assert.equal(r1.state, "yellow");
  assert.match(r1.reasons.join(""), /华为OD/);
  const r2 = J({ companyName: "某科技公司", jdText: "项目按项目制签约交付。" });
  assert.equal(r2.state, "yellow");
});

test("强信号优先于弱信号", () => {
  const r = J({ companyName: "某科技公司", jdText: "项目制管理，需长期驻场客户现场。" });
  assert.equal(r.state, "red");
});

test("公司名含人力服务字样标黄", () => {
  const r = J({ companyName: "成都某某人力资源管理有限公司" });
  assert.equal(r.state, "yellow");
  assert.match(r.reasons.join(""), /人力/);
});

test("normalizeCompany 剥完短于 4 字就停止：神州信息不失配", () => {
  assert.ok(OON.normalizeCompany("神州信息科技股份有限公司").indexOf("神州信息") === 0);
  const r = J({ companyName: "神州信息科技股份有限公司" });
  assert.equal(r.state, "red");
  assert.match(r.reasons.join(""), /神州信息/);
});

test("猎头渠道会话标黄（chat 场景），库内厂商优先", () => {
  const r = J({ companyName: "拓邦咨询", recruiterText: "拓邦咨询 猎头顾问" });
  assert.equal(r.state, "yellow");
  assert.match(r.reasons.join(""), /猎头/);
  const r2 = J({ companyName: "神州信息", recruiterText: "神州信息 HR" });
  assert.equal(r2.state, "red");
});

test("overrides 兼容对象与字符串两种格式", () => {
  const r = J({ companyId: "xyz123", companyName: "中软国际", overrides: { "c:xyz123": "green" } });
  assert.equal(r.state, "green");
  assert.equal(r.manual, true);
  const r2 = J({ companyId: "xyz123", companyName: "未知公司", overrides: { "c:xyz123": "red" } });
  assert.equal(r2.state, "red");
  assert.equal(r2.manual, true);
});

test("手动改判可用归一化公司名兜底", () => {
  const r = J({ companyName: "中软国际有限公司", overrides: { "n:中软国际": "yellow" } });
  assert.equal(r.state, "yellow");
  assert.equal(r.manual, true);
});

test("无命中：宽松默认绿，严格模式黄，reasons 恒为数组", () => {
  const loose = J({ companyName: "字节跳动" });
  assert.equal(loose.state, "green");
  const strict = J({ companyName: "字节跳动", strict: true });
  assert.equal(strict.state, "yellow");
  for (const r of [loose, strict]) assert.ok(Array.isArray(r.reasons), "reasons 必须是数组");
});

test("匿名公司标黄：以「某」开头无法识别主体", () => {
  const r = J({ companyName: "某大型知名计算机软件公司" });
  assert.equal(r.state, "yellow");
  assert.match(r.reasons.join(""), /匿名/);
});

test("匿名公司但有强外包词仍标红（强证据优先）", () => {
  const r = J({ companyName: "某大型互联网公司", jdText: "需长期驻场客户现场开发。" });
  assert.equal(r.state, "red");
});

test("行业为人力资源服务直接标红", () => {
  const r = J({ companyName: "某某咨询有限公司", industryText: "人力资源服务" });
  assert.equal(r.state, "red");
  assert.match(r.reasons.join(""), /人力资源/);
});

test("行业非人力不影响原判定", () => {
  const r = J({ companyName: "字节跳动", industryText: "计算机软件" });
  assert.equal(r.state, "green");
});

test("匿名 + 弱信号合并理由，同色归集", () => {
  const r = J({ companyName: "某科技公司", jobTitle: "Java开发工程师（华为OD）" });
  assert.equal(r.state, "yellow");
  const reasons = r.reasons.join("");
  assert.match(reasons, /匿名/);
  assert.match(reasons, /华为OD/);
});

test("scanKeywords 独立可用，否定命中记录在 negated", () => {
  const s = OON.scanKeywords("不接受外包岗位，无需驻场开发，但有华为OD背景优先");
  assert.deepEqual(s.strong, []);
  assert.deepEqual(s.weak, ["华为OD"]);
  assert.ok(s.negated.length >= 2, "外包岗位与驻场开发都被否定语境拦截");
});
