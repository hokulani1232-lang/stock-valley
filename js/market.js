(function (global) {
  "use strict";

  var data = null;
  var tickerMap = {};
  var cursor = 1; // Player on day k sees indices <= k - 1

  function ensureData() {
    if (!data) {
      data = global.MARKET_DATA;
      if (!data || !Array.isArray(data.dates) || !Array.isArray(data.tickers)) {
        throw new Error("MARKET_DATA가 로드되지 않았습니다.");
      }
      tickerMap = {};
      data.tickers.forEach(function (tk) {
        tickerMap[tk.t] = tk;
      });
    }
    return data;
  }

  function setCursor(k) {
    var d = ensureData();
    var idx = Math.floor(Number(k));
    if (!isFinite(idx) || idx < 1 || idx > d.dates.length) {
      throw new Error("유효하지 않은 시장 커서입니다: " + k);
    }
    cursor = idx;
  }

  function getCursor() {
    ensureData();
    return cursor;
  }

  function dateCount() {
    return ensureData().dates.length;
  }

  function dateAt(i) {
    var d = ensureData();
    return d.dates[i];
  }

  function tickers() {
    return ensureData().tickers;
  }

  function getTicker(t) {
    ensureData();
    return tickerMap[t] || null;
  }

  function sectors() {
    var list = [];
    ensureData().tickers.forEach(function (tk) {
      if (list.indexOf(tk.sector) === -1) list.push(tk.sector);
    });
    return list;
  }

  function assertVisible(i) {
    if (i < 0 || i >= cursor) {
      throw new Error("미래 데이터 접근 금지(Lookahead): index=" + i + ", cursor=" + cursor);
    }
  }

  function price(t, i) {
    ensureData();
    var idx = (i === undefined || i === null) ? (cursor - 1) : i;
    assertVisible(idx);
    var tk = tickerMap[t];
    if (!tk) return null;
    var val = tk.c[idx];
    return (val === undefined) ? null : val;
  }

  function benchmarkPrice(i) {
    var d = ensureData();
    var idx = (i === undefined || i === null) ? (cursor - 1) : i;
    assertVisible(idx);
    return d.benchmark.c[idx];
  }

  // Only for morning settlement / portfolio valuation
  function valuationPrice(t, k) {
    ensureData();
    var tk = tickerMap[t];
    if (!tk || k < 0 || k >= data.dates.length) return null;
    return tk.c[k];
  }

  function benchmarkValuationPrice(k) {
    var d = ensureData();
    if (k < 0 || k >= d.dates.length) return null;
    return d.benchmark.c[k];
  }

  function isTradeable(t, idx) {
    var i = (idx === undefined || idx === null) ? (cursor - 1) : idx;
    var p = price(t, i);
    return p !== null && isFinite(p) && p > 0;
  }

  function tradeableTickers() {
    return ensureData().tickers.filter(function (tk) {
      return isTradeable(tk.t, cursor - 1);
    });
  }

  function history(t, n) {
    ensureData();
    var tk = tickerMap[t];
    if (!tk) return [];
    var end = cursor - 1;
    assertVisible(end);
    var count = Math.max(1, n || 30);
    var start = Math.max(0, end - count + 1);
    var out = [];
    for (var i = start; i <= end; i++) {
      var v = tk.c[i];
      if (v !== null && v !== undefined && isFinite(v)) {
        out.push(v);
      }
    }
    return out;
  }

  function ret(t, lookback) {
    ensureData();
    var tk = tickerMap[t];
    if (!tk) return null;
    var end = cursor - 1;
    assertVisible(end);
    var pEnd = tk.c[end];
    if (pEnd === null || pEnd === undefined || pEnd <= 0) return null;

    var lb = Math.max(1, lookback || 1);
    var start = Math.max(0, end - lb);
    // Find first valid price >= start and < end
    var pStart = null;
    for (var i = start; i < end; i++) {
      if (tk.c[i] !== null && tk.c[i] !== undefined && tk.c[i] > 0) {
        pStart = tk.c[i];
        break;
      }
    }
    if (pStart === null) return null;
    return (pEnd - pStart) / pStart;
  }

  function vol(t, n) {
    var hist = history(t, (n || 20) + 1);
    if (hist.length < 3) return 0;
    var rets = [];
    for (var i = 1; i < hist.length; i++) {
      rets.push((hist[i] - hist[i - 1]) / hist[i - 1]);
    }
    var mean = rets.reduce(function (a, b) { return a + b; }, 0) / rets.length;
    var sq = rets.reduce(function (a, r) { return a + (r - mean) * (r - mean); }, 0) / rets.length;
    return Math.sqrt(sq);
  }

  function sectorReturns(n) {
    var sums = {};
    var counts = {};
    tradeableTickers().forEach(function (tk) {
      var r = ret(tk.t, n || 20);
      if (r !== null) {
        sums[tk.sector] = (sums[tk.sector] || 0) + r;
        counts[tk.sector] = (counts[tk.sector] || 0) + 1;
      }
    });
    var result = {};
    Object.keys(sums).forEach(function (sec) {
      result[sec] = sums[sec] / counts[sec];
    });
    return result;
  }

  function topMovers(evalIdx, count) {
    var d = ensureData();
    var c = count || 3;
    var list = [];
    if (evalIdx < 1 || evalIdx >= d.dates.length) return { gainers: [], losers: [] };

    d.tickers.forEach(function (tk) {
      var pNow = tk.c[evalIdx];
      var pPrev = tk.c[evalIdx - 1];
      if (pNow !== null && pPrev !== null && pPrev > 0) {
        list.push({
          t: tk.t,
          name: tk.name,
          sector: tk.sector,
          change: (pNow - pPrev) / pPrev,
          price: pNow
        });
      }
    });
    list.sort(function (a, b) { return b.change - a.change; });
    return {
      gainers: list.slice(0, c),
      losers: list.slice(-c).reverse()
    };
  }

  function equalWeightNasdaqReturn() {
    var d = ensureData();
    var lastIdx = d.dates.length - 1;
    var sum = 0;
    var cnt = 0;
    d.tickers.forEach(function (tk) {
      var first = null;
      for (var i = 0; i <= lastIdx; i++) {
        if (tk.c[i] !== null && tk.c[i] > 0) {
          first = tk.c[i];
          break;
        }
      }
      var last = tk.c[lastIdx];
      if (first && last) {
        sum += (last - first) / first;
        cnt++;
      }
    });
    return cnt > 0 ? sum / cnt : 0;
  }

  global.Market = {
    setCursor: setCursor,
    getCursor: getCursor,
    dateCount: dateCount,
    dateAt: dateAt,
    tickers: tickers,
    getTicker: getTicker,
    sectors: sectors,
    price: price,
    benchmarkPrice: benchmarkPrice,
    valuationPrice: valuationPrice,
    benchmarkValuationPrice: benchmarkValuationPrice,
    isTradeable: isTradeable,
    tradeableTickers: tradeableTickers,
    history: history,
    ret: ret,
    vol: vol,
    sectorReturns: sectorReturns,
    topMovers: topMovers,
    equalWeightNasdaqReturn: equalWeightNasdaqReturn
  };
})(typeof window !== "undefined" ? window : globalThis);
