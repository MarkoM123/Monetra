import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const files = [
  "./",
  "./index.html",
  "./192.png",
  "./512.png",
  "./mask.png",
  "./app.webmanifest",
  "./privacy.html",
  ...readdirSync("dist/assets").map((x) => "./assets/" + x),
];
writeFileSync(
  "dist/sw.js",
  `
const prefix='finance:'+self.registration.scope+':',key=prefix+'${Date.now()}'
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(${JSON.stringify(files)}))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==key)await caches.delete(k);await clients.claim()})()))
self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith((async()=>{
const cache=await caches.open(key)
return await cache.match(e.request)|| (e.request.mode==='navigate'?await cache.match('./index.html'):fetch(e.request))
})())})
`,
);

if (process.env.VITE_MONETRA_PLAY === "1") {
  const index = readFileSync("dist/index.html", "utf8");
  const play = index.replace("connect-src 'self' https://api.frankfurter.dev", "connect-src 'none'");
  if (play === index) throw new Error("Play CSP not applied");
  writeFileSync("dist/index.html", play);
  writeFileSync("dist/play-channel.txt", "monetra-play\n");
}
