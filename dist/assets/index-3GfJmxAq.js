(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const t of document.querySelectorAll('link[rel="modulepreload"]'))n(t);new MutationObserver(t=>{for(const s of t)if(s.type==="childList")for(const o of s.addedNodes)o.tagName==="LINK"&&o.rel==="modulepreload"&&n(o)}).observe(document,{childList:!0,subtree:!0});function i(t){const s={};return t.integrity&&(s.integrity=t.integrity),t.referrerPolicy&&(s.referrerPolicy=t.referrerPolicy),t.crossOrigin==="use-credentials"?s.credentials="include":t.crossOrigin==="anonymous"?s.credentials="omit":s.credentials="same-origin",s}function n(t){if(t.ep)return;t.ep=!0;const s=i(t);fetch(t.href,s)}})();async function me(r){if(!navigator.gpu)throw new Error(`此浏览器不支持 WebGPU。
请使用 Chrome/Edge 113+ 或已启用 WebGPU 的浏览器。`);const e=await navigator.gpu.requestAdapter({powerPreference:"high-performance"});if(!e)throw new Error("无法获取 GPU 适配器 (requestAdapter 返回 null)。");const i=e.features.has("timestamp-query"),n=[];i&&n.push("timestamp-query");const t=e.limits,s=await e.requestDevice({requiredFeatures:n,requiredLimits:{maxStorageBufferBindingSize:t.maxStorageBufferBindingSize,maxBufferSize:t.maxBufferSize,maxComputeWorkgroupStorageSize:t.maxComputeWorkgroupStorageSize,maxComputeInvocationsPerWorkgroup:t.maxComputeInvocationsPerWorkgroup}});s.addEventListener("uncapturederror",c=>{console.error("[WebGPU uncaptured error]",c.error)});const o=r.getContext("webgpu");if(!o)throw new Error("无法获取 webgpu canvas context。");const a=navigator.gpu.getPreferredCanvasFormat();return o.configure({device:s,format:a,alphaMode:"opaque"}),{adapter:e,device:s,canvas:r,context:o,format:a,hasTimestamp:i}}const ge=(r,e)=>[r[0]-e[0],r[1]-e[1],r[2]-e[2]],V=(r,e)=>r[0]*e[0]+r[1]*e[1]+r[2]*e[2],ne=(r,e)=>[r[1]*e[2]-r[2]*e[1],r[2]*e[0]-r[0]*e[2],r[0]*e[1]-r[1]*e[0]],ve=r=>Math.hypot(r[0],r[1],r[2]);function re(r){const e=ve(r);return e>1e-8?[r[0]/e,r[1]/e,r[2]/e]:[0,0,0]}function ye(){const r=new Float32Array(16);return r[0]=r[5]=r[10]=r[15]=1,r}function xe(r,e,i=new Float32Array(16)){for(let n=0;n<4;n++)for(let t=0;t<4;t++){let s=0;for(let o=0;o<4;o++)s+=r[o*4+t]*e[n*4+o];i[n*4+t]=s}return i}function we(r,e,i,n){const t=1/Math.tan(r/2),s=new Float32Array(16);return s[0]=t/e,s[5]=t,s[10]=n/(i-n),s[11]=-1,s[14]=n*i/(i-n),s}function be(r,e,i){const n=re(ge(r,e)),t=re(ne(i,n)),s=ne(n,t),o=ye();return o[0]=t[0],o[4]=t[1],o[8]=t[2],o[1]=s[0],o[5]=s[1],o[9]=s[2],o[2]=n[0],o[6]=n[1],o[10]=n[2],o[12]=-V(t,r),o[13]=-V(s,r),o[14]=-V(n,r),o}class Be{constructor(e){this.canvas=e,this.bind()}position=[0,8,24];yaw=-Math.PI/2;pitch=-.15;fovy=60*Math.PI/180;near=.1;far=2e3;keys=new Set;dragging=!1;view=new Float32Array(16);proj=new Float32Array(16);viewProj=new Float32Array(16);bind(){window.addEventListener("keydown",e=>this.keys.add(e.code)),window.addEventListener("keyup",e=>this.keys.delete(e.code)),this.canvas.addEventListener("mousedown",()=>this.dragging=!0),window.addEventListener("mouseup",()=>this.dragging=!1),window.addEventListener("mousemove",e=>{if(!this.dragging)return;this.yaw+=e.movementX*.0025,this.pitch-=e.movementY*.0025;const i=Math.PI/2-.01;this.pitch=Math.max(-i,Math.min(i,this.pitch))})}forward(){const e=Math.cos(this.pitch);return[Math.cos(this.yaw)*e,Math.sin(this.pitch),Math.sin(this.yaw)*e]}update(e,i){const n=this.forward(),t=[Math.cos(this.yaw+Math.PI/2),0,Math.sin(this.yaw+Math.PI/2)],s=(this.keys.has("ShiftLeft")?80:20)*e,o=this.position,a=(l,d)=>{o[0]+=l[0]*d,o[1]+=l[1]*d,o[2]+=l[2]*d};this.keys.has("KeyW")&&a(n,s),this.keys.has("KeyS")&&a(n,-s),this.keys.has("KeyD")&&a(t,s),this.keys.has("KeyA")&&a(t,-s),this.keys.has("KeyE")&&(o[1]+=s),this.keys.has("KeyQ")&&(o[1]-=s);const c=[o[0]+n[0],o[1]+n[1],o[2]+n[2]];this.view=be(o,c,[0,1,0]),this.proj=we(this.fovy,i,this.near,this.far),xe(this.proj,this.view,this.viewProj)}frustum(){const e=this.viewProj,i=new Float32Array(24),n=(A,G,h,v,z)=>{const y=1/Math.hypot(G,h,v);i[A*4]=G*y,i[A*4+1]=h*y,i[A*4+2]=v*y,i[A*4+3]=z*y},t=A=>[e[A],e[4+A],e[8+A],e[12+A]],[s,o,a,c]=t(0),[l,d,p,m]=t(1),[g,x,P,B]=t(2),[u,f,C,M]=t(3);return n(0,u+s,f+o,C+a,M+c),n(1,u-s,f-o,C-a,M-c),n(2,u+l,f+d,C+p,M+m),n(3,u-l,f-d,C-p,M-m),n(4,g,x,P,B),n(5,u-g,f-x,C-P,M-B),{planes:i}}}const $=r=>r.indices.length/3;function Y(r,e){const i=new Float32Array(r.length);for(let n=0;n<e.length;n+=3){const t=e[n]*3,s=e[n+1]*3,o=e[n+2]*3,a=r[s]-r[t],c=r[s+1]-r[t+1],l=r[s+2]-r[t+2],d=r[o]-r[t],p=r[o+1]-r[t+1],m=r[o+2]-r[t+2],g=c*m-l*p,x=l*d-a*m,P=a*p-c*d;for(const B of[t,s,o])i[B]+=g,i[B+1]+=x,i[B+2]+=P}for(let n=0;n<i.length;n+=3){const t=Math.hypot(i[n],i[n+1],i[n+2])||1;i[n]/=t,i[n+1]/=t,i[n+2]/=t}return i}function Pe(r,e,i){let n=r*374761393+e*668265263+i*2147483647;return n=(n^n>>>13)*1274126177,n=n^n>>>16,(n>>>0)/4294967295}const X=r=>r*r*(3-2*r),U=(r,e,i)=>r+(e-r)*i;function ze(r,e,i){const n=Math.floor(r),t=Math.floor(e),s=Math.floor(i),o=r-n,a=e-t,c=i-s,l=X(o),d=X(a),p=X(c),m=(C,M,A)=>Pe(n+C,t+M,s+A),g=U(m(0,0,0),m(1,0,0),l),x=U(m(0,1,0),m(1,1,0),l),P=U(m(0,0,1),m(1,0,1),l),B=U(m(0,1,1),m(1,1,1),l),u=U(g,x,d),f=U(P,B,d);return U(u,f,p)*2-1}function T(r,e,i,n=5,t=2,s=.5){let o=.5,a=1,c=0,l=0;for(let d=0;d<n;d++)c+=o*ze(r*a,e*a,i*a),l+=o,o*=s,a*=t;return c/l}function de(r,e=1){const i=(1+Math.sqrt(5))/2;let n=[[-1,i,0],[1,i,0],[-1,-i,0],[1,-i,0],[0,-1,i],[0,1,i],[0,-1,-i],[0,1,-i],[i,0,-1],[i,0,1],[-i,0,-1],[-i,0,1]].map(a=>se(a)),t=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];for(let a=0;a<r;a++){const c=new Map,l=[],d=(p,m)=>{const g=p<m?`${p}_${m}`:`${m}_${p}`;let x=c.get(g);if(x===void 0){const P=n[p],B=n[m];x=n.push(se([(P[0]+B[0])/2,(P[1]+B[1])/2,(P[2]+B[2])/2]))-1,c.set(g,x)}return x};for(const[p,m,g]of t){const x=d(p,m),P=d(m,g),B=d(g,p);l.push([p,x,B],[m,P,x],[g,B,P],[x,P,B])}t=l}const s=new Float32Array(n.length*3);for(let a=0;a<n.length;a++)s[a*3]=n[a][0]*e,s[a*3+1]=n[a][1]*e,s[a*3+2]=n[a][2]*e;const o=new Uint32Array(t.length*3);return t.forEach((a,c)=>{o[c*3]=a[0],o[c*3+1]=a[1],o[c*3+2]=a[2]}),{positions:s,normals:Y(s,o),indices:o}}function se(r){const e=Math.hypot(r[0],r[1],r[2]);return[r[0]/e,r[1]/e,r[2]/e]}function ie(r=5,e=1,i=0){const n=de(r,e),t=n.positions;for(let s=0;s<t.length;s+=3){const o=t[s],a=t[s+1],c=t[s+2],l=Math.hypot(o,a,c)||1,d=o/l,p=a/l,m=c/l,g=1+.35*T(d*2.5+i,p*2.5+i*3,m*2.5-i);t[s]=d*e*g,t[s+1]=p*e*g*.85,t[s+2]=m*e*g}return n.normals=Y(t,n.indices),n}const Ce=128;function Me(r){const e=r.length/3,i=new Map,n=(s,o)=>(s<o?s*2654435761+o:o*2654435761+s)>>>0;for(let s=0;s<e;s++){const o=r[s*3],a=r[s*3+1],c=r[s*3+2];for(const[l,d]of[[o,a],[a,c],[c,o]]){const p=n(l,d);let m=i.get(p);m||i.set(p,m=[]),m.push(s)}}const t=Array.from({length:e},()=>[]);for(const s of i.values())for(let o=0;o<s.length;o++)for(let a=o+1;a<s.length;a++)t[s[o]].push(s[a]),t[s[a]].push(s[o]);return t}function oe(r,e=Ce){const i=r.length/3,n=Me(r),t=new Uint8Array(i),s=[];for(let o=0;o<i;o++){if(t[o])continue;const a=[],c=[o];for(t[o]=1;c.length&&a.length<e;){const l=c.shift();a.push(l);for(const d of n[l])!t[d]&&a.length+c.length<e&&(t[d]=1,c.push(d))}s.push(a)}return s}function ae(r,e){const i=new Map,n=[],t=[],s=[];for(const o of e)for(let a=0;a<3;a++){const c=r.indices[o*3+a];let l=i.get(c);l===void 0&&(l=n.length/3,i.set(c,l),n.push(r.positions[c*3],r.positions[c*3+1],r.positions[c*3+2]),t.push(r.normals[c*3],r.normals[c*3+1],r.normals[c*3+2])),s.push(l)}return{positions:new Float32Array(n),normals:new Float32Array(t),indices:new Uint32Array(s)}}function J(r){const e=r.positions;let i=1/0,n=1/0,t=1/0,s=-1/0,o=-1/0,a=-1/0;for(let u=0;u<e.length;u+=3)i=Math.min(i,e[u]),s=Math.max(s,e[u]),n=Math.min(n,e[u+1]),o=Math.max(o,e[u+1]),t=Math.min(t,e[u+2]),a=Math.max(a,e[u+2]);const c=[(i+s)/2,(n+o)/2,(t+a)/2];let l=0;for(let u=0;u<e.length;u+=3)l=Math.max(l,Math.hypot(e[u]-c[0],e[u+1]-c[1],e[u+2]-c[2]));let d=0,p=0,m=0;const g=[];for(let u=0;u<r.indices.length/3;u++){const f=r.indices[u*3]*3,C=r.indices[u*3+1]*3,M=r.indices[u*3+2]*3,A=e[C]-e[f],G=e[C+1]-e[f+1],h=e[C+2]-e[f+2],v=e[M]-e[f],z=e[M+1]-e[f+1],y=e[M+2]-e[f+2];let b=G*y-h*z,I=h*v-A*y,w=A*z-G*v;const E=Math.hypot(b,I,w)||1;b/=E,I/=E,w/=E,g.push(b,I,w),d+=b,p+=I,m+=w}const x=Math.hypot(d,p,m)||1,P=[d/x,p/x,m/x];let B=1;for(let u=0;u<g.length;u+=3){const f=g[u]*P[0]+g[u+1]*P[1]+g[u+2]*P[2];B=Math.min(B,f)}return{center:c,radius:l,coneAxis:P,coneCos:B}}function Ae(r,e,i,n){const t=new Float64Array(10);return t[0]=r*r,t[1]=r*e,t[2]=r*i,t[3]=r*n,t[4]=e*e,t[5]=e*i,t[6]=e*n,t[7]=i*i,t[8]=i*n,t[9]=n*n,t}function F(r,e){for(let i=0;i<10;i++)r[i]+=e[i]}function Ge(r,e,i,n){return r[0]*e*e+2*r[1]*e*i+2*r[2]*e*n+2*r[3]*e+r[4]*i*i+2*r[5]*i*n+2*r[6]*i+r[7]*n*n+2*r[8]*n+r[9]}class Ie{a=[];get size(){return this.a.length}push(e){const i=this.a;i.push(e);let n=i.length-1;for(;n>0;){const t=n-1>>1;if(i[t].cost<=i[n].cost)break;[i[t],i[n]]=[i[n],i[t]],n=t}}pop(){const e=this.a;if(!e.length)return;const i=e[0],n=e.pop();if(e.length){e[0]=n;let t=0;for(;;){const s=2*t+1,o=s+1;let a=t;if(s<e.length&&e[s].cost<e[a].cost&&(a=s),o<e.length&&e[o].cost<e[a].cost&&(a=o),a===t)break;[e[a],e[t]]=[e[t],e[a]],t=a}}return i}}function Ee(r,e,i){const n=r.positions.length/3,t=Float64Array.from(r.positions),s=Array.from(r.indices),o=new Uint8Array(n).fill(1),a=new Int32Array(n),c=new Uint8Array(n);for(const h of i)h<n&&(c[h]=1);const l=Array.from({length:n},()=>new Float64Array(10)),d=(h,v,z)=>{const y=t[h*3],b=t[h*3+1],I=t[h*3+2],w=t[v*3]-y,E=t[v*3+1]-b,L=t[v*3+2]-I,_=t[z*3]-y,ee=t[z*3+1]-b,te=t[z*3+2]-I;let k=E*te-L*ee,O=L*_-w*te,R=w*ee-E*_;const N=Math.hypot(k,O,R);if(N<1e-12)return;k/=N,O/=N,R/=N;const pe=-(k*y+O*b+R*I),H=Ae(k,O,R,pe);F(l[h],H),F(l[v],H),F(l[z],H)};for(let h=0;h<s.length;h+=3)d(s[h],s[h+1],s[h+2]);const p=Array.from({length:n},()=>new Set);for(let h=0;h<s.length;h+=3)p[s[h]].add(h),p[s[h+1]].add(h),p[s[h+2]].add(h);const m=new Ie,g=(h,v)=>{const z=Float64Array.from(l[h]);F(z,l[v]);const y=[];c[h]?y.push([t[h*3],t[h*3+1],t[h*3+2]]):c[v]?y.push([t[v*3],t[v*3+1],t[v*3+2]]):(y.push([t[h*3],t[h*3+1],t[h*3+2]]),y.push([t[v*3],t[v*3+1],t[v*3+2]]),y.push([(t[h*3]+t[v*3])/2,(t[h*3+1]+t[v*3+1])/2,(t[h*3+2]+t[v*3+2])/2]));let b=y[0],I=1/0;for(const w of y){const E=Ge(z,w[0],w[1],w[2]);E<I&&(I=E,b=w)}return{cost:Math.max(0,I),v0:h,v1:v,ver0:a[h],ver1:a[v],x:b[0],y:b[1],z:b[2]}},x=(h,v)=>{h!==v&&(c[h]&&c[v]||m.push(g(h,v)))},P=new Set;for(let h=0;h<s.length;h+=3)for(const[v,z]of[[s[h],s[h+1]],[s[h+1],s[h+2]],[s[h+2],s[h]]]){const y=v<z?v*n+z:z*n+v;P.has(y)||(P.add(y),x(v,z))}let B=s.length/3,u=0;for(;B>e&&m.size;){const h=m.pop(),{v0:v,v1:z}=h;if(!o[v]||!o[z]||h.ver0!==a[v]||h.ver1!==a[z]||c[v]&&c[z])continue;let y=v,b=z;c[b]&&!c[y]&&(y=z,b=v),c[y]||(t[y*3]=h.x,t[y*3+1]=h.y,t[y*3+2]=h.z),F(l[y],l[b]),u=Math.max(u,h.cost);for(const w of p[b]){s[w]===b&&(s[w]=y),s[w+1]===b&&(s[w+1]=y),s[w+2]===b&&(s[w+2]=y);const E=s[w],L=s[w+1],_=s[w+2];E===L||L===_||E===_?s[w]>=0&&(B--,s[w]=s[w+1]=s[w+2]=-1):p[y].add(w)}o[b]=0,a[y]++,a[b]++;const I=new Set;for(const w of p[y])if(!(s[w]<0))for(const E of[s[w],s[w+1],s[w+2]])E!==y&&o[E]&&I.add(E);for(const w of I)x(y,w)}const f=new Int32Array(n).fill(-1),C=[],M=[];for(let h=0;h<s.length;h+=3)if(!(s[h]<0))for(let v=0;v<3;v++){const z=s[h+v];f[z]<0&&(f[z]=C.length/3,C.push(t[z*3],t[z*3+1],t[z*3+2])),M.push(f[z])}const A=new Float32Array(C),G=new Uint32Array(M);return{mesh:{positions:A,normals:Y(A,G),indices:G},error:Math.sqrt(u)}}const Le=4,_e=.5;function Ue(r){const e=[],i=new Map,n=[],t=a=>Math.round(a*1e4);for(const a of r){const c=[];for(let l=0;l<a.positions.length/3;l++){const d=a.positions[l*3],p=a.positions[l*3+1],m=a.positions[l*3+2],g=`${t(d)},${t(p)},${t(m)}`;let x=i.get(g);x===void 0&&(x=e.length/3,i.set(g,x),e.push(d,p,m)),c.push(x)}for(let l=0;l<a.indices.length;l++)n.push(c[a.indices[l]])}const s=new Float32Array(e),o=new Uint32Array(n);return{positions:s,normals:Y(s,o),indices:o}}function We(r){const e=new Map,i=r.positions.length/3,n=(s,o)=>s<o?s*i+o:o*i+s;for(let s=0;s<r.indices.length;s+=3){const o=r.indices[s],a=r.indices[s+1],c=r.indices[s+2];for(const[l,d]of[[o,a],[a,c],[c,o]]){const p=n(l,d);e.set(p,(e.get(p)??0)+1)}}const t=new Set;for(let s=0;s<r.indices.length;s+=3){const o=r.indices[s],a=r.indices[s+1],c=r.indices[s+2];for(const[l,d]of[[o,a],[a,c],[c,o]])e.get(n(l,d))===1&&(t.add(l),t.add(d))}return t}function Se(r){const e=r.length,i=new Uint8Array(e),n=[];for(let t=0;t<e;t++){if(i[t])continue;const s=[t];for(i[t]=1;s.length<Le;){let o=-1,a=1/0;const c=r[s[0]];for(let l=0;l<e;l++){if(i[l])continue;const d=r[l],p=(c[0]-d[0])**2+(c[1]-d[1])**2+(c[2]-d[2])**2;p<a&&(a=p,o=l)}if(o<0)break;i[o]=1,s.push(o)}n.push(s)}return n}function he(r){const e=J(r);return[e.center[0],e.center[1],e.center[2],e.radius]}function Te(r){return he({positions:r.positions,indices:r.indices})}function q(r){const e=[],i=[],n=[];let t=0;const s=(f,C,M,A)=>{const G=J(f),h=e.length/6,v=f.positions.length/3;for(let b=0;b<v;b++)e.push(f.positions[b*3],f.positions[b*3+1],f.positions[b*3+2],f.normals[b*3],f.normals[b*3+1],f.normals[b*3+2]);const z=i.length/3,y=f.indices.length/3;for(let b=0;b<f.indices.length;b++)i.push(f.indices[b]);return t+=y,n.push({vertexOffset:h,vertexCount:v,triOffset:z,triCount:y,center:G.center,radius:G.radius,coneAxis:G.coneAxis,coneCos:G.coneCos,lodLevel:C,clusterError:M,clusterBounds:A,parentError:1/0,parentBounds:A}),n.length-1};let o=oe(r.indices).map(f=>ae(r,f)),a=o.map(f=>s(f,0,0,he(f))),c=0;for(;o.length>1&&c<24;){c++;const f=o.map(G=>J(G).center),C=Se(f),M=[],A=[];for(const G of C){const h=Ue(G.map(L=>o[L]));if($(h)===0)continue;const v=We(h),z=Math.max(1,Math.floor($(h)*_e)),{mesh:y,error:b}=Ee(h,z,v),I=Te(h);let w=b;for(const L of G)w=Math.max(w,n[a[L]].clusterError);for(const L of G)n[a[L]].parentError=w,n[a[L]].parentBounds=I;if($(y)===0)continue;const E=oe(y.indices);for(const L of E){const _=ae(y,L);M.push(_),A.push(s(_,c,w,I))}}if(M.length>=o.length){o=M,a=A;break}o=M,a=A}const l=new Float32Array(e);let d=1/0,p=1/0,m=1/0,g=-1/0,x=-1/0,P=-1/0;for(let f=0;f<l.length;f+=6)d=Math.min(d,l[f]),g=Math.max(g,l[f]),p=Math.min(p,l[f+1]),x=Math.max(x,l[f+1]),m=Math.min(m,l[f+2]),P=Math.max(P,l[f+2]);const B=[(d+g)/2,(p+x)/2,(m+P)/2],u=Math.hypot(g-B[0],x-B[1],P-B[2]);return{vertices:l,triangles:new Uint32Array(i),clusters:n,center:B,radius:u,lodLevels:c+1,totalTrisAllLods:t}}const ce=24,le=8;function Fe(r){let e=0,i=0,n=0;for(const g of r)e+=g.vertices.length,i+=g.triangles.length,n+=g.clusters.length;const t=new Float32Array(e),s=new Uint32Array(i),o=new ArrayBuffer(n*ce*4),a=new Float32Array(o),c=new Uint32Array(o),l=[];let d=0,p=0,m=0;for(const g of r){l.push({mesh:g,clusterOffset:m});const x=d/6,P=p/3;for(let B=0;B<g.clusters.length;B++){const u=g.clusters[B],f=(m+B)*ce;c[f+0]=u.vertexOffset+x,c[f+1]=u.triOffset+P,c[f+2]=u.triCount,c[f+3]=u.lodLevel,a[f+4]=u.center[0],a[f+5]=u.center[1],a[f+6]=u.center[2],a[f+7]=u.radius,a[f+8]=u.coneAxis[0],a[f+9]=u.coneAxis[1],a[f+10]=u.coneAxis[2],a[f+11]=u.coneCos,a[f+12]=u.clusterBounds[0],a[f+13]=u.clusterBounds[1],a[f+14]=u.clusterBounds[2],a[f+15]=u.clusterBounds[3],a[f+16]=u.parentBounds[0],a[f+17]=u.parentBounds[1],a[f+18]=u.parentBounds[2],a[f+19]=u.parentBounds[3],a[f+20]=u.clusterError,a[f+21]=isFinite(u.parentError)?u.parentError:1e30,c[f+22]=u.vertexCount,a[f+23]=0}t.set(g.vertices,d),s.set(g.triangles,p),d+=g.vertices.length,p+=g.triangles.length,m+=g.clusters.length}return{vertices:t,triangles:s,clusters:o,assets:l,clusterCount:n}}function De(r,e){const i=Fe(r),n=new ArrayBuffer(e.length*le*4),t=new Float32Array(n),s=new Uint32Array(n);let o=0,a=0,c=0;return e.forEach((l,d)=>{const p=i.assets[l.assetId],m=p.mesh.clusters.length,g=d*le;t[g+0]=l.x,t[g+1]=l.y,t[g+2]=l.z,t[g+3]=l.scale,s[g+4]=p.clusterOffset,s[g+5]=m,t[g+6]=l.yaw,t[g+7]=p.mesh.radius*l.scale,o+=m,a+=p.mesh.totalTrisAllLods;let x=0;for(const P of p.mesh.clusters)P.lodLevel===0&&(x+=P.triCount);c+=x}),{vertices:i.vertices,triangles:i.triangles,clusters:i.clusters,clusterCount:i.clusterCount,instances:n,instanceCount:e.length,totalClusterInstances:o,totalTrianglesInScene:a,maxLodTrianglesInScene:c}}function ke(r,e,i){const n=[],t=(e-1)/2;for(let s=0;s<e;s++)for(let o=0;o<e;o++){const a=(o-t)*i,c=(s-t)*i,l=T(a*.1,11,c*.1)*i*.35,d=T(a*.1,27,c*.1)*i*.35,p=T(a*.02,3,c*.02)*8,m=1.2+(T(a*.05,99,c*.05)*.5+.5)*2.5,g=T(a*.3,7,c*.3)*Math.PI*2,x=(o*928371+s*12345)%r;n.push({x:a+l,y:p,z:c+d,scale:m,yaw:g,assetId:x})}return n}function ue(r,e,i,n){const t=r.createBuffer({label:n,size:Math.max(4,j(e.byteLength)),usage:i,mappedAtCreation:!0}),s=e.constructor;return new s(t.getMappedRange()).set(e),t.unmap(),t}function W(r,e,i,n){return r.createBuffer({label:n,size:j(Math.max(4,e)),usage:i})}const j=r=>r+3&-4;async function Oe(r,e,i){const n=r.createBuffer({size:j(i),usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}),t=r.createCommandEncoder();t.copyBufferToBuffer(e,0,n,0,j(i)),r.queue.submit([t.finish()]),await n.mapAsync(GPUMapMode.READ);const s=n.getMappedRange().slice(0);return n.unmap(),n.destroy(),s}const Re=`// === 公共前导:结构体与辅助函数,会被拼接到各 pass 着色器前 ===

struct Frame {
  viewProj  : mat4x4<f32>,
  cameraPos : vec4<f32>,               // xyz + pad
  planes    : array<vec4<f32>, 6>,     // 视锥 6 平面(世界空间,已归一化)
  screen    : vec4<f32>,               // width, height, lodThresholdPx, projScale
  params    : vec4<u32>,               // instanceCount, viewMode, flags, pad
  hzbInfo   : vec4<f32>,               // hzbW, hzbH, mipCount, enableOcclusion
};

// flags 位:bit0 = 冻结剔除, bit1 = 法线锥剔除, bit2 = 关闭 Nanite(暴力基线)
const FLAG_FREEZE : u32 = 1u;
const FLAG_CONECULL : u32 = 2u;
const FLAG_NANITE_OFF : u32 = 4u;

struct Cluster {
  a            : vec4<u32>,   // vertexOffset, triOffset, triCount, lodLevel
  centerRadius : vec4<f32>,   // 局部包围球
  cone         : vec4<f32>,   // 法线锥轴 xyz + cos(半角)
  clusterBounds: vec4<f32>,   // LOD 自身 bounds(局部)
  parentBounds : vec4<f32>,   // LOD 父层 bounds(局部)
  errs         : vec4<f32>,   // clusterError, parentError, bitcast(vertexCount), pad
};

struct Instance {
  xform : vec4<f32>,  // px,py,pz,uniformScale
  misc  : vec4<u32>,  // clusterOffset, clusterCount, bitcast(yaw), pad
};

struct VisibleCluster { instanceIdx : u32, clusterIdx : u32 };

// 注:顶点访问辅助 vtxPos/vtxNrm 定义在 raster.wgsl / shade.wgsl 内,
// 直接引用各自模块的 \`verts\` 绑定(WGSL 默认不允许 storage 地址空间的指针函数参数)。

fn rotY(p: vec3<f32>, yaw: f32) -> vec3<f32> {
  let c = cos(yaw); let s = sin(yaw);
  return vec3<f32>(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}

fn instWorldPos(inst: Instance, p: vec3<f32>) -> vec3<f32> {
  let yaw = bitcast<f32>(inst.misc.z);
  return rotY(p, yaw) * inst.xform.w + inst.xform.xyz;
}
fn instWorldDir(inst: Instance, d: vec3<f32>) -> vec3<f32> {
  let yaw = bitcast<f32>(inst.misc.z);
  return rotY(d, yaw);
}

// 视锥剔除:世界空间包围球是否在视锥内。
fn sphereInFrustum(fr: Frame, c: vec3<f32>, r: f32) -> bool {
  for (var i = 0u; i < 6u; i = i + 1u) {
    let pl = fr.planes[i];
    if (dot(pl.xyz, c) + pl.w < -r) { return false; }
  }
  return true;
}

// 把世界空间几何误差投影为屏幕像素:errPx = errWorld * projScale / dist。
// screen = (width, height, lodThresholdPx, projScale);projScale = height/(2*tan(fovy/2))。
fn projectError(fr: Frame, worldCenter: vec3<f32>, worldRadius: f32, worldError: f32) -> f32 {
  let d = max(0.001, distance(fr.cameraPos.xyz, worldCenter) - worldRadius);
  return worldError * fr.screen.w / d;
}
`,Ne=`// GPU 驱动剔除 + LOD 选择。每个 workgroup 处理一个实例:
//   1) 实例级视锥 + HZB 遮挡剔除(整体早退)
//   2) 遍历该实例的簇,按 DAG 误差选出"切面",再做视锥/法线锥/遮挡剔除
//   3) 通过者原子写入可见簇列表
// (common.wgsl 已拼接在前)

struct Counter {
  visible    : atomic<u32>,
  rasterTris : atomic<u32>,
  pad0 : u32, pad1 : u32,
};

@group(0) @binding(0) var<uniform> frame : Frame;
@group(0) @binding(1) var<storage, read>       clusters  : array<Cluster>;
@group(0) @binding(2) var<storage, read>       instances : array<Instance>;
@group(0) @binding(3) var<storage, read_write> visibleOut: array<VisibleCluster>;
@group(0) @binding(4) var<storage, read_write> counter   : Counter;
@group(0) @binding(5) var hzb : texture_2d<f32>;

// HZB 遮挡:世界包围球是否完全被更近的深度遮挡。
fn occluded(worldCenter: vec3<f32>, worldRadius: f32) -> bool {
  if (frame.hzbInfo.w < 0.5) { return false; }
  let dist = length(frame.cameraPos.xyz - worldCenter);
  if (dist < worldRadius) { return false; } // 相机在球内
  let clip = frame.viewProj * vec4<f32>(worldCenter, 1.0);
  if (clip.w <= 0.0) { return false; }
  let ndc = clip.xyz / clip.w;
  let W = frame.screen.x; let H = frame.screen.y;
  let pr = worldRadius * frame.screen.w / max(0.001, dist);
  let cx = (ndc.x * 0.5 + 0.5) * W;
  let cy = (1.0 - (ndc.y * 0.5 + 0.5)) * H;
  var minx = cx - pr; var maxx = cx + pr;
  var miny = cy - pr; var maxy = cy + pr;
  minx = clamp(minx, 0.0, W - 1.0); maxx = clamp(maxx, 0.0, W - 1.0);
  miny = clamp(miny, 0.0, H - 1.0); maxy = clamp(maxy, 0.0, H - 1.0);

  // 最近点 NDC 深度
  let nearest = worldCenter + normalize(frame.cameraPos.xyz - worldCenter) * worldRadius;
  let nclip = frame.viewProj * vec4<f32>(nearest, 1.0);
  if (nclip.w <= 0.0) { return false; }
  let sphereMinDepth = nclip.z / nclip.w;

  let extent = max(maxx - minx, maxy - miny);
  let mip = clamp(ceil(log2(max(1.0, extent))), 0.0, frame.hzbInfo.z - 1.0);
  let mi = i32(mip);
  let sc = exp2(mip);
  let mw = max(1, i32(frame.hzbInfo.x / sc));
  let mh = max(1, i32(frame.hzbInfo.y / sc));
  let x0 = clamp(i32(floor(minx / sc)), 0, mw - 1);
  let y0 = clamp(i32(floor(miny / sc)), 0, mh - 1);
  let x1 = clamp(i32(floor(maxx / sc)), 0, mw - 1);
  let y1 = clamp(i32(floor(maxy / sc)), 0, mh - 1);
  var maxD = 0.0;
  for (var yy = y0; yy <= y1; yy = yy + 1) {
    for (var xx = x0; xx <= x1; xx = xx + 1) {
      maxD = max(maxD, textureLoad(hzb, vec2<i32>(xx, yy), mi).r);
    }
  }
  return sphereMinDepth > maxD;
}

fn emit(instIdx: u32, clIdx: u32, triCount: u32) {
  let slot = atomicAdd(&counter.visible, 1u);
  visibleOut[slot] = VisibleCluster(instIdx, clIdx);
  atomicAdd(&counter.rasterTris, triCount);
}

fn processCluster(instance: Instance, cl: Cluster, instIdx: u32, clIdx: u32) {
  // 暴力基线:关闭 Nanite → 只画最精细的 LOD0,且不做逐簇 LOD/剔除。
  // (实例级视锥+遮挡剔除仍在 cs_cull 里生效,避免整场景软件光栅化卡死)
  if ((frame.params.z & FLAG_NANITE_OFF) != 0u) {
    if (cl.a.w == 0u) { emit(instIdx, clIdx, cl.a.z); }
    return;
  }

  let scale = instance.xform.w;

  // DAG 误差投影(用各自 bounds)
  let cbW = instWorldPos(instance, cl.clusterBounds.xyz);
  let cbR = cl.clusterBounds.w * scale;
  let pbW = instWorldPos(instance, cl.parentBounds.xyz);
  let pbR = cl.parentBounds.w * scale;
  let clusterErrPx = projectError(frame, cbW, cbR, cl.errs.x * scale);
  let parentErrPx  = projectError(frame, pbW, pbR, cl.errs.y * scale);
  let thr = frame.screen.z;
  // DAG 切面:父层太粗(需要更细) 且 本层已足够细
  if (!((parentErrPx > thr) && (clusterErrPx <= thr))) { return; }

  // 整簇包围球用于视锥/遮挡/法线锥
  let cW = instWorldPos(instance, cl.centerRadius.xyz);
  let cR = cl.centerRadius.w * scale;
  if (!sphereInFrustum(frame, cW, cR)) { return; }

  if ((frame.params.z & FLAG_CONECULL) != 0u && cl.cone.w > -0.9) {
    let axisW = normalize(instWorldDir(instance, cl.cone.xyz));
    let dirFromCam = normalize(cW - frame.cameraPos.xyz);
    let sinHalf = sqrt(max(0.0, 1.0 - cl.cone.w * cl.cone.w));
    if (dot(axisW, dirFromCam) - sinHalf > 0.0) { return; } // 整簇背面
  }

  if (occluded(cW, cR)) { return; }

  emit(instIdx, clIdx, cl.a.z);
}

var<workgroup> instVisible : u32;

@compute @workgroup_size(64)
fn cs_cull(@builtin(workgroup_id) wg : vec3<u32>, @builtin(local_invocation_id) lid : vec3<u32>) {
  let inst = wg.x + wg.y * 65535u;
  if (inst >= frame.params.x) { return; }
  let instance = instances[inst];

  if (lid.x == 0u) {
    let ic = instance.xform.xyz;               // 资产中心≈原点,世界中心≈实例位置
    let ir = bitcast<f32>(instance.misc.w);    // 已含 scale 的世界半径
    var vis = 1u;
    if (!sphereInFrustum(frame, ic, ir)) { vis = 0u; }
    else if (occluded(ic, ir)) { vis = 0u; }
    instVisible = vis;
  }
  workgroupBarrier();
  if (instVisible == 0u) { return; }

  let clusterOffset = instance.misc.x;
  let clusterCount  = instance.misc.y;
  for (var c = lid.x; c < clusterCount; c = c + 64u) {
    let clIdx = clusterOffset + c;
    processCluster(instance, clusters[clIdx], inst, clIdx);
  }
}
`,je=`// 软件光栅化 → Visibility Buffer(两遍法)。
//   Pass A(cs_depth):  atomicMin 写 32 位深度(完整精度)。
//   Pass B(cs_payload):深度相等处写 payload = vci*128 + localTri(非原子,冲突概率极低)。
// 规避 WebGPU 缺少 64 位原子的限制,同时保留完整深度精度与完整 payload 位宽。
// (common.wgsl 已拼接在前)

@group(0) @binding(0) var<uniform> frame : Frame;
@group(0) @binding(1) var<storage, read> clusters  : array<Cluster>;
@group(0) @binding(2) var<storage, read> instances : array<Instance>;
@group(0) @binding(3) var<storage, read> verts     : array<f32>;
@group(0) @binding(4) var<storage, read> tris      : array<u32>;
@group(0) @binding(5) var<storage, read> visibleIn : array<VisibleCluster>;
@group(0) @binding(6) var<storage, read_write> depthBuf   : array<atomic<u32>>;
@group(0) @binding(7) var<storage, read_write> payloadBuf : array<u32>;
@group(0) @binding(8) var<storage, read> visCount : array<u32>; // [0]=visible

fn vtxPos(vi: u32) -> vec3<f32> {
  let o = vi * 6u;
  return vec3<f32>(verts[o], verts[o + 1u], verts[o + 2u]);
}

fn edge(a: vec2<f32>, b: vec2<f32>, c: vec2<f32>) -> f32 {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

fn rasterTri(vci: u32, localTri: u32, writePayload: bool) {
  let vc = visibleIn[vci];
  let inst = instances[vc.instanceIdx];
  let cl = clusters[vc.clusterIdx];
  if (localTri >= cl.a.z) { return; }

  let triBase = (cl.a.y + localTri) * 3u;
  let vBase = cl.a.x;
  let i0 = tris[triBase] + vBase;
  let i1 = tris[triBase + 1u] + vBase;
  let i2 = tris[triBase + 2u] + vBase;

  let c0 = frame.viewProj * vec4<f32>(instWorldPos(inst, vtxPos(i0)), 1.0);
  let c1 = frame.viewProj * vec4<f32>(instWorldPos(inst, vtxPos(i1)), 1.0);
  let c2 = frame.viewProj * vec4<f32>(instWorldPos(inst, vtxPos(i2)), 1.0);
  if (c0.w <= 0.0 || c1.w <= 0.0 || c2.w <= 0.0) { return; } // 简化:近裁剪外丢弃

  let W = frame.screen.x; let H = frame.screen.y;
  let n0 = c0.xyz / c0.w; let n1 = c1.xyz / c1.w; let n2 = c2.xyz / c2.w;
  let s0 = vec2<f32>((n0.x * 0.5 + 0.5) * W, (1.0 - (n0.y * 0.5 + 0.5)) * H);
  let s1 = vec2<f32>((n1.x * 0.5 + 0.5) * W, (1.0 - (n1.y * 0.5 + 0.5)) * H);
  let s2 = vec2<f32>((n2.x * 0.5 + 0.5) * W, (1.0 - (n2.y * 0.5 + 0.5)) * H);

  let area = edge(s0, s1, s2);
  if (abs(area) < 1e-7) { return; }
  let inv = 1.0 / area;

  var minX = i32(floor(min(s0.x, min(s1.x, s2.x))));
  var maxX = i32(ceil(max(s0.x, max(s1.x, s2.x))));
  var minY = i32(floor(min(s0.y, min(s1.y, s2.y))));
  var maxY = i32(ceil(max(s0.y, max(s1.y, s2.y))));
  minX = max(minX, 0); minY = max(minY, 0);
  maxX = min(maxX, i32(W) - 1); maxY = min(maxY, i32(H) - 1);
  if (minX > maxX || minY > maxY) { return; }

  let iW = i32(W);
  let payloadId = vci * 128u + localTri;

  for (var py = minY; py <= maxY; py = py + 1) {
    for (var px = minX; px <= maxX; px = px + 1) {
      let s = vec2<f32>(f32(px) + 0.5, f32(py) + 0.5);
      var w0 = edge(s1, s2, s) * inv;
      var w1 = edge(s2, s0, s) * inv;
      var w2 = edge(s0, s1, s) * inv;
      if (w0 < 0.0 || w1 < 0.0 || w2 < 0.0) { continue; }
      var d = w0 * n0.z + w1 * n1.z + w2 * n2.z;
      d = clamp(d, 0.0, 1.0);
      let du = bitcast<u32>(d);
      let pix = u32(py * iW + px);
      if (!writePayload) {
        atomicMin(&depthBuf[pix], du);
      } else {
        if (du == atomicLoad(&depthBuf[pix])) {
          payloadBuf[pix] = payloadId;
        }
      }
    }
  }
}

@compute @workgroup_size(128)
fn cs_depth(@builtin(workgroup_id) wg : vec3<u32>, @builtin(local_invocation_id) lid : vec3<u32>) {
  let vci = wg.x + wg.y * 65535u;
  if (vci >= visCount[0]) { return; }
  rasterTri(vci, lid.x, false);
}

@compute @workgroup_size(128)
fn cs_payload(@builtin(workgroup_id) wg : vec3<u32>, @builtin(local_invocation_id) lid : vec3<u32>) {
  let vci = wg.x + wg.y * 65535u;
  if (vci >= visCount[0]) { return; }
  rasterTri(vci, lid.x, true);
}
`,Ye=`// 材质/着色 pass:解算 Visibility Buffer。
// 每像素读 payload → 反查(实例,簇,三角)→ 重算屏幕重心 → 插值法线 → 着色/调试。
// (common.wgsl 已拼接在前)

@group(0) @binding(0) var<uniform> frame : Frame;
@group(0) @binding(1) var<storage, read> clusters  : array<Cluster>;
@group(0) @binding(2) var<storage, read> instances : array<Instance>;
@group(0) @binding(3) var<storage, read> verts     : array<f32>;
@group(0) @binding(4) var<storage, read> tris      : array<u32>;
@group(0) @binding(5) var<storage, read> visibleIn : array<VisibleCluster>;
@group(0) @binding(6) var<storage, read> depthBuf   : array<u32>;
@group(0) @binding(7) var<storage, read> payloadBuf : array<u32>;

@vertex
fn vs(@builtin(vertex_index) vi : u32) -> @builtin(position) vec4<f32> {
  var p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  return vec4<f32>(p[vi], 0.0, 1.0);
}

fn vtxPos(vi: u32) -> vec3<f32> {
  let o = vi * 6u;
  return vec3<f32>(verts[o], verts[o + 1u], verts[o + 2u]);
}
fn vtxNrm(vi: u32) -> vec3<f32> {
  let o = vi * 6u;
  return vec3<f32>(verts[o + 3u], verts[o + 4u], verts[o + 5u]);
}

fn edge(a: vec2<f32>, b: vec2<f32>, c: vec2<f32>) -> f32 {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

fn hashColor(i: u32) -> vec3<f32> {
  var h = i * 2654435761u;
  h = h ^ (h >> 15u); h = h * 2246822519u; h = h ^ (h >> 13u);
  let r = f32((h) & 255u) / 255.0;
  let g = f32((h >> 8u) & 255u) / 255.0;
  let b = f32((h >> 16u) & 255u) / 255.0;
  return vec3<f32>(0.25 + 0.75 * r, 0.25 + 0.75 * g, 0.25 + 0.75 * b);
}

fn heat(t: f32) -> vec3<f32> {
  let x = clamp(t, 0.0, 1.0);
  return clamp(vec3<f32>(x * 3.0 - 0.5, 1.0 - abs(x - 0.5) * 2.0, 1.5 - x * 3.0), vec3<f32>(0.0), vec3<f32>(1.0));
}

fn sky(fragY: f32) -> vec3<f32> {
  let t = clamp(fragY / frame.screen.y, 0.0, 1.0);
  return mix(vec3<f32>(0.55, 0.68, 0.92), vec3<f32>(0.08, 0.10, 0.18), t);
}

@fragment
fn fs(@builtin(position) fc : vec4<f32>) -> @location(0) vec4<f32> {
  let W = i32(frame.screen.x);
  let px = i32(fc.x);
  let py = i32(fc.y);
  let pix = u32(py * W + px);
  let payload = payloadBuf[pix];
  let viewMode = frame.params.y;

  if (payload == 0xffffffffu) {
    return vec4<f32>(sky(fc.y), 1.0);
  }

  let vci = payload / 128u;
  let localTri = payload % 128u;
  let vc = visibleIn[vci];
  let inst = instances[vc.instanceIdx];
  let cl = clusters[vc.clusterIdx];

  let triBase = (cl.a.y + localTri) * 3u;
  let vBase = cl.a.x;
  let i0 = tris[triBase] + vBase;
  let i1 = tris[triBase + 1u] + vBase;
  let i2 = tris[triBase + 2u] + vBase;

  let wp0 = instWorldPos(inst, vtxPos(i0));
  let wp1 = instWorldPos(inst, vtxPos(i1));
  let wp2 = instWorldPos(inst, vtxPos(i2));
  let wn0 = instWorldDir(inst, vtxNrm(i0));
  let wn1 = instWorldDir(inst, vtxNrm(i1));
  let wn2 = instWorldDir(inst, vtxNrm(i2));

  let c0 = frame.viewProj * vec4<f32>(wp0, 1.0);
  let c1 = frame.viewProj * vec4<f32>(wp1, 1.0);
  let c2 = frame.viewProj * vec4<f32>(wp2, 1.0);
  let Wd = frame.screen.x; let Hd = frame.screen.y;
  let s0 = vec2<f32>((c0.x / c0.w * 0.5 + 0.5) * Wd, (1.0 - (c0.y / c0.w * 0.5 + 0.5)) * Hd);
  let s1 = vec2<f32>((c1.x / c1.w * 0.5 + 0.5) * Wd, (1.0 - (c1.y / c1.w * 0.5 + 0.5)) * Hd);
  let s2 = vec2<f32>((c2.x / c2.w * 0.5 + 0.5) * Wd, (1.0 - (c2.y / c2.w * 0.5 + 0.5)) * Hd);
  let area = edge(s0, s1, s2);
  let inv = select(1.0 / area, 0.0, abs(area) < 1e-7);
  let s = vec2<f32>(fc.x, fc.y);
  let b0 = edge(s1, s2, s) * inv;
  let b1 = edge(s2, s0, s) * inv;
  let b2 = edge(s0, s1, s) * inv;

  let N = normalize(b0 * wn0 + b1 * wn1 + b2 * wn2);

  // 调试视图
  if (viewMode == 1u) { return vec4<f32>(hashColor(vc.clusterIdx), 1.0); }
  if (viewMode == 2u) {
    let lod = cl.a.w;
    var cols = array<vec3<f32>, 8>(
      vec3<f32>(0.15, 0.9, 0.3), vec3<f32>(0.3, 0.8, 0.9), vec3<f32>(0.2, 0.4, 1.0),
      vec3<f32>(0.7, 0.3, 1.0), vec3<f32>(1.0, 0.3, 0.7), vec3<f32>(1.0, 0.5, 0.2),
      vec3<f32>(1.0, 0.85, 0.2), vec3<f32>(0.9, 0.9, 0.9));
    return vec4<f32>(cols[min(lod, 7u)], 1.0);
  }
  if (viewMode == 3u) {
    let triArea = abs(area) * 0.5; // 屏幕像素面积
    let h = 1.0 - clamp(triArea / 64.0, 0.0, 1.0); // 越小越热(接近像素级)
    return vec4<f32>(heat(h), 1.0);
  }
  if (viewMode == 4u) { return vec4<f32>(N * 0.5 + 0.5, 1.0); }
  if (viewMode == 5u) {
    let d = bitcast<f32>(depthBuf[pix]);
    let lin = pow(d, 40.0); // 拉伸近处对比
    return vec4<f32>(vec3<f32>(1.0 - lin), 1.0);
  }

  // 默认着色:方向光 + 半球环境
  let L = normalize(vec3<f32>(0.5, 0.8, 0.35));
  let ndl = max(dot(N, L), 0.0);
  let hemi = 0.35 + 0.35 * (N.y * 0.5 + 0.5);
  let albedo = vec3<f32>(0.62, 0.64, 0.70);
  let color = albedo * (hemi + ndl * 0.9);
  return vec4<f32>(pow(color, vec3<f32>(0.4545)), 1.0);
}
`,He=`// HZB(Hierarchical-Z Buffer)构建:mip0 从深度缓冲拷贝,逐级 max 降采样。
// 供下一帧遮挡剔除采样(存储每区域最远深度)。
// (common.wgsl 已拼接在前)

// --- mip0:从 32 位深度缓冲还原 f32 写入 hzb mip0 ---
@group(0) @binding(0) var<uniform> frame : Frame;
@group(0) @binding(1) var<storage, read> depthBuf : array<u32>;
@group(0) @binding(2) var dst0 : texture_storage_2d<r32float, write>;

@compute @workgroup_size(8, 8)
fn cs_copy(@builtin(global_invocation_id) gid : vec3<u32>) {
  let dims = textureDimensions(dst0);
  if (gid.x >= dims.x || gid.y >= dims.y) { return; }
  let W = i32(frame.screen.x);
  let d = bitcast<f32>(depthBuf[i32(gid.y) * W + i32(gid.x)]);
  textureStore(dst0, vec2<i32>(i32(gid.x), i32(gid.y)), vec4<f32>(d, 0.0, 0.0, 0.0));
}

// --- 降采样:dst = max(2x2 src)。binding 号与 copy 区分,避免同模块重复声明。---
@group(0) @binding(3) var src : texture_2d<f32>;
@group(0) @binding(4) var dst : texture_storage_2d<r32float, write>;

@compute @workgroup_size(8, 8)
fn cs_down(@builtin(global_invocation_id) gid : vec3<u32>) {
  let dims = textureDimensions(dst);
  if (gid.x >= dims.x || gid.y >= dims.y) { return; }
  let sc = vec2<i32>(i32(gid.x) * 2, i32(gid.y) * 2);
  let d0 = textureLoad(src, sc, 0).r;
  let d1 = textureLoad(src, sc + vec2<i32>(1, 0), 0).r;
  let d2 = textureLoad(src, sc + vec2<i32>(0, 1), 0).r;
  let d3 = textureLoad(src, sc + vec2<i32>(1, 1), 0).r;
  textureStore(dst, vec2<i32>(i32(gid.x), i32(gid.y)), vec4<f32>(max(max(d0, d1), max(d2, d3)), 0.0, 0.0, 0.0));
}
`,Ve=`// 工具 kernel:清空 visbuffer;从可见计数写光栅 indirect dispatch 参数。
// (common.wgsl 已拼接在前)

// --- 清空深度/payload ---
@group(0) @binding(0) var<uniform> frame : Frame;
@group(0) @binding(1) var<storage, read_write> depthBuf   : array<u32>;
@group(0) @binding(2) var<storage, read_write> payloadBuf : array<u32>;

@compute @workgroup_size(256)
fn cs_clear(@builtin(global_invocation_id) gid : vec3<u32>) {
  let n = u32(frame.screen.x) * u32(frame.screen.y);
  let i = gid.x;
  if (i >= n) { return; }
  depthBuf[i] = 0x3f800000u;   // bitcast(1.0) —— 最远
  payloadBuf[i] = 0xffffffffu; // 空
}

// --- 由可见簇数写 raster 的 indirect 参数(2D 展开以突破 65535 上限)---
@group(0) @binding(3) var<storage, read>       counter      : array<u32>; // [0]=visible
@group(0) @binding(4) var<storage, read_write> indirectArgs : array<u32>; // x,y,z

@compute @workgroup_size(1)
fn cs_finalize() {
  let v = counter[0];
  indirectArgs[0] = min(v, 65535u);
  indirectArgs[1] = max(1u, (v + 65534u) / 65535u);
  indirectArgs[2] = 1u;
}
`,S=4;class $e{constructor(e,i){this.scene=i,this.device=e.device;const n=this.device;this.frameBuf=W(n,this.frameData.byteLength,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST,"frame"),this.vertexBuf=ue(n,i.vertices,GPUBufferUsage.STORAGE,"verts"),this.triangleBuf=ue(n,i.triangles,GPUBufferUsage.STORAGE,"tris"),this.clusterBuf=n.createBuffer({label:"clusters",size:i.clusters.byteLength,usage:GPUBufferUsage.STORAGE,mappedAtCreation:!0}),new Uint8Array(this.clusterBuf.getMappedRange()).set(new Uint8Array(i.clusters)),this.clusterBuf.unmap(),this.instanceBuf=n.createBuffer({label:"instances",size:i.instances.byteLength,usage:GPUBufferUsage.STORAGE,mappedAtCreation:!0}),new Uint8Array(this.instanceBuf.getMappedRange()).set(new Uint8Array(i.instances)),this.instanceBuf.unmap(),this.visibleBuf=W(n,Math.max(1,i.totalClusterInstances)*2*S,GPUBufferUsage.STORAGE,"visible"),this.counterBuf=W(n,4*S,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC,"counter"),this.indirectBuf=W(n,3*S,GPUBufferUsage.STORAGE|GPUBufferUsage.INDIRECT|GPUBufferUsage.COPY_DST,"indirect");const t=(p,m)=>n.createShaderModule({label:p,code:Re+`
`+m}),s=t("cull",Ne),o=t("raster",je),a=t("shade",Ye),c=t("hzb",He),l=t("util",Ve),d=(p,m,g)=>n.createComputePipeline({label:g,layout:"auto",compute:{module:p,entryPoint:m}});this.cullPipe=d(s,"cs_cull","cull"),this.clearPipe=d(l,"cs_clear","clear"),this.finalizePipe=d(l,"cs_finalize","finalize"),this.rasterDepthPipe=d(o,"cs_depth","rasterDepth"),this.rasterPayloadPipe=d(o,"cs_payload","rasterPayload"),this.hzbCopyPipe=d(c,"cs_copy","hzbCopy"),this.hzbDownPipe=d(c,"cs_down","hzbDown"),this.shadePipe=n.createRenderPipeline({label:"shade",layout:"auto",vertex:{module:a,entryPoint:"vs"},fragment:{module:a,entryPoint:"fs",targets:[{format:e.format}]},primitive:{topology:"triangle-list"}}),this.finalizeBG=n.createBindGroup({layout:this.finalizePipe.getBindGroupLayout(0),entries:[{binding:3,resource:{buffer:this.counterBuf}},{binding:4,resource:{buffer:this.indirectBuf}}]})}device;frameBuf;frameData=new Float32Array(56);frameU32=new Uint32Array(this.frameData.buffer);vertexBuf;triangleBuf;clusterBuf;instanceBuf;visibleBuf;counterBuf;indirectBuf;width=0;height=0;depthBuf;payloadBuf;hzbTex;hzbMips=0;cullPipe;clearPipe;finalizePipe;rasterDepthPipe;rasterPayloadPipe;hzbCopyPipe;hzbDownPipe;shadePipe;cullBG;clearBG;finalizeBG;rasterDepthBG;rasterPayloadBG;shadeBG;hzbCopyBG;hzbDownBGs=[];frameIndex=0;lastStats={visibleClusters:0,rasterTriangles:0};statsBusy=!1;resize(e,i){if(e===this.width&&i===this.height)return;this.width=e,this.height=i;const n=this.device;this.depthBuf?.destroy(),this.payloadBuf?.destroy(),this.hzbTex?.destroy();const t=e*i;this.depthBuf=W(n,t*S,GPUBufferUsage.STORAGE,"depth"),this.payloadBuf=W(n,t*S,GPUBufferUsage.STORAGE,"payload"),this.hzbMips=Math.floor(Math.log2(Math.max(e,i)))+1,this.hzbTex=n.createTexture({label:"hzb",size:[e,i],mipLevelCount:this.hzbMips,format:"r32float",usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING});const s=this.hzbTex.createView(),o=c=>this.hzbTex.createView({baseMipLevel:c,mipLevelCount:1,dimension:"2d"});this.cullBG=n.createBindGroup({layout:this.cullPipe.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:this.frameBuf}},{binding:1,resource:{buffer:this.clusterBuf}},{binding:2,resource:{buffer:this.instanceBuf}},{binding:3,resource:{buffer:this.visibleBuf}},{binding:4,resource:{buffer:this.counterBuf}},{binding:5,resource:s}]}),this.clearBG=n.createBindGroup({layout:this.clearPipe.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:this.frameBuf}},{binding:1,resource:{buffer:this.depthBuf}},{binding:2,resource:{buffer:this.payloadBuf}}]});const a=()=>[{binding:0,resource:{buffer:this.frameBuf}},{binding:1,resource:{buffer:this.clusterBuf}},{binding:2,resource:{buffer:this.instanceBuf}},{binding:3,resource:{buffer:this.vertexBuf}},{binding:4,resource:{buffer:this.triangleBuf}},{binding:5,resource:{buffer:this.visibleBuf}},{binding:6,resource:{buffer:this.depthBuf}},{binding:7,resource:{buffer:this.payloadBuf}},{binding:8,resource:{buffer:this.counterBuf}}];this.rasterDepthBG=n.createBindGroup({layout:this.rasterDepthPipe.getBindGroupLayout(0),entries:a()}),this.rasterPayloadBG=n.createBindGroup({layout:this.rasterPayloadPipe.getBindGroupLayout(0),entries:a()}),this.shadeBG=n.createBindGroup({layout:this.shadePipe.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:this.frameBuf}},{binding:1,resource:{buffer:this.clusterBuf}},{binding:2,resource:{buffer:this.instanceBuf}},{binding:3,resource:{buffer:this.vertexBuf}},{binding:4,resource:{buffer:this.triangleBuf}},{binding:5,resource:{buffer:this.visibleBuf}},{binding:6,resource:{buffer:this.depthBuf}},{binding:7,resource:{buffer:this.payloadBuf}}]}),this.hzbCopyBG=n.createBindGroup({layout:this.hzbCopyPipe.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:this.frameBuf}},{binding:1,resource:{buffer:this.depthBuf}},{binding:2,resource:o(0)}]}),this.hzbDownBGs=[];for(let c=1;c<this.hzbMips;c++)this.hzbDownBGs.push(n.createBindGroup({layout:this.hzbDownPipe.getBindGroupLayout(0),entries:[{binding:3,resource:o(c-1)},{binding:4,resource:o(c)}]}))}updateFrame(e,i){const n=this.frameData,t=this.frameU32;n.set(e.viewProj,0),n[16]=e.position[0],n[17]=e.position[1],n[18]=e.position[2],n[19]=0,n.set(e.frustum().planes,20);const s=this.height/(2*Math.tan(e.fovy/2));n[44]=this.width,n[45]=this.height,n[46]=i.lodError,n[47]=s,t[48]=this.scene.instanceCount,t[49]=i.viewMode,t[50]=(i.freezeCull?1:0)|(i.coneCull?2:0)|(i.nanite?0:4),t[51]=0,n[52]=this.width,n[53]=this.height,n[54]=this.hzbMips,n[55]=this.frameIndex>0&&i.occlusion&&!i.freezeCull?1:0,this.device.queue.writeBuffer(this.frameBuf,0,this.frameData)}render(e,i,n){const t=this.device;this.updateFrame(e,i),i.freezeCull||t.queue.writeBuffer(this.counterBuf,0,new Uint32Array([0,0,0,0]));const s=t.createCommandEncoder();{const o=s.beginComputePass();o.setPipeline(this.clearPipe),o.setBindGroup(0,this.clearBG),o.dispatchWorkgroups(Math.ceil(this.width*this.height/256)),o.end()}if(!i.freezeCull){const o=s.beginComputePass();o.setPipeline(this.cullPipe),o.setBindGroup(0,this.cullBG);const a=this.scene.instanceCount;o.dispatchWorkgroups(Math.min(a,65535),Math.ceil(a/65535),1),o.end()}{const o=s.beginComputePass();o.setPipeline(this.finalizePipe),o.setBindGroup(0,this.finalizeBG),o.dispatchWorkgroups(1),o.end()}{const o=s.beginComputePass();o.setPipeline(this.rasterDepthPipe),o.setBindGroup(0,this.rasterDepthBG),o.dispatchWorkgroupsIndirect(this.indirectBuf,0),o.setPipeline(this.rasterPayloadPipe),o.setBindGroup(0,this.rasterPayloadBG),o.dispatchWorkgroupsIndirect(this.indirectBuf,0),o.end()}{const o=s.beginRenderPass({colorAttachments:[{view:n,loadOp:"clear",storeOp:"store",clearValue:{r:0,g:0,b:0,a:1}}]});o.setPipeline(this.shadePipe),o.setBindGroup(0,this.shadeBG),o.draw(3),o.end()}{const o=s.beginComputePass();o.setPipeline(this.hzbCopyPipe),o.setBindGroup(0,this.hzbCopyBG),o.dispatchWorkgroups(Math.ceil(this.width/8),Math.ceil(this.height/8)),o.setPipeline(this.hzbDownPipe);let a=this.width,c=this.height;for(let l=0;l<this.hzbDownBGs.length;l++)a=Math.max(1,a>>1),c=Math.max(1,c>>1),o.setBindGroup(0,this.hzbDownBGs[l]),o.dispatchWorkgroups(Math.ceil(a/8),Math.ceil(c/8));o.end()}t.queue.submit([s.finish()]),this.frameIndex++,this.pollStats()}async pollStats(){if(!(this.statsBusy||this.frameIndex%10!==0)){this.statsBusy=!0;try{const e=await Oe(this.device,this.counterBuf,4*S),i=new Uint32Array(e);this.lastStats={visibleClusters:i[0],rasterTriangles:i[1]}}catch{}this.statsBusy=!1}}stats(){return this.lastStats}}class Xe{el=document.getElementById("stats");frames=0;acc=0;fps=0;fields={};tick(e){this.frames++,this.acc+=e,this.acc>=.5&&(this.fps=this.frames/this.acc,this.frames=0,this.acc=0,this.render())}set(e,i){this.fields[e]=i}render(){const e=[`FPS        ${this.fps.toFixed(1)}`];for(const[i,n]of Object.entries(this.fields))e.push(`${i.padEnd(10)} ${n}`);this.el.textContent=e.join(`
`)}}function D(r){return r>=1e9?(r/1e9).toFixed(2)+"B":r>=1e6?(r/1e6).toFixed(2)+"M":r>=1e3?(r/1e3).toFixed(1)+"K":String(r)}const Z=5,qe=100,Ze=14,K=1600,fe=document.getElementById("error");function Q(r){fe.style.display="grid",fe.textContent=r,console.error(r)}async function Ke(){const r=document.getElementById("gpu-canvas"),e=document.getElementById("stats");let i;try{i=await me(r)}catch(u){Q(`WebGPU 初始化失败:

`+u.message);return}e.textContent=`构建程序化资产与 LOD DAG…
(QEM 简化,首次可能需几秒)`,await new Promise(u=>setTimeout(u,30));const n=performance.now(),t=[q(de(Z,5)),q(ie(Z,5,1)),q(ie(Z,5,2))],s=performance.now()-n,o=ke(t.length,qe,Ze),a=De(t,o);console.log(`[Nanite] assets=${t.length} instances=${a.instanceCount} clusters=${a.clusterCount} clusterInstances=${D(a.totalClusterInstances)} build=${s.toFixed(0)}ms lodLevels=${t.map(u=>u.lodLevels).join("/")}`);let c;try{c=new $e(i,a)}catch(u){Q(`渲染器创建失败:

`+u.message);return}const l=new Be(r);l.position=[0,40,120];const d=new Xe,p={viewMode:0,lodError:2,freezeCull:!1,coneCull:!0,occlusion:!0,nanite:!0},m=u=>document.getElementById(u);m("nanite").addEventListener("change",u=>p.nanite=u.target.checked),m("viewMode").addEventListener("change",u=>p.viewMode=+u.target.value),m("lodError").addEventListener("input",u=>p.lodError=+u.target.value),m("freezeCull").addEventListener("change",u=>p.freezeCull=u.target.checked),m("occlusion").addEventListener("change",u=>p.occlusion=u.target.checked),m("coneCull").addEventListener("change",u=>p.coneCull=u.target.checked);function g(){const u=Math.min(window.devicePixelRatio||1,1.5);let f=Math.floor(r.clientWidth*u),C=Math.floor(r.clientHeight*u);if(f>K){const M=K/f;f=K,C=Math.floor(C*M)}f=Math.max(1,f),C=Math.max(1,C),r.width=f,r.height=C,c.resize(f,C)}window.addEventListener("resize",g),g();const x=a.maxLodTrianglesInScene;let P=performance.now();function B(){const u=performance.now(),f=Math.min(.05,(u-P)/1e3);P=u,l.update(f,r.width/r.height);try{c.render(l,p,i.context.getCurrentTexture().createView())}catch(A){Q(`渲染出错:

`+A.message);return}const C=c.stats();d.tick(f),d.set("模式",p.nanite?"Nanite":"暴力基线"),d.set("实例",D(a.instanceCount)),d.set("场景三角",D(x)+" (LOD0全量)"),d.set("可见簇",D(C.visibleClusters)),d.set("光栅三角",D(C.rasterTriangles));const M=C.rasterTriangles>0?x/C.rasterTriangles:0;d.set("加速比",M>0?`${M.toFixed(0)}×`:"—"),d.set("分辨率",`${r.width}×${r.height}`),d.set("构建",`${s.toFixed(0)}ms`),requestAnimationFrame(B)}requestAnimationFrame(B)}Ke();
