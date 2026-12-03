// Usage: node tools/lock.js <quiz.html> <out.html> <PIN> "<Child name>"
// Encrypts the whole quiz page with the child's PIN (AES-GCM, key from PBKDF2-SHA256).
// The published file only holds the locked version, so the questions can't be read or played without the PIN.
const fs = require('fs'); const { webcrypto: c } = require('crypto');
const [src, out, pin, name] = process.argv.slice(2);
if (!src || !out || !/^\d{4}$/.test(pin || '') || !name) { console.error('usage: lock.js quiz.html out.html 1234 "Name"'); process.exit(1); }
const ITER = 300000;
(async () => {
  let page = fs.readFileSync(src, 'utf8');
  // GitHub Pages has no window.storage: keep progress in this device's localStorage instead.
  page = page.replace('<script>', `<script>
if (!window.storage) window.storage = {
  get: async k => { const v = localStorage.getItem(k); return v == null ? null : {key:k, value:v}; },
  set: async (k, v) => { localStorage.setItem(k, v); return {key:k, value:v}; }
};`);
  // Optional per-child report: REPORT_URL, REPORT_TOKEN and REPORT_CHILD (the child's folder) turn on the emailed report.
  if (process.env.REPORT_URL) {
    const rep = {url: process.env.REPORT_URL, token: process.env.REPORT_TOKEN || "", child: process.env.REPORT_CHILD || ""};
    page = page.replace("/*REPORT*/null/*END*/", "/*REPORT*/" + JSON.stringify(rep) + "/*END*/");
  }
  // Optional score report to Todoist: SCORE_URL, SCORE_KEY and SCORE_CHILD (the child's folder).
  // Every finished attempt sends the latest score; the relay writes it on the Todoist task and ticks it off.
  if (process.env.SCORE_URL) {
    const sc = {url: process.env.SCORE_URL, key: process.env.SCORE_KEY || "", child: process.env.SCORE_CHILD || ""};
    const dayM = page.match(/day:\s*(\d+)/), totM = page.match(/\{\s*q:/g);
    sc.day = dayM ? +dayM[1] : 0; sc.total = totM ? totM.length : 0;
    page = page.replace('<script>', `<script>
(function(){const SC=${JSON.stringify(sc)};let last="";
function send(score,total){total=total||SC.total;if(score==null||!SC.url)return;const sig=score+"/"+total+"@"+Date.now();if(sig.slice(0,sig.indexOf("@"))===last&&Date.now()-(window.__scT||0)<5000)return;last=sig.slice(0,sig.indexOf("@"));window.__scT=Date.now();
const body=JSON.stringify({key:SC.key,child:SC.child,day:SC.day,score:+score,total:+total});
try{if(navigator.sendBeacon&&navigator.sendBeacon(SC.url,new Blob([body],{type:"text/plain"})))return}catch(e){}
try{fetch(SC.url,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain"},body})}catch(e){}}
window.quizDone=send;
function pick(o,ks){for(const k of ks)if(o&&typeof o[k]==="number")return o[k];}
const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){orig.apply(this,arguments);
try{if(/-done$/.test(k)){const o=JSON.parse(v);const s=pick(o,["score","right","correct","stars","s"]);if(s!=null)send(s,pick(o,["total","count","n","of"]));}}catch(e){}};
})();`);
  }
  const km = page.match(/const KEY = "([^"]+)" \+ QUIZ\.date/), dm = page.match(/date: "(\d{4}-\d{2}-\d{2})"/);
  const doneKey = km && dm ? km[1] + dm[1] + "-done" : "";
  const salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
  const base = await c.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  const key = await c.subtle.deriveKey({name:'PBKDF2', salt, iterations: ITER, hash:'SHA-256'}, base, {name:'AES-GCM', length:256}, false, ['encrypt']);
  const ct = new Uint8Array(await c.subtle.encrypt({name:'AES-GCM', iv}, key, new TextEncoder().encode(page)));
  const b64 = u => Buffer.from(u).toString('base64');
  const esc = s => s.replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
  const shell = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(name)}'s Bible Quiz</title>
<style>
:root{--bg:#F6F3FB;--card:#fff;--ink:#2B2340;--muted:#6E6487;--line:#E2DAF0;--accent:#5B3A8C;--bad:#C2453D}
@media (prefers-color-scheme:dark){:root{--bg:#1A1724;--card:#252033;--ink:#F1ECFA;--muted:#B5ABCB;--line:#3A3350;--accent:#C7A8F2;--bad:#F08A80}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font-family:ui-rounded,"SF Pro Rounded","Nunito","Trebuchet MS",system-ui,sans-serif}
.box{background:var(--card);border:2px solid var(--line);border-radius:24px;padding:26px 22px;width:min(360px,92vw);text-align:center}
h1{font-size:1.7rem;margin:0 0 4px;color:var(--accent)}p{margin:0 0 16px;color:var(--muted);font-size:1.1rem}
.dots{display:flex;justify-content:center;gap:14px;margin:0 0 18px}.dot{width:20px;height:20px;border-radius:50%;border:3px solid var(--accent)}.dot.on{background:var(--accent)}
.pad{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.pad button{font:inherit;font-size:1.8rem;font-weight:800;padding:14px 0;border-radius:16px;border:2px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer}
.pad button:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.done{display:none;margin:0 0 16px;padding:10px 14px;border-radius:14px;background:#E3F4EA;color:#2F8F5B;font-weight:800;font-size:1.1rem}@media (prefers-color-scheme:dark){.done{background:#1E3A2B;color:#6FD39B}}
.honest{color:var(--ink);font-weight:800;margin:0 0 12px}
.msg{min-height:1.5em;margin-top:14px;font-weight:800;color:var(--bad)}
</style></head><body><div class="box">
<h1>${esc(name)}'s Bible Quiz</h1><div class="done" id="done" role="status"></div><p class="honest">🙏 Do the quiz on your own.<br>You are under God's CCTV! 👀</p><p>Type your secret number</p>
<div class="dots" aria-hidden="true"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="dot"></span></div>
<div class="pad">${[1,2,3,4,5,6,7,8,9].map(n=>`<button data-n="${n}">${n}</button>`).join('')}<button data-x="del" aria-label="Delete">⌫</button><button data-n="0">0</button><span></span></div>
<div class="msg" id="msg" role="status"></div></div>
<script>
const D={salt:"${b64(salt)}",iv:"${b64(iv)}",ct:"${b64(ct)}",it:${ITER}};
const u=s=>Uint8Array.from(atob(s),ch=>ch.charCodeAt(0));
const SK="quiz-pin-"+location.pathname.replace(/[^/]*$/,"");
let pin="";
function dots(){document.querySelectorAll(".dot").forEach((d,i)=>d.classList.toggle("on",i<pin.length));}
async function tryPin(p){
  try{const b=await crypto.subtle.importKey("raw",new TextEncoder().encode(p),"PBKDF2",false,["deriveKey"]);
    const k=await crypto.subtle.deriveKey({name:"PBKDF2",salt:u(D.salt),iterations:D.it,hash:"SHA-256"},b,{name:"AES-GCM",length:256},false,["decrypt"]);
    const html=new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:u(D.iv)},k,u(D.ct)));
    try{sessionStorage.setItem(SK,p)}catch(e){}
    document.open();document.write('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+document.title+'</title></head><body>'+html+'</body></html>');document.close();return true;
  }catch(e){return false}
}
document.querySelector(".pad").addEventListener("click",async e=>{
  const b=e.target.closest("button");if(!b)return;
  if(b.dataset.x){pin=pin.slice(0,-1);dots();return}
  if(pin.length>=4)return;pin+=b.dataset.n;dots();document.getElementById("msg").textContent="";
  if(pin.length===4){if(!(await tryPin(pin))){document.getElementById("msg").textContent="That's not your number. Try again!";pin="";setTimeout(dots,300)}}
});
try{const r=JSON.parse(localStorage.getItem(${JSON.stringify(doneKey)})||"null");if(r){const d=document.getElementById("done");d.textContent="✅ Completed!";d.style.display="block";}}catch(e){}
(async()=>{let p=null;try{p=sessionStorage.getItem(SK)}catch(e){}if(p)await tryPin(p)})();
</script></body></html>`;
  fs.writeFileSync(out, shell);
  console.log('locked', out);
})();
