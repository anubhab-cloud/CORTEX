// Presentation port of TerraSentinel's Loki avatar. The model and proportions
// are intentionally unchanged. Chat, providers, accounts and scope stay in Nova.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const clamp = THREE.MathUtils.clamp;
function disposeAvatar(root) {
  const geometries = new Set(),
    materials = new Set();
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    geometries.add(obj.geometry);
    for (const material of Array.isArray(obj.material)
      ? obj.material
      : [obj.material])
      materials.add(material);
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

/** @param {HTMLCanvasElement} canvas @param {boolean} preview @param {(status: "error"|"ready")=>void} report */
export function mountLoki(canvas, preview, report) {
  const host = canvas.parentElement;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!host) throw Error("Avatar host missing");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preview ? 1.25 : 1.75));
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9397ad, 1.15));
  const key = new THREE.DirectionalLight(0xfff2dc, 1.65);
  key.position.set(3, 7, 6);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.55);
  fill.position.set(-5, 3, 4);
  scene.add(fill);
  const room = new RoomEnvironment(),
    pmrem = new THREE.PMREMGenerator(renderer);
  const reflection = pmrem.fromScene(room, 0.04, 0.1, 100, { size: 64 });
  scene.environment = reflection.texture;
  scene.environmentIntensity = 0.65;
  room.dispose();
  pmrem.dispose();
  const bot = new THREE.Group();
  scene.add(bot);
  let model,
    head,
    cape,
    hips = [],
    eyes = [],
    disposed = false,
    frame = 0,
    visible = true,
    ready = false;
  let targetX = 0,
    targetY = 0,
    x = 0,
    y = 0,
    lookX = 0,
    lookY = 0,
    jump = 0,
    vy = 0,
    reaction = 0,
    walk = 0,
    drag = null;
  let last = performance.now(),
    edgeX = 1,
    edgeY = 0.6;
  function hop() {
    if (motion.matches) return;
    reaction = 1.15;
    if (jump <= 0) vy = 4.8;
    redraw();
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Retain the original close-up on the launcher; open stage is wide enough
    // for the same drag/hop interaction without swallowing the mobile composer.
    const halfHeight = preview ? Math.max(1.85, 1.05 / camera.aspect) : 2.35;
    const centerY = preview ? 1.55 : 2.05;
    const distance =
      halfHeight / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, centerY + distance * 0.07, distance);
    camera.lookAt(0, centerY, 0);
    camera.updateProjectionMatrix();
    edgeX = Math.max(0, Math.min(3.4, halfHeight * camera.aspect - 1.05));
    edgeY = 0.72;
    targetX = clamp(targetX, -edgeX, edgeX);
    targetY = clamp(targetY, 0, edgeY);
    redraw();
  }
  function loop(now) {
    frame = 0;
    if (disposed || !ready || !visible || document.hidden) return;
    // A small, always-visible avatar must not take over the workspace GPU.
    if (!motion.matches && now - last < (preview ? 42 : 30)) {
      frame = requestAnimationFrame(loop);
      return;
    }
    const dt = Math.min(0.08, (now - last) / 1000),
      t = now / 1000;
    last = now;
    const reduced = motion.matches,
      before = x;
    x = reduced
      ? targetX
      : THREE.MathUtils.lerp(x, targetX, Math.min(1, dt * 9));
    y = reduced
      ? targetY
      : THREE.MathUtils.lerp(y, targetY, Math.min(1, dt * 9));
    const velX = (x - before) / Math.max(dt, 0.001);
    if (reduced) {
      jump = vy = reaction = 0;
    } else if (vy || jump) {
      vy -= 14 * dt;
      jump += vy * dt;
      if (jump < 0) {
        jump = 0;
        vy = 0;
      }
    }
    const bob = reduced ? 0 : Math.sin(t * 2) * 0.05;
    bot.position.set(x, y + bob + jump, 0);
    walk += dt * Math.min(18, 6 + Math.abs(velX) * 2.5);
    const swing =
      !reduced && y < 0.35
        ? Math.sin(walk) * Math.min(0.33, Math.abs(velX) * 0.16)
        : 0;
    hips.forEach((hip, i) => {
      if (hip)
        hip.rotation.x = THREE.MathUtils.lerp(
          hip.rotation.x,
          i ? -swing : swing,
          0.2,
        );
    });
    if (cape)
      cape.rotation.x = reduced ? 0 : Math.sin(walk) * Math.abs(swing) * 0.18;
    bot.rotation.y = reduced
      ? 0
      : THREE.MathUtils.lerp(
          bot.rotation.y,
          clamp(lookX * 0.2 + velX * 0.06, -0.42, 0.42),
          0.15,
        );
    reaction = Math.max(0, reaction - dt);
    if (head) {
      head.rotation.x = reduced
        ? 0
        : THREE.MathUtils.lerp(
            head.rotation.x,
            lookY * 0.09 + Math.sin(t * 10) * reaction * 0.12,
            0.15,
          );
      head.rotation.z = 0;
    }
    eyes.forEach((eye) => {
      if (eye) eye.scale.y = !reduced && t % 4.2 < 0.12 ? 0.12 : 1;
    });
    renderer.render(scene, camera);
    if (!reduced) frame = requestAnimationFrame(loop);
  }
  function redraw() {
    cancelAnimationFrame(frame);
    last = performance.now();
    frame = requestAnimationFrame(loop);
  }
  function move(e) {
    const r = host.getBoundingClientRect();
    lookX = clamp(((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1, -1, 1);
    lookY = clamp(((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1, -1, 1);
    if (drag && drag.pointer === e.pointerId) {
      const dx = e.clientX - drag.px,
        dy = e.clientY - drag.py;
      if (Math.hypot(dx, dy) > 5) drag.moved = true;
      if (drag.moved) {
        targetX = clamp(drag.x + (dx / r.width) * edgeX * 2, -edgeX, edgeX);
        targetY = clamp(drag.y - (dy / r.height) * 1.5, 0, edgeY);
      }
    }
    if (motion.matches) redraw();
  }
  function down(e) {
    if (preview || e.button !== 0) return;
    drag = {
      pointer: e.pointerId,
      px: e.clientX,
      py: e.clientY,
      x: targetX,
      y: targetY,
      moved: false,
    };
    canvas.setPointerCapture(e.pointerId);
  }
  function up(e) {
    if (!drag || drag.pointer !== e.pointerId) return;
    if (e.type === "pointerup" && !drag.moved) hop();
    drag = null;
  }
  function keyboard(e) {
    if (preview) return;
    switch (e.key) {
      case "ArrowLeft":
        targetX = clamp(targetX - 0.5, -edgeX, edgeX);
        break;
      case "ArrowRight":
        targetX = clamp(targetX + 0.5, -edgeX, edgeX);
        break;
      case "ArrowUp":
        targetY = clamp(targetY + 0.2, 0, edgeY);
        break;
      case "ArrowDown":
        targetY = clamp(targetY - 0.2, 0, edgeY);
        break;
      case "Enter":
      case " ":
        hop();
        break;
      case "Home":
        targetX = targetY = 0;
        break;
      default:
        return;
    }
    e.preventDefault();
    redraw();
  }
  const lost = (e) => {
    e.preventDefault();
    ready = false;
    cancelAnimationFrame(frame);
    report("error");
  };
  window.addEventListener("pointermove", move, { passive: true });
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("lostpointercapture", up);
  canvas.addEventListener("keydown", keyboard);
  canvas.addEventListener("nova-hop", hop);
  canvas.addEventListener("webglcontextlost", lost);
  document.addEventListener("visibilitychange", redraw);
  motion.addEventListener("change", redraw);
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    redraw();
  });
  io.observe(host);
  resize();
  new GLTFLoader()
    .loadAsync("/loki-avatar.glb")
    .then(({ scene: avatar }) => {
      if (disposed) {
        disposeAvatar(avatar);
        return;
      }
      const bounds = new THREE.Box3().setFromObject(avatar),
        center = bounds.getCenter(new THREE.Vector3());
      const scale = 3.1 / bounds.getSize(new THREE.Vector3()).y;
      avatar.scale.setScalar(scale);
      avatar.position.set(
        -center.x * scale,
        -bounds.min.y * scale,
        -center.z * scale,
      );
      model = avatar;
      bot.add(model);
      head = model.getObjectByName("Head_Pivot");
      cape = model.getObjectByName("Cape_Lower_Pivot");
      hips = ["Left_Hip", "Right_Hip"].map((name) =>
        model.getObjectByName(name),
      );
      eyes = ["Left_Eye", "Right_Eye"].map((name) =>
        model.getObjectByName(name),
      );
      ready = true;
      redraw();
      report("ready");
    })
    .catch(() => {
      if (!disposed) report("error");
    });
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    ro.disconnect();
    io.disconnect();
    window.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("lostpointercapture", up);
    canvas.removeEventListener("keydown", keyboard);
    canvas.removeEventListener("nova-hop", hop);
    canvas.removeEventListener("webglcontextlost", lost);
    document.removeEventListener("visibilitychange", redraw);
    motion.removeEventListener("change", redraw);
    if (model) disposeAvatar(model);
    reflection.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
