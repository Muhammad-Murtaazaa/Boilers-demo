"use client";

import { useEffect, useState } from "react";
import { Trash2, X } from "lucide-react";

/**
 * Per-record delete with a confirmation modal.
 *
 * Built for the shared-data demo: deleting a record applies for everyone,
 * so the confirm dialog always names the record and says so. Used by every
 * list that lets users create records (defect sweep, 2026-12-02).
 */
export default function DeleteButton({
  recordName,
  onDelete,
  iconOnly = false,
}: {
  /** Human name of the record, e.g. `expense — "Fuel for Chenab, Rs. 5,000"`. */
  recordName: string;
  onDelete: () => void;
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open ]);

  return (
    <>
      <button
        type="button"
        aria-label={`Delete ${recordName}`}
        title={`Delete ${recordName}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-3 rounded-full text-xs font-bold text-red-600 hover:bg-red-50 hover:border-red-200 border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
      >
        <Trash2 className="w-4 h-4 shrink-0" />
        {!iconOnly && <span>Delete</span>}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center px-3 py-6"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete"
        >
          <button
            aria-label="Cancel delete"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px] cursor-default"
          />
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden">
            <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
                  <Trash2 className="w-5 h-5" />
                </span>
                <h2 className="text-lg font-extrabold tracking-tight font-[family-name:var(--font-display)] text-gray-900">
                  Delete this record?
                </h2>
              </div>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-6 py-5">
              <p className="text-sm text-gray-600 leading-relaxed">
                Delete this {recordName}? This applies for everyone on the
                shared data — it cannot be undone.
              </p>
            </div>
            <div className="px-6 pb-6 flex items-center justify-end gap-2">
              <button
                onClick={() => setOpen(false)}
                className="min-h-[44px] px-4 rounded-full text-sm font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
              >
                Keep it
              </button>
              <button
                onClick={() => {
                  onDelete();
                  setOpen(false);
                }}
                className="min-h-[44px] px-4 rounded-full text-sm font-bold text-white bg-red-600 hover:bg-red-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                Yes, delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
