// Check the actual HTML offline, including the fallback when native locks fail.
// Observe joystick arcs in the effects canvas. The game has no test API.
const {chromium} = require("playwright-core");
const {pathToFileURL} = require("node:url");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const out = process.argv[2] || "playtest";
const phone = process.argv[3] || "dist/mobile.html";
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    for (const [file,portrait] of [[phone,true],[phone,false],["dist/index.html",true]]) {
      const width = portrait ? 390 : 844, height = portrait ? 844 : 390;
      const p=await browser.newPage({viewport:{width,height},offline:true,isMobile:true,hasTouch:true,deviceScaleFactor:2});
      const errors=[];
      p.on("pageerror", e=>errors.push(e.message));
      p.on("request", r=>{if (/^https?:/.test(r.url())) errors.push(r.url());});
      p.setDefaultTimeout(4500);
      await p.addInitScript(()=>{
        Object.defineProperty(window,"localStorage",{get(){throw Error("storage denied")}});
        screen.orientation.lock=async()=>{throw new DOMException("Not allowed")};
        const proto=CanvasRenderingContext2D.prototype, arc=proto.arc;
        proto.arc=function(x,y,r,...args){
          if(this.canvas.id==="fx" && r===20) window.knob=[x,y];
          return arc.call(this,x,y,r,...args);
        };
      });
      await p.goto(pathToFileURL(path.resolve(file)).href);
      const tap=async action=>p.locator('[data-action="'+action+'"]').first().tap();
      await p.waitForSelector("#start");
      assert.equal(await p.innerText(".build-number"),"v0.1.2");
      const check=async sideways=>{
        await p.waitForFunction(rot=>{
          const f=document.querySelector("#playfield");
          return f.classList.contains("sideways")===rot && f.offsetWidth===844 && f.offsetHeight===390;
        },sideways);
        const bounds=await p.evaluate(()=>Array.from(document.querySelectorAll("canvas"),c=>{
          const b=c.getBoundingClientRect();
          return [b.x,b.y,b.width,b.height,Math.abs(c.width/c.height-844/390)<.005];
        }));
        assert.deepEqual(bounds,Array(2).fill([0,0,sideways?390:844,sideways?844:390,true]));
      };
      await check(portrait);
      const cdp=await p.context().newCDPSession(p);
      const touch=(type,...touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
      const point=(x,y)=>portrait?{x:390-y,y:x,id:1}:{x,y,id:1};
      await tap("book");
      await touch("touchStart",point(236,296));
      for(let i=1;i<=8;i++) await touch("touchMove",point(236,296-i*23));
      await touch("touchEnd");
      await p.waitForTimeout(200);
      const scroll=await p.locator(".book-card").evaluate(c=>c.scrollTop);
      assert.ok(scroll>55,"swipe should reveal the rest of the field guide: "+scroll);
      await p.locator(".book-card .primary").tap();
      await tap("start");
      await check(portrait);
      await touch("touchStart",point(137,260));
      for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){
        await touch("touchMove",point(137+dx*49,260+dy*49));
        await p.waitForFunction(([x,y])=>window.knob && Math.hypot(knob[0]-x,knob[1]-y)<1,[137+39*dx,260+39*dy]);
      }
      const btn=await p.locator("#s1").boundingBox();
      await touch("touchStart",point(88,260),{x:btn.x+btn.width/2,y:btn.y+btn.height/2,id:2});
      await p.waitForFunction(()=>document.querySelector("#s1 em")?.textContent);
      await p.screenshot({scale:"css",path:path.join(out,portrait?"lock.png":"native.png")});
      await touch("touchEnd");
      await tap("pause");
      const stamp=await p.innerText(".summary");
      await p.setViewportSize({width:height,height:width});
      await check(!portrait);
      assert.equal(await p.innerText(".summary"),stamp);
      await tap("resume");
      await tap("skill0");
      await p.waitForFunction(()=>document.querySelector("#s0 em")?.textContent);
      assert.deepEqual(errors,[]);
      console.log("PASS",path.basename(file),width+"x"+height,"scroll",scroll,"4 directions, multi-touch, rotate, resume, dash, offline");
      await p.close();
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1})
