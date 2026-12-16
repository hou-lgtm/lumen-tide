import { World, clamp } from "./world.js";
import {gamePoint, measureScreen, preferLandscape, screenBox} from "./viewport.js";
import { Sea } from "./sea.js";
import { Effects } from "./effects.js";
import { Sound } from "./audio.js";
import { icon } from "./icons.js";
import { species, skills, traits, stages } from "./species.js";

const $ = (id) => document.getElementById(id),
  root = $("root"),
  canvas = $("sea");
const pad = (n) => String(n).padStart(2, "0"),
  time = (t) => Math.floor(t / 60) + ":" + pad(Math.floor(t) % 60);
const read = (k, fallback) => {
  try {
    return JSON.parse(localStorage.getItem("lumen01." + k)) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem("lumen01." + k, JSON.stringify(v));
  } catch {}
};
const sound = new Sound(read("audio", true));
let best = Number(read("best", 0)) || 0,
  caught = read("caught", []),
  mode,
  world,
  sea,
  fx,
  art,
  stick = null,
  keys = new Set();
let lastTap = null,
  acc = 0,
  prev = 0,
  noticeTimer,
  urgent = 0,
  frame = 0,
  wait = 0;
const btn = (name, action, cls = "", id = "") =>
  '<button class="' +
  cls +
  '" data-action="' +
  action +
  '" ' +
  (id ? 'id="' + id + '"' : "") +
  ">" +
  name +
  "</button>";
const round = (symbol, name, action) =>
  '<button class="circle" data-action="' +
  action +
  '" title="' +
  name +
  '" aria-label="' +
  name +
  '">' +
  icon(symbol) +
  "</button>";
const audioIcon = () =>
  round(
    sound.enabled ? "sound" : "mute",
    sound.enabled ? "关闭声音" : "开启声音",
    "sound",
  );
const format = (n) => n.toLocaleString("en-US");
const stats = (timeLabel = "已用时间") =>
  '<div class="summary">' +
  [
    [timeLabel, time(world.t)],
    ["吞噬", world.eaten],
    ["最高连击", "×" + world.peak],
    ["反猎", world.counters],
  ]
    .map(([k, v]) => "<div><b>" + v + "</b><small>" + k + "</small></div>")
    .join("") +
  "</div>";
function home() {
  mode = "home";
  world = null;
  sea.reset();
  fx.reset();
  fx.clear();
  resetInput();
  hideToast();
  root.innerHTML =
    '<section class="home"><div class="homebar row"><div class="record flex glass">' +
    icon("trophy") +
    "最高分 <b>" +
    format(best) +
    "</b></div>" +
    audioIcon() +
    "</div>" +
    '<div class="title"><h1><span>浮光生境</span>' +
    icon("star") +
    icon("star") +
    '</h1><div class="eng">Lumen Tide</div></div>' +
    '<div class="actions">' +
    btn(icon("star") + "开始游动" + icon("star"), "start", "primary", "start") +
    '<div class="secondary flex">' +
    btn(icon("book") + "生物图鉴", "book") +
    "<i></i>" +
    btn(icon("compass") + "生存指南", "help") +
    '</div></div><small class="build-number">v0.1.2</small></section>';
}
function hud() {
  root.innerHTML =
    '<section class="hud"><div class="hudTop"><div class="row"><div class="stats">' +
    '<div class="row stage"><div><span id="lv"></span>　<b id="stage"></b></div><small id="size"></small></div><div class="growth track"><i id="growth"></i></div>' +
    '<div class="bars">' +
    [
      ["hp", "#ff7889", "生命"],
      ["food", "#ffcf71", "饱食"],
      ["energy", "#72edff", "体力"],
    ]
      .map(
        ([k, col, name]) =>
          '<div class="meter" title="' +
          name +
          '" style="--c:' +
          col +
          '">' +
          icon(k) +
          '<div class="track"><i id="' +
          k +
          '"></i></div><b id="' +
          k +
          'Text"></b></div>',
      )
      .join("") +
    "</div></div>" +
    '<div class="high"><div class="score">' +
    icon("star") +
    '<span id="score"></span><small id="clock"></small></div>' +
    round("pause", "暂停", "pause") +
    '</div></div><div id="perks"></div><div id="combo" hidden><span></span> <small>连击</small><i></i></div></div>' +
    '<div id="joy"></div><div class="bottom">' +
    [2, 1, 0]
      .map((i) => {
        const s = skills[i];
        return (
          '<button class="skill" data-action="skill' +
          i +
          '" title="' +
          s.name +
          " · " +
          world.cost(i) +
          ' 体力" id="s' +
          i +
          '"><i></i>' +
          icon(s.icon) +
          "<label>" +
          s.name +
          "</label><kbd>" +
          ["空格", "Q", "E"][i] +
          "</kbd><em></em></button>"
        );
      })
      .join("") +
    '</div><div id="lesson"></div></section>';
  $("perks").innerHTML = traits
    .filter((a) => world.perks[a.key])
    .map((a) => '<span title="' + a.name + '">' + icon(a.icon) + "</span>")
    .join("");
  update();
}
function put(el, str) {
  if (el.textContent !== String(str)) el.textContent = str;
}
function bar(el, p) {
  el.style.transform = "scaleX(" + clamp(p).toFixed(3) + ")";
}
function update() {
  const w = world,
    p = w.p;
  put($("lv"), pad(w.lv + 1) + " / 04");
  put($("stage"), w.label);
  put($("size"), (p.r * 2).toFixed(1) + " μm");
  bar($("growth"), w.growth);
  put($("score"), format(w.score));
  put($("clock"), time(w.t));
  for (const id of ["hp", "energy", "food"]) {
    bar($(id), p[id] / 100);
    put($(id + "Text"), Math.ceil(p[id]));
  }
  const combo = $("combo");
  combo.hidden = w.combo < 2;
  if (!combo.hidden) {
    put(combo.firstElementChild, "×" + w.combo);
    bar(combo.lastElementChild, w.chain / (w.perks.chain ? 4.15 : 2.75));
  }
  for (let i = 0; i < 3; i++) {
    let b = $("s" + i),
      cd = w.cd[i],
      low = p.energy < w.cost(i),
      span = b.lastElementChild;
    b.style.setProperty(
      "--pc",
      (
        (1 - cd / (skills[i].cd * (i === 0 && w.perks.jet ? 0.75 : 1))) *
        100
      ).toFixed(1) + "%",
    );
    span.classList.toggle("dry", !cd && low);
    put(
      span,
      cd > 0 ? (cd > 3 ? Math.ceil(cd) : cd.toFixed(1)) : low ? "缺体力" : "",
    );
  }
  $("joy").hidden = !!stick;
  const help = $("lesson");
  help.hidden = w.t > 8;
  put(
    help,
    w.t < 4.8
      ? screenBox.mobile
        ? "按住拖动 · 双击冲刺"
        : "WASD 或鼠标拖动 · 空格冲刺"
      : "避开红线，见金环反猎",
  );
}
function resetInput() {
  keys.clear();
  stick = null;
  lastTap = null;
}
function showCard(html) {
  hideToast();
  resetInput();
  acc = 0;
  root.innerHTML =
    '<div class="sheet"><section class="card ' + mode + '-card">' + html + "</section></div>";
}
const heading = (title) =>
  '<div class="row"><h2>' +
  title +
  "</h2>" +
  round("close", "返回", "back") +
  "</div>";
function guide() {
  mode = "help";
  const tips = [
    [
      "star",
      "完成四段生长",
      "每局不限时。靠近小生物即可吞噬，青弧表示可吞。连吃能加快成长，填满第四阶段的成长条就能通关。",
    ],
    [
      "dash",
      "游动与冲刺",
      "单指拖动或按 WASD、方向键移动。双击或按空格沿当前方向冲刺，短暂无敌。",
    ],
    [
      "shield",
      "躲开再反猎",
      "红线锁定后横移。赤镰与棘冠王扑空时出现短暂金环，贴近可反猎。",
    ],
    [
      "pull",
      "三个技能共用体力",
      "冲刺消耗 22。引潮 Q 消耗 34，吸来可吃的生物。鲸吞 E 消耗 48，吃掉范围内的小生物。",
    ],
    [
      "food",
      "保持饱食",
      "饱食超过 72 缓慢回血，耗尽后持续掉血。金灯星可恢复生命和体力。",
    ],
    [
      "compass",
      "寻找高风险食物",
      "倒计时后，紫色缺氧云消耗生命和饱食，蓝色洋流改变移动，红色区域引来捕食者。区域中有额外食物。",
    ],
  ];
  showCard(
    heading("生存指南") +
      '<div class="list">' +
      tips
        .map(
          ([i, n, d]) =>
            '<div class="info">' +
            icon(i) +
            "<div><b>" +
            n +
            "</b><small>" +
            d +
            "</small></div></div>",
        )
        .join("") +
      "</div>" +
      btn("知道了", "back", "primary"),
  );
}
function book() {
  mode = "book";
  showCard(
    heading("生物图鉴") +
      "<p>已吞噬 " +
      caught.length +
      " / " +
      species.length +
      ' 种</p><div class="list">' +
      species
        .map(
          (s) =>
            '<div class="entry"><img src="' +
            art[s.id] +
            '" alt=""><div style="flex:1"><b>' +
            s.name +
            (caught.includes(s.id) ? "<span>已吞噬</span>" : "") +
            "</b><small>" +
            s.note +
            "</small></div></div>",
        )
        .join("") +
      "</div>" +
      btn("返回", "back", "primary"),
  );
}
function pause() {
  if (!world || world.state !== "play") return;
  mode = "pause";
  showCard(
    '<div class="row"><h2>已暂停</h2>' +
      audioIcon() +
      "</div>" +
      stats() +
      "<p>" +
      world.label +
      "　·　" +
      format(world.score) +
      ' 分</p><div class="actions2">' +
      btn(icon("book") + "图鉴", "book", "glass") +
      btn(icon("compass") + "指南", "help", "glass") +
      "</div>" +
      btn("继续游动", "resume", "primary") +
      btn("结束本局并返回", "home", "link"),
  );
}
function evolution() {
  mode = "evolve";
  showCard(
    '<header class="evo-caption"><img class="evo-life" alt="" src="' + art[9] + '"><div class="overline">进化  /  ' +
      pad(world.lv + 2) +
      "</div><h2>选择一项进化</h2><p>" +
      (world.lv + 2 === stages.length
        ? '进入最终阶段<span>填满成长条即可通关</span>'
        : "将长成" + stages[world.lv + 1] + "<span>能力持续至本局结束</span>") +
      '</p></header><div class="list evolution-list">' +
      world.choices
        .map((a) =>
          btn(
            '<span class="trait-symbol">' + icon(a.icon) +
              '</span><span class="trait-copy"><b>' +
              a.name +
              "</b><small>" +
              a.desc +
              "</small></span>",
            "trait-" + a.key,
            "option",
          ),
        )
        .join("") +
      "</div>",
  );
}
function finish(win) {
  mode = "end";
  const high = world.score > world.initialBest;
  storeBest();
  showCard(
    '<div class="overline">' +
      (win ? "04 / 04　·　已通关" : "生存记录　/　" + pad(world.lv + 1)) +
      "</div><h2>" +
      (win ? "点亮整片微海" : "本次旅程结束") +
      '</h2><div class="total">' +
      icon("star") +
      format(world.score) +
      "</div><small>" +
      (high ? "刷新最高纪录" : "最高分　" + format(best)) +
      "</small>" +
      stats(win ? "通关用时" : "生存时间") +
      "<p>" +
      (win
        ? "辉潮体已长成，四个阶段全部完成。"
        : "死因 · " +
          world.cause +
          "<br>" +
          (world.cause.includes("扑击")
            ? "等红线固定再横移，扑空后靠近金环。"
            : "找到光砂和金灯星，及时离开危险区域。")) +
      "</p>" +
      btn("再来一局", "start", "primary", "restart") +
      btn("返回主界面", "home", "link"),
  );
}
function storeBest() {
  if (world && world.score > best) {
    best = world.score;
    save("best", best);
  }
}
function hideToast() {
  clearTimeout(noticeTimer);
  $("notice").className = "";
  urgent = 0;
}
function toast(text, ms = 1500, important = false) {
  if (urgent > performance.now() && !important) return;
  hideToast();
  if (important) urgent = performance.now() + ms;
  put($("notice"), text);
  $("notice").className = "active";
  noticeTimer = setTimeout(hideToast, ms);
}
function dispatch(k, data) {
  const w = world,
    p = w.p,
    a = data.a;
  if (k === "eat") {
    sea.ingest(a, p);
    fx.ring(p, "#9fffea", p.r * 1.92, 0.34);
    fx.score(data.pts, data.counter, data.rare);
    if (!caught.includes(a.type)) {
      caught.push(a.type);
      save("caught", caught);
    }
    sound.play(data.counter ? "counter" : "eat", w.combo);
    return;
  }
  if (k === "hunt") {
    if (Math.abs(a.x - p.x) < 10 * p.r && Math.abs(a.y - p.y) < 15 * p.r)
      sea.pop(a.x, a.y, a.r * 0.46, [0.28, 0.93, 1], 5);
    return;
  }
  if (k === "skill") {
    fx.ring(
      p,
      ["#a2ffff", "#68ffe8", "#ecbfff"][data.i],
      p.r * (data.i === 1 ? 5 : 2.5),
    );
    sound.play(k, data.i);
    return;
  }
  if (k === "hit") {
    fx.flash = 1;
    sea.kick = 0.25;
    fx.label(p, "−" + Math.round(data.n), "#ff98a5", 22);
    fx.ring(p, "#ff667e", p.r * 2.9);
    if (navigator.vibrate && window.isSecureContext) navigator.vibrate(30);
  }
  if (k === "zone") toast(data.name + "  ·  3 秒后出现", 2200, true);
  if (k === "evolve" || k === "end") {
    storeBest();
    resetInput();
    wait = k === "evolve" ? 0.33 : 0.48;
    mode = "transition";
    if (k === "evolve") fx.ring(p, "#f7ffff", p.r * 5, 0.42);
    if (k === "end" && !data.win)
      sea.pop(p.x, p.y, p.r * 1.86, [0.24, 1, 1], 40);
    sound.play(k === "end" ? w.state : k);
    return;
  }
  sound.play(k);
}
function resume() {
  mode = "play";
  resetInput();
  acc = 0;
  prev = performance.now();
  hud();
}
function start() {
  world = new World((Math.random() * 4294967296) >>> 0, dispatch);
  world.initialBest = best;
  sea.reset();
  fx.reset();
  resume();
}
function direction() {
  const down = (k, s) => Number(keys.has(k) || keys.has(s));
  let x = down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft"),
    y = down("KeyW", "ArrowUp") - down("KeyS", "ArrowDown");
  if (!x && !y && stick) {
    x = stick.dx;
    y = stick.dy;
  }
  return [x, y];
}
function use(i) {
  if (mode !== "play") return;
  if (!world.use(i, ...direction()))
    toast(
      world.cd[i] > 0 ? "技能冷却中" : "需要 " + world.cost(i) + " 点体力",
      660,
    );
}
function action(k) {
  if (k === "sound") {
    sound.toggle();
    save("audio", sound.enabled);
    const b = document.querySelector('[data-action="sound"]');
    if (b) b.outerHTML = audioIcon();
    return;
  }
  sound.start();
  if (k.startsWith("skill")) {
    use(+k.slice(-1));
    return;
  }
  sound.play("click");
  if (k === "home") {
    storeBest();
    home();
  }
  if (k === "start") {
    preferLandscape();
    start();
  }
  if (k === "resume") resume();
  if (k === "pause") pause();
  if (k === "help") guide();
  if (k === "book") book();
  if (k === "back") world ? pause() : home();
  if (k.startsWith("trait-") && world.choose(k.slice(6))) {
    resume();
    toast("进化完成 · " + world.label);
  }
}
root.addEventListener("pointerdown", (e) => {
  const k = e.target.closest("button")?.dataset.action;
  if (k?.startsWith("skill")) {
    e.preventDefault();
    action(k);
  }
});
root.addEventListener("click", (e) => {
  const k = e.target.closest("button")?.dataset.action;
  if (k && (!k.startsWith("skill") || !e.detail)) action(k);
});
canvas.addEventListener("pointerdown", (e) => {
  if (mode !== "play" || stick || e.button !== 0) return;
  sound.start();
  canvas.setPointerCapture(e.pointerId);
  const {x,y} = gamePoint(e);
  const t = performance.now();
  stick = { id: e.pointerId, x, y, dx: 0, dy: 0, t, moved: false };
  if (
    lastTap &&
    t - lastTap.t < 310 &&
    Math.hypot(x - lastTap.x, y - lastTap.y) < 62
  ) {
    use(0);
    stick.moved = true;
  }
  lastTap = null;
});
canvas.addEventListener("pointermove", (e) => {
  if (!stick || stick.id !== e.pointerId) return;
  const point = gamePoint(e);
  const dx = point.x - stick.x,
    dy = stick.y - point.y,
    d = Math.hypot(dx, dy);
  if (d > 9) stick.moved = true;
  const amp = clamp((d - 4) / 34) / (d || 1);
  stick.dx = dx * amp;
  stick.dy = dy * amp;
  if (d > 60) {
    stick.x += ((d - 60) * dx) / d;
    stick.y -= ((d - 60) * dy) / d;
  }
});
function release(e) {
  if (!stick || stick.id !== e.pointerId) return;
  if (
    e.type === "pointerup" &&
    !stick.moved &&
    performance.now() - stick.t < 240
  )
    lastTap = stick;
  stick = null;
}
for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
  canvas.addEventListener(name, release);
window.addEventListener("contextmenu", (e) => e.preventDefault());
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.altKey || e.ctrlKey) return;
  const k = e.code;
  if (
    mode === "play" &&
    ["ArrowUp", "ArrowDown", "ArrowRight", "ArrowLeft", "Space"].includes(k)
  )
    e.preventDefault();
  if (e.repeat) return;
  if (k === "Escape" || k === "KeyP") {
    if (mode === "play") pause();
    else if (mode === "pause") resume();
    else if (mode === "book" || mode === "help") action("back");
    return;
  }
  if (
    mode === "home" &&
    k === "Enter" &&
    document.activeElement.tagName !== "BUTTON"
  ) {
    action("start");
    return;
  }
  if (mode !== "play") return;
  keys.add(k);
  const id = skills.findIndex((s) => s.key === k);
  if (id >= 0) use(id);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
function onViewportChange() {
  measureScreen();
  if (!sea) return;
  sea.resize();
  fx.resize();
  resetInput();
  // Resizing clears both canvases. Redraw frozen menus without advancing the simulation.
  if (mode !== "play" && mode !== "transition" && mode !== "home") {
    sea.render(world, 0, !world);
    if (world) fx.draw(world, sea, null, 0);
  }
}
window.addEventListener("resize", onViewportChange);
window.addEventListener("orientationchange", () => requestAnimationFrame(onViewportChange));
window.addEventListener("pageshow", e => { if (e.persisted) onViewportChange(); });
window.addEventListener("pagehide", storeBest);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (mode === "play") pause();
    storeBest();
    resetInput();
  }
  sound.quiet(document.hidden);
  prev = performance.now();
});
window.addEventListener("blur", () => {
  resetInput();
  if (mode === "play") pause();
});
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  if (mode === "play") pause();
  toast("图形上下文已丢失，正在恢复…", 10000, true);
});
canvas.addEventListener("webglcontextrestored", () => {
  hideToast();
  sea.resize();
});
function loop(now) {
  const raw = (now - prev) * 0.001,
    dt = clamp(raw, 0, 0.085);
  prev = now;
  if (!document.hidden) {
    if (mode === "home") {
      sea.adapt(raw);
      sea.render(null, dt, true);
    } else if (mode === "play" || mode === "transition") {
      if (mode === "play") {
        sea.adapt(raw);
        acc += dt;
        const [x, y] = direction();
        while (acc >= 1 / 60 && mode === "play") {
          world.step(1 / 60, x, y);
          acc -= 1 / 60;
        }
        if (frame++ % 2 === 0) update();
      } else wait -= dt;
      sea.render(world, dt);
      fx.draw(world, sea, stick, dt);
      if (mode === "transition" && wait <= 0)
        world.state === "evolve" ? evolution() : finish(world.state === "won");
    }
  }
  requestAnimationFrame(loop);
}
try {
  sea = new Sea(canvas);
  fx = new Effects($("fx"));
  art = sea.gallery();
  home();
  sea.render(null, 0, true);
  $("loader").remove();
  prev = performance.now();
  requestAnimationFrame(loop);
} catch (error) {
  console.error(error);
  $("loader").textContent =
    "无法启动 3D 画面。请使用支持 WebGL 2 的新版浏览器并开启硬件加速。";
}
