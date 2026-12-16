export const bioVS = `
attribute vec3 pigment,info;
attribute vec4 pose,flow;
uniform float uTime;
varying vec3 col,norm,vPos,local;
varying vec2 mode;
varying float light;
void main(){
 vec3 p=position;
 float t=uTime*2.+flow.y, w=info.z,tail=max(0.,-p.y);
 float pulse=sin(t*1.65+position.y*2.)*.025;
 vec2 swell=vec2(1.+pulse+flow.z,1.-pulse*.62-flow.z*.68);
 p.xy*=swell;
 p.x+=w*(.13+tail*.105)*sin(t*1.6+p.y*3.25+position.x*.91);
 p.y+=w*.13*sin(t*1.36+p.x*2.1);
 p.z+=w*.13*cos(t*1.4+p.y*3.);
 float a=flow.x-1.5707963;
 mat2 rot=mat2(cos(a),sin(a),-sin(a),cos(a));
 p.xy=rot*p.xy;
 vec3 n=normal;
 n.xy=rot*(n.xy/swell);
 vec4 mv=modelViewMatrix*vec4(pose.xyz+p*pose.w,1.);
 gl_Position=projectionMatrix*mv;
 norm=normalMatrix*n;col=pigment;mode=info.xy;vPos=-mv.xyz;local=position;
 light=flow.w;
}`;
export const bioFS = `
varying vec3 col,norm,vPos,local;
varying vec2 mode;
varying float light;
uniform float uTime;
void main(){
 vec3 n=normalize(norm),v=normalize(vPos);
 vec3 L=normalize(vec3(-.5,.77,.6));
 float facing=max(0.,dot(n,v));
 float edge=1.-facing;
 float fres=pow(edge,2.25);
 float key=dot(n,L)*.5+.5;
 float glint=max(0.,dot(n,normalize(L+v)));
 float gloss=pow(glint,55.)*.31+pow(glint,190.)*.41;
 vec3 ice=vec3(.67,.945,1.);
 vec3 hue=.6+.36*cos(vec3(.3,1.8,3.)+facing*6.+local.y+uTime*.36);
 float kind=mode.y,alpha=mode.x;
 vec3 c=col*(.48+key*.65)+fres*.31*ice+gloss*.84;
 if(kind>.5&&kind<1.5)c=col*(.84+key*.27)+.25*pow(facing,3.)+.16*gloss;
 if(kind>1.5&&kind<2.5)c=col*(.78+key*.33)+.08*fres*ice+.12*gloss+vec3(.03,.19,.25)*max(0.,-n.y);
 if(kind>2.5&&kind<3.5){
  float caustic=sin(19.*local.y+sin(12.*local.x+uTime)+n.z*8.+uTime*.5);
  float rim=pow(1.-facing,.88);
  c=col*(.63+.39*key)+.23*hue*rim+.28*ice*fres+gloss+.13*max(0.,caustic)*rim;
  float gleam=smoothstep(.66,.94,edge);
  c+=gleam*.58+pow(max(0.,dot(n,normalize(vec3(.7,-.66,.35)))),28.)*.6;
  alpha=clamp(alpha*(.45+.41*key)+rim*.38+gleam*.48+gloss,.0,1.);
 }
 if(kind>3.5&&kind<4.5)c=col*(.41+.72*key)+.22*hue*edge+.19*fres+gloss*.54;
 if(kind>4.5){
  float lace=sin(28.*local.x+cos(local.z*33.+uTime)+2.*sin(local.y*21.-uTime*.63));
  c=col*(.63+.44*key+lace*.067)+.28*pow(facing,4.)+.36*fres*ice+gloss*.64;
 }
 c=mix(c,vec3(1.,.93,.74),max(0.,light)*.66);
 c=mix(c,vec3(.018,.13,.26),max(0.,-light));
 gl_FragColor=vec4(c,alpha);
}`;
export const seaVS = `
varying vec2 uv0;
void main(){uv0=uv;gl_Position=vec4(position.xy,1.,1.);}
`;
export const seaFS = `
varying vec2 uv0;
uniform sampler2D noiseTex;
uniform float uTime;
uniform vec2 ratio,offset;
float fog(vec2 p){return texture2D(noiseTex,p*.00390625).r;}
float clouds(vec2 p){
 mat2 m=mat2(1.6,1.2,-1.2,1.6);
 return .55*fog(p)+.256*fog(m*p)+.127*fog(m*m*p)+.067*fog(m*m*m*p);
}
void main(){
 vec2 q=(uv0-.5)*ratio;
 vec2 p=q+offset*.008;
 float t=uTime*.055;
 float a=clouds(p*3.+vec2(t,-t));
 float b=clouds(p*5.+vec2(a*1.8+t,a*1.6));
 float depth=uv0.y;
 float f=clamp(b*.68+a*.6-.19,0.,1.);
 vec3 c=mix(vec3(.004,.023,.086),vec3(.016,.167,.32),f);
 float cone=exp(-pow(abs(q.x+.17-.22*q.y)*1.56,1.6));
 float ray=(p.x-.29*p.y+.074*b)/(1.7-depth*.79);
 float beams=fog(vec2(ray*21.+t*.68,t*1.2+22.))*.57+fog(vec2(ray*53.-t,t*.56))*.3+.13*fog(vec2(ray*117.,t*.45));
 c+=vec3(.018,.35,.39)*cone*pow(depth,2.)*(beams*1.3+.22);
 c+=vec3(.0,.17,.15)*max(0.,a+b-.91)*depth;
 c+=vec3(.04,.035,.155)*smoothstep(.43,.95,b)*(1.-depth);
 c+=vec3(.02,.23,.29)*exp(-length(q)*3.)*(.52+.68*b);
 vec2 m=p*2.+vec2(.25*b,.4*a);
 float stria=abs(sin(m.x*6.8+sin(m.y*3.+t)+b*4.2));
 c+=vec3(.013,.093,.116)*pow(stria,14.)*smoothstep(.42,.82,a);
 c*=1.-.57*dot(uv0-.5,uv0-.5);
 c+=.009*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5);
 gl_FragColor=vec4(c,1.);
}`;
// Additive soft sprites for suspended matter, organelle halos and ingestion trails.
export const dustVS = `
attribute vec4 pose,flow;
varying vec2 disc;
varying vec4 tint;
void main(){
 disc=position.xy;tint=flow;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(pose.xyz+vec3(position.xy*pose.w,0.),1.);
}`;
export const dustFS = `
varying vec2 disc;
varying vec4 tint;
void main(){
 float d=length(disc);if(d>1.)discard;
 float k=1.-d;
 float a=tint.a>0.?pow(k,3.25):k*k*.66+exp(-pow(abs(d-.69)*8.,2.))*.18;
 gl_FragColor=vec4(tint.rgb,abs(tint.a)*a);
}`;
