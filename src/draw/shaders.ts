// Everything the eye gets. One window up on the left is the only lamp: it lights the paint, throws the shadows, and shows up in the gloss, bars and all.
export const FULL = `#version 300 es
in vec2 p; out vec2 at; void main(){ at = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;

const COMMON = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 at; out vec4 o;
uniform vec2 grid;      // cells across and down
uniform vec3 lamp;      // where the window is, seen from the slab, y down
`;
// how much of the window a spot sees, and how much of the room. Worked out for each cell, because both are soft
export const LIGHT = `${COMMON}
uniform sampler2D H;
float high(vec2 c){ return texture(H, c/grid).r; }
void main(){
  vec2 c = gl_FragCoord.xy; // rows run downwards in here, as on the slab
  float h = high(c);
  // the window is wide, so nine neighbours look at nine places in it, and each starts a little further out. wide() makes one even edge of them
  ivec2 q = ivec2(gl_FragCoord.xy)%3;
  int k = q.x + 3*q.y;
  float a = float(k-4)*.04, rise = lamp.z/length(lamp.xy), hid = 0., t = 1.1*pow(1.19, float(k*4%9)/9.);
  vec2 d = mat2(cos(a),sin(a),-sin(a),cos(a))*normalize(lamp.xy);
  for(int i=0;i<22;i++){
    float over = high(c + d*t) - h - t*rise;
    hid = max(hid, over/(t*.36+.9));
    t *= 1.19;
  }
  float room = 0.;
  for(int i=0;i<12;i++){
    float a = float(i)*2.399963, r = 2.2 + float(i)*float(i)*.19;
    float e = (high(c + vec2(cos(a),sin(a))*r) - h)/r;
    room += e/sqrt(1.+e*e)*step(0.,e);
  }
  o = vec4(1.-smoothstep(0.,1.,hid), 1.-room/12., 0., 1.);
}`;

// The window as it shows in a mirror: two sashes of panes, seen in direction r. soft: how blurred the mirror is
const WINDOW = `
uniform vec3 wx, wy;    // the window's own right and up
uniform vec4 pane;      // half width, half height, width of the bars, how bright
float bar(float x, float half_, float soft){ return 1.-smoothstep(half_-soft, half_+soft, abs(x)); }
float window(vec3 r, float soft){
  float f = dot(r, lamp);
  if(f < .15) return 0.;
  vec2 q = vec2(dot(r,wx), dot(r,wy))/f;
  vec2 s = vec2(max(soft, .004));
  float lit = bar(q.x, pane.x, s.x)*bar(q.y, pane.y, s.y);
  float cross_ = bar(q.x, pane.z, s.x) + bar(q.y - pane.y*.18, pane.z, s.y);
  float thin = min(1., pane.z*1.6/s.x);
  return lit*(1. - min(1., cross_)*thin);
}
`;
const CUBIC = `
// height and slope of a smooth surface through the cells
vec3 lie(sampler2D T, vec2 c){
  vec2 i = floor(c-.5)+.5, f = c-i, g = 1.-f, f2=f*f, g2=g*g;
  vec2 w0 = g2*g/6., w1 = 2./3.-.5*f2*(2.-f), w2 = 2./3.-.5*g2*(2.-g), w3 = f2*f/6.;
  vec2 d0 = -.5*g2, d1 = f*(1.5*f-2.), d2 = -g*(1.5*g-2.), d3 = .5*f2;
  vec2 a = w0+w1, b = w2+w3, pa = i-1.+w1/a, pb = i+1.+w3/b;
  // slopes: the four weights in two pairs of the same sign
  vec2 da = d0+d1, db = d2+d3, qa = i-1.+d1/da, qb = i+1.+d3/db;
  #define T2(x,y) texture(T, vec2(x,y)/grid).r
  float h = a.y*(a.x*T2(pa.x,pa.y)+b.x*T2(pb.x,pa.y)) + b.y*(a.x*T2(pa.x,pb.y)+b.x*T2(pb.x,pb.y));
  float x = a.y*(da.x*T2(qa.x,pa.y)+db.x*T2(qb.x,pa.y)) + b.y*(da.x*T2(qa.x,pb.y)+db.x*T2(qb.x,pb.y));
  float y = da.y*(a.x*T2(pa.x,qa.y)+b.x*T2(pb.x,qa.y)) + db.y*(a.x*T2(pa.x,qb.y)+b.x*T2(pb.x,qb.y));
  return vec3(h,x,y);
}
`;
const EVEN = `
// colour through the same smooth surface, so that no edge shows the cells
vec4 even(sampler2D T, vec2 c){
  vec2 i = floor(c-.5)+.5, f = c-i, g = 1.-f, f2=f*f, g2=g*g;
  vec2 w0 = g2*g/6., w1 = 2./3.-.5*f2*(2.-f), w2 = 2./3.-.5*g2*(2.-g), w3 = f2*f/6., a = w0+w1, b = w2+w3, pa = (i-1.+w1/a)/grid, pb = (i+1.+w3/b)/grid;
  return a.y*(a.x*texture(T,pa)+b.x*texture(T,vec2(pb.x,pa.y))) + b.y*(a.x*texture(T,vec2(pa.x,pb.y))+b.x*texture(T,pb));
}
// the even mean of three by three cells
vec2 wide(sampler2D T, vec2 c){
  vec2 i = floor(c-.5), f = c-.5-i, a = (i-.5+1./(2.-f))/grid, b = (i+1.5+f/(1.+f))/grid, u = (2.-f)/3., v = (1.+f)/3.;
  return u.y*(u.x*texture(T,a).rg+v.x*texture(T,vec2(b.x,a.y)).rg) + v.y*(u.x*texture(T,vec2(a.x,b.y)).rg+v.x*texture(T,b).rg);
}
`;
const SATIN = '.13';
export const PAINT = `${COMMON}
uniform sampler2D H, C, G, Q; // heights, colours, light, stone
uniform vec2 size;            // dots across and down
uniform float gloss; uniform vec3 bare; // the colour of the stone where nothing lies
${WINDOW}${CUBIC}${EVEN}
// what the room gives back: pale walls, brighter round the window, and a wide soft shine, because oil paint is not quite a mirror
float sky(vec3 r){ return mix(.55 + .75*smoothstep(-.2,.9,dot(r,lamp)), .25, smoothstep(.55,.0,r.z)); }
float shine(vec3 r){ float d = max(0.,dot(r,lamp)); return .13*pow(d,9.) + ${SATIN}*pow(d,4.); }
vec3 encode(vec3 c){ return mix(12.92*c, 1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055, step(.0031308,c)); }
void main(){
  vec2 px = gl_FragCoord.xy, c = px/size*grid;
  vec4 paint = even(C, c);
  vec3 s = lie(H, c);
  vec2 g = wide(G, c);
  vec3 stone = texture(Q, px/size).rgb*2.;
  float steep = length(s.yz);
  float lift = .22+.34*steep, film = smoothstep(.1,1., s.x/(.22+max(.34, .8*grid.x/size.x)*steep)); // where a wall of paint begins is read off its height, which is finer than the cells, and one dot shows some of both
  vec2 slope = smoothstep(.1,1., s.x/lift)*s.yz/(1.+.16*steep);      // and it leans, it never stands quite upright
  vec3 n = normalize(vec3(-slope,1.));
  // beside a wall the colour of the paint and of the bare stone ran into each other: take them apart again
  vec3 pure = clamp((paint.rgb-paint.a*bare)/max(.12,1.-paint.a), 0., 1.);
  vec3 base = mix(paint.rgb*mix(vec3(1.), stone, paint.a), pure, smoothstep(.8,2.4,steep)*step(paint.a,.97));
  // the lamp and the room. A flat, open spot gets exactly one, so there the paint has its true colour
  float open = lamp.z, key = max(0., dot(n,lamp))/open;
  float seen = g.x, room = g.y;
  float glow = dot(base, vec3(.3,.5,.2));
  vec3 bounce = mix(vec3(room*room), vec3(room), base);           // light from paint to paint keeps its colour
  float turn = .78+.22*n.z;
  vec3 light = .40*bounce*turn + .60*key*mix(seen, 1., .10*glow);
  vec3 col = base*light;
  // gloss
  vec2 off = (px/size-.5)*vec2(size.x/size.y,1.)*.22;                // the eye is above the middle, so every part of the slab mirrors another part of the room
  vec3 eye = normalize(vec3(off,-1.)), r = reflect(eye, n), r0 = reflect(eye, vec3(0.,0.,1.));
  vec2 bend = fwidth(n.xy);
  float soft = .05 + 1.3*max(bend.x,bend.y) + .3*(1.-smoothstep(.02,.3,steep)); // a broad flat skin is never so even that the panes could be counted in it
  float f = .04+.5*pow(1.-n.z,5.);
  // The shine of a flat, open spot is taken off everywhere, as a photographer does with the light on a painting. So a flat spot shows the paint's own
  // colour, the one that is written in the recipe, and only what rises and dips shines more or less than that
  vec3 least = .5*col + .004;                                      // but never down to black
  float lies = mix(.4, 1., smoothstep(0., .34, steep));            // and a spot that hardly leans hardly shines, so the colour that is taken there is the colour that is seen
  col += lies*gloss*(f*(room*sky(r) - col) - .04*(sky(r0) - col) + f*pane.w*window(r, soft)*seen + (shine(r)*seen - shine(r0)))*vec3(1.,.997,.99);
  col = max(col, least);
  // the stone beside it lies flat
  col = mix(bare*stone*(.40*mix(vec3(room*room), vec3(room), bare*stone) + .60*mix(seen, 1., .10*dot(bare*stone, vec3(.3,.5,.2)))), col, film);
  // honed stone has a skin too, only a dull one
  float grain = fract(sin(dot(px, vec2(12.9898,78.233)))*43758.5453);
  o = vec4(encode(clamp(col,0.,1.)) + (grain-.5)/255., 1.);
}`;

export const STONE = `${COMMON}
uniform vec2 size; uniform float ratio, kind;
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float no(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*no(p); p=mat2(.8,.6,-.6,.8)*p*2.03+7.1; a*=.5; } return s; }
void main(){
  vec2 p = gl_FragCoord.xy/ratio; // in the page's own pixels
  vec2 q = mat2(.80,.60,-.60,.80)*p/560.; q.y *= 1.75;              // the veins run down to the right
  vec2 wob = vec2(fbm(q*1.3+3.), fbm(q*1.3+9.))-.5;
  float cloud = fbm(q*.8+wob*1.2), l = 1. + (cloud-.5)*.10, vein = 0.;
  for(int i=0;i<3;i++){
    float s = float(i), d = abs(fbm(q*(.55+.5*s)+wob*(1.5+.4*s)+17.*s+20.)-.5), on = smoothstep(.42,.66,fbm(q*(1.1+.3*s)+31.*s+5.));
    vein += on*(exp(-d*(260.+160.*s))*.55 + exp(-d*(34.+20.*s))*.20)/(1.+.7*s);
  }
  float salt = no(p*.9)*.6+no(p*2.1)*.4;
  l += (salt-.5)*.018;
  vec3 tint = vec3(1.);
  if(kind > .5){ l += (cloud-.5)*.36 + vein*.9 + (salt-.5)*.09; }
  else { l -= vein*.30; tint = mix(vec3(1.), vec3(.94,.99,1.05), min(1.,vein*1.4)); }
  vec2 e = gl_FragCoord.xy/size;
  l *= 1.045 - .10*(e.x*.62+e.y*.38);                                // the window is up on the left, and the slab is a good deal wider than the window
  o = vec4(clamp(tint*l*.5, 0., 1.), 1.);
}`;

export const KNIFE_V = `#version 300 es
in vec2 p; uniform vec4 box; uniform vec2 size, mid, along; uniform float up; out vec2 k; out vec2 dot_;
// box: the knife's own rectangle, x along the edge, y away from it
void main(){ vec2 q = mix(box.xy, box.zw, p*.5+.5); k = q; vec2 s = mid + along*q.x + vec2(-along.y,along.x)*q.y; dot_ = s; vec2 c = s/size*2.-1.; gl_Position = vec4(c.x,c.y*up,0.,1.); }`;

const KNIFE_SHAPE = `
uniform vec3 blade;   // half its length, how wide, which side the handle is on (1 or -1)
// distance to the outline of the whole knife. Blade, neck and handle lie along x, the edge is y = 0, the steel is at y < 0
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
// a trowel: one long straight edge, a round tip, the back rises to a shoulder and comes down to the neck
float back(float t){ return blade.y*mix(smoothstep(-.10,.52,t), .30+.70*pow(1.-smoothstep(.50,1.04,t),.8), smoothstep(.46,.60,t)); }
float steel(vec2 p){
  float L = blade.x, t = (p.x+L)/(2.*L), tc = clamp(t,0.,1.);
  float f = back(tc), s = (back(min(1.,tc+.01))-back(max(0.,tc-.01)))/(.04*L);
  float r = blade.y*.09;
  vec2 q = vec2(max(-L-p.x, p.x-L), max(p.y, (-p.y-f)/sqrt(1.+s*s))) + r;   // round corners
  return min(max(q.x,q.y),0.) + length(max(q,0.)) - r;
}
// thin steel gives way in the middle, and pulls the handle a little after it
float bow(float x){ float t = x/blade.x; return bend*(1.-min(1.2,t*t)); }
vec2 heel(){ return vec2(blade.x*.97, -blade.y*.15); }
float neck(vec2 p){ vec2 a = heel(), b = a+vec2(blade.x*.66,-blade.y*.20); float t = clamp((p.x-a.x)/(b.x-a.x),0.,1.); return seg(p, a+vec2(-4.,0.), b) - mix(blade.y*.135, blade.y*.062, smoothstep(0.,.45,t)); }
vec2 butt(){ return heel()+vec2(blade.x*.64,-blade.y*.20); }
float grip(vec2 p){ vec2 a = butt(), b = a+vec2(blade.x*2.1,-blade.y*.30); float t = clamp((p.x-a.x)/(b.x-a.x),0.,1.);
  return seg(p,a,b) - blade.y*(.115+.135*sin(3.14159*pow(t,.66))+.02*t); }
`;
export const KNIFE_SHADOW = `#version 300 es
precision highp float; in vec2 k; out vec4 o; uniform float soft, dark, bend;
${KNIFE_SHAPE}
void main(){ vec2 p = vec2(k.x*blade.z,k.y + bow(k.x)); float d = min(steel(p), min(neck(p), grip(p)));
  o = vec4(0.,0.,0., dark*(1.-smoothstep(-soft,soft,d))); }`;

export const KNIFE = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 k; in vec2 dot_; out vec4 o;
uniform float bend;
uniform sampler2D B, W; uniform vec2 size, along; uniform vec3 lamp; uniform float tilt, ratio, time, lanes;
${WINDOW}${KNIFE_SHAPE}
vec3 encode(vec3 c){ return mix(12.92*c, 1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 decode(vec3 c){ return pow(c, vec3(2.2)); }
float hash(float n){ return fract(sin(n*91.7)*4375.5); }
float line(float x){ float i=floor(x), f=fract(x); return mix(hash(i),hash(i+1.),f*f*(3.-2.*f)); }
void main(){
  vec2 p = vec2(k.x*blade.z,k.y + bow(k.x));
  float ds = steel(p), dn = neck(p), dg = grip(p), w = .75/ratio;
  float d = min(ds, min(dn, dg)), cover = 1.-smoothstep(-w,w,d);
  if(cover <= 0.) discard;
  vec2 ax = along*blade.z, ay = vec2(-along.y,along.x);
  vec3 n, col;
  float lie_ = atan(lamp.z, length(lamp.xy));                      // how high the window stands
  if(dg < min(ds,dn)){
    // the handle: beech, stained dark and oiled, with a steel ferrule
    float e = .05*blade.y; vec2 g = vec2(grip(p+vec2(e,0.))-dg, grip(p+vec2(0.,e))-dg)/e;
    vec2 a = butt(); float along_ = (p.x-a.x)/(blade.x*2.1);
    float r = blade.y*(.115+.135*sin(3.14159*pow(clamp(along_,0.,1.),.66))+.02);
    float side = clamp(1.+dg/r,0.,1.);
    n = normalize(vec3(g*side, sqrt(max(.02,1.-side*side)))); n.xy = ax*n.x + ay*n.y;
    float gr = line(p.x*.11+line(p.y*1.7)*2.)*.4+line(p.y*2.3+line(p.x*.05)*2.)*.6;
    float fer = 1.-smoothstep(.155,.16,along_), ring = smoothstep(.012,.0,abs(along_-.045))+smoothstep(.012,.0,abs(along_-.125));
    vec3 r3 = reflect(vec3(0.,0.,-1.), n);
    float key = max(0.,dot(n,lamp));
    col = mix(vec3(.052,.026,.017), vec3(.115,.058,.034), gr)*(.35+1.1*key) + .30*pow(max(0.,dot(r3,lamp)),26.) + .05*pow(max(0.,dot(r3,lamp)),4.);
    vec3 met = vec3(.50,.50,.51)*(.22+.8*smoothstep(-.5,1.,dot(r3,lamp))) + .8*pow(max(0.,dot(r3,lamp)),14.);
    col = mix(col, met*(1.-.55*ring), fer);
    col *= .55+.45*smoothstep(0., r*.35, -dg);
  } else {
    bool leaf = ds < dn;
    float W_ = blade.y, across = clamp(-p.y/W_,0.,1.);
    // ground steel mirrors only across the grain: the light lies in a band along the blade, and wanders over it as the hand turns
    float la = dot(ay,lamp.xy), round_ = leaf ? (across-.38)*(.62+bend*.05) + .10*sin((p.x/blade.x+1.)*1.7) : clamp((p.y-heel().y)/(W_*.09),-1.,1.);
    float nn = (tilt - bend*.055)*.55 - round_, want = atan(la, lamp.z)*.5;           // the slope that would show the window
    float hair = line(p.y*4.1+3.)*.55 + line(p.y*9.7+p.x*.012)*.45;
    float off = nn - want + (hair-.5)*.13;
    float band = exp(-off*off*26.), room_ = .5+.5*cos(clamp(off*1.9,-3.1,3.1));
    col = vec3(.155,.162,.170) + vec3(.30,.31,.32)*room_ + vec3(.62,.615,.60)*band;
    col *= .90+.20*hair;
    if(leaf){
      // what lies in front of it shows in it, blurred
      vec3 seen = vec3(0.);
      for(int i=0;i<5;i++){ vec2 q = dot_ + ay*(6. + -p.y*1.25 + float(i)*3.5) + ax*(float(i)-2.)*2.6; seen += decode(texture(W, q/size).rgb); }
      col = mix(col, seen*.2*.92 + band*.18, .62*exp(-across*2.3));
      // the ground bevel along the edge, and the thickness of the sheet
      col = mix(col, vec3(.80,.80,.79)*(.55+.6*band), (1.-smoothstep(1.,2.2,-p.y))*.7);
      col *= .55+.45*smoothstep(0.,2.4,-ds);
      // the paint it carries: one body along the edge, higher where there is more of it
      float u = (k.x+blade.x)/(2.*blade.x), much = 0.;
      for(int i=0;i<7;i++) much += texture(B, vec2(u+(float(i)-3.)*.022,.25)).a/7.;
      vec2 en;
      float ends = smoothstep(0.,.10,u)*smoothstep(1.,.90,u);
      #define REACH(U) (W_*much*(.20+.50*line((U)*5.3+2.)+.22*line((U)*13.+8.))*(.35+.65*ends))
      float e0 = REACH(u), e1 = REACH(u+.01);
      if(much > .05 && e0 > 1.5){
        float s = clamp(-p.y/e0,0.,1.2), on = 1.-smoothstep(1.-1.3/e0, 1., s);
        // dragged up the steel, so its streaks lean away from the edge
        float uu = u + (-p.y/W_)*.05*(line(u*9.)-.5);
        vec4 b0 = texture(B, vec2(uu,.25)), b1 = texture(B, vec2(uu,.75));
        vec3 c = mix(b0.rgb, b1.rgb, smoothstep(.40,.60, line(u*7.+s*1.6)*.7+line(u*31.)*.3));
        float slope = s*s*s*2.6 + (line(-p.y*.55+u*24.)-.5)*.55, lean = -(e1-e0)/(.02*blade.x)*s*1.1 + (line(u*46.+3.)-.5)*.55;
        vec3 pn = normalize(vec3(ax*lean*.55 - ay*slope*.6 + ay*.14, 1.)), pr = reflect(vec3(0.,0.,-1.), pn);
        c = c*(.40+.60*max(0.,dot(pn,lamp))/lamp.z) + .04*pane.w*window(pr,.10) + .10*pow(max(0.,dot(pr,lamp)),9.);
        c *= .72+.28*smoothstep(1.,.80,s);
        col = mix(col*(1.-.45*(1.-smoothstep(1.,1.22,s))*step(1.,s)), c, on);
      }
    } else col *= .6+.4*smoothstep(0.,W_*.05,-dn);
  }
  o = vec4(encode(clamp(col,0.,1.))*cover, cover);
}`;

// The wide scraper: a sheet of steel as long as the slab is high, in a wooden back, with a handle in the middle. Its edge is y = 0 too
const SCRAPER_SHAPE = `
uniform vec3 blade;
float slabOf(vec2 p, vec2 a, vec2 b, float r){ vec2 m=(a+b)*.5, h=(b-a)*.5-r, q=abs(p-m)-h; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float sheet(vec2 p){ return slabOf(p, vec2(-blade.x,-blade.y), vec2(blade.x,0.), 2.); }
float rail(vec2 p){ return slabOf(p, vec2(-blade.x-3.,-blade.y*1.42), vec2(blade.x+3.,-blade.y*.86), 5.); }
float shaft(vec2 p){ float t = clamp((-p.y-blade.y*1.3)/(blade.y*2.6),0.,1.); return length(vec2(p.x, max(0., max(-p.y-blade.y*3.7, p.y+blade.y*1.3)))) - blade.y*(.20+.13*sin(3.14159*pow(t,.8))); }
`;
export const SCRAPER_SHADOW = `#version 300 es
precision highp float; in vec2 k; out vec4 o; uniform float soft, dark;
${SCRAPER_SHAPE}
void main(){ float d = min(sheet(k), min(rail(k), shaft(k))); o = vec4(0.,0.,0., dark*(1.-smoothstep(-soft,soft,d))); }`;
export const SCRAPER = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 k; in vec2 dot_; out vec4 o;
uniform sampler2D B, W; uniform vec2 size, along; uniform vec3 lamp; uniform float tilt, ratio, lanes;
${WINDOW}${SCRAPER_SHAPE}
vec3 encode(vec3 c){ return mix(12.92*c, 1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 decode(vec3 c){ return pow(c, vec3(2.2)); }
float hash(float n){ return fract(sin(n*91.7)*4375.5); }
float line(float x){ float i=floor(x), f=fract(x); return mix(hash(i),hash(i+1.),f*f*(3.-2.*f)); }
vec3 wood(vec2 p, vec3 n){ // the same dark beech as the small knife's handle
  float gr = line(p.x*.05+line(p.y*.9)*2.)*.4+line(p.y*1.3+line(p.x*.012)*3.)*.6;
  vec3 r3 = reflect(vec3(0.,0.,-1.), n); float key = max(0.,dot(n,lamp));
  return mix(vec3(.058,.029,.019), vec3(.125,.063,.037), gr)*(.35+1.1*key) + .26*pow(max(0.,dot(r3,lamp)),26.) + .05*pow(max(0.,dot(r3,lamp)),4.);
}
void main(){
  vec2 p = k; float ds = sheet(p), dr = rail(p), dh = shaft(p), w = .75/ratio, d = min(ds,min(dr,dh)), cover = 1.-smoothstep(-w,w,d);
  if(cover <= 0.) discard;
  vec2 ax = along, ay = vec2(-along.y,along.x); vec3 col;
  if(dr < 0. || dh < min(ds, dr)){
    bool back = dr < 0.; vec2 g; float side;
    if(back){ float t = clamp((-p.y-blade.y*.86)/(blade.y*.56),0.,1.)*2.-1.; g = vec2(0.,-t); side = pow(abs(t),3.); }
    else { float r = blade.y*.30; g = vec2(sign(p.x),0.); side = clamp(1.+dh/r,0.,1.); }
    vec3 n = normalize(vec3(g*side, sqrt(max(.02,1.-side*side)))); n.xy = ax*n.x + ay*n.y;
    col = back ? wood(p, n) : wood(p.yx, n);
    if(back){ float screw = 1e9; for(int i=-3;i<=3;i++) screw = min(screw, length(p-vec2(float(i)*blade.x*.3,-blade.y*1.14))-blade.y*.05); col = mix(col, vec3(.5,.5,.51), 1.-smoothstep(-.8,.8,screw)); }
    col *= .55+.45*smoothstep(0., blade.y*.1, back ? -dr : -dh);
  } else {
    float across = clamp(-p.y/blade.y,0.,1.), la = dot(ay,lamp.xy), round_ = (across-.38)*.62 + .07*sin((p.x/blade.x+1.)*2.7);
    float hair = line(p.y*4.1+3.)*.55 + line(p.y*9.7+p.x*.006)*.45, off = tilt*.55 - round_ - atan(la,lamp.z)*.5 + (hair-.5)*.13;
    float band = exp(-off*off*26.), room_ = .5+.5*cos(clamp(off*1.9,-3.1,3.1));
    col = (vec3(.155,.162,.170) + vec3(.30,.31,.32)*room_ + vec3(.62,.615,.60)*band)*(.90+.20*hair);
    vec3 seen = vec3(0.);
    for(int i=0;i<5;i++){ vec2 q = dot_ + ay*(8. - p.y*1.25 + float(i)*4.5) + ax*(float(i)-2.)*3.6; seen += decode(texture(W, clamp(q/size,0.,1.)).rgb); }
    col = mix(col, seen*.2*.92 + band*.18, .66*exp(-across*2.0));
    col = mix(col, vec3(.80,.80,.79)*(.55+.6*band), (1.-smoothstep(1.2,2.6,-p.y))*.7);
    col *= .6+.4*smoothstep(0.,7., p.y+blade.y*.86);                 // the wood throws a little shade on the steel
  }
  o = vec4(encode(clamp(col,0.,1.))*cover, cover);
}`;
