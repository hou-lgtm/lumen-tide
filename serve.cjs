// LAN-only launcher, no directory listing or access to project sources.
const http = require("node:http"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const port = 8731;
// Only a local command in this checkout can request a graceful shutdown.
// No HTTP control endpoint is exposed.
const stopFile = path.join(__dirname, ".lumen-stop");
if (process.argv.includes("--stop")) {
  if (!fs.existsSync(stopFile))
    fs.writeFileSync(stopFile, "Lumen Tide local server stop signal", {
      flag: "wx",
    });
  if (
    fs.readFileSync(stopFile, "utf8") !== "Lumen Tide local server stop signal"
  )
    throw Error("Unexpected stop file contents");
  fs.utimesSync(stopFile, new Date(), new Date());
  console.log("Local stop requested.");
  process.exit(0);
}
const boot = Date.now();
setInterval(() => {
  try {
    const info = fs.statSync(stopFile, { throwIfNoEntry: false });
    if (
      info?.mtimeMs > boot &&
      fs.readFileSync(stopFile, "utf8") ===
        "Lumen Tide local server stop signal"
    ) {
      for (const h of servers) h.close();
      console.log("LAN server stopped.");
      process.exit(0);
    }
  } catch {}
}, 600).unref();
const isLocal = (ip) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const entries = Object.entries(os.networkInterfaces())
  .filter(
    ([n]) => !/virtual|tun\d*|wsl|vpn|proxy|vmware|vbox|docker|蓝牙/i.test(n),
  )
  .sort(
    ([a], [b]) =>
      Number(/wi-?fi|wlan|无线/i.test(b)) - Number(/wi-?fi|wlan|无线/i.test(a)),
  );
const net = entries
  .flatMap(([, list]) => list)
  .find((n) => n.family === "IPv4" && !n.internal && isLocal(n.address));
const hosts = ["127.0.0.1", ...(net ? [net.address] : [])];
const toBits = (addr) =>
  addr.split(".").reduce((acc, n) => (acc << 8) | Number(n), 0);
const file = path.join(__dirname, "dist", "index.html");
const servers = [];
for (const host of hosts) {
  const s = http.createServer((req, res) => {
    const addr = req.socket.remoteAddress;
    if (
      addr !== "127.0.0.1" &&
      (!net ||
        ((toBits(net.address) ^ toBits(addr)) & toBits(net.netmask)) !== 0)
    ) {
      res.writeHead(403);
      return res.end();
    }
    if (
      !["GET", "HEAD"].includes(req.method) ||
      !["/", "/index.html"].includes(req.url.split("?")[0])
    ) {
      res.writeHead(404);
      return res.end();
    }
    try {
      const html = fs.readFileSync(file);
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Length": html.length,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      });
      res.end(req.method === "HEAD" ? undefined : html);
    } catch {
      res.writeHead(503);
      res.end("Missing dist/index.html");
    }
  });
  servers.push(s);
  s.on("error", (err) => {
    console.error(err.code, host, port);
    process.exitCode = 1;
    for (const h of servers) h.close();
  });
  s.listen(port, host, () => {
    const url = "http://" + host + ":" + port + "/";
    console.log(url);
    if (host !== "127.0.0.1")
      try {
        require("qrcode").toString(
          url,
          { type: "terminal", small: true },
          (err, qr) => {
            if (!err) console.log(qr);
          },
        );
      } catch {}
  });
}
