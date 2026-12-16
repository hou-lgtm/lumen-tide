// Non-shipping harness. Add observation-only hooks to an in-memory test build.
// Move exclusively via pointer and keyboard events. Normal game clock and rules.
const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const output = process.argv[2] || "playtest";
fs.mkdirSync(output, { recursive: true });
const read = (f) => fs.readFileSync("src/" + f, "utf8");
const code = require("esbuild").buildSync({
  stdin: {
    contents: read("main.js") + "\nwindow.observeGame=()=>({world,mode,sea})",
    resolveDir: path.resolve("src"),
  },
  write: false,
  bundle: true,
  format: "iife",
}).outputFiles[0].text;
const html = read("index.html")
  .replace("/*BUNDLE*/", () => code.replaceAll("</script>", "<\\/script>"))
  .replace("/*SKIN*/", () => read("style.css"));
(async () => {
  const b = await chromium.launch({
    headless: true,
    channel: "chrome",
    args: ["--enable-gpu", "--ignore-gpu-blocklist"],
  });
  try {
    const p = await b.newPage({
      viewport: { width: 844, height: 390 },
      deviceScaleFactor: 1.5,
      isMobile: true,
      hasTouch: true,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 260));
    });
    await p.route("http://localhost:8219/", (r) =>
      r.fulfill({ contentType: "text/html", body: html }),
    );
    await p.goto("http://localhost:8219/");
    await p.locator("#start").tap();
    await p.evaluate(() => {
      let angle = 0,
        active = false;
      window.stats = { attacks: 0, miss: 0, zone: false };
      let last = "",
        prev = false;
      const key = (code) => {
        for (let type of ["keydown", "keyup"])
          window.dispatchEvent(new KeyboardEvent(type, { code }));
      };
      const el = document.getElementById("sea");
      const move = (type, x, y) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            clientX: x,
            clientY: y,
            pointerType: "mouse",
            pointerId: 1,
            button: 0,
            bubbles: true,
          }),
        );
      window.hunt = setInterval(() => {
        const { world: w, mode } = observeGame();
        if (mode !== "play") {
          active = false;
          return;
        }
        const { p } = w;
        let target = null,
          aim = null,
          score = 0,
          weak = false;
        for (let a of w.items) {
          if (a.out) continue;
          const d = Math.hypot(a.x - p.x, a.y - p.y) / p.r;
          if (d > 8) continue;
          if (a.mode === "aim") aim = a;
          if (!w.canEat(a)) continue;
          if (a.mode === "weak") weak = true;
          const s =
            Math.pow(a.sp.xp, 0.6) / (0.1 + d) + (a.mode === "weak" ? 4 : 0);
          if (s > score) {
            score = s;
            target = a;
          }
        }
        if (aim && last !== "aim") stats.attacks++;
        if (weak && !prev) stats.miss++;
        prev = weak;
        last = aim ? "aim" : "";
        if (target) angle = Math.atan2(target.y - p.y, target.x - p.x);
        if (aim && aim.timer < 0.62)
          angle = Math.atan2(aim.ty, aim.tx) + Math.PI / 2;
        if (!active) {
          move("pointerdown", 74, 293);
          active = true;
        }
        move(
          "pointermove",
          74 + 43 * Math.cos(angle),
          293 - 43 * Math.sin(angle),
        );
        if (aim && aim.timer < 0.47) key("Space");
        else if (p.energy > 58 && w.ready(1)) key("KeyQ");
        else if (p.energy > 80 && w.ready(2)) key("KeyE");
      }, 186);
    });
    const taken = new Set();
    for (let i = 0; i < 650; i++) {
      await p.waitForTimeout(180);
      const status = await p.evaluate(() => {
        const { world: w, mode, sea: s } = observeGame();
        return {
          mode,
          state: w.state,
          level: w.lv,
          time: w.t.toFixed(1),
          hp: w.p.hp.toFixed(),
          zone: w.zone?.type,
          aim: w.items.some((a) => a.mode === "aim" && !a.out),
          weak: w.items.some((a) => a.mode === "weak" && !a.out),
          score: w.score,
          hits: w.hits,
          eaten: w.eaten,
          combo: w.peak,
          attacks: stats.attacks,
          retaliation: w.counters,
          draws: s.renderer.info.render.calls,
          tri: s.renderer.info.render.triangles,
          fps: s.fps?.toFixed(0),
        };
      });
      if (errors.length) throw new Error(errors.join(" / "));
      let name =
        status.mode === "evolve"
          ? "choose" + status.level
          : status.mode === "end"
            ? status.state
            : status.aim && !taken.has("lock")
              ? "lock"
              : status.weak && !taken.has("weak")
                ? "weak"
                : status.zone !== undefined && !taken.has("zone" + status.zone)
                  ? "zone" + status.zone
                  : status.mode === "play"
                    ? "level" + status.level
                    : null;
      if (name && !taken.has(name)) {
        console.log(name, JSON.stringify(status));
        taken.add(name);
        await p.waitForTimeout(status.mode === "play" ? 128 : 350);
        await p.screenshot({
          path: path.join(output, name + ".png"),
          scale: "css",
        });
      }
      if (status.mode === "evolve") await p.locator(".option").first().tap();
      if (status.mode === "end") break;
    }
    await p.evaluate(() => clearInterval(hunt));
    assert.ok(taken.has("won"));
    await p.locator("#restart").tap();
    await p.waitForSelector("#restart", { timeout: 85000 });
    await p.waitForTimeout(350);
    console.log("idle", await p.locator(".card").innerText());
    await p.screenshot({ path: path.join(output, "idle.png"), scale: "css" });
    await p.locator("#restart").tap();
    await p.waitForSelector(".hud");
    assert.deepEqual(errors, []);
    console.log("PASS");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
