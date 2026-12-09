(function () {
  "use strict";

  var SAVE_KEY = "stockValley_v1";
  var QUEST_DEFS = [
    { id: "first_trade", title: "첫 발걸음", desc: "주식 첫 매수 또는 매도를 완료하세요.", reward: "꽃밭" },
    { id: "three_stocks", title: "분산 투자의 시작", desc: "3개 이상의 종목을 동시에 보유하세요.", reward: "광장 가로등" },
    { id: "reach_1100", title: "쑥쑥 자라는 밭", desc: "총 평가자산 $1,100 이상 달성하세요.", reward: "광장 분수대" },
    { id: "reach_1250", title: "마을의 자랑", desc: "총 평가자산 $1,250 이상 달성하세요.", reward: "축제 가랜드" },
    { id: "reach_1500", title: "월가의 전설", desc: "총 평가자산 $1,500 이상 달성하세요.", reward: "황금 동상" },
    { id: "beat_qqq_30", title: "지수 추월!", desc: "Day 30 이후 QQQ 누적 수익률을 앞서세요.", reward: "승리 배너" },
    { id: "all_hearts_3", title: "하나 된 스톡 밸리", desc: "모든 동물 주민과 호감도 3♥ 이상 달성하세요.", reward: "마을 파티 테이블" },
    { id: "four_sectors", title: "올라운드 전략가", desc: "4개 이상 다른 섹터의 종목을 동시에 보유하세요.", reward: "무지개 아치" }
  ];

  var canvas = document.getElementById("game-canvas");
  var ctx = canvas.getContext("2d");

  var state = null;
  var npcRuntime = [];
  var dailyAdvice = {};
  var keys = {};
  var terminal = null;
  var activeDialogNpcId = null;
  var lastFrameTime = 0;
  var animTime = 0;
  var toastMsg = "";
  var toastTimer = 0;

  function makeInitialHearts() {
    var h = {};
    window.Villagers.DEFS.forEach(function (v) { h[v.id] = 1; });
    return h;
  }

  function createNewGameState(startDay) {
    var totalDates = window.Market.dateCount();
    var day = Math.max(1, Math.min(totalDates - 1, startDay || 1));
    window.Market.setCursor(day);

    var port = window.Portfolio.create(1000);
    var qqq0 = window.Market.benchmarkValuationPrice(0) || 1;
    var qqqPrev = window.Market.benchmarkPrice() || qqq0;
    port.equity.push({
      day: day,
      date: window.Market.dateAt(day - 1),
      total: 1000,
      qqq: Number((1000 * (qqqPrev / qqq0)).toFixed(2))
    });

    return {
      dateCount: totalDates,
      day: day,
      minutes: 360, // 06:00
      player: {
        x: 11 * window.World.TILE_SIZE,
        y: 5 * window.World.TILE_SIZE,
        dir: "right",
        frame: 0,
        moving: false
      },
      portfolio: port,
      hearts: makeInitialHearts(),
      unlockedQuests: {},
      acceptedAdvice: {},
      talkedToday: {}
    };
  }

  function initNpcRuntime() {
    var T = window.World.TILE_SIZE;
    npcRuntime = window.Villagers.DEFS.map(function (def) {
      return {
        id: def.id,
        x: def.home.tx * T,
        y: def.home.ty * T,
        dir: "right",
        frame: 0,
        vx: 0,
        vy: 0,
        timer: 1 + Math.random() * 2,
        bounds: def.bounds
      };
    });
  }

  function refreshDailyAdvice() {
    window.Market.setCursor(state.day);
    dailyAdvice = window.Villagers.computeDailyAdvice({
      Market: window.Market,
      portfolio: state.portfolio,
      day: state.day,
      hearts: state.hearts
    });
  }

  function evaluateQuests() {
    var totalVal = window.Portfolio.totalValue(state.portfolio, function (t) { return window.Market.price(t); });
    var holdings = window.Portfolio.holdingsSummary(state.portfolio, function (t) { return window.Market.price(t); });
    var sectorsHeld = {};
    holdings.forEach(function (h) {
      var tk = window.Market.getTicker(h.ticker);
      if (tk) sectorsHeld[tk.sector] = true;
    });

    var qqq0 = window.Market.benchmarkValuationPrice(0) || 1;
    var qqqPrev = window.Market.benchmarkPrice() || qqq0;
    var portRet = (totalVal - 1000) / 1000;
    var qqqRet = (qqqPrev - qqq0) / qqq0;

    var allHearts3 = window.Villagers.DEFS.every(function (v) {
      return (state.hearts[v.id] || 0) >= 3;
    });

    var newlyUnlocked = [];
    function unlock(id, cond) {
      if (cond && !state.unlockedQuests[id]) {
        state.unlockedQuests[id] = true;
        var q = QUEST_DEFS.find(function (x) { return x.id === id; });
        if (q) newlyUnlocked.push(q.title + " (" + q.reward + ")");
      }
    }

    unlock("first_trade", state.portfolio.trades.length > 0);
    unlock("three_stocks", holdings.length >= 3);
    unlock("reach_1100", totalVal >= 1100);
    unlock("reach_1250", totalVal >= 1250);
    unlock("reach_1500", totalVal >= 1500);
    unlock("beat_qqq_30", state.day >= 30 && portRet > qqqRet);
    unlock("all_hearts_3", allHearts3);
    unlock("four_sectors", Object.keys(sectorsHeld).length >= 4);

    if (newlyUnlocked.length > 0) {
      showToast("🎉 업적 해금: " + newlyUnlocked.join(", "));
    }
  }

  function showToast(msg) {
    toastMsg = msg;
    toastTimer = 4.0;
  }

  function saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function loadSavedGame() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.dateCount !== window.Market.dateCount()) {
        localStorage.removeItem(SAVE_KEY);
        return null;
      }
      if (!parsed.portfolio || !parsed.hearts || !parsed.player) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function startWithState(loadedState) {
    state = loadedState;
    window.Market.setCursor(state.day);
    initNpcRuntime();
    refreshDailyAdvice();
    evaluateQuests();
    window.UI.updateHUD(state, window.Market);
    document.getElementById("start-overlay").hidden = true;
    saveGame();
  }

  function isModalOpen() {
    var ids = ["start-overlay", "terminal-modal", "portfolio-modal", "newspaper-modal", "quest-modal", "studio-modal", "watchlist-modal", "sleep-modal", "ending-modal"];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el && !el.hidden) return true;
    }
    return !document.getElementById("dialog-box").hidden;
  }

  function closeAllModals() {
    ["terminal-modal", "portfolio-modal", "newspaper-modal", "quest-modal", "studio-modal", "watchlist-modal", "sleep-modal"].forEach(function (id) {
      document.getElementById(id).hidden = true;
    });
    window.UI.hideDialog();
    activeDialogNpcId = null;
  }

  function openNpcDialog(npcId) {
    var def = window.Villagers.getById(npcId);
    var advice = dailyAdvice[npcId] || { lines: ["오늘도 힘내자!"], orders: [], watch: [] };
    activeDialogNpcId = npcId;
    state.talkedToday[npcId] = true;

    window.UI.renderDialog(def, advice, state.hearts, {
      onAccept: function (npcDef, adv) {
        var executed = 0;
        var boughtTickers = [];
        adv.orders.forEach(function (ord) {
          var p = window.Market.price(ord.t);
          if (!p) return;
          var meta = { day: state.day, date: window.Market.dateAt(state.day), npcId: npcDef.id };
          var res = ord.side === "BUY"
            ? window.Portfolio.buy(state.portfolio, ord.t, { dollars: ord.dollars }, p, meta)
            : window.Portfolio.sell(state.portfolio, ord.t, ord.all ? { all: true } : { dollars: ord.dollars }, p, meta);
          if (res.ok) {
            executed++;
            if (ord.side === "BUY") boughtTickers.push(ord.t);
          }
        });
        if (executed > 0) {
          if (boughtTickers.length > 0) {
            state.acceptedAdvice[npcDef.id] = (state.acceptedAdvice[npcDef.id] || []).concat(boughtTickers);
          }
          refreshDailyAdvice();
          evaluateQuests();
          window.UI.updateHUD(state, window.Market);
          saveGame();
          showToast("✅ " + npcDef.name + "의 제안 " + executed + "건 실행 완료!");
          window.UI.hideDialog();
          activeDialogNpcId = null;
        } else {
          showToast("⚠️ 가용 현금/수량이 부족해 실행된 주문이 없습니다.");
        }
      },
      onWatchlist: function (adv) {
        window.UI.hideDialog();
        activeDialogNpcId = null;
        window.UI.renderWatchlist(adv, window.Market, function (t) {
          terminal.open(t);
        });
      },
      onClose: function () {
        window.UI.hideDialog();
        activeDialogNpcId = null;
      }
    });
  }

  function nearestInteraction() {
    var T = window.World.TILE_SIZE;
    var px = state.player.x + T * 0.5;
    var py = state.player.y + T * 0.5;
    var maxDist = T * 1.65;
    var best = null;
    var bestDist = maxDist;

    npcRuntime.forEach(function (npc) {
      var nx = npc.x + T * 0.5;
      var ny = npc.y + T * 0.5;
      var d = Math.hypot(px - nx, py - ny);
      if (d < bestDist) {
        bestDist = d;
        var def = window.Villagers.getById(npc.id);
        best = { kind: "npc", id: npc.id, label: "[E] " + def.name + "와 대화하기" };
      }
    });

    window.World.INTERACTABLES.forEach(function (obj) {
      var ox = obj.tx * T + T * 0.5;
      var oy = obj.ty * T + T * 0.5;
      var d = Math.hypot(px - ox, py - oy);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: "obj", type: obj.type, label: obj.label };
      }
    });

    return best;
  }

  function triggerInteraction(target) {
    if (!target) return;
    if (target.kind === "npc") {
      openNpcDialog(target.id);
      return;
    }
    if (target.type === "terminal") terminal.open();
    else if (target.type === "quests") window.UI.renderQuests(QUEST_DEFS, state.unlockedQuests);
    else if (target.type === "studio") {
      document.getElementById("studio-modal").hidden = false;
      window.UI.drawStudioCharts(state.portfolio, window.Market);
    } else if (target.type === "sleep") {
      document.getElementById("sleep-modal").hidden = false;
    }
  }

  function advanceDay(fainted) {
    document.getElementById("sleep-modal").hidden = true;
    closeAllModals();

    var evalIdx = state.day; // Close of day k
    var prevIdx = evalIdx - 1;
    var prevTotal = state.portfolio.equity.length > 0
      ? state.portfolio.equity[state.portfolio.equity.length - 1].total
      : 1000;

    var newTotal = window.Portfolio.totalValue(state.portfolio, function (t) {
      return window.Market.valuationPrice(t, evalIdx);
    });
    var dayDollarChange = newTotal - prevTotal;
    var dayPctChange = prevTotal > 0 ? dayDollarChange / prevTotal : 0;

    var qqq0 = window.Market.benchmarkValuationPrice(0) || 1;
    var qqqPrev = window.Market.benchmarkValuationPrice(prevIdx) || qqq0;
    var qqqNow = window.Market.benchmarkValuationPrice(evalIdx) || qqqPrev;
    var qqqDayChange = qqqPrev > 0 ? (qqqNow - qqqPrev) / qqqPrev : 0;

    state.portfolio.equity.push({
      day: evalIdx + 1,
      date: window.Market.dateAt(evalIdx),
      total: Number(newTotal.toFixed(2)),
      qqq: Number((1000 * (qqqNow / qqq0)).toFixed(2))
    });

    // Evaluate yesterday's accepted NPC advice
    var heartEvents = [];
    Object.keys(state.acceptedAdvice || {}).forEach(function (npcId) {
      var tickers = state.acceptedAdvice[npcId];
      if (!tickers || tickers.length === 0) return;
      var rets = [];
      tickers.forEach(function (t) {
        var p0 = window.Market.valuationPrice(t, prevIdx);
        var p1 = window.Market.valuationPrice(t, evalIdx);
        if (p0 && p1 && p0 > 0) rets.push((p1 - p0) / p0);
      });
      if (rets.length === 0) return;
      var avgRet = rets.reduce(function (a, b) { return a + b; }, 0) / rets.length;
      var delta = 0;
      if (avgRet > 0) delta = 1;
      else if (avgRet < -0.02) delta = -1;

      var oldH = state.hearts[npcId] || 1;
      var newH = Math.max(0, Math.min(10, oldH + delta));
      state.hearts[npcId] = newH;
      heartEvents.push({
        npcId: npcId,
        name: window.Villagers.getById(npcId).name,
        avgRet: avgRet,
        delta: newH - oldH,
        newHearts: newH
      });
    });

    var holdings = window.Portfolio.holdingsSummary(state.portfolio, function (t) {
      return window.Market.valuationPrice(t, evalIdx);
    });
    var movers = window.Market.topMovers(evalIdx, 3);

    // Check if season just ended (we evaluated the final trading day!)
    if (evalIdx >= window.Market.dateCount() - 1) {
      var portRet = (newTotal - 1000) / 1000;
      var qqqRet = (qqqNow - qqq0) / qqq0;
      var diffPP = (portRet - qqqRet) * 100;
      var rank = "C";
      var title = "성실한 개척자";
      if (diffPP > 10) { rank = "S"; title = "전설의 나스닥 총책임자!"; }
      else if (diffPP >= 0) { rank = "A"; title = "벤치마크를 이긴 전략가"; }
      else if (portRet > 0) { rank = "B"; title = "안정적인 수익 수확가"; }

      var bestNpc = window.Villagers.DEFS.slice().sort(function (a, b) {
        return (state.hearts[b.id] || 0) - (state.hearts[a.id] || 0);
      })[0];

      saveGame();
      window.UI.renderEnding({
        rank: rank,
        title: title,
        finalValue: newTotal,
        portReturn: portRet,
        qqqReturn: qqqRet,
        eqWeightReturn: window.Market.equalWeightNasdaqReturn(),
        tradeCount: state.portfolio.trades.length,
        bestNpc: bestNpc.name + " (" + (state.hearts[bestNpc.id] || 0) + "♥)"
      }, function () {
        localStorage.removeItem(SAVE_KEY);
        startWithState(createNewGameState(1));
      });
      return;
    }

    // Advance to next day
    state.day = evalIdx + 1;
    state.minutes = 360;
    state.player.x = 11 * window.World.TILE_SIZE;
    state.player.y = 5 * window.World.TILE_SIZE;
    state.acceptedAdvice = {};
    state.talkedToday = {};

    window.Market.setCursor(state.day);
    refreshDailyAdvice();
    evaluateQuests();
    window.UI.updateHUD(state, window.Market);
    saveGame();

    if (fainted) {
      showToast("😵 밤 2시가 넘어 기절했어요… 집으로 옮겨졌어요!");
    }

    window.UI.renderNewspaper({
      day: state.day,
      date: window.Market.dateAt(evalIdx),
      newTotal: newTotal,
      dayDollarChange: dayDollarChange,
      dayPctChange: dayPctChange,
      qqqDayChange: qqqDayChange,
      holdings: holdings,
      movers: movers,
      heartEvents: heartEvents
    });
  }

  function canStandAt(px, py) {
    var T = window.World.TILE_SIZE;
    var margin = 10;
    var corners = [
      [px + margin, py + 18],
      [px + T - margin, py + 18],
      [px + margin, py + T - 4],
      [px + T - margin, py + T - 4]
    ];
    for (var i = 0; i < corners.length; i++) {
      var tx = Math.floor(corners[i][0] / T);
      var ty = Math.floor(corners[i][1] / T);
      if (window.World.isSolid(tx, ty)) return false;
    }
    return true;
  }

  function update(dt) {
    if (!state) return;
    animTime += dt;
    if (toastTimer > 0) toastTimer = Math.max(0, toastTimer - dt);

    if (isModalOpen()) return;

    // Clock: 10 game minutes per 1 real second
    state.minutes += dt * 10;
    if (state.minutes >= 1560) {
      advanceDay(true);
      return;
    }
    window.UI.updateHUD(state, window.Market);

    // Player movement
    var dx = 0;
    var dy = 0;
    if (keys["KeyW"] || keys["ArrowUp"]) dy -= 1;
    if (keys["KeyS"] || keys["ArrowDown"]) dy += 1;
    if (keys["KeyA"] || keys["ArrowLeft"]) dx -= 1;
    if (keys["KeyD"] || keys["ArrowRight"]) dx += 1;

    var speed = 185;
    if (dx !== 0 || dy !== 0) {
      var len = Math.hypot(dx, dy);
      dx = (dx / len) * speed * dt;
      dy = (dy / len) * speed * dt;
      if (dx < -0.1) state.player.dir = "left";
      else if (dx > 0.1) state.player.dir = "right";

      if (canStandAt(state.player.x + dx, state.player.y)) state.player.x += dx;
      if (canStandAt(state.player.x, state.player.y + dy)) state.player.y += dy;
      state.player.moving = true;
      state.player.frame = Math.floor(animTime * 6) % 2;
    } else {
      state.player.moving = false;
      state.player.frame = 0;
    }

    // NPC wandering
    var T = window.World.TILE_SIZE;
    npcRuntime.forEach(function (npc) {
      npc.timer -= dt;
      if (npc.timer <= 0) {
        if (npc.vx !== 0 || npc.vy !== 0) {
          npc.vx = 0;
          npc.vy = 0;
          npc.timer = 1.2 + Math.random() * 2.2;
        } else {
          var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          var pick = dirs[Math.floor(Math.random() * dirs.length)];
          npc.vx = pick[0] * 42;
          npc.vy = pick[1] * 42;
          if (npc.vx < 0) npc.dir = "left";
          if (npc.vx > 0) npc.dir = "right";
          npc.timer = 0.8 + Math.random() * 1.4;
        }
      }

      if (npc.vx !== 0 || npc.vy !== 0) {
        var nx = npc.x + npc.vx * dt;
        var ny = npc.y + npc.vy * dt;
        var minPx = npc.bounds.minX * T;
        var maxPx = npc.bounds.maxX * T;
        var minPy = npc.bounds.minY * T;
        var maxPy = npc.bounds.maxY * T;
        if (nx >= minPx && nx <= maxPx && ny >= minPy && ny <= maxPy && canStandAt(nx, ny)) {
          npc.x = nx;
          npc.y = ny;
          npc.frame = Math.floor(animTime * 4) % 2;
        } else {
          npc.vx = 0;
          npc.vy = 0;
          npc.frame = 0;
        }
      } else {
        npc.frame = 0;
      }
    });

    // Interaction hint
    var near = nearestInteraction();
    var hintEl = document.getElementById("interact-hint");
    if (near) {
      hintEl.hidden = false;
      document.getElementById("interact-hint-text").textContent = near.label;
    } else {
      hintEl.hidden = true;
    }
  }

  function resizeCanvas() {
    var stage = canvas.parentElement;
    if (!stage) return;
    var dpr = window.devicePixelRatio || 1;
    var w = stage.clientWidth;
    var h = stage.clientHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function render() {
    if (!state) return;
    var stage = canvas.parentElement;
    var viewW = stage.clientWidth;
    var viewH = stage.clientHeight;
    var T = window.World.TILE_SIZE;
    var mapW = window.World.WIDTH * T;
    var mapH = window.World.HEIGHT * T;

    var camX = Math.max(0, Math.min(mapW - viewW, state.player.x + T / 2 - viewW / 2));
    var camY = Math.max(0, Math.min(mapH - viewH, state.player.y + T / 2 - viewH / 2));
    if (viewW > mapW) camX = -(viewW - mapW) / 2;
    if (viewH > mapH) camY = -(viewH - mapH) / 2;

    ctx.clearRect(0, 0, viewW, viewH);
    ctx.save();
    ctx.translate(-Math.round(camX), -Math.round(camY));

    window.World.renderStatic(ctx);
    window.World.renderDecorations(ctx, state.unlockedQuests);

    var holdings = window.Portfolio.holdingsSummary(state.portfolio, function (t) { return window.Market.price(t); });
    window.World.renderCrops(ctx, holdings);

    // Depth-sort entities (player + NPCs)
    var entities = npcRuntime.map(function (npc) {
      var def = window.Villagers.getById(npc.id);
      var adv = dailyAdvice[npc.id];
      var hasAdvice = !state.talkedToday[npc.id] && Boolean(adv && ((adv.orders && adv.orders.length > 0) || (adv.watch && adv.watch.length > 0)));
      return {
        y: npc.y,
        draw: function () {
          window.Sprites.drawCharacter(ctx, def.species, npc.x, npc.y, T, {
            dir: npc.dir,
            frame: npc.frame,
            hasAdvice: hasAdvice
          });
          ctx.fillStyle = "rgba(47, 36, 25, 0.78)";
          ctx.fillRect(npc.x - 10, npc.y + T + 2, T + 20, 14);
          ctx.fillStyle = "#fff6e5";
          ctx.font = "bold 10px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(def.name, npc.x + T / 2, npc.y + T + 9);
        }
      };
    });

    entities.push({
      y: state.player.y,
      draw: function () {
        window.Sprites.drawCharacter(ctx, "player", state.player.x, state.player.y, T, {
          dir: state.player.dir,
          frame: state.player.frame
        });
        ctx.fillStyle = "rgba(107, 68, 35, 0.85)";
        ctx.fillRect(state.player.x - 4, state.player.y + T + 2, T + 8, 14);
        ctx.fillStyle = "#ffd166";
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("총책임자", state.player.x + T / 2, state.player.y + T + 9);
      }
    });

    entities.sort(function (a, b) { return a.y - b.y; });
    entities.forEach(function (ent) { ent.draw(); });

    ctx.restore();

    // Evening tint as clock approaches 02:00
    if (state.minutes > 1140) {
      var darkness = Math.min(0.42, ((state.minutes - 1140) / 420) * 0.42);
      ctx.fillStyle = "rgba(18, 22, 54, " + darkness.toFixed(2) + ")";
      ctx.fillRect(0, 0, viewW, viewH);
    }

    if (toastTimer > 0 && toastMsg) {
      ctx.fillStyle = "rgba(47, 36, 25, 0.9)";
      ctx.fillRect(viewW / 2 - 220, 44, 440, 32);
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2;
      ctx.strokeRect(viewW / 2 - 220, 44, 440, 32);
      ctx.fillStyle = "#fff6e5";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(toastMsg, viewW / 2, 60);
    }
  }

  function loop(ts) {
    if (!lastFrameTime) lastFrameTime = ts;
    var dt = Math.min(0.1, (ts - lastFrameTime) / 1000);
    lastFrameTime = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  function wireControls() {
    window.addEventListener("keydown", function (e) {
      keys[e.code] = true;

      if (e.code === "Escape") {
        closeAllModals();
        return;
      }

      if (e.code === "Tab" || e.code === "KeyP") {
        if (document.getElementById("start-overlay").hidden && document.getElementById("ending-modal").hidden) {
          e.preventDefault();
          var pm = document.getElementById("portfolio-modal");
          if (pm.hidden) {
            closeAllModals();
            window.UI.renderPortfolioModal(state, window.Market);
          } else {
            pm.hidden = true;
          }
        }
        return;
      }

      if ((e.code === "KeyE" || e.code === "Space") && !isModalOpen()) {
        e.preventDefault();
        triggerInteraction(nearestInteraction());
      }
    });

    window.addEventListener("keyup", function (e) {
      keys[e.code] = false;
    });

    // Modal close buttons
    document.querySelectorAll("[data-close]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var targetId = btn.getAttribute("data-close");
        document.getElementById(targetId).hidden = true;
      });
    });

    // HUD buttons
    document.getElementById("btn-portfolio").addEventListener("click", function () {
      closeAllModals();
      window.UI.renderPortfolioModal(state, window.Market);
    });
    document.getElementById("btn-terminal").addEventListener("click", function () {
      closeAllModals();
      terminal.open();
    });
    document.getElementById("btn-quests").addEventListener("click", function () {
      closeAllModals();
      window.UI.renderQuests(QUEST_DEFS, state.unlockedQuests);
    });
    document.getElementById("btn-studio").addEventListener("click", function () {
      closeAllModals();
      document.getElementById("studio-modal").hidden = false;
      window.UI.drawStudioCharts(state.portfolio, window.Market);
    });
    document.getElementById("btn-sleep").addEventListener("click", function () {
      closeAllModals();
      document.getElementById("sleep-modal").hidden = false;
    });
    document.getElementById("btn-confirm-sleep").addEventListener("click", function () {
      advanceDay(false);
    });
  }

  function init() {
    terminal = window.UI.createTerminal(function () { return state; }, window.Market, function () {
      refreshDailyAdvice();
      evaluateQuests();
      window.UI.updateHUD(state, window.Market);
      saveGame();
    });

    wireControls();
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    // Check ?day=N debug parameter
    var params = new URLSearchParams(window.location.search);
    var debugDayParam = params.get("day");
    if (debugDayParam !== null) {
      var dNum = parseInt(debugDayParam, 10);
      if (isFinite(dNum) && dNum >= 1) {
        startWithState(createNewGameState(dNum));
        requestAnimationFrame(loop);
        return;
      }
    }

    var saved = loadSavedGame();
    var continueBtn = document.getElementById("btn-continue-game");
    if (saved) {
      continueBtn.hidden = false;
      continueBtn.addEventListener("click", function () {
        startWithState(saved);
      });
    }

    document.getElementById("btn-new-game").addEventListener("click", function () {
      startWithState(createNewGameState(1));
    });

    requestAnimationFrame(loop);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
