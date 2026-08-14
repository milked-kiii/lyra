 import { useEffect, useRef } from 'react';
 import { vertexShaderSource, fragmentShaderSource } from './noise.glsl';
 
 type Props = { colorA: string; colorB: string };
 
 function hexToRgb01(hex: string): [number, number, number] {
   return [
     parseInt(hex.slice(1, 3), 16) / 255,
     parseInt(hex.slice(3, 5), 16) / 255,
     parseInt(hex.slice(5, 7), 16) / 255,
   ];
 }
 
 function lerp3(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
   return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
 }
 
 export function InkWashCanvas({ colorA, colorB }: Props) {
   const canvasRef = useRef<HTMLCanvasElement>(null);
   const colorARef = useRef(colorA);
   const colorBRef = useRef(colorB);
   colorARef.current = colorA;
   colorBRef.current = colorB;
 
   useEffect(() => {
     const canvas = canvasRef.current;
     if (!canvas) return;
 
     const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
     if (!gl) {
       console.error('WebGL2 not available');
       return;
     }
 
     const vs = compile(gl, gl.VERTEX_SHADER, vertexShaderSource);
     const fs = compile(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
     if (!vs || !fs) return;
 
     const prog = gl.createProgram()!;
     gl.attachShader(prog, vs);
     gl.attachShader(prog, fs);
     gl.linkProgram(prog);
     gl.deleteShader(vs);
     gl.deleteShader(fs);
 
     if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
       console.error('Link error:', gl.getProgramInfoLog(prog));
       return;
     }
 
     const u = {
       time: gl.getUniformLocation(prog, 'u_time'),
       res: gl.getUniformLocation(prog, 'u_resolution'),
       mouse: gl.getUniformLocation(prog, 'u_mouse'),
       colorA: gl.getUniformLocation(prog, 'u_colorA'),
       colorB: gl.getUniformLocation(prog, 'u_colorB'),
     };
 
     const buf = gl.createBuffer();
     gl.bindBuffer(gl.ARRAY_BUFFER, buf);
     gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
     const aPos = gl.getAttribLocation(prog, 'a_position');
     gl.enableVertexAttribArray(aPos);
     gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
     gl.useProgram(prog);
 
     let mx = 0.5, my = 0.5, mstr = 0, mTarget = 0;
     let curA: [number, number, number] = hexToRgb01(colorARef.current);
     let curB: [number, number, number] = hexToRgb01(colorBRef.current);
     let raf = 0;
     const t0 = performance.now();
 
     const resize = () => {
       const dpr = Math.min(window.devicePixelRatio, 2);
       canvas.width = window.innerWidth * dpr;
       canvas.height = window.innerHeight * dpr;
       canvas.style.width = window.innerWidth + 'px';
       canvas.style.height = window.innerHeight + 'px';
       gl.viewport(0, 0, canvas.width, canvas.height);
     };
     resize();
     window.addEventListener('resize', resize);
 
     const onMove = (e: MouseEvent) => {
       mx = e.clientX / window.innerWidth;
       my = 1 - e.clientY / window.innerHeight;
       mTarget = 1;
     };
     const onLeave = () => { mTarget = 0; };
     window.addEventListener('mousemove', onMove);
     canvas.addEventListener('mouseleave', onLeave);
     canvas.addEventListener('mouseenter', () => { mTarget = 1; });
 
     const draw = () => {
       const t = (performance.now() - t0) / 1000;
       mstr += (mTarget - mstr) * 0.06;
 
       const tgtA = hexToRgb01(colorARef.current);
       const tgtB = hexToRgb01(colorBRef.current);
       curA = lerp3(curA, tgtA, 0.03);
       curB = lerp3(curB, tgtB, 0.03);
 
       gl.uniform1f(u.time, t);
       gl.uniform2f(u.res, canvas.width, canvas.height);
       gl.uniform3f(u.mouse, mx, my, mstr);
       gl.uniform3fv(u.colorA, curA);
       gl.uniform3fv(u.colorB, curB);
       gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
       raf = requestAnimationFrame(draw);
     };
     raf = requestAnimationFrame(draw);
 
     return () => {
       cancelAnimationFrame(raf);
       window.removeEventListener('resize', resize);
       window.removeEventListener('mousemove', onMove);
       canvas.removeEventListener('mouseleave', onLeave);
     };
   }, []);
 
   return (
     <canvas
       ref={canvasRef}
       style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', display: 'block', zIndex: 0 }}
     />
   );
 }
 
 function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
   const s = gl.createShader(type)!;
   gl.shaderSource(s, src);
   gl.compileShader(s);
   if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
     console.error('Shader error:', gl.getShaderInfoLog(s));
     gl.deleteShader(s);
     return null;
   }
   return s;
 }
