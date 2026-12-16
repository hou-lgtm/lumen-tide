// Exercise the shipping HTML with touch / mouse / keyboard, without game hooks.
const fs = require("node:fs"),
  path = require("node:path"),
  { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
const out = process.argv[2] || "./playtest";
const url =
  process.argv[3] ||
  require("node:url").pathToFileURL(path.resolve("dist/index.html")).href;
fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-gpu", "--ignore-gpu-blocklist"],
  });
  const failures = [];
  try {
    const p = await b.newPage({
      viewport: { width: 852, height: 393 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    });
    p.setDefaultTimeout(5500);
    p.on("console", (m) => {
      if (m.type() === "error") failures.push(m.text().slice(0, 1400));
    });
    p.on("pageerror", (e) => failures.push(e.stack));
    await p.addInitScript(() => {
      window.metrics = { draws: 0, tri: 0, inst: 0, times: [], audio: 0 };
      for (let k of ["drawElements", "drawElementsInstanced"]) {
        const f = WebGL2RenderingContext.prototype[k];
        WebGL2RenderingContext.prototype[k] = function (...a) {
          const m = window.metrics;
          m.draws++;
          m.tri += (a[1] / 3) * (a[4] || 1);
          if (a[4]) m.inst++;
          return f.apply(this, a);
        };
      }
      const o = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () {
        metrics.audio++;
        return o.call(this);
      };
      requestAnimationFrame(function step(t) {
        let m = window.metrics;
        m.times.push([t, m.draws, m.inst, Math.round(m.tri)]);
        m.draws = m.tri = m.inst = 0;
        requestAnimationFrame(step);
      });
    });
    const snap = async (name, full = false) => {
      await p.waitForTimeout(300);
      await p.screenshot({
        path: path.join(out, name + ".png"),
        scale: full ? "device" : "css",
      });
    };
    const tap = async (action) =>
      p
        .locator('[data-action="' + action + '"]')
        .first()
        .tap();
    const txt = (sel) => p.locator(sel).innerText();
    await p.goto(url);
    await p.waitForSelector("#start");
    console.log(
      "GPU",
      await p.evaluate(() => {
        const gl = document.querySelector("canvas").getContext("webgl2");
        return gl.getParameter(
          gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
        );
      }),
    );
    await snap("home", true);
    await tap("sound");
    await tap("sound");
    await tap("book");
    await snap("gallery");
    assert.equal(await p.locator(".entry").count(), 9);
    await tap("back");
    await tap("help");
    await snap("help");
    await tap("back");
    await tap("start");
    await snap("game", true);
    await p.touchscreen.tap(180, 253);
    await p.waitForTimeout(80);
    await p.touchscreen.tap(180, 253);
    await p.waitForTimeout(160);
    assert.notEqual(await txt("#s0 em"), "");
    console.log("double tap dash", await txt("#s0 em"));
    const c = await p.context().newCDPSession(p);
    const pt = (x, y, id = 1) => ({ x, y, id });
    const touch = (type, ...touchPoints) =>
      c.send("Input.dispatchTouchEvent", { type, touchPoints });
    await touch("touchStart", pt(110, 292));
    await touch("touchMove", pt(111, 222));
    await p.waitForTimeout(210);
    let box = await p.locator("#s1").boundingBox();
    const skill = pt(box.x + box.width / 2, box.y + box.height / 2, 2);
    await touch("touchStart", pt(111, 222), skill);
    await p.waitForTimeout(150);
    assert.notEqual(await txt("#s1 em"), "");
    await snap("twotouch");
    await touch("touchEnd");
    console.log(
      "touch+pull",
      await txt("#s1 em"),
      "score",
      await txt("#score"),
    );
    if (await p.locator(".option").count())
      await p.locator(".option").first().tap();
    await tap("pause");
    await snap("pause");
    assert.ok((await txt(".card")).includes("已暂停"));
    await tap("book");
    await tap("back");
    await tap("resume");
    await p.evaluate(() => metrics.times.splice(0));
    await p.waitForTimeout(5200);
    const stats = await p.evaluate(() => {
      const { times, audio } = metrics;
      let m = times.slice(2),
        n = m.length,
        avg = (k) => Math.round(m.reduce((s, row) => s + row[k], 0) / n);
      const intervals = m
        .slice(1)
        .map((row, i) => row[0] - m[i][0])
        .sort((a, b) => a - b);
      return {
        fps: Math.round(((n - 1) * 1000) / (m.at(-1)[0] - m[0][0])),
        p95:
          Math.round(intervals[Math.floor(intervals.length * 0.95)] * 10) / 10,
        draws: avg(1),
        instanced: avg(2),
        triangles: avg(3),
        audio,
        frames: n,
        resolution: [sea.width, sea.height],
      };
    });
    console.log("Mobile viewport, desktop GPU", stats);
    assert.ok(stats.audio > 4);
    await p.waitForTimeout(1550);
    await snap("survival");
    await p.keyboard.press("e");
    await p.waitForTimeout(150);
    console.log("wave", await txt("#s2 em"));
    assert.notEqual(await txt("#s2 em"), "");
    await p.keyboard.press("Escape");
    await tap("home");
    await p.setViewportSize({ width: 320, height: 568 });
    await snap("miniHome");
    await tap("start");
    await snap("miniGame");
    await p.setViewportSize({ width: 844, height: 390 });
    await snap("landscape");
    await p.keyboard.press("Escape");
    await tap("home");
    await snap("landscapeHome");
    await p.setViewportSize({ width: 1280, height: 720 });
    await snap("wide");
    await p.keyboard.press("Enter");
    await p.keyboard.down("w");
    await p.waitForTimeout(490);
    await p.keyboard.up("w");
    await p.mouse.move(350, 350);
    await p.mouse.down();
    await p.mouse.move(430, 364, { steps: 8 });
    await p.waitForTimeout(480);
    await p.mouse.up();
    await p.keyboard.press("Space");
    await snap("desktop");
    assert.notEqual(await txt("#s0 em"), "");
    await p.keyboard.press("Escape");
    await tap("home");
    const record = await txt(".record b");
    assert.ok(record !== "0");
    await p.reload();
    await p.waitForSelector(".record");
    assert.equal(await txt(".record b"), record);
    console.log("best retained", record);
    assert.deepEqual(failures, []);
    console.log("PASS");
  } catch (e) {
    console.error(e, failures);
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
