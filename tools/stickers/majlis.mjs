/* The pack «ملصقات المجلس». Its names and words are in addons/stickers/<version>/pack.json, and make.mjs turns the drawings into pictures.
   Only a part of each drawing moves, so the file stays small. */
import {C,TAU,F,W,ease,seg,back,path,line,circle,oval,at,face,heart,star,spark,drop,puff,word,dalla,finjan,tamra,arm} from './draw.mjs';
const S=(t,k=1,p=0)=>Math.sin(TAU*(t*k+p)),A=x=>Math.abs(x);
const float=(t,p)=>{const q=(t+p)%1;return [q,Math.sin(Math.PI*q)]};
let id=0;const clipTo=(d,...c)=>{const n='m'+(++id);return `<clipPath id="${n}"><path d="${d}"/></clipPath><g clip-path="url(#${n})">${c.join('')}</g>`};
const ring=(cx,cy,r)=>F`M${cx-r},${cy} A${r},${r} 0 1 1 ${cx+r},${cy} A${r},${r} 0 1 1 ${cx-r},${cy} Z`;

const hala=t=>{const w=S(t,2)*15,b=A(S(t)),e=[104,-74],h=[e[0]+30*Math.cos((-62+w)*Math.PI/180),e[1]+30*Math.sin((-62+w)*Math.PI/180)];
  return dalla({x:148,y:232,k:.93,r:-3,lid:[5+3*b,-9-9*b,9+9*b],face:{eyes:'happy',mouth:'open',y:-64},armL:'M-68,-66 Q-96,-62 -98,-44',handL:[-98,-43],armR:F`M68,-60 Q92,-56 ${e[0]},${e[1]} L${h[0]},${h[1]}`,handR:h,
    front:line(F`M${h[0]+22},${h[1]-14} q8,8 7,20`,C.ink,4.5,F` opacity="${.35+.65*A(S(t,2,.25))}"`)+line(F`M${h[0]-22},${h[1]-16} q-7,5 -9,14`,C.ink,4.5,F` opacity="${.35+.65*A(S(t,2))}"`)})
    +word('هلا وغلا',160,312,250,{fill:C.cream,under:C.creamD})};

const sabah=t=>{const X=160,Y=232,k=1.32,up=4*S(t),sy=Y-69*k,rays=[...Array(12)].map((_,i)=>at(X,sy-30+up,{r:i*30+t*30},path('M-8,-66 L0,-92 L8,-66 Z','#ffb52e',{w:4.5}))).join('');
  const above=F`M0,-20 L320,-20 L320,${sy} L${X+36*k},${sy} A${36*k},${7*k} 0 0 1 ${X-36*k},${sy} L0,${sy} Z`;
  const sun=clipTo(above,rays,circle(X,sy-30+up,57,'#ffc93c'),line(F`M${X-40},${sy-46+up} Q${X-34},${sy-66+up} ${X-14},${sy-74+up}`,'#ffe9a0',8),face({x:X,y:sy-46+up,k:.95,gap:20,eyes:'closed',mouth:'smile'}));
  return finjan({x:X,y:Y,k,face:{eyes:'happy',mouth:'open',y:-37},armL:'M-37,-34 Q-60,-38 -62,-56',handL:[-62,-58],armR:'M37,-34 Q60,-38 62,-56',handR:[62,-58]})+sun+line(F`M${X-36*k},${sy} A${36*k},${7*k} 0 0 0 ${X+36*k},${sy}`,C.coffeeL,3.4)
    +word('صباح الخير',160,314,276,{fill:'#ffd34d',under:'#e8a01f'})};

const layl=t=>{const z=(p,x)=>{const [q,o]=float(t,p);return at(216+x+q*44,118-q*74,{k:.5+q*.7,op:Math.min(1,o*1.5)},path('M-11,-12 L11,-12 L-9,12 L12,12',"none",{w:15,s:C.ink}),path('M-11,-12 L11,-12 L-9,12 L12,12','none',{w:7.5,s:C.white}))};
  const moon='M118,-96 A128,128 0 1 1 -96,96 A104,104 0 1 0 118,-96 Z';
  const cap=path('M-24,-90 C-26,-112 -10,-124 8,-122 C28,-120 44,-104 52,-84 C34,-96 30,-90 22,-88 Z',C.teal)+line('M-12,-104 Q2,-112 16,-108','#7fdcd3',5)+circle(53,-82,8.5,C.white)+F`<rect x="-28" y="-97" width="54" height="13" rx="6.5" fill="${C.white}" stroke="${C.ink}" stroke-width="4.5"/>`;
  return star(62,64,15+2*S(t),C.moon,{w:4.5})+star(178,52,11-2*S(t),C.moon,{w:4.5})+star(108,32,9+1.5*S(t,1,.3),C.moon,{w:4})
    +at(150,170,path('M52,-128 A134,134 0 1 1 -120,58 A110,110 0 0 0 52,-128 Z',C.moon,{a:' transform="rotate(38)"'}),line('M-62,104 Q-20,124 34,112','#fff3bd',8),
      tamra({x:22,y:62,k:1.16,r:-62,face:{eyes:'closed',mouth:'small',y:-56},armL:null,armR:null,front:cap+path('M-41,-36 Q-20,-46 0,-41 Q22,-36 41,-42 L44,4 Q20,14 0,9 Q-22,4 -44,12 Z','#5b9be6')+clipTo('M-41,-36 Q-20,-46 0,-41 Q22,-36 41,-42 L44,4 Q20,14 0,9 Q-22,4 -44,12 Z',line('M-46,-24 Q-20,-34 0,-29 Q22,-24 46,-30','#ffffff',5),[[-24,-10],[2,-14],[26,-8],[-8,2],[16,4]].map(([a,b])=>star(a,b,5,'#ffe27a',{s:null})).join(''))+path('M-41,-36 Q-20,-46 0,-41 Q22,-36 41,-42 L44,4 Q20,14 0,9 Q-22,4 -44,12 Z','none')+circle(-20,-41,7.6,C.date,{w:4.4})+circle(20,-39,7.6,C.date,{w:4.4})}))
    +z(0,0)+z(.34,4)+z(.67,-2)};

const jumaa=t=>{const arch='M52,300 L52,132 C52,86 104,60 160,18 C216,60 268,86 268,132 L268,300 Z',tw=(x,y,r,p)=>spark(x,y,r*(.75+.35*S(t,1,p)),C.moon);
  return path(arch,C.teal,{w:6})+clipTo(arch,path('M52,300 L52,132 C52,86 104,60 160,18 L160,8 L40,0 L40,300 Z','#1fb5a9',{s:null}),
      path('M40,310 L40,232 L66,232 L66,176 Q74,160 82,176 L82,232 L108,232 Q108,176 160,150 Q212,176 212,232 L238,232 L238,176 Q246,160 254,176 L254,232 L290,232 L290,310 Z','#0c6660',{s:null}),
tw(98,122,11,0),tw(222,118,9,.3),tw(124,92,7,.6),tw(198,86,8,.8),tw(74,150,6,.5),tw(246,152,6,.1))
    +path(arch,'none',{w:6})+line('M66,292 L66,136 C66,96 112,74 160,37 C208,74 254,96 254,136 L254,292',C.goldL,3.6)
    +at(160,104,{r:-18+4*S(t)},path('M10,-26 A27,27 0 1 0 24,14 A21,21 0 1 1 10,-26 Z',C.moon,{w:4.5}))
    +word('جمعة',160,216,180,{fill:C.cream,under:C.creamD,w:14})+word('مباركة',160,306,214,{fill:C.goldL,under:C.goldD,w:14})};

const gahwa=t=>{const b=S(t,2),wob=2*S(t,2,.2),X=86,k=.98,rr=-26,hx=236,hy=272,a=rr*Math.PI/180,tx=-105*k,ty=-190*k,px=hx+tx*Math.cos(a)-ty*Math.sin(a),py=hy+tx*Math.sin(a)+ty*Math.cos(a);     // where the tip of the spout is, now that it leans
  const fall=F`M${px+3},${py+3} C ${px-7},${py+4} ${X+6+wob},${py+26} ${X+1-wob},200`;
  return line(fall,C.ink,18)+line(fall,C.coffee,8.4)+dalla({x:hx,y:hy,k,r:rr,lid:[2,-3-2*A(b),-4-3*b],face:{eyes:'happy',mouth:'smile'},armL:'M-68,-62 Q-90,-44 -78,-24',handL:[-77,-23],armR:'M66,-66 Q92,-50 62,-30',handR:[60,-29]})
    +finjan({x:X,y:296,k:1.26,sq:.02*b,face:{eyes:'laugh',mouth:'open'},armL:'M-37,-36 Q-56,-42 -56,-60',handL:[-56,-62],armR:'M37,-36 Q56,-42 56,-60',handR:[56,-62],
      front:oval(-1,-70,13+2*b,4,C.coffeeL,{s:null})+line(F`M0,-84 L${-1+wob*.5},-72`,C.coffee,7.4)+circle(-24-4*A(b),-84-8*A(b),4.4,C.coffee,{w:3.6})+circle(24+5*A(b),-86-6*A(S(t,2,.15)),3.8,C.coffee,{w:3.6})})};

const thumb=(x,y,k,r)=>at(x,y,{k,r},line('M2,-8 Q4,-26 0,-34',C.ink,25),circle(0,4,19.5,C.ink,{s:null}),line('M2,-8 Q4,-26 0,-34',C.gold,14),circle(0,4,14.5,C.gold,{s:null}),line('M-13,0 Q-4,-3 4,-1 M-14,8 Q-5,5 4,7',C.goldDD,3.2));
const tamam=t=>{const q=seg(t,.05,.35),z=t<.5?back(q):1,b=S(t);
  return dalla({x:130,y:228,k:.93,r:-4,lid:[0,-1.5*A(b),0],face:{eyes:'wink',mouth:'open'},armR:'M68,-60 Q96,-54 112,-72',handR:null,front:thumb(118,-84,1.06*(.86+.14*z),-6+7*(1-z)+3*S(t,2))})
    +line('M275,122 q9,-5 13,-13 M280,140 q11,-1 18,-5',C.ink,5.5,F` opacity="${t<.5?q:Math.max(0,1-seg(t,.6,.95))}"`)
    +word('تم',204,312,112,{fill:C.cream,under:C.creamD,w:14})+at(108,266,{k:.9+.1*z},circle(0,0,25,'#35b45a'),line('M-11,1 L-3,9 L12,-8',C.white,7.5))};

const flower=(x,y,k,r,c=C.pink)=>at(x,y,{k,r},[0,72,144,216,288].map(a=>at(0,0,{r:a},oval(0,-11,8.5,10.5,c,{w:4}))).join('')+[0,72,144,216,288].map(a=>at(0,0,{r:a},oval(0,-10,6,8,c,{s:null}))).join('')+circle(0,0,6.5,C.moon,{w:3.4}));
const shukran=t=>{const b=S(t),k=1.62,o={x:158,y:236,k,r:-2};
  const bunch=at(14,-14,{k:.86,r:10+7*b},line('M-4,24 L-12,-10 M0,24 L2,-18 M4,24 L16,-8',C.ink,9)+line('M-4,24 L-12,-10 M0,24 L2,-18 M4,24 L16,-8',C.leaf,4),flower(-15,-12,.8,10*b,C.pink),flower(17,-10,.8,-10*b,'#ffb02e'),flower(1,-25,.88,14*b,'#ff5d5d'),path('M-15,6 L15,6 L6,30 L-6,30 Z','#fff1d6',{w:4.6}),line('M-11,14 L11,14',C.teal,4));
  return tamra(Object.assign({face:{eyes:'happy',mouth:'open',y:-70},armL:'M-31,-42 Q-38,-18 -6,-16',handL:null,armR:'M31,-42 Q44,-24 26,-14',handR:null,front:bunch+circle(-4,-14,9,C.ink,{s:null})+circle(25,-12,9,C.ink,{s:null})+circle(-4,-14,6.2,C.date,{s:null})+circle(25,-12,6.2,C.date,{s:null})},o))
    +heart(58,100-6*A(b),.66,C.red)+heart(262,72-6*A(S(t,1,.25)),.84,C.pink)+heart(268,152-5*A(S(t,1,.4)),.46,C.red)+word('شكرًا',160,316,158,{fill:C.cream,under:C.creamD,w:14})};

const CONF=[[34,.05,C.red,0],[70,.4,C.teal,1],[108,.75,C.pink,2],[146,.2,C.moon,0],[196,.6,C.sky,1],[262,.35,C.leaf,0],[292,.8,C.pink,1],[52,.65,C.moon,1],[280,.18,C.teal,1]];
const mabrook=t=>{const j=A(S(t)),conf=CONF.map(([x,p,c,k],i)=>{const q=(t+p)%1,y=6+q*262;return at(x+9*S(q,2,p),y,{r:q*360*(i%2?1:-1),op:Math.min(1,3.2*Math.sin(Math.PI*q))},k===0?path('M-7,-4 L7,-4 L7,4 L-7,4 Z',c,{w:3.4}):k===1?circle(0,0,5.5,c,{w:3.4}):path('M-9,3 Q-4,-7 0,0 T9,-3','none',{s:C.ink,w:9})+line('M-9,3 Q-4,-7 0,0 T9,-3',c,4))}).join('');
  const hat=path('M-46,-168 L0,-250 L46,-168 Z',C.teal)+clipTo('M-46,-168 L0,-250 L46,-168 Z',line('M-50,-178 L30,-214 M-44,-206 L18,-236 M-10,-164 L50,-190','#ffd34d',9))+path('M-46,-168 L0,-250 L46,-168 Z','none')+circle(0,-252,11,C.pink);
  return conf+dalla({x:158,y:232,k:.8,hat,lid:[0,-5*j,4*S(t)],face:{eyes:'happy',mouth:'big'},armL:F`M-68,-64 Q-96,${-62-6*j} ${-108+4*j},${-78-24*j}`,handL:[-108+4*j,-80-24*j],armR:F`M68,-64 Q100,${-58-6*j} ${120-4*j},${-78-24*j}`,handR:[120-4*j,-80-24*j]})
    +word('مبروك',160,314,222,{fill:'#ffd34d',under:'#e8a01f',w:14})};

const hubb=t=>{const p=1+.06*Math.max(S(t,2),0)+.02*S(t,2,.25),up=[0,.33,.66].map((o,i)=>{const [q,f]=float(t,o);return at(0,0,{op:Math.min(1,f*1.6)},heart(52-q*22+10*S(q,1,o),86-q*66,.38+.34*q,i%2?C.pink:C.red))}).join('');
  return up+dalla({x:172,y:290,k:1.08,lid:[0,-3*A(S(t,2)),2*S(t,2)],face:{eyes:'heart',mouth:'open',y:-79},armL:'M-68,-58 Q-92,-26 -50,-12',handL:[-46,-12],armR:'M68,-58 Q92,-26 50,-12',handR:[46,-12],bodyFront:heart(0,-6,1.62*p,C.red,W)})};

const dahk=t=>{const h=S(t),j=A(S(t)),tr=(p,sx)=>{const q=(t+p)%1;return at(0,0,{op:q<.85?1:(1-q)/.15},drop(160+sx*(70+62*q),200-58*Math.sin(Math.PI*Math.min(1,q*1.15))+q*46,.8+.2*q,sx*(-40+100*q)))};
  return tr(0,-1)+tr(.5,-1)+tr(.25,1)+tr(.75,1)+dalla({x:160,y:292-2*j,k:1.06,r:3.5*h,sq:.035*j,lid:[6*h,-10-17*j,11*h],face:{eyes:'laugh',mouth:'big',y:-64},feet:[-4*j,4*j],armL:'M-68,-52 Q-88,-24 -42,-16',handL:[-40,-16],armR:'M68,-52 Q88,-24 42,-16',handR:[40,-16],
    behind:puff(-2,-186-6*j,13+3*j,.95)})};

const hadn=t=>{const b=S(t),q=.02*S(t,2);
  return heart(160,34-5*A(b),.92,C.red)+heart(92,60-4*A(S(t,1,.3)),.5,C.pink)+heart(236,50-4*A(S(t,1,.15)),.56,C.pink)
    +dalla({x:160,y:286,k:.96,r:2*b,sq:q,lid:[0,-2*A(b),0],face:{eyes:'happy',mouth:'smile',y:-80,gap:22},armL:null,armR:null})
    +finjan({x:70+2*b,y:294,k:1.08,r:11+2*b,sq:q,face:{eyes:'happy',mouth:'open'},armL:null,armR:'M34,-26 Q50,-18 60,-26',handR:[61,-27]})
    +tamra({x:254+2*b,y:294,k:1.16,r:-11+2*b,sq:q,face:{eyes:'happy',mouth:'open'},armL:'M-30,-34 Q-46,-22 -56,-30',handL:[-57,-31],armR:null})
    +arm(F`M${27+2*b},236 Q${10+2*b},252 ${30+2*b},262`,[38+2*b,262],C.gold)+arm(F`M${296+2*b},226 Q${314+2*b},244 ${294+2*b},254`,[285+2*b,254],C.gold)};

const mafajaa=t=>{const q=t<.5?back(seg(t,.02,.3)):1-ease(seg(t,.66,1)),j=q*16,sp=(x,y,r)=>circle(160+x*(.35+.65*q),150-y*q-j,r,C.coffee,{w:4.4});
  const bang=(x,r)=>at(x,60+12*(1-q),{r,k:.5+.5*q,op:Math.min(1,q)},line('M0,-22 L0,6',C.ink,25),circle(0,27,11.5,C.ink,{s:null}),line('M0,-22 L0,6',C.red,14),circle(0,27,6.4,C.red,{s:null}));
  const jets=[[-24,-46,26,8,5.6],[-13,-22,44,9,6.4],[2,3,58,10,7.4],[15,25,42,9,6.2],[25,47,28,8,5.4]].map(([x,x2,h,w,hd])=>{const X=x+(x2-x)*q,Y=-68-h*q;return [F`M${x-w},-66 C${x-w*.4},${-68-h*q*.35} ${X-2.6},${Y+h*q*.4} ${X-2.4},${Y} L${X+2.4},${Y} C${X+2.6},${Y+h*q*.4} ${x+w*.4},${-68-h*q*.35} ${x+w},-66 Z`,X,Y,hd]});
  const splash=q>.08?jets.map(([d,X,Y,hd])=>path(d,C.ink,{w:6.4})+circle(X,Y,hd+3.2,C.ink,{s:null})).join('')+oval(0,-67.5,35,7,C.coffee,{s:null})+jets.map(([d,X,Y,hd])=>path(d,C.coffee,{s:null})+circle(X,Y,hd,C.coffee,{s:null})+circle(X-hd*.3,Y-hd*.3,hd*.3,C.coffeeL,{s:null})).join(''):'';
  return bang(50,-18)+bang(270,18)+finjan({x:160,y:294-j,k:1.72,sq:-.05*q+.03*(1-q),face:{eyes:'wide',mouth:'o',blush:.8},armL:F`M-37,-34 Q-58,${-36-10*q} -62,${-50-14*q}`,handL:[-62,-52-14*q],armR:F`M37,-34 Q58,${-36-10*q} 62,${-50-14*q}`,handR:[62,-52-14*q],front:splash})
    +sp(-92,64,7)+sp(92,70,6)+sp(-30,112,6)+sp(44,106,7)};

const zaal=t=>{const b=S(t),rain=[[-62,.0],[-40,.55],[-14,.3],[12,.75],[40,.15],[66,.5]].map(([x,p])=>{const q=(t+p)%1;return line(F`M${160+x-q*4},${96+q*74} l-3,13`,C.ink,9.5,F` opacity="${q>.85?(1-q)/.15:1}"`)+line(F`M${160+x-q*4},${96+q*74} l-3,13`,C.tear,4.6,F` opacity="${q>.85?(1-q)/.15:1}"`)}).join('');
  const cloud='M84,92 C58,92 54,58 82,56 C84,30 122,22 138,42 C154,18 204,20 210,50 C242,46 250,90 222,92 Z';
  const tear=(sx,p)=>{const q=(t+p)%1;return drop(sx*(24+7*q),-48+q*44,.42+.12*Math.sin(Math.PI*q),0)};
  return rain+at(0,0,path(cloud,'#aebdd3'),clipTo(cloud,path('M50,100 L250,100 L250,76 Q190,92 160,76 Q120,94 50,74 Z','#8b9cb8',{s:null}),line('M92,66 Q98,52 112,50 M150,44 Q160,36 174,38','#dbe4f0',6)),path(cloud,'none'))
    +oval(160,292,98,12,C.tear)+oval(150,290,48+8*b,5,C.tearL,{s:null})
    +tamra({x:160,y:290,k:1.58,sq:.03,face:{eyes:'sad',mouth:'wavy',look:[0,.6],blush:.9},armL:'M-31,-34 Q-42,-22 -40,-10',handL:[-40,-9],armR:'M31,-34 Q42,-22 40,-10',handR:[40,-9],front:tear(-1,0)+tear(1,.5)})};

const ghadab=t=>{const s=S(t,2)*2.6,p=A(S(t)),jet=[0,.33,.66].map(o=>{const q=(t+o)%1;return puff(48-q*22,86-q*40,9+12*q,1-Math.pow(q,3))}).join(''),side=[0,.5].map(o=>{const q=(t+o)%1;return puff(240+q*34,84-q*44,8+11*q,1-Math.pow(q,3))}).join('');
  return jet+side+dalla({x:164+s,y:292,k:1.06,r:s*.5,lid:[1.5*S(t,2,.2),-7-6*A(S(t,2,.1)),5*S(t,2,.1)],tint:.6+.3*p,face:{eyes:'angry',mouth:'grr',y:-62,blush:0},armL:'M-68,-60 Q-104,-52 -78,-28',handL:[-76,-28],armR:'M68,-60 Q104,-52 78,-28',handR:[76,-28],behind:puff(0,-180,15,1)})
    +at(262,150,{k:1+.08*p},line('M-15,-3 Q-4,-4 -3,-15 M3,-15 Q4,-4 15,-3 M15,3 Q4,4 3,15 M-3,15 Q-4,4 -15,3',C.ink,13)+line('M-15,-3 Q-4,-4 -3,-15 M3,-15 Q4,-4 15,-3 M15,3 Q4,4 3,15 M-3,15 Q-4,4 -15,3',C.red,5.4))};

const wheel=(x,y,t)=>circle(x,y,25,'#3b3f4a')+circle(x,y,13,'#dfe5ee',{w:4})+at(x,y,{r:t*360},line('M0,-8 L0,8 M-8,0 L8,0','#8791a3',3.4));
const tariq=t=>{const b=S(t,2),j=1.6*b,dust=[0,.33,.66].map(o=>{const q=(t+o)%1;return puff(284+q*14,206-q*24,8+9*q,1-Math.pow(q,2),'#f3ddb3')}).join('');
  const car='M26,196 L26,162 Q28,146 46,144 L82,138 L102,88 Q106,78 118,78 L246,78 Q258,78 260,90 L266,142 Q276,144 276,156 L276,196 Q276,204 268,204 L34,204 Q26,204 26,196 Z',w1='M98,140 L114,97 Q116,91 123,91 L188,91 L188,140 Z',w2='M200,140 L200,91 L240,91 Q246,91 247,97 L252,140 Z';
  const who=(front)=>dalla({x:146,y:156,k:.62,r:-3+2*b,lid:[0,-3*A(b),4*b],face:{eyes:'happy',mouth:'open',y:-62},legs:0,armL:null,armR:null});
  return dust+oval(152,226,132,13,C.sandD,{w:4.6})+line('M64,227 L96,227 M206,230 L244,230',C.sand,4)
    +at(0,j,who(),path(car,C.white),clipTo(car,path('M20,178 L280,178 L280,210 L20,210 Z','#cfd8e6',{s:null}),path('M20,163 L280,163 L280,172 L20,172 Z',C.red,{s:null})),path(car,'none'),
      path(w1,'#bfe6fa',{w:4.6}),path(w2,'#bfe6fa',{w:4.6}),clipTo(w1,who()),clipTo(w2,tamra({x:224,y:166+b,k:.8,face:{eyes:'happy',mouth:'open',y:-60},armL:null,armR:null})),path(w1,'none',{w:4.6}),path(w2,'none',{w:4.6}),line('M112,118 L121,98 M208,112 L212,99','#ffffff',4,' opacity=".8"'),
      line('M194,146 L194,198',C.ink,3.4),line('M168,154 L180,154 M206,154 L218,154',C.ink,4.4),circle(36,162,7.5,C.moon,{w:4}),path('M270,151 L280,151 L280,166 L270,166 Z',C.red,{w:4}))
    +wheel(80,206,1-t)+wheel(222,206,1-t)+word('في الطريق',160,314,250,{fill:C.cream,under:C.creamD})};

const fanous=(k,t)=>at(0,0,{k},line('M0,-64 L0,-40',C.ink,4.5),circle(0,-36,6,'none',{w:4.5}),path('M-13,-18 Q0,-38 13,-18 Z',C.goldD,{w:4.4}),path('M-21,-14 L21,-14 L16,30 L-16,30 Z','#ff9d3c',{w:4.6}),path('M-13,-10 L13,-10 L9,26 L-9,26 Z',F`rgb(255,${225+18*S(t)},${120+40*S(t)})`,{s:null}),line('M-7,-14 L-5,30 M7,-14 L5,30',C.ink,3.4),F`<rect x="-25" y="-20" width="50" height="9" rx="4.5" fill="${C.goldD}" stroke="${C.ink}" stroke-width="4.4"/><rect x="-22" y="26" width="44" height="10" rx="5" fill="${C.goldD}" stroke="${C.ink}" stroke-width="4.4"/>`,line('M0,38 L0,46',C.ink,4.5));
const ramadan=t=>{const c=ring(160,126,116),tw=(x,y,r,p)=>spark(x,y,r*(.75+.35*S(t,1,p)),C.moon),sw=7*S(t);
  return circle(160,126,116,C.nightD,{w:6})+clipTo(c,circle(122,84,122,C.night,{s:null}),tw(94,66,9,.1),tw(72,128,7,.5),tw(132,38,6,.8),tw(238,180,6,.35),tw(104,102,5,.65),path('M30,250 L30,204 Q70,182 106,200 Q160,174 212,198 Q250,184 290,204 L290,250 Z','#16214a',{s:null}))+circle(160,126,116,'none',{w:6})
    +path('M194,30 A70,70 0 1 0 233,127 A56,56 0 1 1 194,30 Z',C.moon,{w:5.4})+line('M128,74 Q124,99 137,120','#fff3bd',7)
    +at(200,36,{r:sw},at(0,62,fanous(1,t)))
    +word('رمضان',160,248,216,{fill:C.cream,under:C.creamD,w:14})+word('كريم',160,314,138,{fill:C.goldL,under:C.goldD,w:14})};

// n: how many pictures the movement has. ms: how long each one stays. still: the moment of the still picture, where the movement ends too
export default {
  hala:{draw:hala,still:.12,n:16,ms:100}, sabah:{draw:sabah,still:.1,n:16,ms:110}, layl:{draw:layl,still:.45,n:14,ms:140}, jumaa:{draw:jumaa,still:0,n:16,ms:120},
  gahwa:{draw:gahwa,still:.1,n:12,ms:90}, tamam:{draw:tamam,still:.45,n:16,ms:90}, shukran:{draw:shukran,still:.1,n:16,ms:110}, mabrook:{draw:mabrook,still:.2,n:12,ms:110},
  hubb:{draw:hubb,still:.1,n:14,ms:100}, dahk:{draw:dahk,still:.12,n:8,ms:75}, hadn:{draw:hadn,still:.1,n:10,ms:130}, mafajaa:{draw:mafajaa,still:.4,n:16,ms:90},
  zaal:{draw:zaal,still:.3,n:12,ms:90}, ghadab:{draw:ghadab,still:.12,n:10,ms:70}, tariq:{draw:tariq,still:.1,n:14,ms:80}, ramadan:{draw:ramadan,still:.1,n:16,ms:120}
};
