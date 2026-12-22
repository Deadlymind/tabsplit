"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Small buttons beside the one that closes. */
  tools?: ReactNode;
  /** Buttons that stay in sight below the content. */
  footer?: ReactNode;
  wide?: boolean;
  /** The window has keys of its own. Otherwise those of the page rest while it is open. */
  commands?: boolean;
  className?: string;
}

/** A window in front of the page, and a sheet from the bottom edge on a phone. It is open as long as it is rendered. */
export function Dialog({ title, onClose, children, tools, footer, wide, commands, className = "" }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    const before = document.activeElement;
    element.showModal();
    // A field to write in first says so itself. Otherwise reading begins at the title, not at the button that closes.
    (element.querySelector<HTMLElement>("[data-autofocus]") ?? element.querySelector<HTMLElement>("h2"))?.focus();
    return () => {
      element.close();
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      data-commands={commands ? "" : undefined}
      aria-labelledby={heading}
      className={`dialog ${wide ? "dialog-wide" : ""} ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // The dialog itself is only hit outside of its content, on the darkened page.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-head">
          <h2 id={heading} tabIndex={-1}>
            {title}
          </h2>
          <div className="dialog-tools">
            {tools}
            <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
              <X size={21} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </dialog>
  );
}
