"use client";

import { useState } from "react";
import {
  Pencil,
  Pin,
  Archive,
  Trash2,
  Check,
  X,
} from "lucide-react";

import {
  updateChatTitle,
  togglePinChat,
  toggleArchiveChat,
  deleteChatSession,
} from "@/lib/chatStorage";
import ConfirmDialog from "@/components/UI/ConfirmDialog";
import { useT } from "@/lib/i18n";

type ChatMenuProps = {
  chatId: string;
  chatTitle: string;
  isPinned?: boolean;
  isArchived?: boolean;
  openUpward?: boolean;
  onMenuClose: () => void;
  onChatUpdate: () => void;
  onDeleteChat?: (chatId: string) => void;
};

export default function ChatMenu({
  chatId,
  chatTitle,
  isPinned = false,
  isArchived = false,
  openUpward = false,
  onMenuClose,
  onChatUpdate,
  onDeleteChat,
}: ChatMenuProps) {
  const t = useT();
  const [isRenaming, setIsRenaming] = useState(false);
  const [newTitle, setNewTitle] = useState(chatTitle);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleRename = () => {
    if (newTitle.trim()) {
      void updateChatTitle(chatId, newTitle.trim()).then(() => {
        onChatUpdate();
        setIsRenaming(false);
        onMenuClose();
      });
    }
  };

  const handlePin = () => {
    void togglePinChat(chatId).then(() => {
      onChatUpdate();
      onMenuClose();
    });
  };

  const handleArchive = () => {
    void toggleArchiveChat(chatId).then(() => {
      onChatUpdate();
      onMenuClose();
    });
  };

  const handleDelete = () => {
    if (onDeleteChat) {
      // Let the parent clear the main view + remove from storage in one step.
      onDeleteChat(chatId);
    } else {
      void deleteChatSession(chatId).then(onChatUpdate);
    }
    onMenuClose();
    setShowDeleteConfirm(false);
  };

  if (isRenaming) {
    return (
      <div
        className={`
          absolute
          right-0
          z-[100]
          w-[200px]
          overflow-hidden
          rounded-md
          border
          border-[#333333]
          bg-[#121212]
          p-2
          shadow-[0_24px_60px_rgba(0, 0, 0, 0.6)]
          backdrop-blur-sm

          ${openUpward ? "bottom-[32px]" : "top-[32px]"}
        `}
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleRename()}
            className="
              flex-1
              rounded-md
              border
              border-[#333333]
              bg-[#0a0a0a]
              px-2.5
              py-1.5
              text-[13px]
              text-[#d4d4d4]
              outline-none
              focus:border-[#d4d4d4] dc-l-ad
            "
            autoFocus
          />
          <button
            onClick={handleRename}
            className="rounded-md bg-[#3a3a3a] dc-l-ab p-1.5 text-white hover:bg-[#4a4a4a] dc-l-abh"
          >
            <Check size={14} />
          </button>
          <button
            onClick={() => setIsRenaming(false)}
            className="rounded-md bg-[#242424] p-1.5 text-[#9a9a9a] hover:bg-[#333333] hover:text-[#d4d4d4]"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={`
          absolute
          right-0
          z-[100]
          w-[160px]
          overflow-hidden
          rounded-md
          border
          border-[#333333]
          bg-[#121212]
          p-1.5
          shadow-[0_24px_60px_rgba(0, 0, 0, 0.6)]
          backdrop-blur-sm

          ${openUpward ? "bottom-[32px]" : "top-[32px]"}
        `}
      >
        <MenuItem
          icon={<Pencil size={14} strokeWidth={1.7} />}
          title={t("history.rename")}
          onClick={() => setIsRenaming(true)}
        />

        <MenuItem
          icon={<Pin size={14} strokeWidth={1.7} />}
          title={isPinned ? t("history.unpin") : t("history.pinChat")}
          onClick={handlePin}
        />

        <MenuItem
          icon={<Archive size={14} strokeWidth={1.7} />}
          title={isArchived ? t("settings.data.unarchive") : t("history.archive")}
          onClick={handleArchive}
        />

        <div className="my-1 border-t border-[#242424]" />

        <MenuItem
          icon={<Trash2 size={14} strokeWidth={1.7} />}
          title={t("history.delete")}
          danger
          onClick={() => setShowDeleteConfirm(true)}
        />
      </div>

      {/* Delete Confirmation Dialog - positioned near sidebar */}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title={t("history.deleteTitle")}
        message={t("history.deleteMessage", { title: chatTitle })}
        confirmText={t("history.delete")}
        cancelText={t("common.cancel")}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteConfirm(false)}
        danger
      />
    </>
  );
}

/* =========================================
   MENU ITEM
========================================= */

function MenuItem({
  icon,
  title,
  danger = false,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  danger?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`
        flex
        h-[32px]
        w-full
        items-center
        gap-2.5
        rounded-md
        px-2.5
        text-left
        text-[13px]
        font-normal
        transition-all

        ${danger
          ? "text-[#f5f5f5] hover:bg-[#3a3a3a]/10"
          : "text-[#9a9a9a] hover:bg-[#1a1a1a] hover:text-[#d4d4d4]"
        }
      `}
    >
      <span
        className={`
          flex
          w-4
          shrink-0
          items-center
          justify-center

          ${danger ? "text-[#f5f5f5]" : "text-[#9a9a9a]"}
        `}
      >
        {icon}
      </span>

      <span className="truncate text-[13px]">{title}</span>
    </button>
  );
}