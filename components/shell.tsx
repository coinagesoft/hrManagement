"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Camera, Trash2, X } from "lucide-react";
import { RoleProvider } from "@/lib/role";

const NAV = {
  super: [
    ["Dashboard", "/super"],
    ["Companies", "/super/companies"],
  ],
  admin: [
    ["Dashboard", "/admin"],
    ["Employees", "/admin/employees"],
    ["Attendance & Calendar", "/admin/attendance"],
    ["Leaves & WFH", "/admin/leaves"],
    ["Documents", "/admin/documents"],
    ["Messages", "/admin/messages"],
    ["Settings", "/admin/settings"],
  ],
  hr: [
    ["Dashboard", "/hr"],
    ["Employees", "/hr/employees"],
    ["Attendance & Calendar", "/hr/attendance"],
    ["Leaves & WFH", "/hr/leaves"],
    ["Documents", "/hr/documents"],
    ["Payroll", "/hr/payroll"],
    ["Messages", "/hr/messages"],
  ],
  employee: [
    ["Home", "/employee"],
    ["Onboarding", "/employee/onboarding"],
    ["Attendance", "/employee/attendance"],
    ["Leave", "/employee/leave"],
    ["Calendar", "/employee/calendar"],
    ["Documents", "/employee/documents"],
    ["Payslips", "/employee/payslips"],
    ["Messages", "/employee/messages"],
  ],
} as const;

export type Role = keyof typeof NAV;

const WHO: Record<Role, { name: string; sub: string }> = {
  super: { name: "Platform owner", sub: "Super Admin" },
  admin: { name: "Aarav Sharma", sub: "Administrator" },
  hr: { name: "Priya Deshmukh", sub: "HR Manager" },
  employee: { name: "Rohan Patil", sub: "Employee" },
};

interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  companyName?: string;
  title?: string;
  avatarUrl?: string | null;
  dateOfBirth?: string | null;
}

export function Shell({ role, children }: { role: Role; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [todayStr, setTodayStr] = useState("Tue, 17 Nov 2026");
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [dobInput, setDobInput] = useState("");

  useEffect(() => {
    // Intercept client-side fetch calls to automatically attach Bearer token if stored
    if (typeof window !== "undefined" && !(window as any).__auth_fetch_patched) {
      (window as any).__auth_fetch_patched = true;
      const originalFetch = window.fetch;
      window.fetch = async function (input: RequestInfo | URL, init?: RequestInit) {
        const token = localStorage.getItem("auth_token");
        if (token) {
          init = init || {};
          const headers = new Headers(init.headers || {});
          if (!headers.has("Authorization") && !headers.has("authorization")) {
            headers.set("Authorization", `Bearer ${token}`);
          }
          init.headers = headers;
        }
        return originalFetch(input, init);
      };
    }

    setTodayStr(
      new Date().toLocaleDateString("en-US", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    );

    const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
    if (typeof window !== "undefined") {
      try {
        const cached = sessionStorage.getItem("coinhr_me_user");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && parsed.role === role) setUser(parsed);
        }
      } catch {}
    }
    fetch("/api/auth/me", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.authenticated && data?.user) {
          setUser(data.user);
          try {
            sessionStorage.setItem("coinhr_me_user", JSON.stringify(data.user));
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  const handleSignOut = async () => {
    setLoggingOut(true);
    try {
      if (typeof window !== "undefined") {
        localStorage.removeItem("auth_token");
        sessionStorage.removeItem("coinhr_me_user");
      }
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    router.push("/login");
    router.refresh();
  };

  const defaultWho = WHO[role] || WHO.employee;
  const displayName = user?.name || defaultWho.name;
  const displaySub = user
    ? `${user.title || user.role.toUpperCase()}`
    : defaultWho.sub;

  const initials = displayName
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const openProfileModal = () => {
    setDobInput(user?.dateOfBirth || "");
    setProfileModalOpen(true);
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      alert("Image must be under 4 MB");
      return;
    }
    setSavingProfile(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarUrl: dataUrl }),
      });
      const json = await res.json();
      if (json?.success && user) {
        const updated = { ...user, avatarUrl: json.avatarUrl };
        setUser(updated);
        try {
          sessionStorage.setItem("coinhr_me_user", JSON.stringify(updated));
        } catch {}
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile/avatar", { method: "DELETE" });
      const json = await res.json();
      if (json?.success && user) {
        const updated = { ...user, avatarUrl: null };
        setUser(updated);
        try {
          sessionStorage.setItem("coinhr_me_user", JSON.stringify(updated));
        } catch {}
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveDob = async () => {
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dateOfBirth: dobInput || null }),
      });
      const json = await res.json();
      if (json?.success && user) {
        const updated = { ...user, dateOfBirth: dobInput || null };
        setUser(updated);
        try {
          sessionStorage.setItem("coinhr_me_user", JSON.stringify(updated));
        } catch {}
        setProfileModalOpen(false);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const roleNav = NAV[role] || NAV.employee;

  return (
    <RoleProvider value={role}>
      <div className="min-h-screen md:grid md:grid-cols-[232px_1fr]">
      <aside className="flex flex-col border-b border-line bg-white md:sticky md:top-0 md:h-screen md:border-b-0 md:border-r">
        <div className="flex items-center gap-2.5 px-5 py-4">
          <img
            src="/logo.png"
            alt="CoinHR"
            className="h-8 w-8 rounded-lg object-contain bg-white shadow-xs ring-1 ring-black/5"
          />
          <span className="text-base font-bold tracking-tight text-ink">CoinHR</span>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:pb-0">
          {roleNav.map(([label, href]) => {
            const on = path === href || (href.split("/").length > 2 && path.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                aria-current={on ? "page" : undefined}
                className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${
                  on ? "bg-pine-soft text-pine" : "text-mute hover:bg-canvas hover:text-ink"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden border-t border-line p-4 text-xs text-mute md:block">
          <p className="mb-2 font-medium text-ink">Preview as</p>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {(["super", "admin", "hr", "employee"] as Role[]).map((r) => (
              <Link
                key={r}
                href={NAV[r][0][1]}
                className={r === role ? "font-medium text-pine" : "hover:text-ink"}
              >
                {r === "super" ? "Super Admin" : r === "hr" ? "HR" : r[0].toUpperCase() + r.slice(1)}
              </Link>
            ))}
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between border-b border-line bg-white px-6 py-3">
          <p className="text-sm text-mute">{todayStr}</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openProfileModal}
              title="Edit profile picture"
              className="group relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200 transition hover:ring-pine"
            >
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-xs font-semibold text-slate-700">{initials}</span>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-slate-900/45 opacity-0 transition group-hover:opacity-100">
                <Camera className="h-3.5 w-3.5 text-white" />
              </span>
            </button>
            <div className="text-right">
              <p className="text-sm font-medium leading-tight">{displayName}</p>
              <p className="text-xs text-mute">{displaySub}</p>
            </div>
            <button
              onClick={handleSignOut}
              disabled={loggingOut}
              className="btn-ghost btn-sm cursor-pointer"
            >
              {loggingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl p-6">{children}</main>
      </div>

      {/* Edit Profile Picture & Details Modal */}
      {profileModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setProfileModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Your Profile</h3>
                <p className="text-xs text-slate-500">{displayName}</p>
              </div>
              <button
                onClick={() => setProfileModalOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-3 py-2">
              <div className="relative h-24 w-24 overflow-hidden rounded-full bg-slate-100 ring-2 ring-slate-200 flex items-center justify-center">
                {user?.avatarUrl ? (
                  <img src={user.avatarUrl} alt={displayName} className="h-full w-full object-cover" />
                ) : (
                  <span className="text-xl font-bold text-slate-600">{initials}</span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-pine px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 transition">
                  <Camera className="h-3.5 w-3.5" />
                  <span>{savingProfile ? "Uploading..." : user?.avatarUrl ? "Change Photo" : "Upload Photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={savingProfile}
                    className="hidden"
                    onChange={handleAvatarFile}
                  />
                </label>

                {user?.avatarUrl && (
                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={handleRemoveAvatar}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 border-t border-slate-100 pt-4 space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Date of Birth (for team birthday celebrations)
              </label>
              <input
                type="date"
                className="field text-xs"
                value={dobInput}
                onChange={(e) => setDobInput(e.target.value)}
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                disabled={savingProfile}
                onClick={handleSaveDob}
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {savingProfile ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  </RoleProvider>
  );
}

export default Shell;
