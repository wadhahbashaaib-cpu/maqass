// محرّك التركيب على WebGL2: الطبقات، الفلاتر، المؤثرات، والانتقالات (نفسه للمعاينة والتصدير)
import { Alive } from './alive.js';
import { clamp, cdur } from './core.js';
import { at } from './key.js';
import { graded, lutOf, curveRow } from './grade.js';

export const FILTERS = {
  none: ['بدون', {}], vivid: ['حيوي', { c: .14, s: .4 }], warm: ['دافئ', { t: .35, s: .1, b: .03 }], cold: ['بارد', { t: -.35, c: .06 }],
  cinema: ['سينما', { c: .15, s: -.08, shd: [-.05, .02, .09], hi: [.08, .03, -.06] }], sunset: ['غروب', { t: .3, s: .2, shd: [.06, -.02, .06], hi: [.1, .02, -.08] }],
  bw: ['أبيض وأسود', { s: -1, c: .15 }], noir: ['نوار', { s: -1, c: .42, b: -.05, v: .5 }], retro: ['قديم', { s: -.25, f: .16, t: .25, shd: [.05, .01, .04] }],
  fade: ['باهت', { f: .22, s: -.18, c: -.05 }], desert: ['صحراء', { t: .28, s: -.1, c: .1, hi: [.08, .05, -.05] }], night: ['ليلي', { b: -.1, t: -.3, c: .16, shd: [-.03, 0, .1] }],
  clean: ['نقي', { b: .07, c: .05, s: .08 }], rose: ['وردي', { hi: [.1, -.01, .05], shd: [.04, 0, .03], b: .03 }],
  teal: ['هوليوود', { c: .08, s: -.06, shd: [-.04, .018, .06], hi: [.05, .02, -.04], v: .25 }], gold: ['ذهبي فاخر', { c: .14, s: -.05, t: .14, shd: [.02, 0, .03], hi: [.13, .07, -.07], v: .25 }], filmic: ['خام سينمائي', { c: .06, s: -.14, f: .1, shd: [0, .02, .05], hi: [.05, .03, -.02], v: .2 }], moody: ['درامي داكن', { b: -.09, c: .26, s: -.22, shd: [-.03, .01, .06], hi: [.05, .02, -.03], v: .5 }]
};
export const FX = {
  none: 'بدون', zoomin: 'نبضة تقريب', shake: 'اهتزاز', rgb: 'انفصال ألوان', glitch: 'تشويش رقمي', vhs: 'شريط VHS', film: 'فيلم قديم', blur: 'ضبابي',
  glow: 'توهج حالم', pixel: 'بكسل', mirror: 'مرآة', wave: 'تموّج', strobe: 'وميض', edge: 'حواف نيون', leak: 'تسرّب ضوء', fish: 'عين السمكة', tri: 'شاشة ثلاثية', spot: 'بقعة ضوء', anime: 'رسم أنمي', manga: 'مانجا', real: 'سينمائي واقعي', studio: 'تصوير استوديو أنمي'
};
export const TRANS = {
  fade: 'تلاشي', black: 'عبر الأسود', white: 'وميض أبيض', push: 'دفع', slide: 'انزلاق', up: 'للأعلى', zoom: 'تقريب', whip: 'حركة خاطفة', circle: 'دائرة', wipe: 'مسح',
  glitch: 'تشويش', spin: 'دوران', blinds: 'ستائر', pixel: 'بكسل', burn: 'احتراق', luma: 'ذوبان', cube: 'مكعب 3D', flip3: 'قلب 3D', door: 'أبواب 3D', fold: 'طيّ 3D', focus: 'ضبط العدسة', light: 'تسرّب ضوء سينمائي', dolly: 'اندفاع الكاميرا'
};
export const BLEND = { normal: 'عادي', add: 'إضافة ضوء', screen: 'شاشة', dodge: 'تفتيح قوي', lighten: 'الأفتح', multiply: 'ضرب', burn: 'حرق', darken: 'الأغمق', overlay: 'تراكب', soft: 'ضوء ناعم', hard: 'ضوء قوي', diff: 'فرق', color: 'لون فقط', luma: 'إضاءة فقط' };
export const MASK = { none: 'بدون', ellipse: 'دائرة', rect: 'مستطيل', line: 'خط', band: 'شريط', heart: 'قلب', star: 'نجمة' };
const BLK = Object.keys(BLEND), MSK = Object.keys(MASK);
const FXK = Object.keys(FX), TRK = Object.keys(TRANS);

const VS = `#version 300 es
in vec2 a;out vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}`;
const HEAD = `#version 300 es
precision highp float;in vec2 v;out vec4 o;
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
`;
const LAYER = HEAD + `
uniform sampler2D T;uniform vec2 R,Z,P;uniform float S,A,F,O,M,X,I,W,CT;uniform vec4 J,K;uniform vec2 TL;uniform vec3 G,SH,HI,CK;uniform float FA,RD,ON,LB;uniform int BGM;
uniform int MT;uniform vec4 MA,MB_;uniform vec2 MC;uniform vec4 BD;uniform vec3 GL,GG,GK;uniform vec2 GO;uniform float LS;uniform sampler2D CV;uniform highp sampler3D LT;
float L=0.;
#define LL max(L,LB)
uniform float FY;
vec4 raw(vec2 u){return textureLod(T,FY>.5?vec2(u.x,1.-u.y):u,LL);}
vec2 toUV(vec2 p,float s){vec2 q=p-R*.5-P*R;if(TL.x!=0.||TL.y!=0.){float D=max(R.x,R.y)*1.5,cx=cos(TL.x),sx=sin(TL.x),cy=cos(TL.y),sy=sin(TL.y);vec3 U=vec3(cy,0.,sy),V=vec3(sx*sy,cx,-sx*cy);float a=U.x*D-q.x*U.z,b=V.x*D-q.x*V.z,c0=U.y*D-q.y*U.z,d=V.y*D-q.y*V.z,k=a*d-b*c0;q=k<=0.?vec2(1e6):vec2(q.x*D*d-b*q.y*D,a*q.y*D-c0*q.x*D)/k;}float c=cos(A),n=sin(A);q=vec2(q.x*c+q.y*n,-q.x*n+q.y*c)/s;q.x*=F;return q/Z+.5;}
float masked(vec2 u){vec2 q=(u-.5-MA.xy)*Z/min(Z.x,Z.y);float c=cos(MC.x),s=sin(MC.x);q=vec2(q.x*c+q.y*s,-q.x*s+q.y*c);vec2 h=max(MA.zw*.5,1e-3);float d;
  if(MT==1){float k=length(q/h),j=length(q/(h*h));d=k*(k-1.)/max(j,1e-4);}
  else if(MT==2){vec2 e=abs(q)-h;float r=MB_.x*min(h.x,h.y);e+=r;d=length(max(e,0.))+min(max(e.x,e.y),0.)-r;}
  else if(MT==3)d=q.y;else if(MT==4)d=abs(q.y)-h.y;
  else if(MT==5){vec2 k=vec2(abs(q.x),-q.y)/h*.62+vec2(0.,.5);d=(k.x+k.y>1.?length(k-vec2(.25,.75))-.35355:sqrt(min(dot(k-vec2(0.,1.),k-vec2(0.,1.)),dot(k-.5*max(k.x+k.y,0.),k-.5*max(k.x+k.y,0.))))*sign(k.x-k.y))*min(h.x,h.y)/.62;}
  else{vec2 k=q/h;float a=atan(k.x,-k.y),n=6.28318/5.,b=mod(a+n*.5,n)-n*.5;vec2 w=length(k)*vec2(cos(b),abs(sin(b)));vec2 A=vec2(1.,0.),B=.42*vec2(cos(n*.5),sin(n*.5)),e=B-A;d=((w.x-A.x)*-e.y+(w.y-A.y)*e.x)/length(e)*-1.*min(h.x,h.y);}
  float f=max(MB_.y*.5,1.5/(min(Z.x,Z.y)*S)),m=1.-smoothstep(-f,f,d);return MB_.z>.5?1.-m:m;}
vec4 smp(vec2 p){ // إحداثيات بكسل، الأصل أعلى اليسار
  vec2 u=toUV(p,S);vec2 e=vec2(.75)/(Z*S)+1e-6;
  float in_=0.;vec4 c=vec4(0);
  if(RD>0.){vec2 h=Z*S*.5,q=abs((u-.5)*Z*S)-h+RD*min(h.x,h.y);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-RD*min(h.x,h.y);in_=1.-smoothstep(-.75,.75,d);}
  else{vec2 a=smoothstep(-e,e,u)*smoothstep(-e,e,1.-u);in_=a.x*a.y;}
  if(ON>.5&&in_>0.){c=raw(clamp(u,0.,1.));
    if(CT>0.){float cb=dot(CK,vec3(-.169,-.331,.5)),cr=dot(CK,vec3(.5,-.419,-.081));vec3 k=c.rgb;float d=distance(vec2(dot(k,vec3(-.169,-.331,.5)),dot(k,vec3(.5,-.419,-.081))),vec2(cb,cr));
      float m=smoothstep(CT*.4,CT*.4+.08,d);if(CK.g>CK.r&&CK.g>CK.b)c.g=min(c.g,mix(max(c.r,c.b),c.g,smoothstep(CT*.4,CT*.4+.25,d)));c.rgb=min(c.rgb,c.a);c*=m;}
  }
  c*=in_;if(MT>0)c*=masked(u);
  if(BGM>0){vec3 b=G;if(BGM==2&&ON>.5){float s=max(R.x/Z.x,R.y/Z.y)*1.15,l=max(0.,log2(max(Z.x,Z.y)/64.));vec2 q=(p-R*.5)/s/Z+.5;vec2 d=vec2(.018);b=vec3(0);
     for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)b+=textureLod(T,clamp(q+vec2(i,j)*d,0.,1.),l).rgb;b*=.62/9.;}
    c=vec4(c.rgb+b*(1.-c.a),1.);}
  return c;}
vec4 fxs(vec2 p){float a=X;vec2 c=R*.5,u=p/R;float m=min(R.x,R.y);
  if(M<.5){if(BD==vec4(0.))return smp(p);vec4 k=vec4(0);vec2 o=c+P*R;for(int i=0;i<24;i++){float f=(float(i)+.5+(H(p+fract(I))-.5)*.8)/24.-.5;vec2 q=p-o-BD.xy*f;float n=BD.w*f,a=cos(n),b=sin(n);k+=smp(o+vec2(q.x*a+q.y*b,-q.x*b+q.y*a)/max(.05,1.+BD.z*f));}return k/24.;}
  if(M<1.5){float b=pow(1.-fract(I*1.6),3.);return smp(c+(p-c)/(1.+.16*a*b));}
  if(M<2.5){vec2 d=(vec2(N(vec2(I*11.,1.)),N(vec2(I*13.,7.)))-.5)*m*.09*a;return smp(c+(p-c)/(1.+.07*a)+d);}
  if(M<3.5){vec2 d=vec2(m*.018*a*(1.+.5*sin(I*7.)),0);vec4 g=smp(p);return vec4(smp(p+d).r,g.g,smp(p-d).b,g.a);}
  if(M<4.5){float t=floor(I*12.),on=step(.45,H(vec2(t,3.))),b=floor(u.y*18.);float s=(H(vec2(b,t))-.5)*step(.72,H(vec2(b,t+9.)))*on*a*R.x*.3;vec2 d=vec2(m*.02*a*on,0);p.x+=s;vec4 g=smp(p);return vec4(smp(p+d).r,g.g,smp(p-d).b,g.a);}
  if(M<5.5){float w=sin(u.y*9.+I*3.)*.0016+(N(vec2(u.y*60.,I*20.))-.5)*.006;float bar=smoothstep(.0,.03,abs(fract(u.y+I*.13)-.5)-.47)*.03;p.x+=(w+bar)*R.x*a*1.6;vec2 d=vec2(m*.008*a,0);vec4 g=smp(p);vec3 k=vec3(smp(p+d).r,g.g,smp(p-d*1.5).b);
    k+=((H(u*R/3.+fract(I)*97.)-.5)*.16-.07*step(.5,fract(p.y/m*180.)))*a;return vec4(k*vec3(1.03,1.,1.04)*g.a,g.a);}
  if(M<6.5){float t=floor(I*14.);p+=(vec2(H(vec2(t,1.)),H(vec2(t,2.)))-.5)*m*.008*a;vec4 g=smp(p);float l=dot(g.rgb,vec3(.3,.59,.11));vec3 k=mix(g.rgb,l*vec3(1.08,.95,.74),a);k+=(H(u*R/2.+t)-.5)*.2*a;
    float s=H(vec2(t,5.));k+=smoothstep(.0016,.0,abs(u.x-s))*.3*a*step(.5,H(vec2(t,6.)));k*=1.-.12*a*H(vec2(t,8.));k*=1.-.55*a*smoothstep(.45,.95,length((u-.5)*1.35));return vec4(max(k,0.)*g.a,g.a);}
  if(M<7.5||M<8.5){float r=m*.03*a;L=max(0.,log2(1.+r/S*.5));vec4 s=vec4(0);for(int i=0;i<16;i++){float f=float(i)*2.4;s+=smp(p+vec2(cos(f),sin(f))*r*sqrt(float(i)/16.));}s/=16.;L=0.;if(M<7.5)return s;vec4 g=smp(p);vec3 b=s.rgb*s.rgb*1.25;return vec4(1.-(1.-g.rgb)*(1.-min(b,1.)*a),g.a);}
  if(M<9.5){float s=max(2.,m*.05*a);L=log2(max(1.,s/S*.4));vec4 r=smp((floor(p/s)+.5)*s);L=0.;return r;}
  if(M<10.5){p.x=p.x>c.x?R.x-p.x:p.x;return smp(p);}
  if(M<11.5){p+=vec2(sin(u.y*14.+I*4.),cos(u.x*11.+I*3.))*m*.018*a;return smp(p);}
  if(M<12.5){vec4 g=smp(p);return vec4(mix(g.rgb,vec3(g.a),step(.8,fract(I*4.))*.75*a),g.a);}
  if(M<13.5){float d=m*.003;vec3 l=vec3(.3,.59,.11);float gx=dot((smp(p+vec2(d,0))-smp(p-vec2(d,0))).rgb,l),gy=dot((smp(p+vec2(0,d))-smp(p-vec2(0,d))).rgb,l);float e=clamp(length(vec2(gx,gy))*4.,0.,1.);vec4 g=smp(p);vec3 n=.5+.5*cos(I*1.5+u.xyx*4.+vec3(0,2,4));return vec4(mix(g.rgb,g.rgb*.18+e*n*1.3,a)*g.a,g.a);}
  if(M<14.5){vec4 g=smp(p);float q=N(vec2(u.x*1.6-I*.5,u.y*1.2+I*.2)),e=smoothstep(.35,1.,q)*smoothstep(1.1,.1,distance(u,vec2(.5+.6*sin(I*.7),.1)));return vec4(1.-(1.-g.rgb)*(1.-vec3(1.,.45,.16)*e*1.4*a),g.a);}
  if(M<15.5){vec2 q=(p-c)/m*2.;float r=length(q);q*=1.+a*.45*(r*r-.6)*.6;return smp(c+q*m*.5);}
  if(M<16.5){float h=R.y>R.x?R.y:R.x;vec2 q=p;if(R.y>R.x)q.y=mod(p.y,h/3.)+h/3.;else q.x=mod(p.x,h/3.)+h/3.;return smp(q);}
  if(M>17.5&&M<19.5){float s=max(.75,m/1080.*1.7);vec3 w=vec3(.3,.59,.11);L=max(0.,log2(s/S*.8));vec4 g=smp(p);vec3 bm=g.rgb;float bv=1e9;
    for(int q=0;q<4;q++){vec2 d=vec2(q==0||q==2?-1.:1.,q<2?-1.:1.);vec3 n=vec3(0),n2=vec3(0);for(int i=0;i<4;i++)for(int j=0;j<4;j++){vec3 k=smp(p+vec2(i,j)*d*s*1.35).rgb;n+=k;n2+=k*k;}n/=16.;n2=abs(n2/16.-n*n);float vr=n2.r+n2.g+n2.b;if(vr<bv){bv=vr;bm=n;}}
    float e=s*.9;vec3 a0=smp(p+vec2(-e,-e)).rgb,a1=smp(p+vec2(0,-e)).rgb,a2=smp(p+vec2(e,-e)).rgb,a3=smp(p+vec2(-e,0)).rgb,a5=smp(p+vec2(e,0)).rgb,a6=smp(p+vec2(-e,e)).rgb,a7=smp(p+vec2(0,e)).rgb,a8=smp(p+vec2(e,e)).rgb;L=0.;
    vec3 gx=a2+2.*a5+a8-a0-2.*a3-a6,gy=a6+2.*a7+a8-a0-2.*a1-a2;float l=dot(bm,w),ed=smoothstep(.34,.85,sqrt(dot(gx*gx+gy*gy,w))/(.35+l));
    float q=l*6.,fl=(floor(q)+smoothstep(.35,.65,fract(q)))/6.,tl=mix(l,fl+.03,.75);
    if(M>18.5){vec2 h=mat2(.7071,-.7071,.7071,.7071)*p/(m/1080.*7.);float dt=length(fract(h)-.5)*1.5;float k=l>.62?1.:l>.3?mix(.35,1.,step(.98-l*1.25,dt)):.06;k*=1.-ed;return vec4(mix(g.rgb,vec3(k)*g.a,a),g.a);}
    vec3 k=bm*(tl/max(l,.02));float lk=dot(k,w);k=mix(vec3(lk),k,1.42);k+=vec3(-.02,-.005,.05)*(1.-smoothstep(.0,.45,lk))+vec3(.05,.03,-.01)*smoothstep(.6,1.,lk);k=mix(k,k*vec3(.13,.1,.17),ed*.92);return vec4(mix(g.rgb,clamp(k,0.,1.)*g.a,min(1.,a*1.25)),g.a);}
  if(M>20.5){vec3 w=vec3(.3,.59,.11);float W0=max(R.x,R.y);L=max(0.,log2(W0/S/7.));vec3 q0=smp(R*vec2(.16,.2)).rgb,q1=smp(R*vec2(.84,.2)).rgb;float z0=dot(q0,w),z1=dot(q1,w),sd=clamp((z1-z0)*5.,-1.,1.);vec3 lc=mix(q0,q1,sd*.5+.5);lc=mix(vec3(1.),lc/max(.08,max(lc.r,max(lc.g,lc.b))),.6);
    float r=m*.085;vec3 s=vec3(0),b=vec3(0);L=max(0.,log2(1.+r/S*.16));for(int i=0;i<30;i++){float f=float(i)*2.39996,q=sqrt((float(i)+.5)/30.);vec3 c=smp(p+vec2(cos(f),sin(f))*r*q).rgb;b+=c*smoothstep(.8,.94,dot(c,w))*(1.25-q);if(i<12)s+=c;}b/=30.*.6;s/=12.;L=0.;vec4 g=smp(p);vec3 k=g.rgb;float l0=dot(k,w);
    vec2 d=normalize(vec2(sd*.7,-.75));float t=dot(u-.5,d),ry=1.-smoothstep(0.,1.05,length((u-vec2(.5+sd*.5,-.04))*vec2(1.,.9)));
    k=mix(k,k*k*(3.-2.*k),.3*a);k*=mix(vec3(1.),vec3(.42,.48,.7),a*smoothstep(-.02,.62,-t));k*=1.+lc*.5*a*ry*(1.-smoothstep(.35,.8,l0));k=mix(k,max(k,s*.92),.16*a);
    vec3 bc=b*mix(vec3(1.),vec3(1.12,.92,.7),step(b.b,b.r*.97));k=1.-(1.-k)*(1.-clamp(bc*1.8*a,0.,.88)*(.35+.65*smoothstep(0.,.25,l0)));float l=dot(k,w);k=mix(k,mix(vec3(l),k,1.12),a);return vec4(clamp(k,0.,1.)*g.a,g.a);}
  if(M>19.5){vec4 g=smp(p);float r=m*.02;vec4 s=vec4(0);L=max(0.,log2(1.+r/S*.5));for(int i=0;i<12;i++){float f=float(i)*2.4;s+=smp(p+vec2(cos(f),sin(f))*r*sqrt((float(i)+.5)/12.));}s/=12.;L=0.;float l=dot(g.rgb,vec3(.3,.59,.11));vec3 k=g.rgb;k=k*k*(3.-2.*k)*.55+k*.45;k=mix(vec3(l),k,.9);k+=vec3(-.025,.008,.03)*(1.-l)*(1.-l)+vec3(.035,.012,-.03)*l;k+=max(s.rgb-.62,0.)*vec3(1.1,.55,.3);float n=H(floor(p/max(1.,m/1080.))+fract(floor(I*24.)*.37)*91.)-.5;k+=n*.055*(1.-abs(l*2.-1.)*.6);k*=1.-.28*smoothstep(.4,1.,length((u-.5)*1.35));float bh=max(0.,.5-R.x/R.y/2.39*.5);if(R.x>R.y)k*=smoothstep(bh-.001,bh+.001,u.y)*smoothstep(bh-.001,bh+.001,1.-u.y);return vec4(mix(g.rgb,clamp(k,0.,1.)*g.a,min(1.,a*1.3)),g.a);}
  vec4 g=smp(p);float d=distance(u*R/m,(vec2(.5)+vec2(sin(I*.9)*.18,cos(I*1.1)*.12))*R/m);return vec4(g.rgb*mix(1.,mix(1.15,.12,smoothstep(.22,.55,d)),a),g.a);}
void main(){vec2 p=vec2(v.x,1.-v.y)*R;vec4 c=fxs(p);float a=max(c.a,1e-4);vec3 k=c.rgb/a;
  if(K.y>0.){vec2 d=vec2(max(1.,min(R.x,R.y)/900.),0);k+=(k*4.-(smp(p+d)+smp(p-d)+smp(p+d.yx)+smp(p-d.yx)).rgb)*K.y*.5;}
  k*=exp2(J.x*1.6);k=(k-.5)*(1.+J.y*1.2)+.5;k*=vec3(1.+J.w*.28,1.+J.w*.02,1.-J.w*.28);
  float l=dot(k,vec3(.2126,.7152,.0722));k=mix(vec3(l),k,1.+J.z);l=clamp(l,0.,1.);k+=SH*(1.-l)*(1.-l)*1.6+HI*l*l*1.4;k=mix(k,k*.78+.17,K.z*2.);
  if(GO.x>.5){k=max(k*GG+GL*(1.-k),0.);k=pow(k,1./max(GK,vec3(.05)));}
  if(GO.y>.5){k=clamp(k,0.,1.);vec3 q=k*(255./256.)+.5/256.;k=vec3(texture(CV,vec2(q.r,.5)).r,texture(CV,vec2(q.g,.5)).g,texture(CV,vec2(q.b,.5)).b);}
  if(FA>0.){k=clamp(k,0.,1.);k=mix(k,texture(LT,k*(LS-1.)/LS+.5/LS).rgb,FA);}
  k*=1.-K.x*smoothstep(.35,1.05,length((p/R-.5)*1.42));
  o=vec4(clamp(k,0.,1.)*a,a)*O;if(c.a<1e-4)o=vec4(0);}`;
const TRANSFS = HEAD + `
uniform sampler2D A,B;uniform float t,M,Q;
vec4 a(vec2 u){return texture(A,u);}vec4 b(vec2 u){return texture(B,u);}
vec3 pl(vec2 q,vec3 C,vec3 U,vec3 V){const float D=2.2;vec2 r=q*(D+C.z)-D*C.xy;float m=U.x*D-q.x*U.z,n=V.x*D-q.x*V.z,k=U.y*D-q.y*U.z,l=V.y*D-q.y*V.z,d=m*l-n*k;if(abs(d)<1e-5)return vec3(0);vec2 g=vec2(r.x*l-n*r.y,m*r.y-k*r.x)/d;g=g/vec2(Q,1.)+.5;return vec3(g,g.x>=0.&&g.x<=1.&&g.y>=0.&&g.y<=1.&&D+C.z>0.?1.:0.);}
vec2 mir(vec2 u){return abs(mod(u+1.,2.)-1.);}
void main(){vec2 u=v;float e=t*t*(3.-2.*t),x=e*e*(3.-2.*e);vec2 c=vec2(.5);
 if(M<.5)o=mix(a(u),b(u),e);
 else if(M<1.5)o=t<.5?a(u)*(1.-e*2.):b(u)*(e*2.-1.);
 else if(M<2.5){float f=1.-abs(t*2.-1.);o=mix(t<.5?a(u):b(u),vec4(1),f*f);}
 else if(M<3.5){float s=u.x-1.+x;o=s<0.?a(vec2(u.x+x,u.y)):b(vec2(u.x-1.+x,u.y));}
 else if(M<4.5){o=u.x>1.-x?b(vec2(u.x-1.+x,u.y)):a(u+vec2(x*.25,0))*(1.-.5*x);}
 else if(M<5.5){o=u.y<x?b(vec2(u.x,u.y+1.-x)):a(vec2(u.x,u.y-x));}
 else if(M<6.5){o=mix(a((u-c)/(1.+e*1.6)+c),b((u-c)/(.55+.45*e)*1.+c),smoothstep(.35,.65,t));if(t>.5)o=mix(o,b(mir((u-c)/(.6+.4*e)+c)),1.);}
 else if(M<7.5){vec4 s=vec4(0);float k=sin(t*3.14159)*.35;for(int i=0;i<18;i++){float d=x*2.+(float(i)/17.-.5)*k;vec2 q=u+vec2(d,0);s+=t<.5?a(mir(q)):b(mir(q));}o=s/18.;}
 else if(M<8.5){float d=length((u-c)*vec2(Q,1.)),r=e*length(vec2(Q,1.))*.52;o=mix(b(u),a(u),smoothstep(r-.006,r+.006,d));}
 else if(M<9.5){float d=u.x*.8+u.y*.2;o=mix(b(u),a(u),smoothstep(-.03,.03,d-1.03+e*1.06));}
 else if(M<10.5){float k=floor(t*14.),f=1.-abs(t*2.-1.),s=(H(vec2(floor(u.y*22.),k))-.5)*f*.35;vec2 q=mir(u+vec2(s,0)),d=vec2(.03*f,0);vec4 g=t+(H(vec2(floor(u.y*9.),k))-.5)*.5*f<.5?vec4(a(mir(q+d)).r,a(q).g,a(mir(q-d)).b,1):vec4(b(mir(q+d)).r,b(q).g,b(mir(q-d)).b,1);o=g;}
 else if(M<11.5){float w=t<.5?x*1.6:(x-1.)*1.6;vec4 s=vec4(0);for(int i=0;i<10;i++){float g=w+(float(i)/9.-.5)*.28*sin(t*3.14159);vec2 q=(u-c)*vec2(Q,1.);q=mat2(cos(g),-sin(g),sin(g),cos(g))*q/(1.+.5*sin(t*3.14159));q=mir(q/vec2(Q,1.)+c);s+=t<.5?a(q):b(q);}o=s/10.;}
 else if(M<12.5){float f=fract(u.x*9.);o=f<e*1.001?b(u):a(u);}
 else if(M<13.5){float f=1.-abs(t*2.-1.),s=max(.0015,.09*f);vec2 z=vec2(s/Q,s),q=f>.02?(floor(u/z)+.5)*z:u;o=mix(a(q),b(q),smoothstep(.4,.6,t));}
 else if(M<14.5){float n=N(u*vec2(Q,1.)*5.)*.7+N(u*vec2(Q,1.)*17.)*.3,d=n-e*1.2+.1;o=mix(b(u),a(u),smoothstep(0.,.03,d));o.rgb+=vec3(1.,.42,.08)*smoothstep(.09,0.,abs(d-.03))*step(.001,t)*step(t,.999);}
 else if(M>19.5){float f=sin(t*3.14159);o=vec4(0);
  if(M<20.5){float r=.05*f*f;for(int i=0;i<28;i++){float g=float(i)*2.39996,d=sqrt((float(i)+.5)/28.);vec2 q=mir(u+vec2(cos(g)/Q,sin(g))*d*r);vec4 s=mix(a(q),b(q),e);float w=1.+pow(dot(s.rgb,vec3(.333)),4.)*5.*f;o+=vec4(s.rgb*w,w);}o/=o.a;}
  else if(M<21.5){vec4 s=mix(a(u),b(u),smoothstep(.3,.7,t));float d=u.x*.85+u.y*.3+N(u*2.3+t)*.35,k=exp(-pow((d-mix(-.5,1.8,t))*2.4,2.));vec3 l=vec3(1.,.5,.16)*k*1.25+vec3(1.,.22,.12)*pow(k,3.)*.5+vec3(1.,.85,.6)*pow(k,6.);o=vec4(1.-(1.-s.rgb)*(1.-min(l,1.)),1.);}
  else{float z=t<.5?e*1.5:(e-1.)*.55;for(int i=0;i<20;i++){float j=(float(i)+H(u*917.+t))/20.;vec2 q=mir((u-c)/(1.+z+.3*f*(j-.5))+c);o+=mix(a(q),b(q),smoothstep(.42,.58,t));}o/=20.;}}
 else if(M>15.5){vec2 q=(u-c)*vec2(Q,1.);o=vec4(0);
  if(M<16.5){float z=sin(e*3.14159)*.5,f1=-e*1.5708,f2=f1+1.5708,h=Q*.5;vec3 r2=pl(q,vec3(h*sin(f2),0.,h-h*cos(f2)+z),vec3(cos(f2),0.,sin(f2)),vec3(0,1,0)),r1=pl(q,vec3(h*sin(f1),0.,h-h*cos(f1)+z),vec3(cos(f1),0.,sin(f1)),vec3(0,1,0));if(r1.z>0.)o=a(r1.xy)*(.45+.55*cos(f1));if(r2.z>0.)o=b(r2.xy)*(.45+.55*cos(f2));}
  else if(M<17.5){float g=e*3.14159,z=sin(g)*.6,f=t<.5||g<1.5708?g:g-3.14159;vec3 r=pl(q,vec3(0,0,z),vec3(cos(f),0.,sin(f)),vec3(0,1,0));if(r.z>0.)o=(g<1.5708?a(r.xy):b(r.xy))*(.35+.65*abs(cos(g)));}
  else if(M<18.5){float g=e*1.5;o=b((u-c)/(.8+.2*e)+c)*(.3+.7*e);for(int s=-1;s<2;s+=2){float k=float(s),h=Q*.25;vec3 r=pl(q,vec3(k*(Q*.5-h*cos(g)),0.,-h*sin(g)),vec3(cos(g)*.5,0.,k*-sin(g)*-.5),vec3(0,1,0));if(r.z>0.)o=a(vec2((s<0?0.:.5)+r.x*.5,r.y))*(1.-.5*e);}}
  else{float g=e*1.5708;o=b(u)*(.4+.6*e);vec3 r=pl(q,vec3(0.,.5-.5*cos(g),-.5*sin(g)*.6),vec3(1,0,0),vec3(0.,cos(g),.6*sin(g)));if(r.z>0.)o=a(r.xy)*(1.-.6*e);}}
 else{float l=dot(a(u).rgb,vec3(.3,.59,.11));o=mix(b(u),a(u),smoothstep(-.15,.15,l-e*1.35+.17));}
 o.a=1.;}`;
// أوضاع الدمج: B تحت، A فوق (ألوان مضروبة بالشفافية)
const MIXF = HEAD + `uniform sampler2D T,U;uniform int M;const vec3 W=vec3(.3,.59,.11);
vec3 clipc(vec3 c){float l=dot(c,W),n=min(min(c.r,c.g),c.b),x=max(max(c.r,c.g),c.b);if(n<0.)c=l+(c-l)*l/(l-n);if(x>1.)c=l+(c-l)*(1.-l)/(x-l);return c;}
vec3 f(vec3 b,vec3 s){if(M==1)return b+s;if(M==2)return b+s-b*s;if(M==3)return min(vec3(1.),b/max(1.-s,1e-3));if(M==4)return max(b,s);if(M==5)return b*s;if(M==6)return 1.-min(vec3(1.),(1.-b)/max(s,1e-3));if(M==7)return min(b,s);
  if(M==8)return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,b));if(M==9){vec3 d=mix(((16.*b-12.)*b+4.)*b,sqrt(b),step(.25,b));return mix(b-(1.-2.*s)*b*(1.-b),b+(2.*s-1.)*(d-b),step(.5,s));}
  if(M==10)return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,s));if(M==11)return abs(b-s);if(M==12)return clipc(s+dot(b-s,W));if(M==13)return clipc(b+dot(s-b,W));return s;}
void main(){vec4 b=texture(T,v),s=texture(U,v);vec3 k=s.rgb/max(s.a,1e-4);o=vec4(mix(b.rgb,clamp(f(b.rgb,k),0.,1.),s.a),1.);}`;
const COPY = HEAD + `uniform sampler2D T;uniform float F;void main(){o=texture(T,vec2(v.x,F>.5?v.y:1.-v.y));}`;

const LOOP = { beat: t => [.1 * Math.max(0, Math.sin(t * 7)) ** 2, 0, 0, 0], jump: t => [0, 0, -.045 * Math.abs(Math.sin(t * 4.5)), 0], shake: t => [0, .006 * Math.sin(t * 41), .004 * Math.sin(t * 53), .06 * Math.sin(t * 34)], float: t => [0, .008 * Math.sin(t * 1.3), .016 * Math.sin(t * 2.1), .05 * Math.sin(t * 1.6)], wave: t => [0, 0, 0, .24 * Math.sin(t * 5)], spin: t => [0, 0, 0, t * 2.4] };
// وضع المقطع عند لحظة: الحجم والمكان والدوران مع الحركات الجاهزة ومفاتيح الحركة
function place(c, t, w, h, base, W, Hh) {
  const d = cdur(c), lt = clamp(t - c.start, 0, d), q = d ? lt / d : 0;
  let s = base ? (c.fit === 'cover' ? Math.max(W / w, Hh / h) : Math.min(W / w, Hh / h)) : Math.min(W / w, Hh / h) * (c.adjust ? 1 : .5); s *= c.scale;
  let x = c.x, y = c.y, o = c.opacity, r = c.rot * Math.PI / 180; const k = q * q * (3 - 2 * q);
  if (c.motion === 'in') s *= 1 + .18 * k; else if (c.motion === 'out') s *= 1.18 - .18 * k; else if (c.motion === 'left') { s *= 1.14; x += .06 - .12 * q; } else if (c.motion === 'push') { const e = 1 - (1 - q) ** 3; s *= 1.02 + .2 * e; r += .012 * e; } else if (c.motion === 'hand') { const n = f => Math.sin(lt * f) + Math.sin(lt * f * 1.73 + 1.3) * .6 + Math.sin(lt * f * 2.9 + 4) * .25; s *= 1.07 + .03 * k; x += n(1.1) * .0065; y += n(1.37) * .0058; r += n(.83) * .0045; } else if (c.motion === 'crane') { s *= 1.18 - .06 * k; y += .07 - .13 * k; } else if (c.motion === 'right') { s *= 1.14; x += -.06 + .12 * q; }
  if (!base) { const a = Math.min(1, lt / .3, (d - lt) / .25), z = 1 - (1 - a) ** 3; if (c.motion === 'pop') { s *= .4 + .6 * z; o *= z; } else if (c.motion === 'fade') o *= a; else if (c.motion === 'rise') { y += (1 - z) * .2; o *= z; } else if (LOOP[c.motion]) { const u = Math.min(1, lt / .38) - 1, b = 1 + 2.7 * u ** 3 + 1.7 * u * u; s *= Math.max(.01, b * Math.min(1, (d - lt) / .2)); const [ds, dx, dy, dr] = LOOP[c.motion](lt); s *= 1 + ds; x += dx; y += dy; r += dr; } }
  let ax = (c.rx || 0) * Math.PI / 180, ay = (c.ry || 0) * Math.PI / 180; const en = 1 - (1 - Math.min(1, lt / .7)) ** 3; if (c.motion === 'flip3') { ay += (1 - en) * -1.45; } else if (c.motion === 'swing3') ay += Math.sin(lt * 1.6) * .38; else if (c.motion === 'tilt3') { ax += .5 * (1 - k); s *= 1 + .1 * k; } else if (c.motion === 'fly3') { ax += (1 - en) * 1.2; y += (1 - en) * .6; }
  return { s, x, y, r, o, ax, ay, lt };
}
export class Renderer {
  constructor(cv) {
    this.cv = cv; const g = this.g = cv.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true, antialias: false, powerPreference: 'high-performance' });
    if (!g) throw new Error('المتصفح لا يدعم WebGL2');
    this.tex = new Map(); this.init(); cv.addEventListener('webglcontextlost', e => e.preventDefault()); cv.addEventListener('webglcontextrestored', () => { this.tex.clear(); this.fbo = null; this.init(); });
  }
  init() {
    const g = this.g, sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(x)); return x; };
    const prog = f => { const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, f)); g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); const u = {}; for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i++) { const k = g.getActiveUniform(p, i).name; u[k] = g.getUniformLocation(p, k); } return { p, u }; };
    this.L = prog(LAYER); this.X = prog(TRANSFS); this.C = prog(COPY); this.B = prog(MIXF); this.luts = new Map(); this.acc = null; this.crv = null;
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); this.txt = this.mk();
  }
  mk(mip) { const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [k, x] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, x); return t; }
  targets() {
    const g = this.g, { width: w, height: h } = this.cv; if (this.fbo?.w === w && this.fbo.h === h) return this.fbo.a;
    this.fbo?.a.forEach(f => { g.deleteTexture(f.t); g.deleteFramebuffer(f.f); });
    this.fbo = { w, h, a: [0, 1].map(() => { const t = this.mk(); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f }; }) }; return this.fbo.a;
  }
  two() { // لوحتان للتركيب المتسلسل + لوحة للطبقة نفسها
    const g = this.g, { width: w, height: h } = this.cv; if (this.acc?.w === w && this.acc.h === h) return this.acc; this.acc?.a.forEach(f => { g.deleteTexture(f.t); g.deleteFramebuffer(f.f); });
    this.acc = { w, h, a: [0, 1, 2].map(() => { const t = this.mk(); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f }; }) }; return this.acc;
  }
  grade(c, u) { // العجلات والمنحنيات وملف LUT
    const g = this.g, G = graded(c.grade); g.uniform1i(u.CV, 2); g.uniform1i(u.LT, 3); g.uniform2f(u.GO, G.wheels ? 1 : 0, G.curve ? 1 : 0); if (G.wheels) { g.uniform3fv(u.GL, G.lift); g.uniform3fv(u.GK, G.gamma); g.uniform3fv(u.GG, G.gain); }
    g.activeTexture(g.TEXTURE2); this.crv ||= this.mk(); g.bindTexture(g.TEXTURE_2D, this.crv); if (G.curve || !this.crv0) { this.crv0 = 1; g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 256, 1, 0, g.RGBA, g.UNSIGNED_BYTE, curveRow(G.curve)); }
    g.activeTexture(g.TEXTURE3); const l = G.lut && lutOf(G.lut), id = l ? G.lut : ''; let x = this.luts.get(id);
    if (!x) { x = { t: g.createTexture(), n: l ? l.n : 2 }; g.bindTexture(g.TEXTURE_3D, x.t); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_R, g.CLAMP_TO_EDGE], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_MIN_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_3D, k, v); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage3D(g.TEXTURE_3D, 0, g.RGBA8, x.n, x.n, x.n, 0, g.RGBA, g.UNSIGNED_BYTE, l ? l.d : new Uint8Array(32)); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); this.luts.set(id, x); }
    g.bindTexture(g.TEXTURE_3D, x.t); g.uniform1f(u.LS, x.n); g.uniform1f(u.FA, l ? c.grade.lutA ?? 1 : 0); g.activeTexture(g.TEXTURE0);
  }
  layer(c0, src, t, to, base, bg) {
    const g = this.g, { u, p } = this.L, W = this.cv.width, Hh = this.cv.height; g.bindFramebuffer(g.FRAMEBUFFER, to); g.viewport(0, 0, W, Hh); g.useProgram(p); g.activeTexture(g.TEXTURE0);
    // نحتفظ بآخر إطار لكل مقطع حتى لا تظهر شاشة سوداء أثناء البحث
    const id = c0.id; let e = src?.tex ? { t: src.tex, ok: true, mip: true, ext: 1 } : this.tex.get(id) || (!src?.src && this.tex.get('last:' + c0.asset));
    if (src?.src && !(src.still && e?.src === src.src)) {
      if (!e || !this.tex.has(id)) { e = { t: this.mk(true) }; this.tex.set(id, e); if (this.tex.size > 14) for (const [k, x] of this.tex) if (x !== e) { if (![...this.tex].some(([q, y]) => q !== k && y.t === x.t)) g.deleteTexture(x.t); this.tex.delete(k); break; } }
      g.bindTexture(g.TEXTURE_2D, e.t);
      try { g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src.src); e.mip = false; e.src = src.src; e.ok = true; if (this.keepLast) this.tex.set('last:' + c0.asset, e); } catch { }
    } else if (e) g.bindTexture(g.TEXTURE_2D, e.t); else { if (!this.nil) { this.nil = this.mk(); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); } g.bindTexture(g.TEXTURE_2D, this.nil); }
    if (c0.live && e?.ok && src?.still) try { this.al ||= new Alive(g); const q = this.al.draw(c0, src.w, src.h, t - c0.start, Math.min(1920, Math.max(W, Hh) * 1.25)); if (q) e = { t: q, ok: true, mip: false }; g.bindFramebuffer(g.FRAMEBUFFER, to); g.viewport(0, 0, W, Hh); g.useProgram(p); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, e.t); } catch (x) { if (!this.alBad) { this.alBad = 1; console.error(x); } }
    const w = src?.w || 16, h = src?.h || 9, c = at(c0, t), { s, x, y, r, o, ax, ay, lt } = place(c, t, w, h, base, W, Hh);
    g.uniform2f(u.TL, ax, ay); const full = !ax && !ay && !r && !c.chroma && !c.mask && c.fx === 'none' && w * s / 2 - Math.abs(x * W) >= W / 2 - .5 && h * s / 2 - Math.abs(y * Hh) >= Hh / 2 - .5;
    if (e && !e.mip && (base && c.fit === 'blur' && !full || ['blur', 'glow', 'pixel'].includes(c.fx) || s < .6)) { g.generateMipmap(g.TEXTURE_2D); e.mip = true; } g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, e?.mip && !e.ext ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); if (s < .6 && e?.mip && !e.ext) this.lod = Math.log2(1 / s) * .8; else this.lod = 0;
    const [, f] = FILTERS[c.filter] || FILTERS.none, m = c.filterA, a = c.adj, v = n => (f[n] || 0) * m, v3 = n => (f[n] || [0, 0, 0]).map(i => i * m);
    g.uniform1i(u.T, 0); g.uniform1f(u.FY, src?.tex ? 1 : 0); g.uniform2f(u.R, W, Hh); g.uniform2f(u.Z, w, h); g.uniform2f(u.P, x, y); g.uniform1f(u.S, s); g.uniform1f(u.A, r); g.uniform1f(u.F, c.flip ? -1 : 1); g.uniform1f(u.O, o);
    g.uniform1f(u.M, Math.max(0, FXK.indexOf(c.fx))); g.uniform1f(u.X, c.fxA); g.uniform1f(u.I, lt); g.uniform1f(u.RD, c.round || 0); g.uniform1f(u.ON, e?.ok ? 1 : 0); g.uniform1f(u.LB, this.lod);
    g.uniform4f(u.J, a.b + v('b'), a.c + v('c'), a.s + v('s'), a.t + v('t')); g.uniform4f(u.K, clamp(a.v + v('v'), 0, 1), a.sh, v('f'), 0); g.uniform3fv(u.SH, v3('shd')); g.uniform3fv(u.HI, v3('hi'));
    const m0 = c.mask, mt = m0 ? Math.max(0, MSK.indexOf(m0.type)) : 0; g.uniform1i(u.MT, mt); if (mt) { g.uniform4f(u.MA, m0.x, m0.y, m0.w, m0.h); g.uniform4f(u.MB_, m0.round || 0, m0.feather || 0, m0.inv ? 1 : 0, 0); g.uniform2f(u.MC, (m0.rot || 0) * Math.PI / 180, 0); }
    if (c.mblur && !ax && !ay) { const q = c.mblur / 60, A = place(at(c0, t - q), t - q, w, h, base, W, Hh), B = place(at(c0, t + q), t + q, w, h, base, W, Hh); g.uniform4f(u.BD, (B.x - A.x) * W, (B.y - A.y) * Hh, (B.s - A.s) / s, B.r - A.r); } else g.uniform4f(u.BD, 0, 0, 0, 0);
    this.grade(c, u); const rgb = i => [1, 3, 5].map(j => parseInt(i.slice(j, j + 2), 16) / 255); g.uniform1f(u.CT, c.chroma ? Math.max(.02, c.chroma.thr) : 0); g.uniform3fv(u.CK, rgb(c.chroma?.color || '#00ff00'));
    g.uniform3fv(u.G, rgb(bg)); g.uniform1i(u.BGM, base ? (c.fit === 'blur' && !full ? 2 : 1) : 0);
    if (base) g.disable(g.BLEND); else g.enable(g.BLEND); if (src?.tex) { g.bindTexture(g.TEXTURE_2D, src.tex); g.uniform1f(u.LB, 0); } g.drawArrays(g.TRIANGLES, 0, 3);
  }
  mark() { const g = this.g; if (this.fence) g.deleteSync(this.fence); this.fence = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); this.fAt = performance.now(); g.flush(); }
  busy() { return !!this.fence && performance.now() - this.fAt < 400 && this.g.getSyncParameter(this.fence, this.g.SYNC_STATUS) !== this.g.SIGNALED; } // كرت الشاشة لسه يرسم اللي قبل: ما نكدّس فوقه
  draw(p, t, get, text, d3) {
    const g = this.g, ov = p.overlays.filter(c => t >= c.start && t < c.start + cdur(c)), deep = ov.some(c => c.adjust || c.blend && c.blend !== 'normal'), A3 = deep && this.two().a; let cur = 0, scr = deep ? A3[0].f : null; const act = p.main.filter(c => t >= c.start - 1e-6 && t < c.start + cdur(c) - 1e-6).slice(-2);
    if (!act.length) { g.bindFramebuffer(g.FRAMEBUFFER, scr); g.viewport(0, 0, this.cv.width, this.cv.height); const n = parseInt(p.bg.slice(1), 16); g.clearColor((n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, 1); g.clear(g.COLOR_BUFFER_BIT); }
    else if (act.length === 1) this.layer(act[0], get(act[0]), t, scr, true, p.bg);
    else {
      const [A, B] = act, f = this.targets(); this.layer(A, get(A), t, f[0].f, true, p.bg); this.layer(B, get(B), t, f[1].f, true, p.bg);
      const { u, p: pr } = this.X; g.bindFramebuffer(g.FRAMEBUFFER, scr); g.useProgram(pr); g.disable(g.BLEND); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, f[0].t); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, f[1].t); g.activeTexture(g.TEXTURE0);
      g.uniform1i(u.A, 0); g.uniform1i(u.B, 1); g.uniform1f(u.t, clamp((t - B.start) / (A.td || 1), 0, 1)); g.uniform1f(u.M, Math.max(0, TRK.indexOf(A.trans?.type))); g.uniform1f(u.Q, this.cv.width / this.cv.height); g.drawArrays(g.TRIANGLES, 0, 3);
    }
    for (const c of ov) {
      const m = BLK.indexOf(c.blend || 'normal'); if (!deep || m < 1 && !c.adjust) { this.layer(c, get(c), t, scr, false, p.bg); continue; }
      g.bindFramebuffer(g.FRAMEBUFFER, A3[2].f); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); this.layer(c, c.adjust ? { tex: A3[cur].t, w: this.cv.width, h: this.cv.height } : get(c), t, A3[2].f, false, p.bg);
      g.bindFramebuffer(g.FRAMEBUFFER, A3[1 - cur].f); g.useProgram(this.B.p); g.disable(g.BLEND); g.uniform1i(this.B.u.T, 0); g.uniform1i(this.B.u.U, 1); g.uniform1i(this.B.u.M, Math.max(0, m)); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, A3[2].t); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, A3[cur].t); g.drawArrays(g.TRIANGLES, 0, 3); cur = 1 - cur; scr = A3[cur].f;
    }
    if (deep) { g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(this.C.p); g.disable(g.BLEND); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, A3[cur].t); g.uniform1i(this.C.u.T, 0); g.uniform1f(this.C.u.F, 1); g.drawArrays(g.TRIANGLES, 0, 3); }
    for (const im of [d3, text]) if (im) { g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(this.C.p); g.enable(g.BLEND); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.txt); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im); g.uniform1i(this.C.u.T, 0); g.uniform1f(this.C.u.F, 0); g.drawArrays(g.TRIANGLES, 0, 3); }
  }
}
