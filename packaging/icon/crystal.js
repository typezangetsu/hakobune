/* The broken crescent crystal, drawn like a PS1 game (WebGL, low resolution, dithered): the same one as on hollow.men.
   makeCrystal(canvas, options) → { cam(distance), size(), pause(bool), render() }. In the Crystal appearance it stands
   around the globe, which takes the place of its core (core: false), and sways instead of spinning. */
window.makeCrystal=function(cv,o){
o=Object.assign({acc:[.988,.933,.039],pal:0,pix:3,interactive:true,t:null,yaw:0,pitch:0,open:0,shards:true,halo:true,cam:5.6,clear:true,w:0,h:0,snap:3.2,core:true,sway:false,fps:60},o||{});
const gl=cv.getContext("webgl2",{antialias:false,alpha:!o.clear,depth:true,preserveDrawingBuffer:o.t!=null});
const still=matchMedia("(prefers-reduced-motion: reduce)"),st=o;
// ---------- mesh: a faceted crescent moon cut into 5 shards along jagged fractures ----------
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const V=[];// x y z nx ny nz u v pid mat
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nz=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)};
function tri(a,b,c,ctr,pid,mat,uv){let n=nz(crs(sub(b,a),sub(c,a)));const m=[(a[0]+b[0]+c[0])/3-ctr[0],(a[1]+b[1]+c[1])/3-ctr[1],(a[2]+b[2]+c[2])/3-ctr[2]];
 if(n[0]*m[0]+n[1]*m[1]+n[2]*m[2]<0)n=n.map(x=>-x);[a,b,c].forEach((p,i)=>V.push(p[0]-ctr[0],p[1]-ctr[1],p[2]-ctr[2],...n,...uv[i],pid,mat))}
const pieces=[];
// outer edge: circle r=1 at the origin; inner edge: circle r=.8 at (.32,0); tips where they meet (cos = .7225)
const SC=1.05,CX=.32,CR=.8,A0=Math.acos(.7225),A1=Math.PI*2-A0,K=20,H=6,CUTS=[0,4,8,12,16,20];
const cutJ=CUTS.map((c,i)=>i===0||i===CUTS.length-1?null:Array.from({length:H},()=>(rnd()-.5)*.2));
const spike=CUTS.map(()=>(rnd()<.5?-1:1)*(.1+rnd()*.08)); // fracture faces come to a point: one shard juts out, its neighbour has the matching dent
const ring=(k,jit)=>Array.from({length:H},(_,h)=>{const th=A0+(A1-A0)*k/K+(jit?jit[h]:0),c=Math.cos(th),sn=Math.sin(th);
 const dc=CX*c,t=dc+Math.sqrt(dc*dc-CX*CX+CR*CR),w=Math.max(0,(1-t)/2),sp=(1+t)/2,d=w*.62+.004,ph=h/H*Math.PI*2;
 const rr=sp+Math.cos(ph)*w;return [c*rr*SC,sn*rr*SC,Math.sin(ph)*d*SC]});
for(let p=0;p<CUTS.length-1;p++){const rs=[];for(let k=CUTS[p];k<=CUTS[p+1];k++)rs.push(ring(k,k===CUTS[p]?cutJ[p]:k===CUTS[p+1]?cutJ[p+1]:null));
 const all=rs.flat(),ctr=[0,1,2].map(a=>all.reduce((s,q)=>s+q[a],0)/all.length);
 for(let r=0;r<rs.length-1;r++)for(let h=0;h<H;h++){const h2=(h+1)%H,a=rs[r][h],b=rs[r][h2],c=rs[r+1][h2],d=rs[r+1][h],u0=(CUTS[p]+r)/K*6,u1=(CUTS[p]+r+1)/K*6;
  tri(a,b,c,ctr,p,0,[[u0,h],[u0,h+1],[u1,h+1]]);tri(a,c,d,ctr,p,0,[[u0,h],[u1,h+1],[u1,h]])}
 for(const [R,cut,ci] of [[rs[0],p>0,p],[rs[rs.length-1],p<CUTS.length-2,p+1]])if(cut){const m0=[0,1,2].map(a=>R.reduce((s,q)=>s+q[a],0)/H),sa=Math.cos(spike[ci]),sb=Math.sin(spike[ci]),c=[m0[0]*sa-m0[1]*sb,m0[0]*sb+m0[1]*sa,m0[2]];
  for(let h=0;h<H;h++){const a=R[h],b=R[(h+1)%H];tri(a,b,c,ctr,p,1,[[a[0]*3,a[2]*3],[b[0]*3,b[2]*3],[c[0]*3,c[2]*3]])}}
 const mid=A0+(A1-A0)*(CUTS[p]+CUTS[p+1])/2/K;pieces.push({ctr,dir:[Math.cos(mid),Math.sin(mid),0],ax:nz([rnd()-.5,rnd()-.5,rnd()-.5]),ph:rnd()*6})}
// core: a low-poly sphere of light, held in the crescent's hollow
{const r=.36,LA=7,LO=10,pt=(i,j)=>{const t=i/LA*Math.PI,p=j/LO*Math.PI*2;return [Math.sin(t)*Math.cos(p)*r,Math.cos(t)*r,Math.sin(t)*Math.sin(p)*r]};
 for(let i=0;i<LA;i++)for(let j=0;j<LO;j++){const a=pt(i,j),b=pt(i,j+1),c=pt(i+1,j+1),d=pt(i+1,j),u=[[j/LO,i/LA],[(j+1)/LO,i/LA],[(j+1)/LO,(i+1)/LA],[j/LO,(i+1)/LA]];
  if(i>0)tri(a,b,c,[0,0,0],5,2,[u[0],u[1],u[2]]);if(i<LA-1)tri(a,c,d,[0,0,0],5,2,[u[0],u[2],u[3]]);}
 pieces.push({ctr:[0,0,0],core:1})}
// loose shards orbiting
for(let i=0;i<8;i++){const s=.06+rnd()*.08,P=[[0,s*1.6,0],[s,-s*.5,s*.6],[-s,-s*.5,s*.6],[0,-s*.5,-s]];
 [[0,1,2],[0,2,3],[0,3,1],[1,3,2]].forEach(f=>tri(P[f[0]],P[f[1]],P[f[2]],[0,0,0],6+i,i%3?0:1,[[0,0],[1,0],[0,1]]));
 pieces.push({orbit:1,r:1.4+rnd()*.35,y:(rnd()-.5)*1.4,sp:(.25+rnd()*.35)*(rnd()<.5?-1:1),ph:rnd()*6.28,ax:nz([rnd()-.5,rnd()-.5,rnd()-.5])})}
// ---------- shaders ----------
const BG_VS=`#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,.999,1);}`;
const BG_FS=`#version 300 es
precision highp float;out vec4 o;uniform vec2 R;uniform float T;uniform int PAL,OP;uniform vec3 ACC;
float bayer(vec2 f){ivec2 i=ivec2(mod(f,4.));int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);return (float(m[i.y*4+i.x])+.5)/16.;}
// the dotted glow breathes, sends slow ripples outward and (rainbow) lets its colours drift round
void main(){vec2 uv=(gl_FragCoord.xy-.5*R)/R.y*2.6;vec2 e=uv*vec2(1.2,.8);float d=length(e),an=atan(uv.y,uv.x);
 float g=.22*(1.+.14*sin(T*.9))*exp(-d*d*(.75-.08*sin(T*.9)));
 g+=.045*sin(d*7.-T*1.4+.6*sin(an*3.+T*.5))*smoothstep(1.9,.4,d);g=max(g-.02,0.);
 {float w=smoothstep(1.3,.3,length(uv));g*=w*w;} // taper to nothing well inside the canvas: no straight cut at its edge
 float lv=floor(g*8.+bayer(floor(gl_FragCoord.xy)))/8.; // 8 dither steps: the outer dots thin out gradually
 vec3 c=PAL==2?ACC:mix(mix(vec3(.18,.95,.82),vec3(.66,.61,1.),.5+.5*sin(T*.35+an+d*1.5)),vec3(1.,.5,.86),.35+.35*sin(T*.27-an*2.+d));
 vec3 k=mix(vec3(.031),c,lv);float a=OP==1?1.:step(.01,lv);o=vec4(k*a,a);}`;
const VS=`#version 300 es
in vec3 pos,nrm;in vec2 uv;in float pid,mat;
uniform mat4 PM[14];uniform mat4 VP;uniform vec2 SNAP;
out vec3 vn,vw,vuvw;flat out float vm;
void main(){mat4 m=PM[int(pid)];vec4 w=m*vec4(pos,1);vw=w.xyz;vn=mat3(m)*nrm;vm=mat;
 vec4 c=VP*w;c.xy=floor(c.xy/c.w*SNAP+.5)/SNAP*c.w;vuvw=vec3(uv*c.w,c.w);gl_Position=c;}`;
const FS=`#version 300 es
precision highp float;out vec4 o;
in vec3 vn,vw,vuvw;flat in float vm;
uniform vec3 CAM;uniform float T;uniform int PAL;uniform vec2 R;uniform vec3 ACC;
float bayer(vec2 f){ivec2 i=ivec2(mod(f,4.));int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);return (float(m[i.y*4+i.x])+.5)/16.;}
vec3 loop3(float t){t=fract(t)*3.;vec3 a=vec3(.18,.95,.82),b=vec3(.66,.61,1.),c=vec3(1.,.5,.86);
 return t<1.?mix(a,b,t):t<2.?mix(b,c,t-1.):mix(c,a,t-2.);}
vec3 trip(float t){return .5+.5*cos(6.2832*(t+vec3(0.,.33,.67)));}
void main(){vec2 vuv=vuvw.xy/vuvw.z; // affine, screen-linear like PS1
 vec3 n=normalize(vn),v=normalize(CAM-vw),r=reflect(-v,n),L=normalize(vec3(-.4,.8,.6));
 // affine-warped low-res texture, like a PS1 texture page
 vec2 q=floor(vuv*20.)/20.;float tx=sin(q.x*8.+sin(q.y*6.+T*.8)*2.5)+sin(q.y*10.-T*.6+q.x*3.);
 float fres=1.-max(dot(n,v),0.);
 float h=r.y*.35+r.x*.2+fres*.6+T*.05+tx*.06;
 vec3 env=mix(loop3(h),trip(h*1.7+T*.03),.22);
 float lam=.3+.7*max(dot(n,L),0.),spec=pow(max(dot(r,L),0.),34.);
 vec3 col=env*lam*(.85+.15*tx)+vec3(1.)*spec*.5+env*fres*.35;
 if(vm>.5&&vm<1.5){col=mix(vec3(1.,.55,.9),vec3(1.),.35+.25*sin(T*2.+tx*2.))*(.9+.3*sin(T*3.+vuv.x*4.));}
 if(vm>1.5){col=trip(T*.15+vw.y)*.6+.6;}
 vec2 f=floor(gl_FragCoord.xy);float b=bayer(f);
 if(PAL==2){float l=floor(clamp(dot(col,vec3(.3,.55,.15))*1.15,0.,1.)*4.+b)/4.;col=l>.99?mix(ACC,vec3(1.),.6):ACC*l;} // black + the theme colour
 else col=floor(col*5.+b)/5.;
 o=vec4(max(col,vec3(.031)),1);}`;
const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(x);return x};
const prog=(a,b)=>{const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,a));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,b));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw gl.getProgramInfoLog(p);return p};
const bgP=prog(BG_VS,BG_FS),mP=prog(VS,FS);
const bgV=gl.createVertexArray();gl.bindVertexArray(bgV);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
gl.enableVertexAttribArray(gl.getAttribLocation(bgP,"p"));gl.vertexAttribPointer(gl.getAttribLocation(bgP,"p"),2,gl.FLOAT,false,0,0);
const mV=gl.createVertexArray();gl.bindVertexArray(mV);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(V),gl.STATIC_DRAW);
const S=40;[["pos",3,0],["nrm",3,12],["uv",2,24],["pid",1,32],["mat",1,36]].forEach(([n,s,o])=>{const l=gl.getAttribLocation(mP,n);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,s,gl.FLOAT,false,S,o)});
const NV=V.length/10;
const bU=n=>gl.getUniformLocation(bgP,n),mU=n=>gl.getUniformLocation(mP,n);
// ---------- matrices ----------
const mul=(a,b)=>{const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o};
const axis=(ax,t)=>{const [x,y,z]=ax,c=Math.cos(t),s=Math.sin(t),C=1-c;return new Float32Array([c+x*x*C,y*x*C+z*s,z*x*C-y*s,0, x*y*C-z*s,c+y*y*C,z*y*C+x*s,0, x*z*C+y*s,y*z*C-x*s,c+z*z*C,0, 0,0,0,1])};
const trn=(x,y,z)=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]);
const persp=(f,a,n,fa)=>{const t=1/Math.tan(f/2);return new Float32Array([t/a,0,0,0,0,t,0,0,0,0,(fa+n)/(n-fa),-1,0,0,2*fa*n/(n-fa),0])};
// ---------- state + input ----------
let yaw=o.yaw,pitch=o.pitch,spin=0,vel=0,mx=0,my=0,drag=null,open=o.open,hover=o.open,raf=0,glitch={until:0,pid:-1,off:[0,0,0]},nextG=2000;
const size=()=>{if(o.w){cv.width=o.w;cv.height=o.h||o.w}else{const r=cv.getBoundingClientRect(),d=devicePixelRatio||1;cv.width=Math.max(1,Math.round(r.width*d/st.pix));cv.height=Math.max(1,Math.round(r.height*d/st.pix))}gl.viewport(0,0,cv.width,cv.height)};
if(o.interactive){
addEventListener("pointermove",e=>{const r=cv.getBoundingClientRect();mx=Math.max(-1.5,Math.min(1.5,(e.clientX-r.left-r.width/2)/(r.width/2)));my=Math.max(-1.5,Math.min(1.5,(e.clientY-r.top-r.height/2)/(r.height/2)));
 if(drag!=null){vel=(e.clientX-drag)*.012;spin+=vel;drag=e.clientX}kick()});
cv.addEventListener("pointerdown",e=>{drag=e.clientX;vel=0;cv.classList.add("drag");cv.setPointerCapture(e.pointerId)});
addEventListener("pointerup",()=>{drag=null;cv.classList.remove("drag")});}
gl.enable(gl.DEPTH_TEST);
let quiet=0;
let paused=false,drawn=0;
const frame=now=>{raf=0;if(paused)return;if(o.t==null&&now-drawn<1000/o.fps-4){raf=requestAnimationFrame(frame);return}drawn=now;const fixed=o.t!=null,calm=still.matches||fixed,t=fixed?o.t:calm?0:now/1000;if(fixed){open=hover;yaw=o.yaw+o.t*.15}
 if(drag==null){vel*=.95;spin+=vel}
 open+=(hover-open)*.06;
 const auto=calm?0:o.sway?Math.sin(t*.35)*.32:t*.15;if(!fixed)yaw+=((mx*.5+spin+auto)-yaw)*.1;pitch+=((my*.3)-pitch)*.08;
 if(!calm&&!fixed&&now>nextG){glitch={until:now+90+Math.random()*120,pid:(Math.random()*14)|0,off:[(Math.random()-.5)*.35,(Math.random()-.5)*.2,0]};nextG=now+1500+Math.random()*3500}
 const G=now<glitch.until;
 const world=mul(mul(axis([1,0,0],pitch),axis([0,1,0],yaw)),o.core?axis([0,0,1],.5):mul(axis([0,0,1],.5),trn(-.3*SC,0,0)));
 const PM=new Float32Array(16*14);
 pieces.forEach((p,i)=>{let m;
  if(p.core){if(!o.core){PM.set(trn(0,0,100),i*16);return}m=mul(trn(.3*SC,Math.sin(t*1.3)*.03,0),mul(axis([0,1,0],-t*1.1),axis([1,0,0],Math.sin(t*.7)*.3)))}
  else if(p.orbit){if(!o.shards){PM.set(trn(0,0,100),i*16);return}const a=p.ph+t*p.sp,r=p.r+open*.35;m=mul(trn(Math.cos(a)*r,p.y*(1+open*.3)+Math.sin(t+p.ph)*.06,Math.sin(a)*r),axis(p.ax,t*1.5+p.ph))}
  else{const sep=.12+open*.45+(calm?0:Math.sin(t*1.1+p.ph)*.04);
   m=mul(trn(p.ctr[0]+p.dir[0]*sep,p.ctr[1]+p.dir[1]*sep,p.ctr[2]+(p.ph-3)*.03+(calm?0:Math.sin(t*.9+p.ph)*.06)+open*(p.ph-3)*.07),axis(p.ax,.16+(.08+open*.3)*Math.sin(t*.7+p.ph)))}
  if(G&&i===glitch.pid)m=mul(trn(...glitch.off),m);
  PM.set(mul(world,m),i*16)});
 const asp=cv.width/cv.height,cam=o.cam,VP=mul(persp(.62,asp,.1,20),trn(0,0,-cam));
 o.clear?gl.clearColor(.031,.031,.031,1):gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 if(o.halo){gl.useProgram(bgP);gl.bindVertexArray(bgV);gl.depthMask(false);gl.uniform2f(bU("R"),cv.width,cv.height);gl.uniform1f(bU("T"),t);gl.uniform1i(bU("PAL"),st.pal);gl.uniform1i(bU("OP"),o.clear?1:0);gl.uniform3fv(bU("ACC"),o.acc);gl.drawArrays(gl.TRIANGLES,0,3);gl.depthMask(true);}
 gl.useProgram(mP);gl.bindVertexArray(mV);
 gl.uniformMatrix4fv(mU("PM"),false,PM);gl.uniformMatrix4fv(mU("VP"),false,VP);gl.uniform3f(mU("CAM"),0,0,cam);gl.uniform1f(mU("T"),t);gl.uniform1i(mU("PAL"),st.pal);gl.uniform3fv(mU("ACC"),o.acc);
 const sn=G?10:o.snap;gl.uniform2f(mU("SNAP"),cv.width/sn,cv.height/sn);
 gl.drawArrays(gl.TRIANGLES,0,NV);
 if(fixed||document.hidden)return;if(!calm||drag!=null||Math.abs(vel)>1e-4||Math.abs(open-hover)>.002||++quiet<30)raf=requestAnimationFrame(frame)};
const kick=()=>{quiet=0;if(!raf)raf=requestAnimationFrame(frame)};
if(!o.w)addEventListener("resize",()=>{size();kick()});document.addEventListener("visibilitychange",kick);still.addEventListener("change",kick);
size();kick();
return {open(v){hover=v;kick()},pal(p,acc){st.pal=p;if(acc)o.acc=acc;kick()},pause(v){if(paused===v)return;paused=v;if(!v)kick()},cam(v){o.cam=v;kick()},size(){size();kick()},render(){size();frame(performance.now())},gl};
};
