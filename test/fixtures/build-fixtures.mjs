// 用法：node build-fixtures.mjs <CDP响应文件所在目录>
// 查找顺序：<CDP响应文件所在目录> 优先，其次本目录（chat.json 通常直接放这里）。
// JSON 文件对应 Boss 直聘页面的 outerHTML 捕获（Chrome DevTools
// Runtime.evaluate 大响应会自动落盘为 JSON：{"result":{"value":"<!DOCTYPE html>..."}}）：
//   jobs.json      —— 职位列表页 https://www.zhipin.com/web/geek/jobs
//   recommend.json —— 个人中心 https://www.zhipin.com/web/geek/recommend
//   detail.json    —— 独立详情页 https://www.zhipin.com/job_detail/xxx.html
//   chat.json      —— 沟通页 https://www.zhipin.com/web/geek/chat
// 输出：同名 .html fixture（剥离脚本/CSP，注入 <base> 与 oon-bundle.js）
//
// ⚠ 隐私提醒：捕获的快照包含你真实账号的页面内容（姓名、简历附件等），
//    已被 .gitignore 排除，不要提交到仓库或分享给他人。

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const logs = process.argv[2];

function resolveSrc(src) {
  for (const dir of [logs, here]) {
    if (!dir) continue;
    const p = join(dir, src);
    if (existsSync(p)) return p;
  }
  return null;
}

const map = [
  ["jobs.json", "jobs.html"],
  ["recommend.json", "recommend.html"],
  ["detail.json", "detail.html"],
  ["chat.json", "chat.html"]
];

for (const [src, dest] of map) {
  const p = resolveSrc(src);
  if (!p) {
    console.warn("跳过 " + src + "（未找到捕获文件）");
    continue;
  }
  const j = JSON.parse(readFileSync(p, "utf8"));
  const html = (j.result && j.result.value) || j.value;
  if (!html || typeof html !== "string" || html.length < 1000) {
    throw new Error("unexpected CDP payload in " + src + " len=" + (html || "").length);
  }
  let out = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<meta[^>]*http-equiv=["']?Content-Security-Policy[^>]*>/gi, "");
  const inject = '<base href="https://www.zhipin.com/"><script src="http://127.0.0.1:8931/oon-bundle.js?v=' + Date.now() + '"></script>' +
    '<script>' +
    'function oonReport(){' +
    'try{' +
    'var r=[];' +
    'var lb=document.querySelectorAll("ul.rec-job-list .oon-badge");' +
    'var ub=document.querySelectorAll("ul.user-jobs-ul .oon-badge");' +
    'var db=document.querySelector(".job-detail-container .oon-badge");' +
    'var pb=document.querySelector(".oon-badge.oon-big");' +
    'var cb=document.querySelectorAll(".user-list-content .oon-badge");' +
    'if(lb.length)r.push("L"+lb.length+":"+Array.prototype.map.call(lb,function(b){return b.dataset.state[0];}).join(""));' +
    'if(ub.length)r.push("U"+ub.length+":"+Array.prototype.map.call(ub,function(b){return b.dataset.state[0];}).join(""));' +
    'if(cb.length)r.push("C"+cb.length+":"+Array.prototype.map.call(cb,function(b){return b.dataset.state[0];}).join(""));' +
    'if(db)r.push("JD="+db.dataset.state+"|"+(db.dataset.reason||"").slice(0,40));' +
    'if(pb)r.push("DP="+pb.dataset.state+"|"+(pb.dataset.companyLabel||"")+"|"+(pb.dataset.reason||"").slice(0,40));' +
    'var marks=document.querySelectorAll("mark.oon-kw").length;' +
    'if(marks)r.push("kw="+marks);' +
    'var st=JSON.parse(localStorage.getItem("oon:data")||"{}").stats||{};' +
    'if(st.red!==undefined)r.push("st="+st.red+"/"+st.green+"/"+st.yellow+"/"+st.skip);' +
    'document.title="OON "+r.join(" ");' +
    '}catch(e){document.title="OON-ERR "+e.message;}' +
    '}' +
    'if(document.readyState==="loading"){document.addEventListener("DOMContentLoaded",function(){setTimeout(oonReport,600);setTimeout(oonReport,2500);});}' +
    'else{setTimeout(oonReport,600);setTimeout(oonReport,2500);}' +
    '</script>';
  const lower = out.toLowerCase();
  const at = lower.lastIndexOf("</body>");
  if (at === -1) throw new Error("no </body> in " + src);
  out = out.slice(0, at) + inject + out.slice(at);
  writeFileSync(join(here, dest), out);
  console.log(dest, out.length, "bytes");
}
