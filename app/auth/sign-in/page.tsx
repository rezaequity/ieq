"use client";

import { useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/BrandLogo";

export default function SignInPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      const endpoint =
        mode === "signin" ? "/api/auth/sign-in/email" : "/api/auth/sign-up/email";
      const payload =
        mode === "signin" ? { email, password } : { email, password, name: name || email };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setMessage(
          mode === "signin"
            ? "Signed in successfully. Redirecting..."
            : "Account created with Viewer role. Redirecting..."
        );
        window.location.href = "/";
      } else {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        setMessage(err.message ?? "Authentication request failed. Check credentials and try again.");
      }
    } catch {
      setMessage("Unable to reach authentication service.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-xl border border-[#E6ECF5] bg-white p-6">
      <div className="flex items-center gap-2.5">
        <BrandLogo size={32} />
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
            Better Auth · RBAC Access
          </div>
          <h1 className="text-[17px] font-semibold text-[#0B1221]">
            {mode === "signin" ? "Masuk ke Indonesia Equity Intelligence" : "Buat Akun Riset / Investor"}
          </h1>
        </div>
      </div>
      <p className="mt-2 text-[12px] text-[#64748B]">
        Tidak ada password default hardcoded. Akun baru otomatis dimulai dengan role <code className="font-mono text-[#0B1221]">viewer</code> dengan isolasi penuh untuk Watchlist, Catatan Riset, dan Valuasi pribadi.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-[12px]">
        {mode === "signup" && (
          <div>
            <label className="block font-medium text-[#0B1221]">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 h-9 w-full rounded border border-[#CBD5E1] px-3 focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        )}
        <div>
          <label className="block font-medium text-[#0B1221]">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 h-9 w-full rounded border border-[#CBD5E1] px-3 focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <div>
          <label className="block font-medium text-[#0B1221]">
            {mode === "signup" ? "Password (min 8 chars)" : "Password"}
          </label>
          <input
            type="password"
            required
            minLength={mode === "signup" ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 h-9 w-full rounded border border-[#CBD5E1] px-3 focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        {message && (
          <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2 text-[12px] text-[#1E293B]">
            {message}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="h-9 w-full rounded bg-[#0B1221] font-medium text-white hover:bg-[#1E293B] disabled:opacity-50"
        >
          {submitting ? "Please wait..." : mode === "signin" ? "Sign In" : "Create Account"}
        </button>
      </form>

      <div className="mt-4 flex items-center justify-between border-t border-[#E6ECF5] pt-3 text-[12px]">
        <button
          type="button"
          onClick={() => setMode((m) => (m === "signin" ? "signup" : "signin"))}
          className="font-medium text-[#2563EB] hover:underline"
        >
          {mode === "signin" ? "Need an account? Sign up" : "Already registered? Sign in"}
        </button>
        <Link href="/" className="text-[#64748B] hover:text-[#0B1221]">
          Back to Home
        </Link>
      </div>
    </div>
  );
}
