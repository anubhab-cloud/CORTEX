"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { usePathname } from "next/navigation";
import { api, message, ApiError, Snapshot, Models, Profile } from "@/lib/api";
import { ids } from "@/lib/sections";
import { Preferences } from "./preferences";
import { Account, PendingEmail } from "./account";
import { useLanguage } from "./language";
import "./entry.css";
import { AssistantHost } from "./assistant";
import { JourneyGuide } from "./journey-guide";

type Student = Snapshot & {
  profile: Profile;
  run: <T = void>(
    path: string,
    method?: string,
    data?: unknown,
  ) => Promise<T | undefined>;
  busy: boolean;
  logout: () => void;
  edit: () => void;
};
const Context = createContext<Student | null>(null);
export function useStudent() {
  const student = useContext(Context);
  if (!student) throw Error("Student workspace required");
  return student;
}
export function Gate({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path === "/") return <>{children}</>;
  if (
    !path.startsWith("/lab/") &&
    ![...ids, "assistant"].some((id) => path === "/" + id)
  )
    return <>{children}<JourneyGuide stage="guest" /></>;
  return <Protected>{children}</Protected>;
}
function Protected({ children }: { children: React.ReactNode }) {
  const [snapshot, set] = useState<Snapshot | null>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [editing, edit] = useState(false);
  const { change } = useLanguage();
  const owner = useRef<string | undefined>(undefined);
  const [identified, identify] = useState(false);
  const [unverified, setUnverified] = useState<Models["Account"] | null>(null);
  const awaitingEmail = useRef(false);
  const load = useCallback(async () => {
    try {
      const account = await api<Models["Account"]>(
        "/auth/me",
        "GET",
        undefined,
        owner.current,
      );
      owner.current = account.id;
      identify(true);
      if (account.email_verification_required) {
        awaitingEmail.current = true;
        setUnverified(account);
        set(null);
        return;
      }
      awaitingEmail.current = false;
      setUnverified(null);
      const read = <T,>(path: string) =>
        api<T>(path, "GET", undefined, account.id);
      const [profile, catalog, dashboard] = await Promise.all([
        read<Profile | null>("/profile"),
        read<Snapshot["catalog"]>("/catalog"),
        read<Snapshot["dashboard"]>("/dashboard"),
      ]);
      set({ account, profile, catalog, dashboard });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        awaitingEmail.current = false;
        setUnverified(null);
        set(null);
      } else fail(message(e));
    }
  }, []);
  useEffect(() => {
    const start = setTimeout(load, 0);
    const check = () => {
      if (owner.current)
        api<Models["Account"]>("/auth/me", "GET", undefined, owner.current)
          .then((account) => {
            if (account.email_verification_required) {
              awaitingEmail.current = true;
              setUnverified(account);
              set(null);
            } else if (awaitingEmail.current) void load();
          })
          .catch((e) => {
            if (e instanceof ApiError && e.status === 401) {
              awaitingEmail.current = false;
              setUnverified(null);
              set(null);
            }
          });
    };
    const timer = setInterval(check, 30000);
    window.addEventListener("focus", check);
    return () => {
      clearTimeout(start);
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [load]);
  const locale = snapshot?.profile?.locale;
  useEffect(() => {
    if (locale) change(locale);
  }, [locale, change]);
  const run = useCallback(
    async <T,>(path: string, method = "GET", data?: unknown) => {
      const write = method !== "GET";
      if (write) {
        wait(true);
        fail("");
      }
      try {
        const result = await api<T>(path, method, data, owner.current);
        if (path === "/settings/locale") {
          const locale = (result as Models["LocaleUpdate"]).locale;
          set((old) =>
            old?.profile
              ? { ...old, profile: { ...old.profile, locale } }
              : old,
          );
          return result;
        }
        if (path === "/auth/logout") {
          location.replace("/");
          return;
        }
        if (path === "/profile" || path === "/onboarding") {
          location.replace("/workspace");
          return;
        }
        if (write) {
          const dashboard = await api<Snapshot["dashboard"]>(
            "/dashboard",
            "GET",
            undefined,
            owner.current,
          );
          set((old) => (old ? { ...old, dashboard } : old));
        }
        return result;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) set(null);
        else fail(message(e));
      } finally {
        if (write) wait(false);
      }
    },
    [],
  );
  const logout = () => void run("/auth/logout", "POST");
  if (snapshot === undefined)
    return (
      <main className="entry">
        {error ? (
          <div role="alert">
            {error} <button onClick={() => location.reload()}>Retry</button>
          </div>
        ) : (
          <p role="status">Opening your workspace…</p>
        )}
      </main>
    );
  if (unverified) return <PendingEmail account={unverified} />;
  if (!snapshot) return <Account expired={identified} />;
  const { profile, catalog } = snapshot;
  if (!profile || editing)
    return (
      <Preferences
        initial={profile}
        cancel={() => edit(false)}
        catalog={catalog}
        save={(p) =>
          run(profile ? "/profile" : "/onboarding", profile ? "PUT" : "POST", p)
        }
        logout={logout}
        busy={busy}
        error={error}
      />
    );
  const progress = new Set((snapshot.dashboard.progress ?? []).filter((p) => !p.completed).map((p)=>p.topic_id));
  const nextTopic = snapshot.catalog.graph?.nodes?.find((node) => progress.has(node.id));
  const summary = snapshot.dashboard.summary;
  // Optional guide personalization must never prevent the study shell from opening.
  const guideStudy = summary && Number.isFinite(summary.completed) && Number.isFinite(summary.total) && Number.isFinite(profile.minutes)
    ? {completed: summary.completed, total: summary.total, minutes: profile.minutes, next: nextTopic ? {title: nextTopic.title, id: nextTopic.id} : undefined}
    : undefined;
  return (
    <Context.Provider
      value={{
        ...snapshot,
        profile,
        run,
        logout,
        edit: () => edit(true),
        busy,
      }}
    >
      {error && (
        <div role="alert" className="sticky top-0 z-50">
          {error} <button onClick={() => fail("")}>Dismiss</button>
        </div>
      )}
      <AssistantHost key={snapshot.account.id}>
        {children}
        <JourneyGuide key={snapshot.account.id} stage="workspace" study={guideStudy} />
      </AssistantHost>
    </Context.Provider>
  );
}
