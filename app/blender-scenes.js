/* ============================================================
   东方幻存神签 · Blender 3D 场景播放器
   Transparent Blender-rendered sprite sheets drawn to canvas.
   ============================================================ */

(function (root) {
  "use strict";

  var DATA = root.Mikuji3D;
  if (!DATA) {
    root.MikujiScenes = {
      init: function () {},
      setMethod: function () {},
      play: function () { return Promise.resolve(); },
      getDuration: function () { return 1600; },
    };
    return;
  }

  var REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var COIN_WEIGHTS = [64, 32, 16, 8, 4, 2, 1];
  var COIN_LABELS = ["64", "32", "16", "8", "4", "2", "1"];
  var canvasMap = {};
  var contexts = {};
  var imageCache = new Map();
  var images = new Map();
  var preloadCache = new Map();
  var resizeObserver = null;
  var state = {
    method: "coin",
    drawing: false,
    token: 0,
    lastResult: null,
    startedAt: 0,
    raf: 0,
  };

  function clipSrc(group, key) {
    return DATA.groups[group].clips[key].src;
  }

  function loadImage(src) {
    if (imageCache.has(src)) {
      return imageCache.get(src);
    }
    var promise = new Promise(function (resolve, reject) {
      var image = new Image();
      image.onload = function () {
        var decoded = image.decode ? image.decode().catch(function () { return image; }) : Promise.resolve(image);
        decoded.then(function () {
          images.set(src, image);
          resolve(image);
        });
      };
      image.onerror = function () {
        reject(new Error("Could not load " + src));
      };
      image.src = src;
    });
    imageCache.set(src, promise);
    return promise;
  }

  function preloadGroup(method) {
    if (preloadCache.has(method)) {
      return preloadCache.get(method);
    }
    var group = DATA.groups[method];
    var keys = Object.keys(group.clips);
    var promise = Promise.all(keys.map(function (key) {
      return loadImage(group.clips[key].src);
    })).catch(function (error) {
      console.warn("Blender sprites unavailable", error);
      return [];
    });
    preloadCache.set(method, promise);
    return promise;
  }

  function resizeCanvas(canvas) {
    if (!canvas) {
      return false;
    }
    var rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) {
      return false;
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var pixelWidth = Math.round(rect.width * dpr);
    var pixelHeight = Math.round(rect.height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    canvas._cssWidth = rect.width;
    canvas._cssHeight = rect.height;
    canvas._dpr = dpr;
    return true;
  }

  function getContext(canvas) {
    if (!contexts[canvas.id]) {
      contexts[canvas.id] = canvas.getContext("2d");
    }
    return contexts[canvas.id];
  }

  function beginFrame(canvas) {
    if (!resizeCanvas(canvas)) {
      return null;
    }
    var ctx = getContext(canvas);
    var dpr = canvas._dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas._cssWidth, canvas._cssHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    return ctx;
  }

  function coinLayout(canvas, group) {
    var w = canvas._cssWidth;
    var h = canvas._cssHeight;
    var aspect = group.cellWidth / group.cellHeight;
    var slotWidth = (w * 0.9) / 7;
    var height = Math.min(h * 0.68, slotWidth / aspect);
    var cellWidth = height * aspect;
    var start = w * 0.05 + (w * 0.9 / 7) / 2;
    var step = (w * 0.9) / 7;
    var baseline = h * 0.74;
    return {
      height: height,
      width: cellWidth,
      baseline: baseline,
      centers: COIN_LABELS.map(function (_, index) { return start + step * index; }),
      slotWidth: slotWidth,
    };
  }

  function diceLayout(canvas, group) {
    var w = canvas._cssWidth;
    var h = canvas._cssHeight;
    var aspect = group.cellWidth / group.cellHeight;
    var height = Math.min(h * 0.78, (w * 0.25) / aspect);
    var width = height * aspect;
    var baseline = h * 0.77;
    return {
      height: height,
      width: width,
      baseline: baseline,
      centers: [w * 0.26, w * 0.5, w * 0.74],
      slotWidth: w * 0.25,
    };
  }

  function boxLayout(canvas, group) {
    var w = canvas._cssWidth;
    var h = canvas._cssHeight;
    var aspect = group.cellWidth / group.cellHeight;
    var height = Math.min(h * 0.92, (w * 0.68) / aspect);
    var width = height * aspect;
    return {
      height: height,
      width: width,
      baseline: h * 0.94,
      centers: [w * 0.5],
      slotWidth: w * 0.7,
    };
  }

  function drawCell(ctx, image, clip, frameIndex, centerX, baseline, targetHeight) {
    var cellW = clip.cellWidth;
    var cellH = clip.cellHeight;
    var scale = targetHeight / cellH;
    var width = cellW * scale;
    var height = cellH * scale;
    var columns = clip.columns;
    var frame = Math.max(0, Math.min(clip.frames - 1, frameIndex));
    var sx = (frame % columns) * cellW;
    var sy = Math.floor(frame / columns) * cellH;
    var x = centerX - width / 2;
    var y = baseline - height;
    ctx.drawImage(
      image,
      sx, sy, cellW, cellH,
      x, y, width, height
    );
    return { x: x, y: y, width: width, height: height };
  }

  function drawShadow(ctx, centerX, baseline, width, strength) {
    var radius = width * 0.34;
    var alpha = 0.24 * strength;
    ctx.save();
    ctx.translate(centerX, baseline - 1);
    ctx.scale(1, 0.26);
    var gradient = ctx.createRadialGradient(0, 0, radius * 0.12, 0, 0, radius);
    gradient.addColorStop(0, "rgba(0,0,0," + alpha.toFixed(3) + ")");
    gradient.addColorStop(0.55, "rgba(0,0,0," + (alpha * 0.55).toFixed(3) + ")");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCoinLabels(ctx, canvas, layout, result, elapsed) {
    ctx.save();
    ctx.font = '500 11px "Noto Serif SC", "Songti SC", "SimSun", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    layout.centers.forEach(function (centerX, index) {
      var text = COIN_LABELS[index];
      var color = "rgba(240,232,214,0.34)";
      if (result) {
        var landed = elapsed > 760 + index * 55;
        if (landed) {
          var value = result.detail.values[index];
          text = String(value);
          color = value > 0 ? "rgba(212,180,120,0.92)" : "rgba(240,232,214,0.38)";
        }
      }
      ctx.fillStyle = color;
      ctx.fillText(text, centerX, layout.baseline + 8);
    });
    ctx.restore();
  }

  function clipFrame(clip, elapsed, speed) {
    if (elapsed <= 0) {
      return 0;
    }
    var dt = (1000 / clip.fps) / speed;
    return Math.min(clip.frames - 1, Math.floor(elapsed / dt));
  }

  function drawCoinScene(ctx, canvas, result, elapsed) {
    var group = DATA.groups.coin;
    var layout = coinLayout(canvas, group);
    var clips = group.clips;
    for (var index = 0; index < 7; index += 1) {
      var isHeads = result ? result.detail.flips[index] : true;
      var key = isHeads ? "heads" : "tails";
      var clip = clips[key];
      var delay = index * 55;
      var speed = 0.94 + (index % 4) * 0.018;
      var frame = clipFrame(clip, Math.max(0, elapsed - delay), speed);
      var phase = frame / Math.max(1, clip.frames - 1);
      var shadowStrength = result && phase < 0.94 ? 0.55 + phase * 0.45 : 0.9;
      drawShadow(ctx, layout.centers[index], layout.baseline, layout.width * 0.9, shadowStrength);
      var image = getResolvedImage(clip.src);
      if (image) {
        drawCell(ctx, image, clip, frame, layout.centers[index], layout.baseline, layout.height);
      }
    }
    drawCoinLabels(ctx, canvas, layout, result, elapsed);
  }

  function drawDiceScene(ctx, canvas, method, result, elapsed) {
    var group = DATA.groups[method];
    var layout = diceLayout(canvas, group);
    var values = result ? result.detail.rolls : [1, 3, 5];
    for (var index = 0; index < 3; index += 1) {
      var key = String(values[index]);
      var clip = group.clips[key] || group.clips[Object.keys(group.clips)[0]];
      if (!clip) {
        continue;
      }
      var delay = index * 65;
      var frame = clipFrame(clip, Math.max(0, elapsed - delay), 1);
      var phase = frame / Math.max(1, clip.frames - 1);
      drawShadow(ctx, layout.centers[index], layout.baseline, layout.width * 0.82, result && phase < 0.94 ? 0.55 + phase * 0.4 : 0.9);
      var image = getResolvedImage(clip.src);
      if (image) {
        drawCell(ctx, image, clip, frame, layout.centers[index], layout.baseline, layout.height);
      }
    }
  }

  function drawBoxScene(ctx, canvas, result, elapsed) {
    var group = DATA.groups.box;
    var clip = group.clips.box;
    if (!clip) {
      return;
    }
    var layout = boxLayout(canvas, group);
    var frame = clipFrame(clip, elapsed, 1);
    var phase = frame / Math.max(1, clip.frames - 1);
    drawShadow(ctx, layout.centers[0], layout.baseline, layout.width * 0.65, 0.9);
    var image = getResolvedImage(clip.src);
    var rect = null;
    if (image) {
      rect = drawCell(ctx, image, clip, frame, layout.centers[0], layout.baseline, layout.height);
    }
    if (result && phase >= 0.58 && rect) {
      drawBoxNumber(ctx, rect, result.number);
    }
  }

  function drawBoxNumber(ctx, rect, number) {
    var overlay = DATA.boxOverlay || { x: 0.49, y: 0.26 };
    var x = rect.x + rect.width * overlay.x;
    var centerY = rect.y + rect.height * overlay.y;
    var smallSize = Math.max(10, rect.height * 0.038);
    var numberSize = Math.max(15, Math.min(rect.height * 0.062, rect.width * 0.12));
    var offset = rect.height * 0.073;
    var fontStack = ' "Noto Serif SC", "Songti SC", "SimSun", serif';

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(126,29,22,0.97)";
    ctx.font = "600 " + smallSize.toFixed(1) + "px" + fontStack;
    ctx.fillText("第", x, centerY - offset);
    ctx.font = '600 ' + numberSize.toFixed(1) + 'px "Cormorant Garamond",' + fontStack;
    ctx.fillText(String(number), x, centerY);
    ctx.font = "600 " + smallSize.toFixed(1) + "px" + fontStack;
    ctx.fillText("番", x, centerY + offset);
    ctx.restore();
  }

  function getResolvedImage(src) {
    return images.get(src) || null;
  }

  function paint(canvas, result, elapsed) {
    var ctx = beginFrame(canvas);
    if (!ctx) {
      return;
    }
    if (state.method === "coin") {
      drawCoinScene(ctx, canvas, result, elapsed);
    } else if (state.method === "d6" || state.method === "d8") {
      drawDiceScene(ctx, canvas, state.method, result, elapsed);
    } else if (state.method === "box") {
      drawBoxScene(ctx, canvas, result, elapsed);
    }
  }

  function drawIdle() {
    var canvas = canvasMap[state.method];
    if (!canvas) {
      return;
    }
    state.lastResult = null;
    preloadGroup(state.method).then(function () {
      if (state.drawing || state.lastResult) {
        return;
      }
      paint(canvas, null, 0);
    });
  }

  function redrawCurrent() {
    var canvas = canvasMap[state.method];
    if (!canvas) {
      return;
    }
    if (state.drawing) {
      return;
    }
    if (state.lastResult) {
      var elapsed = 100000;
      paint(canvas, state.lastResult, elapsed);
    } else {
      paint(canvas, null, 0);
    }
  }

  function durationFor(method, result) {
    if (method === "box") {
      var clip = DATA.groups.box.clips.box;
      return clip ? clip.duration : 1700;
    }
    var group = DATA.groups[method];
    if (method === "coin") {
      var maxDuration = 0;
      for (var i = 0; i < 7; i += 1) {
        var key = result.detail.flips[i] ? "heads" : "tails";
        var duration = group.clips[key].duration / (0.94 + (i % 4) * 0.018);
        maxDuration = Math.max(maxDuration, duration + i * 55);
      }
      return maxDuration;
    }
    var clip = group.clips[String(result.detail.rolls[2])] || group.clips[Object.keys(group.clips)[0]];
    return (clip ? clip.duration : 1250) + 130;
  }

  function play(method, result) {
    var canvas = canvasMap[method];
    if (!canvas) {
      return Promise.resolve();
    }
    var token = ++state.token;
    state.method = method;
    state.drawing = true;
    state.lastResult = null;

    return preloadGroup(method).then(function () {
      if (token !== state.token) {
        return;
      }
      var total = durationFor(method, result);
      if (REDUCED_MOTION) {
        paint(canvas, result, 100000);
        state.drawing = false;
        state.lastResult = result;
        return;
      }

      return new Promise(function (resolve) {
        var start = performance.now();
        function tick(now) {
          if (token !== state.token) {
            resolve();
            return;
          }
          var elapsed = now - start;
          paint(canvas, result, Math.min(elapsed, total));
          if (elapsed < total) {
            state.raf = window.requestAnimationFrame(tick);
          } else {
            paint(canvas, result, total);
            state.drawing = false;
            state.lastResult = result;
            resolve();
          }
        }
        state.raf = window.requestAnimationFrame(tick);
      });
    });
  }

  function setMethod(method) {
    if (!DATA.groups[method]) {
      return;
    }
    state.token += 1;
    state.method = method;
    state.lastResult = null;
    var canvas = canvasMap[method];
    if (canvas) {
      resizeCanvas(canvas);
    }
    drawIdle();
  }

  function init(canvasById, initialMethod) {
    canvasMap = canvasById;
    state.method = initialMethod || "coin";
    Object.keys(canvasMap).forEach(function (method) {
      var canvas = canvasMap[method];
      if (!canvas) {
        return;
      }
      canvas._cssWidth = canvas.clientWidth;
      canvas._cssHeight = canvas.clientHeight;
      canvas._dpr = Math.min(window.devicePixelRatio || 1, 2);
      resizeCanvas(canvas);
    });

    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(function (entries) {
        entries.forEach(function (entry) {
          var canvas = entry.target;
          resizeCanvas(canvas);
          if (canvas === canvasMap[state.method] && !state.drawing) {
            redrawCurrent();
          }
        });
      });
      Object.keys(canvasMap).forEach(function (method) {
        if (canvasMap[method]) {
          resizeObserver.observe(canvasMap[method]);
        }
      });
    }

    drawIdle();

    var preloadRest = function () {
      ["d6", "d8", "box"].forEach(function (method) {
        preloadGroup(method);
      });
    };
    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(preloadRest, { timeout: 2500 });
    } else {
      window.setTimeout(preloadRest, 1200);
    }
  }

  root.MikujiScenes = {
    init: init,
    setMethod: setMethod,
    play: play,
    getDuration: durationFor,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
