/* ============================================================
   东方幻存神签 · 交互层
   ============================================================ */

(function () {
  "use strict";

  var DATA = window.MikujiData;
  var Core = window.MikujiCore;

  if (!DATA || !Core) {
    document.body.innerHTML = "<p style='padding:40px;font-family:serif'>数据或抽签核心未能载入，请确认 app/data.js 与 app/core.js 存在。</p>";
    return;
  }

  var METHOD_ORDER = ["coin", "d8", "d6", "box"];
  var METHOD_GLYPHS = { coin: "钱", d8: "八", d6: "六", box: "箱" };
  var STORE_HISTORY = "gensou-mikuji.history.v1";
  var STORE_SOUND = "gensou-mikuji.sound.v1";
  var REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var $ = function (selector, scope) {
    return (scope || document).querySelector(selector);
  };
  var $$ = function (selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  };

  var state = {
    method: "coin",
    view: "draw",
    drawing: false,
    sound: true,
    history: [],
    activeResult: null,
    resultSource: "draw",
    reader: null,
    lastFocused: null,
  };

  var audioContext = null;
  var toastTimer = null;
  var lastDrawLabel = "";
  var primaryDrawVisible = true;

  var el = {
    body: document.body,
    modePicker: $("#modePicker"),
    ruleName: $("#ruleName"),
    ruleTag: $("#ruleTag"),
    ruleDescription: $("#ruleDescription"),
    ruleFormula: $("#ruleFormula"),
    ruleSource: $("#ruleSource"),
    drawButton: $("#drawButton"),
    drawButtonText: $("#drawButtonText"),
    randomMethodButton: $("#randomMethodButton"),
    instructionsButton: $("#instructionsButton"),
    footerInstructions: $("#footerInstructions"),
    stage: $("#stage"),
    stageQuickDraw: $("#stageQuickDraw"),
    stageStatus: $("#stageStatus"),
    stageCaption: $("#stageCaption"),
    stageCount: $("#stageCount"),
    drawProgress: $("#drawProgress"),
    coinCanvas: $("#coinCanvas"),
    d8Canvas: $("#d8Canvas"),
    d6Canvas: $("#d6Canvas"),
    boxCanvas: $("#boxCanvas"),
    recentList: $("#recentList"),
    recentAllButton: $("#recentAllButton"),
    soundToggle: $("#soundToggle"),
    soundLabel: $("#soundLabel"),
    historyButton: $("#historyButton"),
    historyCount: $("#historyCount"),
    historyDrawer: $("#historyDrawer"),
    historyCloseButton: $("#historyCloseButton"),
    historyList: $("#historyList"),
    clearHistoryButton: $("#clearHistoryButton"),
    drawerBackdrop: $("#drawerBackdrop"),
    resultModal: $("#resultModal"),
    resultMethod: $("#resultMethod"),
    resultTime: $("#resultTime"),
    resultNumber: $("#resultNumber"),
    resultTitle: $("#resultTitle"),
    resultSubtitle: $("#resultSubtitle"),
    resultMethodChip: $("#resultMethodChip"),
    resultSourceChip: $("#resultSourceChip"),
    resultRankTitle: $("#resultRankTitle"),
    resultAbility: $("#resultAbility"),
    resultPoem: $("#resultPoem"),
    resultDetails: $("#resultDetails"),
    resultQuote: $("#resultQuote"),
    fortuneFrame: $("#fortuneFrame"),
    fortuneImage: $("#fortuneImage"),
    fortuneSeal: $("#fortuneSeal"),
    fortuneLoading: $("#fortuneLoading"),
    petalField: $("#petalField"),
    drawAgainButton: $("#drawAgainButton"),
    copyResultButton: $("#copyResultButton"),
    archiveFromResultButton: $("#archiveFromResultButton"),
    comicCollections: $("#comicCollections"),
    comicPageGroups: $("#comicPageGroups"),
    comicReader: $("#comicReader"),
    readerKicker: $("#readerKicker"),
    readerTitle: $("#readerTitle"),
    readerPageCount: $("#readerPageCount"),
    readerStage: $("#readerStage"),
    readerImage: $("#readerImage"),
    readerLoading: $("#readerLoading"),
    readerError: $("#readerError"),
    readerRetryButton: $("#readerRetryButton"),
    readerPrevButton: $("#readerPrevButton"),
    readerNextButton: $("#readerNextButton"),
    readerThumbs: $("#readerThumbs"),
    readerProgress: $("#readerProgress"),
    readerCaption: $("#readerCaption"),
    readerOriginalLink: $("#readerOriginalLink"),
    readerCloseButton: $("#readerCloseButton"),
    readerCloseIcon: $("#readerCloseIcon"),
    readerFullscreenButton: $("#readerFullscreenButton"),
    mobileDrawDock: $("#mobileDrawDock"),
    mobileDrawButton: $("#mobileDrawButton"),
    mobileMethodName: $("#mobileMethodName"),
    archiveSearch: $("#archiveSearch"),
    archiveGrid: $("#archiveGrid"),
    archiveCount: $("#archiveCount"),
    archiveEmpty: $("#archiveEmpty"),
    clearSearchButton: $("#clearSearchButton"),
    randomArchiveButton: $("#randomArchiveButton"),
    instructionsModal: $("#instructionsModal"),
    imageLightbox: $("#imageLightbox"),
    lightboxImage: $("#lightboxImage"),
    lightboxCaption: $("#lightboxCaption"),
    lightboxCloseButton: $("#lightboxCloseButton"),
    toast: $("#toast"),
  };

  /* ------------------------------ utilities ------------------------------ */

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[character];
    });
  }

  function wait(milliseconds) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, milliseconds);
    });
  }

  function formatDate(timestamp) {
    var date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) {
      return "";
    }
    var now = new Date();
    var sameDay = date.getFullYear() === now.getFullYear()
      && date.getMonth() === now.getMonth()
      && date.getDate() === now.getDate();
    var time = String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
    return sameDay ? "今天 " + time : (date.getMonth() + 1) + "月" + date.getDate() + "日 " + time;
  }

  function methodName(method) {
    return DATA.methods[method] ? DATA.methods[method].name : "御神签";
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(function () {
      el.toast.classList.remove("is-visible");
    }, 2600);
  }

  function syncBodyLock() {
    var overlays = [
      el.resultModal.classList.contains("is-open"),
      el.comicReader.classList.contains("is-open"),
      el.historyDrawer.classList.contains("is-open"),
      el.instructionsModal.classList.contains("is-open"),
      el.imageLightbox.classList.contains("is-open"),
    ];
    document.body.classList.toggle("is-locked", overlays.some(Boolean));
    syncMobileDock();
  }

  function syncMobileDock() {
    var shouldShow = state.view === "draw"
      && !state.drawing
      && !primaryDrawVisible
      && !document.body.classList.contains("is-locked");
    el.mobileDrawDock.hidden = !shouldShow;
  }

  function initDrawDockObserver() {
    if (!("IntersectionObserver" in window)) {
      primaryDrawVisible = false;
      syncMobileDock();
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      primaryDrawVisible = entries[0].isIntersecting && entries[0].intersectionRatio >= 0.6;
      syncMobileDock();
    }, { threshold: [0, 0.25, 0.6, 1] });
    observer.observe(el.drawButton);
  }

  function trapFocus(event, container) {
    if (event.key !== "Tab" || !container) {
      return;
    }
    var focusables = $$("button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex='-1'])", container)
      .filter(function (element) {
        return element.offsetParent !== null || element === document.activeElement;
      });
    if (!focusables.length) {
      return;
    }
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------ sound ------------------------------ */

  function getAudioContext() {
    if (!state.sound) {
      return null;
    }
    if (!audioContext) {
      var AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        return null;
      }
      audioContext = new AudioContextClass();
    }
    if (audioContext.state === "suspended") {
      audioContext.resume().catch(function () {});
    }
    return audioContext;
  }

  function tone(frequency, delay, duration, volume, type) {
    var context = getAudioContext();
    if (!context) {
      return;
    }
    var start = context.currentTime + delay;
    var oscillator = context.createOscillator();
    var gain = context.createGain();
    oscillator.type = type || "sine";
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  function noise(delay, duration, volume, frequency) {
    var context = getAudioContext();
    if (!context) {
      return;
    }
    var frameCount = Math.max(1, Math.floor(context.sampleRate * duration));
    var buffer = context.createBuffer(1, frameCount, context.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < frameCount; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    var source = context.createBufferSource();
    var filter = context.createBiquadFilter();
    var gain = context.createGain();
    var start = context.currentTime + delay;
    source.buffer = buffer;
    filter.type = "bandpass";
    filter.frequency.value = frequency || 2400;
    filter.Q.value = 0.8;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(start);
  }

  function playDrawSound(method) {
    if (!state.sound) {
      return;
    }
    if (method === "coin") {
      for (var i = 0; i < 9; i += 1) {
        noise(i * 0.13, 0.09, 0.018, 3600);
        tone(1450 + i * 34, i * 0.13 + 0.02, 0.08, 0.012, "triangle");
      }
    } else if (method === "d8" || method === "d6") {
      for (var j = 0; j < 11; j += 1) {
        noise(j * 0.115, 0.11, 0.026, 1050 + (j % 3) * 300);
        tone(160 + j * 9, j * 0.115, 0.08, 0.014, "square");
      }
    } else {
      for (var k = 0; k < 8; k += 1) {
        noise(k * 0.14, 0.1, 0.022, 1150);
        noise(k * 0.14 + 0.03, 0.06, 0.012, 3000);
      }
    }
  }

  function playSettle(method) {
    if (!state.sound) {
      return;
    }
    if (method === "coin") {
      tone(880, 0, 0.5, 0.025, "sine");
      tone(1320, 0.08, 0.55, 0.018, "sine");
      tone(1760, 0.16, 0.4, 0.012, "triangle");
    } else if (method === "d8" || method === "d6") {
      noise(0, 0.12, 0.04, 420);
      tone(130, 0, 0.22, 0.025, "triangle");
      tone(190, 0.03, 0.18, 0.016, "sine");
    } else {
      noise(0, 0.3, 0.025, 2400);
      tone(660, 0.05, 0.3, 0.018, "sine");
    }
  }

  function playReveal() {
    if (!state.sound) {
      return;
    }
    [523.25, 659.25, 783.99, 1046.5].forEach(function (frequency, index) {
      tone(frequency, index * 0.12, 0.9, index === 3 ? 0.024 : 0.018, "sine");
    });
  }

  /* ------------------------------ settings ------------------------------ */

  function loadSettings() {
    try {
      var storedSound = window.localStorage.getItem(STORE_SOUND);
      state.sound = storedSound === null ? true : storedSound === "1";
    } catch (error) {
      state.sound = true;
    }
    updateSoundButton();
  }

  function updateSoundButton() {
    el.body.classList.toggle("sound-off", !state.sound);
    el.soundToggle.setAttribute("aria-pressed", String(state.sound));
    el.soundToggle.setAttribute("aria-label", state.sound ? "关闭音效" : "开启音效");
    el.soundLabel.textContent = state.sound ? "音效" : "静音";
  }

  function toggleSound() {
    state.sound = !state.sound;
    try {
      window.localStorage.setItem(STORE_SOUND, state.sound ? "1" : "0");
    } catch (error) {
      /* localStorage may be unavailable in private contexts. */
    }
    updateSoundButton();
    if (state.sound) {
      getAudioContext();
      tone(660, 0, 0.22, 0.02, "sine");
      tone(880, 0.1, 0.35, 0.016, "sine");
      showToast("音效已开启");
    } else {
      showToast("音效已关闭");
    }
  }

  /* ------------------------------ draw modes ------------------------------ */

  function renderModePicker() {
    el.modePicker.innerHTML = METHOD_ORDER.map(function (methodId) {
      var method = DATA.methods[methodId];
      return [
        '<button class="mode-option" type="button" role="radio" aria-checked="false" data-method="' + methodId + '">',
        '  <span class="mode-glyph" aria-hidden="true">' + METHOD_GLYPHS[methodId] + "</span>",
        '  <span class="mode-option-text"><strong>' + escapeHTML(method.name) + "</strong><span>" + escapeHTML(method.tag) + "</span></span>",
        '  <span class="mode-check" aria-hidden="true"></span>',
        "</button>",
      ].join("");
    }).join("");
  }

  function setMethod(methodId, options) {
    options = options || {};
    if (state.drawing || !DATA.methods[methodId]) {
      return;
    }
    state.method = methodId;
    var method = DATA.methods[methodId];

    $$(".mode-option", el.modePicker).forEach(function (button) {
      var active = button.dataset.method === methodId;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-checked", String(active));
      button.tabIndex = active ? 0 : -1;
    });

    $$("[data-stage-mode]").forEach(function (scene) {
      scene.classList.toggle("is-active", scene.dataset.stageMode === methodId);
    });

    el.ruleName.textContent = method.name;
    el.ruleTag.textContent = method.tag;
    el.ruleDescription.textContent = method.description;
    el.ruleFormula.textContent = method.formula;
    el.ruleSource.textContent = method.source;
    el.stageStatus.querySelector("span").textContent = "静候";
    el.stageCaption.textContent = methodId === "box" ? "签箱已就位，随时可以抽出" : "古法已备，摇动即得签";
    el.stageCount.textContent = methodId === "coin" ? "00 / 07" : (methodId === "box" ? "00 / 01" : "00 / 03");
    el.mobileMethodName.textContent = method.name;
    el.stage.classList.remove("is-revealing");
    el.drawProgress.style.transition = "none";
    el.drawProgress.style.width = "0%";
    lastDrawLabel = "";

    if (window.MikujiScenes) {
      window.MikujiScenes.setMethod(methodId);
    }

    if (!options.silent) {
      getAudioContext();
      tone(640, 0, 0.08, 0.008, "sine");
    }
  }

  /* Blender-rendered stage scenes live in app/blender-scenes.js. */

  function startProgress(duration) {
    el.drawProgress.style.transition = "none";
    el.drawProgress.style.width = "0%";
    void el.drawProgress.offsetWidth;
    window.requestAnimationFrame(function () {
      el.drawProgress.style.transition = "width " + duration + "ms linear";
      el.drawProgress.style.width = "100%";
    });
  }

  async function startDraw() {
    if (state.drawing) {
      return;
    }
    getAudioContext();
    state.drawing = true;
    syncMobileDock();
    el.drawButton.disabled = true;
    el.mobileDrawButton.disabled = true;
    el.stageQuickDraw.disabled = true;
    el.drawButtonText.textContent = "摇 签 中";
    el.stage.classList.add("is-drawing");
    el.stageStatus.querySelector("span").textContent = "摇签中";
    el.stageCaption.textContent = "净手，静心，摇动签筒…";
    el.stageCount.textContent = state.method === "coin" ? "00 / 07" : (state.method === "box" ? "00 / 01" : "00 / 03");

    var method = state.method;
    var result = Core.draw(method);
    var scenes = window.MikujiScenes;
    var duration = scenes ? scenes.getDuration(method, result) : 1800;
    state.activeResult = result;
    state.resultSource = "draw";
    startProgress(duration);
    playDrawSound(method);

    if (method === "coin") {
      window.setTimeout(function () {
        el.stageCount.textContent = "07 / 07";
        el.stageCaption.textContent = "七枚落定，正在相加";
      }, Math.min(850, duration * 0.62));
    } else if (method === "box") {
      window.setTimeout(function () {
        el.stageCount.textContent = "01 / 01";
        el.stageCaption.textContent = "一支签，正在从签箱中抽出";
      }, Math.min(780, duration * 0.45));
    } else {
      window.setTimeout(function () {
        el.stageCount.textContent = "01 / 03";
      }, 220);
      window.setTimeout(function () {
        el.stageCount.textContent = "02 / 03";
      }, Math.min(700, duration * 0.5));
      window.setTimeout(function () {
        el.stageCount.textContent = "03 / 03";
        el.stageCaption.textContent = "三掷落定，正在请签";
      }, Math.min(1050, duration * 0.74));
    }

    if (scenes) {
      await scenes.play(method, result);
    } else {
      await wait(1800);
    }

    el.stageCaption.textContent = method === "box" ? "签已抽出，正在请出" : "签已落定，正在请出";
    await wait(140);
    playSettle(method);

    state.drawing = false;
    el.drawButton.disabled = false;
    el.mobileDrawButton.disabled = false;
    el.stageQuickDraw.disabled = false;
    el.drawButtonText.textContent = "摇 签";
    el.stage.classList.remove("is-drawing");
    el.stageStatus.querySelector("span").textContent = "已得签";
    el.stage.classList.add("is-revealing");
    window.setTimeout(function () {
      el.stage.classList.remove("is-revealing");
    }, 650);
    playReveal();

    var record = Core.createRecord(result);
    addHistory(record);
    lastDrawLabel = methodName(method);
    openResultForDraw(result);
  }

  /* ------------------------------ history ------------------------------ */

  function loadHistory() {
    try {
      var stored = window.localStorage.getItem(STORE_HISTORY);
      var parsed = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(parsed)) {
        parsed = [];
      }
      state.history = parsed.filter(function (record) {
        return record && typeof record.number === "number" && record.number >= 1 && record.number <= 128;
      }).slice(0, 30);
    } catch (error) {
      state.history = [];
    }
    renderHistoryCount();
    renderRecent();
    renderHistoryDrawer();
  }

  function saveHistory() {
    try {
      window.localStorage.setItem(STORE_HISTORY, JSON.stringify(state.history));
    } catch (error) {
      /* Keep the in-memory history even if persistence fails. */
    }
  }

  function addHistory(record) {
    state.history.unshift(record);
    state.history = state.history.slice(0, 30);
    saveHistory();
    renderHistoryCount();
    renderRecent();
    renderHistoryDrawer();
  }

  function renderHistoryCount() {
    el.historyCount.textContent = String(state.history.length);
  }

  function renderRecent() {
    if (!state.history.length) {
      el.recentList.innerHTML = '<p class="recent-empty">还没有签。选一种古法，摇出今天的第一签吧。</p>';
      return;
    }
    el.recentList.innerHTML = state.history.slice(0, 4).map(function (record, index) {
      var fortune = Core.getFortune(record.number);
      if (!fortune) {
        return "";
      }
      return [
        '<button class="recent-item" type="button" data-history-index="' + index + '">',
        '  <img class="recent-thumb" src="' + fortune.thumb + '" alt="" loading="lazy" width="200" height="284">',
        '  <span class="recent-info"><strong>' + escapeHTML(fortune.name) + "</strong><span>" + escapeHTML(methodName(record.method)) + " · " + formatDate(record.timestamp) + "</span></span>",
        '  <span class="recent-no">' + String(record.number).padStart(2, "0") + "</span>",
        "</button>",
      ].join("");
    }).join("");
  }

  function renderHistoryDrawer() {
    if (!state.history.length) {
      el.historyList.innerHTML = [
        '<div class="history-empty">',
        '  <span class="empty-mark" aria-hidden="true">空</span>',
        "  <p>签历还是空的。<br>摇出的每一签都会留在这里。</p>",
        "</div>",
      ].join("");
      return;
    }
    el.historyList.innerHTML = state.history.map(function (record, index) {
      var fortune = Core.getFortune(record.number);
      if (!fortune) {
        return "";
      }
      return [
        '<button class="history-entry" type="button" data-history-index="' + index + '">',
        '  <img src="' + fortune.thumb + '" alt="" loading="lazy" width="200" height="284">',
        '  <span class="history-entry-text"><strong>' + escapeHTML(fortune.name) + "</strong><span>" + escapeHTML(methodName(record.method)) + " · " + formatDate(record.timestamp) + "</span></span>",
        '  <span class="history-entry-no">' + String(record.number).padStart(2, "0") + "</span>",
        "</button>",
      ].join("");
    }).join("");
  }

  function clearHistory() {
    state.history = [];
    saveHistory();
    renderHistoryCount();
    renderRecent();
    renderHistoryDrawer();
    showToast("签历已清空");
  }

  function openHistoryEntry(index) {
    var record = state.history[index];
    if (!record) {
      return;
    }
    var fortune = Core.getFortune(record.number);
    if (!fortune) {
      showToast("这张签已经找不到了");
      return;
    }
    closeHistoryDrawer();
    state.resultSource = "history";
    displayFortune({
      number: record.number,
      method: record.method,
      methodLabel: methodName(record.method) + " · 签历",
      sourceLabel: "签历记录",
      quote: "同一支签，在不同的时候读，会照见不同的心事。",
    });
  }

  function openHistoryDrawer() {
    state.lastFocused = document.activeElement;
    renderHistoryDrawer();
    el.drawerBackdrop.hidden = false;
    void el.drawerBackdrop.offsetWidth;
    el.drawerBackdrop.classList.add("is-open");
    el.historyDrawer.classList.add("is-open");
    el.historyDrawer.setAttribute("aria-hidden", "false");
    el.historyButton.setAttribute("aria-expanded", "true");
    syncBodyLock();
    el.historyCloseButton.focus();
  }

  function closeHistoryDrawer() {
    if (!el.historyDrawer.classList.contains("is-open")) {
      return;
    }
    el.historyDrawer.classList.remove("is-open");
    el.historyDrawer.setAttribute("aria-hidden", "true");
    el.historyButton.setAttribute("aria-expanded", "false");
    el.drawerBackdrop.classList.remove("is-open");
    window.setTimeout(function () {
      el.drawerBackdrop.hidden = true;
    }, 300);
    syncBodyLock();
    if (state.lastFocused && state.lastFocused.focus) {
      state.lastFocused.focus();
    }
  }

  /* ------------------------------ result ------------------------------ */

  function renderPetals() {
    if (REDUCED_MOTION) {
      return;
    }
    var count = 18;
    var pieces = [];
    for (var i = 0; i < count; i += 1) {
      var x = 6 + Math.random() * 88;
      var size = 5 + Math.random() * 7;
      var drift = (Math.random() * 2 - 1) * 170;
      var duration = 4.4 + Math.random() * 3.2;
      var delay = Math.random() * 1.2;
      pieces.push(
        '<span class="petal" style="--petal-x:' + x + "%;--petal-size:" + size + "px;--petal-drift:" + drift
        + "px;--petal-duration:" + duration + "s;--petal-delay:" + delay + "s;--petal-rotate:" + Math.floor(Math.random() * 180) + 'deg"></span>'
      );
    }
    el.petalField.innerHTML = pieces.join("");
    window.setTimeout(function () {
      el.petalField.innerHTML = "";
    }, 8500);
  }

  function getFortuneText(number) {
    var list = window.MikujiFortuneText || [];
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].number === number) {
        return list[i];
      }
    }
    return null;
  }

  function renderFortuneText(number) {
    var text = getFortuneText(number);
    el.resultRankTitle.textContent = text ? text.rank + " · " + text.title : "";
    el.resultAbility.textContent = text ? "能力：" + text.ability : "";
    el.resultPoem.innerHTML = "";
    el.resultDetails.innerHTML = "";
    if (!text) {
      return;
    }
    text.poem.forEach(function (line) {
      var poemLine = document.createElement("p");
      poemLine.className = "fortune-poem-line";
      poemLine.textContent = line;
      el.resultPoem.appendChild(poemLine);
    });
    text.categories.forEach(function (category) {
      var row = document.createElement("div");
      row.className = "fortune-detail-row";
      var label = document.createElement("span");
      label.className = "fortune-detail-label";
      label.textContent = category.label + "：";
      var value = document.createElement("span");
      value.className = "fortune-detail-value";
      value.textContent = String(category.value).replace(/\s*\n\s*/g, " ");
      row.appendChild(label);
      row.appendChild(value);
      el.resultDetails.appendChild(row);
    });
  }

  function displayFortune(options) {
    var fortune = Core.getFortune(options.number);
    if (!fortune) {
      showToast("找不到第 " + options.number + " 番签");
      return;
    }

    state.activeResult = options.result || null;
    state.lastFocused = document.activeElement;
    el.resultMethod.textContent = options.methodLabel || methodName(options.method);
    el.resultTime.textContent = formatDate(Date.now());
    el.resultNumber.textContent = String(fortune.number);
    el.resultTitle.textContent = fortune.name;
    el.resultSubtitle.textContent = "《东方幻存神签》第 " + fortune.number + " 番";
    el.resultMethodChip.textContent = options.methodLabel || methodName(options.method);
    el.resultSourceChip.textContent = options.sourceLabel || "御神签";
    renderFortuneText(fortune.number);
    el.resultQuote.textContent = options.quote || "神签不替你决定，只替你把犹豫翻过一页。";
    el.fortuneSeal.innerHTML = "第<br>" + String(fortune.number) + "<br>番";
    el.fortuneFrame.classList.remove("is-loaded");
    el.fortuneImage.alt = "第 " + fortune.number + " 番 " + fortune.name + " 的神签原页";
    el.fortuneImage.onload = function () {
      el.fortuneFrame.classList.add("is-loaded");
    };
    el.fortuneImage.onerror = function () {
      el.fortuneFrame.classList.add("is-loaded");
      showToast("神签原页暂时未能载入");
    };
    el.fortuneImage.src = fortune.src;

    el.resultModal.classList.add("is-open");
    el.resultModal.setAttribute("aria-hidden", "false");
    syncBodyLock();
    var resultShell = $(".result-shell", el.resultModal);
    if (resultShell) {
      resultShell.scrollTop = 0;
    }
    renderPetals();
    window.setTimeout(function () {
      if (resultShell) {
        resultShell.scrollTop = 0;
      }
      $(".result-close", el.resultModal).focus();
    }, 380);
  }

  function openResultForDraw(result) {
    displayFortune({
      number: result.number,
      method: result.method,
      result: result,
    });
  }

  function closeResultModal() {
    if (!el.resultModal.classList.contains("is-open")) {
      return;
    }
    el.resultModal.classList.remove("is-open");
    el.resultModal.setAttribute("aria-hidden", "true");
    el.petalField.innerHTML = "";
    syncBodyLock();
    if (state.lastFocused && state.lastFocused.focus) {
      state.lastFocused.focus();
    }
  }

  function openFullImage() {
    var fortuneNumber = Number(el.resultNumber.textContent);
    var fortune = Core.getFortune(fortuneNumber);
    if (!fortune) {
      return;
    }
    openLightbox(fortune.src, "第 " + fortune.number + " 番 · " + fortune.name + " · 原页");
  }

  function copyCurrentResult() {
    var number = Number(el.resultNumber.textContent);
    var fortune = Core.getFortune(number);
    var data = getFortuneText(number);
    if (!fortune) {
      return;
    }
    var lines = ["东方幻存神签 · 第 " + fortune.number + " 番「" + fortune.name + "」"];
    if (data) {
      lines.push(data.rank + " · " + data.title);
      lines.push("能力：" + data.ability);
      lines.push("");
      lines.push.apply(lines, data.poem);
      lines.push("");
      data.categories.forEach(function (category) {
        lines.push(category.label + "：" + String(category.value).replace(/\s*\n\s*/g, " "));
      });
    }
    var text = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast("签文已复制");
      }).catch(function () {
        showToast(text);
      });
    } else {
      showToast(text);
    }
  }

  /* ------------------------------ comics ------------------------------ */

  function renderComics() {
    el.comicCollections.innerHTML = DATA.comics.map(function (collection) {
      return [
        '<article class="comic-card" data-open-comic="' + collection.id + '">',
        '  <div class="comic-card-visual">',
        '    <img src="' + collection.cover + '" alt="' + escapeHTML(collection.title) + '封面" loading="lazy" width="460" height="653">',
        '    <span class="comic-page-stack" aria-hidden="true"></span>',
        "  </div>",
        '  <div class="comic-card-body">',
        '    <span class="comic-kicker">' + escapeHTML(collection.kicker) + "</span>",
        "    <h2>" + escapeHTML(collection.title) + "</h2>",
        "    <p>" + escapeHTML(collection.subtitle) + "</p>",
        '    <div class="comic-card-foot">',
        '      <button class="comic-read-button" type="button" data-open-comic="' + collection.id + '">开始阅读 <span aria-hidden="true">→</span></button>',
        '      <span class="comic-page-total">全 ' + collection.pages.length + " 页</span>",
        "    </div>",
        "  </div>",
        "</article>",
      ].join("");
    }).join("");

    el.comicPageGroups.className = "comic-page-groups";
    el.comicPageGroups.innerHTML = DATA.comics.map(function (collection) {
      return [
        '<section class="comic-page-group">',
        '  <div class="comic-page-group-head"><h3>' + escapeHTML(collection.kicker) + "</h3><span>" + escapeHTML(collection.title) + "</span></div>",
        '  <div class="comic-strip ' + (collection.id === "special" ? "special" : "") + '">',
        collection.pages.map(function (page, index) {
          return [
            '<button class="comic-thumb" type="button" data-open-comic="' + collection.id + '" data-page-index="' + index + '" aria-label="阅读' + escapeHTML(page.label) + '">',
            '  <img src="' + page.thumb + '" alt="" loading="lazy" width="460" height="653">',
            "  <span>" + (index + 1) + "</span>",
            "</button>",
          ].join("");
        }).join(""),
        "  </div>",
        "</section>",
      ].join("");
    }).join("");
  }

  function getCollection(collectionId) {
    return DATA.comics.find(function (collection) {
      return collection.id === collectionId;
    }) || null;
  }

  function openReader(collectionId, pageIndex) {
    var collection = getCollection(collectionId);
    if (!collection) {
      return;
    }
    state.lastFocused = document.activeElement;
    state.reader = {
      collection: collection,
      index: Math.max(0, Math.min(pageIndex || 0, collection.pages.length - 1)),
    };
    el.readerKicker.textContent = collection.kicker;
    el.readerTitle.textContent = collection.title;
    el.readerThumbs.innerHTML = collection.pages.map(function (page, index) {
      return [
        '<button class="reader-thumb" type="button" data-reader-index="' + index + '" aria-label="前往第 ' + (index + 1) + ' 页">',
        '  <img src="' + page.thumb + '" alt="" loading="lazy" width="460" height="653">',
        "</button>",
      ].join("");
    }).join("");
    el.comicReader.classList.add("is-open");
    el.comicReader.setAttribute("aria-hidden", "false");
    syncBodyLock();
    renderReaderPage();
    window.setTimeout(function () {
      el.readerCloseButton.focus();
    }, 200);
  }

  function preloadReaderNeighbors(collection, index) {
    [index - 1, index + 1].forEach(function (neighbor) {
      if (neighbor >= 0 && neighbor < collection.pages.length) {
        var image = new Image();
        image.src = collection.pages[neighbor].src;
      }
    });
  }

  function renderReaderPage() {
    if (!state.reader) {
      return;
    }
    var collection = state.reader.collection;
    var index = state.reader.index;
    var page = collection.pages[index];
    var wrap = el.readerImage.parentElement;

    wrap.classList.remove("is-loaded");
    el.readerError.hidden = true;
    el.readerPageCount.textContent = (index + 1) + " / " + collection.pages.length;
    el.readerCaption.textContent = "第 " + (index + 1) + " 页";
    el.readerProgress.style.width = ((index + 1) / collection.pages.length * 100) + "%";
    el.readerPrevButton.disabled = index === 0;
    el.readerNextButton.disabled = index === collection.pages.length - 1;
    el.readerOriginalLink.href = page.src;
    el.readerImage.alt = collection.title + " · " + page.label;

    el.readerImage.onload = function () {
      wrap.classList.add("is-loaded");
      el.readerError.hidden = true;
    };
    el.readerImage.onerror = function () {
      el.readerError.hidden = false;
      el.readerLoading.style.display = "none";
    };
    el.readerLoading.style.display = "";
    el.readerImage.src = page.src;

    $$(".reader-thumb", el.readerThumbs).forEach(function (thumb, thumbIndex) {
      var active = thumbIndex === index;
      thumb.classList.toggle("is-active", active);
      thumb.setAttribute("aria-current", active ? "page" : "false");
      if (active) {
        thumb.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "nearest", inline: "center" });
      }
    });
    preloadReaderNeighbors(collection, index);
  }

  function goReaderPage(delta) {
    if (!state.reader) {
      return;
    }
    var nextIndex = state.reader.index + delta;
    if (nextIndex < 0 || nextIndex >= state.reader.collection.pages.length) {
      return;
    }
    state.reader.index = nextIndex;
    renderReaderPage();
    if (state.sound) {
      noise(0, 0.12, 0.008, 2200);
    }
  }

  function closeReader() {
    if (!el.comicReader.classList.contains("is-open")) {
      return;
    }
    el.comicReader.classList.remove("is-open");
    el.comicReader.setAttribute("aria-hidden", "true");
    state.reader = null;
    syncBodyLock();
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(function () {});
    }
    if (state.lastFocused && state.lastFocused.focus) {
      state.lastFocused.focus();
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(function () {
        showToast("当前浏览器不支持全屏");
      });
    } else {
      document.exitFullscreen().catch(function () {});
    }
  }

  /* ------------------------------ archive ------------------------------ */

  function filteredFortunes(query) {
    var normalized = query.trim().toLowerCase().replace(/^第/, "").replace(/番$/, "");
    if (!normalized) {
      return DATA.fortunes;
    }
    return DATA.fortunes.filter(function (fortune) {
      return String(fortune.number) === normalized
        || String(fortune.number).includes(normalized)
        || fortune.name.toLowerCase().includes(normalized);
    });
  }

  function renderArchive(query) {
    var fortunes = filteredFortunes(query || "");
    el.archiveCount.textContent = query ? "找到 " + fortunes.length + " 签" : "共 " + DATA.fortunes.length + " 签";
    el.archiveEmpty.hidden = fortunes.length !== 0;
    el.archiveGrid.hidden = fortunes.length === 0;
    if (!fortunes.length) {
      el.archiveGrid.innerHTML = "";
      return;
    }
    el.archiveGrid.innerHTML = fortunes.map(function (fortune) {
      return [
        '<button class="archive-card" type="button" data-fortune-number="' + fortune.number + '">',
        '  <span class="archive-card-visual">',
        '    <img src="' + fortune.thumb + '" alt="第 ' + fortune.number + " 番 " + escapeHTML(fortune.name) + '" loading="lazy" width="200" height="284">',
        '    <span class="archive-card-no">' + String(fortune.number).padStart(3, "0") + "</span>",
        "  </span>",
        '  <span class="archive-card-name"><strong>' + escapeHTML(fortune.name) + "</strong><span>第" + fortune.number + "番</span></span>",
        "</button>",
      ].join("");
    }).join("");
  }

  function openArchiveFortune(number) {
    var fortune = Core.getFortune(number);
    if (!fortune) {
      return;
    }
    state.resultSource = "archive";
    displayFortune({
      number: fortune.number,
      method: "box",
      methodLabel: "签库查阅",
      sourceLabel: "御神签索引",
      quote: "先看见，再决定要不要相信。",
    });
  }

  function randomArchiveFortune() {
    var number = Core.randomInt(1, DATA.fortunes.length);
    openArchiveFortune(number);
  }

  /* ------------------------------ instructions ------------------------------ */

  function openInstructions() {
    state.lastFocused = document.activeElement;
    el.instructionsModal.classList.add("is-open");
    el.instructionsModal.setAttribute("aria-hidden", "false");
    syncBodyLock();
    window.setTimeout(function () {
      $(".instructions-close", el.instructionsModal).focus();
    }, 200);
  }

  function closeInstructions() {
    if (!el.instructionsModal.classList.contains("is-open")) {
      return;
    }
    el.instructionsModal.classList.remove("is-open");
    el.instructionsModal.setAttribute("aria-hidden", "true");
    syncBodyLock();
    if (state.lastFocused && state.lastFocused.focus) {
      state.lastFocused.focus();
    }
  }

  var lightboxZoom = 1;
  var lightboxPanX = 0;
  var lightboxPanY = 0;
  var lightboxDragging = false;
  var lightboxDragStartX = 0;
  var lightboxDragStartY = 0;
  var lightboxPanStartX = 0;
  var lightboxPanStartY = 0;

  function clampLightboxPan() {
    var width = el.lightboxImage.clientWidth * lightboxZoom;
    var height = el.lightboxImage.clientHeight * lightboxZoom;
    var maxX = Math.max(0, (width - window.innerWidth) / 2 + 24);
    var maxY = Math.max(0, (height - window.innerHeight) / 2 + 24);
    lightboxPanX = Math.max(-maxX, Math.min(maxX, lightboxPanX));
    lightboxPanY = Math.max(-maxY, Math.min(maxY, lightboxPanY));
  }

  function applyLightboxView() {
    el.lightboxImage.style.transform = lightboxZoom === 1 && lightboxPanX === 0 && lightboxPanY === 0
      ? ""
      : "translate3d(" + lightboxPanX + "px, " + lightboxPanY + "px, 0) scale(" + lightboxZoom + ")";
    el.lightboxImage.classList.toggle("is-zoomed", lightboxZoom > 1);
  }

  function resetLightboxView() {
    lightboxZoom = 1;
    lightboxPanX = 0;
    lightboxPanY = 0;
    lightboxDragging = false;
    el.lightboxImage.classList.remove("is-zoomed", "is-dragging");
    applyLightboxView();
  }

  function setLightboxZoom(nextZoom, clientX, clientY) {
    nextZoom = Math.max(1, Math.min(5, nextZoom));
    if (Math.abs(nextZoom - lightboxZoom) < 0.001) {
      return;
    }
    var rect = el.lightboxImage.getBoundingClientRect();
    var centerX = rect.left + rect.width / 2;
    var centerY = rect.top + rect.height / 2;
    var focalX = typeof clientX === "number" ? clientX : centerX;
    var focalY = typeof clientY === "number" ? clientY : centerY;
    var ratio = nextZoom / lightboxZoom;
    lightboxPanX = focalX - centerX - (focalX - centerX - lightboxPanX) * ratio;
    lightboxPanY = focalY - centerY - (focalY - centerY - lightboxPanY) * ratio;
    lightboxZoom = nextZoom;
    if (lightboxZoom === 1) {
      lightboxPanX = 0;
      lightboxPanY = 0;
    }
    clampLightboxPan();
    applyLightboxView();
  }

  function openLightbox(source, caption) {
    el.lightboxImage.src = source;
    el.lightboxImage.alt = caption;
    el.lightboxCaption.textContent = caption;
    resetLightboxView();
    el.imageLightbox.classList.add("is-open");
    el.imageLightbox.setAttribute("aria-hidden", "false");
    syncBodyLock();
    el.lightboxCloseButton.focus();
  }

  function closeLightbox() {
    if (!el.imageLightbox.classList.contains("is-open")) {
      return;
    }
    el.imageLightbox.classList.remove("is-open");
    el.imageLightbox.setAttribute("aria-hidden", "true");
    resetLightboxView();
    syncBodyLock();
  }

  /* ------------------------------ navigation ------------------------------ */

  function setView(viewName, options) {
    options = options || {};
    var panel = $('[data-view-panel="' + viewName + '"]');
    if (!panel) {
      return;
    }
    state.view = viewName;
    $$("[data-view-panel]").forEach(function (view) {
      var active = view.dataset.viewPanel === viewName;
      view.hidden = !active;
      view.classList.toggle("is-active", active);
    });
    $$(".nav-link[data-view]").forEach(function (link) {
      var active = link.dataset.view === viewName;
      link.classList.toggle("is-active", active);
      if (active) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
    document.title = viewName === "draw"
      ? "东方幻存神签 · 博丽神社御神签"
      : (viewName === "comics" ? "漫画 · 东方幻存神签" : "一百二十八签 · 东方幻存神签");
    if (options.updateHash !== false && window.location.hash !== "#" + viewName) {
      window.history.replaceState(null, "", "#" + viewName);
    }
    if (options.scroll !== false) {
      window.scrollTo({ top: 0, behavior: REDUCED_MOTION ? "auto" : "smooth" });
    }
    syncMobileDock();
  }

  /* ------------------------------ events ------------------------------ */

  function bindEvents() {
    document.addEventListener("click", function (event) {
      var viewTrigger = event.target.closest("[data-view]");
      if (viewTrigger) {
        event.preventDefault();
        setView(viewTrigger.dataset.view);
        return;
      }

      var methodTrigger = event.target.closest("[data-method]");
      if (methodTrigger && methodTrigger.closest("#modePicker")) {
        setMethod(methodTrigger.dataset.method);
        return;
      }

      var historyTrigger = event.target.closest("[data-history-index]");
      if (historyTrigger) {
        openHistoryEntry(Number(historyTrigger.dataset.historyIndex));
        return;
      }

      var fortuneTrigger = event.target.closest("[data-fortune-number]");
      if (fortuneTrigger) {
        openArchiveFortune(Number(fortuneTrigger.dataset.fortuneNumber));
        return;
      }

      var comicTrigger = event.target.closest("[data-open-comic]");
      if (comicTrigger) {
        openReader(comicTrigger.dataset.openComic, Number(comicTrigger.dataset.pageIndex || 0));
        return;
      }

      var readerThumb = event.target.closest("[data-reader-index]");
      if (readerThumb) {
        if (state.reader) {
          state.reader.index = Number(readerThumb.dataset.readerIndex);
          renderReaderPage();
        }
        return;
      }

      var instructionPage = event.target.closest("[data-instruction-src]");
      if (instructionPage) {
        openLightbox(instructionPage.dataset.instructionSrc, instructionPage.querySelector("span").textContent);
      }
    });

    el.drawButton.addEventListener("click", startDraw);
    el.mobileDrawButton.addEventListener("click", startDraw);
    el.stageQuickDraw.addEventListener("click", startDraw);

    el.randomMethodButton.addEventListener("click", function () {
      var currentIndex = METHOD_ORDER.indexOf(state.method);
      setMethod(METHOD_ORDER[(currentIndex + 1) % METHOD_ORDER.length]);
      showToast("已切换至" + methodName(state.method));
    });

    el.modePicker.addEventListener("keydown", function (event) {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        return;
      }
      event.preventDefault();
      var currentIndex = METHOD_ORDER.indexOf(state.method);
      var direction = (event.key === "ArrowRight" || event.key === "ArrowDown") ? 1 : -1;
      var nextIndex = (currentIndex + direction + METHOD_ORDER.length) % METHOD_ORDER.length;
      setMethod(METHOD_ORDER[nextIndex]);
      var nextButton = $('[data-method="' + state.method + '"]', el.modePicker);
      if (nextButton) {
        nextButton.focus();
      }
    });

    el.soundToggle.addEventListener("click", toggleSound);
    el.historyButton.addEventListener("click", openHistoryDrawer);
    el.historyCloseButton.addEventListener("click", closeHistoryDrawer);
    el.drawerBackdrop.addEventListener("click", closeHistoryDrawer);
    el.clearHistoryButton.addEventListener("click", clearHistory);
    el.recentAllButton.addEventListener("click", openHistoryDrawer);

    el.instructionsButton.addEventListener("click", openInstructions);
    el.footerInstructions.addEventListener("click", openInstructions);
    $$("[data-close-instructions]").forEach(function (element) {
      element.addEventListener("click", closeInstructions);
    });

    $$("[data-close-result]").forEach(function (element) {
      element.addEventListener("click", closeResultModal);
    });
    el.fortuneFrame.addEventListener("click", openFullImage);
    el.fortuneFrame.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openFullImage();
      }
    });
    el.copyResultButton.addEventListener("click", copyCurrentResult);
    el.drawAgainButton.addEventListener("click", function () {
      closeResultModal();
      setView("draw", { scroll: false });
      window.setTimeout(startDraw, 300);
    });
    el.archiveFromResultButton.addEventListener("click", function () {
      closeResultModal();
      setView("archive");
    });

    el.archiveSearch.addEventListener("input", function () {
      renderArchive(el.archiveSearch.value);
    });
    el.clearSearchButton.addEventListener("click", function () {
      el.archiveSearch.value = "";
      renderArchive("");
      el.archiveSearch.focus();
    });
    el.randomArchiveButton.addEventListener("click", randomArchiveFortune);

    el.readerCloseButton.addEventListener("click", closeReader);
    el.readerCloseIcon.addEventListener("click", closeReader);
    el.readerPrevButton.addEventListener("click", function () {
      goReaderPage(-1);
    });
    el.readerNextButton.addEventListener("click", function () {
      goReaderPage(1);
    });
    el.readerRetryButton.addEventListener("click", renderReaderPage);
    el.readerFullscreenButton.addEventListener("click", toggleFullscreen);

    var pointerStartX = null;
    el.readerStage.addEventListener("pointerdown", function (event) {
      pointerStartX = event.clientX;
    });
    el.readerStage.addEventListener("pointerup", function (event) {
      if (pointerStartX === null) {
        return;
      }
      var distance = event.clientX - pointerStartX;
      pointerStartX = null;
      if (Math.abs(distance) > 50) {
        goReaderPage(distance > 0 ? -1 : 1);
      }
    });
    el.readerStage.addEventListener("pointercancel", function () {
      pointerStartX = null;
    });

    el.lightboxCloseButton.addEventListener("click", closeLightbox);
    el.imageLightbox.addEventListener("click", function (event) {
      if (event.target === el.imageLightbox) {
        closeLightbox();
      }
    });
    el.imageLightbox.addEventListener("wheel", function (event) {
      if (!el.imageLightbox.classList.contains("is-open")) {
        return;
      }
      event.preventDefault();
      setLightboxZoom(
        lightboxZoom * (event.deltaY < 0 ? 1.15 : 0.87),
        event.clientX,
        event.clientY
      );
    }, { passive: false });
    el.lightboxImage.addEventListener("dblclick", resetLightboxView);
    el.lightboxImage.addEventListener("pointerdown", function (event) {
      if (lightboxZoom <= 1 || event.button !== 0) {
        return;
      }
      event.preventDefault();
      lightboxDragging = true;
      lightboxDragStartX = event.clientX;
      lightboxDragStartY = event.clientY;
      lightboxPanStartX = lightboxPanX;
      lightboxPanStartY = lightboxPanY;
      el.lightboxImage.classList.add("is-dragging");
      if (el.lightboxImage.setPointerCapture) {
        el.lightboxImage.setPointerCapture(event.pointerId);
      }
    });
    window.addEventListener("pointermove", function (event) {
      if (!lightboxDragging) {
        return;
      }
      lightboxPanX = lightboxPanStartX + event.clientX - lightboxDragStartX;
      lightboxPanY = lightboxPanStartY + event.clientY - lightboxDragStartY;
      clampLightboxPan();
      applyLightboxView();
    });
    function endLightboxDrag() {
      if (!lightboxDragging) {
        return;
      }
      lightboxDragging = false;
      el.lightboxImage.classList.remove("is-dragging");
    }
    window.addEventListener("pointerup", endLightboxDrag);
    window.addEventListener("pointercancel", endLightboxDrag);

    document.addEventListener("keydown", function (event) {
      var readerOpen = el.comicReader.classList.contains("is-open");
      var resultOpen = el.resultModal.classList.contains("is-open");
      var instructionsOpen = el.instructionsModal.classList.contains("is-open");
      var lightboxOpen = el.imageLightbox.classList.contains("is-open");
      var historyOpen = el.historyDrawer.classList.contains("is-open");

      if (event.key === "Escape") {
        if (lightboxOpen) {
          closeLightbox();
          return;
        }
        if (instructionsOpen) {
          closeInstructions();
          return;
        }
        if (readerOpen) {
          closeReader();
          return;
        }
        if (resultOpen) {
          closeResultModal();
          return;
        }
        if (historyOpen) {
          closeHistoryDrawer();
        }
        return;
      }

      if (readerOpen) {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          goReaderPage(-1);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          goReaderPage(1);
        } else if (event.key === "Home") {
          event.preventDefault();
          state.reader.index = 0;
          renderReaderPage();
        } else if (event.key === "End" && state.reader) {
          event.preventDefault();
          state.reader.index = state.reader.collection.pages.length - 1;
          renderReaderPage();
        }
        trapFocus(event, el.comicReader);
        return;
      }

      if (resultOpen) {
        trapFocus(event, el.resultModal);
        return;
      }

      if (instructionsOpen) {
        trapFocus(event, el.instructionsModal);
        return;
      }

      if (historyOpen) {
        trapFocus(event, el.historyDrawer);
      }
    });

    document.addEventListener("fullscreenchange", function () {
      el.readerFullscreenButton.setAttribute("aria-label", document.fullscreenElement ? "退出全屏" : "全屏阅读");
    });

    window.addEventListener("hashchange", function () {
      var viewName = window.location.hash.replace("#", "");
      if (["draw", "comics", "archive"].includes(viewName)) {
        setView(viewName, { updateHash: false });
      }
    });
  }

  /* ------------------------------ boot ------------------------------ */

  function init() {
    loadSettings();
    renderModePicker();
    renderComics();
    renderArchive("");
    loadHistory();
    if (window.MikujiScenes) {
      window.MikujiScenes.init({
        coin: el.coinCanvas,
        d8: el.d8Canvas,
        d6: el.d6Canvas,
        box: el.boxCanvas,
      }, "coin");
    }
    setMethod("coin", { silent: true });
    bindEvents();

    var initialView = window.location.hash.replace("#", "");
    if (["draw", "comics", "archive"].includes(initialView) && initialView !== "draw") {
      setView(initialView, { updateHash: false, scroll: false });
    }

    initDrawDockObserver();
  }

  init();
})();
