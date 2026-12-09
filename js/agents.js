(function (global) {
  "use strict";

  function mean(arr) {
    if (!arr || arr.length === 0) return 0;
    return arr.reduce(function (a, b) { return a + b; }, 0) / arr.length;
  }

  function zScoreMap(valuesByTicker) {
    var keys = Object.keys(valuesByTicker);
    var vals = keys.map(function (k) { return valuesByTicker[k]; });
    var m = mean(vals);
    var sq = vals.reduce(function (acc, v) { return acc + (v - m) * (v - m); }, 0) / Math.max(1, vals.length);
    var std = Math.sqrt(sq) || 1;
    var out = {};
    keys.forEach(function (k) {
      out[k] = (valuesByTicker[k] - m) / std;
    });
    return out;
  }

  function formatPct(r) {
    if (r === null || r === undefined || !isFinite(r)) return "N/A";
    return (r >= 0 ? "+" : "") + (r * 100).toFixed(2) + "%";
  }

  var DEFS = [
    {
      id: "owl",
      name: "부엉이 박사",
      species: "owl",
      tier: "Pro (pro)",
      role: "수석 전략가 · 리밸런싱",
      home: { tx: 23, ty: 12 },
      bounds: { minX: 20, maxX: 27, minY: 10, maxY: 15 },
      flavor: {
        0: "부엉~ 지혜로운 분산 투자가 장기 수익의 지름길이지.",
        3: "여러 지표를 결합하면 단기 소음에 흔들리지 않는다네.",
        6: "꿀팁: 승률이 같아도 변동성이 낮은 종목을 담으면 복리 효과가 커진다네!"
      },
      advise: function (ctx) {
        var M = ctx.Market;
        var P = ctx.portfolio;
        var cursor = M.getCursor();
        var tradeable = M.tradeableTickers();
        var totalVal = global.Portfolio.totalValue(P, function (t) { return M.price(t); });

        if (cursor <= 1) {
          var top5 = tradeable.slice().sort(function (a, b) {
            return M.price(b.t) - M.price(a.t);
          }).slice(0, 5);
          var perEach = Math.min(totalVal * 0.20, (totalVal * 0.95) / Math.max(1, top5.length));
          var initOrders = [];
          var avail = P.cash;
          top5.forEach(function (tk) {
            var target = perEach;
            var cur = P.positions[tk.t] ? P.positions[tk.t].shares * M.price(tk.t) : 0;
            var diff = target - cur;
            if (diff >= 2 && avail >= 1) {
              var amt = Math.min(diff, avail);
              if (amt >= 1) {
                initOrders.push({ side: "BUY", t: tk.t, dollars: Number(amt.toFixed(2)) });
                avail -= amt;
              }
            }
          });
          return {
            lines: [
              "데이터가 아직 부족해요! 첫 거래일이라 과거 수익률 집계가 어렵군요.",
              "우선 대표 대형주 5종목(" + top5.map(function (x) { return x.t; }).join(", ") + ")에 최대 20%씩 균등 분산(현금 5% 유보)하는 스타터 구성을 제안할게요."
            ],
            orders: initOrders,
            watch: top5.map(function (x) { return x.t; })
          };
        }

        var r20Map = {};
        var r60Map = {};
        var volMap = {};
        var secRet = M.sectorReturns(20);
        var secMap = {};

        tradeable.forEach(function (tk) {
          var r20 = M.ret(tk.t, 20);
          var r60 = M.ret(tk.t, 60);
          var v20 = M.vol(tk.t, 20);
          r20Map[tk.t] = (r20 !== null) ? r20 : 0;
          r60Map[tk.t] = (r60 !== null) ? r60 : r20Map[tk.t];
          volMap[tk.t] = v20;
          secMap[tk.t] = secRet[tk.sector] || 0;
        });

        var z20 = zScoreMap(r20Map);
        var z60 = zScoreMap(r60Map);
        var zVol = zScoreMap(volMap);
        var zSec = zScoreMap(secMap);

        var scored = tradeable.map(function (tk) {
          var score = 0.4 * z20[tk.t] + 0.2 * z60[tk.t] - 0.3 * zVol[tk.t] + 0.1 * zSec[tk.t];
          return { t: tk.t, sector: tk.sector, score: score, r20: r20Map[tk.t], vol: volMap[tk.t] };
        }).sort(function (a, b) { return b.score - a.score; });

        var targetTop = scored.slice(0, 8);
        var targetWeight = Math.min(0.20, 0.95 / Math.max(1, targetTop.length));
        var targetMap = {};
        targetTop.forEach(function (x) { targetMap[x.t] = totalVal * targetWeight; });

        var sells = [];
        var buys = [];
        var simCash = P.cash;

        // Trim/sell positions not in top 8 or overweight
        Object.keys(P.positions).forEach(function (t) {
          if (!M.isTradeable(t)) return;
          var curVal = P.positions[t].shares * M.price(t);
          var goal = targetMap[t] || 0;
          var diff = curVal - goal;
          if (diff >= 2) {
            if (goal === 0) {
              sells.push({ side: "SELL", t: t, all: true });
              simCash += curVal;
            } else {
              sells.push({ side: "SELL", t: t, dollars: Number(diff.toFixed(2)) });
              simCash += diff;
            }
          }
        });

        // Buy underweight top 8
        targetTop.forEach(function (item) {
          var curVal = P.positions[item.t] ? P.positions[item.t].shares * M.price(item.t) : 0;
          var diff = targetMap[item.t] - curVal;
          if (diff >= 2 && simCash >= 1) {
            var amt = Math.min(diff, simCash);
            if (amt >= 1) {
              buys.push({ side: "BUY", t: item.t, dollars: Number(amt.toFixed(2)) });
              simCash -= amt;
            }
          }
        });

        var orders = sells.concat(buys);
        var lines = [
          "과거 20일·60일 모멘텀, 변동성 페널티, 섹터 강도를 종합해 상위 8종목(종목당 최대 20%, 현금 5%) 포트폴리오를 설계했어요.",
          "핵심 추천: " + targetTop.slice(0, 4).map(function (x) { return x.t + "(" + formatPct(x.r20) + ")"; }).join(", ") +
            (orders.length > 0 ? " · 리밸런싱 주문 " + orders.length + "건 제안!" : " · 현재 비중이 목표치와 잘 맞습니다.")
        ];
        if ((ctx.hearts.owl || 0) >= 3) {
          lines.push("♥3 상세 분석: 1위 " + targetTop[0].t + "의 20일 일간 변동성은 " + (targetTop[0].vol * 100).toFixed(2) + "% 수준입니다.");
        }
        return {
          lines: lines,
          orders: orders,
          watch: targetTop.map(function (x) { return x.t; })
        };
      }
    },
    {
      id: "fox",
      name: "번개 여우",
      species: "fox",
      tier: "Flash (flash)",
      role: "단기 모멘텀 정찰병",
      home: { tx: 31, ty: 8 },
      bounds: { minX: 28, maxX: 35, minY: 6, maxY: 11 },
      flavor: {
        0: "쉭쉭! 지금 시장에서 제일 빠르게 달리는 종목들을 찾아올게!",
        3: "5일 단기 탄력과 20일 중기 추세가 함께 꺾이지 않는 녀석들이 진짜야.",
        6: "꿀팁: 단기 급등주도 20일 추세가 양수(+)일 때 진입해야 승률이 올라가!"
      },
      advise: function (ctx) {
        var M = ctx.Market;
        var P = ctx.portfolio;
        var cursor = M.getCursor();
        var tradeable = M.tradeableTickers();

        if (cursor <= 1) {
          var quick = tradeable.slice(0, 3);
          return {
            lines: [
              "데이터가 아직 부족해요! 첫날이라 5일·20일 모멘텀 계산은 내일부터 본격 작동해!",
              "오늘은 워밍업으로 거래소에서 시장 분위기를 살펴보거나 내일 첫 신호를 기다려보자!"
            ],
            orders: [],
            watch: quick.map(function (x) { return x.t; })
          };
        }

        var candidates = tradeable.map(function (tk) {
          var r5 = M.ret(tk.t, 5);
          var r20 = M.ret(tk.t, 20);
          return { t: tk.t, sector: tk.sector, r5: r5 || 0, r20: r20 || 0 };
        }).filter(function (x) {
          return x.r20 > 0;
        }).sort(function (a, b) {
          return b.r5 - a.r5;
        });

        if (candidates.length === 0) {
          candidates = tradeable.map(function (tk) {
            return { t: tk.t, sector: tk.sector, r5: M.ret(tk.t, 5) || 0, r20: M.ret(tk.t, 20) || 0 };
          }).sort(function (a, b) { return b.r5 - a.r5; });
        }

        var top3 = candidates.slice(0, 3);
        var budget = P.cash * 0.30;
        var orders = [];
        if (budget >= top3.length && top3.length > 0) {
          var perOrder = Number((budget / top3.length).toFixed(2));
          if (perOrder >= 1) {
            top3.forEach(function (x) {
              orders.push({ side: "BUY", t: x.t, dollars: perOrder });
            });
          }
        }

        var lines = [
          "20일 추세가 살아있는 종목 중 최근 5일 탄력 Top 3를 뽑았어: " +
            top3.map(function (x) { return x.t + " (" + formatPct(x.r5) + ")"; }).join(", ") + "!",
          orders.length > 0
            ? "여유 현금의 30%($" + budget.toFixed(2) + ")를 3등분해서 빠르게 탑승해 볼래?"
            : "현재 가용 현금이 적어 매수 주문은 보류할게. 관심종목으로만 체크해!"
        ];
        if ((ctx.hearts.fox || 0) >= 3 && top3[0]) {
          lines.push("♥3 상세 스캔: " + top3[0].t + "은(는) 20일 누적 수익률도 " + formatPct(top3[0].r20) + "로 강세야!");
        }
        return {
          lines: lines,
          orders: orders,
          watch: top3.map(function (x) { return x.t; })
        };
      }
    },
    {
      id: "hamster",
      name: "콩이 햄스터",
      species: "hamster",
      tier: "Flash Lite (flash_lite)",
      role: "전 종목 초고속 스크리너",
      home: { tx: 16, ty: 8 },
      bounds: { minX: 14, maxX: 19, minY: 6, maxY: 11 },
      flavor: {
        0: "찍찍! 나스닥 100 전체 종목을 볼에 담아 순식간에 걸러냈어!",
        3: "50일 이동평균선 위에서 노는 종목들이 에너지가 튼튼하더라구.",
        6: "꿀팁: 거래 가능한 100개 종목을 먼저 거른 뒤 다른 친구들에게 넘기면 효율이 최고야!"
      },
      advise: function (ctx) {
        var M = ctx.Market;
        var cursor = M.getCursor();
        var tradeable = M.tradeableTickers();

        if (cursor <= 1) {
          var starter = tradeable.slice(0, 10).map(function (x) { return x.t; });
          return {
            lines: [
              "데이터가 아직 부족해요! 첫날이라 50일 평균선이 아직 1일치뿐이에요.",
              "대신 오늘 거래 가능한 " + tradeable.length + "개 종목을 꼼꼼히 확인했으니 [관심종목 보기]를 눌러보세요!"
            ],
            orders: [],
            watch: starter
          };
        }

        var passed = [];
        tradeable.forEach(function (tk) {
          var hist = M.history(tk.t, 50);
          var pNow = M.price(tk.t);
          var sma = mean(hist);
          var r20 = M.ret(tk.t, 20);
          if (pNow > sma && r20 !== null && r20 > 0) {
            passed.push({ t: tk.t, name: tk.name, sector: tk.sector, r20: r20, price: pNow, sma: sma });
          }
        });

        passed.sort(function (a, b) { return b.r20 - a.r20; });
        var top10 = passed.slice(0, 10);
        var lines = [
          "전체 " + tradeable.length + "개 종목 중 [현재가 > 50일(가용) 평균선 & 20일 상승] 조건을 " + passed.length + "개 종목이 통과했어요!",
          top10.length > 0
            ? "상위 관심종목: " + top10.slice(0, 5).map(function (x) { return x.t + "(" + formatPct(x.r20) + ")"; }).join(", ")
            : "오늘은 조건을 통과한 종목이 적어 현금 비중을 지키는 편이 좋겠어요."
        ];
        if ((ctx.hearts.hamster || 0) >= 3 && top10[0]) {
          lines.push("♥3 추가 메모: 1위 " + top10[0].t + "는 이동평균선($" + top10[0].sma.toFixed(2) + ") 대비 견조한 흐름이에요.");
        }
        return {
          lines: lines,
          orders: [],
          watch: top10.map(function (x) { return x.t; })
        };
      }
    },
    {
      id: "bear",
      name: "곰돌 리스크",
      species: "bear",
      tier: "Careful Reviewer (Claude-style)",
      role: "리스크·손절·비중 감시관",
      home: { tx: 12, ty: 16 },
      bounds: { minX: 10, maxX: 16, minY: 14, maxY: 19 },
      flavor: {
        0: "흐음… 수익도 좋지만 한 종목에 몰빵하면 큰일 납니다.",
        3: "손실이 -12%를 넘어가면 감정 대신 규칙으로 정리하는 용기가 필요해요.",
        6: "꿀팁: 단일 종목 비중 20~25% 상한만 지켜도 큰 폭락장에서 살아남을 수 있어요!"
      },
      advise: function (ctx) {
        var M = ctx.Market;
        var P = ctx.portfolio;
        var totalVal = global.Portfolio.totalValue(P, function (t) { return M.price(t); });
        var holdings = global.Portfolio.holdingsSummary(P, function (t) { return M.price(t); });

        if (holdings.length === 0) {
          return {
            lines: [
              "아직 보유 중인 주식이 없네요! 첫 매수를 시작할 때 최소 3~5개 종목으로 분산 투자하는 걸 잊지 마세요.",
              "한 종목에 자산의 25% 넘게 집중하지 않는 것이 곰돌이의 철칙입니다."
            ],
            orders: [],
            watch: []
          };
        }

        var orders = [];
        var maxWeight = 0;
        var maxTicker = "";
        var weightedVol = 0;
        var warnings = [];

        holdings.forEach(function (h) {
          var w = totalVal > 0 ? (h.value / totalVal) : 0;
          if (w > maxWeight) {
            maxWeight = w;
            maxTicker = h.ticker;
          }
          var v20 = M.getCursor() > 1 ? M.vol(h.ticker, 20) : 0;
          weightedVol += w * v20;

          if (!M.isTradeable(h.ticker)) return;

          if (h.pnlPct <= -0.12) {
            orders.push({ side: "SELL", t: h.ticker, all: true });
            warnings.push(h.ticker + " 손실 " + formatPct(h.pnlPct) + " (손절 권고)");
          } else if (w > 0.25) {
            var trimDollars = h.value - totalVal * 0.20;
            if (trimDollars >= 1) {
              orders.push({ side: "SELL", t: h.ticker, dollars: Number(trimDollars.toFixed(2)) });
              warnings.push(h.ticker + " 비중 " + (w * 100).toFixed(1) + "% (20%로 축소 권고)");
            }
          }
        });

        var lines = [
          "포트폴리오 점검: 최대 비중 종목은 " + maxTicker + "(" + (maxWeight * 100).toFixed(1) + "%), 가중 20일 일간 변동성은 " + (weightedVol * 100).toFixed(2) + "%입니다.",
          warnings.length > 0
            ? "⚠️ 주의 경보: " + warnings.join(" / ") + ". [제안 실행]으로 리스크를 조절할 수 있어요."
            : "모든 보유 종목이 비중 25% 이하 및 손절선(-12%) 이내에서 안전하게 관리되고 있어요!"
        ];
        if ((ctx.hearts.bear || 0) >= 3) {
          lines.push("♥3 리스크 노트: 현재 현금 완충 비중은 " + ((P.cash / Math.max(1, totalVal)) * 100).toFixed(1) + "%입니다.");
        }
        return {
          lines: lines,
          orders: orders,
          watch: []
        };
      }
    },
    {
      id: "penguin",
      name: "탐험 펭귄",
      species: "penguin",
      tier: "Browser (browser)",
      role: "섹터·시장폭 리서처",
      home: { tx: 25, ty: 22 },
      bounds: { minX: 22, maxX: 28, minY: 19, maxY: 25 },
      flavor: {
        0: "뒤뚱뒤뚱~ 나스닥 100의 어느 섹터에 훈풍이 부는지 샅샅이 조사하고 왔어!",
        3: "개별 종목보다 섹터 전체의 시장폭(Breadth)을 보면 큰 흐름이 보여.",
        6: "꿀팁: 주도 섹터의 상위 2개 대장주만 담아도 섹터 랠리의 대부분을 따라갈 수 있어!"
      },
      advise: function (ctx) {
        var M = ctx.Market;
        var P = ctx.portfolio;
        var cursor = M.getCursor();
        var tradeable = M.tradeableTickers();

        if (cursor <= 1) {
          var firstTwo = tradeable.slice(0, 2);
          return {
            lines: [
              "데이터가 아직 부족해요! 첫날이라 섹터별 20일 누적 수익률은 내일부터 집계돼요.",
              "오늘 거래소에서는 총 " + M.sectors().length + "개 섹터, " + tradeable.length + "개 기업이 거래를 기다리고 있어요!"
            ],
            orders: [],
            watch: firstTwo.map(function (x) { return x.t; })
          };
        }

        var secRet = M.sectorReturns(20);
        var rankedSec = Object.keys(secRet).map(function (s) {
          return { sector: s, ret: secRet[s] };
        }).sort(function (a, b) { return b.ret - a.ret; });

        var bestSec = rankedSec[0] ? rankedSec[0].sector : "기술";
        var pos5 = 0;
        var valid5 = 0;
        tradeable.forEach(function (tk) {
          var r5 = M.ret(tk.t, 5);
          if (r5 !== null) {
            valid5++;
            if (r5 > 0) pos5++;
          }
        });
        var breadth = valid5 > 0 ? (pos5 / valid5) : 0;

        var bestNames = tradeable.filter(function (tk) { return tk.sector === bestSec; }).map(function (tk) {
          return { t: tk.t, r20: M.ret(tk.t, 20) || 0 };
        }).sort(function (a, b) { return b.r20 - a.r20; }).slice(0, 2);

        var budget = P.cash * 0.15;
        var orders = [];
        if (budget >= bestNames.length && bestNames.length > 0) {
          var amt = Number((budget / bestNames.length).toFixed(2));
          if (amt >= 1) {
            bestNames.forEach(function (x) { orders.push({ side: "BUY", t: x.t, dollars: amt }); });
          }
        }

        var lines = [
          "20일 평균 수익률 1위 섹터는 [" + bestSec + "] (" + formatPct(rankedSec[0] ? rankedSec[0].ret : 0) + ")이며, 최근 5일 상승 종목 비율(Breadth)은 " + (breadth * 100).toFixed(0) + "%입니다.",
          bestNames.length > 0
            ? bestSec + " 섹터 대표 2종목(" + bestNames.map(function (x) { return x.t; }).join(", ") + ")에 현금 15%($" + budget.toFixed(2) + ") 분산 진입을 추천해요!"
            : "주도 섹터 내 매수 후보를 찾지 못했습니다."
        ];
        if ((ctx.hearts.penguin || 0) >= 3 && rankedSec[1]) {
          lines.push("♥3 리서치 추가: 2위 섹터는 [" + rankedSec[1].sector + "] (" + formatPct(rankedSec[1].ret) + ")입니다.");
        }
        return {
          lines: lines,
          orders: orders,
          watch: bestNames.map(function (x) { return x.t; })
        };
      }
    },
    {
      id: "cat",
      name: "픽셀 냥이",
      species: "cat",
      tier: "Image Generator (image-generator)",
      role: "아침 신문 & 차트 화실장",
      home: { tx: 36, ty: 16 },
      bounds: { minX: 33, maxX: 38, minY: 14, maxY: 19 },
      flavor: {
        0: "야옹~ 매일 아침 신문과 화실의 멋진 차트는 전부 내 손끝에서 그려진다냥!",
        3: "수익 곡선이 QQQ 벤치마크 선 위로 올라갈 때가 제일 예쁜 그림이야.",
        6: "꿀팁: 화실에 자주 들러 섹터 비중 도넛이 한쪽으로 치우치지 않았는지 그림으로 확인해 봐!"
      },
      advise: function (ctx) {
        var M = ctx.Market;
        var P = ctx.portfolio;
        var holdings = global.Portfolio.holdingsSummary(P, function (t) { return M.price(t); });
        var totalVal = global.Portfolio.totalValue(P, function (t) { return M.price(t); });
        var retPct = (totalVal - 1000) / 1000;

        var lines = [
          "오늘 보유 종목은 " + holdings.length + "개, 총 자산은 $" + totalVal.toFixed(2) + " (" + formatPct(retPct) + ")다냥!",
          "오른쪽 픽셀 화실(또는 상단 🎨 화실 버튼)에서 QQQ 대비 자산 성장 곡선과 섹터 그림을 구경해 봐!"
        ];
        if ((ctx.hearts.cat || 0) >= 3) {
          lines.push("♥3 화실 소식: 내일 아침 신문 1면도 정성껏 편집해 둘게냥!");
        }
        return {
          lines: lines,
          orders: [],
          watch: []
        };
      }
    }
  ];

  function getById(id) {
    return DEFS.find(function (v) { return v.id === id; }) || DEFS[0];
  }

  function computeDailyAdvice(ctx) {
    var out = {};
    DEFS.forEach(function (v) {
      out[v.id] = v.advise(ctx);
    });
    return out;
  }

  global.Villagers = {
    DEFS: DEFS,
    getById: getById,
    computeDailyAdvice: computeDailyAdvice
  };
})(typeof window !== "undefined" ? window : globalThis);
