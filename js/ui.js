(function (global) {
  "use strict";

  var WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

  function formatWeekday(dateStr) {
    var parts = dateStr.split("-");
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return WEEKDAYS[d.getDay()];
  }

  function formatMoney(v) {
    return "$" + Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatPct(r) {
    return (r >= 0 ? "+" : "") + (r * 100).toFixed(2) + "%";
  }

  function drawSparkline(canvas, series) {
    if (!canvas || !series || series.length < 1) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (series.length === 1) {
      ctx.fillStyle = "#2f9e66";
      ctx.fillRect(10, h / 2 - 1, w - 20, 2);
      return;
    }

    var min = Math.min.apply(null, series);
    var max = Math.max.apply(null, series);
    var span = max - min || 1;
    var pad = 8;
    var pos = series[series.length - 1] >= series[0];

    ctx.strokeStyle = pos ? "#2f9e66" : "#d9485f";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    series.forEach(function (v, idx) {
      var x = pad + (idx / (series.length - 1)) * (w - pad * 2);
      var y = h - pad - ((v - min) / span) * (h - pad * 2);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function drawStudioCharts(portfolio, Market) {
    // 1. Equity curve vs QQQ
    var eqCanvas = document.getElementById("studio-equity-canvas");
    if (eqCanvas) {
      var ctx = eqCanvas.getContext("2d");
      var w = eqCanvas.width;
      var h = eqCanvas.height;
      ctx.clearRect(0, 0, w, h);

      var eq = portfolio.equity;
      if (eq.length < 1) return;
      var vals = [];
      eq.forEach(function (pt) { vals.push(pt.total, pt.qqq); });
      var min = Math.min.apply(null, vals) * 0.98;
      var max = Math.max.apply(null, vals) * 1.02;
      var span = max - min || 1;
      var pad = 28;

      // Grid lines
      ctx.strokeStyle = "#eadbc0";
      ctx.lineWidth = 1;
      [0, 0.5, 1].forEach(function (t) {
        var y = pad + t * (h - pad * 2);
        ctx.beginPath();
        ctx.moveTo(pad, y);
        ctx.lineTo(w - 12, y);
        ctx.stroke();
      });

      function plotLine(key, color) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        eq.forEach(function (pt, idx) {
          var x = eq.length === 1 ? (w / 2) : (pad + (idx / (eq.length - 1)) * (w - pad - 16));
          var y = h - pad - ((pt[key] - min) / span) * (h - pad * 2);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }

      plotLine("qqq", "#2b8cbe");
      plotLine("total", "#d95d39");

      ctx.font = "bold 11px sans-serif";
      ctx.fillStyle = "#d95d39";
      ctx.fillText("● 내 포트폴리오", pad, 14);
      ctx.fillStyle = "#2b8cbe";
      ctx.fillText("● QQQ 벤치마크", pad + 115, 14);
    }

    // 2. Sector horizontal bars
    var secCanvas = document.getElementById("studio-sector-canvas");
    if (secCanvas) {
      var sctx = secCanvas.getContext("2d");
      var sw = secCanvas.width;
      var sh = secCanvas.height;
      sctx.clearRect(0, 0, sw, sh);

      var holdings = global.Portfolio.holdingsSummary(portfolio, function (t) { return Market.price(t); });
      var total = global.Portfolio.totalValue(portfolio, function (t) { return Market.price(t); }) || 1;
      var secWeights = { "현금": (portfolio.cash / total) * 100 };
      holdings.forEach(function (hd) {
        var tk = Market.getTicker(hd.ticker);
        var sec = tk ? tk.sector : "기타";
        secWeights[sec] = (secWeights[sec] || 0) + (hd.value / total) * 100;
      });

      var entries = Object.keys(secWeights).map(function (k) {
        return { label: k, val: secWeights[k] };
      }).sort(function (a, b) { return b.val - a.val; }).slice(0, 7);

      var palette = ["#7c5cff", "#2f9e66", "#2b8cbe", "#f4a236", "#d9485f", "#8b5a2b", "#94a3b8"];
      entries.forEach(function (e, i) {
        var y = 14 + i * 28;
        sctx.fillStyle = "#2f2419";
        sctx.font = "bold 11px sans-serif";
        sctx.fillText(e.label, 6, y + 12);

        sctx.fillStyle = "#efe3ca";
        sctx.fillRect(88, y + 2, sw - 146, 14);

        sctx.fillStyle = palette[i % palette.length];
        sctx.fillRect(88, y + 2, Math.max(2, (e.val / 100) * (sw - 146)), 14);

        sctx.fillStyle = "#6c5947";
        sctx.fillText(e.val.toFixed(1) + "%", sw - 50, y + 12);
      });
    }
  }

  function updateHUD(state, Market) {
    var k = state.day;
    var dateStr = Market.dateAt(k);
    var totalDays = Market.dateCount() - 1;
    var totalVal = global.Portfolio.totalValue(state.portfolio, function (t) { return Market.price(t); });
    var portRet = (totalVal - 1000) / 1000;
    var qqq0 = Market.benchmarkValuationPrice(0);
    var qqqPrev = Market.benchmarkPrice();
    var qqqRet = qqq0 > 0 ? (qqqPrev - qqq0) / qqq0 : 0;

    var hh = Math.floor(state.minutes / 60) % 24;
    var mm = Math.floor(state.minutes % 60);
    var timeStr = String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0");

    var coopSum = Object.keys(state.hearts).reduce(function (s, id) { return s + state.hearts[id]; }, 0);

    document.getElementById("hud-date").textContent = dateStr + " (" + formatWeekday(dateStr) + ")";
    document.getElementById("hud-day").textContent = "Day " + k + " / " + totalDays;
    document.getElementById("hud-time").textContent = timeStr;
    document.getElementById("hud-cash").textContent = formatMoney(state.portfolio.cash);
    document.getElementById("hud-equity").textContent = formatMoney(totalVal);
    document.getElementById("hud-return").textContent = formatPct(portRet) + " / QQQ " + formatPct(qqqRet);
    document.getElementById("hud-coop").textContent = coopSum + " ♥";
  }

  function renderDialog(npcDef, advice, hearts, callbacks) {
    var box = document.getElementById("dialog-box");
    var portrait = document.getElementById("dialog-portrait");
    global.Sprites.drawPortrait(portrait, npcDef.species);

    document.getElementById("dialog-name").textContent = npcDef.name;
    document.getElementById("dialog-tier").textContent = npcDef.tier;

    var hCount = hearts[npcDef.id] || 0;
    var hStr = "";
    for (var i = 0; i < 10; i++) hStr += (i < hCount ? "♥" : "♡");
    document.getElementById("dialog-hearts").textContent = hStr + " (" + hCount + "/10)";

    var linesEl = document.getElementById("dialog-lines");
    var html = '<p class="muted">' + npcDef.flavor[0] + '</p>';
    advice.lines.forEach(function (ln) {
      html += "<p>" + ln + "</p>";
    });
    if (hCount >= 3 && npcDef.flavor[3]) {
      html += '<div class="dialog-tip">💖 3♥ 친밀도 보너스: ' + npcDef.flavor[3] + '</div>';
    }
    if (hCount >= 6 && npcDef.flavor[6]) {
      html += '<div class="dialog-tip">🌟 6♥ ' + npcDef.flavor[6] + '</div>';
    }
    linesEl.innerHTML = html;

    var acceptBtn = document.getElementById("btn-accept-advice");
    if (advice.orders && advice.orders.length > 0) {
      acceptBtn.hidden = false;
      acceptBtn.onclick = function () { callbacks.onAccept(npcDef, advice); };
    } else {
      acceptBtn.hidden = true;
    }

    var watchBtn = document.getElementById("btn-watchlist");
    if (npcDef.id === "hamster" && advice.watch && advice.watch.length > 0) {
      watchBtn.hidden = false;
      watchBtn.onclick = function () { callbacks.onWatchlist(advice); };
    } else {
      watchBtn.hidden = true;
    }

    document.getElementById("btn-close-dialog").onclick = callbacks.onClose;
    box.hidden = false;
  }

  function hideDialog() {
    document.getElementById("dialog-box").hidden = true;
  }

  function renderWatchlist(advice, Market, onSelectTicker) {
    var modal = document.getElementById("watchlist-modal");
    document.getElementById("watchlist-sub").textContent = "전일 종가 기준 조건 통과 상위 " + advice.watch.length + "개 종목";
    var listEl = document.getElementById("watchlist-items");
    listEl.innerHTML = advice.watch.map(function (t) {
      var tk = Market.getTicker(t);
      var p = Market.price(t);
      var r20 = Market.ret(t, 20);
      return (
        '<div class="watch-row">' +
          '<div><strong>' + t + '</strong> · ' + (tk ? tk.name : "") + ' <span class="sector-chip">' + (tk ? tk.sector : "") + '</span></div>' +
          '<div>$' + p.toFixed(2) + ' · 20D <strong class="' + ((r20 || 0) >= 0 ? "pos-num" : "neg-num") + '">' + formatPct(r20 || 0) + '</strong> ' +
          '<button class="wood-btn watch-trade-btn" data-t="' + t + '" type="button">거래</button></div>' +
        '</div>'
      );
    }).join("");

    listEl.querySelectorAll(".watch-trade-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        modal.hidden = true;
        onSelectTicker(btn.getAttribute("data-t"));
      });
    });

    modal.hidden = false;
  }

  function renderPortfolioModal(state, Market) {
    var modal = document.getElementById("portfolio-modal");
    var totalVal = global.Portfolio.totalValue(state.portfolio, function (t) { return Market.price(t); });
    var holdings = global.Portfolio.holdingsSummary(state.portfolio, function (t) { return Market.price(t); });
    var ret = (totalVal - 1000) / 1000;

    document.getElementById("port-summary").innerHTML =
      '<div class="summary-card"><span>총 평가자산</span><strong>' + formatMoney(totalVal) + '</strong></div>' +
      '<div class="summary-card"><span>보유 현금</span><strong>' + formatMoney(state.portfolio.cash) + '</strong></div>' +
      '<div class="summary-card"><span>누적 수익률</span><strong class="' + (ret >= 0 ? "pos-num" : "neg-num") + '">' + formatPct(ret) + '</strong></div>' +
      '<div class="summary-card"><span>총 거래 횟수</span><strong>' + state.portfolio.trades.length + '건</strong></div>';

    var hBody = document.getElementById("port-holdings-tbody");
    if (holdings.length === 0) {
      hBody.innerHTML = '<tr><td colspan="6" style="text-align:center;">보유 종목이 없습니다. 거래소나 주민 조언으로 첫 투자를 시작해 보세요!</td></tr>';
    } else {
      hBody.innerHTML = holdings.map(function (h) {
        var cls = h.pnl >= 0 ? "pos-num" : "neg-num";
        return (
          '<tr>' +
            '<td><strong>' + h.ticker + '</strong></td>' +
            '<td>' + h.shares.toFixed(4) + '</td>' +
            '<td>' + formatMoney(h.avgCost) + '</td>' +
            '<td>' + (h.price !== null ? formatMoney(h.price) : "상장 전") + '</td>' +
            '<td>' + formatMoney(h.value) + '</td>' +
            '<td class="' + cls + '">' + formatMoney(h.pnl) + ' (' + formatPct(h.pnlPct) + ')</td>' +
          '</tr>'
        );
      }).join("");
    }

    var tBody = document.getElementById("port-trades-tbody");
    var recent = state.portfolio.trades.slice().reverse().slice(0, 20);
    if (recent.length === 0) {
      tBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">거래 내역이 없습니다.</td></tr>';
    } else {
      tBody.innerHTML = recent.map(function (tr) {
        var npc = tr.npcId ? global.Villagers.getById(tr.npcId).name : "직접 주문";
        return (
          '<tr>' +
            '<td>' + tr.date + '</td>' +
            '<td class="' + (tr.side === "BUY" ? "pos-num" : "neg-num") + '">' + (tr.side === "BUY" ? "매수" : "매도") + '</td>' +
            '<td><strong>' + tr.ticker + '</strong></td>' +
            '<td>' + tr.shares.toFixed(4) + '</td>' +
            '<td>' + formatMoney(tr.price) + '</td>' +
            '<td>' + formatMoney(tr.dollars) + '</td>' +
            '<td>' + npc + '</td>' +
          '</tr>'
        );
      }).join("");
    }

    modal.hidden = false;
  }

  function renderNewspaper(report) {
    var modal = document.getElementById("newspaper-modal");
    document.getElementById("news-title").textContent = report.date + " 아침 정산 (Day " + report.day + ")";

    var diffCls = report.dayDollarChange >= 0 ? "pos-num" : "neg-num";
    var qqqCls = report.qqqDayChange >= 0 ? "pos-num" : "neg-num";

    var holdingsHtml = report.holdings.length === 0
      ? "<p>보유 종목이 없어 현금($1,000 기준 변동 없음)을 유지했습니다.</p>"
      : report.holdings.map(function (h) {
        var cls = h.pnl >= 0 ? "pos-num" : "neg-num";
        return '<div><strong>' + h.ticker + '</strong> ' + h.shares.toFixed(4) + '주 · 평가 ' + formatMoney(h.value) + ' · 손익 <span class="' + cls + '">' + formatMoney(h.pnl) + ' (' + formatPct(h.pnlPct) + ')</span></div>';
      }).join("");

    var gainersHtml = report.movers.gainers.map(function (m) {
      return '<div>🚀 <strong>' + m.t + '</strong> <span class="pos-num">' + formatPct(m.change) + '</span> ($' + m.price.toFixed(2) + ')</div>';
    }).join("");
    var losersHtml = report.movers.losers.map(function (m) {
      return '<div>💧 <strong>' + m.t + '</strong> <span class="neg-num">' + formatPct(m.change) + '</span> ($' + m.price.toFixed(2) + ')</div>';
    }).join("");

    var heartHtml = report.heartEvents.length === 0
      ? "<p>어제 실행한 주민 제안이 없어 호감도 변동은 없습니다.</p>"
      : report.heartEvents.map(function (ev) {
        var deltaText = ev.delta > 0 ? "♥+1 상승!" : (ev.delta < 0 ? "♥-1 하락" : "유지");
        return '<div><strong>' + ev.name + '</strong> 추천 평균 ' + formatPct(ev.avgRet) + ' → <strong>' + deltaText + '</strong> (현재 ' + ev.newHearts + '♥)</div>';
      }).join("");

    document.getElementById("news-body").innerHTML =
      '<div class="news-section">' +
        '<h4>📊 간밤의 포트폴리오 정산</h4>' +
        '<div>총 자산: <strong>' + formatMoney(report.newTotal) + '</strong> ' +
        '(<span class="' + diffCls + '">' + (report.dayDollarChange >= 0 ? "+" : "") + formatMoney(report.dayDollarChange) + ' / ' + formatPct(report.dayPctChange) + '</span>) · ' +
        'QQQ 일간 변동: <strong class="' + qqqCls + '">' + formatPct(report.qqqDayChange) + '</strong></div>' +
      '</div>' +
      '<div class="news-section"><h4>🌾 보유 작물(종목) 현황</h4>' + holdingsHtml + '</div>' +
      '<div class="news-cols">' +
        '<div class="news-section"><h4>🔥 나스닥 100 상승 Top 3</h4>' + gainersHtml + '</div>' +
        '<div class="news-section"><h4>❄️ 나스닥 100 하락 Top 3</h4>' + losersHtml + '</div>' +
      '</div>' +
      '<div class="news-section"><h4>💖 어제 주민 조언 결과 &amp; 협동 지수</h4>' + heartHtml + '</div>';

    modal.hidden = false;
  }

  function renderQuests(quests, unlocked) {
    var modal = document.getElementById("quest-modal");
    document.getElementById("quest-list").innerHTML = quests.map(function (q) {
      var done = Boolean(unlocked[q.id]);
      return (
        '<div class="quest-item ' + (done ? "done" : "") + '">' +
          '<div><strong>' + (done ? "✅ " : "⬜ ") + q.title + '</strong><br><small>' + q.desc + '</small></div>' +
          '<span class="tier-badge">' + (done ? "해금: " + q.reward : "보상: " + q.reward) + '</span>' +
        '</div>'
      );
    }).join("");
    modal.hidden = false;
  }

  function renderEnding(summary, onNewGame) {
    var modal = document.getElementById("ending-modal");
    document.getElementById("ending-rank-title").textContent = summary.rank + " 랭크 · " + summary.title;
    document.getElementById("ending-stats").innerHTML =
      '<div class="summary-card"><span>최종 자산</span><strong>' + formatMoney(summary.finalValue) + '</strong></div>' +
      '<div class="summary-card"><span>내 누적 수익률</span><strong class="' + (summary.portReturn >= 0 ? "pos-num" : "neg-num") + '">' + formatPct(summary.portReturn) + '</strong></div>' +
      '<div class="summary-card"><span>QQQ 수익률</span><strong>' + formatPct(summary.qqqReturn) + '</strong></div>' +
      '<div class="summary-card"><span>나스닥100 동일가중</span><strong>' + formatPct(summary.eqWeightReturn) + '</strong></div>' +
      '<div class="summary-card"><span>총 거래 횟수</span><strong>' + summary.tradeCount + '건</strong></div>' +
      '<div class="summary-card"><span>최고 신뢰 주민</span><strong>' + summary.bestNpc + '</strong></div>';

    document.getElementById("btn-ending-newgame").onclick = function () {
      modal.hidden = true;
      onNewGame();
    };
    modal.hidden = false;
  }

  // Trading terminal controller
  function createTerminal(getState, Market, onTradeExecuted) {
    var modal = document.getElementById("terminal-modal");
    var searchEl = document.getElementById("term-search");
    var chipsEl = document.getElementById("term-sector-chips");
    var tbodyEl = document.getElementById("term-tbody");
    var amountEl = document.getElementById("ord-amount");
    var feedbackEl = document.getElementById("ord-feedback");
    var previewEl = document.getElementById("ord-preview");

    var activeSector = "전체";
    var sortKey = "t";
    var sortAsc = true;
    var selectedTicker = "NVDA";
    var orderSide = "BUY";

    function currentUnit() {
      var checked = modal.querySelector('input[name="ord-unit"]:checked');
      return checked ? checked.value : "dollars";
    }

    function renderChips() {
      var secs = ["전체"].concat(Market.sectors());
      chipsEl.innerHTML = secs.map(function (s) {
        return '<button type="button" class="sector-chip ' + (s === activeSector ? "active" : "") + '" data-sec="' + s + '">' + s + '</button>';
      }).join("");
      chipsEl.querySelectorAll(".sector-chip").forEach(function (btn) {
        btn.addEventListener("click", function () {
          activeSector = btn.getAttribute("data-sec");
          renderChips();
          renderTable();
        });
      });
    }

    function renderTable() {
      var q = (searchEl.value || "").trim().toLowerCase();
      var rows = Market.tickers().map(function (tk) {
        var p = Market.price(tk.t);
        return {
          t: tk.t,
          name: tk.name,
          sector: tk.sector,
          price: p,
          r1: Market.ret(tk.t, 1),
          r5: Market.ret(tk.t, 5),
          r20: Market.ret(tk.t, 20)
        };
      }).filter(function (row) {
        if (activeSector !== "전체" && row.sector !== activeSector) return false;
        if (q && row.t.toLowerCase().indexOf(q) === -1 && row.name.toLowerCase().indexOf(q) === -1) return false;
        return true;
      });

      rows.sort(function (a, b) {
        var av = a[sortKey];
        var bv = b[sortKey];
        if (av === null || av === undefined) av = -999999;
        if (bv === null || bv === undefined) bv = -999999;
        if (typeof av === "string") return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        return sortAsc ? (av - bv) : (bv - av);
      });

      tbodyEl.innerHTML = rows.map(function (row) {
        var cls = row.t === selectedTicker ? "selected" : "";
        var pStr = row.price === null ? '<span class="muted">상장 전</span>' : ("$" + row.price.toFixed(row.price < 10 ? 4 : 2));
        function fmt(v) {
          if (v === null) return "-";
          return '<span class="' + (v >= 0 ? "pos-num" : "neg-num") + '">' + formatPct(v) + '</span>';
        }
        return (
          '<tr class="' + cls + '" data-t="' + row.t + '">' +
            '<td><strong>' + row.t + '</strong><br><small class="muted">' + row.name + '</small></td>' +
            '<td>' + row.sector + '</td>' +
            '<td>' + pStr + '</td>' +
            '<td>' + fmt(row.r1) + '</td>' +
            '<td>' + fmt(row.r5) + '</td>' +
            '<td>' + fmt(row.r20) + '</td>' +
          '</tr>'
        );
      }).join("");

      tbodyEl.querySelectorAll("tr").forEach(function (tr) {
        tr.addEventListener("click", function () {
          selectTicker(tr.getAttribute("data-t"));
        });
      });
    }

    function selectTicker(t) {
      selectedTicker = t;
      renderTable();
      renderOrderPane();
    }

    function renderOrderPane() {
      var tk = Market.getTicker(selectedTicker);
      if (!tk) return;
      var p = Market.price(tk.t);
      var state = getState();
      var pos = state.portfolio.positions[tk.t];

      document.getElementById("ord-ticker-title").textContent = tk.t + " · " + tk.name;
      document.getElementById("ord-ticker-sub").textContent =
        tk.sector + " · 전일 종가: " + (p !== null ? ("$" + p.toFixed(p < 10 ? 4 : 2)) : "상장 전 (거래 불가)");

      drawSparkline(document.getElementById("term-sparkline"), Market.history(tk.t, 45));

      if (pos && pos.shares > 0) {
        var val = p !== null ? pos.shares * p : pos.cost;
        document.getElementById("ord-position-info").textContent =
          "보유 중: " + pos.shares.toFixed(4) + "주 (평가 " + formatMoney(val) + " · 평단 $" + (pos.cost / pos.shares).toFixed(2) + ")";
      } else {
        document.getElementById("ord-position-info").textContent = "보유: 없음 · 가용 현금: " + formatMoney(state.portfolio.cash);
      }

      var unit = currentUnit();
      amountEl.step = unit === "shares" ? "0.0001" : "0.01";
      amountEl.placeholder = unit === "shares" ? "주식 수 (예: 0.2500)" : "금액 $ (예: 12.34)";
      updatePreview();
    }

    function updatePreview() {
      var p = Market.price(selectedTicker);
      if (p === null) {
        previewEl.textContent = "상장 전 종목이므로 현재 거래할 수 없습니다.";
        return;
      }
      var raw = Number(amountEl.value);
      if (!raw || raw <= 0) {
        previewEl.textContent = "금액 또는 수량을 입력하면 예상 체결 내역이 표시됩니다.";
        return;
      }
      var unit = currentUnit();
      var dollars = unit === "dollars" ? raw : raw * p;
      var shares = unit === "shares" ? raw : raw / p;
      previewEl.textContent =
        (orderSide === "BUY" ? "매수 예상: " : "매도 예상: ") +
        shares.toFixed(4) + "주 × $" + p.toFixed(p < 10 ? 4 : 2) + " = " + formatMoney(dollars);
    }

    // Wire events once
    searchEl.addEventListener("input", renderTable);
    modal.querySelectorAll("th[data-sort]").forEach(function (th) {
      th.addEventListener("click", function () {
        var key = th.getAttribute("data-sort");
        if (sortKey === key) sortAsc = !sortAsc;
        else { sortKey = key; sortAsc = true; }
        renderTable();
      });
    });

    var buyBtn = document.getElementById("ord-side-buy");
    var sellBtn = document.getElementById("ord-side-sell");
    buyBtn.addEventListener("click", function () {
      orderSide = "BUY";
      buyBtn.classList.add("active");
      sellBtn.classList.remove("active");
      updatePreview();
    });
    sellBtn.addEventListener("click", function () {
      orderSide = "SELL";
      sellBtn.classList.add("active");
      buyBtn.classList.remove("active");
      updatePreview();
    });

    modal.querySelectorAll('input[name="ord-unit"]').forEach(function (rad) {
      rad.addEventListener("change", renderOrderPane);
    });
    amountEl.addEventListener("input", updatePreview);

    modal.querySelectorAll(".pct-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var pct = Number(btn.getAttribute("data-pct"));
        var state = getState();
        var p = Market.price(selectedTicker);
        if (!p) return;
        var unit = currentUnit();
        if (orderSide === "BUY") {
          var dollars = Math.floor(state.portfolio.cash * pct * 100) / 100;
          amountEl.value = unit === "dollars" ? dollars.toFixed(2) : (dollars / p).toFixed(4);
        } else {
          var pos = state.portfolio.positions[selectedTicker];
          if (!pos) return;
          var sh = pos.shares * pct;
          amountEl.value = unit === "shares" ? sh.toFixed(4) : (sh * p).toFixed(2);
        }
        updatePreview();
      });
    });

    document.getElementById("btn-submit-order").addEventListener("click", function () {
      var p = Market.price(selectedTicker);
      if (p === null) {
        showFeedback({ ok: false, msg: "상장 전 종목은 거래할 수 없습니다." });
        return;
      }
      var val = Number(amountEl.value);
      var unit = currentUnit();
      var spec = unit === "shares" ? { shares: val } : { dollars: val };
      var state = getState();
      var meta = { day: state.day, date: Market.dateAt(state.day), npcId: null };
      var res = (orderSide === "BUY")
        ? global.Portfolio.buy(state.portfolio, selectedTicker, spec, p, meta)
        : global.Portfolio.sell(state.portfolio, selectedTicker, spec, p, meta);

      showFeedback(res);
      if (res.ok) {
        amountEl.value = "";
        renderOrderPane();
        onTradeExecuted();
      }
    });

    function showFeedback(res) {
      feedbackEl.hidden = false;
      feedbackEl.className = "order-feedback " + (res.ok ? "ok" : "err");
      feedbackEl.textContent = res.msg;
    }

    return {
      open: function (ticker) {
        if (ticker) selectedTicker = ticker;
        else if (!Market.isTradeable(selectedTicker)) {
          var first = Market.tradeableTickers()[0];
          if (first) selectedTicker = first.t;
        }
        feedbackEl.hidden = true;
        renderChips();
        renderTable();
        renderOrderPane();
        modal.hidden = false;
      }
    };
  }

  global.UI = {
    updateHUD: updateHUD,
    renderDialog: renderDialog,
    hideDialog: hideDialog,
    renderWatchlist: renderWatchlist,
    renderPortfolioModal: renderPortfolioModal,
    renderNewspaper: renderNewspaper,
    renderQuests: renderQuests,
    renderEnding: renderEnding,
    drawStudioCharts: drawStudioCharts,
    createTerminal: createTerminal
  };
})(typeof window !== "undefined" ? window : globalThis);
