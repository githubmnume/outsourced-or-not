import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../extension/", import.meta.url);
const load = (p) => { new Function(readFileSync(new URL(p, root), "utf8"))(); };

load("shared/aiprompt.js");

const B = (input) => OON.buildCheckPrompt(input);
const P = (text) => OON.parseCheckResponse(text);

test("提示词包含公司名与判定标准，且无 JD 字段", () => {
  const p = B({ companyName: "众合云科", industryText: "人力资源服务", jobTitle: "Java开发" });
  assert.match(p, /众合云科/);
  assert.match(p, /人力资源服务/);
  assert.match(p, /人力资源服务许可证/);
  assert.match(p, /uncertain/);
  assert.ok(!p.includes("jdText"), "提示词模板不应包含 JD 字段名");
});

test("非搜索模式明确要求不联网", () => {
  const p = B({ companyName: "X" });
  assert.match(p, /不要联网检索/);
});

test("搜索模式要求检索核验", () => {
  const p = B({ companyName: "X", webSearch: true });
  assert.match(p, /检索核验/);
});

test("few-shot：对象格式改判记录注入提示词", () => {
  const p = B({
    companyName: "新公司",
    overrides: {
      "c:a1": { state: "red", company: "拓保科技", reason: "手动确认" },
      "c:a2": { state: "green", company: "字节跳动" }
    }
  });
  assert.match(p, /拓保科技 → 是外包/);
  assert.match(p, /字节跳动 → 不是外包/);
});

test("few-shot：旧版字符串格式改判被安全跳过（无公司名无法引用）", () => {
  const p = B({ companyName: "新公司", overrides: { "c:a1": "red" } });
  assert.ok(!p.includes("→ 是外包"));
});

test("few-shot 上限 10 条", () => {
  const overrides = {};
  for (let i = 0; i < 15; i++) overrides["c:" + i] = { state: "red", company: "公司" + i };
  const p = B({ companyName: "X", overrides });
  const hits = p.match(/→ 是外包/g) || [];
  assert.equal(hits.length, 10);
});

test("解析标准 JSON", () => {
  const r = P('{"is_outsourcing":"yes","confidence":0.9,"reasons":["持派遣证"],"sources":["aiqicha"]}');
  assert.equal(r.verdict, "yes");
  assert.equal(r.confidence, 0.9);
  assert.equal(r.state, undefined);
  assert.deepEqual(r.sources, ["aiqicha"]);
});

test("解析 markdown 代码块包裹的 JSON", () => {
  const r = P('好的，结论如下：\n```json\n{"is_outsourcing":"no","confidence":0.8,"reasons":[],"sources":[]}\n```');
  assert.equal(r.verdict, "no");
});

test("解析前后带杂讯的 JSON（平衡截取）", () => {
  const r = P('分析完成。结论 {"is_outsourcing":"uncertain","confidence":0.3,"reasons":["资料不足"],"sources":[]} 以上。');
  assert.equal(r.verdict, "uncertain");
  assert.equal(r.confidence, 0.3);
});

test("置信度越界截断到 [0,1]", () => {
  const r = P('{"is_outsourcing":"yes","confidence":2.5,"reasons":[],"sources":[]}');
  assert.equal(r.confidence, 1);
});

test("非法输入返回 null：无 JSON / 非法枚举 / 缺 confidence / 坏 JSON", () => {
  assert.equal(P("我不会判断"), null);
  assert.equal(P('{"is_outsourcing":"maybe","confidence":0.5,"reasons":[],"sources":[]}'), null);
  assert.equal(P('{"is_outsourcing":"yes","reasons":[],"sources":[]}'), null);
  assert.equal(P('{"is_outsourcing":"yes",'), null);
  assert.equal(P(""), null);
});

test("JSON 内含花括号字符串不破坏平衡截取", () => {
  const r = P('{"is_outsourcing":"yes","confidence":0.7,"reasons":["经营范围含 {示例} 符号"],"sources":[]}');
  assert.equal(r.verdict, "yes");
  assert.equal(r.reasons.length, 1);
});

test("reasons 截断到 5 条", () => {
  const r = P('{"is_outsourcing":"yes","confidence":0.5,"reasons":["1","2","3","4","5","6","7"],"sources":[]}');
  assert.equal(r.reasons.length, 5);
});
