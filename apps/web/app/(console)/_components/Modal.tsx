"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Shared console modal shell (audit D-04): Escape + backdrop-click close,
// role="dialog" aria-modal, focus moves to the first field on open, Tab is
// trapped inside the panel, and focus returns to the opener on close.
// Pages keep their own panel markup/styling via panelClassName; render this
// only while the modal is open.
// Stack of open modals: only the topmost answers Escape/Tab, so a photo
// lightbox opened inside a review modal closes alone.
const modalStack: symbol[] = [];

export default function Modal({
  label,
  labelledBy,
  describedBy,
  onClose,
  onSubmit,
  backdropClassName = "fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4",
  panelClassName,
  children,
}: {
  label: string;
  /** Id of the visible heading inside the panel; preferred over aria-label. */
  labelledBy?: string;
  /** Id of descriptive text inside the panel (e.g. a summary or error). */
  describedBy?: string;
  onClose: () => void;
  /** Enter inside a text/number/date input submits (S8). */
  onSubmit?: () => void;
  backdropClassName?: string;
  panelClassName: string;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const id = Symbol("modal");
    modalStack.push(id);
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (panel) {
      const firstField = panel.querySelector<HTMLElement>(
        "input:not([type='hidden']):not([disabled]), select:not([disabled]), textarea:not([disabled])"
      );
      const firstFocusable = panel.querySelector<HTMLElement>(
        "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"
      );
      (firstField ?? firstFocusable ?? panel).focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== id) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"
        )
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0] as HTMLElement;
      const last = focusables[focusables.length - 1] as HTMLElement;
      // Focus already outside the panel (body after a remount/click):
      // pull it back in instead of letting Tab walk the page behind.
      if (!panelRef.current.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      const i = modalStack.indexOf(id);
      if (i >= 0) modalStack.splice(i, 1);
      document.removeEventListener("keydown", onKeyDown, true);
      // Restore focus to the opener. If it was remounted away while the
      // modal was open (e.g. an approvals row moving sections), focusing
      // the detached node would drop focus to <body> and restart Tab at
      // the brand — land on the main landmark instead.
      if (previouslyFocused?.isConnected) {
        previouslyFocused.focus?.();
      } else {
        document
          .querySelector<HTMLElement>("#main-content, main[tabindex]")
          ?.focus?.();
      }
    };
  }, []);

  return (
    <div
      className={backdropClassName}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={panelClassName}
        onKeyDown={(e) => {
          if (!onSubmit || e.key !== "Enter" || e.defaultPrevented) return;
          const t = e.target as HTMLElement;
          if (
            t.tagName === "INPUT" &&
            !["checkbox", "radio", "file", "button", "submit"].includes(
              (t as HTMLInputElement).type
            )
          ) {
            e.preventDefault();
            onSubmit();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
