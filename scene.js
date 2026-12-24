/* The meadow is drawn entirely with Canvas 2D and an integer pixel grid.
   No sprite downloads, image assets, animation libraries or web requests. */
(function (global) {
  "use strict";

  class MeadowScene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.ctx.imageSmoothingEnabled = false;
      this.llamaX = 129;
      this.time = 0;
      this.previousTime = 0;
      this.flowers = [];
      let seed = 1269;
      const rand = () => {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < 80; i++) {
        this.flowers.push({
          x: Math.floor(rand() * 350), y: 145 + Math.floor(rand() * 62),
          type: Math.floor(rand() * 4), size: rand() > 0.75 ? 2 : 1
        });
      }
    }

    rect(x, y, w, h, color) {
      this.ctx.fillStyle = color;
      this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    }

    polygon(points, color) {
      const c = this.ctx;
      c.beginPath();
      points.forEach(([x, y], i) => i ? c.lineTo(Math.round(x), Math.round(y)) : c.moveTo(Math.round(x), Math.round(y)));
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }

    // Block-based circles keep the chunky pixel look at the native resolution.
    circle(x, y, radius, color) {
      for (let dy = -radius; dy <= radius; dy++) {
        const half = Math.floor(Math.sqrt(radius * radius - dy * dy));
        this.rect(x - half, y + dy, half * 2 + 1, 1, color);
      }
    }

    cloud(x, y, dark = false) {
      const color = dark ? "#526577" : "#f7f2ce";
      const shadow = dark ? "#43566b" : "#e1e9d7";
      this.rect(x, y + 7, 37, 5, shadow);
      this.rect(x + 4, y + 4, 28, 5, color);
      this.rect(x + 9, y, 15, 5, color);
      this.rect(x + 3, y + 7, 27, 4, color);
      this.rect(x + 24, y + 2, 8, 6, color);
    }

    pine(x, y, tall, dark) {
      const c1 = dark ? "#314b4a" : "#42785e";
      const c2 = dark ? "#405b51" : "#63906b";
      const trunk = dark ? "#635651" : "#8a7151";
      this.rect(x - 2, y - 10, 4, 12, trunk);
      for (let i = 0; i < tall; i += 5) {
        const half = Math.floor(i * .3) + 2;
        this.rect(x - half, y - tall + i, 2 * half + 1, 6, c1);
        this.rect(x - half + 1, y - tall + i, Math.max(2, half - 1), 4, c2);
      }
    }

    flower(x, y, color, size = 1) {
      this.rect(x, y - 3 * size, size, 4 * size, "#62845b");
      this.rect(x - size, y - size, size, size, "#7ca665");
      this.rect(x - size, y - 5 * size, 3 * size, 3 * size, color);
      this.rect(x, y - 4 * size, size, size, "#f7e6a3");
    }

    heart(x, y, scale = 1, color = "#d99082") {
      const pattern = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"];
      pattern.forEach((row, yy) => [...row].forEach((v, xx) => {
        if (v === "1") this.rect(x + xx * scale, y + yy * scale, scale, scale, color);
      }));
    }

    background(dark, time) {
      const sky = dark ? "#34465b" : "#b9daca";
      const grass = dark ? "#476953" : "#9cbe77";
      this.rect(0, 0, 352, 208, sky);
      this.rect(0, 43, 352, 60, dark ? "#40576b" : "#cfe5bf");
      this.rect(0, 97, 352, 32, dark ? "#526a6d" : "#e4e6b3");
      if (dark) {
        this.circle(285, 33, 15, "#f1e8be");
        this.circle(291, 27, 13, "#34465b");
        for (const [x, y] of [[22,15],[62,29],[95,12],[176,17],[234,39],[318,19],[336,48]]) {
          const lit = Math.sin(time * 1.6 + x) > -.3;
          this.rect(x, y, 2, 2, lit ? "#f8e6ab" : "#8d9c9b");
        }
      } else {
        this.circle(281, 31, 24, "#dce6b2");
        this.circle(281, 31, 19, "#f6dc95");
        this.circle(281, 31, 15, "#f9e9a8");
      }
      this.cloud(14 + (time * .45) % 70, 25, dark);
      this.cloud(130 + (time * .27) % 95, 15, dark);
      this.cloud(301, 57, dark);

      // Three layers of mountains and alpine hills, with pixel-stepped snow.
      this.polygon([[0,109],[0,78],[24,56],[39,70],[65,32],[86,69],[113,46],[145,97],[187,57],[228,102],[251,64],[290,92],[318,42],[352,82],[352,139],[0,139]],dark ? "#52656e" : "#a8b7a4");
      this.polygon([[44,62],[65,32],[84,65],[76,62],[70,53],[65,58],[59,51],[53,63]],dark ? "#9aa9a5" : "#f3edc9");
      this.polygon([[302,64],[318,42],[337,66],[330,63],[321,54],[315,60],[311,56]],dark ? "#9aa9a5" : "#f3edc9");
      this.polygon([[0,119],[0,95],[37,75],[66,86],[100,69],[133,102],[174,76],[207,98],[244,82],[278,110],[325,78],[352,95],[352,158],[0,158]],dark ? "#58766d" : "#82a58d");
      this.polygon([[0,130],[29,112],[78,112],[113,123],[149,104],[191,114],[229,106],[270,121],[309,109],[352,120],[352,169],[0,169]],dark ? "#4f765f" : "#79a36d");
      this.rect(0, 139, 352, 69, grass);
      this.polygon([[0,155],[32,148],[77,151],[120,146],[158,154],[200,142],[264,146],[306,152],[352,147],[352,208],[0,208]],dark ? "#55785d" : "#aac980");
      this.polygon([[0,199],[40,194],[78,201],[129,191],[177,196],[221,191],[291,201],[352,193],[352,208],[0,208]],dark ? "#45634f" : "#8db66f");

      for (const [x, y, size] of [[12,139,40],[29,142,30],[44,136,35],[318,142,42],[336,145,30],[348,139,33]]) this.pine(x,y,size,dark);

      // Tiny cabin in the distance.
      this.rect(50, 124, 26, 18, dark ? "#8b785d" : "#d0ad7b");
      this.polygon([[46,126],[63,111],[80,126]],dark ? "#745753" : "#aa6e51");
      this.rect(48, 124, 30, 3, dark ? "#654d4f" : "#935b44");
      this.rect(61, 130, 7, 12, "#80664c");
      this.rect(53, 129, 5, 5, dark ? "#f3cf86" : "#dce5bc");
      this.rect(73, 110, 3, 10, "#9a795d");
      if (dark) this.rect(51, 135, 9, 2, "#c8aa71");

      // Distant stream and stepping stones.
      this.polygon([[271,151],[295,151],[303,156],[281,160],[291,167],[319,168],[334,176],[352,174],[352,190],[323,191],[298,180],[278,179],[267,167],[260,158]],dark ? "#567d81" : "#80b9b9");
      this.rect(280, 157, 17, 1, dark ? "#77999a" : "#c0e0cb");
      this.rect(301, 173, 21, 2, dark ? "#77999a" : "#c0e0cb");
      this.rect(325, 182, 12, 1, dark ? "#77999a" : "#c0e0cb");

      const flowerColors = dark ? ["#bdb187","#8b9c84","#be9698"] : ["#f1cc86","#f8e7b6","#d58f90"];
      for (const f of this.flowers) {
        if (f.y < 190 && f.x > 260) continue;
        if (f.type === 0) this.flower(f.x, f.y, flowerColors[0], f.size);
        else if (f.type === 1) {
          this.rect(f.x, f.y, 3 * f.size, 1, dark ? "#668a66" : "#78a35e");
          this.rect(f.x + 1, f.y - 3, 1, 3, dark ? "#668a66" : "#78a35e");
        } else if (f.type === 2) this.flower(f.x, f.y, flowerColors[1], 1);
        else if (f.y > 174) this.flower(f.x, f.y, flowerColors[2], f.size);
      }
      // Subtle ground highlights.
      for (const [x,y,w] of [[9,174,12],[73,187,17],[203,193,14],[243,158,14]]) this.rect(x,y,w,1,dark?"#75947b":"#c3d89a");

      this.rect(0, 205, 352, 3, dark ? "#3d5949" : "#7ba262");
    }

    llama(x, y, options = {}) {
      const scale = options.scale || 2;
      const c = this.ctx;
      c.save();
      c.translate(Math.round(x), Math.round(y));
      c.scale(options.flip ? -scale : scale, scale);
      if (options.flip) c.translate(-43, 0);

      const outline = "#574536";
      const fur = options.friend ? "#bb9c84" : "#f2dbb0";
      const light = options.friend ? "#ddc2a4" : "#fff0ce";
      const shade = options.friend ? "#91755f" : "#d8b27f";
      const brown = "#7a5942";
      const nap = options.nap ? 1 : 0;
      const bounce = options.bounce || 0;
      const headBob = options.nod || 0;

      // Shadow beneath the animal.
      this.rect(4, 48, 34, 3, options.dark ? "#365342" : "#7aa365");
      this.rect(8, 47, 26, 1, options.dark ? "#365342" : "#7aa365");
      c.translate(0, bounce + nap * 5);

      // Tail, back legs, and hooves. The legs are deliberately staggered.
      this.rect(0, 25, 6, 6, outline);
      this.rect(1, 23, 4, 4, outline);
      this.rect(1, 25, 4, 4, shade);
      this.rect(2, 24, 2, 3, light);
      const nearLeg = (legX, extension, tone) => {
        this.rect(legX, 32, 6, extension + 1, outline);
        this.rect(legX + 1, 33, 4, Math.max(1, extension - 3), tone);
        this.rect(legX, 32 + extension - 2, 6, 3, outline);
        this.rect(legX + 1, 32 + extension - 1, 4, 1, brown);
      };
      const length = options.nap ? 7 : 14;
      nearLeg(8, length - 2 + (options.stride || 0), shade);
      nearLeg(25, length - 2 - (options.stride || 0), shade);

      // A fluffy oval built from overlapping rectangles with stepped edges.
      this.rect(6, 20, 23, 17, outline);
      this.rect(3, 24, 31, 10, outline);
      this.rect(5, 22, 27, 14, outline);
      this.rect(9, 19, 13, 2, outline);
      this.rect(4, 25, 29, 8, shade);
      this.rect(6, 23, 25, 12, fur);
      this.rect(8, 21, 20, 4, fur);
      this.rect(7, 22, 19, 3, light);
      this.rect(5, 27, 4, 5, light);
      this.rect(10, 34, 18, 2, shade);
      this.rect(17, 33, 9, 2, fur);
      // A few tiny tufts of wool.
      this.rect(8, 25, 3, 1, light);
      this.rect(12, 24, 3, 1, light);
      this.rect(23, 24, 3, 2, light);
      this.rect(28, 29, 3, 1, shade);

      nearLeg(5, length, fur);
      nearLeg(27, length - 1, fur);

      // Woven blanket with tiny geometric stitching.
      this.rect(12, 21, 12, 14, outline);
      this.rect(13, 22, 10, 12, options.friend ? "#c98f71" : "#648e82");
      this.rect(13, 23, 10, 2, "#efc286");
      this.rect(13, 31, 10, 2, "#edb58c");
      for (let i = 14; i < 23; i += 4) {
        this.rect(i, 26, 2, 4, "#f9e5a1");
        this.rect(i - 1, 27, 4, 2, "#f9e5a1");
        this.rect(i, 27, 2, 2, "#cb847d");
      }
      this.rect(13, 34, 2, 2, "#b2855d");
      this.rect(17, 34, 2, 2, "#b2855d");
      this.rect(21, 34, 2, 2, "#b2855d");

      // Tall neck and distinctive llama ears.
      this.rect(26, 8 + headBob, 9, 24 - headBob, outline);
      this.rect(24, 18, 12, 13, outline);
      this.rect(27, 10 + headBob, 7, 20 - headBob, fur);
      this.rect(25, 20, 9, 10, fur);
      this.rect(27, 12 + headBob, 2, 16 - headBob, light);
      this.rect(33, 16 + headBob, 2, 13 - headBob, shade);
      this.rect(30, 28, 4, 2, shade);
      // Ear silhouettes, with warm inner ears.
      this.rect(26, 1 + headBob, 4, 10, outline);
      this.rect(27, 0 + headBob, 2, 3, outline);
      this.rect(27, 2 + headBob, 2, 7, shade);
      this.rect(32, 0 + headBob, 4, 11, outline);
      this.rect(33, 1 + headBob, 2, 7, light);
      this.rect(33, 3 + headBob, 1, 5, "#d58e83");

      // Head, top tuft, long muzzle and small friendly face.
      this.rect(25, 7 + headBob, 15, 10, outline);
      this.rect(24, 9 + headBob, 13, 9, outline);
      this.rect(27, 6 + headBob, 6, 2, outline);
      this.rect(35, 10 + headBob, 8, 7, outline);
      this.rect(38, 12 + headBob, 5, 4, outline);
      this.rect(26, 8 + headBob, 11, 9, fur);
      this.rect(27, 7 + headBob, 7, 3, light);
      this.rect(25, 10 + headBob, 3, 6, light);
      this.rect(35, 11 + headBob, 7, 5, light);
      this.rect(37, 15 + headBob, 4, 1, shade);
      this.rect(41, 12 + headBob, 1, 2, outline);
      this.rect(36, 14 + headBob, 3, 1, "#e29c88");
      if (options.closed) {
        this.rect(32, 11 + headBob, 3, 1, outline);
        this.rect(34, 12 + headBob, 1, 1, outline);
      } else {
        this.rect(33, 10 + headBob, 2, 3, outline);
        this.rect(33, 10 + headBob, 1, 1, "#fff9e4");
      }
      this.rect(39, 16 + headBob, 2, 1, outline);
      c.restore();
    }

    drawProps(action, x, y, t, dark) {
      const base = y + 93;
      if (action === "graze") {
        for (let i=0;i<5;i++) this.rect(x+74+i*3,base-7-(i%3)*3,2,7+(i%3)*3,dark?"#98aa70":"#638a4d");
        if (Math.sin(t*7)>0) this.rect(x+84, y+33, 3, 2, "#7ea657");
      } else if (action === "drink") {
        this.rect(x+65,base-7,25,8,"#635b4c");
        this.rect(x+67,base-8,21,5,"#a4cdd1");
        this.rect(x+69,base-6,17,2,"#e0ebca");
        this.rect(x+68,base,19,3,"#8d8d79");
      } else if (action === "play") {
        const yy=base-8-Math.abs(Math.sin(t*5))*13;
        this.circle(x+94,yy,7,"#725d4b");
        this.circle(x+94,yy,6,"#d98c78");
        this.rect(x+91,yy-3,3,4,"#f6d69d");
      } else if (action === "groom") {
        for (let i=0;i<3;i++) {
          const dx=Math.round(x+15+i*19),dy=Math.round(y+32+Math.sin(t*3+i)*8);
          this.rect(dx-1,dy-4,2,9,"#f9f0b5");
          this.rect(dx-4,dy-1,8,2,"#f9f0b5");
        }
      } else if (action === "nap") {
        this.rect(x+2,base+2,75,3,dark?"#947781":"#dba690");
        this.rect(x+6,base+5,67,2,dark?"#7c6476":"#ba897d");
        for (let i=0;i<3;i++) {
          const zX=x+88+i*9,zY=y+13-i*10+Math.sin(t*2+i)*3;
          const size=i+3;
          this.rect(zX,zY,size,1,"#f4e3b2");this.rect(zX+size-2,zY+1,1,1,"#f4e3b2");
          this.rect(zX+1,zY+2,1,1,"#f4e3b2");this.rect(zX,zY+3,size,1,"#f4e3b2");
        }
      } else if (action === "alone") {
        this.rect(x-9,base-3,10,5,"#8f7864");
        this.rect(x-8,base-4,8,3,"#e9b179");
        this.rect(x-4,base-11,1,4,dark?"#d1d2b0":"#f2edbd");
        this.rect(x-2,base-14,1,4,dark?"#d1d2b0":"#f2edbd");
      } else if (action === "wander") {
        this.flower(x+90,base+2,"#e6ae98",2);
      }
    }

    render(view, elapsed) {
      const dark = view.dark;
      if (!view.paused) this.time += Math.min(elapsed, 0.05);
      const t = this.time;
      const action = view.action || "idle";
      const targets = { graze: 90, drink: 205, nap: 125, groom: 130, play: 114,
        visit: 95, wander: 155 + Math.sin(t * .7) * 55, alone: 174, idle: 128 };
      const target = targets[action] === undefined ? 129 : targets[action];
      if (!view.paused) this.llamaX += (target - this.llamaX) * Math.min(elapsed * 2, 1);
      const x = Math.round(this.llamaX);
      const y = 93;
      const moving = Math.abs(target - this.llamaX) > 3 || action === "wander";
      this.background(dark, t);

      if (action === "visit") {
        this.llama(x + 78, y + 22, {friend: true, flip: true, scale: 1.5, dark, closed: Math.sin(t*2)>.98});
        this.heart(x+91,y+13+Math.sin(t*3)*3,1,"#e7aa94");
      }
      this.drawProps(action,x,y,t,dark);
      this.llama(x, y, {
        dark, nap: action === "nap",
        closed: action === "nap" || action === "alone" || t % 4.7 > 4.55,
        bounce: moving ? Math.round(Math.sin(t * 11)) : Math.round(Math.sin(t*2.7)*.4),
        stride: moving ? Math.round(Math.sin(t * 10)) : 0,
        nod: action === "graze" || action === "drink" ? Math.round(Math.sin(t*6)*2+2) : 0
      });
      if (view.celebrating && !view.paused) {
        this.heart(x+35,y-8-Math.round(t%1*5),2,"#d58c80");
        this.heart(x+66,y-12,1,"#e4b2a1");
      }
    }
  }

  global.MeadowScene = MeadowScene;
})(globalThis);
