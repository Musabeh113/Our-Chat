/* =========================================================
   Animated effects over the app: snow, shooting stars, stars that shine and fade, waves, bubbles,
   petals, fireflies, confetti and a soft aurora. Chosen in «شكلك» (theme.js: applyFx), for this phone only.
   Loaded only for people who chose one.

   One canvas that nothing can touch (pointer-events:none): at the top of the screen under a fade, or over
   the whole screen, thinner. It takes its colours from the look and from what is under it.
   Light on the phone: 30 frames a second at most, fewer pieces on a slow phone, nothing at all in the
   rocket mode, and on phones set to less motion only if it was not picked by hand. It sleeps while the app is hidden, and while a call,
   a picture or a sheet covers the screen (but not the sheet where it is chosen: there it comes over it,
   so that people see what they pick).
   ========================================================= */
var Ambient=(function(){
  var cv=null,cx=null,raf=0,kind='',where='top',fx=null,W=0,H=0,R=1,last=0,since=9,few=false,C=null,asleep=false,probe=null;
  var COVERS='.call-overlay,.lightbox,.vo-viewer,.grp-call-stage.wb-full';
  // the rocket mode stops it. A phone set to less motion is decided in theme.js (fxStopped): an effect picked by hand still plays
  function blocked(){return document.documentElement.classList.contains('rocket')}
  function lite(){return !!window.__slowPhone||(navigator.deviceMemory||8)<=2||(navigator.hardwareConcurrency||8)<=4}
  function rnd(a,b){return a+Math.random()*(b-a)}
  function pick(l){return l[Math.floor(Math.random()*l.length)]}
  function rgb(s){var m=/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/.exec(s||'');return m?[+m[1],+m[2],+m[3],m[4]==null?1:+m[4]]:null}
  function lum(c){return (0.2126*c[0]+0.7152*c[1]+0.0722*c[2])/255}
  function css(c,a){return 'rgba('+c[0]+','+c[1]+','+c[2]+','+(a==null?1:a).toFixed(3)+')'}
  // a colour of the look, as numbers
  function look(name){
    if(!probe){probe=document.createElement('i');probe.style.cssText='position:fixed;width:0;height:0;visibility:hidden';document.body.appendChild(probe)}
    probe.style.color='var('+name+')';return rgb(getComputedStyle(probe).color)||[128,128,128,1];
  }
  // what is under the layer: the first thing with a colour of its own, at the top (or the middle) of the screen
  function under(){
    var y=where==='full'?innerHeight/2:Math.min(H*.35,60),l=document.elementsFromPoint?document.elementsFromPoint(innerWidth/2,y):[];
    for(var i=0;i<l.length;i++){var c=rgb(getComputedStyle(l[i]).backgroundColor);if(c&&c[3]>.5)return c}
    return look('--bg');
  }
  // true when they changed
  function colours(){
    var bg=under(),acc=look('--accent'),saf=look('--saffron'),key=bg.join()+'|'+acc.join()+'|'+saf.join();
    if(C&&C.key===key)return false;
    var dark=lum(bg)<.5;
    C={dark:dark,ink:dark?[255,255,255]:acc,acc:acc,saf:saf,ok:look('--ok'),err:look('--err'),key:key};
    C.glow=sprite(dark?[255,232,150]:saf);C.soft=sprite(C.ink);
    return true;
  }
  // a round glow drawn once, then copied: cheaper than a gradient for each piece in each frame
  function sprite(c){
    var s=document.createElement('canvas');s.width=s.height=64;var g=s.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);
    r.addColorStop(0,css(c,1));r.addColorStop(.25,css(c,.55));r.addColorStop(1,css(c,0));g.fillStyle=r;g.fillRect(0,0,64,64);return s;
  }
  function count(topPer,fullPer,min,max){
    var n=W*H/(where==='full'?fullPer:topPer);if(few)n*=.55;return Math.round(Math.max(min,Math.min(max,n)));
  }
  function fill(n,make){var l=[];for(var i=0;i<n;i++)l.push(make(true));return l}

  /* ---------- the effects: each one makes its pieces, and draws a frame ---------- */
  var KINDS={
    snow:function(){
      function make(all){return {x:rnd(0,W),y:all?rnd(-10,H):rnd(-20,-4),r:rnd(.8,2.6),v:rnd(14,38),ph:rnd(0,6.3),sw:rnd(.6,1.6),a:rnd(.45,.95),rot:rnd(0,1),star:Math.random()<.22}}
      var P=fill(count(1300,7000,16,80),make);
      return function(dt,t){
        cx.strokeStyle=cx.fillStyle=css(C.ink,1);cx.lineCap='round';
        P.forEach(function(p,i){
          p.y+=p.v*dt;p.x+=Math.sin(t*p.sw+p.ph)*10*dt;
          if(p.y>H+6||p.x<-8||p.x>W+8)P[i]=p=make(false);
          cx.globalAlpha=p.a;
          if(p.star){     // a crystal: three lines that turn slowly
            var s=p.r*2.3,a=p.rot+t*.4;cx.lineWidth=.9;cx.beginPath();
            for(var k=0;k<3;k++){var c=Math.cos(a+k*1.047)*s,d=Math.sin(a+k*1.047)*s;cx.moveTo(p.x-c,p.y-d);cx.lineTo(p.x+c,p.y+d)}
            cx.stroke();
          }else{cx.beginPath();cx.arc(p.x,p.y,p.r,0,6.283);cx.fill()}
        });
      };
    },
    meteors:function(){
      var S=fill(count(2400,10000,10,44),function(){return {x:rnd(0,W),y:rnd(0,H),r:rnd(.5,1.3),ph:rnd(0,6.3)}}),M=[],next=.6;
      return function(dt,t){
        cx.fillStyle=css(C.ink,1);
        S.forEach(function(s){cx.globalAlpha=.4+.25*Math.sin(t*1.3+s.ph);cx.beginPath();cx.arc(s.x,s.y,s.r,0,6.283);cx.fill()});
        if((next-=dt)<=0){     // one every two seconds or so, from either side, down and across
          var side=Math.random()<.5?1:-1,ang=rnd(.35,.6);
          M.push({x:side>0?rnd(-20,W*.6):rnd(W*.4,W+20),y:rnd(-20,where==='full'?H*.45:H*.2),dx:Math.cos(ang)*side,dy:Math.sin(ang),v:rnd(420,700),len:rnd(70,150),life:0});
          next=rnd(1.1,3.2)*(few?1.4:1);
        }
        M=M.filter(function(m){
          m.life+=dt;m.x+=m.dx*m.v*dt;m.y+=m.dy*m.v*dt;
          var tx=m.x-m.dx*m.len,ty=m.y-m.dy*m.len,g=cx.createLinearGradient(m.x,m.y,tx,ty),fade=Math.min(1,m.life*5);
          g.addColorStop(0,css(C.ink,.95*fade));g.addColorStop(1,css(C.ink,0));
          cx.globalAlpha=1;cx.strokeStyle=g;cx.lineWidth=1.8;cx.lineCap='round';cx.beginPath();cx.moveTo(m.x,m.y);cx.lineTo(tx,ty);cx.stroke();
          cx.globalAlpha=.9*fade;cx.drawImage(C.soft,m.x-7,m.y-7,14,14);
          return m.x>-200&&m.x<W+200&&m.y<H+200;
        });
      };
    },
    stars:function(){     // each one shines, fades, and comes back somewhere else
      // ph: how far in its life, from 0 to 1 (below 0: it waits a little before it shines again)
      function make(all){return {x:rnd(6,W-6),y:rnd(6,H-6),r:rnd(2.6,5.4),ph:all?rnd(0,1):-rnd(0,.5),d:rnd(1.8,3.6),gold:Math.random()<.4}}
      var P=fill(count(1500,8000,14,56),make);
      return function(dt){
        P.forEach(function(p,i){
          p.ph+=dt/p.d;if(p.ph>=1){P[i]=p=make(false);return}if(p.ph<0)return;
          var a=Math.pow(Math.sin(p.ph*Math.PI),2),r=p.r*(.6+.4*a),c=p.gold?C.saf:C.ink;
          cx.globalAlpha=a*.55;cx.drawImage(p.gold?C.glow:C.soft,p.x-r*2.2,p.y-r*2.2,r*4.4,r*4.4);
          cx.globalAlpha=a;cx.fillStyle=css(c,1);cx.beginPath();     // four points, long and thin
          cx.moveTo(p.x,p.y-r*1.6);cx.quadraticCurveTo(p.x,p.y,p.x+r*1.6,p.y);cx.quadraticCurveTo(p.x,p.y,p.x,p.y+r*1.6);cx.quadraticCurveTo(p.x,p.y,p.x-r*1.6,p.y);cx.quadraticCurveTo(p.x,p.y,p.x,p.y-r*1.6);cx.fill();
        });
      };
    },
    waves:function(){     // always at the top: at the bottom of the screen they would be over the writing
      var L=[{y:.4,a:7,k:1.3,v:.9,al:.42,w:1.6},{y:.5,a:9,k:.9,v:-.6,al:.3,w:2},{y:.6,a:6,k:1.7,v:.45,al:.2,w:1.6}],foam=fill(few?5:10,function(){return {i:Math.floor(rnd(0,3)),x:rnd(0,1),ph:rnd(0,6.3)}});
      var top=Math.min(H,where==='full'?170:H);
      function yAt(l,x,t){return top*l.y+Math.sin(x/W*6.283*l.k+t*l.v)*l.a+Math.sin(x/W*6.283*l.k*2.3-t*l.v*1.7)*l.a*.35}
      return function(dt,t){
        cx.lineCap='round';
        L.forEach(function(l){
          cx.beginPath();for(var x=0;x<=W+8;x+=8){var y=yAt(l,x,t);if(x)cx.lineTo(x,y);else cx.moveTo(x,y)}
          cx.globalAlpha=l.al*.14;cx.lineTo(W+8,yAt(l,W+8,t)+22);cx.lineTo(0,yAt(l,0,t)+22);cx.closePath();cx.fillStyle=css(C.ink,1);cx.fill();
          cx.beginPath();for(x=0;x<=W+8;x+=8){y=yAt(l,x,t);if(x)cx.lineTo(x,y);else cx.moveTo(x,y)}
          cx.globalAlpha=l.al;cx.strokeStyle=css(C.ink,1);cx.lineWidth=l.w;cx.stroke();
        });
        foam.forEach(function(f){var x=((f.x+t*.02*(f.i+1))%1)*W,a=.5+.5*Math.sin(t*2+f.ph);cx.globalAlpha=a*.7;cx.drawImage(C.soft,x-5,yAt(L[f.i],x,t)-5,10,10)});
      };
    },
    bubbles:function(){
      function make(all){return {x:rnd(0,W),y:all?rnd(0,H+10):H+rnd(6,30),r:rnd(2.5,7.5),v:rnd(14,36),ph:rnd(0,6.3),a:rnd(.4,.8)}}
      var P=fill(count(1500,8500,14,46),make);
      return function(dt,t){
        cx.strokeStyle=cx.fillStyle=css(C.ink,1);
        P.forEach(function(p,i){
          p.y-=p.v*dt;p.x+=Math.sin(t*1.5+p.ph)*8*dt;if(p.y<-12)P[i]=p=make(false);
          cx.globalAlpha=p.a;cx.lineWidth=1.1;cx.beginPath();cx.arc(p.x,p.y,p.r,0,6.283);cx.stroke();
          cx.globalAlpha=p.a*.8;cx.beginPath();cx.arc(p.x-p.r*.35,p.y-p.r*.35,p.r*.28,0,6.283);cx.fill();     // the light on it
        });
      };
    },
    petals:function(){     // a drawing of its own: pink in every look
      var PINK=[[255,183,207],[255,159,191],[255,209,224],[244,143,177]];
      function make(all){return {x:rnd(-10,W),y:all?rnd(-10,H):rnd(-24,-6),s:rnd(4.5,8),v:rnd(18,40),h:rnd(10,26),ph:rnd(0,6.3),rot:rnd(0,6.3),vr:rnd(-2,2),c:pick(PINK)}}
      var P=fill(count(1800,9000,12,40),make);
      return function(dt,t){
        P.forEach(function(p,i){
          p.y+=p.v*dt;p.x+=(p.h*.5+Math.sin(t+p.ph)*p.h)*dt;p.rot+=p.vr*dt;if(p.y>H+10||p.x>W+14)P[i]=p=make(false);
          cx.save();cx.translate(p.x,p.y);cx.rotate(p.rot);cx.scale(1,Math.abs(Math.cos(t*1.7+p.ph))*.7+.3);
          cx.globalAlpha=.85;cx.fillStyle=css(p.c,1);cx.beginPath();cx.ellipse(0,0,p.s,p.s*.6,0,0,6.283);cx.fill();cx.restore();
        });
      };
    },
    fireflies:function(){
      var P=fill(count(3600,14000,6,22),function(){return {x:rnd(0,W),y:rnd(0,H),a:rnd(0,6.3),v:rnd(8,20),ph:rnd(0,6.3),s:rnd(.7,1.2)}});
      return function(dt,t){
        P.forEach(function(p){
          p.a+=rnd(-2,2)*dt;p.x+=Math.cos(p.a)*p.v*dt;p.y+=Math.sin(p.a)*p.v*dt;
          if(p.x<-10)p.x=W+10;if(p.x>W+10)p.x=-10;if(p.y<-10)p.y=H+10;if(p.y>H+10)p.y=-10;
          var on=Math.max(0,Math.sin(t*1.6*p.s+p.ph)),sz=10+on*12;
          cx.globalAlpha=.15+on*.75;cx.drawImage(C.glow,p.x-sz/2,p.y-sz/2,sz,sz);
        });
      };
    },
    confetti:function(){     // the colours of the look, and a pink
      var cols=[C.acc,C.saf,C.ok,C.err,[236,112,170]];
      function make(all){return {x:rnd(0,W),y:all?rnd(-10,H):rnd(-24,-6),w:rnd(4,7),h:rnd(2.2,3.6),v:rnd(34,70),ph:rnd(0,6.3),rot:rnd(0,6.3),vr:rnd(-4,4),c:pick(cols)}}
      var P=fill(count(1700,8000,14,50),make);
      return function(dt,t){
        P.forEach(function(p,i){
          p.y+=p.v*dt;p.x+=Math.sin(t*2+p.ph)*14*dt;p.rot+=p.vr*dt;if(p.y>H+10)P[i]=p=make(false);
          cx.save();cx.translate(p.x,p.y);cx.rotate(p.rot);cx.scale(1,Math.cos(t*4+p.ph));
          cx.globalAlpha=.9;cx.fillStyle=css(p.c,1);cx.fillRect(-p.w/2,-p.h/2,p.w,p.h);cx.restore();
        });
      };
    },
    aurora:function(){     // three soft lights that drift slowly: the colours of the look
      var B=[{c:C.acc,ph:0,sp:.11},{c:C.saf,ph:2.1,sp:.08},{c:C.dark?[90,220,200]:C.ok,ph:4.2,sp:.095}].map(function(b){b.img=sprite(b.c);return b});
      return function(dt,t){
        var big=Math.max(W,where==='full'?H*.7:H*2.2),al=where==='full'?(C.dark?.2:.09):(C.dark?.42:.24);
        B.forEach(function(b,i){
          var x=W*(.5+.42*Math.sin(t*b.sp+b.ph)),y=(where==='full'?H*.3:H*.35)+(where==='full'?H*.25:H*.3)*Math.sin(t*b.sp*1.3+b.ph+i),s=big*(.8+.15*Math.sin(t*.2+i));
          cx.globalAlpha=al;cx.drawImage(b.img,x-s/2,y-s/2,s,s);
        });
      };
    }
  };

  /* ---------- the canvas and the clock ---------- */
  function size(){
    if(!cv)return;
    R=Math.min(window.devicePixelRatio||1,few?1:1.5);
    W=cv.clientWidth||innerWidth;H=cv.clientHeight||innerHeight;
    cv.width=Math.round(W*R);cv.height=Math.round(H*R);cx.setTransform(R,0,0,R,0,0);
    C=null;colours();fx=KINDS[kind]();
  }
  // once a second: what covers the screen, and whether the colours under it changed
  function look_around(){
    var prof=document.getElementById('myProfileModal'),profOn=!!(prof&&prof.classList.contains('on'));
    var sheet=Array.prototype.some.call(document.querySelectorAll('.modal-backdrop.on'),function(m){return m!==prof});
    var covered=sheet||Array.prototype.some.call(document.querySelectorAll(COVERS),function(e){return getComputedStyle(e).display!=='none'});
    asleep=covered;cv.classList.toggle('sleep',covered);cv.classList.toggle('over',profOn);
    if(!covered&&colours())fx=KINDS[kind]();
  }
  function frame(now){
    raf=requestAnimationFrame(frame);
    var d=now-last;if(d<31)return;     // 30 frames a second is enough for this, and half the work
    last=now;since+=d/1000;
    if(since>=1){since=0;look_around()}
    if(asleep)return;
    cx.clearRect(0,0,W,H);
    fx(Math.min(d/1000,.1),now/1000);
    cx.globalAlpha=1;
  }
  function run(){if(!raf&&cv&&!document.hidden){last=performance.now();raf=requestAnimationFrame(frame)}}
  function pause(){if(raf){cancelAnimationFrame(raf);raf=0}}
  function start(k,w){
    if(!KINDS[k]||blocked()){stop();return}
    w=w==='full'?'full':'top';
    if(cv&&k===kind&&w===where){look_around();run();return}     // the same one: only the new colours
    few=lite();
    if(!cv){
      cv=document.createElement('canvas');cv.setAttribute('aria-hidden','true');
      cx=cv.getContext('2d');document.body.appendChild(cv);
      addEventListener('resize',onResize);document.addEventListener('visibilitychange',onVis);
    }
    kind=k;where=w;cv.className='fx-layer'+(where==='full'?' full':'');
    since=9;size();look_around();run();
  }
  function stop(){
    pause();kind='';
    if(cv){removeEventListener('resize',onResize);document.removeEventListener('visibilitychange',onVis);cv.remove();cv=cx=null}
    if(probe){probe.remove();probe=null}
  }
  var rsT=0;
  function onResize(){clearTimeout(rsT);rsT=setTimeout(size,150)}
  function onVis(){if(document.hidden)pause();else run()}
  // the rocket mode, a look, dark or light: decide again (theme.js), or only take the new colours
  function again(){if(typeof applyFx==='function')applyFx();else if(blocked())stop()}
  new MutationObserver(function(){if(kind)again()}).observe(document.documentElement,{attributes:true,attributeFilter:['class','data-look','data-app-theme','data-shape']});
  ['(prefers-reduced-motion:reduce)','(prefers-color-scheme:dark)'].forEach(function(q){var m=matchMedia(q);var f=function(){if(kind)again()};if(m.addEventListener)m.addEventListener('change',f);else if(m.addListener)m.addListener(f)});
  return {start:start,stop:stop,kind:function(){return kind},where:function(){return where},kinds:Object.keys(KINDS)};
})();
