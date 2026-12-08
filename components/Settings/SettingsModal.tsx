"use client";

import { useState, useEffect, useRef } from "react";
import {
  X,
  Settings as SettingsIcon,
  Info,
  Sun,
  Moon,
  Monitor,
  Save,
  Archive,
  Trash2,
  ShieldCheck,
  ShieldX,
  ExternalLink,
  User,
  Palette,
  Database,
  Check,
  ChevronRight,
  Cpu,
  Globe,
  Search,
  FileText,
} from "lucide-react";

import ConfirmDialog from "@/components/UI/ConfirmDialog";
import {
  clearAllChats,
  getArchivedChats,
  toggleArchiveChat,
  deleteChatSession,
  ChatSession,
} from "@/lib/chatStorage";
import {
  getUserName,
  setUserName,
  getTheme,
  setTheme,
  Theme,
  PROFILE_UPDATED_EVENT,
  THEME_UPDATED_EVENT,
  hasPrivacyConsent,
  getPrivacyConsent,
  revokePrivacyConsent,
  CONSENT_UPDATED_EVENT,
} from "@/lib/profile";
import { LOCALES, localeLabel } from "@/lib/i18n/locales";
import { useI18n, useT } from "@/lib/i18n";

type Tab = "general" | "about" | "archived" | "clear";

type SettingsModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onOpenChat?: (chatId: string) => void;
  /** When provided, opens directly to this legal view (e.g. "privacy"). */
  openLegalView?: "terms" | "privacy" | null;
};

export default function SettingsModal({
  isOpen,
  onClose,
  onOpenChat,
  openLegalView = null,
}: SettingsModalProps) {
  const t = useT();
  const { locale, setLocale } = useI18n();
  const [tab, setTab] = useState<Tab>("general");

  const [name, setName] = useState(getUserName);
  const [theme, setThemeState] = useState(getTheme);
  const [saved, setSaved] = useState(false);
  const [consented, setConsented] = useState(hasPrivacyConsent);
  const [consentDate, setConsentDate] = useState<string | null>(
    getPrivacyConsent()?.acceptedAt ?? null
  );

  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [archivedChats, setArchivedChats] = useState<ChatSession[]>([]);
  const [legalView, setLegalView] = useState<null | "terms" | "privacy">(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Keep profile name & theme in sync with external changes (SSR-safe)
  useEffect(() => {
    const onProfile = () => {
      setName(getUserName());
    };
    const onTheme = () => setThemeState(getTheme());
    const onConsent = () => {
      setConsented(hasPrivacyConsent());
      setConsentDate(getPrivacyConsent()?.acceptedAt ?? null);
    };
    window.addEventListener(PROFILE_UPDATED_EVENT, onProfile);
    window.addEventListener(THEME_UPDATED_EVENT, onTheme);
    window.addEventListener(CONSENT_UPDATED_EVENT, onConsent);
    return () => {
      window.removeEventListener(PROFILE_UPDATED_EVENT, onProfile);
      window.removeEventListener(THEME_UPDATED_EVENT, onTheme);
      window.removeEventListener(CONSENT_UPDATED_EVENT, onConsent);
    };
  }, []);

  // Escape closes the dialog.
  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const { overflow, paddingRight } = document.body.style;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;

    const focusables = () => {
      const root = modalRef.current;
      if (!root) return [] as HTMLElement[];
      return Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
    };

    const initial = focusables().find((el) => !el.hasAttribute("data-modal-close"));
    (initial ?? modalRef.current)?.focus?.();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !modalRef.current?.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      previouslyFocused?.focus?.();
    };
  }, [isOpen]);

  useEffect(() => {
    // Sync derived legal view from a one-shot prop. Intentional sync setState.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (openLegalView) setLegalView(openLegalView);
  }, [openLegalView]);

  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [legalView, tab]);

  if (!isOpen) return null;

  const saveProfile = () => {
    setUserName(name);
    setSaved(true);
    setTimeout(() => setSaved(false), 1600);
  };

  const closeModal = () => {
    setSaved(false);
    onClose();
  };

  const changeTheme = (next: Theme) => {
    setTheme(next);
    setThemeState(next);
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === backdropRef.current) closeModal();
  };

  const loadArchived = () => {
    const chats = getArchivedChats();
    chats.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    setArchivedChats(chats);
  };

  const openArchivedTab = () => {
    loadArchived();
    setTab("archived");
  };

  const handleUnarchive = (chatId: string) => {
    void toggleArchiveChat(chatId).then(loadArchived);
  };

  const handleOpenArchivedChat = (chatId: string) => {
    void toggleArchiveChat(chatId).then(() => {
      onOpenChat?.(chatId);
      closeModal();
    });
  };

  const handleDeleteArchived = (chatId: string) => {
    void deleteChatSession(chatId).then(loadArchived);
  };

  const getTimeDisplay = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    if (hours === 0 && minutes === 0) return t("settings.time.justNow");
    if (hours === 0) return t("settings.time.minutesAgo", { minutes });
    if (hours < 24) return t("settings.time.hoursAgo", { hours });
    return date.toLocaleDateString();
  };

  const tabConfig: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "general", label: t("settings.tab.general"), icon: <SettingsIcon size={16} /> },
    { id: "archived", label: t("settings.data.archivedChats"), icon: <Archive size={16} /> },
    { id: "clear", label: t("settings.tab.data"), icon: <Database size={16} /> },
    { id: "about", label: t("settings.tab.about"), icon: <Info size={16} /> },
  ];

  const handleNavKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      const next = (idx + 1) % tabConfig.length;
      const btns = (e.currentTarget.parentElement as HTMLElement).querySelectorAll("button");
      (btns[next] as HTMLElement)?.focus();
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = (idx - 1 + tabConfig.length) % tabConfig.length;
      const btns = (e.currentTarget.parentElement as HTMLElement).querySelectorAll("button");
      (btns[prev] as HTMLElement)?.focus();
    }
  };

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-3 backdrop-blur-md sm:p-6 transition-opacity duration-150"
      onClick={handleBackdropClick}
      style={{ backdropFilter: "blur(8px)" }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        tabIndex={-1}
        className="flex h-[min(720px,90vh)] w-full max-w-3xl flex-col overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--settings-modal-bg)] shadow-2xl transition-transform duration-200 ease-out"
        style={{ transform: "scale(1)" }}
      >
        {/* HEADER */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--settings-nav-bg)] px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/brand/icon-dark.svg"
              alt="OrcaChat"
              draggable={false}
              className="h-7 w-7 shrink-0 object-contain select-none hidden dark:block"
            />
            <img
              src="/brand/icon-light.svg"
              alt="OrcaChat"
              draggable={false}
              className="h-7 w-7 shrink-0 object-contain select-none block dark:hidden"
            />
            <div className="min-w-0">
              <h2
                id="settings-title"
                className="truncate text-[18px] font-semibold leading-tight tracking-[-0.01em] text-[var(--text)]"
              >
                {t("sidebar.settings")}
              </h2>
              <p className="truncate text-[13px] leading-tight text-[var(--text-secondary)]">
                {t("settings.subtitle")}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-modal-close
            onClick={closeModal}
            aria-label={t("settings.close")}
            className="ml-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--settings-hover-bg)] hover:text-[var(--text)] focus-visible:outline focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <X size={18} />
          </button>
        </div>

        {/* BODY */}
        <div className="flex flex-1 flex-col overflow-hidden sm:flex-row">
          {/* Left nav */}
          <div className="flex shrink-0 flex-col border-b border-[var(--border)] bg-[var(--settings-nav-bg)] sm:w-56 sm:border-b-0 sm:border-r">
            <nav
              aria-label={t("settings.navLabel")}
              role="tablist"
              aria-orientation="vertical"
              className="flex gap-1 overflow-x-auto p-3 sm:flex-col sm:gap-1 sm:overflow-visible"
            >
              {tabConfig.map((item, idx) => {
                const active = tab === item.id && !legalView;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    tabIndex={active ? 0 : -1}
                    onClick={() => {
                      setLegalView(null);
                      if (item.id === "archived") openArchivedTab();
                      else setTab(item.id);
                    }}
                    onKeyDown={(e) => handleNavKeyDown(e, idx)}
                    className={`
                      relative flex shrink-0 items-center gap-2.5 rounded-[10px]
                      px-3 py-2 text-left text-[14px] font-medium transition-colors duration-150
                      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]
                      ${
                        active
                          ? "bg-[var(--settings-input-bg)] text-[var(--text)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--settings-hover-bg)] hover:text-[var(--text)]"
                      }
                    `}
                    style={{ minHeight: 40 }}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full"
                        style={{ backgroundColor: "var(--accent)" }}
                      />
                    )}
                    <span className="shrink-0">{item.icon}</span>
                    <span className="whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-auto hidden border-t border-[var(--border)] p-3 sm:block">
              <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-[var(--text-muted)]">
                <Info size={12} className="mt-0.5 shrink-0" />
                {t("settings.railHint")}
              </p>
            </div>
          </div>

          {/* Content */}
          <div
            ref={contentRef}
            className="flex-1 overflow-y-auto overscroll-contain p-6 sm:p-8 chat-scrollbar"
            style={{ scrollbarWidth: "thin" }}
          >
            {legalView && (
              <LegalDocument view={legalView} onBack={() => setLegalView(null)} />
            )}

            {tab === "general" && !legalView && (
              <div className="flex flex-col gap-6">
                <SettingsSection icon={<User size={15} />} title={t("settings.profile.title")} description={t("settings.profile.description")}>
                  <SettingsRow label={t("settings.profile.displayName")} description={t("settings.profile.displayNameDesc")}>
                    <TextField
                      value={name}
                      onChange={setName}
                      placeholder={t("settings.profile.namePlaceholder")}
                      ariaLabel={t("settings.profile.displayName")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveProfile();
                      }}
                    />
                  </SettingsRow>

                  <SettingsRow label={t("settings.profile.language")}>
                    <div className="w-full sm:w-56">
                      <label className="sr-only" htmlFor="locale-select">
                        {t("settings.profile.language")}
                      </label>
                      <select
                        id="locale-select"
                        value={locale}
                        onChange={(e) => setLocale(e.target.value as typeof locale)}
                        className="h-10 w-full cursor-pointer rounded-[10px] border border-[var(--border)] bg-[var(--settings-input-bg)] px-3 text-[14px] text-[var(--text)] outline-none transition hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
                        style={{ paddingRight: 32 }}
                      >
                        {LOCALES.map((option) => (
                          <option key={option} value={option}>
                            {localeLabel(option)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </SettingsRow>
                </SettingsSection>

                <SettingsSection icon={<Palette size={15} />} title={t("settings.appearance.title")} description={t("settings.appearance.description")}>
                  <SettingsRow label={t("settings.appearance.theme")} description={t("settings.appearance.themeDesc")}>
                    <ThemePicker value={theme} onChange={changeTheme} />
                  </SettingsRow>
                </SettingsSection>

                <SettingsSection icon={<ShieldCheck size={15} />} title={t("settings.privacy.title")} description={t("settings.privacy.description")}>
                  <SettingsRow
                    label={t("settings.privacy.consentStatus")}
                    description={
                      consented && consentDate
                        ? t("settings.privacy.accepted", { date: new Date(consentDate).toLocaleDateString() })
                        : t("settings.privacy.notAccepted")
                    }
                    icon={consented ? <ShieldCheck size={16} /> : <ShieldX size={16} />}
                    tone={consented ? "success" : "neutral"}
                  >
                    <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setLegalView("privacy");
                          setTab("about");
                        }}
                        className="flex items-center gap-1.5 rounded-[10px] border border-[var(--border)] px-3 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--settings-hover-bg)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      >
                        {t("settings.privacy.review")}
                        <ExternalLink size={11} />
                      </button>
                      {consented && (
                        <button
                          type="button"
                          onClick={() => revokePrivacyConsent()}
                          className="rounded-[10px] border border-[var(--border-strong)] px-3 py-2 text-[13px] font-medium text-[var(--text)] transition hover:bg-[var(--settings-hover-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                        >
                          {t("settings.privacy.revoke")}
                        </button>
                      )}
                    </div>
                  </SettingsRow>
                </SettingsSection>

                <div className="flex items-center gap-3 border-t border-[var(--border)] pt-5">
                  <button
                    type="button"
                    onClick={saveProfile}
                    className="flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-[14px] font-semibold transition hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
                  >
                    <Save size={14} />
                    {t("settings.saveChanges")}
                  </button>
                  <span
                    role="status"
                    aria-live="polite"
                    className={`flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)] transition-opacity duration-200 ${
                      saved ? "opacity-100" : "pointer-events-none opacity-0"
                    }`}
                  >
                    <Check size={13} strokeWidth={2.5} />
                    {t("settings.saved")}
                  </span>
                </div>
              </div>
            )}

            {tab === "about" && !legalView && (
              <div className="flex flex-col gap-6">
                <div className="flex flex-col items-center rounded-[16px] border border-[var(--border)] bg-[var(--settings-card-bg)] px-6 py-7 text-center">
                  <img
                    src="/brand/icon-dark.svg"
                    alt="OrcaChat"
                    draggable={false}
                    className="mb-3 h-11 w-11 object-contain select-none hidden dark:block"
                  />
                  <img
                    src="/brand/icon-light.svg"
                    alt="OrcaChat"
                    draggable={false}
                    className="mb-3 h-11 w-11 object-contain select-none block dark:hidden"
                  />
                  <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--text)]">
                    {t("settings.appName")}
                  </h3>
                  <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                    {t("settings.version", { version: "1.0.0" })}
                  </p>
                  <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-[var(--text-secondary)]">
                    {t("settings.about.tagline")}
                  </p>
                </div>

                <SettingsSection icon={<Cpu size={15} />} title={t("settings.capabilities.title")} description={t("settings.capabilities.description")}>
                  <FeatureRow icon={<Cpu size={15} />} title={t("settings.capabilities.multiProvider.title")} description={t("settings.capabilities.multiProvider.description")} />
                  <FeatureRow icon={<ShieldCheck size={15} />} title={t("settings.capabilities.privacy.title")} description={t("settings.capabilities.privacy.description")} />
                  <FeatureRow icon={<Search size={15} />} title={t("settings.capabilities.search.title")} description={t("settings.capabilities.search.description")} />
                  <FeatureRow icon={<FileText size={15} />} title={t("settings.capabilities.files.title")} description={t("settings.capabilities.files.description")} />
                  <FeatureRow icon={<Globe size={15} />} title={t("settings.capabilities.extensible.title")} description={t("settings.capabilities.extensible.description")} />
                </SettingsSection>

                <SettingsSection icon={<Info size={15} />} title={t("settings.legal.title")} description={t("settings.legal.description")}>
                  <SettingsRow label={t("settings.legal.terms")} description={t("settings.legal.termsDesc")}>
                    <LinkRowButton onClick={() => setLegalView("terms")} />
                  </SettingsRow>
                  <SettingsRow label={t("settings.legal.privacyPolicy")} description={t("settings.legal.privacyPolicyDesc")}>
                    <LinkRowButton onClick={() => setLegalView("privacy")} />
                  </SettingsRow>
                </SettingsSection>
              </div>
            )}

            {tab === "archived" && !legalView && (
              <div className="flex flex-col gap-4">
                <SettingsSection icon={<Archive size={15} />} title={t("settings.data.archivedChats")} description={t(archivedChats.length === 1 ? "settings.archived.countOne" : "settings.archived.countMany", { count: archivedChats.length })}>
                  {archivedChats.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--settings-card-bg)]">
                        <Archive size={22} className="text-[var(--text-secondary)]" />
                      </div>
                      <p className="text-[14px] font-medium text-[var(--text)]">
                        {t("settings.archived.empty")}
                      </p>
                      <p className="mt-1 max-w-xs text-[13px] text-[var(--text-secondary)]">
                        {t("settings.archived.emptyHint")}
                      </p>
                    </div>
                  ) : (
                    <ul className="-mx-2">
                      {archivedChats.map((chat) => (
                        <li key={chat.id}>
                          <div className="group flex items-center gap-1 rounded-[10px] px-2 py-1.5 transition-colors hover:bg-[var(--settings-hover-bg)] focus-within:bg-[var(--settings-hover-bg)]">
                            <button
                              type="button"
                              onClick={() => handleOpenArchivedChat(chat.id)}
                              title={t("settings.data.openChat")}
                              className="min-w-0 flex-1 truncate rounded text-left text-[14px] text-[var(--text-secondary)] transition hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                            >
                              {chat.title || t("sidebar.newChat")}
                            </button>
                            <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
                              {getTimeDisplay(chat.updatedAt)}
                            </span>
                            <span className="flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                              <button
                                type="button"
                                onClick={() => handleUnarchive(chat.id)}
                                aria-label={t("settings.archived.unarchiveLabel", { title: chat.title || t("settings.archived.chatNoun") })}
                                title={t("settings.data.unarchive")}
                                className="rounded p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--settings-hover-bg)] hover:text-[var(--text)] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                              >
                                <Archive size={14} strokeWidth={1.8} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteArchived(chat.id)}
                                aria-label={t("settings.archived.deleteLabel", { title: chat.title || t("settings.archived.chatNoun") })}
                                title={t("common.delete")}
                                className="rounded p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--settings-hover-bg)] hover:text-[var(--text)] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                              >
                                <Trash2 size={14} strokeWidth={1.8} />
                              </button>
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </SettingsSection>
              </div>
            )}

            {tab === "clear" && !legalView && (
              <div className="flex flex-col gap-6">
                <SettingsSection icon={<Database size={15} />} title={t("settings.retention.title")} description={t("settings.retention.description")}>
                  <SettingsRow icon={<Trash2 size={16} />} label={t("settings.retention.auto")} description={t("settings.retention.autoDesc")} />
                  <SettingsRow icon={<Archive size={16} />} label={t("settings.retention.exempt")} description={t("settings.retention.exemptDesc")} tone="success" />
                </SettingsSection>

                <SettingsSection icon={<ShieldCheck size={15} />} title={t("settings.data.title")} description={t("settings.data.description")}>
                  <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--border-strong)] bg-[var(--settings-card-bg)] p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--settings-hover-bg)]">
                        <Trash2 size={18} className="text-[var(--text)]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-semibold text-[var(--text)]">
                          {t("settings.data.deleteAllTitle")}
                        </p>
                        <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                          {t("settings.data.deleteAllBody")}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowClearConfirm(true)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--border-strong)] bg-transparent px-4 py-2.5 text-[14px] font-semibold text-[var(--text)] transition hover:bg-[var(--settings-hover-bg)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <Trash2 size={15} />
                      {t("settings.data.clearAll")}
                    </button>
                  </div>
                </SettingsSection>
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showClearConfirm}
        title={t("settings.data.clearTitle")}
        message={t("settings.data.clearMessage")}
        confirmText={t("common.clear")}
        cancelText={t("common.cancel")}
        onConfirm={() => {
          clearAllChats();
          setShowClearConfirm(false);
        }}
        onCancel={() => setShowClearConfirm(false)}
        danger
      />
    </div>
  );
}

/* PRIMITIVES */

function SettingsSection({ icon, title, description, children }: { icon?: React.ReactNode; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-[16px] border border-[var(--border)] bg-[var(--settings-card-bg)]">
      <header className="flex items-start gap-3 border-b border-[var(--border)] px-5 py-4">
        {icon && (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--settings-hover-bg)] text-[var(--text-secondary)]">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-tight tracking-[-0.01em] text-[var(--text)]">
            {title}
          </h3>
          {description && (
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
              {description}
            </p>
          )}
        </div>
      </header>
      <div className="divide-y divide-[var(--border)]">{children}</div>
    </section>
  );
}

function SettingsRow({ icon, label, description, tone = "neutral", children }: { icon?: React.ReactNode; label: string; description?: string; tone?: "neutral" | "success"; children?: React.ReactNode }) {
  const iconTone = tone === "success" ? "text-[var(--accent)]" : "text-[var(--text-secondary)]";
  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        {icon && <span className={`mt-0.5 shrink-0 ${iconTone}`}>{icon}</span>}
        <div className="min-w-0">
          <p className="text-[14px] font-medium leading-tight text-[var(--text)]">{label}</p>
          {description && (
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)] line-clamp-2">
              {description}
            </p>
          )}
        </div>
      </div>
      {children && (
        <div className="flex shrink-0 items-center sm:justify-end">{children}</div>
      )}
    </div>
  );
}

function FeatureRow({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex items-start gap-3 px-5 py-3.5">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--settings-card-bg)] text-[var(--text-secondary)]">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-medium leading-tight text-[var(--text)]">{title}</p>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">{description}</p>
      </div>
    </div>
  );
}

function LinkRowButton({ onClick, label }: { onClick: () => void; label?: string }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border)] px-3 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--settings-hover-bg)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
    >
      {label ?? t("common.view")}
      <ChevronRight size={13} />
    </button>
  );
}

function TextField({ value, onChange, placeholder, ariaLabel, onKeyDown }: { value: string; onChange: (v: string) => void; placeholder: string; ariaLabel: string; onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void }) {
  return (
    <input
      type="text"
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      className="h-10 w-full rounded-[10px] border border-[var(--border)] bg-[var(--settings-input-bg)] px-3 text-[14px] text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none transition hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
    />
  );
}

function ThemePicker({ value, onChange }: { value: Theme; onChange: (t: Theme) => void }) {
  const t = useT();
  const options: { id: Theme; label: string; icon: React.ReactNode }[] = [
    { id: "system", label: t("settings.theme.system"), icon: <Monitor size={15} /> },
    { id: "dark", label: t("settings.theme.dark"), icon: <Moon size={15} /> },
    { id: "light", label: t("settings.theme.light"), icon: <Sun size={15} /> },
  ];

  return (
    <div
      role="radiogroup"
      aria-label={t("settings.appearance.themeLabel")}
      className="inline-flex gap-1 rounded-[12px] border border-[var(--border)] bg-[var(--settings-input-bg)] p-1"
    >
      {options.map((opt) => {
        const selected = value === opt.id;
        return (
          <label
            key={opt.id}
            className={`relative flex cursor-pointer items-center gap-2 rounded-[10px] px-3.5 py-2 text-[13px] font-medium transition-all duration-200 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)]
              ${selected ? "shadow-sm" : "text-[var(--text-secondary)] hover:bg-[var(--settings-hover-bg)] hover:text-[var(--text)]"}
            `}
            style={
              selected
                ? { background: "var(--accent)", color: "var(--accent-contrast)" }
                : undefined
            }
          >
            <input
              type="radio"
              name="settings-theme"
              value={opt.id}
              checked={selected}
              onChange={() => onChange(opt.id)}
              className="sr-only"
            />
            <span>{opt.icon}</span>
            {opt.label}
            {selected && <Check size={13} strokeWidth={2.5} />}
          </label>
        );
      })}
    </div>
  );
}

function LegalDocument({ view, onBack }: { view: "terms" | "privacy"; onBack: () => void }) {
  const t = useT();
  return (
    <div className="flex min-w-0 flex-col">
      <div className="sticky top-0 z-10 -mx-6 mb-4 border-b border-[var(--border)] bg-[var(--settings-modal-bg)]/95 px-6 py-2.5 backdrop-blur">
        <button
          type="button"
          onClick={onBack}
          className="flex w-fit items-center gap-1.5 rounded-[10px] px-2 py-1 text-[13px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--settings-hover-bg)] hover:text-[var(--text)]"
        >
          ← {t("settings.back")}
        </button>
      </div>
      {view === "terms" ? <TermsDocument /> : <PrivacyDocument />}
    </div>
  );
}

function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-5">
      <h4 className="mb-1.5 text-[14px] font-semibold tracking-[-0.01em] text-[var(--text)]">{title}</h4>
      <div className="text-[13px] leading-relaxed text-[var(--text-secondary)] space-y-2">{children}</div>
    </section>
  );
}

function LegalParagraph({ children }: { children: React.ReactNode }) {
  return <p>{children}</p>;
}

function LegalListItem({ children }: { children: React.ReactNode }) {
  return (
    <li className="ml-4 list-disc text-[var(--text-secondary)]">
      <span className="text-[13px] leading-relaxed">{children}</span>
    </li>
  );
}

function TermsDocument() {
  const t = useT();
  const settings = t("sidebar.settings");
  return (
    <div>
      <h3 className="text-[15px] font-semibold text-[var(--text)] mb-1">{t("terms.title")}</h3>
      <p className="text-[12px] text-[var(--text-secondary)] mb-4">{t("terms.effectiveDate")}</p>
      <LegalSection title={t("terms.agreement")}><LegalParagraph>{t("terms.agreement.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("terms.service")}><LegalParagraph>{t("terms.service.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("terms.responsibilities")}>
        <LegalParagraph>{t("terms.responsibilities.intro")}</LegalParagraph>
        <ul className="space-y-1">
          <LegalListItem>{t("terms.responsibilities.keys")}</LegalListItem>
          <LegalListItem>{t("terms.responsibilities.content")}</LegalListItem>
          <LegalListItem>{t("terms.responsibilities.laws")}</LegalListItem>
        </ul>
      </LegalSection>
      <LegalSection title={t("terms.acceptableUse")}><LegalParagraph>{t("terms.acceptableUse.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("terms.providers")}><LegalParagraph>{t("terms.providers.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("terms.ip")}><LegalParagraph>{t("terms.ip.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("terms.disclaimer")}><LegalParagraph>{t("terms.disclaimer.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("terms.liability")}><LegalParagraph>{t("terms.liability.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("terms.modifications")}><LegalParagraph>{t("terms.modifications.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("terms.contact")}><LegalParagraph>{t("terms.contact.body", { settings })}</LegalParagraph></LegalSection>
    </div>
  );
}

function PrivacyDocument() {
  const t = useT();
  const settings = t("sidebar.settings");
  const clearHistory = t("settings.data.clearTitle");
  return (
    <div>
      <h3 className="text-[15px] font-semibold text-[var(--text)] mb-1">{t("privacy.title")}</h3>
      <p className="text-[12px] text-[var(--text-secondary)] mb-4">{t("privacy.effectiveDate")}</p>
      <LegalSection title={t("privacy.overview")}><LegalParagraph>{t("privacy.overview.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("privacy.notCollected")}>
        <LegalParagraph>{t("privacy.notCollected.intro")}</LegalParagraph>
        <ul className="space-y-1">
          <LegalListItem>{t("privacy.notCollected.conversations")}</LegalListItem>
          <LegalListItem>{t("privacy.notCollected.credentials")}</LegalListItem>
          <LegalListItem>{t("privacy.notCollected.behaviour")}</LegalListItem>
        </ul>
      </LegalSection>
      <LegalSection title={t("privacy.storedLocally")}><LegalParagraph>{t("privacy.storedLocally.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("privacy.thirdParty")}><LegalParagraph>{t("privacy.thirdParty.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("privacy.serverSide")}><LegalParagraph>{t("privacy.serverSide.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("privacy.cookies")}><LegalParagraph>{t("privacy.cookies.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("privacy.retention")}><LegalParagraph>{t("privacy.retention.body", { settings, clearHistory })}</LegalParagraph></LegalSection>
      <LegalSection title={t("privacy.rights")}>
        <LegalParagraph>{t("privacy.rights.intro")}</LegalParagraph>
        <ul className="space-y-1">
          <LegalListItem><strong className="text-[var(--text)]">{t("privacy.rights.access")}</strong> — {t("privacy.rights.accessBody", { settings })}</LegalListItem>
          <LegalListItem><strong className="text-[var(--text)]">{t("privacy.rights.erasure")}</strong> — {t("privacy.rights.erasureBody", { settings, clearHistory })}</LegalListItem>
          <LegalListItem><strong className="text-[var(--text)]">{t("privacy.rights.rectification")}</strong> — {t("privacy.rights.rectificationBody", { settings })}</LegalListItem>
        </ul>
      </LegalSection>
      <LegalSection title={t("privacy.children")}><LegalParagraph>{t("privacy.children.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("privacy.changes")}><LegalParagraph>{t("privacy.changes.body")}</LegalParagraph></LegalSection>
      <LegalSection title={t("privacy.contact")}><LegalParagraph>{t("privacy.contact.body", { settings })}</LegalParagraph></LegalSection>
    </div>
  );
}