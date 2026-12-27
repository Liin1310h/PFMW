import { useTranslation } from "../../hook/useTranslation";
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { register } from "../../services/authService";
import { PasswordField, TextField } from "../../components/Auth/AuthFields";
import AuthShell from "../../components/Auth/AuthShell";

export default function RegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleRegister = async () => {
    if (!fullName.trim() || !email.trim() || !password.trim()) {
      setError(t.authPage.fillInAllTheFields);
      return;
    }

    if (password.trim().length < 6) {
      setError(t.authPage.thePasswordMustHaveAtLeast);
      return;
    }

    try {
      setLoading(true);
      setError("");

      await register(email.trim(), password, fullName.trim());

      navigate("/login", { replace: true });
    } catch (err: any) {
      console.error(err);
      setError(
        err?.response?.data?.message ||
          err?.message ||
          t.authPage.couldNotSignUpPleaseTry,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={t.authPage.createAccount}
      error={error}
      submitting={loading}
      submitLabel={loading ? t.authPage.creating : t.authPage.createAccount}
      onSubmit={() => void handleRegister()}
      footer={
        <>
          {t.authPage.hasAccount}{" "}
          <Link to="/login" className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
            {t.authPage.login}
          </Link>
        </>
      }
    >
      <TextField
        label={t.authPage.fullName}
        autoComplete="name"
        value={fullName}
        onChange={(event) => setFullName(event.target.value)}
      />
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <PasswordField
        label={t.authPage.newPassword}
        autoComplete="new-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
    </AuthShell>
  );
}
