import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface ModalPortalProps {
  children: ReactNode;
}

export default function ModalPortal({ children }: ModalPortalProps) {
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const target = document.getElementById("layout-main");

    setPortalTarget(target || document.body);
  }, []);

  if (!portalTarget) return null;

  return createPortal(children, portalTarget);
}
