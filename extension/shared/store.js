globalThis.OON = globalThis.OON || {};

// 单一数据源封装：扩展环境走 chrome.storage.local，页面测试环境回退 localStorage。
// 插件重载/更新会让旧内容脚本实例失效（Extension context invalidated），
// 此时动态检测上下文并自动降级为 localStorage，页面功能不中断；刷新页面后恢复 chrome.storage。
OON.store = (function () {
  const KEY = "oon:data";
  let cache = null;
  const listeners = [];

  function defaults() {
    return {
      settings: { master: true, strict: false },
      overrides: {},
      stats: { red: 0, green: 0, yellow: 0, skip: 0 }
    };
  }

  // 每次调用时动态检测：插件重载后，旧脚本的 chrome API 会失效（抛错或 id 变 undefined）
  function ctxAlive() {
    try {
      return typeof chrome !== "undefined" && !!chrome.storage && !!chrome.storage.local &&
             !!chrome.runtime && !!chrome.runtime.id;
    } catch (e) {
      return false;
    }
  }

  function emit(data) {
    listeners.slice().forEach(function (cb) {
      try { cb(data); } catch (e) { /* 监听器异常不阻断其他监听器 */ }
    });
  }

  async function readRaw() {
    if (ctxAlive()) {
      return new Promise(function (resolve) {
        try {
          chrome.storage.local.get(KEY, function (items) {
            resolve(items && items[KEY] ? items[KEY] : null);
          });
        } catch (e) {
          resolve(null);
        }
      });
    }
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  }

  async function get() {
    if (cache) return cache;
    cache = Object.assign(defaults(), (await readRaw()) || {});
    cache.settings = Object.assign({ master: true, strict: false }, cache.settings || {});
    cache.overrides = cache.overrides || {};
    cache.stats = Object.assign({ red: 0, green: 0, yellow: 0, skip: 0 }, cache.stats || {});
    return cache;
  }

  async function update(patch) {
    const data = await get();
    Object.keys(patch).forEach(function (k) { data[k] = patch[k]; });
    if (ctxAlive()) {
      const payload = {};
      payload[KEY] = data;
      await new Promise(function (resolve) {
        try {
          chrome.storage.local.set(payload, function () { resolve(); });
        } catch (e) {
          resolve(); // 上下文失效：静默降级为 localStorage
        }
      });
    }
    // 双写 localStorage：chrome 通道失效期间页面内仍可读写；恢复后以 chrome.storage 读取为准
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* 隐私模式等极端情况忽略 */ }
    if (!ctxAlive()) emit(data);
    return data;
  }

  function onChanged(cb) {
    listeners.push(cb);
    try {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener(function (changes, area) {
          if (area !== "local" || !changes[KEY]) return;
          cache = Object.assign(defaults(), changes[KEY].newValue || {});
          cache.settings = Object.assign({ master: true, strict: false }, cache.settings || {});
          cache.overrides = cache.overrides || {};
          cache.stats = Object.assign({ red: 0, green: 0, yellow: 0, skip: 0 }, cache.stats || {});
          emit(cache);
        });
      }
    } catch (e) { /* 上下文失效时不再注册 */ }
  }

  async function reset() {
    cache = defaults();
    if (ctxAlive()) {
      const payload = {};
      payload[KEY] = cache;
      await new Promise(function (resolve) {
        try {
          chrome.storage.local.set(payload, function () { resolve(); });
        } catch (e) {
          resolve();
        }
      });
    }
    try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) { /* 忽略 */ }
    emit(cache);
    return cache;
  }

  return { get: get, update: update, onChanged: onChanged, reset: reset };
})();
