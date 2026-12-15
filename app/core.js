/* ============================================================
   东方幻存神签 · 抽签核心
   Pure logic, no DOM. Reusable by a future WeChat mini program.
   ============================================================ */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./data.js"));
  } else {
    root.MikujiCore = factory(root.MikujiData);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (DATA) {
  "use strict";

  if (!DATA) {
    throw new Error("MikujiData is required before MikujiCore.");
  }

  var COIN_WEIGHTS = [64, 32, 16, 8, 4, 2, 1];

  function randomInt(min, max) {
    var range = max - min + 1;
    var cryptoObject = typeof globalThis !== "undefined" ? globalThis.crypto : null;
    var value;

    if (cryptoObject && typeof cryptoObject.getRandomValues === "function") {
      var buffer = new Uint32Array(1);
      var ceiling = 4294967296 - (4294967296 % range);
      do {
        cryptoObject.getRandomValues(buffer);
        value = buffer[0];
      } while (value >= ceiling);
      return min + (value % range);
    }

    return min + Math.floor(Math.random() * range);
  }

  function getFortune(number) {
    return DATA.fortunes.find(function (fortune) {
      return fortune.number === Number(number);
    }) || null;
  }

  function drawCoin() {
    var flips = COIN_WEIGHTS.map(function () {
      return randomInt(0, 1) === 1;
    });
    var values = flips.map(function (isHeads, index) {
      return isHeads ? COIN_WEIGHTS[index] : 0;
    });
    var raw = values.reduce(function (total, value) {
      return total + value;
    }, 0);
    var number = raw + 1;

    return {
      method: "coin",
      number: number,
      detail: {
        flips: flips,
        values: values,
        weights: COIN_WEIGHTS.slice(),
        raw: raw,
      },
    };
  }

  function drawD8() {
    var rolls = [randomInt(1, 8), randomInt(1, 8), randomInt(1, 8)];
    var firstValue = rolls[0] % 2 === 0 ? 64 : 0;
    var number = firstValue + rolls[1] * 8 + rolls[2] - 8;

    return {
      method: "d8",
      number: number,
      detail: {
        rolls: rolls,
        firstValue: firstValue,
      },
    };
  }

  function drawD6() {
    var attempts = 0;
    var rolls;
    var number;

    do {
      attempts += 1;
      rolls = [randomInt(1, 6), randomInt(1, 6), randomInt(1, 6)];
      number = rolls[0] * 36 + rolls[1] * 6 + rolls[2] - 42;
    } while ((number < 1 || number > 128) && attempts < 10000);

    return {
      method: "d6",
      number: number,
      detail: {
        rolls: rolls,
        attempts: attempts,
      },
    };
  }

  function drawBox() {
    var number = randomInt(1, 128);
    return {
      method: "box",
      number: number,
      detail: {},
    };
  }

  function draw(method) {
    switch (method) {
      case "coin":
        return drawCoin();
      case "d8":
        return drawD8();
      case "d6":
        return drawD6();
      case "box":
        return drawBox();
      default:
        throw new Error("Unknown draw method: " + method);
    }
  }

  function describe(result) {
    var method = DATA.methods[result.method];
    var detail = result.detail || {};
    var calculation = "";
    var note = "";

    if (result.method === "coin") {
      var terms = detail.values.map(function (value, index) {
        return (detail.flips[index] ? "正" : "裏") + " " + value;
      });
      calculation = terms.join(" + ") + " = " + detail.raw + "；" + detail.raw + " + 1 = 第 " + result.number + " 番";
      note = "七枚硬币之和再加一，即对应签号。";
    } else if (result.method === "d8") {
      var firstLabel = detail.rolls[0] % 2 === 0 ? "偶数" : "奇数";
      calculation = "（首掷 " + detail.rolls[0] + " 为" + firstLabel + " → " + detail.firstValue + "）"
        + " + " + detail.rolls[1] + "×8 + " + detail.rolls[2] + " − 8 = 第 " + result.number + " 番";
      note = "首掷定上下半区，第二、三掷定具体签号。";
    } else if (result.method === "d6") {
      calculation = detail.rolls[0] + "×36 + " + detail.rolls[1] + "×6 + " + detail.rolls[2] + " − 42 = 第 " + result.number + " 番";
      note = detail.attempts > 1
        ? "首组结果越界，整组重掷 " + (detail.attempts - 1) + " 次后落在 1–128 内。"
        : "第一组结果落在 1–128 内，直接采用。";
    } else if (result.method === "box") {
      calculation = "从 128 支签中抽出第 " + result.number + " 支 = 第 " + result.number + " 番";
      note = "原初而严密的签箱法，每支签机会均等。";
    }

    return {
      calculation: calculation,
      note: note,
      formula: method.formula,
      source: method.source,
    };
  }

  function createRecord(result) {
    var fortune = getFortune(result.number);
    return {
      number: result.number,
      method: result.method,
      timestamp: Date.now(),
      name: fortune ? fortune.name : "",
      calculation: describe(result).calculation,
    };
  }

  return {
    COIN_WEIGHTS: COIN_WEIGHTS,
    randomInt: randomInt,
    getFortune: getFortune,
    draw: draw,
    describe: describe,
    createRecord: createRecord,
  };
});
