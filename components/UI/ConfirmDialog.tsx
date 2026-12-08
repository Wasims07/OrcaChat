"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

type ConfirmDialogProps = {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
};

export default function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  onCancel,
  danger = false,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onCancel();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onCancel();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 md:justify-start md:pl-[300px]"
      onClick={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-sm rounded-md border border-[#333333] bg-[#121212] p-6 shadow-2xl animate-in slide-in-from-left-4 duration-200 md:ml-4"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[17px] font-semibold text-[#f5f5f5]">{title}</h3>
          <button
            onClick={onCancel}
            className="rounded-md p-1 text-[#9a9a9a] hover:bg-[#242424] hover:text-[#d4d4d4] transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Message */}
        <p className="text-[14px] text-[#9a9a9a] leading-relaxed">{message}</p>

        {/* Buttons */}
        <div className="mt-6 flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 rounded-md border border-[#333333] bg-[#242424] px-4 py-2.5 text-[14px] font-medium text-[#9a9a9a] transition hover:bg-[#333333] hover:text-[#d4d4d4]"
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 rounded-md px-4 py-2.5 text-[14px] font-medium text-white transition ${
              danger
                ? "bg-[#2f2f2f] hover:bg-[#3a3a3a]"
                : "bg-[#3a3a3a] dc-l-ab hover:bg-[#4a4a4a] dc-l-abh"
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}