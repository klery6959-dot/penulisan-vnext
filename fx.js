/* FX — lapisan animasi Story Projek.
   GSAP  : transisi skrin, stagger senarai/kandungan, intro log masuk, goncang ralat, ikon toolbar.
   Motion: spring sheet/menu/toast/toolbar, scrim, kesan tekan butang.
   Kalau pustaka gagal dimuat (cth. offline kali pertama) atau pengguna pilih "kurangkan gerakan",
   semua fungsi diam-diam tidak buat apa-apa dan app berfungsi seperti biasa. */
(function(){
"use strict";
var G=window.gsap,M=window.Motion||{},A=M.animate,ST=M.stagger;
var rmq=window.matchMedia?window.matchMedia("(prefers-reduced-motion: reduce)"):{matches:false};
function gOk(){return !!G&&!rmq.matches}
function mOk(){return typeof A==="function"&&!rmq.matches}
function $(i){return document.getElementById(i)}
function arr(x){return Array.prototype.slice.call(x||[])}
function vis(sel,root,n){return arr((root||document).querySelectorAll(sel)).slice(0,n||999)}
function stg(d,s){return ST?ST(d,{startDelay:s||0}):function(i){return (s||0)+i*d}}
var CLR="transform,opacity";
if(G||A)document.documentElement.classList.add("fx");

var FX=window.FX={skip:false};

/* ---------- Motion: pembantu ---------- */
function stop(el){(el._c||[]).forEach(function(c){try{c.stop()}catch(e){}});el._c=[]}
function run(el,kf,opt){
  return new Promise(function(res){
    var c;try{c=A(el,kf,opt)}catch(e){res();return}
    if(el instanceof Element)(el._c=el._c||[]).push(c);
    try{c.then(res)}catch(e){res()}
  });
}
function reset(el){el.style.transform="";el.style.opacity=""}

/* ---------- Motion: masuk (dipanggil oleh MutationObserver bila "hide" ditanggalkan) ---------- */
function pop(el){
  if(!mOk())return;
  var id=el.id;stop(el);
  if(id==="ov"){
    var sc=!$("sh").classList.contains("hide");
    el.style.background=sc?"rgba(0,0,0,.34)":"";
    if(sc)run(el,{opacity:[0,1]},{duration:.22});
    return;
  }
  if(id==="mn"){
    el.style.transformOrigin="top right";
    run(el,{opacity:[0,1]},{duration:.14});
    run(el,{scale:[.88,1],y:[-10,0]},{type:"spring",stiffness:560,damping:30});
    run(arr(el.children),{opacity:[0,1],x:[10,0]},{duration:.24,delay:stg(.03,.05)});
    return;
  }
  if(id==="tb"){
    var L=el.classList.contains("left");
    run(el,{opacity:[0,1]},{duration:.18});
    run(el,{x:[L?-36:36,0]},{type:"spring",stiffness:420,damping:30});
    return;
  }
  if(id==="sh"&&el.classList.contains("ask")){
    run(el,{opacity:[0,1]},{duration:.16});
    run(el,{y:[-26,0],scale:[.94,1]},{type:"spring",stiffness:460,damping:30});
    return;
  }
  run(el,{y:["100%","0%"]},{type:"spring",stiffness:380,damping:38,mass:.9}).then(function(){if(!el._x)el.style.transform=""});
  if(id==="sh")run(vis("button",el),{opacity:[0,1],y:[12,0]},{duration:.24,delay:stg(.03,.1)});
}

function watch(){
  var mo=new MutationObserver(function(recs){
    var seen=[];
    recs.forEach(function(r){
      var el=r.target;
      if(el.classList.contains("hide")||seen.indexOf(el)>=0)return;
      if((r.oldValue||"").split(/\s+/).indexOf("hide")<0)return;
      seen.push(el);el._x=0;pop(el);
    });
  });
  ["ov","mn","fp","sh","tb"].forEach(function(id){
    var el=$(id);if(el)mo.observe(el,{attributes:true,attributeFilter:["class"],attributeOldValue:true});
  });
}

/* ---------- Motion: keluar lembut (klik luar / Escape / Siap) ---------- */
FX.close=function(finish){
  if(!mOk()){finish();return}
  var els=["mn","fp","sh"].map($).filter(function(e){return e&&!e.classList.contains("hide")}),ov=$("ov");
  if(!els.length){finish();return}
  var all=[],fin=false;
  function end(){
    if(fin)return;fin=true;finish();
    els.forEach(reset);ov.style.opacity="";ov.style.background="";
  }
  els.forEach(function(el){
    stop(el);el._x=1;
    if(el.id==="mn")all.push(run(el,{opacity:[1,0],scale:[1,.92],y:[0,-6]},{duration:.14}));
    else if(el.id==="sh"&&el.classList.contains("ask"))all.push(run(el,{opacity:[1,0],y:[0,-14],scale:[1,.96]},{duration:.15}));
    else all.push(run(el,{y:["0%","100%"]},{duration:.2,ease:[.4,0,1,1]}));
  });
  if(ov.style.background){stop(ov);all.push(run(ov,{opacity:[1,0]},{duration:.16}))}
  Promise.all(all).then(end);
  setTimeout(end,450);
};

/* ---------- Motion: toast ---------- */
FX.toastIn=function(t){
  if(!mOk())return;stop(t);
  run(t,{opacity:[0,1]},{duration:.18});
  run(t,{y:[18,0],scale:[.92,1]},{type:"spring",stiffness:520,damping:26});
};
FX.toastOut=function(t,done){
  if(!mOk()){done();return}
  stop(t);
  run(t,{opacity:[1,0],y:[0,10]},{duration:.16}).then(function(){done();if(!t.classList.contains("show"))reset(t)});
};

/* ---------- Motion: kesan tekan ---------- */
var PSEL=".ib,.row .main,#fab,#tabs button,#seg button,#tb button,#mn button,#sh button,#fp button,#empty button,#ago,#asw,#chips button";
var down=null;
function release(){
  if(!down)return;
  var el=down;down=null;stop(el);
  run(el,{scale:[null,1]},{type:"spring",stiffness:520,damping:17}).then(function(){if(down!==el)el.style.transform=""});
}
function pressInit(){
  document.addEventListener("pointerdown",function(e){
    if(!mOk())return;
    var el=e.target.closest&&e.target.closest(PSEL);
    if(!el||el.disabled)return;
    if(down&&down!==el)release();
    down=el;stop(el);
    var s=el.matches(".row .main")?.985:el.matches("#mn button,#sh button")?.97:.92;
    run(el,{scale:s},{duration:.1,ease:"easeOut"});
  },{passive:true});
  ["pointerup","pointercancel"].forEach(function(t){document.addEventListener(t,release,{passive:true})});
}

/* ---------- GSAP: skrin ---------- */
FX.screen=function(el,dir){
  if(!gOk())return false;
  G.killTweensOf(el);
  var tl=G.timeline({defaults:{ease:"power3.out"}});
  tl.fromTo(el,{opacity:0,x:dir?dir*30:0,y:dir?0:14},{opacity:1,x:0,y:0,duration:.42,clearProps:CLR},0);
  if(el.id==="lst"){
    tl.from($("lt"),{y:12,opacity:0,duration:.45,clearProps:CLR},.05);
    var tb=vis("#tabs button",el);
    if(tb.length)tl.from(tb,{y:8,opacity:0,scale:.9,duration:.35,stagger:.035,clearProps:CLR},.1);
    var rows=vis(".row,.none",el,14);
    if(rows.length)tl.from(rows,{y:18,opacity:0,duration:.45,stagger:.05,clearProps:CLR},.12);
    tl.from($("fab"),{y:30,opacity:0,scale:.8,duration:.55,ease:"back.out(1.8)",clearProps:CLR},.28);
  }else{
    tl.from(vis("#hd > *",el),{y:-10,opacity:0,duration:.35,stagger:.05,clearProps:CLR},.08);
    var c=vis("#empty:not(.hide) > *",el).concat(vis("#view:not(.hide) > *",el,12));
    if(c.length)tl.from(c,{y:16,opacity:0,duration:.45,stagger:.045,clearProps:CLR},.14);
    if(!$("meta").classList.contains("hide"))tl.from($("meta"),{opacity:0,duration:.4,clearProps:CLR},.45);
  }
  return true;
};
FX.rows=function(){
  if(!gOk())return;
  var r=vis("#lb .row,#lb .none",document,14);
  if(r.length)G.from(r,{y:14,opacity:0,duration:.35,stagger:.035,ease:"power3.out",clearProps:CLR,overwrite:"auto"});
};
FX.mode=function(m,empty){
  if(!gOk()||FX.skip)return;
  var E=$("ed"),V=$("view");
  if(m==="raw")G.fromTo(E,{opacity:0,y:10},{opacity:1,y:0,duration:.28,ease:"power2.out",clearProps:CLR});
  else if(m==="view"){
    var k=empty?vis("#empty > *"):vis("#view > *",document,10);
    if(k.length)G.from(k,{y:10,opacity:0,duration:.3,stagger:.03,ease:"power2.out",clearProps:CLR});
  }
};

/* ---------- GSAP: log masuk ---------- */
function splitTitle(h){
  if(h._s)return;h._s=1;
  var t=h.textContent;h.setAttribute("aria-label",t);h.textContent="";
  t.split("").forEach(function(ch){
    var s=document.createElement("span");s.setAttribute("aria-hidden","true");
    s.style.display="inline-block";s.textContent=ch===" "?" ":ch;h.appendChild(s);
  });
}
FX.auth=function(){
  if(!gOk())return;
  var a=$("auth"),h=a.querySelector("h1");
  splitTitle(h);
  var tl=G.timeline({defaults:{ease:"power3.out"}});
  tl.from(a,{opacity:0,duration:.35,clearProps:CLR},0);
  tl.from(h.children,{y:36,opacity:0,rotation:6,duration:.6,stagger:.035,ease:"back.out(2)",clearProps:CLR},.05);
  tl.from(vis(".ac p,.ac input,.ac #ago,.ac #asw",a),{y:20,opacity:0,duration:.5,stagger:.07,clearProps:CLR},.25);
};
FX.shake=function(el){
  if(!gOk())return;
  G.killTweensOf(el);
  G.to(el,{keyframes:[{x:-10,duration:.08},{x:9,duration:.08},{x:-6,duration:.08},{x:4,duration:.08},{x:0,duration:.08}],ease:"power1.inOut",clearProps:"transform"});
  G.fromTo($("aerr"),{opacity:0,y:-6},{opacity:1,y:0,duration:.3,clearProps:CLR});
};

/* ---------- toolbar penyunting ---------- */
FX.tbToggle=function(open,left){
  if(gOk())G.fromTo($("tbT"),{rotation:-120,scale:.5},{rotation:0,scale:1,duration:.45,ease:"back.out(2)",clearProps:"transform"});
  if(open&&mOk())run(arr($("tbB").children),{opacity:[0,1],x:[left?-14:14,0]},{duration:.22,delay:stg(.02)});
};

function init(){watch();pressInit()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
