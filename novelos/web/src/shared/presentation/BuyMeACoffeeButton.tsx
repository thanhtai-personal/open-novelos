import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Coffee, Copy, X } from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";

/**
 * Author-support (donate) button for NovelOS.
 * The account is hard-coded on purpose: a deployment environment variable
 * must never be able to redirect donations to a different account, and the
 * VietQR image is derived from the same account number so the QR and the
 * printed details can never disagree.
 */
const DONATE_ACCOUNT = {
  bankName: "Vietcombank",
  accountNo: "0421000489881",
  accountName: "TRAN THANH TAI",
} as const;

function donateConfig() {
  return {
    ...DONATE_ACCOUNT,
    qrUrl:
      "https://img.vietqr.io/image/VCB-" +
      DONATE_ACCOUNT.accountNo +
      "-compact2.svg?accountName=" +
      encodeURIComponent(DONATE_ACCOUNT.accountName),
  };
}

export function BuyMeACoffeeButton({ className = "", compact = false, iconOnly = false }: { className?: string; compact?: boolean; iconOnly?: boolean }) {
  const { t } = useUiLanguage();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const config = donateConfig();

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      if (event.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])",
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      triggerRef.current?.focus();
    };
  }, [open]);

  useEffect(
    () => () => {
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    },
    [],
  );

  const copyAccountNo = async () => {
    let done = false;
    try {
      await navigator.clipboard.writeText(config.accountNo);
      done = true;
    } catch {
      // Clipboard API needs a secure context; fall back to a temp textarea.
      const textarea = document.createElement("textarea");
      textarea.value = config.accountNo;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        done = document.execCommand("copy");
      } catch {
        done = false;
      }
      textarea.remove();
    }
    setCopied(done);
    setCopyFailed(!done);
    if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      setCopyFailed(false);
    }, 2500);
  };

  return (
    <div className="grid gap-1.5">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => { setQrFailed(false); setOpen(true); }}
        aria-label={iconOnly ? t("Ủng hộ NovelOS", "Support NovelOS") : undefined}
        title={iconOnly ? t("Ủng hộ NovelOS", "Support NovelOS") : undefined}
        className={`inline-flex min-h-11 ${iconOnly ? "min-w-11 justify-center px-2" : "px-3"} items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-ink/25 bg-amber-ink/[.07] text-[13px] font-medium leading-none text-amber-ink transition-colors hover:bg-amber-ink/[.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${className}`}
      >
        <Coffee className="h-4 w-4 shrink-0" aria-hidden="true" />
        {iconOnly ? <span className="sr-only">{t("Ủng hộ NovelOS", "Support NovelOS")}</span> : <span className="whitespace-nowrap">{t("Ủng hộ NovelOS", "Support NovelOS")}</span>}
      </button>

      {open &&
        // Portal to body: inside the mobile drawer (transform + overflow
        // hidden) a fixed dialog would be clipped to the drawer width.
        createPortal(
          <div
            className="fixed inset-0 z-[100] grid place-items-center bg-black/60 p-4"
            role="presentation"
            onClick={() => setOpen(false)}
          >
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={t("Ủng hộ NovelOS", "Support NovelOS")}
              className="max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-semibold">
                  {t("Ủng hộ NovelOS", "Support NovelOS")}
                </h2>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t("Đóng", "Close")}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {t(
                  "NovelOS miễn phí cho tác giả. Nếu thư phòng này giúp bạn viết đều hơn, một ly cà phê là lời cảm ơn rất đáng quý — hoàn toàn tự nguyện. Quét mã QR hoặc chuyển khoản theo thông tin dưới đây.",
                  "NovelOS is free for authors. If this writing room helps you write more steadily, a coffee is a much-appreciated thank-you — entirely optional. Scan the QR code or transfer using the details below.",
                )}
              </p>

              {!qrFailed ? (
                <img
                  src={config.qrUrl}
                  onError={() => setQrFailed(true)}
                  alt={t("Mã QR chuyển khoản ủng hộ NovelOS", "Bank transfer QR code to support NovelOS")}
                  className="mx-auto mt-4 aspect-[27/32] w-full max-w-[min(17.5rem,calc(100vw-4rem))] rounded-xl border border-border bg-white object-contain p-2"
                />
              ) : (
                <div className="mx-auto mt-4 w-full max-w-[min(17.5rem,calc(100vw-4rem))] rounded-xl border border-border bg-white p-4 text-center text-slate-900">
                  <p className="text-sm font-medium">
                    {t("Không tải được mã QR — chuyển khoản theo số dưới đây giúp mình nhé.", "The QR code could not load — please transfer using the number below.")}
                  </p>
                  <p className="mt-2 font-mono text-xl font-bold tracking-wide">{config.accountNo}</p>
                  <p className="mt-1 text-sm">{config.bankName} · {config.accountName}</p>
                </div>
              )}

              {(config.bankName || config.accountNo || config.accountName) && (
                <dl className="mt-4 grid gap-2 text-sm">
                  {config.bankName && (
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-muted-foreground">{t("Ngân hàng", "Bank")}</dt>
                      <dd className="text-right font-medium">{config.bankName}</dd>
                    </div>
                  )}
                  {config.accountName && (
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-muted-foreground">{t("Chủ tài khoản", "Account holder")}</dt>
                      <dd className="text-right font-medium">{config.accountName}</dd>
                    </div>
                  )}
                  {config.accountNo && (
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">{t("Số tài khoản", "Account number")}</dt>
                      <dd className="flex items-center gap-2">
                        <span className="font-mono font-semibold tracking-wide">
                          {config.accountNo}
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyAccountNo()}
                          aria-label={t("Sao chép số tài khoản", "Copy account number")}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {copied ? (
                            <Check className="h-4 w-4 text-jade" aria-hidden="true" />
                          ) : (
                            <Copy className="h-4 w-4" aria-hidden="true" />
                          )}
                          {copied
                            ? t("Đã chép", "Copied")
                            : copyFailed
                              ? t("Chép tay giúp mình", "Copy it manually")
                              : t("Sao chép", "Copy")}
                        </button>
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
