import { useTranslation } from "../../hook/useTranslation";
import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type InputHTMLAttributes } from "react";

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export function TextField({ label, ...props }: Props) {
  const id = useId();

  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input id={id} {...props} className="field mt-1.5" />
    </div>
  );
}

export function PasswordField({ label, ...props }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          {...props}
          type={visible ? "text" : "password"}
          className="field pr-12"
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? t.authPage.hide : t.authPage.show}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted hover:text-ink"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}
