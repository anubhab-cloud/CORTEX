"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { Camera, ImagePlus, LogOut, Settings, X } from "lucide-react";
import "./profile-avatar.css";

const avatarEvent = "cortex-profile-photo";
const keyFor = (account: string) => "cortex-avatar:" + account;
function readAvatar(account: string): string {
  try {
    const saved = localStorage.getItem(keyFor(account));
    return saved &&
      /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(saved) &&
      saved.length <= 250000
      ? saved
      : "";
  } catch {
    return "";
  }
}
function subscribe(notify: () => void) {
  window.addEventListener(avatarEvent, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(avatarEvent, notify);
    window.removeEventListener("storage", notify);
  };
}
function useAvatar(account: string) {
  return useSyncExternalStore(
    subscribe,
    () => readAvatar(account),
    () => "",
  );
}
function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => Array.from(word)[0] ?? "")
      .join("")
      .toLocaleUpperCase() || "C"
  );
}
function Avatar({
  name,
  photo,
  className = "",
}: {
  name: string;
  photo: string;
  className?: string;
}) {
  return (
    <span
      className={"profile-avatar-image " + className}
      aria-hidden="true"
      style={photo ? { backgroundImage: `url("${photo}")` } : undefined}
    >
      {photo ? "" : initials(name)}
    </span>
  );
}
export function ProfileAvatar({
  account,
  name,
  className = "",
}: {
  account: string;
  name: string;
  className?: string;
}) {
  const photo = useAvatar(account);
  return <Avatar name={name} photo={photo} className={className} />;
}
async function preparePhoto(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw Error("Choose a JPG, PNG or WebP image under 5 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    if (
      !bitmap.width ||
      !bitmap.height ||
      bitmap.width * bitmap.height > 24_000_000
    )
      throw Error("Choose an image no larger than 24 megapixels.");
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context)
      throw Error("Image processing isn't available in this browser.");
    const size = Math.min(bitmap.width, bitmap.height);
    context.drawImage(
      bitmap,
      (bitmap.width - size) / 2,
      (bitmap.height - size) / 2,
      size,
      size,
      0,
      0,
      256,
      256,
    );
    const result = canvas.toDataURL("image/webp", 0.83);
    if (result.length > 250000)
      throw Error(
        "This photo is too large after resizing. Try a smaller image.",
      );
    return result;
  } finally {
    bitmap.close();
  }
}
export function ProfilePhotoControls({
  account,
  name,
  studentLine,
}: {
  account: string;
  name: string;
  studentLine: string;
}) {
  const photo = useAvatar(account);
  const picker = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  async function select(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    setNotice("");
    try {
      localStorage.setItem(keyFor(account), await preparePhoto(file));
      window.dispatchEvent(new Event(avatarEvent));
      setNotice("Photo saved on this device.");
    } catch (e) {
      setNotice(
        e instanceof Error
          ? e.message
          : "Couldn't save the photo. Try a smaller image.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="photo-controls" id="profile-photo">
      <div className="photo-ring">
        <Avatar name={name} photo={photo} className="profile-avatar-large" />
      </div>
      <h2>{name}</h2>
      <p>{studentLine}</p>
      <div className="settings-photo-actions">
        <input
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-label="Profile photo file"
          onChange={(e) => {
            void select(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={camera}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="user"
          className="sr-only"
          tabIndex={-1}
          aria-label="Capture profile photo"
          onChange={(e) => {
            void select(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="settings-pill"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          <ImagePlus size={16} /> Upload
        </button>
        <button
          type="button"
          className="settings-pill"
          disabled={busy}
          onClick={() => camera.current?.click()}
        >
          <Camera size={16} /> Snap
        </button>
        <button
          type="button"
          className="settings-pill"
          disabled={!photo || busy}
          onClick={() => {
            try {
              localStorage.removeItem(keyFor(account));
              window.dispatchEvent(new Event(avatarEvent));
              setNotice("Photo removed from this device.");
            } catch {
              setNotice("Couldn't remove the photo. Try again.");
            }
          }}
        >
          <X size={16} /> Remove
        </button>
      </div>
      <p className="settings-photo-note">
        Optional profile photo · saved on this browser only.
      </p>
      <p role="status" className="settings-photo-status">
        {busy ? "Preparing photo…" : notice}
      </p>
    </div>
  );
}
export function AccountMenu({
  account,
  name,
  email,
  onLogout,
  busy,
}: {
  account: string;
  name: string;
  email: string;
  onLogout: () => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null),
    region = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!region.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div
      className="profile-menu-wrap"
      ref={region}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setOpen(false);
      }}
    >
      <button
        type="button"
        ref={button}
        aria-label="Open account menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className="profile profile-menu-trigger"
        onClick={() => setOpen((v) => !v)}
      >
        <ProfileAvatar account={account} name={name} />
      </button>
      {open && (
        <div
          className="profile-menu-panel"
          id={id}
          role="region"
          aria-label="Account menu"
        >
          <div className="profile-menu-identity">
            <ProfileAvatar account={account} name={name} />
            <div>
              <strong>{name}</strong>
              <small>{email}</small>
            </div>
          </div>
          <Link href="/settings" onClick={() => setOpen(false)}>
            <Settings size={18} /> Account settings
          </Link>
          <Link href="/settings#profile-photo" onClick={() => setOpen(false)}>
            <ImagePlus size={18} /> Change profile photo
          </Link>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
          >
            <LogOut size={18} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
