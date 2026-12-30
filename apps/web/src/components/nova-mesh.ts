// Nova, the field navigator. All parts are authored meshes; no texture, remote model or asset download.
type V = [number, number, number];
const scene: number[] = [],
  faces: number[] = [];
const unit = (v: V): V => {
  const d = Math.hypot(...v) || 1;
  return [v[0] / d, v[1] / d, v[2] / d];
};
const pow = (v: number, p: number) => Math.sign(v) * Math.pow(Math.abs(v), p);
function shell(center: V, size: V, hex: number, shape = 1, tilt = 0, kind = 0) {
  const first = scene.length / 10,
    rings = 16,
    slices = 24;
  const color = [
    (hex >> 16) / 255,
    ((hex >> 8) & 255) / 255,
    (hex & 255) / 255,
  ];
  const cs = Math.cos(tilt),
    sn = Math.sin(tilt);
  for (let j = 0; j <= rings; ++j)
    for (let i = 0; i <= slices; ++i) {
      const lat = (j / rings - 0.5) * Math.PI,
        lon = (i / slices) * Math.PI * 2;
      const c = Math.cos(lat),
        s = Math.sin(lat),
        x = Math.cos(lon),
        z = Math.sin(lon);
      const px = size[0] * pow(c, shape) * pow(x, shape),
        py = size[1] * pow(s, shape);
      const normal = unit([
        (pow(c, 2 - shape) * pow(x, 2 - shape)) / size[0],
        pow(s, 2 - shape) / size[1],
        (pow(c, 2 - shape) * pow(z, 2 - shape)) / size[2],
      ]);
      scene.push(
        center[0] + cs * px - sn * py,
        center[1] + sn * px + cs * py,
        center[2] + size[2] * pow(c, shape) * pow(z, shape),
        cs * normal[0] - sn * normal[1],
        sn * normal[0] + cs * normal[1],
        normal[2],
        ...color,
        kind,
      );
      if (i && j) {
        const a = first + j * (slices + 1) + i;
        faces.push(a - slices - 2, a - slices - 1, a, a - slices - 2, a, a - 1);
      }
    }
}
const moss = 0x71977e,
  porcelain = 0xeceadb,
  brass = 0xd6a559,
  ink = 0x173c3c,
  eye = 0xc9f6b1;
shell([0, -0.8, -0.13], [0.37, 0.025, 0.21], 0x31564a, 1, 0, 2); // grounded shadow
shell([0, -0.6, -0.01], [0.15, 0.13, 0.15], brass, 0.78); // propulsion collar
shell([0, -0.41, 0.01], [0.3, 0.27, 0.25], moss, 0.82); // torso
shell([0, -0.41, 0.18], [0.2, 0.19, 0.1], porcelain, 0.75);
shell([0, -0.41, 0.277], [0.063, 0.063, 0.021], brass, 0.6, Math.PI / 4); // compass badge
for (const side of [-1, 1]) {
  shell(
    [side * 0.321, -0.38, 0.01],
    [0.095, 0.188, 0.115],
    porcelain,
    0.9,
    side * 0.31,
  );
  shell([side * 0.352, -0.49, 0.04], [0.082, 0.072, 0.099], moss);
}
shell([0, 0.17, 0], [0.59, 0.435, 0.43], porcelain, 0.74); // ceramic shell
for (const side of [-1, 1]) {
  shell([side * 0.565, 0.145, -0.03], [0.105, 0.175, 0.162], moss, 0.76);
  shell([side * 0.64, 0.145, -0.03], [0.046, 0.099, 0.099], brass, 0.87);
}
// Uplifted receiver makes the silhouette recognizable even at launcher size.
shell([-0.16, 0.61, -0.01], [0.035, 0.14, 0.038], ink, 0.92, 0.29);
shell([-0.207, 0.735, -0.01], [0.075, 0.069, 0.067], brass);
shell([0, 0.14, 0.324], [0.493, 0.284, 0.155], moss, 0.66);
shell([0, 0.145, 0.36], [0.458, 0.249, 0.15], ink, 0.65); // glass inset
for (const side of [-1, 1]) {
  shell([side * 0.185, 0.17, 0.497], [0.048, 0.081, 0.022], eye, 0.67, 0, 1);
  shell([side * 0.284, 0.045, 0.476], [0.044, 0.016, 0.01], 0x73aba1, 0.85);
}
shell([0, 0.035, 0.504], [0.045, 0.014, 0.011], 0x8ac2a6, 0.78);
export const vertices = new Float32Array(scene);
export const indices = new Uint16Array(faces);
