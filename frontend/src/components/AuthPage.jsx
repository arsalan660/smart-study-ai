import { useState } from "react";
import { BookOpen, Loader2, UserCheck } from "lucide-react";
import { authAPI } from "../api/client";

const GUEST_EMAIL = "guest@smartstudy.ai";
const GUEST_PASSWORD = "GuestPassword123!";

export default function AuthPage({ onLoginSuccess }) {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (isRegister) {
        await authAPI.register(email.trim(), password);
      }
      const res = await authAPI.login(email.trim(), password);
      localStorage.setItem("token", res.data.access_token);
      onLoginSuccess();
    } catch (err) {
      const msg =
        err.response?.data?.detail || "Authentication failed. Check credentials.";
      setError(typeof msg === "string" ? msg : JSON.stringify(msg));
    } finally {
      setLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    setError("");
    setGuestLoading(true);

    try {
      // Try logging in directly as Guest first
      const res = await authAPI.login(GUEST_EMAIL, GUEST_PASSWORD);
      localStorage.setItem("token", res.data.access_token);
      onLoginSuccess();
    } catch {
      try {
        // If Guest account doesn't exist yet, create it then log in
        await authAPI.register(GUEST_EMAIL, GUEST_PASSWORD);
        const res = await authAPI.login(GUEST_EMAIL, GUEST_PASSWORD);
        localStorage.setItem("token", res.data.access_token);
        onLoginSuccess();
      } catch (err) {
        const msg =
          err.response?.data?.detail || "Guest login failed. Please try again.";
        setError(typeof msg === "string" ? msg : JSON.stringify(msg));
      }
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 bg-indigo-600 rounded-xl">
            <BookOpen className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Smart Study AI</h1>
            <p className="text-xs text-slate-400">
              AI Study Guides & Practice Quizzes
            </p>
          </div>
        </div>

        <h2 className="text-lg font-semibold mb-4">
          {isRegister ? "Create Student Account" : "Welcome Back"}
        </h2>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-slate-300 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="arsalan@example.com"
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-sm text-slate-300 mb-1">
              Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading || guestLoading}
            className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 font-medium flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {isRegister ? "Register & Sign In" : "Sign In"}
          </button>
        </form>

        {/* Divider */}
        <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
          <div className="flex-1 h-px bg-slate-800" />
          <span>OR</span>
          <div className="flex-1 h-px bg-slate-800" />
        </div>

        {/* Guest Mode Button */}
        <button
          type="button"
          onClick={handleGuestLogin}
          disabled={loading || guestLoading}
          className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
        >
          {guestLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Entering Guest Mode...
            </>
          ) : (
            <>
              <UserCheck className="w-4 h-4 text-emerald-400" /> Try as Guest (No Signup)
            </>
          )}
        </button>

        <p className="mt-5 text-center text-sm text-slate-400">
          {isRegister ? "Already have an account?" : "Don't have an account?"}{" "}
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setError("");
            }}
            className="text-indigo-400 hover:underline font-medium cursor-pointer"
          >
            {isRegister ? "Sign In" : "Register"}
          </button>
        </p>
      </div>
    </div>
  );
}