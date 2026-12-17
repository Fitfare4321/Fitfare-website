var N=Object.defineProperty;var U=(t,o,e)=>o in t?N(t,o,{enumerable:!0,configurable:!0,writable:!0,value:e}):t[o]=e;var S=(t,o,e)=>U(t,typeof o!="symbol"?o+"":o,e);function G(t){let o=(t+1)*2654435761;return()=>{o=o+1831565813|0;let e=Math.imul(o^o>>>15,1|o);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}function R(t){const o=Array.from({length:64},t);return e=>{const i=Math.floor(e),r=e-i,c=r*r*(3-2*r),s=o[(i%64+64)%64],a=o[((i+1)%64+64)%64];return s+(a-s)*c}}const T=30;function X(t,o,e,i,r){const c=Math.min(window.devicePixelRatio||1,2);t.width=e*c,t.height=T*c;const s=t.getContext("2d");if(!s)return;const a=G(o+500);s.scale(c,c);const l=(h,n,d)=>{const m=(a()-.5)*1.2,p=.25+a()*.25;s.beginPath(),s.moveTo(h-n*1.7,0),s.bezierCurveTo(h-n,1.4,h-n*.95,d*p,h-n*.5,d*.62),s.quadraticCurveTo(h-n*.3+m,d*.9,h+m,d),s.quadraticCurveTo(h+n*.3+m,d*.9,h+n*.5,d*.62),s.bezierCurveTo(h+n*.95,d*p,h+n,1.4,h+n*1.7,0),s.closePath();const g=s.createLinearGradient(h-n,0,h+n,0);g.addColorStop(0,"rgba(214,232,252,0.78)"),g.addColorStop(.3,"rgba(120,158,206,0.34)"),g.addColorStop(.68,"rgba(150,186,228,0.3)"),g.addColorStop(1,"rgba(232,243,255,0.82)"),s.fillStyle=g,s.fill(),s.beginPath(),s.moveTo(h-n*.36,1),s.quadraticCurveTo(h-n*.34,d*.5,h+m*.6,d*.84),s.strokeStyle="rgba(255,255,255,0.75)",s.lineWidth=Math.max(.5,n*.3),s.stroke(),s.beginPath(),s.arc(h+m,d-.5,Math.max(.5,n*.28),0,7),s.fillStyle="rgba(255,255,255,0.85)",s.fill()};let f=i*.8;const u=e-i*.8;for(;f<u;){f+=(12+a()*70)*r;const h=2+Math.floor(a()*5),n=a()*h;for(let d=0;d<h&&f<u;d++){const m=1-Math.min(1,Math.abs(d-n)/3),p=(4+m*m*(10+a()*9)+a()*3)*r;l(f,(1.1+p*.07+a()*.5)*Math.sqrt(r),Math.min(T-1,p)),f+=(4+a()*6)*r}}}const v=96,_=8,Y=40,j=`#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }`,W=`
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hash2(vec2 p){ return vec2(hash(p),hash(p+57.31)); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }
`,J=`#version 300 es
precision highp float;
out vec4 color;
uniform vec4 uDepth[${v/4}];
uniform vec4 uEdge[${v/4}];
uniform float uWidth, uBelow, uRatio, uSeed, uScale;
${W}
float at(int i, bool edge){ i=clamp(i,0,${v-1}); vec4 v = edge ? uEdge[i>>2] : uDepth[i>>2]; return v[i&3]; }
// Smooth curve through the stored points
float curve(float x, bool edge){
  float s = clamp(x/uWidth,0.,1.)*float(${v-1}); int i=int(floor(s)); float t=fract(s), u=1.-t;
  return (u*u*u*at(i-1,edge)+(3.*t*t*t-6.*t*t+4.)*at(i,edge)+(3.*u*u*u-6.*u*u+4.)*at(i+1,edge)+t*t*t*at(i+2,edge))/6.;
}
float skyline(float x){
  float h=curve(x,false);
  float rough=(fbm(vec2(x*.06,uSeed))-.47)*4.+(noise(vec2(x*.5,uSeed+9.))-.5)*.6;
  return -curve(x,true)+h+rough*smoothstep(0.,9.,h)*uScale;
}
void main(){
  vec2 p = gl_FragCoord.xy/uRatio - vec2(${_}.,uBelow);
  vec2 q = p + vec2(uSeed*37.,uSeed*11.);
  float h = curve(p.x,false), ledge = -curve(p.x,true);
  float inside = step(0.,p.x)*step(p.x,uWidth);
  float body = smoothstep(.6,5.,h);

  // Snow creeps a little over the front of the ledge, unevenly
  float lip = (1.5+h*.3)*(.35+1.1*noise(vec2(p.x*.032,uSeed+3.)))+ (fbm(vec2(p.x*.16,uSeed+5.))-.5)*5.*uScale;
  float crumb = (noise(q*1.25)-.5)*1.7+(noise(q*.5)-.5)*1.2;
  float top = skyline(p.x)+crumb*.45;
  float bottom = ledge-max(.6,lip)*body+crumb*.8;
  float cover = smoothstep(-.75,.75,top-p.y)*smoothstep(-.75,.75,p.y-bottom)*smoothstep(.25,1.8,h)*inside;

  // Rounded like a real drift: the top catches the sky, the front faces us, the lip turns under
  float v = clamp((p.y-bottom)/max(1.,top-bottom),0.,1.);
  float ny = mix(-.78,.98,smoothstep(0.,1.,v));
  float slope = (skyline(p.x+3.)-skyline(p.x-3.))/6.;
  vec2 e = vec2(1.1,0.);
  float b0=fbm(q*.13), b1=noise(q*.55);
  vec2 bump = vec2(fbm((q+e.xy)*.13)-b0, fbm((q+e.yx)*.13)-b0)*1.5 + vec2(noise((q+e.xy)*.55)-b1, noise((q+e.yx)*.55)-b1)*.2;
  vec3 n = normalize(vec3(-slope*1.15*smoothstep(.1,.9,v)-bump.x, ny-bump.y, sqrt(max(.06,1.-ny*ny))));
  float key = max(0.,dot(n,normalize(vec3(-.5,.74,.46))));
  float sky = .5+.5*n.y;
  vec3 snow = vec3(.56,.64,.78)*(.62+.38*sky) + vec3(.50,.46,.38)*pow(key,.8);
  snow += vec3(.05,.09,.16)*smoothstep(.75,.1,v);                    // light glowing through the thin lip
  snow *= mix(.80,1.,smoothstep(0.,.4,v));                           // shade where it turns under
  snow *= .965+.07*hash(floor(q*2.1));                                // grains
  snow = min(snow,vec3(.985,.992,1.));
  snow += step(.9972,hash(floor(q*1.7)+3.))*.5*key;                   // the odd crystal catching the light
  float alpha = cover;
  vec3 rgb = snow*cover;

  // Soft shadow the drift throws on the card
  float under = bottom-p.y;
  float shade = smoothstep(13.*uScale+3.,-1.,under)*step(-2.,under)*.5*body*inside*smoothstep(1.,-3.,p.y-ledge);
  alpha += shade*(1.-cover); rgb += vec3(.012,.026,.06)*shade*(1.-cover);

  // Loose grains: the first dusting, and powder stuck to the card under the lip
  float near = exp(-abs(p.y-ledge-h*.5)/(1.2+h*.18));
  float first = smoothstep(.98-.6*smoothstep(0.,3.,h)*near,1.,noise(q*1.5)+.12)*smoothstep(.02,.2,near)*(1.-body)*step(.02,h);
  float stuck = smoothstep(.80+under*.0075,.97,noise(q*1.35+20.))*step(0.,under)*smoothstep(26.*uScale,0.,under)*body*.8;
  float dust = clamp(first+stuck,0.,1.)*inside*(1.-cover);
  rgb = rgb*(1.-dust)+vec3(.88,.93,1.)*dust; alpha = alpha*(1.-dust)+dust;
  color = vec4(rgb,alpha);
}`,K=`#version 300 es
precision highp float;
out vec4 color;
uniform vec2 uSize;
uniform float uRatio, uSeed, uRadius, uGrow, uStrength;
${W}
float roundedEdge(vec2 p){ vec2 h=uSize*.5, d=abs(p-h)-h+uRadius; return uRadius-length(max(d,0.))-min(max(d.x,d.y),0.); }

// Ice feathers: each patch grows from its own seed with a spine and barbs at sixty degrees
float feathers(vec2 p, float cell, vec2 inward){
  p += (vec2(fbm(p*.018+uSeed),fbm(p*.018+uSeed+40.))-.5)*cell*.9;
  vec2 g=p/cell, base=floor(g); float best=9.; vec2 id=vec2(0.), offset=vec2(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 c=base+vec2(x,y), o=c+.15+.7*hash2(c+uSeed)-g; float d=dot(o,o);
    if(d<best){ best=d; id=c; offset=-o; }
  }
  float a=atan(inward.y,inward.x)+(hash(id+uSeed+8.)-.5)*2.1;
  vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*offset*cell;
  q.y += sin(q.x*.05+hash(id)*6.)*2.5;
  float side=abs(q.y), wobble=noise(q*.16+id)*2.4+noise(q*.5+id)*.8;
  float spine=exp(-side*1.05)*1.15;
  float barb=abs(fract((q.x-side*.58)/(cell*.092)+wobble*.35)-.5)*2.;
  float fine=abs(fract((q.x*.9+side*1.5)/(cell*.041)+wobble*.6)-.5)*2.;
  float f=spine+smoothstep(.5,1.,barb)*exp(-side/(cell*.2))*(.35+.75*noise(q*.12+id+5.))+smoothstep(.62,1.,fine)*exp(-side/(cell*.3))*.2;
  return f*smoothstep(1.05,.25,sqrt(best));
}
void main(){
  vec2 p=gl_FragCoord.xy/uRatio;
  float d=roundedEdge(p);
  if(d<-1.){ color=vec4(0.); return; }
  vec2 mid=uSize*.5, inward=normalize((mid-p)/mid+.0001);
  float small=min(min(uSize.x,uSize.y),420.);
  vec2 c=min(p,uSize-p);
  float corner=exp(-length(c)/(small*.30));
  float low=smoothstep(uSize.y*.75,0.,p.y);
  // How far the ice has crept in from the edge here
  float reach=small*(.035+.13*pow(fbm(p*.013+uSeed),1.4)*2.+.40*corner*(.6+.8*noise(p*.02+uSeed+4.)))*(.72+.5*low)*uStrength*uGrow;
  float m=clamp(1.-d/max(.5,reach),0.,1.);
  if(m<=0.){ color=vec4(0.); return; }

  float big=feathers(p,64.,inward), little=feathers(p+300.,27.,inward);
  float ice=(big*.8+little*.5)*(.45+.8*noise(p*.03+uSeed+12.));
  float cloud=fbm(p*.045+uSeed*3.);
  float grain=noise(p*.9+uSeed);
  // Tips thin out to single needles before the bare glass
  float growth=smoothstep(.02,.42,m+(.5-cloud)*.3);
  float relief=clamp((dFdx(ice)+dFdy(ice))*uRatio*.55,-.5,.5);
  float haze=pow(m,1.5)*(.30+.55*cloud)*(.82+.36*grain);
  float body=ice*growth*(.22+.5*m);
  float rim=exp(-max(d,0.)/1.5)*(.35+.6*noise(p*.11+uSeed))*smoothstep(0.,.3,uGrow);
  float alpha=clamp(haze+body+rim*.55,0.,.9)*smoothstep(-.8,.6,d)*mix(.7,1.,uStrength);
  vec3 tint=mix(vec3(.60,.75,.93),vec3(.97,.99,1.),clamp(ice*.62+rim*.5+m*.22+relief,0.,1.));
  tint+=step(.9985,hash(floor(p*1.4)+uSeed))*.3*m;
  color=vec4(min(tint,1.)*alpha,alpha);
}`;class H{constructor(o,e,i){S(this,"surface",document.createElement("canvas"));S(this,"gl");S(this,"uniforms",new Map);S(this,"program",null);this.maxWidth=e,this.maxHeight=i,this.surface.width=e,this.surface.height=i,this.gl=this.surface.getContext("webgl2",{premultipliedAlpha:!0,antialias:!1,depth:!1});const{gl:r}=this;if(!r)return;r.bindBuffer(r.ARRAY_BUFFER,r.createBuffer()),r.bufferData(r.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),r.STATIC_DRAW),r.enableVertexAttribArray(0),r.vertexAttribPointer(0,2,r.FLOAT,!1,0,0);const c=r.createProgram();if(c){for(const[s,a]of[[r.VERTEX_SHADER,j],[r.FRAGMENT_SHADER,o]]){const l=r.createShader(s);if(!l)return;if(r.shaderSource(l,a),r.compileShader(l),!r.getShaderParameter(l,r.COMPILE_STATUS)&&!r.isContextLost()){console.error("Christmas snow shader:",r.getShaderInfoLog(l));return}r.attachShader(c,l)}r.bindAttribLocation(c,0,"a"),r.linkProgram(c),r.useProgram(c),this.program=c}}get isLost(){var o;return((o=this.gl)==null?void 0:o.isContextLost())??!1}at(o){var e;return this.uniforms.has(o)||this.uniforms.set(o,(this.program&&((e=this.gl)==null?void 0:e.getUniformLocation(this.program,o)))??null),this.uniforms.get(o)??null}paint(o,e,i,r,c){const{gl:s}=this;if(!s||!this.program)return;const a=Math.min(i,this.maxWidth/o,this.maxHeight/e),[l,f]=[Math.round(o*a),Math.round(e*a)];s.uniform1f(this.at("uRatio"),a);for(const[u,h]of Object.entries(r))typeof h=="number"?s.uniform1f(this.at(u),h):h.length===2?s.uniform2fv(this.at(u),h):s.uniform4fv(this.at(u),h);s.viewport(0,0,l,f),s.drawArrays(s.TRIANGLES,0,3);for(const u of c){(u.width!==l||u.height!==f)&&(u.width=l,u.height=f);const h=u.getContext("2d");h&&(h.globalCompositeOperation="copy",h.drawImage(this.surface,0,this.maxHeight-f,l,f,0,0,l,f))}}}let A=null,q=null;function Q({width:t,below:o,depth:e,edge:i,seed:r,scale:c},s,a){(!A||A.isLost)&&(A=new H(J,1400,240));const l={"uDepth[0]":e,"uEdge[0]":i,uWidth:t,uBelow:o,uSeed:r,uScale:c};A.paint(t+_*2,o+Y,s,l,a)}function Z({width:t,height:o,radius:e,seed:i,grow:r,strength:c},s,a){(!q||q.isLost)&&(q=new H(K,1100,1100));const l={uSize:[t,o],uSeed:i,uRadius:e,uGrow:r,uStrength:c};q.paint(t,o,s,l,a)}const w=new Map,P=new WeakMap,tt=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches,et=1.7;function ot(t){var f;const{width:o,radius:e,scale:i,seed:r}=t,c=G(r),s=R(c),a=R(c),l=R(c);t.edge=((f=t.customEdge)==null?void 0:f.call(t,o))??new Float32Array(v);for(let u=0;u<v;u++){const h=u/(v-1)*o,n=Math.min(h,o-h);let d=1;if(t.customEdge)d=Math.pow(Math.sin(Math.PI*(u/(v-1))),.45);else{n<e&&(t.edge[u]=e-Math.sqrt(Math.max(0,e*e-(e-n)**2)));const m=Math.min(1,Math.max(0,(n/e-.03)/.75));d=Math.pow(Math.sin(m*Math.PI/2),.75)}t.full[u]=(9.5+s(h/(88*i))*12+a(h/(27*i))*4.5)*i*d,t.rate[u]=.2+l(h/(34*i))*.42}t.needsCap=!0}function V(t,o){const e=o.root.offsetWidth,i=o.root.offsetHeight;if(!e||!i)return;const r=parseFloat(getComputedStyle(o.root).borderTopLeftRadius)||0;t.width=e,t.height=i,t.radius=Math.max(6,Math.min(r,i/2,e/2)),t.below=Math.ceil(26+(t.customEdge?24:t.radius*.9)),ot(t),t.needsFrost=!0;for(const c of t.layers)c.cap.style.height=`${t.below+40}px`,c.ice&&X(c.ice,t.seed,e,t.radius,t.scale)}const L=new WeakMap;let z=null,I=null;function O(){return z??(z=new ResizeObserver(t=>{for(const{target:o}of t)clearTimeout(L.get(o)),L.set(o,setTimeout(()=>{const e=P.get(o);if(!e)return;const{ledge:i,layer:r}=e;(r.root.offsetWidth!==i.width||r.root.offsetHeight!==i.height)&&V(i,r)},140))})),I??(I=new IntersectionObserver(t=>{for(const o of t){const e=P.get(o.target);e&&(e.layer.isVisible=o.isIntersecting)}},{rootMargin:"60px"})),[z,I]}function ct({id:t,seed:o,scale:e,strength:i,delay:r,layer:c,edge:s}){let a=w.get(t);if(!a){const u=()=>new Float32Array(v);a={id:t,seed:o%97+1,scale:e,strength:i,customEdge:s,layers:new Set,width:0,height:0,radius:0,below:40,edge:u(),full:u(),depth:u(),rate:u(),average:0,startAt:performance.now()+r*1e3,touchedAt:0,tilt:0,grow:0,drawnGrow:-1,needsCap:!0,needsFrost:!0,drawnAverage:-1,lastPaint:0},w.set(t,a)}const l=a,f={...c,isVisible:!1,box:null};return l.layers.add(f),P.set(f.root,{ledge:l,layer:f}),V(l,f),O().forEach(u=>u.observe(f.root)),w.size===1&&at(),()=>{l.layers.delete(f),O().forEach(u=>u.unobserve(f.root)),l.layers.size===0&&w.delete(t),w.size===0&&cancelAnimationFrame(C)}}function lt(t,o){const e=w.get(t);e&&(e.tilt=o)}function st(t,o,e){const i=o*(v-1),r=t.width/(v-1);for(let c=Math.max(0,Math.ceil(i-6));c<=Math.min(v-1,i+6);c++){const s=Math.cos((c-i)/6*(Math.PI/2))**2;t.depth[c]=Math.min(t.full[c]*et,t.depth[c]+e/(6*r)*s)}t.needsCap=!0}function ht(t,o,e,i,r){const c=[];for(const s of w.values())if(!(s.average<.02))for(const a of s.layers){const{box:l}=a;if(!a.isVisible||!l||t<l.left-e||t>l.right+e||o<l.top-45||o>l.top+s.radius+e+12||r(a))continue;const f=l.width/s.width,u=s.width/(v-1)*f,h=Math.max(0,Math.ceil((t-e-l.left)/u)),n=Math.min(v-1,Math.floor((t+e-l.left)/u));let d=0,m=0;for(let b=h;b<=n;b++){const x=Math.sqrt(Math.max(0,e*e-(l.left+b*u-t)**2)),M=l.top+s.edge[b]*f,D=s.depth[b]*f;if(o-x>M+5||o+x<M-D)continue;const $=s.full[b]*(.08+s.rate[b]*.5),F=Math.max(Math.min($,s.depth[b]),(M-(o+x))/f);if(F>=s.depth[b])continue;const E=(s.depth[b]-F)*.6;s.depth[b]-=E,d+=E*(u/f),m+=E*(u/f)*b}if(d<.4)continue;s.touchedAt=performance.now(),s.needsCap=!0;const p=m/d/(v-1),g=i===0?0:.32,y=p+Math.sign(i)*(e+7)/l.width;g&&y>.03&&y<.97&&st(s,y,d*g),c.push({ledge:s,layer:a,at:p,amount:d*(1-g)})}return c}function ut(){const t=[];for(const o of w.values())if(!(o.average<.02||o.customEdge))for(const e of o.layers)e.isVisible&&e.box&&t.push({ledge:o,layer:e,box:e.box});return t}let C=0,k=0;function at(){k=performance.now(),cancelAnimationFrame(C),C=requestAnimationFrame(B)}const rt=.42;function it(t,o,e){const{depth:i,full:r,rate:c}=t,s=t.tilt>16,a=o-t.touchedAt,l=t.touchedAt===0?1:.34*Math.min(1,Math.max(0,(a-2200)/2500));let f=0,u=0,h=t.touchedAt>0&&a<1500;for(let n=0;n<v;n++)s?i[n]*=Math.exp(-2.5*e):i[n]<r[n]?i[n]=Math.min(r[n],i[n]+c[n]*l*(1.06*r[n]-i[n])*e):i[n]+=(r[n]-i[n])*Math.min(1,e*.05),Math.abs(i[n]-r[n])>.02&&(h=!0),f+=i[n],u+=r[n];if(t.touchedAt>0){const n=t.width/(v-1)*rt,d=Math.min(.45,e*16);for(let m=0;m<5;m++)for(let p=1;p<v;p++){const g=m%2?v-p:p,y=i[g]-i[g-1],b=Math.max(n,Math.abs(r[g]-r[g-1])*1.1),x=Math.abs(y)-b;if(x<=0)continue;const M=Math.sign(y)*x*.5*d;i[g]-=M,i[g-1]+=M}}t.average=u?f/u:0,h&&(t.needsCap=!0)}function B(t){C=requestAnimationFrame(B);const o=Math.min(.05,Math.max(0,(t-k)/1e3));k=t;const e=tt(),i=Math.min(window.devicePixelRatio||1,2);let r=0,c=0,s=0;for(const a of w.values()){if(t<a.startAt||!a.width)continue;if(e)a.depth.set(a.full),a.average=1,a.grow=1;else{for(const p of a.layers)p.box=p.isVisible?p.root.getBoundingClientRect():null;it(a,t,o),a.grow=Math.min(1,a.grow+o/7)}const l=[...a.layers];if(!l.some(p=>p.isVisible))continue;const f=Math.abs(a.average-a.drawnAverage)*22*a.scale*i,u=t-a.touchedAt<1500||c<2&&(f>.22||t-a.lastPaint>700);a.needsCap&&u&&(c++,a.lastPaint=t,a.drawnAverage=a.average,a.needsCap=!1,Q(a,i,l.map(p=>p.cap)));const h=l.flatMap(p=>p.frost??[]);if(!h.length)continue;const n=a.grow>=1;if(!(n?a.needsFrost||a.drawnGrow<1:s<2&&a.grow-a.drawnGrow>.011)||n&&r++>0)continue;s++,a.needsFrost=!1,a.drawnGrow=a.grow;const m=1-Math.pow(1-a.grow,2.2);Z({...a,grow:m},n?Math.min(i,1.5):.8,h)}}export{_ as C,T as I,v as S,G as a,st as b,ct as c,Y as d,lt as s,ht as t,ut as v};
