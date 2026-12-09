(function (global) {
  "use strict";

  var TILE_PX = 16;
  var SCALE = 3;
  var TILE_SIZE = TILE_PX * SCALE; // 48px

  // 48 columns x 32 rows
  var MAP_ROWS = [
    "TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT",
    "T..ff....BBBBBB.......,,,,........BBBBBB....ff.T",
    "T........BBBBBB.......,,,,........BBBBBB.......T",
    "T..CCCC..BBBBBB.......,,,,........BBBBBB..b..f.T",
    "T..CCCC...,,,,........,,,,.........,,,,........T",
    "T..CCCC...,,,,........,,,,.........,,,,........T",
    "T..CCCC...,,,,..f.....,,,,...b.....,,,,........T",
    "T..====...,,,,,,,,,,,,,,,,,,,,,,,,,,,,.........T",
    "T.........,,,,,,,,,,,,,,,,,,,,,,,,,,,,.........T",
    "T..f..b...,,,,........,,,,........,,,,...ff....T",
    "T.........,,,,........,,,,........,,,,.........T",
    "T.........,,,,..ff....,,,,...ff...,,,,.........T",
    "T..BBBBBB.,,,,........,,,,........,,,,.BBBBBB..T",
    "T..BBBBBB.,,,,.....,,,,,,,,,,,,,,,....BBBBBB...T",
    "T..BBBBBB.,,,,.....,,,,,,,,,,,,,,,....BBBBBB...T",
    "T...,,,,..,,,,.....,,,,,,,,,,,,,,,.....,,,,....T",
    "T...,,,,..,,,,.....,,,,..,,,..,,,,.....,,,,....T",
    "T...,,,,,,,,,,,,,,,,,,,..,,,..,,,,,,,,,,,,.....T",
    "T...,,,,,,,,,,,,,,,,,,,..,,,..,,,,,,,,,,,,..f..T",
    "T.........,,,,........,,,,........,,,,.........T",
    "T...ff....,,,,..ssss..,,,,..f.....,,,,...b.....T",
    "T.........,,,,.s~~~~s.,,,,........,,,,.........T",
    "T..b......,,,,.s~~~~s.,,,,........,,,,.........T",
    "T.........,,,,.s~~~~s.,,,,...b....,,,,....ff...T",
    "T....f....,,,,..ssss..,,,,........,,,,.........T",
    "T.........,,,,,,,,,,,,,,,,,,,,,,,,,,,,.........T",
    "T.........,,,,,,,,,,,,,,,,,,,,,,,,,,,,.........T",
    "T..ff.....,,,,........,,,,........,,,,.....b...T",
    "T.........,,,,..f.....,,,,..f.....,,,,.........T",
    "T..b..................,,,,..............ff.....T",
    "T......ff......b..................b............T",
    "TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT"
  ];

  var HEIGHT = MAP_ROWS.length;
  var WIDTH = MAP_ROWS[0].length;

  var BUILDINGS = [
    {
      id: "house",
      name: "플레이어 집",
      tx: 9, ty: 1, w: 6, h: 3,
      doorTx: 11, doorTy: 4,
      roofColor: "#d95d39", wallColor: "#fbe7c6", trimColor: "#7c4a21",
      sign: "HOME"
    },
    {
      id: "exchange",
      name: "나스닥 거래소",
      tx: 34, ty: 1, w: 6, h: 3,
      doorTx: 36, doorTy: 4,
      roofColor: "#2b6cb0", wallColor: "#edf2f7", trimColor: "#2c5282",
      sign: "NASDAQ"
    },
    {
      id: "board",
      name: "마을 게시판",
      tx: 3, ty: 12, w: 6, h: 3,
      doorTx: 5, doorTy: 15,
      roofColor: "#8c5a2b", wallColor: "#f6dfb7", trimColor: "#5c3717",
      sign: "QUEST"
    },
    {
      id: "studio",
      name: "픽셀 화실",
      tx: 39, ty: 12, w: 6, h: 3,
      doorTx: 41, doorTy: 15,
      roofColor: "#9333ea", wallColor: "#faf5ff", trimColor: "#581c87",
      sign: "STUDIO"
    }
  ];

  var INTERACTABLES = [
    { id: "house_door", type: "sleep", label: "[E] 침대에서 잠자기", tx: 11, ty: 4 },
    { id: "trading_post", type: "terminal", label: "[E] 나스닥 100 거래소 열기", tx: 36, ty: 4 },
    { id: "quest_board", type: "quests", label: "[E] 마을 게시판 보기", tx: 5, ty: 15 },
    { id: "pixel_studio", type: "studio", label: "[E] 픽셀 화실 차트 보기", tx: 41, ty: 15 }
  ];

  // Collect 12 farm plots ('C' tiles: cols 3..6, rows 3..5 => 4 x 3 = 12 plots)
  var CROP_PLOTS = [];
  for (var r = 0; r < HEIGHT; r++) {
    for (var c = 0; c < WIDTH; c++) {
      if (MAP_ROWS[r][c] === "C") {
        CROP_PLOTS.push({ tx: c, ty: r });
      }
    }
  }

  var staticCanvas = null;

  function tileAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= WIDTH || ty >= HEIGHT) return "T";
    return MAP_ROWS[ty][tx];
  }

  function isSolid(tx, ty) {
    var ch = tileAt(tx, ty);
    return ch === "T" || ch === "b" || ch === "~" || ch === "=" || ch === "B";
  }

  function buildStaticLayer() {
    staticCanvas = document.createElement("canvas");
    staticCanvas.width = WIDTH * TILE_SIZE;
    staticCanvas.height = HEIGHT * TILE_SIZE;
    var ctx = staticCanvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    for (var y = 0; y < HEIGHT; y++) {
      for (var x = 0; x < WIDTH; x++) {
        var ch = MAP_ROWS[y][x];
        var px = x * TILE_SIZE;
        var py = y * TILE_SIZE;
        var hash = (x * 73 + y * 137) % 5;

        // Base grass
        ctx.fillStyle = (hash === 0) ? "#67aa4d" : (hash === 2 ? "#5e9e46" : "#6db352");
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

        if (ch === ",") {
          ctx.fillStyle = (hash % 2 === 0) ? "#d8b484" : "#cea876";
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = "#b98e59";
          ctx.fillRect(px + 8, py + 12, 6, 4);
          ctx.fillRect(px + 30, py + 32, 5, 4);
        } else if (ch === "s") {
          ctx.fillStyle = "#ecd39c";
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        } else if (ch === "~") {
          ctx.fillStyle = (hash % 2 === 0) ? "#3b9ad9" : "#4aa7e3";
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = "rgba(255,255,255,0.35)";
          ctx.fillRect(px + 8, py + 12, 16, 3);
        } else if (ch === "f") {
          ctx.fillStyle = (hash % 2 === 0) ? "#f472b6" : "#facc15";
          ctx.fillRect(px + 10, py + 12, 8, 8);
          ctx.fillRect(px + 28, py + 26, 8, 8);
          ctx.fillStyle = "#fff";
          ctx.fillRect(px + 12, py + 14, 4, 4);
        } else if (ch === "C") {
          ctx.fillStyle = "#8d5830";
          ctx.fillRect(px + 3, py + 3, TILE_SIZE - 6, TILE_SIZE - 6);
          ctx.fillStyle = "#704221";
          ctx.fillRect(px + 6, py + 14, TILE_SIZE - 12, 4);
          ctx.fillRect(px + 6, py + 28, TILE_SIZE - 12, 4);
        } else if (ch === "=") {
          ctx.fillStyle = "#9c6638";
          ctx.fillRect(px, py + 18, TILE_SIZE, 10);
          ctx.fillStyle = "#6b4423";
          ctx.fillRect(px + 6, py + 8, 8, 28);
          ctx.fillRect(px + 34, py + 8, 8, 28);
        } else if (ch === "b") {
          ctx.fillStyle = "#3f7d2f";
          ctx.beginPath();
          ctx.arc(px + 24, py + 26, 17, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#52993e";
          ctx.beginPath();
          ctx.arc(px + 20, py + 22, 11, 0, Math.PI * 2);
          ctx.fill();
        } else if (ch === "T") {
          ctx.fillStyle = "#784421";
          ctx.fillRect(px + 17, py + 24, 14, 22);
          ctx.fillStyle = "#2d6a2e";
          ctx.beginPath();
          ctx.arc(px + 24, py + 19, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#3e883f";
          ctx.beginPath();
          ctx.arc(px + 20, py + 14, 13, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Draw Buildings
    BUILDINGS.forEach(function (b) {
      var bx = b.tx * TILE_SIZE;
      var by = b.ty * TILE_SIZE;
      var bw = b.w * TILE_SIZE;
      var bh = b.h * TILE_SIZE;

      // Wall
      ctx.fillStyle = b.wallColor;
      ctx.fillRect(bx + 4, by + TILE_SIZE, bw - 8, bh - TILE_SIZE);
      ctx.strokeStyle = b.trimColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(bx + 4, by + TILE_SIZE, bw - 8, bh - TILE_SIZE);

      // Pitched Roof
      ctx.fillStyle = b.roofColor;
      ctx.fillRect(bx, by + 6, bw, TILE_SIZE + 8);
      ctx.fillStyle = "rgba(0,0,0,0.14)";
      ctx.fillRect(bx, by + TILE_SIZE + 6, bw, 8);

      // Door
      var dx = b.doorTx * TILE_SIZE + 8;
      var dy = (b.ty + b.h - 1) * TILE_SIZE + 8;
      ctx.fillStyle = "#6b3e19";
      ctx.fillRect(dx, dy, TILE_SIZE - 16, TILE_SIZE - 8);
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(dx + 22, dy + 18, 5, 5);

      // Windows
      ctx.fillStyle = "#bae6fd";
      ctx.fillRect(bx + 24, by + TILE_SIZE + 22, 26, 24);
      ctx.fillRect(bx + bw - 50, by + TILE_SIZE + 22, 26, 24);

      // Sign
      ctx.fillStyle = "#2f2419";
      ctx.fillRect(bx + bw / 2 - 44, by + 18, 88, 22);
      ctx.fillStyle = "#fff6e5";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(b.name, bx + bw / 2, by + 29);
    });
  }

  function renderStatic(ctx) {
    if (!staticCanvas) buildStaticLayer();
    ctx.drawImage(staticCanvas, 0, 0);
  }

  function renderDecorations(ctx, unlocked) {
    if (!unlocked) return;

    if (unlocked.flower_bed) {
      for (var i = 0; i < 4; i++) {
        ctx.fillStyle = (i % 2 === 0) ? "#f472b6" : "#fbbf24";
        ctx.fillRect((17 + i) * TILE_SIZE + 14, 11 * TILE_SIZE + 16, 16, 16);
      }
    }
    if (unlocked.lanterns) {
      [[19, 13], [28, 13], [19, 18], [28, 18]].forEach(function (pt) {
        var lx = pt[0] * TILE_SIZE + 20;
        var ly = pt[1] * TILE_SIZE + 8;
        ctx.fillStyle = "#4b3621";
        ctx.fillRect(lx + 2, ly + 10, 4, 24);
        ctx.fillStyle = "#fde047";
        ctx.beginPath();
        ctx.arc(lx + 4, ly + 8, 8, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    if (unlocked.fountain) {
      var fx = 24 * TILE_SIZE;
      var fy = 15.5 * TILE_SIZE;
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(fx, fy, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(fx, fy, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e0f2fe";
      ctx.beginPath();
      ctx.arc(fx, fy - 4, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (unlocked.bunting) {
      var colors = ["#f43f5e", "#f59e0b", "#10b981", "#3b82f6", "#a855f7"];
      for (var b = 0; b < 10; b++) {
        ctx.fillStyle = colors[b % colors.length];
        ctx.beginPath();
        ctx.moveTo(19 * TILE_SIZE + b * 44, 12.6 * TILE_SIZE);
        ctx.lineTo(19 * TILE_SIZE + b * 44 + 18, 12.6 * TILE_SIZE);
        ctx.lineTo(19 * TILE_SIZE + b * 44 + 9, 12.6 * TILE_SIZE + 16);
        ctx.fill();
      }
    }
    if (unlocked.golden_statue) {
      var sx = 24 * TILE_SIZE - 14;
      var sy = 12 * TILE_SIZE;
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(sx, sy + 16, 28, 24);
      ctx.beginPath();
      ctx.arc(sx + 14, sy + 10, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    if (unlocked.victory_banner) {
      ctx.fillStyle = "#7c3aed";
      ctx.fillRect(21 * TILE_SIZE, 10.5 * TILE_SIZE, 6 * TILE_SIZE, 22);
      ctx.fillStyle = "#fef08a";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("★ QQQ BEATERS ★", 24 * TILE_SIZE, 10.5 * TILE_SIZE + 15);
    }
    if (unlocked.party_table) {
      var tx = 20 * TILE_SIZE;
      var ty = 19.2 * TILE_SIZE;
      ctx.fillStyle = "#9c6638";
      ctx.fillRect(tx, ty, 96, 32);
      ctx.fillStyle = "#fef2f2";
      ctx.fillRect(tx + 8, ty + 4, 80, 18);
      ctx.fillStyle = "#fb7185";
      ctx.fillRect(tx + 40, ty + 6, 16, 12);
    }
    if (unlocked.rainbow_arch) {
      var ax = 24 * TILE_SIZE;
      var ay = 18.5 * TILE_SIZE;
      ["#f43f5e", "#fb923c", "#facc15", "#22c55e", "#38bdf8"].forEach(function (col, idx) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(ax, ay, 48 - idx * 4, Math.PI, 0);
        ctx.stroke();
      });
    }
  }

  function renderCrops(ctx, holdings) {
    for (var i = 0; i < CROP_PLOTS.length; i++) {
      var plot = CROP_PLOTS[i];
      var h = holdings[i];
      if (!h) continue;
      var px = plot.tx * TILE_SIZE;
      var py = plot.ty * TILE_SIZE;
      var stage = "sprout";
      if (h.pnlPct < -0.05) stage = "withered";
      else if (h.pnlPct < 0) stage = "sprout";
      else if (h.pnlPct <= 0.05) stage = "growing";
      else stage = "blooming";

      global.Sprites.drawCrop(ctx, stage, px + 6, py + 4, TILE_SIZE - 12);

      // Ticker tag
      ctx.fillStyle = "rgba(47, 36, 25, 0.8)";
      ctx.fillRect(px + 4, py + TILE_SIZE - 14, TILE_SIZE - 8, 12);
      ctx.fillStyle = "#fff6e5";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(h.ticker, px + TILE_SIZE / 2, py + TILE_SIZE - 8);
    }
  }

  global.World = {
    TILE_SIZE: TILE_SIZE,
    WIDTH: WIDTH,
    HEIGHT: HEIGHT,
    BUILDINGS: BUILDINGS,
    INTERACTABLES: INTERACTABLES,
    CROP_PLOTS: CROP_PLOTS,
    tileAt: tileAt,
    isSolid: isSolid,
    renderStatic: renderStatic,
    renderDecorations: renderDecorations,
    renderCrops: renderCrops
  };
})(typeof window !== "undefined" ? window : globalThis);
