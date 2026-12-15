globalThis.OON = globalThis.OON || {};

// 单一数据源封装：扩展环境走 chrome.storage.local，页面测试环境回退 localStorage。
OON.store = (function () {
  const KEY = "oon:data";
  const hasChrome = typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;
  const defaults = function () {
    return {
      settings: { master: true, strict: false },
      overrides: {},
      stats: { red: 0, green: 0, yellow: 0, skip: 0 }
    };
  };
  let cache = null;
  const listeners = [];

  function emit(data) {
    listeners.slice().forEach(function (cb) {
      try { cb(data); } catch (e) { /* 监听器异常不阻断其他监听器 */ }
    });
  }

  async function readRaw() {
    if (hasChrome) {
      return new Promise(function (resolve) {
        chrome.storage.local.get(KEY, function (items) {
          resolve(items && items[KEY] ? items[KEY] : null);
        });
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
    if (hasChrome) {
      const payload = {};
      payload[KEY] = data;
      await new Promise(function (resolve) {
        chrome.storage.local.set(payload, resolve);
      });
    } else {
      localStorage.setItem(KEY, JSON.stringify(data));
      emit(data);
    }
    return data;
  }

  function onChanged(cb) {
    listeners.push(cb);
    if (hasChrome && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== "local" || !changes[KEY]) return;
        cache = Object.assign(defaults(), changes[KEY].newValue || {});
        emit(cache);
      });
    }
  }

  async function reset() {
    cache = defaults();
    if (hasChrome) {
      const payload = {};
      payload[KEY] = cache;
      await new Promise(function (resolve) {
        chrome.storage.local.set(payload, resolve);
      });
    } else {
      localStorage.setItem(KEY, JSON.stringify(cache));
      emit(cache);
    }
    return cache;
  }

  return { get: get, update: update, onChanged: onChanged, reset: reset };
})();
