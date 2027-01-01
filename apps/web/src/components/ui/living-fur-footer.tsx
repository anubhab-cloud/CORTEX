"use client";

import Link from "next/link";
import { ArrowUp, Volume2, VolumeX, LockKeyhole } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { Brand } from "@/components/brand";
const furTexture = "/living-fur-texture.webp";
import "./living-fur-footer.css";

/** CORTEX adaptation of the supplied Living Fur Footer by @systra-tools (21st.dev). */
type Mini = { id: number; x: number; y: number; vx: number; vy: number; radius: number; held: number | null; last: number };
type Drag = { mini: Mini; x: number; y: number; time: number };

export function LivingFurFooter({ onBackToTop }: { onBackToTop: () => void }) {
  const field = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const miniNodes = useRef(new Map<number, HTMLButtonElement>());
  const minis = useRef<Mini[]>([]);
  const counter = useRef(0);
  const [ids, setIds] = useState<number[]>([]);
  const [reduced, setReduced] = useState(false);
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const drag = useRef<Drag | null>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClick = useRef(false);
  const kick = useRef<Animation | null>(null);
  const startAction = useRef<() => void>(() => {});
  const [pets, setPets] = useState(0);
  const [announcement, setAnnouncement] = useState("");

  // No audio is initialized without a user opting in and interacting.
  function puff() {
    if (!sound) return;
    try {
      const ctx = audio.current ?? new AudioContext();
      audio.current = ctx;
      void ctx.resume().then(() => {
        if (ctx.state !== "running") return;
        const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .26), ctx.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let n = 0; n < samples.length; n++) samples[n] = (Math.random() * 2 - 1) * (1 - n / samples.length) ** 2;
        const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
        source.buffer = buffer; filter.type = "lowpass"; filter.frequency.value = 1150; gain.gain.value = .05;
        source.connect(filter).connect(gain).connect(ctx.destination); source.start();
      }).catch(() => {});
    } catch { /* Sound is an optional enhancement. */ }
  }

  function paint(m: Mini) {
    const el = miniNodes.current.get(m.id);
    if (!el) return;
    el.style.width = el.style.height = `${m.radius * 2}px`;
    el.style.transform = `translate3d(${m.x - m.radius}px,${m.y - m.radius}px,0)`;
  }

  useEffect(() => {
    const container = field.current;
    if (!container) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0, last = 0, visible = false;
    function stop() { if (frame) cancelAnimationFrame(frame); frame = 0; last = 0; }
    function start() {
      if (!frame && visible && !document.hidden && !media.matches && minis.current.length) frame = requestAnimationFrame(tick);
    }
    function tick(now: number) {
      frame = 0;
      if (!visible || media.matches || document.hidden || !container) return;
      const dt = Math.min(.032, last ? (now - last) / 1000 : .016);
      last = now;
      const w = container.clientWidth, h = container.clientHeight;
      for (const m of minis.current) {
        if (m.held !== null) continue;
        m.vy += 980 * dt;
        m.vx *= Math.exp(-1.2 * dt);
        m.x += m.vx * dt; m.y += m.vy * dt;
        if (m.x < m.radius) { m.x = m.radius; m.vx = Math.abs(m.vx) * .62; }
        if (m.x > w - m.radius) { m.x = w - m.radius; m.vx = -Math.abs(m.vx) * .62; }
        if (m.y < m.radius) { m.y = m.radius; m.vy = Math.abs(m.vy) * .5; }
        if (m.y > h - m.radius) {
          m.y = h - m.radius;
          m.vy = Math.abs(m.vy) < 42 ? 0 : -Math.abs(m.vy) * .54;
          m.vx *= .91;
        }
      }
      // Pairwise soft collision response (small bounded set).
      const live = minis.current;
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j], dx = b.x - a.x, dy = b.y - a.y;
        const distance = Math.hypot(dx, dy) || .01, min = (a.radius + b.radius) * .88;
        if (distance >= min) continue;
        const nx = distance === .01 ? 1 : dx / distance, ny = dy / distance;
        const aw = a.held === null ? 1 : 0, bw = b.held === null ? 1 : 0, total = aw + bw;
        if (!total) continue;
        const penetration = (min - distance) / total;
        a.x -= nx * penetration * aw; a.y -= ny * penetration * aw;
        b.x += nx * penetration * bw; b.y += ny * penetration * bw;
      }
      for (const m of live) {
        m.x = Math.max(m.radius, Math.min(w - m.radius, m.x));
        m.y = Math.max(m.radius, Math.min(h - m.radius, m.y));
        paint(m);
      }
      if (live.some(m => m.held !== null || Math.abs(m.vx) > .5 || Math.abs(m.vy) > .5 || m.y < h - m.radius - 1)) start();
      else last = 0;
    }
    startAction.current = start;
    const setting = () => {
      setReduced(media.matches);
      if (media.matches) {
        stop();
        minis.current = []; setIds([]); kick.current?.cancel();
      } else start();
    };
    const observer = new IntersectionObserver(entries => {
      visible = !!entries[0]?.isIntersecting;
      if (visible) start(); else stop();
    });
    observer.observe(container);
    const resize = new ResizeObserver(() => {
      for (const m of minis.current) {
        m.x = Math.max(m.radius, Math.min(container.clientWidth - m.radius, m.x));
        m.y = Math.max(m.radius, Math.min(container.clientHeight - m.radius, m.y));
        paint(m);
      }
      start();
    });
    resize.observe(container);
    const visibility = () => document.hidden ? stop() : start();
    media.addEventListener("change", setting); document.addEventListener("visibilitychange", visibility);
    setting();
    return () => {
      stop(); observer.disconnect(); resize.disconnect(); media.removeEventListener("change", setting);
      document.removeEventListener("visibilitychange", visibility); kick.current?.cancel();
      if (hold.current) clearTimeout(hold.current);
      if (audio.current && audio.current.state !== "closed") void audio.current.close().catch(() => {});
      audio.current = null;
    };
  }, []);

  function spawn() {
    const board = field.current;
    if (!board || reduced) return;
    const radius = board.clientWidth < 600 ? 21 : 26;
    const count = board.clientWidth < 600 ? 4 : 7;
    const available = Math.max(0, 20 - minis.current.length);
    for (let i = 0; i < Math.min(count, available); i++) {
      const id = ++counter.current;
      const spread = (i / Math.max(1, count - 1) - .5) * 2;
      minis.current.push({ id, x: board.clientWidth / 2 + spread * radius * 2, y: Math.max(radius, board.clientHeight * .47), vx: 260 * spread, vy: -320 - Math.random() * 130, radius, held: null, last: 0 });
    }
    setIds(minis.current.map(m => m.id)); startAction.current();
    setAnnouncement("Mini study buddies released. Drag them or use the arrow keys and Space.");
    puff();
  }

  function pet() {
    setPets(p => p + 1);
    setAnnouncement("Your study buddy is happy.");
    puff();
    if (!reduced && stage.current) {
      kick.current?.cancel();
      kick.current = stage.current.animate([
        { transform: "translateY(0) scale(1)" },
        { transform: "translateY(5px) scale(1.045,.93)", offset: .17 },
        { transform: "translateY(-32px) scale(.97,1.035)", offset: .42 },
        { transform: "translateY(0) scale(1.035,.96)", offset: .78 },
        { transform: "translateY(0) scale(1)" }
      ], { duration: 660, easing: "cubic-bezier(.2,.65,.35,1)" });
    }
  }
  function follow(e: ReactPointerEvent<HTMLDivElement>) {
    const el = stage.current;
    if (!el || reduced) return;
    const box = el.getBoundingClientRect();
    el.style.setProperty("--gaze-x", `${Math.max(-1, Math.min(1, (e.clientX - box.left - box.width / 2) / (box.width / 2))) * 23}%`);
    el.style.setProperty("--gaze-y", `${Math.max(-1, Math.min(1, (e.clientY - box.top - box.height * .42) / (box.height / 2))) * 23}%`);
  }
  function releaseHold() { if (hold.current) clearTimeout(hold.current); hold.current = null; }
  function miniDown(e: ReactPointerEvent<HTMLButtonElement>, id: number) {
    const mini = minis.current.find(m => m.id === id);
    if (!mini) return;
    e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId);
    mini.held = e.pointerId; mini.vx = mini.vy = 0;
    drag.current = { mini, x: e.clientX, y: e.clientY, time: e.timeStamp };
    startAction.current();
  }
  function moveMini(e: ReactPointerEvent<HTMLButtonElement>) {
    const d = drag.current, board = field.current;
    if (!d || !board || d.mini.held !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y, now = e.timeStamp, dt = Math.max(12, now - d.time);
    d.mini.x = Math.max(d.mini.radius, Math.min(board.clientWidth - d.mini.radius, d.mini.x + dx));
    d.mini.y = Math.max(d.mini.radius, Math.min(board.clientHeight - d.mini.radius, d.mini.y + dy));
    d.mini.vx = Math.max(-900, Math.min(900, dx / dt * 1000));
    d.mini.vy = Math.max(-900, Math.min(900, dy / dt * 1000));
    d.mini.last = now;
    drag.current = { mini: d.mini, x: e.clientX, y: e.clientY, time: now };
    paint(d.mini);
  }
  function releaseMini(e: ReactPointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.mini.held !== e.pointerId) return;
    if (e.type !== "pointerup" || e.timeStamp - d.mini.last > 110) d.mini.vx = d.mini.vy = 0;
    d.mini.held = null; drag.current = null;
    startAction.current();
  }
  function clear() {
    minis.current = []; drag.current = null; setIds([]); setAnnouncement("Mini study buddies reset.");
  }

  return (
    <footer className="landing-footer living-fur-footer" aria-label="CORTEX footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <Brand />
          <p>An academic workspace for learning from course material and practising concepts.</p>
          <span>COURSE NOTES / ALGORITHMS / REVISION</span>
        </div>
        <div><h3>Study</h3><Link href="/learn">Lessons</Link><Link href="/knowledge">Knowledge map</Link><Link href="/exam">Exam preparation</Link></div>
        <div><h3>Explore</h3><Link href="/lab">AI Laboratory</Link><Link href="/live">Live studio</Link><Link href="/demo/exam">Exam prep demo</Link><Link href="/demo">Faculty walkthrough</Link></div>
        <div><h3>Workspace · Sign in</h3><Link href="/settings">Settings & privacy</Link><Link href="/workspace">Open dashboard</Link><Link href="/assistant">AI study assistant <LockKeyhole size={13} aria-hidden="true"/></Link></div>
      </div>
      <div className="living-fur-play" ref={field} data-pets={pets} onPointerMove={follow}>
        <div className="living-fur-controls">
          <span>Meet your study buddy.</span>
          <span>Click to bounce, hold to release minis, and drag them around.</span>
          <div className="living-fur-buttons">
            <button type="button" onClick={spawn} disabled={reduced || ids.length >= 20}>Release minis</button>
            <button type="button" onClick={clear} disabled={!ids.length}>Reset minis</button>
            <button type="button" aria-pressed={sound} onClick={() => setSound(v => !v)}>{sound ? <Volume2 size={15} aria-hidden="true"/> : <VolumeX size={15} aria-hidden="true"/>}{sound ? "Sound on" : "Sound off"}</button>
          </div>
        </div>
        <div className="living-fur-stage" ref={stage} aria-hidden="true">
          {/* Local user-supplied transparent texture; no external request. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={furTexture} alt="" width={1448} height={946} draggable={false} loading="lazy" decoding="async"/>
          <div className="living-fur-eyes"><span><i/></span><span><i/></span></div>
        </div>
        <button type="button" className="living-fur-pet" aria-label="Pet study buddy to make it bounce"
          onPointerDown={() => { suppressClick.current = false; releaseHold(); hold.current = setTimeout(() => { suppressClick.current = true; spawn(); }, 620); }}
          onPointerUp={releaseHold} onPointerCancel={releaseHold} onPointerLeave={releaseHold}
          onClick={e => { if (suppressClick.current && e.detail !== 0) { suppressClick.current = false; return; } pet(); }}>
          <span className="sr-only">Pet study buddy</span>
        </button>
        {ids.map((id, index) => <button key={id} ref={el => {
          if (el) { miniNodes.current.set(id, el); const mini = minis.current.find(m => m.id === id); if (mini) paint(mini); }
          else miniNodes.current.delete(id);
        }} type="button" className="living-fur-mini" style={{backgroundImage:`url(${furTexture})`}} aria-label={`Mini study buddy ${index + 1}: drag, arrow keys to move, Space to bounce`}
          onPointerDown={e => miniDown(e, id)} onPointerMove={moveMini} onPointerUp={releaseMini} onPointerCancel={releaseMini} onLostPointerCapture={releaseMini}
          onClick={e => { if (e.detail === 0) { const m = minis.current.find(m => m.id === id); if (m) { m.vy = -420; startAction.current(); } } }}
          onKeyDown={e => {
            const direction: Record<string, [number, number]> = { ArrowLeft: [-240, 0], ArrowRight: [240, 0], ArrowUp: [0, -420], ArrowDown: [0, 180], " ": [0, -420], Enter: [0, -420] };
            const v = direction[e.key], m = minis.current.find(m => m.id === id);
            if (!v || !m) return;
            e.preventDefault(); m.vx += v[0]; m.vy += v[1]; startAction.current();
          }}><span className="living-fur-mini-eyes" aria-hidden="true"><i/><i/></span></button>)}
        <span className="sr-only" role="status">{announcement}</span>
      </div>
      <div className="wrap footer-baseline">
        <span>© CORTEX · Academic project</span>
        <span>Built for engineering students</span>
        <a href="#top" onClick={onBackToTop}>Back to top <ArrowUp size={15} aria-hidden="true"/></a>
      </div>
    </footer>
  );
}
