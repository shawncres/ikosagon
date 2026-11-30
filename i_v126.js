// v1.26: planets you can go down to. Day and night follow the planet's star; below the cloud deck the ground is real geometry:
// relief, ridges and canyons, water on ocean worlds, vegetation near the surface. A first pass, built to a fixed budget:
// one shared grid drawn as nested rings (about 21k vertices), trees only within a kilometre, everything fogged into the same haze as the sky.
const SUNSP = [.45 / .9966, .32 / .9966, -.83 / .9966];                         // the sun's direction out in space; planet-side it follows the planet's day
let v126tf = 0, dayOff = null, v126Key = '', v126bf = 0, v126ceil = 3000, v126Air = [.32, .58, 1], v126Fc = [1, .97, .95], spaceSun = null, spacePal = null;
const TGB = -6000; let TCLOUD = 2500, TCTOP = 9500; const TENTRY = 14000, TOUT = 16500;   // world y. Altitudes above the ground base: deck 9-12.5 km, the air's top 20 km, orbit again above 22.5 km   // world y: ground base, the cloud deck's underside and top, where you arrive from orbit, where orbit begins again
// per world type: hills, ridges, canyon depth, sea level (metres), vegetation density, snow line
const TK = { 1: [900, 3000, 900, -1e9, 0, 1e9], 2: [800, 2800, 1200, -1e9, .12, 1e9], 3: [1400, 4200, 700, 0, .55, 2700], 4: [900, 2600, 500, -120, .85, 1e9], 5: [1200, 4500, 800, -1e9, 0, -1e9], 6: [1000, 3200, 900, -1e9, .1, 2300] };   // hills, mountain ranges, canyons, sea, trees, snow line
const airOf0 = (kind, pa) => kind === 3 || kind === 4 ? [.32, .58, 1] : kind === 2 ? [.95, .7, .42] : kind === 1 ? [1, .5, .22] : kind === 5 ? [.62, .86, 1] : kind === 0 ? [(pa[0] + 1) / 2, (pa[1] + .9) / 2, (pa[2] + .75) / 2] : kind === 6 ? [.75, .72, .85] : [0, 0, 0];
const airOf = (kind, pa) => { const a = airOf0(kind, pa); if (kind === 7) return a; const m = Math.max(pa[0], pa[1], pa[2], .02); return a.map((v, i) => v * .5 + (pa[i] / m * .9 + .1) * .5); };
const tKind = () => SYS.atm ? (SYS.pk || [0, 0, 0])[SYS.atm - 1] : -1;
const hasTerr = () => !!(SYS.atm && TK[tKind()]);
const contK = (k) => k != null && k >= 0 && k !== 7;   // every world with air is one continuous planet (gas giants too: their floor is the cloud tops)
const isCont = () => !!(SYS.atm && contK(tKind()));
const CLOUDAMT = [1, .5, .25, .65, .75, .5, .4, 0];   // how much of the sky the cloud deck covers, by world type
// ---- the height field: integer-hashed value noise, identical here and on the GPU ----
const thv = (x, y) => { const a = Math.imul(x, 1597334673) >>> 0, b = Math.imul(y, 3812015801 | 0) >>> 0; return (Math.imul((a ^ b) >>> 0, 1597334673) >>> 8) / 16777216; };
const tvn = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = thv(ix, iy), b = thv(ix + 1, iy), c = thv(ix, iy + 1), d = thv(ix + 1, iy + 1); return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy; };
const tss = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
let tSeed = 0, tPar = TK[3];
function tH(x, z) {                                             // height above the ground base, metres
  const px0 = x + tSeed, pz0 = z + tSeed * .73;
  let c = 0, a = .5, f = .00011; for (let i = 0; i < 5; i++) { c += a * tvn(px0 * f, pz0 * f); f *= 2.03; a *= .5; }
  const w = tvn(px0 * .00007 + 9.1, pz0 * .00007 + 9.1), belt = tss(.5, .72, tvn(px0 * .000028 + w * .9, pz0 * .000045 + 4.4));
  let r1 = 1 - Math.abs(2 * tvn(px0 * .00021 + 3.7, pz0 * .00021 + 3.7) - 1); r1 *= r1; let r2 = 1 - Math.abs(2 * tvn(px0 * .00047 + 1.9, pz0 * .00047 + 6.1) - 1); r2 *= r2; let r3 = 1 - Math.abs(2 * tvn(px0 * .0011 + 8.3, pz0 * .0011 + 2.2) - 1); r3 *= r3;
  const rg = r1 + .5 * r2 * r1 + .25 * r3 * r2, cn = Math.abs(tvn(px0 * .00016 + w * 2, pz0 * .00016 + 1.3) - .5), can = tss(.05, 0, cn) * (1 - belt);
  return (c - .45) * tPar[0] + rg * belt * tPar[1] * .62 - can * tPar[2];
}
let tRm = 1e9;   // the planet's radius (m) in the frame planet-side; the ground curves away by d²/2R
const tDrop = (x, z) => { const dx = x - cC[0], dz = z - cC[1]; return (dx * dx + dz * dz) / (2 * tRm); };
// v1.35: the planet's recipe in JS: the same integer-hashed sphere noise as the shaders, so collision and trees sit on the ground you see
const sh3 = (x, y, z) => (Math.imul((Math.imul(x, 1597334673) ^ Math.imul(y, 3812015801 | 0) ^ Math.imul(z, 2798796415 | 0)) >>> 0, 1597334673) >>> 8) / 16777216;
const sv3 = (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let fx = x - ix, fy = y - iy, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t, A = L(L(sh3(ix, iy, iz), sh3(ix + 1, iy, iz), fx), L(sh3(ix, iy + 1, iz), sh3(ix + 1, iy + 1, iz), fx), fy), B = L(L(sh3(ix, iy, iz + 1), sh3(ix + 1, iy, iz + 1), fx), L(sh3(ix, iy + 1, iz + 1), sh3(ix + 1, iy + 1, iz + 1), fx), fy); return L(A, B, fz); };
const snJ = (x, y, z) => { x *= 4; y *= 4; z *= 4; return .55 * sv3(x, y, z) + .3 * sv3(x * 2.03 + 7, y * 2.03 + 7, z * 2.03 + 7) + .15 * sv3(x * 4.1 + 3, y * 4.1 + 3, z * 4.1 + 3); };
const cloudJ = (n) => { const w = [n[0] + snJ(n[0] * 2 + 5, n[1] * 2 + 5, n[2] * 2 + 5) * .32, n[1] + snJ(n[0] * 2.3 + 11, n[1] * 2.3 + 11, n[2] * 2.3 + 11) * .32, n[2] + snJ(n[0] * 1.8 + 2, n[1] * 1.8 + 2, n[2] * 1.8 + 2) * .32]; return tss(.52, .84, snJ(w[0] * 1.3, w[1] * 1.3, w[2] * 1.3) + (snJ(w[0] * 22 + 3, w[1] * 22 + 3, w[2] * 22 + 3) - .5) * .2 + (snJ(w[0] * 85 + 7, w[1] * 85 + 7, w[2] * 85 + 7) - .5) * .08); };
const tSphJ = (x, z) => mvP(v126PM, nrm([x - cC[0], tRm, z - cC[1]]));
const mvP = (M, v) => [M[0] * v[0] + M[3] * v[1] + M[6] * v[2], M[1] * v[0] + M[4] * v[1] + M[7] * v[2], M[2] * v[0] + M[5] * v[1] + M[8] * v[2]];
const sDetJ = (n) => { const a = (sx, o) => snJ(n[0] * sx + o, n[1] * sx + o, n[2] * sx + o) - .5; return [n[0] + a(37, 1) * .03 + a(170, 4) * .007, n[1] + a(41, 2) * .03 + a(163, 5) * .007, n[2] + a(39, 3) * .03 + a(177, 6) * .007]; };
function tHM(x, z) { const n = sDetJ(tSphJ(x, z)), k = tKind(), W1 = snJ(n[0] * 1.15 + .2, n[1] * 1.15 + .2, n[2] * 1.15 + .2), W2 = snJ(n[0] * 2.6 + .7, n[1] * 2.6 + .7, n[2] * 2.6 + .7); let mac, f = 1;
  if (k === 3) { const lm = W1 * .7 + W2 * .3; mac = (lm - .55) * 9000; f = tss(.5, .6, lm); } else if (k === 1) mac = (W1 - .5) * 1000; else mac = (W1 - .5) * TUNE.grRelief;
  return tH(x, z) * f + mac; }
const tGround = (x, z) => TGB + Math.max(tHM(x, z), tPar[3]) - tDrop(x, z);
const TGL = `
uniform vec4 uK,uT,uCv,uSkT,uSkT2;uniform vec3 uCam,uOa,uOb,uAir;uniform mat3 uPMt;
// v1.35: one planet. The orbit view, the clouds and the ground all read the same recipe on the unit sphere: integer-hashed
// noise, identical on the GPU and in JS (the ground's collision samples it too).
uint sh3(ivec3 p){uvec3 q=uvec3(p)*uvec3(1597334673u,3812015801u,2798796415u);return (q.x^q.y^q.z)*1597334673u;}
float shv(ivec3 p){return float(sh3(p)>>8u)*(1./16777216.);}
float sv3(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.-2.*f);ivec3 j=ivec3(i);
 float a=mix(mix(shv(j),shv(j+ivec3(1,0,0)),f.x),mix(shv(j+ivec3(0,1,0)),shv(j+ivec3(1,1,0)),f.x),f.y);
 float b=mix(mix(shv(j+ivec3(0,0,1)),shv(j+ivec3(1,0,1)),f.x),mix(shv(j+ivec3(0,1,1)),shv(j+ivec3(1,1,1)),f.x),f.y);return mix(a,b,f.z);}
uniform int uZero;
float sn(vec3 p){p*=4.;float r=0.;for(int o=0;o<3+uZero;o++){r+=(o==0?.55:o==1?.3:.15)*sv3(o==0?p:o==1?p*2.03+7.:p*4.1+3.);}return r;}
float cloudA(vec3 n){vec3 cw=n+vec3(sn(n*2.+5.),sn(n*2.3+11.),sn(n*1.8+2.))*.32;return smoothstep(.52,.84,sn(cw*1.3));}
uniform vec4 uGx;vec3 gEmT=vec3(0);
// v1.69: the planet genome: sub-types and features layered on each world type, the same in the orbit view and on the ground
vec3 gh3(vec3 p){p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yzz)*p.zyx);}
float gCrater(vec3 p,out float rim){vec3 i=floor(p),f=fract(p);float fl=0.;rim=0.;
 for(int q=0;q<8+uZero;q++){vec3 o=vec3(float(q&1),float((q>>1)&1),float((q>>2)&1)),h=gh3(i+o),c=o+(h-.5)*.7;float r=.16+.3*fract(h.x*7.3),d=length(f-c)/r;
  fl=max(fl,smoothstep(1.,.72,d));rim=max(rim,smoothstep(.14,0.,abs(d-1.)));}
 return fl;}
void gFeat(vec3 n,int k,vec4 g,vec3 ca,vec3 cb,vec3 L,float w,float w2,float w3,inout vec3 s,inout float cl,out vec3 em){em=vec3(0);int sb=int(g.x+.5);float a=g.y,b=g.z,c=g.w;
 float hi=sn(n*61.+3.),e=sn(n*4.+3.),rm=0.,fl=0.,cs=k==1&&sb==2?9.:k==2&&sb==3?7.:k==5&&sb==3?8.:k==7?6.+a*8.:0.;
 if(cs>0.)fl=gCrater(n*cs,rm);
 if(k==0){
  if(sb==1){for(int j=0;j<5+uZero;j++){vec3 h=gh3(vec3(float(j)*7.1,a*13.,3.3))*2.-1.,cc=normalize(vec3(h.x,h.y*.45,h.z));float d=acos(clamp(dot(n,cc),-1.,1.)),r=.07+.12*fract(h.x*9.);
    if(d<r*1.6){vec3 t=normalize(cross(cc,vec3(0.,1.,0.))+1e-4),bt=cross(cc,t);float sw=.5+.5*sin(atan(dot(n,bt),dot(n,t))*2.-d/r*10.);s=mix(s,mix(cb*1.25,ca*.55,sw),smoothstep(r*1.45,r*.5,d));}}}
  else if(sb==2){s=mix(ca,cb,.5+.5*sin(n.y*4.+w*1.2))*.9;s=mix(s,vec3(dot(s,vec3(.33))),.2);cl=0.;}
  else if(sb==3){em=vec3(1.,.38,.12)*(.45+.55*w2)*(.5+b);s=mix(s,s*vec3(1.1,.7,.5),.4);}
 }else if(k==1){
  if(sb==1){s=mix(vec3(.05,.02,.01),ca*.4,w2*.5);em=vec3(1.,.38,.08)*smoothstep(.35,.75,w*.6+w2*.4)*1.6;}
  else if(sb==2){vec3 io=mix(vec3(.92,.82,.3),vec3(.85,.45,.15),smoothstep(.3,.7,w2));io=mix(io,vec3(.95,.95,.85),smoothstep(.75,.9,w3)*.5);s=mix(io,vec3(.08,.05,.03),fl*.8);em=vec3(1.,.45,.1)*fl*.7;}
  else if(sb==3){s=vec3(.03,.03,.035)*(.6+.8*w2);em=vec3(.6,.8,1.)*step(.93,hi)*.9;}
  else em=vec3(1.,.4,.1)*smoothstep(.045,0.,abs(e-.5))*(.5+a)*1.4;
 }else if(k==2){
  if(sb==1)s=mix(s,cb*.5,smoothstep(.04,0.,abs(e-.5))*.85);
  else if(sb==2){s=mix(s,vec3(.92,.9,.86),smoothstep(.45,.6,w));s*=1.-.3*smoothstep(.03,0.,abs(fract(w3*9.)-.5)-.44);}
  else if(sb==3){s=mix(s,s*.6,fl*.7)+rm*.09;}
 }else if(k==3){
  vec3 sea=mix(vec3(.02,.07,.16),ca*.8,.62),grd=mix(cb,ca*.75+.08,smoothstep(.25,.75,w2));
  if(sb==1)s=mix(sea,grd,smoothstep(.6,.66,w3*.65+w2*.35));
  else if(sb==2){s=mix(sea*.7,sea*1.15,w2);cl=max(cl,smoothstep(.42,.75,w)*.75);}
 }else if(k==4){
  if(sb==1)s=mix(s,vec3(.36,.12,.42)*(.7+.5*w2),.55);
  else if(sb==2)s=mix(s,vec3(.5,.1,.08)*(.7+.5*w2),.55);
  else if(sb==3)em=vec3(.2,.9,.7)*smoothstep(.55,.8,w3)*.7;
 }else if(k==5){
  if(sb==1){s=mix(s,vec3(.55,.25,.15),smoothstep(.03,0.,abs(e-.5))*.85);s=mix(s,vec3(.6,.3,.2),smoothstep(.02,0.,abs(w3-.5))*.5);}
  else if(sb==2){s=mix(s,vec3(.85,.55,.25),.45);cl=max(cl,.25);}
  else if(sb==3){s=mix(s,s*.7,fl*.6)+rm*.1;}
 }else if(k==6){
  if(sb==1)s=mix(s,mix(vec3(.02,.08,.2),ca*.6,.4),smoothstep(.55,.72,dot(n,L)));
 }else if(k==7){
  if(sb==1){s=vec3(.025,.025,.03)*(.7+.6*w2);em=vec3(.8,.9,1.)*step(.95,hi)*.9;}
  else if(sb==2)s=mix(vec3(.38,.36,.34),vec3(.55,.25,.12),smoothstep(.4,.7,w2))*(.8+.3*w3);
  else if(sb==3){vec3 ir=.5+.5*cos(6.283*(w2*1.5+n.y+vec3(0.,.33,.67)));s=mix(s,ir*.6,.6);em=ir*step(.94,hi)*1.1;}
  s=mix(s,s*.6,fl*.75)+rm*.07;
 }
 if(b>.01&&k!=0&&k!=1){float cap=smoothstep(1.-b*.55-.04,1.-b*.55+.04,abs(n.y)+(w-.5)*.12);s=mix(s,vec3(.88,.92,.96),cap*.9);}
 if(c>.01){float cty=smoothstep(.62,.8,hi)*smoothstep(.5,.7,w3);em+=vec3(1.,.78,.45)*cty*c*1.2;}
}
vec3 surfS(vec3 n,int k,vec3 ca,vec3 cb,vec3 L,out float land,out float cl){float w=sn(n*1.15+.2),w2=sn(n*2.6+.7),w3=sn(n*5.2+1.4);vec3 s=mix(ca,cb,w2);cl=0.;land=1.;
  if(k==0){}
  else if(k==1){s=mix(mix(vec3(.045,.016,.01),ca*.3,.6),mix(vec3(.2,.07,.03),cb*.3,.6),w2);land=smoothstep(.07,0.,abs(fract(w*2.4+w2)-.5)-.4);cl=0.;}
  else if(k==2){float dune=.5+.5*sin(n.x*16.+w*5.);s=mix(ca,cb,smoothstep(.15,.85,w2*.55+dune*.45));cl=smoothstep(.74,.94,w)*.16;land=1.;}
  else if(k==3){land=smoothstep(.46,.64,w*.7+w2*.3);vec3 sea=mix(vec3(.02,.07,.16),ca*.8,.62),grd=mix(cb,ca*.75+.08,smoothstep(.25,.75,w2));s=mix(sea,grd,land);cl=smoothstep(.58,.86,w2)*.38;}
  else if(k==4){float bd=.5+.5*sin(n.y*5.2+w*2.4);s=mix(ca,cb,bd);s=mix(s,mix(vec3(.12,.32,.06),cb.brg*.55,.55),smoothstep(.35,.8,w3)*.45);cl=smoothstep(.38,.72,w)*.42;land=0.;}
  else if(k==6){float hot=smoothstep(-.08,.4,dot(n,L));vec3 cold=mix(vec3(.5,.66,.8),cb,.6),hotc=mix(ca*.3,mix(vec3(.95,.32,.06),ca,.45),smoothstep(.1,0.,abs(w-.48)));s=mix(cold,hotc,hot);cl=smoothstep(.72,.92,w2)*.12;land=hot;}
  else if(k==7){float br=smoothstep(.12,0.,abs(w-.4)-.07);s=mix(ca*.5+.03,cb,w2)*(1.-br*.7);cl=0.;land=0.;}
  else{s=mix(mix(vec3(.8,.9,.97),cb,.4),mix(ca,vec3(.72,.86,.95),.2),.4+.2*w2);s=mix(s,ca*.4,smoothstep(.045,0.,abs(fract(n.y*5.+w*2.4)-.5)-.47)*.6);cl=smoothstep(.66,.9,w)*.2;land=1.;}

 {vec3 gem;gFeat(n,k,uGx,ca,cb,L,w,w2,w3,s,cl,gem);gEmT=gem;}
 s=mix(vec3(dot(s,vec3(.3,.5,.2))),s,1.25);s*=.94+.06*w3;return s;}

uint thu(ivec2 p){uvec2 q=uvec2(p)*uvec2(1597334673u,3812015801u);return (q.x^q.y)*1597334673u;}
float thv(ivec2 p){return float(thu(p)>>8u)*(1./16777216.);}
float tvn(vec2 x){vec2 i=floor(x),f=x-i;f=f*f*(3.-2.*f);ivec2 j=ivec2(i);
 return mix(mix(thv(j),thv(j+ivec2(1,0)),f.x),mix(thv(j+ivec2(0,1)),thv(j+ivec2(1,1)),f.x),f.y);}
float tH(vec2 p){p+=vec2(uT.w,uT.w*.73);float c=0.,a=.5,f=.00011;for(int i=0;i<5;i++){c+=a*tvn(p*f);f*=2.03;a*=.5;}
 float w=tvn(p*.00007+9.1),belt=smoothstep(.5,.72,tvn(vec2(p.x*.000028+w*.9,p.y*.000045+4.4)));
 float r1=1.-abs(2.*tvn(p*.00021+3.7)-1.);r1*=r1;float r2=1.-abs(2.*tvn(vec2(p.x*.00047+1.9,p.y*.00047+6.1))-1.);r2*=r2;float r3=1.-abs(2.*tvn(vec2(p.x*.0011+8.3,p.y*.0011+2.2))-1.);r3*=r3;
 float rg=r1+.5*r2*r1+.25*r3*r2,cn=abs(tvn(vec2(p.x*.00016+w*2.,p.y*.00016+1.3))-.5),can=smoothstep(.05,0.,cn)*(1.-belt);
 return (c-.45)*uK.x+rg*belt*uK.y*.62-can*uK.z;}

float cloudD(vec3 n,float cz){vec3 cw=n+vec3(sn(n*2.+5.),sn(n*2.3+11.),sn(n*1.8+2.))*.32;float v=sn(cw*1.3);if(cz>0.)v+=((sn(cw*22.+3.)-.5)*.2+(sn(cw*85.+7.)-.5)*.08)*cz;return smoothstep(.52,.84,v);}
vec3 sDet(vec3 n,float cz){return cz<=0.?n:n+((vec3(sn(n*37.+1.),sn(n*41.+2.),sn(n*39.+3.))-.5)*.03+(vec3(sn(n*170.+4.),sn(n*163.+5.),sn(n*177.+6.))-.5)*.007)*cz;}
vec3 tSph(vec2 w){return uPMt*normalize(vec3(w.x-uCv.x,uCv.z,w.y-uCv.y));}
float tHM(vec2 w){vec3 n=sDet(tSph(w),1.);int k=int(uT.x+.5);float W1=sn(n*1.15+.2),W2=sn(n*2.6+.7),f=1.,mac;   // the ground's big shapes come from the planet's own recipe: seas where orbit shows sea
 if(k==3){float lm=W1*.7+W2*.3;mac=(lm-.55)*9000.;f=smoothstep(.5,.6,lm);}else if(k==1)mac=(W1-.5)*1000.;else mac=(W1-.5)*uSkT2.x;
 return tH(w)*f+mac;}
vec3 tHaze(vec3 d){vec3 L=uSun.xyz;float sunH=smoothstep(-.25,.25,L.y+.15);vec3 sunT=uSunC.rgb/max(max(uSunC.r,uSunC.g),max(uSunC.b,.05));
 vec3 at=mix(uAir*mix(vec3(1.),sunT,.55),uOa,.25);float sdh=pow(max(dot(normalize(vec3(d.x,0.,d.z)+1e-4),normalize(vec3(L.x,0.,L.z)+1e-4)),0.),3.);
 return mix(at*at*.22,mix(at,vec3(.86,.89,.93),uSkT.x)*(.55+.45*sunH)*uSkT.y,sunH)+mix(vec3(1.,.55,.25),uSunC.rgb,.4)*sdh*(.15+.6*sunH)*(.4+.6*smoothstep(.35,-.05,L.y));}
`;
const TER_V = HD + TGL + `uniform vec4 uLv;layout(location=0)in vec2 aG;out vec3 vW,vN,vS;out float vH;
void main(){float cell=uLv.x;vec2 cam=uCam.xz,o=floor(cam/(cell*2.))*cell*2.;vec2 w=o+aG*cell;
 float dm=max(abs(w.x-cam.x),abs(w.y-cam.y))/(32.*cell),mo=uLv.y>.5?0.:smoothstep(.72,.94,dm);w-=mod(aG,2.)*cell*mo;
 float h=tHM(w),e=max(cell,6.),hx=tHM(w+vec2(e,0.)),hz=tHM(w+vec2(0.,e));vH=h;vS=tSph(w);float hs=max(h,uK.w);
 vN=normalize(vec3(-(max(hx,uK.w)-hs)/e,1.,-(max(hz,uK.w)-hs)/e));vec2 dc=w-uCv.xy;vW=vec3(w.x,uT.z+hs-dot(dc,dc)/(2.*uCv.z),w.y);
 gl_Position=uVP*vec4(vW-uCam,1.);}`;
const TER_F = HD + TGL + `uniform vec4 uC;uniform float uTf,uTe;in vec3 vW,vN,vS;in float vH;out vec4 o;
void main(){vec3 N=normalize(vN),L=uSun.xyz,d=vW-uCam;float dist=length(d);d/=dist;int k=int(uT.x+.5);
 float slope=1.-N.y,pn=tvn(vW.xz*.004),pf=tvn(vW.xz*.035);vec3 sunT=uSunC.rgb/max(max(uSunC.r,uSunC.g),max(uSunC.b,.05));
 vec3 ca=uOa,cb=uOb,s;float dune=.5+.5*sin(vW.x*.0021+pn*5.);
 if(k==2)s=mix(ca,cb,smoothstep(.15,.85,pf*.55+dune*.45));
 else if(k==3)s=mix(cb,ca*.75+.08,smoothstep(.25,.75,pn));
 else if(k==4){s=mix(ca,cb,.5+.5*sin(vW.z*.0013+pn*2.4));s=mix(s,vec3(.12,.32,.06),smoothstep(.35,.8,pf)*.45);}
 else if(k==1)s=mix(vec3(.045,.016,.01),vec3(.2,.07,.03),pn);
 else if(k==5)s=mix(vec3(.8,.9,.97),mix(ca,vec3(.72,.86,.95),.45),.4+.2*pn);
 else s=mix(vec3(.5,.66,.8),cb,.35);
 s=mix(vec3(dot(s,vec3(.3,.5,.2))),s,1.22);
 {float ld,clv;vec3 so=surfS(sDet(normalize(vS),1.),k,ca,cb,uPMt*L,ld,clv);s=mix(s,so,.6);s=mix(s,vec3(.92,.93,.95),clv*.5);}   // the colours you saw from orbit, with the close-up detail on top
 vec3 rock=mix(s*.5,vec3(.2,.19,.18),.45)*(.75+.5*pf),sand=mix(ca,vec3(.76,.62,.42),.4);
 vec3 c=mix(s,rock,smoothstep(.2,.48,slope)*(k==5?.6:1.));
 if(uK.w>-1e8&&vH<uK.w+18.&&k!=2)c=mix(c,sand,smoothstep(uK.w+18.,uK.w+4.,vH));                         // beaches
 if(uC.y<1e8)c=mix(c,vec3(.92,.95,1.),smoothstep(uC.y-80.,uC.y+120.,vH+pn*160.)*smoothstep(.55,.35,slope));  // snow on the heights
 c*=.85+.3*pf;
 {float fd=1.-smoothstep(300.,4500.,dist),fd2=1.-smoothstep(60.,900.,dist);   // v1.56: close-range detail in place of the trees: colour breakup at three scales, strata on rock, growth, ripples, small relief in the light
  float m1=tvn(vW.xz*.11),m2=tvn(vW.xz*.6),m3=tvn(vW.xz*2.7);
  c*=mix(1.,.78+.44*m1,fd)*mix(1.,.86+.28*m2,fd2)*mix(1.,.9+.2*m3,fd2);
  float rk=smoothstep(.2,.48,slope);c=mix(c,c*(.78+.44*step(.5,fract(vH*.045+m1*.6))),rk*fd*.6);
  if(k==3||k==4){float g=smoothstep(.55,.75,m1*.6+pn*.4)*smoothstep(.3,.12,slope)*fd;c=mix(c,mix(cb,vec3(.16,.3,.08),.5)*(.7+.5*m2),g*.55);}
  if(k==2)c*=1.+.12*sin(vW.x*.09+vW.z*.05+m1*4.)*fd;
  vec2 gq=vec2(tvn(vW.xz*.6+vec2(.37,0.))-m2,tvn(vW.xz*.6+vec2(0.,.37))-m2)*fd2;N=normalize(N+vec3(gq.x,0.,gq.y)*1.6);}
 float ndl=max(dot(N,L),0.),sunH=smoothstep(-.25,.25,L.y+.15);vec3 at=mix(uAir*mix(vec3(1.),sunT,.55),uOa,.25);
 vec3 col=c*(uSunC.rgb*ndl*1.25+at*at*(.07+.16*sunH)*(.6+.4*N.y)+.01)+gEmT*(1.-sunH*.85)*.7;
 if(uK.w>-1e8&&vH<uK.w){   // v1.45 water: shallow to deep colour, moving waves, the sky reflected by angle, a sun glint, foam at the shore
  float wa=.09*uSkT2.w*(1.-smoothstep(1500.,25000.,dist)),tt=TIME;vec2 wp=vW.xz;
  float w1=sv3(vec3(wp*.006+vec2(tt*.05,tt*.03),1.)),w2=sv3(vec3(wp*.025-vec2(tt*.09,-tt*.06),2.)),w3=sv3(vec3(wp*.006+vec2(tt*.05,tt*.03)+vec2(.9,0.),1.)),w4=sv3(vec3(wp*.025-vec2(tt*.09,-tt*.06)+vec2(0.,.9),2.));
  vec3 Nw=normalize(vec3((w1-w3)*wa+(w2-w4)*wa*.5,1.,(w1-w4)*wa*.6+(w2-w3)*wa*.4));
  float dep=smoothstep(uK.w-2.,uK.w-90.,vH);vec3 wc=mix(mix(vec3(.05,.32,.36),uOa*.6+vec3(0.,.12,.14),.35),mix(vec3(.01,.05,.12),uOa*.25,.3),dep)*(.25+.75*sunH);
  vec3 R=reflect(d,Nw);R.y=abs(R.y);float Fr=.02+.98*pow(1.-max(dot(-d,Nw),0.),5.);
  vec3 sky=mix(tHaze(R),at*(uSkT.z+.48*sunH)*vec3(.72,.86,1.)*uSkT.y,smoothstep(0.,.55,R.y));
  col=mix(wc,sky*.85,clamp(Fr*uSkT2.z,0.,.8))+uSunC.rgb*(pow(max(dot(R,L),0.),140.)*3.+pow(max(dot(R,L),0.),14.)*.12)*sunH*uSkT2.y;
  float fo=smoothstep(uK.w-9.,uK.w-1.,vH)*(.55+.45*sv3(vec3(wp*.05+tt*.2,3.)));col=mix(col,vec3(.9,.94,.96)*(.3+.7*sunH),fo*.7);}
 if(k==1){float cn=smoothstep(.62,1.,uC.z*(1.-smoothstep(-500.,-80.,vH)));col+=vec3(1.,.32,.05)*cn*(1.5+.5*sin(TIME*.6+pf*9.));}  // lava pooled in the canyon floors
 float f=(1.-exp(-dist/uC.x))*.9;float ea=uTf*(1.-smoothstep(uC.w*.55,uC.w*.95,dist)*uTe);   // v1.33: the ground fades in over the planet seen from above, and its far edge melts into it
 o=vec4(mix(col,tHaze(d),f),ea);}`;
// trees: a few triangles each, instanced, only near the ground
const VEG_V = HD + TGL + `layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec4 aI;out vec3 vW,vN2;out float vR;
void main(){vec3 p=aP*aI.w;vW=aI.xyz+p;vN2=aN;vR=fract(aI.x*.137+aI.z*.071);gl_Position=uVP*vec4(vW-uCam,1.);}`;
const VEG_F = HD + TGL + `in vec3 vW,vN2;in float vR;out vec4 o;
void main(){vec3 N=normalize(vN2),L=uSun.xyz,d=vW-uCam;float dist=length(d);d/=dist;int k=int(uT.x+.5);
 vec3 sunT=uSunC.rgb/max(max(uSunC.r,uSunC.g),max(uSunC.b,.05)),at=mix(uAir*mix(vec3(1.),sunT,.55),uOa,.25);float sunH=smoothstep(-.25,.25,L.y+.15);
 vec3 c=k==4?mix(vec3(.04,.16,.05),uOb*.45,.3+.3*vR):k==2?vec3(.25,.3,.12):mix(vec3(.05,.15,.05),mix(uOb,uOa*.75+.08,vR)*.45,.45);
 if(N.y<-.5)c=vec3(.12,.08,.05);
 vec3 col=c*(uSunC.rgb*(max(dot(N,L),0.)*.8+.2)*1.05+at*at*(.15+.25*sunH)+.01);
 float f=(1.-exp(-dist/9000.))*.85;o=vec4(mix(col,tHaze(d),max(f,smoothstep(900.,1150.,dist))),1.);}`;
let terBusy = 0;
let P_PLS = null;
function plsQ(front) { if (P_PLS || dgOff('plasma')) return; bq('plasma', () => progA(PLS_V, PLS_F).then((p) => { P_PLS = p; }), front); }
function terBuild(front) {   // the ground and the trees
  if (dgOff('ground')) return;
  const g = () => !TP && bq('ground', () => progA(TER_V, TER_F).then((p) => { TP = p; }), front), t = () => TUNE.trees && !VP && bq('trees', () => progA(VEG_V, VEG_F).then((p) => { VP = p; }), front);
  if (front) { t(); g(); } else { g(); t(); } }
let TP = null, VP = null, tVA = null, tN0 = 0, tVA1 = null, tN1 = 0, vVA = null, vIB = null, vN = 0, vCnt = 0, vAt = [1e9, 1e9], vData = null;
function v126Boot() {
  try {
    // v1.46: the ground's programs build in the background (terBuild), not here at load
    const mk = (ring) => { const v = [], idx = [], id = (x, z) => (z + 32) * 65 + (x + 32);
      for (let z = -32; z <= 32; z++) for (let x = -32; x <= 32; x++) v.push(x, z);
      for (let z = -32; z < 32; z++) for (let x = -32; x < 32; x++) { if (ring && x >= -15 && x < 15 && z >= -15 && z < 15) continue; idx.push(id(x, z), id(x, z + 1), id(x + 1, z), id(x + 1, z), id(x, z + 1), id(x + 1, z + 1)); }
      const va = gl.createVertexArray(); gl.bindVertexArray(va);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
      gl.bindVertexArray(null); return [va, idx.length]; };
    [tVA, tN0] = mk(0); [tVA1, tN1] = mk(1);
    // a tree: a six-sided cone of canopy on a short trunk (unit height, scaled per instance)
    const P = [], Nn = [], add = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map((q) => q / l); for (const p of [a, b, c]) { P.push(...p); Nn.push(...n); } };
    for (let i = 0; i < 6; i++) { const a0 = i / 6 * 6.283, a1 = (i + 1) / 6 * 6.283, r = .38, t = .09;
      add([0, 1, 0], [Math.cos(a1) * r, .28, Math.sin(a1) * r], [Math.cos(a0) * r, .28, Math.sin(a0) * r]);
      add([Math.cos(a0) * r, .28, Math.sin(a0) * r], [Math.cos(a1) * r, .28, Math.sin(a1) * r], [0, .18, 0]);
      add([Math.cos(a0) * t, .3, Math.sin(a0) * t], [Math.cos(a0) * t, -.2, Math.sin(a0) * t], [Math.cos(a1) * t, .3, Math.sin(a1) * t]); }
    vVA = gl.createVertexArray(); gl.bindVertexArray(vVA);
    const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    const nb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(Nn), gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 12, 0);
    vIB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vIB); gl.bufferData(gl.ARRAY_BUFFER, 4 * 4 * 9000, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null); vN = P.length / 3; vData = new Float32Array(4 * 9000);
  } catch (e) { console.error('v126 terrain', e); TP = null; terBusy = 2; }
}
function vegBuild() {                                            // trees around you, re-placed as you move: density by noise, never on steep ground or water
  const den = tPar[4]; vCnt = 0; if (!den) return;
  const R = LV >= 1 ? 700 : 1050, C = 22, x0 = Math.floor((px - R) / C), x1 = Math.floor((px + R) / C), z0 = Math.floor((pz - R) / C), z1 = Math.floor((pz + R) / C);
  for (let gz = z0; gz <= z1 && vCnt < 9000; gz++) for (let gx = x0; gx <= x1 && vCnt < 9000; gx++) {
    const h0 = thv(gx * 7 + 11, gz * 13 + 5); if (h0 > den * 1.15) continue;
    const x = (gx + thv(gx, gz + 77)) * C, z = (gz + thv(gx + 91, gz)) * C, dx = x - px, dz = z - pz; if (dx * dx + dz * dz > R * R) continue;
    if (tvn((x + tSeed) * .0021, (z + tSeed) * .0021) < 1 - den) continue;
    const h = tHM(x, z); if (h < tPar[3] + 6 || h > tPar[5] - 60) continue;
    const s = Math.abs(tHM(x + 8, z) - h) + Math.abs(tHM(x, z + 8) - h); if (s > 7) continue;
    const sc = (tKind() === 4 ? 34 : tKind() === 2 ? 7 : 22) * (.6 + .8 * thv(gx + 5, gz + 3));
    vData.set([x, TGB + h - tDrop(x, z), z, sc], vCnt * 4); vCnt++; }
  gl.bindBuffer(gl.ARRAY_BUFFER, vIB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, vData, 0, vCnt * 4);
}
function v126Draw(vd) {
  if (!TP || !hasTerr() || v126tf <= .02) return;
  const dT = gl.isEnabled(gl.DEPTH_TEST), cF = gl.isEnabled(gl.CULL_FACE), bl = gl.isEnabled(gl.BLEND);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const k = SYS.atm - 1, kind = tKind(), oa = [SYS.pa[k * 4], SYS.pa[k * 4 + 1], SYS.pa[k * 4 + 2]], ob = [SYS.pb[k * 3], SYS.pb[k * 3 + 1], SYS.pb[k * 3 + 2]];
  const set = (P) => { const u = P.u; gl.useProgram(P.p); gl.uniform4f(u.uK, tPar[0], tPar[1], tPar[2], tPar[3] > -1e8 ? tPar[3] : -1e9); gl.uniform4f(u.uT, kind, 0, TGB, tSeed);
    gl.uniform3f(u.uCam, px + eox, py + eoy, pz + eoz); if (u.uCv) gl.uniform4f(u.uCv, cC[0], cC[1], tRm, 1); gl.uniform3f(u.uOa, ...oa); gl.uniform3f(u.uOb, ...ob); if (u.uGx) gl.uniform4fv(u.uGx, gxOf(SYS.atm - 1)); gl.uniform3f(u.uAir, ...v126Air); if (u.uPMt) gl.uniformMatrix3fv(u.uPMt, false, v126PM); if (u.uSkT) gl.uniform4f(u.uSkT, TUNE.skyPale, TUNE.skyBright, TUNE.skyTwi, TUNE.skyHaze); if (u.uSkT2) gl.uniform4f(u.uSkT2, TUNE.grRelief, TUNE.waterShine, TUNE.waterSky, TUNE.waterWave); if (u.uTf) gl.uniform1f(u.uTf, v126tf); if (u.uTe) gl.uniform1f(u.uTe, tss(TCLOUD - 2500, TCLOUD + 200, py)); };
  set(TP); const lv = LV >= 1 ? 7 : 8, rMax = 12 * (1 << (lv - 1)) * 32;
  gl.uniform4f(TP.u.uC, TUNE.grFog, tPar[5], 1, rMax);   // v1.33: denser aerial haze, so height reads
  for (let l = 0; l < lv; l++) { gl.uniform4f(TP.u.uLv, 12 * (1 << l), l === lv - 1 ? 1 : 0, 0, 0); gl.bindVertexArray(l ? tVA1 : tVA); gl.drawElements(gl.TRIANGLES, l ? tN1 : tN0, gl.UNSIGNED_SHORT, 0); }
  if (vCnt && VP && TUNE.trees) { set(VP); gl.bindVertexArray(vVA); gl.drawArraysInstanced(gl.TRIANGLES, 0, vN, vCnt); }
  gl.bindVertexArray(VA0); gl.depthFunc(gl.LEQUAL);
  if (!dT) gl.disable(gl.DEPTH_TEST); if (cF) gl.enable(gl.CULL_FACE); if (!bl) gl.disable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
}
// ---- v1.30: one planet. The ground below is the planet seen from space, drawn from the inside: same surface, true radius, same light.
// cM maps the planet-side frame (y up, x/z across the ground) to the space frame at the point where you came down.
let keepNeb = 0, v126Hh = 0, v126KeyC = '', v126Heat = 0;
// v1.43: re-entry hides the switch. The heat builds while you're still in space (from ~50 km up), peaks in a plasma flare at the exact
// moment the planet-side view takes over, then burns off as you descend.
let heatFlare = 0, heatNear = 1e9, heatBlk = 0;
// v1.56: leaving the air: the last ~3.5 km of the climb close into a cloud-break that peaks at the switch to space and opens on the
// system's own haze. Past ~1.5 km below the top the climb is committed: it carries on by itself, so the transition can't be broken off.
let exV = 0, exF = 0, exS = 0, exT = 0, exCommit = 0, hhPrevX = 0, entT = -99, exT0 = 0, exH0 = 0, exPF = 0, exPV = 0;
// v1.65: after entry the heat holds through the flare, then tapers smoothly as the air takes your speed
function heatTick(dt) { TCLOUD = TGB + TUNE.cldBase * 1000; TCTOP = TGB + Math.max(TUNE.cldBase + .5, TUNE.cldTop) * 1000;
  if (BRX && SYS.atm && dt > 0 && brHP >= 0) { const rate = (v126Hh - brHP) / dt; if (rate > 5) brUp = 1; else if (rate < -5) brUp = 0; } brHP = SYS.atm ? v126Hh : -1;
  if (BRX) brDimTo(!SYS.atm || !brUp ? 0 : brSky() ? brProg(v126Hh / 1000) : isCont() ? sm(TOUT - TGB - 3000, TOUT - TGB, v126Hh) : 0, dt);
  if (brSky() && (brUp || v126Hh / 1000 < TUNE.cldBase)) brIn = 0;
  if (brSky() && (brUp || !brIn)) { brP = 0; brS = Math.max(0, brS - dt * 3); v126Heat = brS; heatFlare = sm(.55, 1, brS); exV = 0; exF = 0; exCommit = 0; plsT += dt * .2; return; }
  if (BRX && SYS.atm && isCont() && !hasTerr()) { exCommit = 0; exV = 0; exF = 0; }
  if (brSky()) { brSet(v126Hh / 1000, dt); exV = 0; exF = 0; exCommit = 0; plsT += dt * (.2 + .8 * Math.min(1, v126Heat + heatFlare * .5)); const h = v126Heat * v126Heat; v126Fc = [1, .55 + .3 * (1 - h), .25 + .5 * (1 - h)]; flash = Math.max(flash, heatFlare * heatFlare * .25 * TUNE.heatPeak); trauma = Math.max(trauma, (h * .3 + heatFlare * .4) * TUNE.shake / .4); return; }
  if (SYS.atm && isCont()) { const up = (v126Hh > hhPrevX + 40 * dt && tm - entT > 2) || exCommit; hhPrevX = v126Hh; const want = up ? Math.pow(tss(TOUT - TGB - 1500, TOUT - TGB, v126Hh), 1.4) : 0;   // v1.57: starts at 21 km (arrival is at 20), only 8 s after entry and on a real climb
    if (!exCommit && !BRX) { exV = Math.max(want * .5, exV - dt * .8); exS = 0; if (want > .3 && up) { exCommit = 1; exT0 = tm; exH0 = v126Hh; } }
    if (exCommit) { const p = Math.min(1, (tm - exT0) / TUNE.exitTime), ht = exH0 + (TOUT - TGB + 60 - exH0) * (p * p * (3 - 2 * p) * .5 + p * .5);   // v1.63: the climb out runs on a timeline: the cloud-break builds softly and peaks at the switch
      if (ht > v126Hh) py += ht - v126Hh; exV = Math.max(exV, .2 + .6 * sm(0, 1, p)); exF = Math.max(exF, sm(.65, 1, p) * .75); } }
  else { exCommit = 0; const q = (tm - exT) / 2.6; if (exS) { exF = exPF * (1 - sm(0, 1, q)); exV = exPV * (1 - sm(0, .7, q)); } else { exV = Math.max(0, exV - dt * 1.1); exF = Math.max(0, exF - dt); } }   // and eases out over ~2.5 s
  if (heatFlare > 0 && tm > heatHoldT) heatFlare = SYS.atm && tm - entT < 30 ? Math.min(heatFlare, 1 - sm(0, TUNE.heatFlareT, tm - heatHoldT)) : Math.max(0, heatFlare - dt / TUNE.heatFlareT);   // v1.65: after the hold the flare eases off on a curve (was linear)
  plsT += dt * (.2 + .8 * Math.min(1, v126Heat + heatFlare * .5));   // the plasma's flow slows as the heat bleeds off
  if (v126Heat > 0 || heatFlare > 0) { if (SYS.atm) { if (tm - entT < 40 && tm >= heatHoldT) v126Heat = Math.min(v126Heat, 1 - sm(0, TUNE.heatFade, tm - heatHoldT)); else if (tm >= heatHoldT) v126Heat = Math.max(0, v126Heat - dt / TUNE.heatFade * (vy > 0 ? 3 : 1)); } const h = v126Heat * v126Heat; v126Fc = [1, .55 + .3 * (1 - h), .25 + .5 * (1 - h)];
    flash = Math.max(flash, heatFlare * heatFlare * .25 * TUNE.heatPeak); trauma = Math.max(trauma, (h * .3 + heatFlare * .4) * TUNE.shake / .4); }
}
let heatHoldT = 0, plsT = 0;
// v1.89: one burn progress from altitude (km above the ground base): 0 at 20 km, rising to 1 at the middle of the cloud deck, back to 0
// at the deck's base. Entry and exit read the same curve, so the exit mirrors the entry; the space/sky swap happens at the peak.
// brS is the only smoothing: a ~0.2 s ease of the altitude value, never a timer.
let brP = 0, brS = 0;
const brPk = () => (TUNE.cldBase + TUNE.cldTop) / 2;
function brProg(a) { const pk = brPk(); return a >= 20 ? 0 : a > pk ? sm(20, pk, a) : 1 - sm(pk, TUNE.cldBase, a); }
function brSet(a, dt) { brP = brProg(a); brS += (brP - brS) * Math.min(1, dt / .2); v126Heat = brS; heatFlare = sm(.55, 1, brS); }
const brSky = () => BRX && SYS.atm && hasTerr();
// the swap altitudes (world y): in at the peak, out 250 m above it, so one never bounces into the other
// v1.91: leaving is a blackout, not a burn: the view dims with altitude as you climb toward the swap, then space snaps in clear.
// No committed climb either: you fly yourself out (the old timed exit carried you up and froze the throttle).
let brDim = 0, brHP = 0, brUp = 0, brIn = 0, brOut = 0, brOutA = 0, brAltS = 1e9, blkK = '';   // brIn: this descent came in from space (only then does the sky show the burn)
// v1.92: a pilot's blackout, not a black screen: the colour drains, the view tunnels in from the edges with a dark red tint, the
// centre goes last. Through the swap the screen is dark; then it lifts like smoke clearing (grey haze and blur thinning with altitude).
const blkD = document.createElement('div'); blkD.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;display:none'; document.body.appendChild(blkD);
function brDimTo(tgt, dt) { brDim += (tgt - brDim) * Math.min(1, dt / .2);
  let sm2 = 0; if (brOut && !SYS.atm) { sm2 = 1 - sm(brOutA, brOutA + 2, brAltS); if (sm2 <= .002) brOut = 0; } else if (SYS.atm) brOut = 0;
  let k, css;
  if (sm2 > .002) { const g = Math.round(120 * Math.min(1, (1 - sm2) / .35)); k = 's' + Math.round(sm2 * 200); css = `display:block;background:rgba(${g},${g},${g + 8},${(sm2 * .95).toFixed(3)});backdrop-filter:blur(${(9 * sm2).toFixed(1)}px);-webkit-backdrop-filter:blur(${(9 * sm2).toFixed(1)}px)`; }
  else if (brDim > .004) { const v = brDim, r0 = 88 * Math.pow(1 - v, .85), c = Math.max(0, (v - .8) / .2), e = Math.min(1, v * 1.3); k = 'd' + Math.round(v * 200);
    css = `display:block;background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,${c.toFixed(3)}) 0%,rgba(0,0,0,${c.toFixed(3)}) ${r0.toFixed(1)}%,rgba(14,2,2,${e.toFixed(3)}) ${(r0 + 38).toFixed(1)}%);backdrop-filter:grayscale(${Math.min(1, v * 1.4).toFixed(2)}) brightness(${(1 - .3 * v).toFixed(2)});-webkit-backdrop-filter:grayscale(${Math.min(1, v * 1.4).toFixed(2)}) brightness(${(1 - .3 * v).toFixed(2)})`; }
  else { k = ''; css = 'display:none'; }
  if (k !== blkK) { blkK = k; blkD.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;' + css; } }
const tOutY = () => brSky() ? TGB + (brPk() + .25) * 1000 : TOUT;
function v126Burn() { if (BRX) { brIn = 1; brUp = 0; brHP = -1; } if (BRX && hasTerr()) { entT = tm; exV = 0; exF = 0; exCommit = 0; tip('Atmospheric entry · the air takes your speed', 4000); return; } heatHoldT = tm + TUNE.heatHold; entT = tm; exV = 0; exF = 0; exCommit = 0; v126Heat = 1; heatFlare = 1; trauma = Math.max(trauma, .45); tip('Atmospheric entry · the air takes your speed', 4000); }   // re-entry: a few seconds of heat on the canopy while the air bleeds the speed off   // set just before a continuous hop: the sky you are in stays the sky you were in
let cOn = 0, cM = [1, 0, 0, 0, 1, 0, 0, 0, 1], cC = [0, 0], cS0 = [0, 1, 0], cAx = [1, 0, 0], cT0 = 0;
const v126PM = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
const v126PL = new Float32Array(NPL * 3);   // each planet's light: from its star, fixed per place, the same from far off, up close and from inside
function v126Lights() { if (SYS.atm || !sysP) return; for (let k = 0; k < NPL; k++) { const P = sysP[k]; if (!P) { v126PL.fill(0, k * 3, k * 3 + 3); continue; } const L = starDir(P); v126PL.set(L, k * 3); } }
// v1.34: one star, at one place in the system: every world lit from where it really is
const starDir = (P) => nrm([STARG[0] - sysO[0] - P[0], STARG[1] - sysO[1] - P[1], STARG[2] - sysO[2] - P[2]]);
let v126PG = [0, 0, 0, 0], v126PD = [0, -1, 0];
const mv = (M, v) => [M[0] * v[0] + M[3] * v[1] + M[6] * v[2], M[1] * v[0] + M[4] * v[1] + M[7] * v[2], M[2] * v[0] + M[5] * v[1] + M[8] * v[2]];   // column-major
const mtv = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
const cr3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rot3 = (v, ax, an) => { const c = Math.cos(an), s = Math.sin(an), d = ax[0] * v[0] + ax[1] * v[1] + ax[2] * v[2], x = cr3(ax, v); return [v[0] * c + x[0] * s + ax[0] * d * (1 - c), v[1] * c + x[1] * s + ax[1] * d * (1 - c), v[2] * c + x[2] * s + ax[2] * d * (1 - c)]; };
function v126Cont(nk, r0, t0, yaw0, P) {
  // v1.40: the planet-side frame is the ship's current level frame (QF), with its up set exactly to the planet's up here
  const Y = r0, zq = qv(QF, 0, 0, 1), zd = zq[0] * Y[0] + zq[1] * Y[1] + zq[2] * Y[2]; let Z = [zq[0] - Y[0] * zd, zq[1] - Y[1] * zd, zq[2] - Y[2] * zd];
  if (Math.hypot(Z[0], Z[1], Z[2]) < 1e-3) { const f = nrm(t0); Z = [-f[0], -f[1], -f[2]]; } Z = nrm(Z); const X = nrm(cr3(Y, Z));
  cM[0] = X[0]; cM[1] = X[1]; cM[2] = X[2]; cM[3] = Y[0]; cM[4] = Y[1]; cM[5] = Y[2]; cM[6] = Z[0]; cM[7] = Z[1]; cM[8] = Z[2];
  const Ls = starDir(P);
  cS0 = mtv(cM, Ls); const ax = cr3([0, 1, 0], cS0); cAx = Math.hypot(...ax) > .05 ? nrm(ax) : [1, 0, 0]; cT0 = tm; cC = [px, pz]; cOn = 1; v126PM.set(cM);
}
// the planet's day: where you came down decides the local time, then the star rises and sets
function v126Entry(nk, r0, t0, yaw0, P) {
  try { if (contK((SYS.pk || [])[nk]) && t0 != null) v126Cont(nk, r0, t0, yaw0, P || sysP[nk]); else cOn = 0; } catch (e) { console.error('cont', e); cOn = 0; }
  try { const P = sysP[nk], L = starDir(P);
    const el = Math.max(-1, Math.min(1, r0[0] * L[0] + r0[1] * L[1] + r0[2] * L[2])); dayOff = Math.asin(el) - tm * .006; } catch (e) { dayOff = null; }
}
let v126Crash = 0, v126Tip = 0;
function v126Tick(dt, fly) {
  if (SYS.atm) {
    const key = SYS.id + ':' + SYS.loc;
    if (key !== v126Key && spacePal && isCont() && cOn) { for (let i = 0; i < 12; i++) SYS.pal[i] = spacePal[i]; for (let i = 0; i < 12; i++) pal[i] = spacePal[i]; }   // one planet, one sky: the space you came from carries on above you
    else if (key !== v126Key && spaceSun) { SYS.pal[9] = spaceSun[0]; SYS.pal[10] = spaceSun[1]; SYS.pal[11] = spaceSun[2]; }   // the same star lights the sky down here
    if (key !== v126Key) { v126Key = key; setTimeout(() => { wxKind = wxFor(); if (wxKind >= 0 && SYS.atm) tip(['Rain below the cloud deck', 'Snow falling below the deck', 'A dust storm over the plains', 'Ash on the wind'][wxKind], 4000); }, 0); if (dayOff == null) dayOff = (SYS.seed[0] % 6.283) - tm * .006; const k = SYS.atm - 1; tSeed = (SYS.salt % 50000) + 1000; tPar = TK[tKind()] || TK[3]; v126Air = airOf(tKind(), [SYS.pa[k * 4], SYS.pa[k * 4 + 1], SYS.pa[k * 4 + 2]]); vAt = [1e9, 1e9]; }
    let L; if (cOn && isCont()) L = rot3(cS0, cAx, (tm - cT0) * .0015 / TUNE.dayLen); else { const ph = tm * .006 + dayOff; L = nrm([Math.cos(ph) * .85, Math.sin(ph), Math.sin(ph * .5 + .4) * .55]); }
    SUN[0] = L[0]; SUN[1] = L[1]; SUN[2] = L[2];
    if (isCont()) { const k = SYS.atm - 1, Rm = PR[k] * 1e6; tRm = Rm; if (!cOn && key !== v126KeyC) { v126KeyC = key; cC = [px, pz]; } { const cx = cC[0] - px, cy = TGB - Rm - py, cz = cC[1] - pz, dd = Math.hypot(cx, cy, cz); v126PD = [cx / dd, cy / dd, cz / dd]; v126PG = [1, Math.min(.99999, Rm / dd), tKind(), Rm]; v126Hh = dd - Rm; if (!cOn) v126PM.set([1, 0, 0, 0, 1, 0, 0, 0, 1]); } } else { v126PG = [0, 0, 0, 0]; tRm = 1e9; }
    if (hasTerr()) {
      v126bf = tss(TCLOUD + 300, TCLOUD - 600, py); v126ceil = Math.max(150, TCLOUD - py); v126tf = tss(TCLOUD + 2600, TCLOUD + 400, py);   // the ground emerges through the deck as it thins, not all at once below it
      const deck = tss(TCLOUD - 300, TCLOUD + 300, py) * tss(TCTOP + 400, TCTOP - 200, py);   // inside the deck: patchy cloud, thicker and thinner as you go
      { const rv = v126tf > .01 && v126tf < .99 ? Math.sin(Math.PI * v126tf) : 0;   // v1.43: the ground switches on inside the cloud; where the cloud is thin, a haze closes in for that moment
        if ((deck > .02 || rv > 0) && CLOUDAMT[tKind()] > 0) { const cv = tss(.3, .7, Math.min(1, Math.max(0, cloudJ(tSphJ(px, pz)) * 1.1 + (tvn(px * .0012 + py * .0009, pz * .0012) - .5) * .25))); veil = Math.max(veil, deck * (.02 + .3 * cv), rv * (.55 + .3 * (1 - cv))); }
        else if (rv > 0) veil = Math.max(veil, rv * .7); }
      if (v126bf > .02 && (Math.hypot(px - vAt[0], pz - vAt[1]) > 110)) { vAt = [px, pz]; vegBuild(); }
      const g = tGround(px, pz);
      if (fly && !gvOn && py < g + 14) { const imp = -vy; py = g + 14; if (vy < 0) vy = 0; if (imp > 70 && tm > v126Crash) { v126Crash = tm + 1.5; hurtSrc = 'ground'; hurtSrcT = tm; hurt(Math.min(35, imp * .08)); trauma = Math.max(trauma, .6); } else if (tm > v126Tip) { v126Tip = tm + 8; tip('Ground contact · pull up', 2500); } }
    } else { v126bf = 0; v126tf = 0; vCnt = 0;
      if (isCont() && fly && py < TCTOP - 300) { py = TCTOP - 300; if (vy < 0) vy = 0; if (tm > v126Tip) { v126Tip = tm + 8; tip('The pressure below the cloud tops would crush the hull · holding here', 3500); } }
      if (isCont()) { const deck = tss(TCTOP - 900, TCTOP - 200, py) * tss(TCTOP + 500, TCTOP, py); if (deck > .02) veil = Math.max(veil, deck * (.3 + .4 * tvn(px * .0012 + py * .0009, pz * .0012))); } }
    const ac = v126Air; v126Fc = [.5 + .5 * ac[0], .5 + .5 * ac[1], .5 + .5 * ac[2]];
    heatTick(dt);
  } else { heatTick(dt); v126Lights(); if (sysP) { const sd = nrm([STARG[0] - sysO[0] - sysS[0], STARG[1] - sysO[1] - sysS[1], STARG[2] - sysO[2] - sysS[2]]); SUN[0] = sd[0]; SUN[1] = sd[1]; SUN[2] = sd[2]; } spaceSun = [SYS.pal[9], SYS.pal[10], SYS.pal[11]]; spacePal = Array.from(SYS.pal); { const k = typeof aimK === 'number' ? aimK : -1; v126Fc = k >= 0 && SYS.pk ? (() => { const a = airOf(SYS.pk[k], [SYS.pa[k * 4], SYS.pa[k * 4 + 1], SYS.pa[k * 4 + 2]]); return [.5 + .5 * a[0], .5 + .5 * a[1], .5 + .5 * a[2]]; })() : [1, .97, .95]; } v126Key = ''; dayOff = null; v126bf = 0; vCnt = 0; v126PG = [0, 0, 0, 0]; SUN[0] = SUNSP[0]; SUN[1] = SUNSP[1]; SUN[2] = SUNSP[2]; }
}
// altitude above the real ground when there is one, kilometres
function v126Alt() { return hasTerr() ? Math.max(0, py - tGround(px, pz)) / 1000 : isCont() ? Math.max(0, v126Hh) / 1000 : null; }
const v123SimV = v123Sim;
v123Sim = function (dt, fly) { v123SimV(dt, fly); try { v126Tick(dt, fly); } catch (e) { console.error('v126', e); } };
const v122DrawV126 = v122Draw;
v122Draw = function (vd, pass) { if (!pass) { try { if (!dgOff('ground')) v126Draw(vd); } catch (e) { console.error('v126 draw', e); TP = null; } } else { try { if (!dgOff('weather')) v126Weather(); } catch (e) { console.error('wx', e); WXP = false; } } if (!SYS.atm) v122DrawV126(vd, pass); };
const npcSpawnV126 = npcSpawn;
npcSpawn = function () { npcSpawnV126(); if (SYS.atm) for (let i = NPCS.length - 1; i >= 0; i--) { const a = NPCS[i]; if (a.big || a.size > 60 || a.role === 6 && a.size > 30) NPCS.splice(i, 1); } };   // no capital ships or leviathans in a planet's sky
const v123BootV126 = v123Boot;
v123Boot = function () { v123BootV126(); v126Boot(); };
// ---- v1.29: weather in a planet's sky (rain, snow, dust, ash), and cloud wisps streaming past through the transitions ----
const WX_V = HD + `uniform vec3 uCam,uVl,uWind;uniform vec4 uP;out float vA;
float wxh(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){int id=gl_VertexID,i=uP.z<.5?id/2:id,e=uP.z<.5?id-(id/2)*2:0;float fi=float(i);
 vec3 b=vec3(wxh(fi),wxh(fi+.37),wxh(fi+.71))*uP.y,p=mod(b+uWind*TIME-uCam,uP.y)-uP.y*.5;
 if(uP.z>.5&&uP.z<1.5)p.x+=sin(TIME*.8+fi)*1.2;
 vec3 r=p;if(e==1)r-=(uWind-uVl)*uP.w;
 float d=length(p);vA=smoothstep(uP.y*.5,uP.y*.22,d)*smoothstep(1.,5.,d);
 gl_Position=uVP*vec4(r,1.);gl_PointSize=uP.z>3.5?clamp(2.e4/max(d,1.),4.,140.):clamp((uP.z<1.5?170.:110.)/max(d,1.),1.5,14.);}`;
const WX_F = HD + `uniform vec4 uC,uP;in float vA;out vec4 o;
void main(){float a=vA*uC.a;if(uP.z>.5){vec2 q=gl_PointCoord-.5;float r=dot(q,q)*4.;a*=uP.z>3.5?exp(-r*4.)*smoothstep(1.,.55,r):smoothstep(1.,.25,r);}o=vec4(uC.rgb*a,a);}`;
let WXP = null, wxKind = -1;   // null: not built yet; false: failed, leave it
const WXK = [ // mode, count, box (m), wind xyz, streak (s), colour rgba
  [0, 2600, 140, [6, -34, 2], .035, [.75, .8, .9, .35]],     // rain
  [1, 1700, 160, [2, -3.2, 1], 0, [.95, .97, 1, .8]],         // snow
  [2, 1400, 220, [28, .5, 9], 0, [.75, .6, .42, .35]],        // dust
  [3, 1400, 180, [3, -1.6, 2], 0, [.35, .33, .32, .55]]];     // ash
function wxFor() {                                            // each sky its own weather, from its seed and world type
  if (!hasTerr()) return -1; const k = tKind(), r = thv(SYS.salt | 0, 911);
  return k === 3 ? (r < .5 ? 0 : -1) : k === 4 ? (r < .75 ? 0 : -1) : k === 5 ? (r < .85 ? 1 : -1) : k === 2 ? (r < .65 ? 2 : -1) : k === 1 ? (r < .85 ? 3 : -1) : k === 6 ? (r < .4 ? 1 : r < .7 ? 3 : -1) : -1;
}
function v126Weather() {
  if (WXP === null) { WXP = 0; bq('weather', () => progA(WX_V, WX_F).then((p) => { WXP = p; }, (e) => { console.error('wx', e); WXP = false; })); }
  if (!WXP) return;
  const u = WXP.u, cam = [px + eox, py + eoy, pz + eoz], q = LV >= 1 ? .5 : 1;
  gl.useProgram(WXP.p); gl.bindVertexArray(VA0); gl.uniform3f(u.uCam, ...cam); gl.uniform3f(u.uVl, vx, vy, vz);
  gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  const w = SYS.atm && v126Key ? wxKind : -1;
  if (w >= 0 && v126bf > .05) { const W = WXK[w], sunH = Math.max(.15, Math.min(1, (SUN[1] + .4) / .65));
    gl.uniform3f(u.uWind, ...W[3]); gl.uniform4f(u.uP, 0, W[2], W[0], W[4]); gl.uniform4f(u.uC, W[5][0] * sunH, W[5][1] * sunH, W[5][2] * sunH, W[5][3] * v126bf);
    const n = W[1] * q | 0; gl.drawArrays(W[0] === 0 ? gl.LINES : gl.POINTS, 0, W[0] === 0 ? n * 2 : n); }
  if (false && v126Heat > .05) { gl.uniform3f(u.uWind, -sFx * 1400, -sFy * 1400, -sFz * 1400); gl.uniform4f(u.uP, 0, 900, 4, 0); gl.uniform4f(u.uC, 1, .45, .15, Math.min(.5, v126Heat * .6)); gl.drawArrays(gl.POINTS, 0, 110 * q | 0); }   // re-entry: hot plasma streaming past
  if (veil > .08) {                                            // passing through cloud: soft wisps rushing past, in the colour of the air
    gl.uniform3f(u.uWind, -sFx * 900, -sFy * 900, -sFz * 900); gl.uniform4f(u.uP, 0, 1400, 4, 0);
    gl.uniform4f(u.uC, v126Fc[0] * .9, v126Fc[1] * .9, v126Fc[2] * .9, Math.min(.75, veil * .85)); gl.drawArrays(gl.POINTS, 0, 160 * q | 0); }
  gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
}

// leaving: back to space at the matching altitude, over the point you are above, facing the way you face
function v126Exit(k) { v126Heat = 0; heatFlare = 0; heatNear = 1e9; heatBlk = tm + 8; brS = 0; brP = 0; if (BRX) { brOut = 1; brOutA = v126Hh / 1000; brAltS = brOutA; veil = 0; fogX = 0; scOut = 0; } exPF = BRX ? 0 : Math.max(exF, .3); exPV = BRX ? 0 : Math.max(exV, .35); exF = exPF; exV = exPV; exS = 1; exT = tm; exCommit = 0;
  if (!cOn || !sysP || !sysP[k]) return false;
  const P = sysP[k], R0 = PR[k], Rm = R0 * 1e6, na = nrm([px - cC[0], py - TGB + Rm, pz - cC[1]]), alt = Math.max(0, Math.hypot(px - cC[0], py - TGB + Rm, pz - cC[1]) - Rm) / 1e6, n = mv(cM, na), cp = Math.cos(pitch), Fa = [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp], F = mv(cM, Fa);
  // over the point you are above now, not where you came down
  sysS = [P[0] + n[0] * (R0 + alt), P[1] + n[1] * (R0 + alt), P[2] + n[2] * (R0 + alt)];
  yaw = Math.atan2(F[0], -F[2]); pitch = Math.asin(Math.max(-1, Math.min(1, F[1]))); snap = 1; cOn = 0; return true;
}

// ---- v1.42: the clouds, as their own pass: compiled in the background when a planet with air comes near (not at load), drawn over the
// planet sky. A layer of cloud wrapped round the planet, marched along the view ray; where it forms is the cloud cover seen from orbit,
// billows are 3D noise, each step is lit by looking a little toward the sun. Output: colour added, and what's behind dimmed by T.
const CLD_F = HD + `
in vec2 vU;uniform vec4 uOrb,uPG,uSkT,uC0,uC1,uC2;uniform vec3 uPD,uOa,uAir;uniform mat3 uPM;uniform int uNC;out vec4 o;
float hsh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(hsh(i),hsh(i+vec3(1,0,0)),f.x),mix(hsh(i+vec3(0,1,0)),hsh(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hsh(i+vec3(0,0,1)),hsh(i+vec3(1,0,1)),f.x),mix(hsh(i+vec3(0,1,1)),hsh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float tn(vec3 p){p*=4.;return .55*vn(p)+.3*vn(p*2.03+7.)+.15*vn(p*4.1+3.);}
uint sh3(ivec3 p){uvec3 q=uvec3(p)*uvec3(1597334673u,3812015801u,2798796415u);return (q.x^q.y^q.z)*1597334673u;}
float shv(ivec3 p){return float(sh3(p)>>8u)*(1./16777216.);}
float sv3(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.-2.*f);ivec3 j=ivec3(i);
 float a=mix(mix(shv(j),shv(j+ivec3(1,0,0)),f.x),mix(shv(j+ivec3(0,1,0)),shv(j+ivec3(1,1,0)),f.x),f.y);
 float b=mix(mix(shv(j+ivec3(0,0,1)),shv(j+ivec3(1,0,1)),f.x),mix(shv(j+ivec3(0,1,1)),shv(j+ivec3(1,1,1)),f.x),f.y);return mix(a,b,f.z);}
uniform int uZero;
float sn(vec3 p){p*=4.;float r=0.;for(int o=0;o<3+uZero;o++){r+=(o==0?.55:o==1?.3:.15)*sv3(o==0?p:o==1?p*2.03+7.:p*4.1+3.);}return r;}
float cloudD(vec3 n,float cz){vec3 cw=n+vec3(sn(n*2.+5.),sn(n*2.3+11.),sn(n*1.8+2.))*.32;float v=sn(cw*1.3);if(cz>0.)v+=((sn(cw*22.+3.)-.5)*.2+(sn(cw*85.+7.)-.5)*.08)*cz;return smoothstep(.52,.84,v);}
float cloudA(vec3 n){return cloudD(n,0.);}
void main(){
 vec3 d=normalize(uFw.xyz+uRt.xyz*mix(uRt.w,uFw.w,vU.x)+uUp.xyz*mix(uUp.w,uVel.w,vU.y));
 float R=uPG.w,h=uOrb.y,cl=R+h,b=-d.y*cl,q=2.*R*h+h*h,disc=b*b-q;vec3 L=uSun.xyz;
 vec3 sunT=uSunC.rgb/max(max(uSunC.r,uSunC.g),max(uSunC.b,.05)),at=mix(uAir*mix(vec3(1.),sunT,.55),uOa,.25);float sunH=smoothstep(-.25,.25,L.y+.15);
 float sdh=pow(max(dot(normalize(vec3(d.x,0.,d.z)+1e-4),normalize(vec3(L.x,0.,L.z)+1e-4)),0.),3.);
 vec3 hcol=mix(at*at*.22,mix(at,vec3(.86,.89,.93),uSkT.x)*(.55+.45*sunH)*uSkT.y,sunH)+mix(vec3(1.,.55,.25),uSunC.rgb,.4)*sdh*(.15+.6*sunH)*(.4+.6*smoothstep(.35,-.05,L.y));
 float rb=R+uC0.x,rt=R+uC0.y,rc=R+h;vec3 C=uPD*rc;float bd=dot(d,C),k0=bd*bd-rc*rc,dT=k0+rt*rt,dB=k0+rb*rb,t0=0.,t1=-1.;
 if(dT>0.){float sT=sqrt(dT);t0=rc>rt?max(bd-sT,0.):0.;t1=bd+sT;
  if(dB>0.){float sB=sqrt(dB);if(rc<rb)t0=max(bd+sB,0.);else if(bd-sB>0.)t1=min(t1,bd-sB);}}
 float tG=(b>0.&&disc>0.)?b-sqrt(disc):1e9;t1=min(min(t1,tG),t0+uC2.y);
 o=vec4(0.,0.,0.,1.);if(t1<=t0)return;
 float covA=cloudD(uPM*normalize(d*(t0+(t1-t0)*.15)-C),1.),covB=cloudD(uPM*normalize(d*(t0+(t1-t0)*.85)-C),1.);
 if(max(covA,covB)<.02)return;
 float ns=float(uNC),ds=(t1-t0)/ns,jit=hsh(vec3(gl_FragCoord.xy*.73,fract(TIME*3.7)*97.)),T=1.;vec3 acc=vec3(0.);
 vec3 sunC=uSunC.rgb*mix(vec3(1.,.58,.36),vec3(1.),smoothstep(-.05,.4,L.y)),amb=mix(vec3(.8,.84,.9),at,.35)*(.25+.75*sunH)*uC2.z;   // sky light on cloud: white-grey by day, not navy
 for(int i=0;i<uNC;i++){float tt=t0+(float(i)+jit)*ds;vec3 X=d*tt;float r=length(X-C),hn=(r-rb)/(rt-rb);if(hn<0.||hn>1.)continue;
  float cv=mix(covA,covB,(float(i)+jit)/ns);vec3 wp=vec3(X.x+uOrb.z,r-R,X.z+uOrb.w);
  float big=tn(wp*.00009),dn=big*.5+tn(wp*.00032+3.1)*.33+tn(wp*.0011+7.3)*.17;
  float top=1.-uC2.w*(1.-big),pf=smoothstep(0.,.06,hn)*smoothstep(top,top*.55,hn),den=clamp((cv*uC0.z+dn*uC1.x-uC0.w)*3.,0.,1.)*pf;if(den<.01)continue;
  vec3 Xl=X+L*uC2.x;float rl=length(Xl-C);vec3 wl=vec3(Xl.x+uOrb.z,rl-R,Xl.z+uOrb.w);float bl=tn(wl*.00009),tl=1.-uC2.w*(1.-bl),dl=clamp((cv*uC0.z+(bl*.5+tn(wl*.00032+3.1)*.33)*uC1.x*1.15-uC0.w)*3.,0.,1.)*smoothstep(tl,tl*.55,(rl-rb)/(rt-rb));
  float Tl=exp(-dl*2.6),pw=1.-exp(-den*2.4);
  vec3 col=(sunC*Tl*pw*uC1.y*sunH+amb*(.55+.45*hn))*(.3+.7*sunH)+vec3(.035,.04,.055);
  float a=1.-exp(-den*ds*uC1.z*.001);acc+=T*a*col;T*=1.-a;if(T<.02)break;}
 float hz=1.-exp(-(t0+ds*3.)/uC1.w);acc=mix(acc,hcol*(1.-T),hz*.85);o=vec4(acc,T);}`;

let P_CLD = null;
function cldQ(front) { if (P_CLD !== null || dgOff('clouds')) return; bq('clouds', () => progA(TRI_V, CLD_F).then((p) => { P_CLD = p; }, (e) => { console.error('clouds', e); P_CLD = false; }), front); }
function cldWant(force) {   // a world with air within ~14 radii (or its sky): its programs jump the queue, in the order they're needed
  if (P_CLD !== null && TP && VP && P_SKYA && P_PLS) return;
  if (B.className[0] !== 'g') return;   // never on the title screen
  let want = force || SYS.atm && isCont();
  if (!want && sysP) for (let k = 0; k < NPL; k++) if (sysP[k] && SYS.locs.some((l) => l.atm === k + 1) && Math.hypot(sysP[k][0] - sysS[0], sysP[k][1] - sysS[1], sysP[k][2] - sysS[2]) < PR[k] * 14) want = true;
  if (!want) return;
  bqGo = 1; cldQ(true); terBuild(true); skyaQ(true); plsQ(true);
}
function cldDraw() {
  if (dgOff('clouds')) return; cldWant(); if (!P_CLD || !(SYS.atm && isCont())) return; const kk = tKind(); if (kk === 0 || kk === 1 || kk === 7) return;
  dgStage('clouds');
  const u = P_CLD.u; gl.useProgram(P_CLD.p);
  gl.uniform4f(u.uOrb, 0, Math.max(20, v126Hh), px, pz); gl.uniform4f(u.uPG, v126PG[0], v126PG[1], v126PG[2], v126PG[3]); gl.uniform3f(u.uPD, v126PD[0], v126PD[1], v126PD[2]); gl.uniformMatrix3fv(u.uPM, false, v126PM);
  const k = SYS.atm - 1; gl.uniform3f(u.uOa, SYS.pa[k * 4], SYS.pa[k * 4 + 1], SYS.pa[k * 4 + 2]); if (u.uAir) gl.uniform3f(u.uAir, ...v126Air); gl.uniform1i(u.uNC, TUNE.cldSteps | 0); gl.uniform4f(u.uSkT, TUNE.skyPale, TUNE.skyBright, TUNE.skyTwi, TUNE.skyHaze); gl.uniform4f(u.uC0, TUNE.cldBase * 1000, TUNE.cldTop * 1000, TUNE.cldCover, TUNE.cldThresh); gl.uniform4f(u.uC1, TUNE.cldPuff, TUNE.cldBright, TUNE.cldDense, TUNE.cldFar * 1000); gl.uniform4f(u.uC2, TUNE.cldLight, TUNE.cldMax * 1000, TUNE.cldAmb, TUNE.cldTower);
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.SRC_ALPHA); gl.bindVertexArray(VA0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
  dgStage('sky');
}
