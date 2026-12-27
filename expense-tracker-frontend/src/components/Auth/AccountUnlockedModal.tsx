import { useTranslation } from "../../hook/useTranslation";
import { getT } from "../../utils/i18n";
import { useEffect, useState } from "react";
import { CheckCircle2, LogIn, X } from "lucide-react";
import {
  ACCOUNT_UNLOCKED_EVENT,
  type AccountUnlockedEventDetail,
} from "../../events/authEvents";

export default function AccountUnlockedModal() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(
    t.common.yourAccountHasBeenUnlockedYou,
  );

  useEffect(() => {
    const savedMessage = sessionStorage.getItem("account_unlocked_message");

    if (savedMessage) {
      setMessage(savedMessage);
      setOpen(true);
    }

    const handleAccountUnlocked = (event: Event) => {
      const customEvent = event as CustomEvent<AccountUnlockedEventDetail>;

      const eventMessage =
        customEvent.detail?.message ||
        getT().common.yourAccountHasBeenUnlockedYou;

      setMessage(eventMessage);
      sessionStorage.setItem("account_unlocked_message", eventMessage);
      setOpen(true);
    };

    window.addEventListener(ACCOUNT_UNLOCKED_EVENT, handleAccountUnlocked);

    return () => {
      window.removeEventListener(ACCOUNT_UNLOCKED_EVENT, handleAccountUnlocked);
    };
  }, []);

  const handleClose = () => {
    sessionStorage.removeItem("account_unlocked_message");
    setOpen(false);
  };

  const handleGoToLogin = () => {
    sessionStorage.removeItem("account_unlocked_message");
    setOpen(false);
    window.location.href = "/login";
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-scrim px-4">
      <div className="w-full max-w-md rounded-lg border border-line bg-surface p-6 shadow-overlay">
        <div className="flex justify-end">
          <button
            onClick={handleClose}
            className="rounded-full p-1 text-muted transition hover:bg-subtle hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary-soft">
            <CheckCircle2 className="h-8 w-8 text-primary" />
          </div>
        </div>

        <h2 className="text-center text-xl font-medium text-ink">
          {t.authPage.accountUnlocked}
        </h2>

        <p className="mt-3 text-center text-sm leading-6 text-muted">
          {message}
        </p>

        <div className="mt-6 rounded-xl bg-primary-soft p-3 text-sm text-primary">
          {t.authPage.youCanSignInAgainAnd}
        </div>

        <button
          onClick={handleGoToLogin}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-normal text-on-primary transition hover:bg-primary"
        >
          <LogIn className="h-4 w-4" />
          {t.authPage.signInAgain}
        </button>
      </div>
    </div>
  );
}
