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
  float rise = lamp.z/length(lamp.xy), hid = 0., t = 1.1;
  vec2 d = normalize(lamp.xy);
  for(int i=0;i<15;i++){
    float over = high(c + d*t) - h - t*rise;
    hid = max(hid, over/(t*.30+.9));
    t *= 1.3;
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
`;
export const PAINT = `${COMMON}
uniform sampler2D H, C, G, Q; // heights, colours, light, stone
uniform vec2 size;            // dots across and down
uniform float gloss;
${WINDOW}${CUBIC}${EVEN}
vec3 encode(vec3 c){ return mix(12.92*c, 1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055, step(.0031308,c)); }
void main(){
  vec2 px = gl_FragCoord.xy, c = px/size*grid;
  vec4 paint = even(C, c);
  vec3 s = lie(H, c);
  vec2 g = texture(G, c/grid).rg;
  vec3 stone = texture(Q, px/size).rgb*2.;
  float film = smoothstep(.02,.22,s.x);
  vec2 slope = s.yz/(1.+.16*length(s.yz));                          // a wall of paint leans, it never stands quite upright
  vec3 n = normalize(vec3(-slope,1.));
  vec3 base = paint.rgb*mix(vec3(1.), stone, paint.a);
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
  vec3 r = reflect(normalize(vec3(off,-1.)), n);
  vec2 bend = fwidth(n.xy);
  float soft = .022 + 1.3*max(bend.x,bend.y);
  float f = .04+.5*pow(1.-n.z,5.);
  float win = window(r, soft)*seen;
  float sheen = pow(max(0.,dot(r,lamp)), 9.);                       // oil paint is not quite a mirror: a wide soft shine lies round the window
  float wall = .55 + .75*smoothstep(-.2,.9,dot(r,lamp)) ;          // the pale room around the window
  float sky = mix(wall, .25, smoothstep(.55,.0,r.z));
  col = mix(col, col*(1.-f) + f*sky*room*vec3(1.) + f*pane.w*win*vec3(1.,.995,.98) + .13*sheen*seen*vec3(1.,.995,.98), film*gloss);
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
  vec2 q = p/420.; 
  vec2 wob = vec2(fbm(q*1.1+3.), fbm(q*1.1+9.))-.5;
  float cloud = fbm(q*.9+wob*1.6);
  float v1 = 1.-smoothstep(0.,.045, abs(fbm(q*.62+wob*1.1+20.)-.5));
  float v2 = 1.-smoothstep(0.,.018, abs(fbm(q*1.3+wob*.9+41.)-.47));
  float salt = no(p*.9)*.6+no(p*2.1)*.4;
  float l = 1. + (cloud-.5)*.16 - v1*.075*fbm(q*2.+5.)*1.6 - v2*.05*fbm(q*1.7+15.) + (salt-.5)*.022;
  vec3 tint = mix(vec3(1.), vec3(.975,.995,1.02), v1*.7+.3*cloud);
  if(kind > .5) l = 1. + (cloud-.5)*.5 + v2*.55*fbm(q*2.+5.) + (salt-.5)*.10;
  o = vec4(clamp(tint*l*.5, 0., 1.), 1.);
}`;

export const KNIFE_V = `#version 300 es
in vec2 p; uniform vec4 box; uniform vec2 size, mid, along; out vec2 k; out vec2 dot_;
// box: the knife's own rectangle, x along the edge, y away from it
void main(){ vec2 q = mix(box.xy, box.zw, p*.5+.5); k = q; vec2 s = mid + along*q.x + vec2(-along.y,along.x)*q.y; dot_ = s; vec2 c = s/size*2.-1.; gl_Position = vec4(c.x,-c.y,0.,1.); }`;

const KNIFE_SHAPE = `
uniform vec3 blade;   // half its length, how wide, which side the handle is on (1 or -1)
// distance to the outline of the whole knife. Blade, neck and handle lie along x, the edge is y = 0, the steel is at y < 0
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
float steel(vec2 p){
  float L = blade.x, W = blade.y, t = clamp((p.x+L)/(2.*L),0.,1.);
  float back = W*(.30+.70*smoothstep(.0,.42,t))*(1.-.42*smoothstep(.72,1.,t));   // narrow and round at the tip, full in the middle, drawn in at the heel
  float mid_ = -back*.5, half_ = back*.5;
  vec2 q = vec2(max(abs(p.x)-L+half_*.8, 0.), 0.);
  float d = length(vec2(q.x, max(abs(p.y-mid_)-half_*.2,0.)*1.))-half_*.8;
  return d;
}
vec2 heel(){ return vec2(blade.x*.98, -blade.y*.29); }
float neck(vec2 p){ vec2 a = heel(); float t = clamp((p.x-a.x)/(blade.x*.62),0.,1.); return seg(p, a+vec2(-4.,0.), a+vec2(blade.x*.62,-blade.y*.10)) - mix(blade.y*.17, blade.y*.085, smoothstep(0.,.5,t)); }
float grip(vec2 p){ vec2 a = heel()+vec2(blade.x*.60,-blade.y*.10); vec2 b = a+vec2(blade.x*1.75,-blade.y*.12); float t = clamp((p.x-a.x)/(b.x-a.x),0.,1.);
  return seg(p,a,b) - blade.y*(.17+.13*sin(3.14159*pow(t,.62))+.02); }
`;
export const KNIFE_SHADOW = `#version 300 es
precision highp float; in vec2 k; out vec4 o; uniform float soft, dark;
${KNIFE_SHAPE}
void main(){ vec2 p = vec2(k.x*blade.z,k.y); float d = min(steel(p), min(neck(p), grip(p)));
  o = vec4(0.,0.,0., dark*(1.-smoothstep(-soft,soft,d))); }`;

export const KNIFE = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 k; in vec2 dot_; out vec4 o;
uniform sampler2D B, W; uniform vec2 size, along; uniform vec3 lamp; uniform float tilt, ratio, time, lanes;
${WINDOW}${KNIFE_SHAPE}
vec3 encode(vec3 c){ return mix(12.92*c, 1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 decode(vec3 c){ return pow(c, vec3(2.2)); }
float hash(float n){ return fract(sin(n*91.7)*4375.5); }
float line(float x){ float i=floor(x), f=fract(x); return mix(hash(i),hash(i+1.),f*f*(3.-2.*f)); }
void main(){
  vec2 p = vec2(k.x*blade.z,k.y);
  float ds = steel(p), dn = neck(p), dg = grip(p), w = .75/ratio;
  float d = min(ds, min(dn, dg)), cover = 1.-smoothstep(-w,w,d);
  if(cover <= 0.) discard;
  vec2 ax = along*blade.z, ay = vec2(-along.y,along.x);
  vec3 n, col; float rough;
  if(dg < min(ds,dn)){
    // turned black wood, oiled
    float e = .02; vec2 g = vec2(grip(p+vec2(e,0.))-dg, grip(p+vec2(0.,e))-dg)/e;
    float r = blade.y*.3, up = sqrt(max(0.,1.-pow(clamp(1.+dg/r,0.,1.),2.)));
    n = normalize(vec3(g*(1.-up), up+.02)); n.xy = ax*n.x + ay*n.y;
    float gr = line(p.x*.05+line(p.y*2.7)*3.)*.5+line(p.y*3.1+p.x*.02)*.5;
    col = mix(vec3(.030,.026,.025), vec3(.060,.048,.042), gr);
    vec2 a = heel(); float fer = smoothstep(0.,1.,(p.x-a.x-blade.x*.60)/(blade.y*.02)) * (1.-smoothstep(blade.y*.42,blade.y*.45,p.x-a.x-blade.x*.60));
    rough = .05;
    float key = max(0.,dot(n,lamp));
    vec3 r3 = reflect(vec3(0.,0.,-1.), n);
    vec3 br = vec3(.42,.42,.44)*(.25+1.5*smoothstep(-.2,1.,dot(r3,lamp)));
    col = col*(.5+1.2*key) + .04*pane.w*window(r3,.12)*.6 + .035*smoothstep(0.,1.,dot(r3,lamp));
    col = mix(col, br + window(r3,.1)*.8, fer);
  } else {
    // steel: mirrors the room, dragged out along the lines it was ground in
    float thin = ds < dn ? 1. : 0.;
    float across = clamp(-p.y/blade.y,0.,1.);
    vec3 m = thin > .5 ? normalize(vec3(.0, tilt + .10*(across-.4), 1.)) : normalize(vec3(0., clamp((p.y-heel().y+blade.y*.05)/(blade.y*.10),-1.,1.)*.9, .6));
    float rim = smoothstep(-2.2,-.2,ds)*thin;
    float ground = (line(p.y*3.1+7.)+line(p.y*9.7)*.6-.8)*.05;
    n = normalize(vec3(ax*(m.x) + ay*(m.y+ground+rim*.5*sign(p.y+blade.y*.3)), m.z));
    vec3 r3 = reflect(vec3(0.,0.,-1.), n);
    float lit = window(r3, .30);
    float wall = .20 + .62*smoothstep(-.35,1.,dot(r3,lamp));
    // and what lies in front of it
    float q = max(0., 14.-p.y*1.6);
    vec2 look = dot_ + ay*(q+ -p.y*1.1);
    vec3 seen = decode(texture(W, vec2(look.x,look.y)/size).rgb);
    float close = thin*exp(-across*2.6)*.55;
    col = mix(vec3(wall)*vec3(.94,.97,1.), seen*.85, close) + lit*(.16 + .22*line(p.y*.9+3.) + .1*across);
    col *= mix(1., .62+.38*smoothstep(0.,3.5,-ds), thin);
    // the paint it carries
    if(thin > .5){
      float u = (k.x+blade.x)/(2.*blade.x);
      vec4 b0 = texture(B, vec2(u,.25)), b1 = texture(B, vec2(u,.75));
      float e = b0.a*blade.y*.95*(.55+.75*line(u*lanes*.23+3.)+.25*line(u*lanes*.9));
      float on = 1.-smoothstep(e-1.6, e, -p.y);
      if(on > 0. && b0.a > .01){
        float rag = line(u*lanes*.5+9.);
        vec3 c = mix(b0.rgb, b1.rgb, smoothstep(.35,.65, line(-p.y*.35+u*lanes*.12)+(-p.y/e)*.4-.2));
        float edge = smoothstep(e-5.,e,-p.y);
        vec3 pn = normalize(vec3(ax*(line(u*lanes*.9)-.5)*.35 + ay*(-edge*1.3 + tilt*.7 + (rag-.5)*.3), 1.));
        vec3 pr = reflect(vec3(0.,0.,-1.), pn);
        c = c*(.45+.55*max(0.,dot(pn,lamp))/lamp.z) + .04*pane.w*window(pr,.06) + .03;
        col = mix(col, c, on);
      }
    }
  }
  o = vec4(encode(clamp(col,0.,1.))*cover, cover);
}`;
