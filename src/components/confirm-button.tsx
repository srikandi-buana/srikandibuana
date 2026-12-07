"use client";

import { useRef, useState, type ReactNode } from "react";
import { Btn, Modal } from "@/components/act";

/**
 * Tombol submit dalam sebuah <form> yang meminta konfirmasi lewat dialog
 * sebelum form benar-benar terkirim. Dipakai untuk aksi signifikan (hapus
 * permanen, arsipkan, batalkan) yang sebelumnya langsung terkirim sekali klik.
 *
 * Tombol tidak perlu tahu action form pemiliknya — setelah dikonfirmasi form
 * induk di-submit apa adanya, sehingga aman dipakai dari server component.
 */
export function ConfirmButton({
  title,
  body,
  confirmLabel = "Ya, lanjutkan",
  cancelLabel = "Batal",
  danger = true,
  className = "",
  disabled = false,
  children,
}: {
  title: string;
  body: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  className?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={buttonRef}
        type="submit"
        disabled={disabled}
        className={className}
        onClick={(event) => {
          event.preventDefault();
          setOpen(true);
        }}
      >
        {children}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        width={440}
        footer={
          <>
            <Btn type="button" variant="ghost" onClick={() => setOpen(false)}>
              {cancelLabel}
            </Btn>
            <Btn
              type="button"
              variant={danger ? "danger" : "primary"}
              onClick={() => {
                setOpen(false);
                buttonRef.current?.form?.requestSubmit();
              }}
            >
              {confirmLabel}
            </Btn>
          </>
        }
      >
        <div className="text-[12px] leading-relaxed text-ink2">{body}</div>
      </Modal>
    </>
  );
}
