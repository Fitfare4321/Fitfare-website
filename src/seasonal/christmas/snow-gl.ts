/**
 * Draws snow and ice with the graphics card. Two hidden WebGL canvases do all the work and the
 * result is copied onto each card's own small canvas, so there is no limit on how many cards have snow.
 */

/** Points along a ledge at which snow depth is stored. */
export const SAMPLES = 96;

/** Space around the ledge on the snow canvas, in CSS pixels. */
export const CAP_SIDE = 8;
export const CAP_ABOVE = 40;

const VERTEX = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }`;

const NOISE = `
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hash2(vec2 p){ return vec2(hash(p),hash(p+57.31)); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }
`;

const CAP = `#version 300 es
precision highp float;
out vec4 color;
uniform vec4 uDepth[${SAMPLES / 4}];
uniform vec4 uEdge[${SAMPLES / 4}];
uniform float uWidth, uBelow, uRatio, uSeed, uScale;
${NOISE}
float at(int i, bool edge){ i=clamp(i,0,${SAMPLES - 1}); vec4 v = edge ? uEdge[i>>2] : uDepth[i>>2]; return v[i&3]; }
// Smooth curve through the stored points
float curve(float x, bool edge){
  float s = clamp(x/uWidth,0.,1.)*float(${SAMPLES - 1}); int i=int(floor(s)); float t=fract(s), u=1.-t;
  return (u*u*u*at(i-1,edge)+(3.*t*t*t-6.*t*t+4.)*at(i,edge)+(3.*u*u*u-6.*u*u+4.)*at(i+1,edge)+t*t*t*at(i+2,edge))/6.;
}
float skyline(float x){
  float h=curve(x,false);
  float rough=(fbm(vec2(x*.06,uSeed))-.47)*4.+(noise(vec2(x*.5,uSeed+9.))-.5)*.6;
  return -curve(x,true)+h+rough*smoothstep(0.,9.,h)*uScale;
}
void main(){
  vec2 p = gl_FragCoord.xy/uRatio - vec2(${CAP_SIDE}.,uBelow);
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
}`;

const FROST = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 uSize;
uniform float uRatio, uSeed, uRadius, uGrow, uStrength;
${NOISE}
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
}`;

/** One hidden canvas with one shader. Snow has a shallow one, because the whole canvas is read on every copy. */
class Painter {
  private surface = document.createElement("canvas");
  private gl: WebGL2RenderingContext | null;
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private program: WebGLProgram | null = null;

  constructor(fragment: string, private maxWidth: number, private maxHeight: number) {
    this.surface.width = maxWidth;
    this.surface.height = maxHeight;
    this.gl = this.surface.getContext("webgl2", { premultipliedAlpha: true, antialias: false, depth: false });
    const { gl } = this;
    if (!gl) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const program = gl.createProgram();
    if (!program) return;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type);
      if (!shader) return;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        console.error("Christmas snow shader:", gl.getShaderInfoLog(shader));
        return;
      }
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, "a");
    gl.linkProgram(program);
    gl.useProgram(program);
    this.program = program;
  }

  get isLost() {
    return this.gl?.isContextLost() ?? false;
  }

  private at(name: string) {
    if (!this.uniforms.has(name)) {
      this.uniforms.set(name, (this.program && this.gl?.getUniformLocation(this.program, name)) ?? null);
    }
    return this.uniforms.get(name) ?? null;
  }

  /** Draws one picture, `width` by `height` CSS pixels, and copies it onto each target canvas. */
  paint(width: number, height: number, ratio: number, values: Record<string, number | number[] | Float32Array>, targets: HTMLCanvasElement[]) {
    const { gl } = this;
    if (!gl || !this.program) return; // no WebGL 2: the page simply has no snow on its cards
    const r = Math.min(ratio, this.maxWidth / width, this.maxHeight / height);
    const [w, h] = [Math.round(width * r), Math.round(height * r)];
    gl.uniform1f(this.at("uRatio"), r);
    for (const [name, value] of Object.entries(values)) {
      if (typeof value === "number") gl.uniform1f(this.at(name), value);
      else if (value.length === 2) gl.uniform2fv(this.at(name), value);
      else gl.uniform4fv(this.at(name), value);
    }
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (const target of targets) {
      if (target.width !== w || target.height !== h) {
        target.width = w;
        target.height = h;
      }
      const ctx = target.getContext("2d");
      if (!ctx) continue;
      ctx.globalCompositeOperation = "copy";
      ctx.drawImage(this.surface, 0, this.maxHeight - h, w, h, 0, 0, w, h);
    }
  }
}

let capPainter: Painter | null = null;
let frostPainter: Painter | null = null;

export interface CapPicture {
  width: number;
  /** Space below the ledge on the canvas. */
  below: number;
  depth: Float32Array;
  edge: Float32Array;
  seed: number;
  scale: number;
}

export function paintCap({ width, below, depth, edge, seed, scale }: CapPicture, ratio: number, targets: HTMLCanvasElement[]) {
  if (!capPainter || capPainter.isLost) capPainter = new Painter(CAP, 1400, 240);
  const values = { "uDepth[0]": depth, "uEdge[0]": edge, uWidth: width, uBelow: below, uSeed: seed, uScale: scale };
  capPainter.paint(width + CAP_SIDE * 2, below + CAP_ABOVE, ratio, values, targets);
}

export interface FrostPicture {
  width: number;
  height: number;
  radius: number;
  seed: number;
  /** 0 to 1: how far the ice has grown. */
  grow: number;
  strength: number;
}

export function paintFrost({ width, height, radius, seed, grow, strength }: FrostPicture, ratio: number, targets: HTMLCanvasElement[]) {
  if (!frostPainter || frostPainter.isLost) frostPainter = new Painter(FROST, 1100, 1100);
  const values = { uSize: [width, height], uSeed: seed, uRadius: radius, uGrow: grow, uStrength: strength };
  frostPainter.paint(width, height, ratio, values, targets);
}
