/**
 * 热量账本 · 核心逻辑（无框架、可单独测试）
 * 浏览器里挂到 window.YYK，Node 里可直接 require。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.YYK = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SETTINGS_KEY = 'yyk_settings_v1';
  var LOGS_KEY = 'yyk_logs_v1';
  var CUSTOM_KEY = 'yyk_custom_foods_v1';

  var DEFAULT_SETTINGS = {
    target: 1800,
    gender: 'male',
    age: 25,
    height: 175,
    weight: 65,
    activity: 1.375,
    goal: 1
  };

  var ACTIVITIES = [
    { value: 1.2, label: '久坐，几乎不运动' },
    { value: 1.375, label: '轻度活动，每周 1-3 次' },
    { value: 1.55, label: '中度活动，每周 3-5 次' },
    { value: 1.725, label: '高强度活动，每周 6-7 次' }
  ];

  var GOALS = [
    { value: 0.85, label: '减脂（-15%）' },
    { value: 1, label: '保持体重' },
    { value: 1.1, label: '增肌（+10%）' }
  ];

  var memory = {};
  var storage = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      var probe = '__yyk_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      storage = window.localStorage;
    }
  } catch (err) {
    storage = null;
  }

  /* ---------------- 存储 ---------------- */

  function read(key, fallback) {
    try {
      var raw = storage ? storage.getItem(key) : memory[key];
      if (raw === null || raw === undefined || raw === '') return fallback;
      return JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      var raw = JSON.stringify(value);
      if (storage) {
        storage.setItem(key, raw);
      } else {
        memory[key] = raw;
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  function getSettings() {
    return Object.assign({}, DEFAULT_SETTINGS, read(SETTINGS_KEY, {}));
  }

  function updateSettings(patch) {
    var next = Object.assign({}, getSettings(), patch || {});
    write(SETTINGS_KEY, next);
    return next;
  }

  function getDays() {
    var days = read(LOGS_KEY, {});
    return days && typeof days === 'object' ? days : {};
  }

  function getEntries(dateKey) {
    var list = getDays()[dateKey];
    return Array.isArray(list) ? list : [];
  }

  function addEntry(dateKey, entry) {
    var days = getDays();
    var list = Array.isArray(days[dateKey]) ? days[dateKey] : [];
    var record = {
      key: Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      name: String(entry.name || ''),
      emoji: entry.emoji || '🍽',
      grams: Number(entry.grams) || 0,
      kcal: Number(entry.kcal) || 0,
      kcalPer100: Number(entry.kcalPer100) || 0,
      unit: entry.unit || '份',
      time: Date.now()
    };
    list.push(record);
    days[dateKey] = list;
    write(LOGS_KEY, days);
    return record;
  }

  function removeEntry(dateKey, index) {
    var days = getDays();
    var list = Array.isArray(days[dateKey]) ? days[dateKey].slice() : [];
    if (index < 0 || index >= list.length) return list;
    list.splice(index, 1);
    if (list.length) {
      days[dateKey] = list;
    } else {
      delete days[dateKey];
    }
    write(LOGS_KEY, days);
    return list;
  }

  function clearAll() {
    write(LOGS_KEY, {});
  }

  function sumKcal(list) {
    var total = 0;
    for (var i = 0; i < list.length; i++) total += Number(list[i].kcal) || 0;
    return Math.round(total);
  }

  function getStats() {
    var days = getDays();
    var dayCount = 0;
    var entryCount = 0;
    Object.keys(days).forEach(function (key) {
      var list = days[key];
      if (Array.isArray(list) && list.length) {
        dayCount += 1;
        entryCount += list.length;
      }
    });
    return { days: dayCount, entries: entryCount };
  }

  function getRecentFoods(limit) {
    var max = Number(limit) || 10;
    var days = getDays();
    var all = [];
    Object.keys(days).forEach(function (key) {
      var list = days[key];
      if (Array.isArray(list)) {
        list.forEach(function (item) {
          all.push(item);
        });
      }
    });
    all.sort(function (a, b) {
      return (b.time || 0) - (a.time || 0);
    });
    var seen = {};
    var result = [];
    for (var i = 0; i < all.length && result.length < max; i++) {
      var item = all[i];
      if (!item || !item.name || seen[item.name]) continue;
      seen[item.name] = true;
      result.push({
        id: 'r_' + item.key,
        name: item.name,
        emoji: item.emoji || '🍽',
        kcal: Number(item.kcalPer100) || 0,
        unit: item.unit || '份',
        serving: Number(item.grams) || 100,
        grams: Number(item.grams) || 100
      });
    }
    return result;
  }

  function getCustomFoods() {
    var list = read(CUSTOM_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  function addCustomFood(food) {
    var name = String((food && food.name) || '').trim();
    if (!name) return null;
    var list = getCustomFoods();
    var record = {
      id: 'c' + Date.now(),
      name: name,
      py: '',
      cat: '自定义',
      kcal: Math.round(Number(food.kcal) || 0),
      unit: food.unit || '份',
      serving: Number(food.serving) || 100,
      emoji: food.emoji || '🍽',
      custom: true
    };
    list.unshift(record);
    write(CUSTOM_KEY, list.slice(0, 100));
    return record;
  }

  function removeCustomFood(id) {
    var list = getCustomFoods().filter(function (item) {
      return item.id !== id;
    });
    write(CUSTOM_KEY, list);
    return list;
  }

  /* ---------------- 日期 ---------------- */

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function toKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function todayKey() {
    return toKey(new Date());
  }

  function parseKey(key) {
    var parts = String(key).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function shiftKey(key, days) {
    var d = parseKey(key);
    d.setDate(d.getDate() + days);
    return toKey(d);
  }

  function isToday(key) {
    return key === todayKey();
  }

  function weekday(key) {
    return '周' + '日一二三四五六'.charAt(parseKey(key).getDay());
  }

  function label(key) {
    var today = todayKey();
    if (key === today) return '今天';
    if (key === shiftKey(today, -1)) return '昨天';
    var d = parseKey(key);
    var year = d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '年';
    return year + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  /* ---------------- 热量计算 ---------------- */

  function num(value, fallback) {
    if (value === '' || value === null || value === undefined) return fallback;
    var n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  function bmr(profile) {
    var weight = num(profile.weight, 65);
    var height = num(profile.height, 175);
    var age = num(profile.age, 25);
    var base = 10 * weight + 6.25 * height - 5 * age;
    return Math.round(base + (profile.gender === 'female' ? -161 : 5));
  }

  function recommend(profile) {
    var base = bmr(profile);
    var tdee = Math.round(base * num(profile.activity, 1.375));
    var goal = num(profile.goal, 1);
    var target = Math.round((tdee * goal) / 10) * 10;
    if (target < 1200) target = 1200;
    return { bmr: base, tdee: tdee, target: target };
  }

  function kcalOf(kcalPer100, grams) {
    return Math.round((num(kcalPer100, 0) * num(grams, 0)) / 100);
  }

  function matchKeyword(food, keyword) {
    var kw = String(keyword || '').trim().toLowerCase();
    if (!kw) return true;
    return (
      food.name.indexOf(kw) !== -1 ||
      (food.py || '').indexOf(kw) !== -1 ||
      food.cat.indexOf(kw) !== -1
    );
  }

  return {
    SETTINGS_KEY: SETTINGS_KEY,
    LOGS_KEY: LOGS_KEY,
    CUSTOM_KEY: CUSTOM_KEY,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    ACTIVITIES: ACTIVITIES,
    GOALS: GOALS,
    getSettings: getSettings,
    updateSettings: updateSettings,
    getEntries: getEntries,
    addEntry: addEntry,
    removeEntry: removeEntry,
    clearAll: clearAll,
    sumKcal: sumKcal,
    getStats: getStats,
    getRecentFoods: getRecentFoods,
    getCustomFoods: getCustomFoods,
    addCustomFood: addCustomFood,
    removeCustomFood: removeCustomFood,
    todayKey: todayKey,
    shiftKey: shiftKey,
    isToday: isToday,
    weekday: weekday,
    label: label,
    bmr: bmr,
    recommend: recommend,
    kcalOf: kcalOf,
    matchKeyword: matchKeyword
  };
});
