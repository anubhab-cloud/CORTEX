"use client";
import { useEffect, useRef } from "react";
import { vertices, indices } from "./nova-mesh";

const vert = `
attribute vec3 pos, norm, pigment;
attribute float part;
uniform float time;
varying vec3 color, n;
void main(){
  float yaw = -.21 + .13*sin(time*.83), angle = -.12+.035*sin(time*.72);
  vec3 v = pos;
  if (part>.5 && part<1.5) {
    float blink=1.-.9*pow(max(0.,cos(time*1.45+1.8)),140.);
    v.y=.17+(v.y-.17)*blink;
  }
  mat3 ry = mat3(cos(yaw),0.,-sin(yaw),0.,1.,0.,sin(yaw),0.,cos(yaw));
  mat3 rx = mat3(1.,0.,0.,0.,cos(angle),sin(angle),0.,-sin(angle),cos(angle));
  v = rx*ry*v;
  if(part<1.5) v.y+=.051*sin(time*1.56);
  float w=1.-v.z*.16;
  gl_Position=vec4(v.xy*1.13,-v.z*.65,w);
  n=rx*ry*norm; color=pigment;
}`;
const frag = `
precision mediump float;
varying vec3 color,n;
void main() {
 vec3 N=normalize(n),L=normalize(vec3(-.6,.9,1.));
 float diff=max(0.,dot(N,L));
 float gloss=pow(max(0.,dot(N,normalize(L+vec3(0.,0.,1.)))),32.);
 gl_FragColor=vec4(clamp(color*(.66+.37*diff)+vec3(.13)*gloss,0.,1.),1.);
}`;

// No WebGL? Rasterize the same mesh once with a small CPU depth buffer. No fake activity or motion.
function paintStill(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const s = (canvas.width = canvas.height = 144),
    sin = Math.sin(-0.21),
    cos = Math.cos(-0.21),
    pitch = -0.12;
  type Point = { x: number; y: number; z: number; light: number };
  const p: Point[] = [];
  for (let i = 0; i < vertices.length; i += 10) {
    const x = cos * vertices[i] + sin * vertices[i + 2],
      z = -sin * vertices[i] + cos * vertices[i + 2];
    const y = Math.cos(pitch) * vertices[i + 1] - Math.sin(pitch) * z,
      depth = Math.sin(pitch) * vertices[i + 1] + Math.cos(pitch) * z;
    const nx = cos * vertices[i + 3] + sin * vertices[i + 5],
      nz = -sin * vertices[i + 3] + cos * vertices[i + 5];
    p.push({
      x: s * (0.5 + (0.565 * x) / (1 - depth * 0.16)),
      y: s * (0.5 - (0.565 * y) / (1 - depth * 0.16)),
      z: depth,
      light:
        0.66 +
        0.37 * Math.max(0, (-0.6 * nx + 0.9 * vertices[i + 4] + nz) / 1.473),
    });
  }
  const pixels = ctx.createImageData(s, s),
    depths = new Float32Array(s * s).fill(-Infinity);
  for (let i = 0; i < indices.length; i += 3) {
    const a = p[indices[i]],
      b = p[indices[i + 1]],
      c = p[indices[i + 2]];
    const abx = b.x - a.x,
      aby = b.y - a.y,
      acx = c.x - a.x,
      acy = c.y - a.y,
      area = abx * acy - aby * acx;
    if (area <= 0.00001) continue;
    const col = indices[i] * 10 + 6,
      x1 = Math.min(s - 1, Math.ceil(Math.max(a.x, b.x, c.x))),
      y1 = Math.min(s - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
    for (
      let y = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
      y <= y1;
      ++y
    ) {
      for (
        let x = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
        x <= x1;
        ++x
      ) {
        const dx = x + 0.5 - a.x,
          dy = y + 0.5 - a.y,
          v = (dx * acy - dy * acx) / area,
          w = (abx * dy - aby * dx) / area,
          u = 1 - v - w;
        if (u < 0 || v < 0 || w < 0) continue;
        const idx = y * s + x,
          depth = u * a.z + v * b.z + w * c.z;
        if (depth <= depths[idx]) continue;
        depths[idx] = depth;
        const light = 255 * (u * a.light + v * b.light + w * c.light);
        for (let k = 0; k < 3; k++)
          pixels.data[idx * 4 + k] = vertices[col + k] * light;
        pixels.data[idx * 4 + 3] = 255;
      }
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return true;
}
export function NovaAvatar() {
  const host = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const canvas = document.createElement("canvas");
    el.appendChild(canvas);
    let dispose: (() => void) | undefined;
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      depth: true,
      powerPreference: "low-power",
    });
    let fallback: HTMLCanvasElement | undefined;
    const still = () => {
      if (fallback) return;
      fallback = document.createElement("canvas");
      el.appendChild(fallback);
      if (paintStill(fallback)) el.dataset.renderer = "mesh-still";
    };
    if (!gl) still();
    else {
      const prog = gl.createProgram(),
        vs = gl.createShader(gl.VERTEX_SHADER),
        fs = gl.createShader(gl.FRAGMENT_SHADER);
      const buf = gl.createBuffer(),
        elems = gl.createBuffer();
      if (prog && vs && fs && buf && elems) {
        gl.shaderSource(vs, vert);
        gl.compileShader(vs);
        gl.shaderSource(fs, frag);
        gl.compileShader(fs);
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          gl.useProgram(prog);
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
          for (const [name, count, offset] of [
            ["pos", 3, 0],
            ["norm", 3, 3],
            ["pigment", 3, 6],
            ["part", 1, 9],
          ] as const) {
            const index = gl.getAttribLocation(prog, name);
            gl.enableVertexAttribArray(index);
            gl.vertexAttribPointer(
              index,
              count,
              gl.FLOAT,
              false,
              40,
              offset * 4,
            );
          }
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elems);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
          gl.enable(gl.DEPTH_TEST);
          const time = gl.getUniformLocation(prog, "time"),
            mq = window.matchMedia("(prefers-reduced-motion: reduce)");
          let frame = 0,
            visible = true,
            lost = false,
            last = -1000;
          const draw = (now: number) => {
            frame = 0;
            if (lost || !visible || document.hidden) return;
            if (now - last >= 48 || mq.matches) {
              const px = Math.max(
                1,
                Math.round(
                  canvas.clientWidth *
                    Math.min(2, window.devicePixelRatio || 1),
                ),
              );
              if (canvas.width !== px || canvas.height !== px)
                canvas.width = canvas.height = px;
              gl.viewport(0, 0, px, px);
              gl.clearColor(0, 0, 0, 0);
              gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
              gl.uniform1f(time, mq.matches ? 0 : now / 1000);
              gl.drawElements(
                gl.TRIANGLES,
                indices.length,
                gl.UNSIGNED_SHORT,
                0,
              );
              last = now;
              el.dataset.renderer = "webgl";
            }
            if (!mq.matches) frame = requestAnimationFrame(draw);
          };
          const resume = () => {
            cancelAnimationFrame(frame);
            last = -1000;
            draw(performance.now());
          };
          const onLost = (event: Event) => {
            event.preventDefault();
            lost = true;
            cancelAnimationFrame(frame);
            still();
          };
          const io =
            typeof IntersectionObserver !== "undefined"
              ? new IntersectionObserver(([e]) => {
                  visible = e.isIntersecting;
                  resume();
                })
              : null;
          io?.observe(el);
          const ro =
            typeof ResizeObserver !== "undefined"
              ? new ResizeObserver(resume)
              : null;
          ro?.observe(el);
          document.addEventListener("visibilitychange", resume);
          mq.addEventListener("change", resume);
          canvas.addEventListener("webglcontextlost", onLost);
          resume();
          dispose = () => {
            cancelAnimationFrame(frame);
            io?.disconnect();
            ro?.disconnect();
            mq.removeEventListener("change", resume);
            document.removeEventListener("visibilitychange", resume);
            canvas.removeEventListener("webglcontextlost", onLost);
          };
        } else still();
      } else still();
      const stop = dispose;
      dispose = () => {
        stop?.();
        gl.deleteBuffer(buf);
        gl.deleteBuffer(elems);
        gl.deleteProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      };
    }
    return () => {
      dispose?.();
      canvas.remove();
      fallback?.remove();
      delete el.dataset.renderer;
    };
  }, []);
  return (
    <figure
      className="guide-avatar nova-sculpture"
      aria-hidden="true"
      ref={host}
    >
      <b>N</b>
    </figure>
  );
}
