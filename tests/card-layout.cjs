// Render test-only fixtures in memory. No test hooks ship in the HTML.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const output = process.argv[2] || "playtest";
fs.mkdirSync(output, { recursive: true });
const src = f => fs.readFileSync(path.join("src", f), "utf8");
const fixture = `
window.fixture = (view, keys) => {
  if (!world) start();
  world.t = 134.25;
  world.lv = keys[0] === "heart" ? 1 : 2;
  world.choices = keys.map(key => traits.find(t => t.key === key));
  if (view === "evolve") {
    world.state = "evolve";
    evolution();
  } else if (view === "pause") {
    world.state = "play";
    pause();
  } else {
    world.state = view;
    world.cause = "赤镰的扑击";
    finish(view === "won");
  }
};`;
const code = require("esbuild").buildSync({
  stdin: { contents: src("main.js") + fixture, resolveDir: path.resolve("src") },
  write: false, bundle: true, format: "iife"
}).outputFiles[0].text;
const html = src("index.html")
  .replace("/*BUNDLE*/", () => code.replaceAll("</script>", "<\\/script>"))
  .replace("/*SKIN*/", () => src("style.css"));

(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await b.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("http://localhost:8219/", r => r.fulfill({ contentType:"text/html", body:html }));
    await page.goto("http://localhost:8219/");
    await page.click("#start");
    await page.keyboard.down("w");
    await page.waitForTimeout(960);
    await page.keyboard.up("w");
    const pool = ["heart","shield","gill","silk","jet","chain","tide"];
    const examples = [];
    for(let i=0;i<pool.length;i++)
      for(let j=i+1;j<pool.length;j++)
        for(let k=j+1;k<pool.length;k++) examples.push([pool[i],pool[j],pool[k]]);
    const render = (view, keys = []) => page.evaluate(([v, k]) => window.fixture(v,k), [view, keys]);
    const snap = async file => {
      await page.waitForTimeout(330);
      await page.screenshot({path:path.join(output,file+".png")});
    };
    const views = [
      [783,529],[838,738],[1280,800],[320,568],[390,844],[844,390],[609,545],
      [844,390,true],[667,375,true],[568,320,true],[640,280,true],
      [740,300,true],[390,844,true],[320,568,true],[932,430,true],[1024,768,true]
    ];
    for (const [width,height,phone=false] of views) {
      await page.evaluate(phone=>document.documentElement.toggleAttribute("data-phone",phone),phone);
      await page.setViewportSize({width,height});
      await page.evaluate(()=>dispatchEvent(new Event("resize")));
      const tag = (phone?"phone-":"desk-")+width+"x"+height;
      const panels = await page.evaluate(examples => examples.map(keys => {
        window.fixture("evolve",keys);
        const rotated = document.querySelector("#playfield").classList.contains("sideways");
        const rows = Array.from(document.querySelectorAll(".option"),n=>{
          const x = selector => n.querySelector(selector).getBoundingClientRect()[rotated?"top":"left"];
          const overflow = Math.max(...[n,...n.querySelectorAll(".trait-copy,b,small")].map(e=>e.scrollWidth-e.clientWidth));
          return [x("svg"), x("b"), x("small"),overflow,n.clientHeight];
        });
        const card = document.querySelector(".card");
        return {rows,extra:card.scrollHeight-card.clientHeight};
      }),examples);
      console.log(tag, "03 -", panels[0].rows[0], "max scroll",Math.max(...panels.map(p=>p.extra)));
      for (const {rows,extra} of panels) {
        assert.equal(rows.length, 3);
        assert.deepEqual(rows[0], rows[1]);
        assert.deepEqual(rows[1], rows[2]);
        assert.equal(rows[0][1], rows[0][2]);
        assert.equal(rows[0][3], 0);
        if (phone) assert.equal(extra,0,tag+" evolution clipped");
      }
      await render("evolve",examples[0]);
      assert.ok((await page.innerText(".overline")).includes("03"));
      if ([838,609,844,568,390,640].includes(width)) await snap("options-"+tag);
      if (!phone && width===838) {
        await page.locator(".option").nth(1).hover();
        await snap("shield-hover");
      }
      for (const [state,label] of [["won","通关用时"],["lost","生存时间"],["pause","已用时间"]]) {
        await render(state);
        const values = await page.locator(".summary > div").evaluateAll(els=>els.map(el=>[el.innerText,el.scrollWidth-el.clientWidth]));
        assert.ok(values[0][0].includes("2:14") && values[0][0].includes(label));
        assert.ok(values.every(row=>row[1]===0));
        if (phone) {
          const clipped = await page.locator(".card").evaluate(c=>c.scrollHeight-c.clientHeight);
          assert.equal(clipped,0,tag+" "+state+" panel clipped by "+clipped);
          if (width===844 || width===640) await snap(state+"-"+tag);
        }
      }
    }
    await render("evolve", examples[0]);
    await page.locator(".option").first().click();
    await page.waitForSelector(".hud");
    assert.deepEqual(errors, []);
    console.log("PASS", views.length*examples.length,"evolution panels,",views.length*3,"time labels and return to game");
  } finally { await b.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
