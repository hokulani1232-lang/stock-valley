(function (global) {
  "use strict";

  var DUST = 1e-6;
  var MIN_ORDER_DOLLARS = 1;

  function create(initialCash) {
    var startCash = (initialCash === undefined) ? 1000 : Number(initialCash);
    return {
      cash: startCash,
      positions: {},
      trades: [],
      equity: []
    };
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function buy(state, ticker, spec, price, meta) {
    if (!price || !isFinite(price) || price <= 0) {
      return { ok: false, msg: "유효한 거래 가격이 없습니다." };
    }
    if (!spec || (spec.dollars === undefined && spec.shares === undefined)) {
      return { ok: false, msg: "주문 수량 또는 금액을 입력하세요." };
    }

    var dollars = 0;
    var shares = 0;
    if (spec.dollars !== undefined) {
      dollars = Number(spec.dollars);
      shares = dollars / price;
    } else {
      shares = Number(spec.shares);
      dollars = shares * price;
    }

    if (!isFinite(dollars) || !isFinite(shares) || dollars <= 0 || shares <= 0) {
      return { ok: false, msg: "0보다 큰 값을 입력하세요." };
    }

    if (dollars < MIN_ORDER_DOLLARS - 1e-6) {
      return { ok: false, msg: "최소 주문 금액은 $1.00입니다." };
    }

    if (dollars > state.cash + 1e-6) {
      return { ok: false, msg: "현금이 부족합니다. (보유 현금: $" + state.cash.toFixed(2) + ")" };
    }

    if (dollars > state.cash) {
      dollars = state.cash;
      shares = dollars / price;
    }

    state.cash = Math.max(0, state.cash - dollars);
    if (!state.positions[ticker]) {
      state.positions[ticker] = { shares: 0, cost: 0 };
    }
    state.positions[ticker].shares += shares;
    state.positions[ticker].cost += dollars;

    state.trades.push({
      day: meta && meta.day ? meta.day : 0,
      date: meta && meta.date ? meta.date : "",
      side: "BUY",
      ticker: ticker,
      shares: shares,
      price: price,
      dollars: dollars,
      npcId: meta && meta.npcId ? meta.npcId : null
    });

    return {
      ok: true,
      ticker: ticker,
      side: "BUY",
      shares: shares,
      dollars: dollars,
      msg: ticker + " " + shares.toFixed(4) + "주 매수 완료 ($" + dollars.toFixed(2) + ")"
    };
  }

  function sell(state, ticker, spec, price, meta) {
    if (!price || !isFinite(price) || price <= 0) {
      return { ok: false, msg: "유효한 거래 가격이 없습니다." };
    }
    var pos = state.positions[ticker];
    if (!pos || pos.shares <= DUST) {
      return { ok: false, msg: ticker + " 보유 수량이 없습니다." };
    }

    var sellShares = 0;
    var dollars = 0;
    var isAll = Boolean(spec && spec.all);

    if (isAll) {
      sellShares = pos.shares;
      dollars = sellShares * price;
    } else if (spec && spec.shares !== undefined) {
      sellShares = Number(spec.shares);
      dollars = sellShares * price;
    } else if (spec && spec.dollars !== undefined) {
      dollars = Number(spec.dollars);
      sellShares = dollars / price;
    } else {
      return { ok: false, msg: "매도 수량 또는 금액을 입력하세요." };
    }

    if (!isFinite(sellShares) || !isFinite(dollars) || sellShares <= 0 || dollars <= 0) {
      return { ok: false, msg: "0보다 큰 값을 입력하세요." };
    }

    if (!isAll && dollars < MIN_ORDER_DOLLARS - 1e-6) {
      return { ok: false, msg: "부분 매도의 최소 주문 금액은 $1.00입니다." };
    }

    if (sellShares > pos.shares + 1e-6) {
      return { ok: false, msg: "보유 수량이 부족합니다. (보유: " + pos.shares.toFixed(4) + "주)" };
    }

    if (sellShares >= pos.shares - DUST) {
      sellShares = pos.shares;
      dollars = sellShares * price;
    }

    var ratio = Math.min(1, sellShares / pos.shares);
    pos.cost = Math.max(0, pos.cost * (1 - ratio));
    pos.shares -= sellShares;
    state.cash += dollars;

    if (pos.shares < DUST) {
      delete state.positions[ticker];
    }

    state.trades.push({
      day: meta && meta.day ? meta.day : 0,
      date: meta && meta.date ? meta.date : "",
      side: "SELL",
      ticker: ticker,
      shares: sellShares,
      price: price,
      dollars: dollars,
      npcId: meta && meta.npcId ? meta.npcId : null
    });

    return {
      ok: true,
      ticker: ticker,
      side: "SELL",
      shares: sellShares,
      dollars: dollars,
      msg: ticker + " " + sellShares.toFixed(4) + "주 매도 완료 ($" + dollars.toFixed(2) + ")"
    };
  }

  function totalValue(state, priceFn) {
    var total = state.cash;
    Object.keys(state.positions).forEach(function (t) {
      var pos = state.positions[t];
      var p = priceFn(t);
      if (p !== null && p !== undefined && isFinite(p)) {
        total += pos.shares * p;
      } else if (pos.shares > 0) {
        total += pos.cost;
      }
    });
    return total;
  }

  function holdingsSummary(state, priceFn) {
    return Object.keys(state.positions).map(function (t) {
      var pos = state.positions[t];
      var p = priceFn(t);
      var avgCost = pos.shares > 0 ? pos.cost / pos.shares : 0;
      var value = (p !== null && p !== undefined && isFinite(p)) ? pos.shares * p : pos.cost;
      var pnl = value - pos.cost;
      var pnlPct = pos.cost > 0 ? (pnl / pos.cost) : 0;
      return {
        ticker: t,
        shares: pos.shares,
        cost: pos.cost,
        avgCost: avgCost,
        price: p,
        value: value,
        pnl: pnl,
        pnlPct: pnlPct
      };
    }).sort(function (a, b) { return b.value - a.value; });
  }

  global.Portfolio = {
    DUST: DUST,
    create: create,
    cloneState: cloneState,
    buy: buy,
    sell: sell,
    totalValue: totalValue,
    holdingsSummary: holdingsSummary
  };
})(typeof window !== "undefined" ? window : globalThis);
