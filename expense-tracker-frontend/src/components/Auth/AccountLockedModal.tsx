import { useTranslation } from "../../hook/useTranslation";
import { getT } from "../../utils/i18n";
import { useEffect, useState } from "react";
import { Lock, LogIn } from "lucide-react";
import {
  ACCOUNT_LOCKED_EVENT,
  type AccountLockedEventDetail,
} from "../../events/authEvents";

export default function AccountLockedModal() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(
    t.common.yourAccountHasBeenLockedPlease,
  );

  useEffect(() => {
    const savedMessage = sessionStorage.getItem("account_locked_message");

    if (savedMessage) {
      setMessage(savedMessage);
      setOpen(true);
    }

    const handleAccountLocked = (event: Event) => {
      const customEvent = event as CustomEvent<AccountLockedEventDetail>;

      const eventMessage =
        customEvent.detail?.message ||
        getT().common.yourAccountHasBeenLockedPlease;

      setMessage(eventMessage);
      sessionStorage.setItem("account_locked_message", eventMessage);
      setOpen(true);
    };

    window.addEventListener(ACCOUNT_LOCKED_EVENT, handleAccountLocked);

    return () => {
      window.removeEventListener(ACCOUNT_LOCKED_EVENT, handleAccountLocked);
    };
  }, []);

  const handleBackToLogin = () => {
    sessionStorage.removeItem("account_locked_message");
    setOpen(false);
    window.location.href = "/login";
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-scrim px-4">
      <div className="w-full max-w-md rounded-lg border border-danger/40 bg-surface p-6 shadow-overlay">
        <div className="mb-4 flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-danger-soft">
            <Lock className="h-8 w-8 text-danger" />
          </div>
        </div>

        <h2 className="text-center text-xl font-medium text-ink">
          {t.authPage.accountLocked}
        </h2>

        <p className="mt-3 text-center text-sm leading-6 text-muted">
          {message}
        </p>

        <div className="mt-6 rounded-xl bg-danger-soft p-3 text-sm text-danger">
          {t.authPage.yourCurrentSessionHasEndedContact}
        </div>

        <button
          onClick={handleBackToLogin}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-danger px-4 py-3 text-sm font-normal text-on-primary transition hover:bg-danger/90"
        >
          <LogIn className="h-4 w-4" />
          {t.authPage.backToSignIn}
        </button>
      </div>
    </div>
  );
}
