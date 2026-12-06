// GLSL ES 3.00 ASCII & Bayer-dither shaders ported from epopee-social
// and adapted to Odyssée's V4 Encre / Menthe / Pervenche / Emhance aurora palette.
export const vertexSource = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

export const fragmentSource = `#version 300 es
precision highp float;
uniform vec2 uRes;uniform float uTime,uN,uDpr,uCrt;uniform vec2 uCell;uniform sampler2D uAtlas;uniform int uMode,uStyle;
uniform vec3 uBg,uLo,uMid,uHi;uniform vec2 uFade;out vec4 o;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.02+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float fbm3(vec3 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*n3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float sdT(vec3 p,vec2 t){return length(vec2(length(p.xz)-t.x,p.y))-t.y;}
vec3 rp(vec3 P){float t=uTime;P.yz=rot(1.3+.18*sin(t*.2))*P.yz;P.xz=rot(t*.35)*P.xz;return P;}
float field(vec2 p,float t){
 if(uMode==0){vec2 q=p*1.15;
  vec2 w=vec2(fbm(vec3(q+t*.05,1.3)),fbm(vec3(q-t*.04,7.1)));
  float n=fbm(vec3(q*1.25+.9*w,t*.06));
  float body=smoothstep(.50,.58,n),edge=smoothstep(.48,.53,n)-smoothstep(.56,.66,n);
  float tex=fbm(vec3(q*7.,t*.35));
  return body*(.25+.75*tex)+edge*.55;}
 if(uMode==1){vec3 ro=vec3(0,0,3.3),rd=normalize(vec3(p*.95,-1.7));
  mat2 A=rot(t*.35),B=rot(1.3+.18*sin(t*.2));float d,tt=0.,md=9.;vec3 q;
  for(int i=0;i<70;i++){q=ro+rd*tt;q.yz=B*q.yz;q.xz=A*q.xz;d=sdT(q,vec2(1.,.42));md=min(md,d);if(d<.002||tt>7.)break;tt+=d;}
  if(d<.01){vec2 e=vec2(.002,0);vec3 P=ro+rd*tt;
   vec3 nn=normalize(vec3(sdT(rp(P+e.xyy),vec2(1.,.42))-sdT(rp(P-e.xyy),vec2(1.,.42)),sdT(rp(P+e.yxy),vec2(1.,.42))-sdT(rp(P-e.yxy),vec2(1.,.42)),sdT(rp(P+e.yyx),vec2(1.,.42))-sdT(rp(P-e.yyx),vec2(1.,.42))));
   float dif=max(dot(nn,normalize(vec3(.6,.7,.5))),0.);float rim=pow(1.-max(dot(nn,vec3(0,0,1)),0.),2.);
   return .12+.8*dif+.25*rim;}
  return exp(-md*6.)*.36;}
 if(uMode==2){vec2 q=p*.82+vec2(.02,0);float L[3]=float[3](1.,.74,.48);float d=9.;
  float fill=.5+.5*sin(t*.45-1.5707);float lit=0.;
  for(int i=0;i<3;i++){float cy=.46-float(i)*.46,hl=.85*L[i],cx=-.85+hl;
   float di=length(vec2(max(abs(q.x-cx)-hl,0.),q.y-cy))-.16;d=min(d,di);
   if(di<0.&&q.x<-.85+fill*2.*hl+.02)lit=1.;}
  float tex=fbm(vec3(q*4.-vec2(t*.3,0),t*.12));
  float inside=(1.-smoothstep(-.01,.01,d));
  return inside*mix(.16+.2*tex,.55+.45*tex,lit)+exp(-max(d,0.)*10.)*.28*(.6+.4*sin(t*1.2));}
 vec2 q=p*.95;vec2 w=vec2(fbm3(vec3(q*.7,t*.04)),fbm3(vec3(q*.7+4.,t*.04)));
 float e=.015;
 #define H(v) fbm3(vec3((v)*1.2+1.6*w,t*.06))
 float h=H(q),hx=H(q+vec2(e,0)),hy=H(q+vec2(0,e));
 vec3 nn=normalize(vec3((h-hx)/e*.35,(h-hy)/e*.35,1.));
 float sh=max(dot(nn,normalize(vec3(-.5,.6,.65))),0.);
 float mask=smoothstep(.42,.56,h)*(1.-smoothstep(.6,1.6,length(p*vec2(.7,1.))));
 return mask*(.15+.95*sh*sh);}
float b2(vec2 a){a=floor(a);return fract(dot(a,vec2(.5,a.y*.75)));}
float b4(vec2 a){return b2(.5*a)*.25+b2(a);}
float b8(vec2 a){return b4(.5*a)*.25+b2(a);}
vec3 ramp(float b){return b<.5?mix(uLo,uMid,b*2.):mix(uMid,uHi,b*2.-1.);}
float fade(vec2 f){float y=f.y/uRes.y,k=1.;if(uFade.x>0.)k*=1.-smoothstep(1.-uFade.x-.1,1.-uFade.x,y);if(uFade.y>0.)k*=smoothstep(uFade.y,uFade.y+.1,y);return k;}
void main(){vec2 f=gl_FragCoord.xy;vec3 col;
 if(uStyle==0){vec2 c=uCell*uDpr;vec2 id=floor(f/c);vec2 ctr=(id+.5)*c;vec2 p=(ctr-.5*uRes)/uRes.y*2.;
  float b=clamp(field(p,uTime),0.,1.)*fade(ctr);float idx=min(floor(b*uN),uN-1.);
  vec2 g=fract(f/c);float a=texture(uAtlas,vec2((idx+g.x)/uN,1.-g.y)).r;
  col=mix(uBg,ramp(b),a);}
 else{float px=max(2.,floor(uCell.x*.3*uDpr));vec2 id=floor(f/px);vec2 p=((id+.5)*px-.5*uRes)/uRes.y*2.;
  float b=clamp(field(p,uTime),0.,1.)*fade((id+.5)*px);float on=step(b8(id)+.02,b);
  col=mix(uBg,mix(uMid,uHi,smoothstep(.75,1.,b)),on);}
 if(uCrt>.5){col*=.9+.1*sin(f.y*3.14159/(1.5*uDpr));vec2 v=f/uRes-.5;col*=1.-.35*dot(v,v);col+=.04*uLo;}
 o=vec4(col,1.);}`;

export const asciiModes = {
  field: { index: 0, ramp: " .:+ODYSSEE*", style: 0, time: 12 },
  ring: { index: 1, ramp: " .:-=+*#%@", style: 0, time: 4 },
  progress: { index: 2, ramp: " .:-=+*#%@", style: 0, time: 7 },
  organic: { index: 3, ramp: " .", style: 1, time: 15 },
} as const;

export type AsciiMode = keyof typeof asciiModes;

export const asciiPalettes = {
  aurora: {
    bg: [1 / 255, 20 / 255, 18 / 255] as const,
    lo: [0.22, 0.16, 0.58] as const,
    mid: [0.47, 0.57, 0.88] as const,
    hi: [0.69, 0.93, 0.77] as const,
  },
  mint: {
    bg: [1 / 255, 20 / 255, 18 / 255] as const,
    lo: [0.09, 0.34, 0.31] as const,
    mid: [0.42, 0.82, 0.72] as const,
    hi: [0.8, 0.98, 0.86] as const,
  },
  periwinkle: {
    bg: [1 / 255, 20 / 255, 18 / 255] as const,
    lo: [0.19, 0.13, 0.54] as const,
    mid: [0.47, 0.57, 0.85] as const,
    hi: [0.52, 0.9, 0.92] as const,
  },
  "ink-on-mint": {
    bg: [0.69, 0.93, 0.77] as const,
    lo: [0.47, 0.57, 0.78] as const,
    mid: [0.15, 0.28, 0.3] as const,
    hi: [0.004, 0.078, 0.071] as const,
  },
} as const;

export type AsciiPalette = keyof typeof asciiPalettes;
