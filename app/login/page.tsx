"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, ChevronDown, Eye, EyeOff, Lock } from "lucide-react";
import { CoinHRLoader } from "@/components/ui";

export default function Login() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || loading) return;

    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to sign in.");
      }

      if (typeof window !== "undefined" && data.token) {
        localStorage.setItem("auth_token", data.token);
      }
      setSuccess(true);
      setTimeout(() => {
        router.push(data.redirectTo || "/employee");
        router.refresh();
      }, 400);
    } catch (err: any) {
      setError(err.message || "Invalid credentials or network issue.");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (testEmail: string) => {
    setEmail(testEmail);
    setPassword("Password123!");
    setError(null);
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 grid lg:grid-cols-[1.3fr_1fr]">
      {/* Left Asymmetric Photo Panel */}
      <section className="relative hidden lg:block overflow-hidden bg-slate-900">
        <img
          src="/images/login-hero.jpg"
          alt="Team collaborating in a bright modern office"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        {/* Subtle warm dark-crimson gradient overlay for legibility */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#4c0519]/90 via-[#1f0a10]/30 to-black/25" />

        <div className="relative z-10 flex h-full flex-col justify-between p-10 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1.5 shadow-md">
              <img src="/logo.png" alt="CoinHR" className="h-full w-full object-contain" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">CoinHR</span>
          </div>

          <div className="max-w-lg space-y-3">
            <span className="inline-block rounded-full bg-[#e11d48] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white shadow-sm">
              People Operations
            </span>
            <h1 className="text-3xl font-semibold leading-snug tracking-tight text-white">
              Everything your team needs—attendance, leave, onboarding, and payroll—without the spreadsheets.
            </h1>
            <p className="text-sm text-white/80">
              Built for modern organizations to run daily HR operations effortlessly.
            </p>
          </div>
        </div>
      </section>

      {/* Right Clean Sign-In Panel */}
      <section className="flex flex-col justify-between bg-white px-6 py-8 sm:px-12 lg:px-14">
        {/* Top bar */}
        <div className="flex items-center justify-between lg:justify-end">
          <div className="flex items-center gap-2.5 lg:hidden">
            <img src="/logo.png" alt="CoinHR" className="h-8 w-8 rounded-lg object-contain" />
            <span className="text-lg font-bold tracking-tight text-slate-900">CoinHR</span>
          </div>
          <Link
            href="/register"
            className="text-xs font-medium text-slate-500 hover:text-[#e11d48] transition"
          >
            New company?{" "}
            <span className="font-semibold text-[#e11d48] underline underline-offset-4">
              Create workspace
            </span>
          </Link>
        </div>

        {/* Form Container */}
        <div className="mx-auto my-auto w-full max-w-[380px] py-8">
          <div className="mb-7">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Welcome back
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Sign in with your work email to access your portal.
            </p>
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#e11d48] mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="mb-5 flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Signed in. Redirecting to your workspace...</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700" htmlFor="email">
                Work email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#e11d48] focus:outline-none focus:ring-2 focus:ring-[#e11d48]/15 transition"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-700" htmlFor="pw">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-[#e11d48] hover:text-[#be123c] hover:underline underline-offset-4"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="pw"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#e11d48] focus:outline-none focus:ring-2 focus:ring-[#e11d48]/15 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !email || !password}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#ff4b2b] via-[#e11d48] to-[#be123c] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
            >
              {loading ? (
                <>
                  <CoinHRLoader size={16} variant="spin" className="text-white" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Subtle collapsible Demo Accounts */}
          <div className="mt-8 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={() => setShowDemo((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-medium text-slate-500 hover:text-[#e11d48] transition"
            >
              <span className="flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" />
                Quick demo accounts
              </span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showDemo ? "rotate-180" : ""}`} />
            </button>

            {showDemo && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[
                  { label: "Super Admin", mail: "superadmin@coinhr.com" },
                  { label: "Admin", mail: "aarav@acme.com" },
                  { label: "HR Manager", mail: "priya@acme.com" },
                  { label: "Employee", mail: "rohan@acme.com" },
                ].map((acc) => (
                  <button
                    key={acc.mail}
                    type="button"
                    onClick={() => handleQuickFill(acc.mail)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left hover:border-[#e11d48] transition"
                  >
                    <span className="block text-xs font-medium text-slate-900">{acc.label}</span>
                    <span className="block truncate text-[10px] text-slate-500">{acc.mail}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <p className="text-center lg:text-left text-[11px] text-slate-400">
          &copy; {new Date().getFullYear()} CoinHR · Secure Workforce Portal
        </p>
      </section>
    </div>
  );
}
