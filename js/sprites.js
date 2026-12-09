(function (global) {
  "use strict";

  // 16x16 character pixel maps ('.' = transparent)
  var GRIDS = {
    player: [
      ".....hhhhhh.....",
      "....hhhhhhhh....",
      "...hhhhhhhhhh...",
      "..bbbbbbbbbbbb..",
      "...ssssssssss...",
      "...ssessssess...",
      "...spssssssps...",
      "....ssssssss....",
      "....oooooooo....",
      "...ooyoooooyoo..",
      "...ooooooooooo..",
      "...ssoooooooss..",
      "....oooooooo....",
      "....ddd..ddd....",
      "....ddd..ddd....",
      "................"
    ],
    owl: [
      "..tt........tt..",
      "..ttt.pppp.ttt..",
      "...pppppppppp...",
      "..ppggggggggpp..",
      "..pgeggppggegp..",
      "..pggggyyggggp..",
      "..ppggggggggpp..",
      "...ppwwwwwwpp...",
      "...pppppppppp...",
      "..ppwwwwwwwwpp..",
      "..ppwwwwwwwwpp..",
      "...pppppppppp...",
      "....pppppppp....",
      "....yy....yy....",
      "....yy....yy....",
      "................"
    ],
    fox: [
      "..oo........oo..",
      "..owo......owo..",
      "..oowo....owoo..",
      "...oooooooooo...",
      "..oooeeeeeeooo..",
      "..oopooeeoopoo..",
      "..oowwwwwwwwoo..",
      "...owwwwwwwwo...",
      "....yyyyyyyy....",
      "...ooyyyyyyoo.o.",
      "..oooyyyyyyoooo.",
      "..oooyyyyyyooow.",
      "...oooooooooo...",
      "....oo....oo....",
      "....dd....dd....",
      "................"
    ],
    hamster: [
      "................",
      "...cc......cc...",
      "..cccc.ll.cccc..",
      "..cccccccccccc..",
      ".ccccccccccccc..",
      ".cccecccccccecc.",
      ".ccppccnnccppcc.",
      ".ccwwwwwwwwwwcc.",
      "..cwwwwwwwwwwc..",
      "..cccccccccccc..",
      "..ccwwwwwwwwcc..",
      "..ccwwwwwwwwcc..",
      "...cccccccccc...",
      "....cc....cc....",
      "....pp....pp....",
      "................"
    ],
    bear: [
      "..bb........bb..",
      ".bppb......bppb.",
      ".bbbbbbbbbbbbbb.",
      "..bbbbbbbbbbbb..",
      "..bbebbbbbbebb..",
      "..bbpbbnnbbpbb..",
      "...bbwwwwwwbb...",
      "...bbbbbbbbbb...",
      "..bbbbbbbbbbbb..",
      "..bbbwbbbbwbbb..",
      "..bbbwsssssbbb..",
      "...bbbsbbbsbb...",
      "...bbbsssssbb...",
      "....bb....bb....",
      "....dd....dd....",
      "................"
    ],
    penguin: [
      "....bbbbbbbb....",
      "...bbbbbbbbbb...",
      "..gggggggggggg..",
      "..gwwgbbbgwwgg..",
      "..gwegbbbgwegg..",
      "..bbwwyyywwbbb..",
      "..bbbwwwwwwbbb..",
      "..bbwwwwwwwwbb..",
      ".bbbwwwwwwwwbbb.",
      ".bbbwwwwwwwwbbb.",
      "..bbwwwwwwwwbb..",
      "..bbwwwwwwwwbb..",
      "...bbbbbbbbbb...",
      "....yy....yy....",
      "...yyy....yyy...",
      "................"
    ],
    cat: [
      "...rrrrrrrr.....",
      "..rrrrrrrrrr....",
      "..ccrrrrrrcc....",
      "..cccccccccc....",
      "..ccceccceccc...",
      "..ccpcnnncpcc...",
      "...ccccccccc....",
      "...ccwwwwwwcc...",
      "..cccccccccccc..",
      "..ccwwwwwwwwcc..",
      "..ccwwwwwwwwcc.c",
      "...cccccccccc.cc",
      "...ccccccccccc..",
      "....cc....cc....",
      "....ww....ww....",
      "................"
    ]
  };

  var PALETTES = {
    player: {
      h: "#f5c542", b: "#b45309", s: "#fdd6b5", e: "#1f2937",
      p: "#fb7185", o: "#3b82f6", y: "#facc15", d: "#78350f"
    },
    owl: {
      t: "#7c3aed", p: "#a78bfa", g: "#ede9fe", e: "#1e1b4b",
      y: "#f59e0b", w: "#f5f3ff"
    },
    fox: {
      o: "#fb923c", w: "#fff7ed", e: "#1f2937", p: "#fb7185",
      y: "#fde047", d: "#9a3412"
    },
    hamster: {
      c: "#fcd34d", l: "#22c55e", e: "#1f2937", p: "#fb7185",
      n: "#ea580c", w: "#fffbeb"
    },
    bear: {
      b: "#a16207", p: "#f43f5e", e: "#1f2937", n: "#451a03",
      w: "#fef3c7", s: "#fb7185", d: "#713f12"
    },
    penguin: {
      b: "#0284c7", g: "#38bdf8", w: "#f8fafc", e: "#0f172a",
      y: "#f59e0b"
    },
    cat: {
      r: "#ef4444", c: "#fed7aa", e: "#1f2937", p: "#fb7185",
      n: "#f43f5e", w: "#fff7ed"
    }
  };

  var CROP_GRIDS = {
    withered: [
      "........",
      "..k..k..",
      ".kk.kk..",
      "...kk...",
      "..k..k..",
      "...dd...",
      "..dddd..",
      "........"
    ],
    sprout: [
      "........",
      "........",
      "..gg.gg.",
      ".ggg.gg.",
      "...gg...",
      "...gg...",
      "..dddd..",
      "........"
    ],
    growing: [
      "........",
      ".gg..gg.",
      "gggggggg",
      ".gg..gg.",
      "...gg...",
      "..gggg..",
      "..dddd..",
      "........"
    ],
    blooming: [
      "..yyyy..",
      ".yppppy.",
      "..yyyy..",
      ".gg..gg.",
      "gggggggg",
      "...gg...",
      "..dddd..",
      "........"
    ]
  };

  var CROP_PAL = {
    k: "#854d0e", d: "#713f12", g: "#22c55e", y: "#facc15", p: "#fb7185"
  };

  function drawGrid(ctx, grid, pal, x, y, pixelSize, flipX) {
    var rows = grid.length;
    var cols = grid[0].length;
    for (var r = 0; r < rows; r++) {
      var line = grid[r];
      for (var c = 0; c < cols; c++) {
        var ch = line[c];
        if (ch === ".") continue;
        var color = pal[ch];
        if (!color) continue;
        var drawCol = flipX ? (cols - 1 - c) : c;
        ctx.fillStyle = color;
        ctx.fillRect(x + drawCol * pixelSize, y + r * pixelSize, pixelSize, pixelSize);
      }
    }
  }

  function drawCharacter(ctx, id, x, y, tileSize, opts) {
    var grid = GRIDS[id] || GRIDS.owl;
    var pal = PALETTES[id] || PALETTES.owl;
    var o = opts || {};
    var px = Math.max(1, Math.floor(tileSize / 16));
    var flip = o.dir === "left";
    var bobY = (o.frame === 1) ? -px : 0;

    // Ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
    ctx.beginPath();
    ctx.ellipse(x + tileSize * 0.5, y + tileSize * 0.92, tileSize * 0.34, tileSize * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();

    drawGrid(ctx, grid, pal, x, y + bobY, px, flip);

    if (o.hasAdvice) {
      var bx = x + tileSize * 0.5;
      var by = y - 10 + bobY;
      ctx.fillStyle = "#fff8dc";
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#d9485f";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("!", bx, by + 1);
    }
  }

  function drawPortrait(canvas, id) {
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var grid = GRIDS[id] || GRIDS.owl;
    var pal = PALETTES[id] || PALETTES.owl;
    var px = Math.floor(Math.min(canvas.width, canvas.height) / 16);
    drawGrid(ctx, grid, pal, 0, 0, px, false);
  }

  function drawCrop(ctx, stage, x, y, tileSize) {
    var grid = CROP_GRIDS[stage] || CROP_GRIDS.sprout;
    var px = Math.max(2, Math.floor(tileSize / 8));
    drawGrid(ctx, grid, CROP_PAL, x, y, px, false);
  }

  global.Sprites = {
    GRIDS: GRIDS,
    PALETTES: PALETTES,
    drawCharacter: drawCharacter,
    drawPortrait: drawPortrait,
    drawCrop: drawCrop
  };
})(typeof window !== "undefined" ? window : globalThis);
