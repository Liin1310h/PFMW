import { useTranslation } from "../../hook/useTranslation";
import { getErrorMessage } from "../../utils/getErrorMessage";
import { useState, useEffect } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { login } from "../../services/authService";
import {
  getRoleFromToken,
  setToken,
  isAuthenticated,
} from "../../utils/authToken";
import { registerPushNotification } from "../../services/notification/pushService";
import { PasswordField, TextField } from "../../components/Auth/AuthFields";
import AuthShell from "../../components/Auth/AuthShell";

export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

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

  const isValidEmail = (value: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  };

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      setError(t.authPage.enterYourEmailAndPassword);
      return;
    }

    if (!isValidEmail(email.trim())) {
      setError(t.authPage.theEmailFormatIsNotValid);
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
      setError(
        getErrorMessage(err, t.authPage.theEmailOrPasswordIsIncorrect),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={t.authPage.login}
      error={error}
      submitting={loading}
      submitLabel={loading ? t.authPage.loggingIn : t.authPage.login}
      onSubmit={() => void handleLogin()}
      footer={
        <>
          {t.authPage.noAccount}{" "}
          <Link to="/register" className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
            {t.authPage.register}
          </Link>
        </>
      }
    >
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
          setError("");
        }}
      />
      <PasswordField
        label={t.authPage.password}
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
    </AuthShell>
  );
}
