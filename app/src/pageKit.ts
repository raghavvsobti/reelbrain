// The ready-made parts the AI builds note pages from: colors, cards, steps, quizzes, timers.
// The AI writes only the content and a picture. This file makes it look good and work every time.

export const PAGE_CSS = `
:root{--top:0px;--dock:104px;--ink:#0b2545;--bg:#e8f7ff;--hero:#1b6fe0;--on:#fff;--c1:#ffe066;--c2:#8ce4ff;--c3:#b6f3c8;--c4:#ffc2d4}
[data-theme=ocean]{--ink:#0b2545;--bg:#e8f7ff;--hero:#1b6fe0;--on:#fff;--c1:#ffe066;--c2:#8ce4ff;--c3:#b6f3c8;--c4:#ffc2d4}
[data-theme=jungle]{--ink:#12351f;--bg:#f1fbe6;--hero:#197a42;--on:#fff;--c1:#ffd84d;--c2:#b8ee7c;--c3:#ffb98a;--c4:#a9e8e0}
[data-theme=berry]{--ink:#3b0a3a;--bg:#fdf0fb;--hero:#a81593;--on:#fff;--c1:#ffd1ec;--c2:#ffe37a;--c3:#c9c4ff;--c4:#a8f0dc}
[data-theme=space]{--ink:#170f3f;--bg:#f1eeff;--hero:#35208f;--on:#fff;--c1:#ffe27a;--c2:#c8bfff;--c3:#8fe3ff;--c4:#ffbde6}
[data-theme=lava]{--ink:#3d1206;--bg:#fff3ea;--hero:#cf340a;--on:#fff;--c1:#ffd166;--c2:#ffb199;--c3:#bde9ff;--c4:#d9f59a}
[data-theme=candy]{--ink:#40133a;--bg:#fff0f6;--hero:#d11a66;--on:#fff;--c1:#ffc9de;--c2:#bfe9ff;--c3:#fff08a;--c4:#d3f8b5}
[data-theme=sunny]{--ink:#3a2600;--bg:#fffbe6;--hero:#ffc51f;--on:#3a2600;--c1:#ffb27a;--c2:#fff08a;--c3:#a8e6ff;--c4:#c6f29a}
[data-theme=mint]{--ink:#06363a;--bg:#e9fbf5;--hero:#0a746f;--on:#fff;--c1:#9df0d0;--c2:#ffe58a;--c3:#ffc4b0;--c4:#c6d8ff}
*{box-sizing:border-box;min-width:0}
html{-webkit-text-size-adjust:100%}
body{margin:0;overflow-x:hidden;font:500 18px/1.5 Fredoka,system-ui,sans-serif}
main{--fill:var(--ink);--onfill:#fff;--card:rgba(255,255,255,.72);--paper:#fff;--sheet:#fff;--tint:#f3f4f7;--line:rgba(0,0,0,.14);background:var(--bg);color:var(--ink);min-height:100vh;overflow-x:hidden;padding-bottom:var(--dock);overflow-wrap:anywhere}
h1,h2,h3,p,ul,ol{margin:0}ul,ol{padding:0;list-style:none}
h1{font-size:clamp(34px,10vw,56px);line-height:1.02;font-weight:700;letter-spacing:-.01em;text-wrap:balance}
h2{font-size:clamp(25px,7vw,36px);line-height:1.1;font-weight:700;margin-bottom:14px;text-wrap:balance}
h3{font-size:20px;line-height:1.2;font-weight:700;margin:16px 0 6px}
p+p{margin-top:10px}a{color:inherit;font-weight:700}
svg{display:block;max-width:100%}
button{font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
:focus-visible{outline:4px solid var(--ink);outline-offset:3px}
.hero{background:var(--hero);color:var(--on);padding:calc(24px + var(--top)) 20px 34px;border-radius:0 0 34px 34px}
.hero>*{max-width:680px;margin-inline:auto}
.hero svg{width:100%;height:auto;max-height:46vh;margin-bottom:14px}
.big{font-size:22px;line-height:1.35;font-weight:500;margin-top:12px}
main>section{max-width:720px;margin:18px auto 0;padding:24px 20px;border-radius:28px;width:calc(100% - 24px)}
.c1{background:var(--c1)}.c2{background:var(--c2)}.c3{background:var(--c3)}.c4{background:var(--c4)}
.steps{counter-reset:s}
.steps li{counter-increment:s;position:relative;padding:4px 0 20px 58px;min-height:52px}
.steps li::before{content:counter(s);position:absolute;left:0;top:0;width:42px;height:42px;border-radius:50%;background:var(--fill);color:var(--onfill);font-weight:700;font-size:21px;display:grid;place-items:center}
.steps li:not(:last-child)::after{content:"";position:absolute;left:19px;top:48px;bottom:4px;width:4px;border-radius:2px;background:var(--ink);opacity:.25}
.list li,.checks li{padding:12px 14px;border-radius:16px;background:var(--card);margin-bottom:8px}
.checks li{display:flex;align-items:center;gap:12px;cursor:pointer;min-height:52px;user-select:none}
.checks li::before{content:"";flex:none;width:28px;height:28px;border-radius:9px;border:3px solid var(--ink);background:var(--paper)}
.checks li.on::before{background:var(--fill) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 13l5 5 9-11'/%3E%3C/svg%3E") center/20px no-repeat}
.checks li.on{opacity:.62;text-decoration:line-through}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:10px}
.stats div{background:var(--card);border-radius:20px;padding:14px;text-align:center}
.stats b{display:block;font-size:clamp(28px,9vw,40px);line-height:1.05;font-weight:700}
.stats span{font-size:16px;line-height:1.25;display:block;margin-top:4px}
.flips{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
.flip{border:0;padding:0;background:none;min-height:132px;perspective:900px;cursor:pointer;display:grid;text-align:center}
.flip>*{grid-area:1/1;display:grid;place-content:center;padding:14px;border-radius:20px;backface-visibility:hidden;-webkit-backface-visibility:hidden;transition:transform .5s;line-height:1.3}
.flip>:first-child{background:var(--fill);color:var(--onfill);font-weight:700;font-size:20px}
.flip>:last-child{background:var(--paper);transform:rotateY(180deg);font-size:17px}
.flip.on>:first-child{transform:rotateY(180deg)}.flip.on>:last-child{transform:rotateY(360deg)}
.bubble{position:relative;background:var(--paper);border-radius:22px;padding:16px 18px;margin:14px 0 18px}
.bubble::after{content:"";position:absolute;left:30px;bottom:-14px;border:8px solid transparent;border-top-color:var(--paper);border-left-color:var(--paper)}
.warn{border:4px dashed var(--ink);border-radius:20px;padding:14px 16px;margin-top:14px;font-weight:600}
.timer{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:62px;margin-top:12px;border:0;border-radius:20px;background:var(--fill);color:var(--onfill);font-size:20px;font-weight:700;cursor:pointer;font-variant-numeric:tabular-nums}
.quiz{background:var(--card);border-radius:20px;padding:16px;margin-top:12px}
.quiz p{font-weight:700;font-size:20px;line-height:1.3;margin-bottom:10px}
.quiz button{display:block;width:100%;min-height:52px;margin-top:8px;padding:10px 16px;border:3px solid var(--ink);border-radius:16px;background:var(--paper);text-align:left;cursor:pointer;color:var(--ink)}
.quiz button.yes{background:#b9f6ca;border-color:#0b6b2e}.quiz button.no{background:#ffd3d3;border-color:#a11;text-decoration:line-through}
.quiz output{display:block;margin-top:10px;font-weight:700}
details{background:var(--paper);border-radius:18px;margin-top:10px;padding:0 16px}
summary{cursor:pointer;min-height:54px;padding:14px 0;font-weight:700}details p{padding-bottom:16px}
table{width:100%;border-collapse:collapse;background:var(--card);border-radius:16px;overflow:hidden}
th,td{padding:10px 12px;text-align:left;border-bottom:2px solid var(--line);vertical-align:top}th{background:var(--fill);color:var(--onfill)}
[data-look=clean],[data-look=magazine]{font:400 17px/1.55 system-ui,Roboto,sans-serif}
[data-look=clean] main,[data-look=magazine] main{--bg:#fff;--c1:#f3f4f7;--c2:#f3f4f7;--c3:#f3f4f7;--c4:#f3f4f7}
[data-look=clean] .hero{background:var(--sheet);color:var(--ink);border-radius:0;padding:calc(22px + var(--top)) 20px 14px;border-bottom:6px solid var(--hero)}
[data-look=clean] h1{font-size:clamp(28px,8vw,42px);line-height:1.08;letter-spacing:-.02em}
[data-look=clean] h2{font-size:21px;letter-spacing:-.01em;margin-bottom:10px}
[data-look=clean] .big{font-size:18px;margin-top:8px}
[data-look=clean] main>section{margin-top:12px;padding:16px;border-radius:14px}
[data-look=clean] :is(.list,.checks) li{background:var(--paper);border-radius:10px;padding:9px 12px;margin-bottom:6px}
[data-look=clean] :is(.stats div,.quiz,table){background:var(--paper);border-radius:10px}[data-look=clean] .stats b{font-size:clamp(23px,7vw,32px)}[data-look=clean] .stats span{font-size:14px}
[data-look=clean] .steps li{padding-left:46px}[data-look=clean] .steps li::before{width:32px;height:32px;font-size:16px}[data-look=clean] .steps li::after{left:14px;top:38px}
[data-look=clean] :is(.flip>*,.timer,.warn,.bubble,details){border-radius:10px}
[data-look=magazine]{font:400 19px/1.65 Georgia,"Noto Serif",serif}
[data-look=magazine] .hero{border-radius:0;padding:0 22px 30px}[data-look=magazine] .hero svg{width:calc(100% + 44px);max-width:none;margin:0 -22px 26px;max-height:none}[data-look=magazine] .hero>h1:first-child{padding-top:calc(34px + var(--top))}
[data-look=magazine] h1{font-size:clamp(38px,11vw,60px);line-height:1;letter-spacing:-.025em}[data-look=magazine] h2{font-size:29px;letter-spacing:-.015em}
[data-look=magazine] main>section{background:none;border-radius:0;width:auto;margin:0 auto;padding:26px 22px 4px}
[data-look=magazine] main>section+section{border-top:1px solid var(--line);margin-top:22px}
[data-look=magazine] .hero+section>p:first-of-type::first-letter{float:left;font-size:3.5em;line-height:.82;padding:6px 10px 0 0;font-weight:700;color:var(--hero)}
[data-look=magazine] :is(.stats div,.list li,.checks li,table,.quiz,details,.bubble){background:var(--tint);border-radius:4px}
[data-look=fun] main{padding-bottom:0}
[data-look=fun] .hero{border-radius:0;padding-bottom:66px}
[data-look=fun] main>section{width:100%;max-width:none;margin:-34px 0 0;padding:34px 20px 68px;border-radius:34px 34px 0 0;position:relative}
[data-look=fun] main>section>*{max-width:680px;margin-left:auto;margin-right:auto}
[data-look=fun] main>section:last-child{padding-bottom:calc(var(--dock) + 24px);min-height:50vh}
.hero.cover{display:flex;flex-direction:column;min-height:100vh;min-height:100svh;padding-top:0;padding-bottom:calc(var(--dock) + 34px)}
.hero.cover svg{width:calc(100% + 40px);max-width:none;height:auto;aspect-ratio:1.05;max-height:52vh;margin:0 -20px 24px;flex:none}
.hero.cover>:not(svg){width:100%}
[data-look=fun] .cover h1{font-size:clamp(36px,11.3vw,68px)}
.cover h1{margin-top:auto}.cover>:last-child{margin-bottom:auto}
[data-look=magazine] .hero.cover{padding-bottom:var(--dock)}[data-look=magazine] .hero.cover svg{width:calc(100% + 44px);margin:0 -22px 24px;max-height:52vh}
/* Dark: the same page at night. Colors stay in the picture, the cover and a tint of each band. */
@supports (color:color-mix(in srgb,red,blue)){
[data-dark]{color-scheme:dark;background:#131118}
[data-dark] main{--fill:var(--hero);--onfill:var(--on);--ink:#f4f0f7;--card:rgba(255,255,255,.09);--paper:rgba(255,255,255,.11);--sheet:#131118;--tint:rgba(255,255,255,.08);--line:rgba(255,255,255,.18);background:#131118}
[data-dark] .c1{background:color-mix(in srgb,var(--c1) 17%,#131118)}[data-dark] .c2{background:color-mix(in srgb,var(--c2) 17%,#131118)}[data-dark] .c3{background:color-mix(in srgb,var(--c3) 17%,#131118)}[data-dark] .c4{background:color-mix(in srgb,var(--c4) 17%,#131118)}
[data-dark]:not([data-look=clean]) .hero{background:color-mix(in srgb,var(--hero) 72%,#131118);color:#fff}
[data-dark][data-look=clean] main>section{background:rgba(255,255,255,.06)}[data-dark][data-look=magazine] main>section{background:none}
[data-dark] .quiz button.yes{background:#1b5a35;border-color:#7be0a0}[data-dark] .quiz button.no{background:#6a2424;border-color:#ff9d9d}
[data-dark] .hero+section>p:first-of-type::first-letter{color:inherit}
}
svg *{transform-box:fill-box;transform-origin:center}
@keyframes bob{50%{transform:translateY(-8px)}}@keyframes spin{to{transform:rotate(360deg)}}@keyframes wiggle{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}@keyframes pulse{50%{transform:scale(1.08)}}
.bob{animation:bob 2.6s ease-in-out infinite}.spin{animation:spin 14s linear infinite}.wiggle{animation:wiggle 2.2s ease-in-out infinite}.pulse{animation:pulse 2s ease-in-out infinite}
.bit{position:fixed;top:-20px;width:12px;height:18px;border-radius:3px;pointer-events:none;z-index:9;animation:drop 2.4s ease-in forwards}@keyframes drop{to{transform:translate(var(--x),110vh) rotate(720deg)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}.bit{display:none}}
`;

// Runs inside the page. The page has no internet, and only this script is allowed to run.
export const PAGE_JS = `
function send(o){var m=JSON.stringify(o);if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(m);else parent.postMessage(m,"*")}
function party(){var c=["#ff5c8a","#ffd23f","#3fc1ff","#5be584","#a06bff","#ff8a3d"];for(var i=0;i<46;i++){(function(i){var b=document.createElement("i");b.className="bit";b.style.left=Math.random()*100+"vw";b.style.background=c[i%6];b.style.animationDelay=Math.random()*.5+"s";b.style.setProperty("--x",(Math.random()*160-80)+"px");document.body.appendChild(b);setTimeout(function(){b.remove()},3200)})(i)}}
function mmss(n){return Math.floor(n/60)+":"+("0"+n%60).slice(-2)}
document.addEventListener("DOMContentLoaded",function(){
  // A page with a picture opens like a poster: the picture runs to the edges and the cover fills the screen.
  var h=document.querySelector(".hero"),pic=h&&h.querySelector("svg");
  if(pic&&document.body.dataset.look!=="clean"){h.insertBefore(pic,h.firstChild);pic.setAttribute("preserveAspectRatio","xMidYMid slice");h.classList.add("cover")}
  document.querySelectorAll(".checks li").forEach(function(l){l.tabIndex=0;l.setAttribute("role","checkbox");l.setAttribute("aria-checked","false")});
  document.querySelectorAll(".timer").forEach(function(t){var s=Math.max(1,Math.min(86400,parseInt(t.dataset.seconds)||60));t.dataset.seconds=s;t.dataset.label=t.textContent.trim()||"Start the timer";t.textContent=t.dataset.label+"  "+mmss(s)});
});
// Tells the app to tuck its bar away on the way down and bring it back on the way up.
var last=0,bar=true;
addEventListener("scroll",function(){
  var y=Math.max(0,scrollY),end=y+innerHeight>document.documentElement.scrollHeight-60,d=y-last;
  if(!end&&y>40&&Math.abs(d)<10)return;
  var want=end||y<=40||d<0;last=y;
  if(want!==bar){bar=want;send({bar:want})}
},{passive:true});
var clocks=new Map();
function timer(t){
  if(clocks.has(t)){clearInterval(clocks.get(t));clocks.delete(t);t.textContent=t.dataset.label+"  "+mmss(+t.dataset.seconds);return}
  var end=Date.now()+t.dataset.seconds*1000;
  function tick(){var n=Math.ceil((end-Date.now())/1000);if(n<=0){clearInterval(clocks.get(t));clocks.delete(t);t.textContent="Time is up!";party()}else t.textContent=mmss(n)+"  Tap to stop"}
  clocks.set(t,setInterval(tick,250));tick();
}
function check(l){l.classList.toggle("on");l.setAttribute("aria-checked",l.classList.contains("on"));var u=l.closest(".checks");if(!u.querySelector("li:not(.on)"))party()}
document.addEventListener("click",function(e){
  var x=e.target;if(!x.closest)return;
  var a=x.closest("a[href]");if(a){e.preventDefault();send({open:a.href});return}
  var l=x.closest(".checks li");if(l)return check(l);
  var f=x.closest(".flip");if(f){f.classList.toggle("on");return}
  var t=x.closest(".timer");if(t)return timer(t);
  var b=x.closest(".quiz button");if(b){
    var q=b.closest(".quiz"),o=q.querySelector("output");if(!o){o=document.createElement("output");q.appendChild(o)}
    if(q.dataset.done)return;
    if(b.hasAttribute("data-right")){b.className="yes";q.dataset.done=1;o.textContent="Yes! You got it.";if(!document.querySelector(".quiz:not([data-done])"))party()}
    else{b.className="no";o.textContent="Not that one. Try again!"}
  }
});
document.addEventListener("keydown",function(e){if(e.key!==" "&&e.key!=="Enter")return;var l=e.target.closest&&e.target.closest(".checks li");if(l){e.preventDefault();check(l)}});
`;
