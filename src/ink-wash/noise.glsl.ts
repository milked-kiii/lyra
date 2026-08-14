 export const vertexShaderSource = `#version 300 es
 in vec2 a_position;
 void main() { gl_Position = vec4(a_position, 0.0, 1.0); }`;
 
 export const fragmentShaderSource = `#version 300 es
 precision highp float;
 uniform float u_time;
 uniform vec2 u_resolution;
 uniform vec3 u_mouse;
 uniform vec3 u_colorA;
 uniform vec3 u_colorB;
 out vec4 fragColor;
 
 vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
 vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
 vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
 vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
 
 float snoise(vec3 v){
   const vec2 C=vec2(1.0/6.0,1.0/3.0);
   const vec4 D=vec4(0.0,0.5,1.0,2.0);
   vec3 i=floor(v+dot(v,C.yyy));
   vec3 x0=v-i+dot(i,C.xxx);
   vec3 g=step(x0.yzx,x0.xyz);
   vec3 l=1.0-g;
   vec3 i1=min(g,l.zxy);
   vec3 i2=max(g,l.zxy);
   vec3 x1=x0-i1+C.xxx;
   vec3 x2=x0-i2+C.yyy;
   vec3 x3=x0-D.yyy;
   i=mod289(i);
   vec4 p=permute(permute(permute(
     i.z+vec4(0.0,i1.z,i2.z,1.0))
     +i.y+vec4(0.0,i1.y,i2.y,1.0))
     +i.x+vec4(0.0,i1.x,i2.x,1.0));
   float n_=1.0/7.0;
   vec3 ns=n_*D.wyz-D.xzx;
   vec4 j=p-49.0*floor(p*ns.z*ns.z);
   vec4 x_=floor(j*ns.z);
   vec4 y_=floor(j-7.0*x_);
   vec4 x=x_*ns.x+ns.yyyy;
   vec4 y=y_*ns.x+ns.yyyy;
   vec4 h=1.0-abs(x)-abs(y);
   vec4 b0=vec4(x.xy,y.xy);
   vec4 b1=vec4(x.zw,y.zw);
   vec4 s0=floor(b0)*2.0+1.0;
   vec4 s1=floor(b1)*2.0+1.0;
   vec4 sh=-step(h,vec4(0.0));
   vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
   vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
   vec3 p0=vec3(a0.xy,h.x);
   vec3 p1=vec3(a0.zw,h.y);
   vec3 p2=vec3(a1.xy,h.z);
   vec3 p3=vec3(a1.zw,h.w);
   vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
   p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
   vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
   m=m*m;
   return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
 }
 
 void main(){
   vec2 uv=gl_FragCoord.xy/u_resolution;
   float aspect=u_resolution.x/u_resolution.y;
   vec2 p=uv*vec2(aspect,1.0);
   float t=u_time*0.06;
 
   // Domain warping for organic flow
   vec2 q=vec2(
     snoise(vec3(p*0.7,t*0.8)),
     snoise(vec3(p*0.7+vec2(5.2,1.3),t*0.6))
   );
   vec2 r=vec2(
     snoise(vec3(p*0.7+4.0*q+vec2(1.7,9.2),t*0.5)),
     snoise(vec3(p*0.7+4.0*q+vec2(8.3,2.8),t*0.4))
   );
   vec3 np=vec3(p*0.7+r*0.3,t);
 
   float n1=snoise(np);
   float n2=snoise(np*1.5+vec3(5.1,1.3,2.7));
   float n3=snoise(np*2.5+vec3(11.0,7.0,3.0));
 
   float region=smoothstep(-0.15,0.45,n1*0.55+n2*0.35);
   float detail=smoothstep(0.25,0.75,n2*0.5+0.5);
 
   vec3 colA=u_colorA*(0.65+detail*0.12);
   vec3 colB=u_colorB*(0.55+n3*0.08);
   vec3 col=mix(colB,colA,region);
   col+=colA*n3*0.04*region;
   col+=colB*(1.0-region)*n1*0.03;
 
   vec2 mpos=u_mouse.xy*vec2(aspect,1.0);
   float mdist=length(mpos-p);
   float glow=smoothstep(0.5*aspect,0.0,mdist)*u_mouse.z;
   vec3 glowCol=mix(u_colorA,vec3(1.0),0.4)*0.9;
   col+=glowCol*glow*0.2;
 
   float vig=1.0-smoothstep(0.5,1.4,length(uv-0.5)*1.5);
   col*=0.25+vig*0.65;
   col=pow(col,vec3(0.95));
   fragColor=vec4(clamp(col,0.0,1.0),1.0);
 }
 `;
