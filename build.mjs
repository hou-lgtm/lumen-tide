import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const result = await build({
  entryPoints: ["src/main.js"],
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
  legalComments: "inline",
  target: "es2020",
});
const read = (f) => readFileSync(f, "utf8");
const html = read("src/index.html")
  .replace("/*SKIN*/", () => read("src/style.css"))
  .replace("/*BUNDLE*/", () =>
    result.outputFiles[0].text.replaceAll("</script>", "<\\/script>"),
  )
  .replace(
    "<!--LICENSE-->",
    () => "<!--\n" + read("node_modules/three/LICENSE") + "\n-->",
  );
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", html);
const phone = html
  .replace('<html lang="zh-CN">','<html lang="zh-CN" data-phone>')
  .replace('浮光生境 · Lumen Tide v','浮光生境 · 手机横屏试玩 v');
writeFileSync("dist/mobile.html",phone);
console.log("dist/index.html", Buffer.byteLength(html), "bytes");
