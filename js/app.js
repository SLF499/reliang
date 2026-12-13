/* 热量账本 · 网页版交互 */
(function () {
  'use strict';

  var YYK = window.YYK;
  var DATA = window.FOODS_DATA;

  var state = {
    view: 'record',
    dateKey: YYK.todayKey(),
    keyword: '',
    cat: '全部',
    sheet: null,
    settings: null,
    result: null,
    foodList: [],
    recent: []
  };

  var toastTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function num(value, fallback) {
    if (value === '' || value === null || value === undefined) return fallback;
    var n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  function fmtGrams(grams) {
    var n = Number(grams) || 0;
    return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
  }

  function sanitizeDecimal(value) {
    var text = String(value || '').replace(/[^\d.]/g, '');
    var dot = text.indexOf('.');
    if (dot !== -1) {
      text = text.slice(0, dot + 1) + text.slice(dot + 1).replace(/\./g, '');
      var parts = text.split('.');
      text = parts[0] + '.' + (parts[1] || '').slice(0, 2);
    }
    if (text.length > 1 && text.charAt(0) === '0' && text.charAt(1) !== '.') {
      text = text.replace(/^0+/, '');
    }
    return text;
  }

  function toast(message) {
    var el = $('toast');
    el.textContent = message;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-show');
    }, 1800);
  }

  function updateScrollLock() {
    document.body.classList.toggle('no-scroll', state.view === 'add' || !!state.sheet);
  }

  /* ---------------- 视图切换 ---------------- */

  function setView(view) {
    state.view = view;
    var toastEl = $('toast');
    if (toastEl) toastEl.classList.remove('is-show');
    $('view-record').hidden = view !== 'record';
    $('view-profile').hidden = view !== 'profile';
    $('view-add').hidden = view !== 'add';
    $('tabbar').hidden = view === 'add';
    $$('#tabbar .tab').forEach(function (tab) {
      tab.classList.toggle('is-active', tab.dataset.view === view);
    });
    updateScrollLock();
    window.scrollTo(0, 0);

    if (view === 'record') renderRecord();
    if (view === 'profile') renderProfile();
    if (view === 'add') {
      renderAdd();
      var addView = $('view-add');
      if (addView) addView.scrollTop = 0;
    }
  }

  /* ---------------- 记录页 ---------------- */

  function renderRecord() {
    var entries = YYK.getEntries(state.dateKey);
    var intake = YYK.sumKcal(entries);
    var target = Number(state.settings.target) || 1800;
    var remain = target - intake;
    var over = remain < 0;
    var ratio = target > 0 ? (intake / target) * 100 : 0;

    var hero = $('hero');
    hero.classList.toggle('is-over', over);
    $('hero-label').textContent = over ? '已超出目标' : '还可以吃';
    $('target-text').textContent = target;
    $('hero-num').textContent = over ? -remain : remain;
    $('progress-fill').style.width = Math.min(100, Math.round(ratio)) + '%';
    $('intake-text').textContent = intake;
    $('percent-text').textContent = Math.round(ratio) + '%';

    $('day-label').textContent = YYK.label(state.dateKey);
    $('day-week').textContent = YYK.weekday(state.dateKey);
    $('next-day').disabled = YYK.isToday(state.dateKey);
    $('today-btn').hidden = YYK.isToday(state.dateKey);

    $('entry-count').textContent = entries.length ? entries.length + ' 项记录' : '';
    $('entry-list').innerHTML = entries.map(rowHtml).join('');
    $('entry-list').hidden = entries.length === 0;
    $('empty-state').hidden = entries.length > 0;
  }

  function rowHtml(item, index) {
    return (
      '<article class="row">' +
        '<span class="row-emoji">' + esc(item.emoji || '🍽') + '</span>' +
        '<div class="row-main">' +
          '<span class="row-name">' + esc(item.name) + '</span>' +
          '<span class="row-sub">' + esc(fmtGrams(item.grams)) + ' g · ' + esc(item.kcalPer100) + ' 千卡/100g</span>' +
        '</div>' +
        '<div class="row-kcal"><b>' + esc(item.kcal) + '</b><span>千卡</span></div>' +
        '<button type="button" class="row-del" data-action="delete-entry" data-index="' + index + '" aria-label="删除 ' + esc(item.name) + '">×</button>' +
      '</article>'
    );
  }

  function deleteEntry(index) {
    var entries = YYK.getEntries(state.dateKey);
    var item = entries[index];
    if (!item) return;
    if (!window.confirm('删除这条记录？\n' + item.name + ' ' + fmtGrams(item.grams) + 'g · ' + item.kcal + ' 千卡')) return;
    YYK.removeEntry(state.dateKey, index);
    renderRecord();
    toast('已删除');
  }

  /* ---------------- 添加页 ---------------- */

  function renderAdd() {
    renderCats();
    renderRecent();
    renderAddList();
    $('search-input').value = state.keyword;
    $('search-clear').hidden = !state.keyword;
    updateAddIntake();
  }

  function updateAddIntake() {
    $('add-intake').textContent = '已记录 ' + YYK.sumKcal(YYK.getEntries(state.dateKey)) + ' 千卡';
  }

  function renderCats() {
    $('cats').innerHTML = DATA.CATEGORIES.map(function (cat) {
      return (
        '<button type="button" class="cat' + (cat === state.cat ? ' is-on' : '') + '"' +
        ' data-action="cat" data-cat="' + esc(cat) + '" role="tab"' +
        ' aria-selected="' + (cat === state.cat) + '">' + esc(cat) + '</button>'
      );
    }).join('');
  }

  function renderRecent() {
    var recent = YYK.getRecentFoods(12);
    state.recent = recent;
    var visible = !state.keyword && state.cat === '全部' && recent.length > 0;
    $('recent').hidden = !visible;
    if (!visible) return;
    $('recent-scroll').innerHTML = recent.map(function (food, index) {
      return (
        '<button type="button" class="recent-chip" data-action="pick-recent" data-index="' + index + '">' +
          '<span>' + esc(food.emoji) + '</span><span>' + esc(food.name) + '</span>' +
        '</button>'
      );
    }).join('');
  }

  function filteredFoods() {
    var all = DATA.FOODS.concat(YYK.getCustomFoods());
    return all.filter(function (food) {
      if (state.cat === '自定义') {
        if (!food.custom) return false;
      } else if (state.cat !== '全部' && food.cat !== state.cat) {
        return false;
      }
      return YYK.matchKeyword(food, state.keyword);
    });
  }

  function renderAddList() {
    var list = filteredFoods();
    state.foodList = list;

    $('food-list').innerHTML = list.map(function (food, index) {
      return (
        '<div class="food-row" role="button" tabindex="0" data-action="pick-food" data-index="' + index + '">' +
          '<span class="food-emoji">' + esc(food.emoji) + '</span>' +
          '<span class="food-main">' +
            '<span class="food-name">' + esc(food.name) + '</span>' +
            '<span class="food-sub">' + esc(food.kcal) + ' 千卡/100g · 1' + esc(food.unit) + '≈' + esc(food.serving) + 'g</span>' +
          '</span>' +
          (food.custom
            ? '<button type="button" class="row-del" data-action="delete-custom" data-id="' + esc(food.id) + '" aria-label="删除自定义食物 ' + esc(food.name) + '">×</button>'
            : '<span class="food-add">＋</span>') +
        '</div>'
      );
    }).join('');

    $('food-list').hidden = list.length === 0;
    $('food-empty').hidden = list.length > 0;
    var customMode = state.cat === '自定义';
    $('food-empty-emoji').textContent = customMode ? '🍽' : '🔍';
    $('food-empty-title').textContent = customMode ? '还没有自定义食物' : '没有找到相关食物';
    $('food-empty-sub').textContent = customMode ? '常吃但列表里没有的，可以自己填热量' : '换个说法试试，或者自己填一条';
    $('food-hint').textContent = list.length
      ? (customMode ? '共 ' + list.length + ' 个自定义食物' : '共 ' + list.length + ' 种 · 点一下添加')
      : '';
  }

  function openFoodSheet(food, grams) {
    if (!food) return;
    var serving = num(food.serving, 100) || 100;
    var value = Math.round(num(grams, serving)) || serving;
    value = Math.min(Math.max(1, value), 5000);
    state.sheet = {
      mode: 'food',
      food: food,
      serving: serving,
      grams: value,
      custom: { name: '', kcal: '', grams: '100' }
    };
    renderSheet();
    updateScrollLock();
  }

  function chipsHtml(serving, grams) {
    return [0.5, 1, 1.5, 2].map(function (factor) {
      var value = Math.max(1, Math.round(serving * factor));
      return (
        '<button type="button" class="chip' + (value === grams ? ' is-on' : '') + '"' +
        ' data-action="pick-grams" data-grams="' + value + '">' +
          '<span class="chip-label">' + (factor === 0.5 ? '半份' : factor + '份') + '</span>' +
          '<span class="chip-sub">' + value + 'g</span>' +
        '</button>'
      );
    }).join('');
  }

  function renderSheet() {
    var s = state.sheet;
    if (!s) {
      $('sheet-root').innerHTML = '';
      return;
    }

    var head = '';
    var body = '';

    if (s.mode === 'food') {
      head =
        '<div class="sheet-head">' +
          '<div class="sheet-food">' +
            '<span class="sheet-emoji">' + esc(s.food.emoji) + '</span>' +
            '<div><div class="sheet-name">' + esc(s.food.name) + '</div>' +
            '<div class="sheet-sub">' + esc(s.food.kcal) + ' 千卡 / 100g</div></div>' +
          '</div>' +
          '<button type="button" class="icon-btn" data-action="close-sheet" aria-label="关闭">×</button>' +
        '</div>';
      body =
        '<label class="field-label" for="grams-input">吃了多少（克）</label>' +
        '<div class="stepper">' +
          '<button type="button" class="step-btn" data-action="step" data-delta="-10" aria-label="减 10 克">−</button>' +
          '<input id="grams-input" type="text" inputmode="decimal" autocomplete="off" value="' + esc(fmtGrams(s.grams)) + '">' +
          '<button type="button" class="step-btn" data-action="step" data-delta="10" aria-label="加 10 克">＋</button>' +
        '</div>' +
        '<div class="chips" id="gram-chips">' + chipsHtml(s.serving, s.grams) + '</div>' +
        '<div class="preview"><span>这份大约</span><b id="sheet-kcal">' + YYK.kcalOf(s.food.kcal, s.grams) + '</b><span>千卡</span></div>' +
        '<button type="button" class="primary" data-action="confirm-add">加入记录</button>';
    } else {
      head =
        '<div class="sheet-head">' +
          '<div class="sheet-food">' +
            '<span class="sheet-emoji">🍽</span>' +
            '<div><div class="sheet-name">自定义食物</div>' +
            '<div class="sheet-sub">填好热量，以后可以重复使用</div></div>' +
          '</div>' +
          '<button type="button" class="icon-btn" data-action="close-sheet" aria-label="关闭">×</button>' +
        '</div>';
      body =
        '<label class="field-label" for="custom-name">食物名称</label>' +
        '<input id="custom-name" class="field-input" type="text" autocomplete="off" placeholder="比如：妈妈做的红烧肉" value="' + esc(s.custom.name) + '">' +
        '<label class="field-label" for="custom-kcal">每 100 克多少千卡</label>' +
        '<input id="custom-kcal" class="field-input" type="text" inputmode="numeric" autocomplete="off" placeholder="比如：320" value="' + esc(s.custom.kcal) + '">' +
        '<label class="field-label" for="custom-grams">这次吃了多少克</label>' +
        '<input id="custom-grams" class="field-input" type="text" inputmode="decimal" autocomplete="off" placeholder="比如：150" value="' + esc(s.custom.grams) + '">' +
        '<div class="preview"><span>这份大约</span><b id="custom-kcal-preview">0</b><span>千卡</span></div>' +
        '<button type="button" class="primary" data-action="save-custom">保存并加入记录</button>';
    }

    $('sheet-root').innerHTML =
      '<div class="mask" data-action="close-sheet"></div>' +
      '<div class="sheet" role="dialog" aria-modal="true">' + head + body + '</div>';

    if (s.mode === 'custom') updateCustomPreview();
  }

  function closeSheet() {
    state.sheet = null;
    $('sheet-root').innerHTML = '';
    updateScrollLock();
  }

  function updateSheetKcal() {
    var s = state.sheet;
    if (!s || s.mode !== 'food') return;
    var kcal = YYK.kcalOf(s.food.kcal, s.grams);
    var target = $('sheet-kcal');
    if (target) target.textContent = kcal;
    $$('#gram-chips .chip').forEach(function (chip) {
      chip.classList.toggle('is-on', Number(chip.dataset.grams) === Number(s.grams));
    });
  }

  function setSheetGrams(grams) {
    var s = state.sheet;
    if (!s || !isFinite(grams)) return;
    s.grams = Math.min(5000, Math.max(1, Math.round(grams)));
    var input = $('grams-input');
    if (input) input.value = fmtGrams(s.grams);
    updateSheetKcal();
  }

  function confirmAdd() {
    var s = state.sheet;
    if (!s || s.mode !== 'food') return;
    var grams = Number(s.grams);
    if (!grams || grams <= 0) {
      toast('请填写吃了多少克');
      return;
    }
    var kcal = Math.round((s.food.kcal * grams) / 100);
    YYK.addEntry(state.dateKey, {
      name: s.food.name,
      emoji: s.food.emoji,
      grams: grams,
      kcal: kcal,
      kcalPer100: s.food.kcal,
      unit: s.food.unit
    });
    closeSheet();
    toast('已记录 +' + kcal + ' 千卡');
    renderRecord();
    updateAddIntake();
    renderRecent();
  }

  function updateCustomPreview() {
    var per100 = Number(($('custom-kcal') || {}).value) || 0;
    var grams = Number(($('custom-grams') || {}).value) || 0;
    var preview = $('custom-kcal-preview');
    if (preview) preview.textContent = YYK.kcalOf(per100, grams);
  }

  function saveCustom() {
    var name = String(($('custom-name') || {}).value || '').trim();
    var per100 = Number(($('custom-kcal') || {}).value);
    var grams = Number(($('custom-grams') || {}).value);

    if (!name) {
      toast('请填写食物名称');
      return;
    }
    if (!per100 || per100 <= 0 || per100 > 900) {
      toast('每 100 克热量请填 1-900');
      return;
    }
    if (!grams || grams <= 0) {
      toast('请填写吃了多少克');
      return;
    }

    YYK.addCustomFood({ name: name, kcal: per100, serving: 100 });
    var kcal = Math.round((per100 * grams) / 100);
    YYK.addEntry(state.dateKey, {
      name: name,
      emoji: '🍽',
      grams: grams,
      kcal: kcal,
      kcalPer100: per100,
      unit: '份'
    });

    closeSheet();
    toast('已添加 +' + kcal + ' 千卡');
    renderRecord();
    updateAddIntake();
    renderAddList();
    renderRecent();
  }

  /* ---------------- 我的 ---------------- */

  function renderProfile() {
    var settings = state.settings;
    $('p-target').textContent = settings.target;
    $('p-target-input').value = settings.target;
    $('p-tip').textContent = profileTip();

    $$('#p-gender button').forEach(function (btn) {
      btn.classList.toggle('is-on', btn.dataset.g === settings.gender);
    });
    $('p-age').value = settings.age;
    $('p-height').value = settings.height;
    $('p-weight').value = settings.weight;
    $('p-activity').value = String(settings.activity);
    $('p-goal').value = String(settings.goal);

    var stats = YYK.getStats();
    $('p-stats').textContent = '已记录 ' + stats.days + ' 天 · ' + stats.entries + ' 条';

    renderResult();
  }

  function renderResult() {
    var box = $('p-result');
    if (!state.result) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    $('r-bmr').textContent = state.result.bmr + ' 千卡';
    $('r-tdee').textContent = state.result.tdee + ' 千卡';
    $('r-suggest').textContent = state.result.target + ' 千卡';
  }

  function profileTip() {
    var intake = YYK.sumKcal(YYK.getEntries(YYK.todayKey()));
    var target = Number(state.settings.target) || 1800;
    var diff = target - intake;
    if (diff > 0) return '今天已吃 ' + intake + ' 千卡，还能吃 ' + diff + ' 千卡';
    if (diff === 0) return '今天已吃 ' + intake + ' 千卡，正好到目标';
    return '今天已吃 ' + intake + ' 千卡，超出 ' + -diff + ' 千卡';
  }

  function saveTarget() {
    var value = Number(($('p-target-input') || {}).value);
    if (!value || value < 800 || value > 6000) {
      toast('请输入 800-6000 之间的目标');
      return;
    }
    state.settings = YYK.updateSettings({ target: value });
    renderProfile();
    renderRecord();
    toast('目标已更新');
  }

  function setGender(gender) {
    $$('#p-gender button').forEach(function (btn) {
      btn.classList.toggle('is-on', btn.dataset.g === gender);
    });
  }

  function readProfileForm() {
    return {
      gender: ($$('#p-gender button').filter(function (btn) {
        return btn.classList.contains('is-on');
      })[0] || { dataset: {} }).dataset.g || 'male',
      age: Number($('p-age').value),
      height: Number($('p-height').value),
      weight: Number($('p-weight').value),
      activity: Number($('p-activity').value),
      goal: Number($('p-goal').value)
    };
  }

  function calculate() {
    var profile = readProfileForm();
    if (!profile.age || profile.age < 10 || profile.age > 100) {
      toast('请填写 10-100 岁的年龄');
      return;
    }
    if (!profile.height || profile.height < 100 || profile.height > 250) {
      toast('请填写 100-250cm 的身高');
      return;
    }
    if (!profile.weight || profile.weight < 30 || profile.weight > 200) {
      toast('请填写 30-200kg 的体重');
      return;
    }
    state.result = YYK.recommend(profile);
    state.result.profile = profile;
    renderResult();
    $('p-result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function useSuggest() {
    if (!state.result) return;
    var profile = state.result.profile;
    state.settings = YYK.updateSettings({
      target: state.result.target,
      gender: profile.gender,
      age: profile.age,
      height: profile.height,
      weight: profile.weight,
      activity: profile.activity,
      goal: profile.goal
    });
    renderProfile();
    renderRecord();
    toast('已设为每日目标');
  }

  function clearData() {
    if (!window.confirm('清空所有记录？所有日期的饮食记录都会被删除，且无法恢复。')) return;
    YYK.clearAll();
    state.result = null;
    renderRecord();
    renderProfile();
    toast('已清空');
  }

  /* ---------------- 事件 ---------------- */

  function handleAction(action, el) {
    switch (action) {
      case 'prev-day':
        state.dateKey = YYK.shiftKey(state.dateKey, -1);
        renderRecord();
        break;
      case 'next-day':
        if (YYK.isToday(state.dateKey)) return;
        state.dateKey = YYK.shiftKey(state.dateKey, 1);
        renderRecord();
        break;
      case 'today':
        state.dateKey = YYK.todayKey();
        renderRecord();
        break;
      case 'switch-view':
        if (state.sheet) closeSheet();
        setView(el.dataset.view);
        break;
      case 'open-add':
        setView('add');
        break;
      case 'close-add':
        setView('record');
        break;
      case 'clear-search':
        state.keyword = '';
        $('search-input').value = '';
        $('search-clear').hidden = true;
        renderAddList();
        renderRecent();
        break;
      case 'cat':
        state.cat = el.dataset.cat;
        renderCats();
        renderAddList();
        renderRecent();
        break;
      case 'pick-food':
        openFoodSheet(state.foodList[Number(el.dataset.index)], null);
        break;
      case 'pick-recent': {
        var recentFood = state.recent[Number(el.dataset.index)];
        if (recentFood) openFoodSheet(recentFood, recentFood.grams);
        break;
      }
      case 'delete-custom':
        deleteCustomFood(el.dataset.id);
        break;
      case 'close-sheet':
        closeSheet();
        break;
      case 'step':
        setSheetGrams((state.sheet ? state.sheet.grams : 0) + Number(el.dataset.delta));
        break;
      case 'pick-grams':
        setSheetGrams(Number(el.dataset.grams));
        break;
      case 'confirm-add':
        confirmAdd();
        break;
      case 'open-custom':
        state.sheet = {
          mode: 'custom',
          food: { emoji: '🍽', name: '', kcal: 0, serving: 100, unit: '份' },
          serving: 100,
          grams: 100,
          custom: { name: '', kcal: '', grams: '100' }
        };
        renderSheet();
        updateScrollLock();
        break;
      case 'save-custom':
        saveCustom();
        break;
      case 'delete-entry':
        deleteEntry(Number(el.dataset.index));
        break;
      case 'save-target':
        saveTarget();
        break;
      case 'gender':
        setGender(el.dataset.g);
        break;
      case 'calc':
        calculate();
        break;
      case 'use-suggest':
        useSuggest();
        break;
      case 'clear-data':
        clearData();
        break;
      default:
        break;
    }
  }

  function deleteCustomFood(id) {
    var food = YYK.getCustomFoods().filter(function (item) {
      return item.id === id;
    })[0];
    if (!food) return;
    if (!window.confirm('删除自定义食物「' + food.name + '」？已经记录过的不会受影响。')) return;
    YYK.removeCustomFood(id);
    renderAddList();
    toast('已删除');
  }

  function onClick(event) {
    var el = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!el) return;
    handleAction(el.dataset.action, el);
  }

  function onInput(event) {
    var target = event.target;

    if (target.id === 'search-input') {
      state.keyword = target.value;
      $('search-clear').hidden = !target.value;
      renderAddList();
      renderRecent();
      return;
    }

    if (target.id === 'grams-input') {
      if (!state.sheet) return;
      var raw = sanitizeDecimal(target.value);
      if (!raw || raw === '.') {
        state.sheet.grams = 0;
      } else {
        state.sheet.grams = Math.min(5000, parseFloat(raw));
      }
      updateSheetKcal();
      return;
    }

    if (target.id === 'custom-kcal' || target.id === 'custom-grams') {
      target.value = target.id === 'custom-kcal' ? target.value.replace(/[^\d]/g, '') : sanitizeDecimal(target.value);
      updateCustomPreview();
      return;
    }
  }

  function onKeydown(event) {
    if (event.key === 'Escape') {
      if (state.sheet) {
        closeSheet();
      } else if (state.view === 'add') {
        setView('record');
      }
      return;
    }

    if ((event.key === 'Enter' || event.key === ' ') && event.target.getAttribute && event.target.getAttribute('role') === 'button') {
      event.preventDefault();
      var el = event.target;
      if (el.dataset.action) handleAction(el.dataset.action, el);
    }
  }

  function bindEvents() {
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('keydown', onKeydown);
  }

  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }

  function init() {
    state.settings = YYK.getSettings();

    var activity = $('p-activity');
    var goal = $('p-goal');
    activity.innerHTML = YYK.ACTIVITIES.map(function (item) {
      return '<option value="' + item.value + '">' + esc(item.label) + '</option>';
    }).join('');
    goal.innerHTML = YYK.GOALS.map(function (item) {
      return '<option value="' + item.value + '">' + esc(item.label) + '</option>';
    }).join('');

    bindEvents();
    renderProfile();
    renderRecord();
    setView('record');
    registerSW();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
