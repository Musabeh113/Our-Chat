/* The pack «ملصقات المجلس». Its names and words are in addons/stickers/<version>/pack.json, and make.mjs turns the drawings into pictures.
   Only a part of each drawing moves, so the file stays small. */
import {C,TAU,F,W,ease,seg,back,path,line,circle,oval,at,face,heart,star,spark,drop,puff,word,dalla,finjan,tamra,frond,arm} from './draw.mjs';
const S=(t,k=1,p=0)=>Math.sin(TAU*(t*k+p)),A=x=>Math.abs(x);
const float=(t,p)=>{const q=(t+p)%1;return [q,Math.sin(Math.PI*q)]};
let id=0;const clipTo=(d,...c)=>{const n='m'+(++id);return `<clipPath id="${n}"><path d="${d}"/></clipPath><g clip-path="url(#${n})">${c.join('')}</g>`};
const ring=(cx,cy,r)=>F`M${cx-r},${cy} A${r},${r} 0 1 1 ${cx+r},${cy} A${r},${r} 0 1 1 ${cx-r},${cy} Z`;

// A hand with its thumb up. x,y: its middle
const thumb=(x,y,k,r)=>at(x,y,{k,r},path('M-17,-5 C-10,-12 -6,-22 -8,-35 C-9,-45 7,-46 10,-34 C11,-26 9,-19 7,-13 L18,-13 C26,-13 26,-3 21,-1 C27,2 25,11 20,12 C23,17 19,23 14,23 C14,29 9,31 4,31 L-9,31 C-14,31 -17,28 -17,24 Z',C.gold,{w:4.6}),line('M21,-1 L10,-1 M20,12 L10,12 M14,23 L8,23',C.goldDD,3.2),line('M-1,-37 Q2,-39 4,-34',C.goldL,3.2));

const hala=t=>{const w=S(t,2)*17,b=A(S(t)),e=[122,-72],h=[e[0]+30*Math.cos((-66+w)*Math.PI/180),e[1]+30*Math.sin((-66+w)*Math.PI/180)];
  return dalla({x:136,y:217,k:.77,r:-3,lid:[5+3*b,-9-8*b,9+8*b],face:{eyes:'happy',mouth:'open',y:-66},armR:F`M70,-60 Q100,-54 ${e[0]},${e[1]} L${h[0]},${h[1]}`,handR:h,
    front:line(F`M${h[0]+22},${h[1]-14} q8,8 7,20`,C.ink,5,F` opacity="${.35+.65*A(S(t,2,.25))}"`)+line(F`M${h[0]-22},${h[1]-16} q-7,5 -9,14`,C.ink,5,F` opacity="${.35+.65*A(S(t,2))}"`)})
    +word('هلا وغلا',160,316,246,{fill:C.cream,under:C.creamD})};

const sabah=t=>{const X=160,Y=214,k=1.26,up=3.5*S(t),sy=Y-69*k,cy=sy-30+up,rays=[...Array(12)].map((_,i)=>{const a=i*30+t*30,q=ease(seg(30-up+79*Math.cos(a*Math.PI/180),6,34));return q>.05?at(X,cy,{r:a},at(0,-65,{k:q},path('M-8,0 L0,-25 L8,0 Z','#ffb52e',{w:4.5}))):''}).join('');
  const above=F`M0,-40 L320,-40 L320,${sy} L${X+36*k},${sy} A${36*k},${7*k} 0 0 1 ${X-36*k},${sy} L0,${sy} Z`;
  const sun=clipTo(above,rays,circle(X,cy,55,'#ffc93c'),line(F`M${X-38},${cy-16} Q${X-32},${cy-35} ${X-13},${cy-43}`,'#ffe9a0',8),face({x:X,y:cy-15,k:.95,gap:20,eyes:'closed',mouth:'smile'}));
  return finjan({x:X,y:Y,k,face:{eyes:'happy',mouth:'open',y:-37},armL:'M-37,-34 Q-60,-38 -62,-56',handL:[-62,-58],armR:'M37,-34 Q60,-38 62,-56',handR:[62,-58]})+sun+line(F`M${X-36*k},${sy} A${36*k},${7*k} 0 0 0 ${X+36*k},${sy}`,C.coffeeL,3.4)
    +word('صباح الخير',160,316,284,{fill:'#ffd34d',under:'#e8a01f'})};

const BLANKET='M-43,-32 Q-20,-42 0,-37 Q22,-32 43,-38 L47,8 Q20,18 0,13 Q-22,8 -47,16 Z';
const layl=t=>{const z=(p,x)=>{const [q,o]=float(t,p);return at(216+x+q*44,118-q*74,{k:.5+q*.7,op:Math.min(1,o*1.5)},path('M-11,-12 L11,-12 L-9,12 L12,12',"none",{w:15,s:C.ink}),path('M-11,-12 L11,-12 L-9,12 L12,12','none',{w:7.5,s:C.white}))};
  const cap=path('M-33,-86 C-32,-112 -12,-124 8,-122 C30,-120 46,-104 56,-82 C46,-92 40,-90 33,-84 Z',C.teal)+line('M-15,-105 Q-4,-114 12,-111','#7fdcd3',5)+circle(57,-79,9,C.white)+F`<rect x="-36" y="-93" width="72" height="15" rx="7.5" fill="${C.white}" stroke="${C.ink}" stroke-width="4.6"/>`;
  return star(62,64,15+2*S(t),C.moon,{w:4.5})+star(178,52,11-2*S(t),C.moon,{w:4.5})+star(108,32,9+1.5*S(t,1,.3),C.moon,{w:4})
    +at(150,170,path('M52,-128 A134,134 0 1 1 -120,58 A110,110 0 0 0 52,-128 Z',C.moon,{a:' transform="rotate(38)"'}),line('M-62,104 Q-20,124 34,112','#fff3bd',8),
      tamra({x:26,y:62,k:1.18,r:-62,legs:0,hat:at(2,-90,{},frond(-20,1,-1))+cap,face:{eyes:'closed',mouth:'small',y:-62},armL:null,armR:null,
        front:path(BLANKET,'#5b9be6')+clipTo(BLANKET,line('M-50,-19 Q-20,-29 0,-24 Q22,-19 50,-25','#ffffff',5),[[-25,-5],[2,-9],[27,-4],[-8,6],[17,8]].map(([a,b])=>star(a,b,5,'#ffe27a',{s:null})).join(''))+path(BLANKET,'none')}))
    +z(0,0)+z(.34,4)+z(.67,-2)};

const jumaa=t=>{const arch='M40,308 L40,124 C40,76 98,52 160,10 C222,52 280,76 280,124 L280,308 Z',tw=(x,y,r,p)=>spark(x,y,r*(.75+.35*S(t,1,p)),C.moon);
  const tower=x=>path(F`M${x-10},240 L${x-10},138 L${x+10},138 L${x+10},240 Z`,C.cream,{w:4.6})+F`<rect x="${x-15}" y="128" width="30" height="10" rx="4" fill="${C.creamD}" stroke="${C.ink}" stroke-width="4.6"/>`+path(F`M${x-10},128 C${x-10},116 ${x-3},112 ${x},100 C${x+3},112 ${x+10},116 ${x+10},128 Z`,C.gold,{w:4.6});
  const dome='M108,158 C94,126 140,110 160,82 C180,110 226,126 212,158 Z';
  return path(arch,C.teal,{w:6})+clipTo(arch,path('M40,308 L40,124 C40,76 98,52 160,10 L160,0 L20,0 L20,308 Z','#1fb5a9',{s:null}),tw(88,104,9,0),tw(232,104,9,.3),tw(112,78,6,.6),tw(208,78,6,.8),
      tower(76),tower(244),path('M112,240 L112,158 L208,158 L208,240 Z',C.cream),path(dome,C.gold),clipTo(dome,path('M168,70 C176,112 214,120 196,164 L240,164 L240,70 Z',C.goldD,{s:null}),line('M120,140 Q126,128 138,119',C.goldL,6)),path(dome,'none'),F`<rect x="104" y="153" width="112" height="11" rx="5.5" fill="${C.creamD}" stroke="${C.ink}" stroke-width="4.6"/>`,'<rect x="30" y="226" width="260" height="100" fill="#0c6660"/>')
    +path(arch,'none',{w:6})+line('M54,300 L54,128 C54,88 108,66 160,30 C212,66 266,88 266,128 L266,300',C.goldL,3.6)
    +line('M160,84 L160,72',C.ink,9)+at(160,54,{r:-24+4*S(t),k:.62},path('M10,-26 A27,27 0 1 0 24,14 A21,21 0 1 1 10,-26 Z',C.moon,{w:7}))
    +word('جمعة',160,236,156,{fill:C.cream,under:C.creamD,w:14})+word('مباركة',160,312,204,{fill:C.goldL,under:C.goldD,w:14})};

const gahwa=t=>{const b=S(t,2),wob=1.6*S(t,2,.2),X=80,k=.86,r=-19,hx=222,hy=211,a=r*Math.PI/180,tx=-128*k,ty=-97*k,px=hx+tx*Math.cos(a)-ty*Math.sin(a),py=hy+tx*Math.sin(a)+ty*Math.cos(a),top=298-1.2*70;     // px, py: where the tip of the beak is, now that it leans
  const fall=F`M${px+4},${py-3} C ${px-4},${py+4} ${X+2+wob},${py+12} ${X+1-wob},${top+2}`;
  return finjan({x:X,y:298,k:1.2,sq:.02*b,face:{eyes:'laugh',mouth:'open'},armL:'M-37,-36 Q-56,-42 -56,-60',handL:[-56,-62],armR:'M37,-36 Q56,-42 56,-60',handR:[56,-62],front:oval(-1,-70,13+2*b,4,C.coffeeL,{s:null})})
    +line(fall,C.ink,17)+line(fall,C.coffee,8)+oval(X,top+3,11,3.4,C.coffeeL,{s:null})
    +dalla({x:hx,y:hy,k,r,lid:[1,-1.2-1.3*b,-1-1.2*b],face:{eyes:'happy',mouth:'smile'},armL:'M-70,-50 Q-80,-24 -50,-20',handL:[-46,-20],armR:'M70,-56 Q96,-46 88,-24',handR:[87,-22]})
    +circle(X-32-3*A(b),top-16-7*A(b),4.6,C.coffee,{w:3.8})+circle(X+33+4*A(b),top-18-6*A(S(t,2,.15)),4,C.coffee,{w:3.8})+word('تفضل',238,314,150,{fill:C.cream,under:C.creamD,w:13})};

const tamam=t=>{const q=seg(t,.05,.35),z=t<.5?back(q):1,b=S(t);
  return dalla({x:128,y:222,k:.8,r:-3,lid:[0,-1.5*A(b),0],face:{eyes:'wink',mouth:'open',y:-64},armR:'M70,-58 Q104,-50 124,-70',handR:null,front:thumb(136,-92,1.36*(.86+.14*z),4+7*(1-z)+3*S(t,2))})
    +line('M276,112 q9,-5 13,-13 M281,132 q11,-1 18,-5',C.ink,5.5,F` opacity="${t<.5?q:Math.max(0,1-seg(t,.6,.95))}"`)
    +word('تم',196,316,100,{fill:C.cream,under:C.creamD,w:14})+at(92,274,{k:1.04*(.9+.1*z)},circle(0,0,25,'#35b45a'),line('M-11,1 L-3,9 L12,-8',C.white,7.5))};

const flower=(x,y,k,r,c=C.pink)=>at(x,y,{k,r},[0,72,144,216,288].map(a=>at(0,0,{r:a},oval(0,-11,8.5,10.5,c,{w:4}))).join('')+[0,72,144,216,288].map(a=>at(0,0,{r:a},oval(0,-10,6,8,c,{s:null}))).join('')+circle(0,0,6.5,C.moon,{w:3.4}));
const shukran=t=>{const b=S(t);
  const bunch=at(70,-44,{k:.98,r:14+5*b},path('M-19,-2 L19,-2 L5,36 Q0,39 -5,36 Z','#fff1d6',{w:4.6}),line('M-3,8 L-1,32 M8,6 L3,30',C.creamD,3),flower(-16,-10,.82,10*b,C.pink),flower(17,-9,.82,-10*b,'#ffb02e'),flower(1,-25,.9,14*b,'#ff5d5d'));
  return tamra({x:122,y:203,k:1.26,r:-2,sway:2*b,face:{eyes:'happy',mouth:'open',y:-60},armL:'M-35,-44 Q-56,-50 -54,-66',handL:[-54,-67],armR:null,front:bunch+arm('M35,-38 Q46,-20 66,-26',[68,-27],C.date,8,8,4.5)})
    +heart(262,44-6*A(b),.84,C.pink)+heart(216,28-5*A(S(t,1,.25)),.56,C.red)+heart(30,58-5*A(S(t,1,.4)),.6,C.red)+word('شكرًا',160,316,142,{fill:C.cream,under:C.creamD,w:14})};

const CONF=[[30,.05,C.red,0],[34,.4,C.teal,1],[98,.72,C.pink,2],[124,.1,C.moon,0],[204,.62,C.sky,1],[297,.35,C.leaf,0],[282,.8,C.pink,1],[52,.62,C.moon,1],[262,.12,C.teal,2],[226,.02,C.red,1]];
const HAT='M-44,-156 L0,-250 L44,-156 Z';
const mabrook=t=>{const j=A(S(t)),conf=CONF.map(([x,p,c,k],i)=>{const q=(t+p)%1,y=6+q*262;return at(x+9*S(q,2,p),y,{r:q*360*(i%2?1:-1),op:Math.min(1,3.2*Math.sin(Math.PI*q))},k===0?path('M-7,-4 L7,-4 L7,4 L-7,4 Z',c,{w:3.4}):k===1?circle(0,0,5.5,c,{w:3.4}):path('M-9,3 Q-4,-7 0,0 T9,-3','none',{s:C.ink,w:9})+line('M-9,3 Q-4,-7 0,0 T9,-3',c,4))}).join('');
  const hat=path(HAT,C.teal)+clipTo(HAT,line('M-52,-162 L34,-200 M-44,-194 L22,-226 M-6,-150 L56,-178','#ffd34d',9))+path(HAT,'none')+circle(0,-250,11,C.pink);
  return conf+dalla({x:158,y:222,k:.79,hat,lid:[0,-2.8*j,3*S(t)],face:{eyes:'happy',mouth:'big',y:-66},armL:F`M-70,-58 Q-98,${-54-4*j} -106,${-70-8*j}`,handL:[-107,-73-8*j],armR:F`M70,-58 Q108,${-54-5*j} ${130-2*j},${-82-16*j}`,handR:[131-2*j,-85-16*j]})
    +word('مبروك',160,316,226,{fill:'#ffd34d',under:'#e8a01f',w:14})};

const hubb=t=>{const p=1+.06*Math.max(S(t,2),0)+.02*S(t,2,.25),up=[[64,0,-1],[262,.5,1],[52,.5,-1],[274,0,1]].map(([x,o,sx],i)=>{const [q,f]=float(t,o);return at(0,0,{op:Math.min(1,f*1.6)},heart(x+sx*(q*14-8*S(q,1,o)),112-q*78,.42+.36*q,i%2?C.pink:C.red))}).join('');
  return up+dalla({x:166,y:292,k:1.04,lid:[0,-2.4*A(S(t,2)),0],face:{eyes:'heart',mouth:'open',y:-82},armL:'M-70,-54 Q-94,-24 -52,-12',handL:[-48,-12],armR:'M70,-54 Q94,-24 52,-12',handR:[48,-12],bodyFront:heart(0,-6,1.62*p,C.red,W)})};

const dahk=t=>{const h=S(t),j=A(S(t)),tear=sx=>at(sx*(45+2*j),-56+3*j,{r:-sx*(34+6*h*sx),k:1.28+.22*j},drop(0,0,1));
  return dalla({x:160,y:294-2*j,k:1.06,r:3.5*h,sq:.035*j,lid:[5*h,-9-13*j,10*h],face:{eyes:'laugh',mouth:'big',y:-70,blush:0},feet:[-4*j,4*j],armL:'M-70,-52 Q-98,-28 -60,-16',handL:[-57,-15],armR:'M70,-52 Q98,-28 60,-16',handR:[57,-15],bodyFront:tear(-1)+tear(1)})
    +[[56,54,-34],[84,30,-16],[254,40,30],[278,66,46]].map(([x,y,r],i)=>at(x,y,{r},line('M0,-8 L0,8',C.ink,6.4,F` opacity="${.3+.7*A(S(t,1,i%2*.25))}"`))).join('')};

const hadn=t=>{const b=S(t),q=.02*S(t,2);
  return heart(160,22-4*A(b),.8,C.red)+heart(74,64-4*A(S(t,1,.3)),.56,C.pink)+heart(248,56-4*A(S(t,1,.15)),.6,C.pink)
    +dalla({x:160,y:286,k:.92,r:2*b,sq:q,lid:[0,-2*A(b),0],face:{eyes:'happy',mouth:'smile',x:-4,y:-92,gap:21},armL:null,armR:null})
    +finjan({x:72+2*b,y:294,k:1.08,r:11+2*b,sq:q,face:{eyes:'happy',mouth:'open'},armL:null,armR:null})
    +tamra({x:256+2*b,y:294,k:.94,r:-9+2*b,sq:q,face:{eyes:'happy',mouth:'open'},armL:null,armR:null})
    +arm(F`M${27+2*b},236 Q${10+2*b},252 ${30+2*b},262`,[38+2*b,262],C.gold)+arm(F`M${294+2*b},232 Q${313+2*b},248 ${294+2*b},258`,[285+2*b,258],C.gold)};

const mafajaa=t=>{const q=t<.5?back(seg(t,.02,.3)):1-ease(seg(t,.66,1)),j=q*14;
  const bang=(x,r)=>at(x,70+12*(1-q),{r,k:.5+.5*q,op:Math.min(1,q)},line('M0,-24 L0,8',C.ink,27),circle(0,31,12.5,C.ink,{s:null}),line('M0,-24 L0,8',C.red,16),circle(0,31,7.4,C.red,{s:null}));
  const w=F`M-35,-68 C-37,${-68-14*q} -50,${-68-18*q} -57,${-68-33*q} C-42,${-68-34*q} -29,${-68-28*q} -22,${-68-18*q} C-19,${-68-34*q} -10,${-68-44*q} -5,${-68-60*q} C5,${-68-48*q} 9,${-68-36*q} 11,${-68-20*q} C20,${-68-32*q} 38,${-68-38*q} 54,${-68-36*q} C48,${-68-22*q} 37,${-68-14*q} 35,-68 C35,-59 -35,-59 -35,-68 Z`;
  const fly=(x,y,k,r)=>at(x*(.4+.6*q),-68-y*q,{k,r},path('M0,-13 C7,-4 9,1 9,5 A9,9 0 0 1 -9,5 C-9,1 -7,-4 0,-13 Z',C.coffee,{w:4.4})+line('M-4,5 Q-3,9 1,10',C.coffeeL,2.8));
  return bang(44,-16)+bang(276,16)+finjan({x:160,y:294-j,k:1.62,sq:-.05*q+.03*(1-q),face:{eyes:'wide',mouth:'o',blush:.8},armL:F`M-37,-34 Q-58,${-36-10*q} -62,${-50-14*q}`,handL:[-62,-52-14*q],armR:F`M37,-34 Q58,${-36-10*q} 62,${-50-14*q}`,handR:[62,-52-14*q],
    front:q>.08?path(w,C.coffee,{w:4.2})+line(F`M-24,${-68-12*q} C-18,${-68-22*q} -9,${-68-32*q} -5,${-68-44*q}`,C.coffeeL,4)+fly(-34,62,.72,-24)+fly(27,66,.8,18)+fly(-6,92,.62,-4):''})};

const zaal=t=>{const b=S(t),rain=[[-92,.0],[-70,.55],[-78,.3],[74,.75],[92,.15],[84,.5]].map(([x,p])=>{const q=(t+p)%1,o=q>.85?(1-q)/.15:Math.min(1,q/.08),d=F`M${160+x-q*4},${92+q*140} l-4,16`;return line(d,C.ink,10.5,F` opacity="${o}"`)+line(d,C.tear,5,F` opacity="${o}"`)}).join('');
  const cloud='M66,86 C36,86 32,50 62,48 C64,18 108,8 126,32 C144,4 202,6 208,40 C246,34 258,84 226,86 Z';
  const tear=(sx,p)=>{const q=(t+p)%1;return drop(sx*(24+5*q),-46+q*26,.5+.16*Math.sin(Math.PI*q),0)};
  return rain+tamra({x:160,y:300,k:1.42,sq:.03,droop:13+2*b,face:{eyes:'sad',mouth:'wavy',look:[0,.6],blush:.9,y:-52},armL:'M-35,-40 Q-50,-30 -50,-14',handL:[-50,-13],armR:'M35,-40 Q50,-30 50,-14',handR:[50,-13],front:tear(-1,0)+tear(1,.5)})
    +at(0,0,path(cloud,'#aebdd3'),clipTo(cloud,path('M20,100 L270,100 L270,68 Q200,86 160,70 Q110,90 30,64 Z','#8b9cb8',{s:null}),line('M72,60 Q78,46 92,42 M138,34 Q148,24 164,26','#dbe4f0',6)),path(cloud,'none'))};

const MAD='M-15,-3 Q-4,-4 -3,-15 M3,-15 Q4,-4 15,-3 M15,3 Q4,4 3,15 M-3,15 Q-4,4 -15,3';
const ghadab=t=>{const s=S(t,2)*2.6,p=A(S(t)),steam=(x,y,sx,o)=>{const q=(t+o)%1;return puff(x+sx*q*40,y-q*44,10+12*q,1-Math.pow(q,3))};
  return dalla({x:168+s,y:294,k:1.04,r:s*.5,lid:[1.5*S(t,2,.2),-9-6*A(S(t,2,.1)),4*S(t,2,.1)],tint:.6+.3*p,face:{eyes:'angry',mouth:'grr',y:-66,blush:0},armL:'M-70,-56 Q-108,-46 -80,-24',handL:[-78,-24],armR:'M70,-56 Q108,-46 80,-24',handR:[78,-24]})
    +steam(118,112,-1,0)+steam(118,112,-1,.5)+steam(222,108,1,.25)+steam(222,108,1,.75)
    +at(60,214,{k:1.1+.12*p,r:8},line(MAD,C.ink,14)+line(MAD,C.red,6))};

const wheel=(x,y,t)=>circle(x,y,25,'#3b3f4a')+circle(x,y,13,'#dfe5ee',{w:4})+at(x,y,{r:t*360},line('M0,-8 L0,8 M-8,0 L8,0','#8791a3',3.4));
const tariq=t=>{const b=S(t,2),j=1.6*b,dust=[0,.33,.66].map(o=>{const q=(t+o)%1;return puff(292+q*14,208-q*24,8+9*q,1-Math.pow(q,2),'#f3ddb3')}).join('');
  const car='M22,198 L22,166 Q23,151 38,149 L84,143 L268,143 Q282,143 282,157 L282,198 Q282,208 272,208 L32,208 Q22,208 22,198 Z',door='M118,148 L200,148 L200,196 L130,196 Q118,184 118,166 Z';
  return dust+oval(154,230,134,13,C.sandD,{w:4.6})+line('M66,231 L98,231 M210,234 L248,234',C.sand,4)
    +at(0,j,line('M214,146 L214,88 Q214,78 224,78 L256,78 Q266,78 266,88 L266,146',C.ink,14)+line('M214,146 L214,88 Q214,78 224,78 L256,78 Q266,78 266,88 L266,146','#8791a3',5),
      tamra({x:239,y:152+b,k:.78,r:-2,legs:0,sway:3*b,droop:-4,face:{eyes:'happy',mouth:'open',y:-60},armL:null,armR:null}),
      dalla({x:146,y:152,k:.6,r:-2+1.5*b,lid:[0,-2.6*A(b),2*b],face:{eyes:'happy',mouth:'open',y:-64},legs:0,armL:null,armR:null}),
      line('M62,146 L78,108',C.ink,13)+line('M62,146 L78,108','#bfe6fa',4.6),
      path(car,C.white),clipTo(car,path('M10,184 L290,184 L290,214 L10,214 Z','#cfd8e6',{s:null}),path('M10,168 L290,168 L290,178 L10,178 Z',C.red,{s:null})),path(car,'none'),
      path(door,'none',{w:3.4}),line('M184,158 L194,158',C.ink,4.4),circle(33,166,7.5,C.moon,{w:4}),path('M276,155 L286,155 L286,170 L276,170 Z',C.red,{w:4}))
    +wheel(78,209,1-t)+wheel(228,209,1-t)+word('في الطريق',160,318,256,{fill:C.cream,under:C.creamD})};

const fanous=(k,t)=>at(0,0,{k},line('M0,-64 L0,-40',C.ink,4.5),circle(0,-36,6,'none',{w:4.5}),path('M-13,-18 Q0,-38 13,-18 Z',C.goldD,{w:4.4}),path('M-21,-14 L21,-14 L16,30 L-16,30 Z','#ff9d3c',{w:4.6}),path('M-13,-10 L13,-10 L9,26 L-9,26 Z',F`rgb(255,${225+18*S(t)},${120+40*S(t)})`,{s:null}),line('M-7,-14 L-5,30 M7,-14 L5,30',C.ink,3.4),F`<rect x="-25" y="-20" width="50" height="9" rx="4.5" fill="${C.goldD}" stroke="${C.ink}" stroke-width="4.4"/><rect x="-22" y="26" width="44" height="10" rx="5" fill="${C.goldD}" stroke="${C.ink}" stroke-width="4.4"/>`,line('M0,38 L0,46',C.ink,4.5));
const ramadan=t=>{const c=ring(160,126,116),tw=(x,y,r,p)=>spark(x,y,r*(.75+.35*S(t,1,p)),C.moon),sw=7*S(t);
  return circle(160,126,116,C.nightD,{w:6})+clipTo(c,circle(122,84,122,C.night,{s:null}),tw(94,66,9,.1),tw(72,128,7,.5),tw(132,38,6,.8),tw(238,180,6,.35),tw(104,102,5,.65),path('M30,250 L30,204 Q70,182 106,200 Q160,174 212,198 Q250,184 290,204 L290,250 Z','#16214a',{s:null}))+circle(160,126,116,'none',{w:6})
    +path('M194,30 A70,70 0 1 0 233,127 A56,56 0 1 1 194,30 Z',C.moon,{w:5.4})+line('M128,74 Q124,99 137,120','#fff3bd',7)
    +at(200,36,{r:sw},at(0,62,fanous(1,t)))
    +word('رمضان',160,248,216,{fill:C.cream,under:C.creamD,w:14})+word('كريم',160,314,138,{fill:C.goldL,under:C.goldD,w:14})};

// n: how many pictures the movement has. ms: how long each one stays. still: the moment of the still picture, where the movement ends too
export default {
  hala:{draw:hala,still:.12,n:16,ms:100}, sabah:{draw:sabah,still:.1,n:16,ms:110}, layl:{draw:layl,still:.45,n:14,ms:140}, jumaa:{draw:jumaa,still:0,n:16,ms:120},
  gahwa:{draw:gahwa,still:.1,n:12,ms:90}, tamam:{draw:tamam,still:.45,n:16,ms:90}, shukran:{draw:shukran,still:.1,n:14,ms:125}, mabrook:{draw:mabrook,still:.2,n:12,ms:110},
  hubb:{draw:hubb,still:.1,n:11,ms:125}, dahk:{draw:dahk,still:.12,n:8,ms:75}, hadn:{draw:hadn,still:.1,n:10,ms:130}, mafajaa:{draw:mafajaa,still:.4,n:16,ms:90},
  zaal:{draw:zaal,still:.3,n:12,ms:90}, ghadab:{draw:ghadab,still:.12,n:10,ms:70}, tariq:{draw:tariq,still:.1,n:14,ms:80}, ramadan:{draw:ramadan,still:.1,n:16,ms:120}
};
