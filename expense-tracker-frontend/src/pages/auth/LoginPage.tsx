import { useState, useEffect } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { login } from "../../services/authService";
import {
  getRoleFromToken,
  setToken,
  isAuthenticated,
} from "../../utils/authToken";
import { registerPushNotification } from "../../services/notification/pushService";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  PiggyBank,
  ShieldCheck,
  Sparkles,
  WalletCards,
} from "lucide-react";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isAuthenticated()) {
      const params = new URLSearchParams(location.search);
      const redirect =
        params.get("redirect") ||
        sessionStorage.getItem("pendingRedirect") ||
        "/dashboard";

      sessionStorage.removeItem("pendingRedirect");

      navigate(redirect.startsWith("/") ? redirect : "/dashboard", {
        replace: true,
      });
    }
  }, [location, navigate]);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      setError("Vui lòng nhập email và mật khẩu");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const data = await login(email.trim(), password);
      setToken(data.token);

      const params = new URLSearchParams(location.search);
      let redirect =
        params.get("redirect") ||
        sessionStorage.getItem("pendingRedirect") ||
        "/dashboard";

      sessionStorage.removeItem("pendingRedirect");

      try {
        await registerPushNotification();
      } catch (error) {
        console.log("Push notification register fail:", error);
      }

      if (!redirect.startsWith("/")) {
        redirect = "/dashboard";
      }

      const role = getRoleFromToken(data.token);

      if (role === "Admin") {
        navigate("/admin/dashboard", { replace: true });
      } else {
        navigate(redirect, { replace: true });
      }
    } catch (err) {
      console.log(err);
      setError("Email hoặc mật khẩu không chính xác");
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      handleLogin();
    }
  };

  return (
    <div
      className="min-h-screen relative overflow-hidden
      bg-[#F4E7C5]
      dark:bg-[#1C2A20]
      font-sans"
    >
      {/* Background decor */}
      <div className="pointer-events-none absolute -top-40 -right-32 h-[520px] w-[520px] rounded-full bg-[#D6B56D]/35 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-44 -left-32 h-[560px] w-[560px] rounded-full bg-[#6F8F72]/30 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 left-1/2 h-[360px] w-[360px] rounded-full bg-[#C86B3C]/16 blur-3xl" />

      <div className="pointer-events-none absolute inset-0 opacity-[0.08] bg-[radial-gradient(circle_at_1px_1px,#263B2B_1px,transparent_0)] [background-size:18px_18px]" />

      <main className="relative z-10 min-h-screen grid grid-cols-1 lg:grid-cols-[1.05fr_.95fr]">
        {/* Left brand section */}
        <section className="hidden lg:flex flex-col justify-between p-10 xl:p-14">
          <div>
            <div className="inline-flex items-center gap-3 rounded-3xl bg-[#263B2B] text-[#F4E7C5] px-5 py-3 shadow-[0_18px_45px_rgba(38,59,43,0.22)]">
              <div className="h-11 w-11 rounded-2xl bg-[#C86B3C] flex items-center justify-center">
                <PiggyBank size={23} />
              </div>

              <div>
                <p className="text-lg font-black tracking-tight">
                  FINANCE FLOW
                </p>
                <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#D6B56D]">
                  Expense Tracker
                </p>
              </div>
            </div>

            <div className="mt-16 max-w-xl">
              <p className="text-[10px] font-black uppercase tracking-[0.28em] text-[#6F8F72]">
                Smart personal finance
              </p>

              <h1 className="mt-4 text-5xl xl:text-6xl font-black leading-[0.95] tracking-tight text-[#263B2B]">
                Quản lý chi tiêu rõ ràng hơn mỗi ngày.
              </h1>

              <p className="mt-6 text-base font-semibold leading-relaxed text-[#7A6F45] max-w-lg">
                Theo dõi giao dịch, ngân sách, khoản vay và phân tích thói quen
                chi tiêu trong một giao diện gọn gàng, nhất quán.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 max-w-2xl">
            <div
              className="rounded-[2rem] bg-[#FFF9E8]/85
              border border-[#D6B56D]/40
              shadow-[0_14px_35px_rgba(38,59,43,0.06)]
              p-5"
            >
              <WalletCards className="text-[#C86B3C]" size={24} />
              <p className="mt-4 text-sm font-black text-[#263B2B]">
                Theo dõi ví
              </p>
              <p className="mt-1 text-xs font-semibold text-[#7A6F45]">
                Quản lý số dư và tài khoản.
              </p>
            </div>

            <div
              className="rounded-[2rem] bg-[#FFF9E8]/85
              border border-[#D6B56D]/40
              shadow-[0_14px_35px_rgba(38,59,43,0.06)]
              p-5"
            >
              <Sparkles className="text-[#6F8F72]" size={24} />
              <p className="mt-4 text-sm font-black text-[#263B2B]">
                AI phân loại
              </p>
              <p className="mt-1 text-xs font-semibold text-[#7A6F45]">
                Gợi ý category tự động.
              </p>
            </div>

            <div
              className="rounded-[2rem] bg-[#FFF9E8]/85
              border border-[#D6B56D]/40
              shadow-[0_14px_35px_rgba(38,59,43,0.06)]
              p-5"
            >
              <ShieldCheck className="text-[#5F8A8B]" size={24} />
              <p className="mt-4 text-sm font-black text-[#263B2B]">
                Bảo mật
              </p>
              <p className="mt-1 text-xs font-semibold text-[#7A6F45]">
                Dữ liệu cá nhân riêng tư.
              </p>
            </div>
          </div>
        </section>

        {/* Right login section */}
        <section className="flex items-center justify-center p-5 sm:p-8 lg:p-10">
          <div
            className="relative w-full max-w-[460px] overflow-hidden
            rounded-[2.5rem]
            bg-[#FFF9E8]/90 dark:bg-[#263B2B]/85
            border border-[#D6B56D]/50 dark:border-[#F4E7C5]/10
            shadow-[0_30px_90px_rgba(38,59,43,0.22)]
            backdrop-blur-xl
            p-6 sm:p-8"
          >
            <div className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[#D6B56D]/24 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-[#C86B3C]/14 blur-3xl" />

            <div className="relative z-10">
              {/* Mobile logo */}
              <div className="lg:hidden mb-7 flex items-center justify-center">
                <div className="inline-flex items-center gap-3 rounded-3xl bg-[#263B2B] text-[#F4E7C5] px-5 py-3 shadow-[0_18px_45px_rgba(38,59,43,0.22)]">
                  <div className="h-10 w-10 rounded-2xl bg-[#C86B3C] flex items-center justify-center">
                    <PiggyBank size={21} />
                  </div>

                  <div>
                    <p className="text-base font-black tracking-tight">
                      FINANCE FLOW
                    </p>
                    <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#D6B56D]">
                      Expense Tracker
                    </p>
                  </div>
                </div>
              </div>

              <div className="text-center">
                <p className="text-[10px] font-black uppercase tracking-[0.25em] text-[#6F8F72] dark:text-[#D6B56D]">
                  Welcome back
                </p>

                <h2 className="mt-2 text-3xl font-black tracking-tight text-[#263B2B] dark:text-[#F4E7C5]">
                  Đăng nhập
                </h2>

                <p className="mt-2 text-sm font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/60">
                  Tiếp tục quản lý tài chính cá nhân của bạn.
                </p>
              </div>

              {error && (
                <div
                  className="mt-6 rounded-2xl
                  bg-[#C86B3C]/12 border border-[#C86B3C]/25
                  text-[#C86B3C]
                  px-4 py-3 text-xs font-bold text-center"
                >
                  {error}
                </div>
              )}

              <div className="mt-7 space-y-4">
                {/* Email */}
                <div>
                  <label className="ml-2 text-[10px] font-black uppercase tracking-widest text-[#6F8F72] dark:text-[#D6B56D]">
                    Email
                  </label>

                  <div
                    className="mt-2 flex items-center gap-3 rounded-2xl
                    bg-[#F4E7C5]/70 dark:bg-[#F4E7C5]/10
                    border border-[#D6B56D]/40 dark:border-[#F4E7C5]/10
                    px-4 py-3
                    focus-within:ring-2 focus-within:ring-[#C86B3C]/25
                    transition-all"
                  >
                    <Mail size={18} className="text-[#6F8F72] shrink-0" />

                    <input
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="user@example.com"
                      className="w-full bg-transparent outline-none border-none
                      text-sm font-bold text-[#263B2B] dark:text-[#F4E7C5]
                      placeholder:text-[#8B7A4B]/55 dark:placeholder:text-[#F4E7C5]/35"
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <label className="ml-2 text-[10px] font-black uppercase tracking-widest text-[#6F8F72] dark:text-[#D6B56D]">
                    Password
                  </label>

                  <div
                    className="mt-2 flex items-center gap-3 rounded-2xl
                    bg-[#F4E7C5]/70 dark:bg-[#F4E7C5]/10
                    border border-[#D6B56D]/40 dark:border-[#F4E7C5]/10
                    px-4 py-3
                    focus-within:ring-2 focus-within:ring-[#C86B3C]/25
                    transition-all"
                  >
                    <LockKeyhole
                      size={18}
                      className="text-[#C86B3C] shrink-0"
                    />

                    <input
                      value={password}
                      type={showPassword ? "text" : "password"}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="••••••••"
                      className="w-full bg-transparent outline-none border-none
                      text-sm font-bold text-[#263B2B] dark:text-[#F4E7C5]
                      placeholder:text-[#8B7A4B]/55 dark:placeholder:text-[#F4E7C5]/35"
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="shrink-0 text-[#7A6F45] hover:text-[#C86B3C] dark:text-[#F4E7C5]/60 dark:hover:text-[#D6B56D] transition-colors"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs font-bold text-[#7A6F45] dark:text-[#F4E7C5]/60">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-[#D6B56D] accent-[#C86B3C]"
                  />
                  Remember me
                </label>

                <button
                  type="button"
                  className="text-xs font-black text-[#C86B3C] hover:text-[#9F4D2E] hover:underline"
                >
                  Forgot password?
                </button>
              </div>

              <button
                onClick={handleLogin}
                disabled={loading}
                className="mt-7 w-full rounded-2xl
                bg-[#C86B3C] hover:bg-[#9F4D2E]
                text-[#FFF4D8]
                p-4
                font-black text-xs uppercase tracking-[0.18em]
                shadow-[0_18px_45px_rgba(200,107,60,0.24)]
                transition-all active:scale-[0.98]
                disabled:opacity-60 disabled:cursor-not-allowed
                flex items-center justify-center gap-2"
              >
                {loading ? "Đang xử lý..." : "Đăng nhập"}
                {!loading && <ArrowRight size={16} />}
              </button>

              <p className="mt-6 text-center text-sm font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/60">
                Chưa có tài khoản?{" "}
                <Link
                  to="/register"
                  className="font-black text-[#C86B3C] hover:text-[#9F4D2E] hover:underline"
                >
                  Đăng ký
                </Link>
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}