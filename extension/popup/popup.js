// Popup：读写与内容脚本同一份存储，改开关即触发各页 onChanged 重渲染。
(function () {
  const $ = function (id) { return document.getElementById(id); };
  const AI_KEY = "oon:ai";

  function readAi() {
    return new Promise(function (resolve) {
      chrome.storage.local.get([AI_KEY], function (items) { resolve((items || {})[AI_KEY] || null); });
    });
  }

  function writeAi(cfg) {
    const payload = {};
    payload[AI_KEY] = cfg;
    return new Promise(function (resolve) {
      chrome.storage.local.set(payload, resolve);
    });
  }

  function render(data) {
    const s = data.settings;
    $("swMaster").classList.toggle("on", s.master);
    $("swStrict").classList.toggle("on", s.strict);
    $("status").textContent = s.master ? "运行中" : "已停用";
    $("status").classList.toggle("off", !s.master);
    $("cntR").textContent = data.stats.red;
    $("cntG").textContent = data.stats.green;
    $("cntY").textContent = data.stats.yellow;
    $("cntSkip").textContent = data.stats.skip;
    $("cntM").textContent = Object.keys(data.overrides || {}).length;
    const total = data.stats.red + data.stats.green + data.stats.yellow;
    $("cntRate").textContent = total ? Math.round((data.stats.yellow / total) * 100) + "%" : "-";
  }

  function renderAi(cfg) {
    const on = !!(cfg && cfg.enabled);
    $("swAi").classList.toggle("on", on);
    $("aiState").textContent = on ? (cfg.webSearch ? "已开启·联网" : "已开启") : (cfg && cfg.endpoint ? "未开启" : "未配置");
    // 用户正在输入时不回填，避免统计刷新打断编辑
    const editing = ["aiEndpoint", "aiKey", "aiModel"].some(function (id) { return document.activeElement === $(id); });
    if (editing) return;
    if (cfg) {
      $("aiEndpoint").value = cfg.endpoint || "";
      $("aiKey").value = cfg.apiKey || "";
      $("aiModel").value = cfg.model || "";
      $("swAiSearch").classList.toggle("on", !!cfg.webSearch);
    }
    // 首次使用（完全没配置过）自动展开表单
    if (!cfg) $("aiForm").classList.add("show");
  }

  OON.store.get().then(render);
  OON.store.onChanged(render);
  readAi().then(renderAi);

  // 标题栏点击 = 展开/收起设置表单（与启用开关独立，填错了随时能改）
  $("aiHead").addEventListener("click", function () {
    const form = $("aiForm");
    const opening = !form.classList.contains("show");
    form.classList.toggle("show");
    if (opening) readAi().then(renderAi);
  });

  $("swMaster").addEventListener("click", function () {
    OON.store.get().then(function (data) {
      data.settings.master = !data.settings.master;
      OON.store.update({ settings: data.settings });
    });
  });

  $("swStrict").addEventListener("click", function () {
    OON.store.get().then(function (data) {
      data.settings.strict = !data.settings.strict;
      OON.store.update({ settings: data.settings });
    });
  });

  $("btnClear").addEventListener("click", function () {
    OON.store.update({ overrides: {} });
  });

  $("swAi").addEventListener("click", function (ev) {
    ev.stopPropagation(); // 开关只管启停，不触发表单展开
    readAi().then(function (cfg) {
      cfg = cfg || {};
      if (!cfg.endpoint || !cfg.apiKey || !cfg.model) {
        $("aiForm").classList.add("show");
        $("aiState").textContent = "请先填写配置";
        return;
      }
      cfg.enabled = !cfg.enabled;
      writeAi(cfg).then(function () { renderAi(cfg); });
    });
  });

  $("swAiSearch").addEventListener("click", function () {
    this.classList.toggle("on");
  });

  $("aiSave").addEventListener("click", function () {
    const cfg = {
      endpoint: $("aiEndpoint").value.trim().replace(/\/+$/, ""),
      apiKey: $("aiKey").value.trim(),
      model: $("aiModel").value.trim(),
      webSearch: $("swAiSearch").classList.contains("on"),
      enabled: true
    };
    if (!cfg.endpoint || !cfg.apiKey || !cfg.model) {
      $("aiState").textContent = "三项都要填";
      return;
    }
    writeAi(cfg).then(function () {
      renderAi(cfg);
      $("aiState").textContent = "已保存·开启";
    });
  });
})();
