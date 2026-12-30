import { useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { coverUrl, resolveCoverSrc } from "@/lib/cover";
import type { SubjectImages } from "@/types/bgm";

// 全局大图查看：任意处 openLightbox(images) 即可，Esc/点空白关闭。
let current: { src: string; alt: string } | null = null;
const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((l) => l());
}

export function openLightbox(images: SubjectImages | null | undefined, alt = "") {
  const src = coverUrl(images ?? undefined, 800) ?? resolveCoverSrc(images?.large);
  if (!src) return;
  current = { src, alt };
  emit();
}

function close() {
  current = null;
  emit();
}

export function LightboxHost() {
  const state = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );
  return (
    <DialogPrimitive.Root open={!!state} onOpenChange={(o) => !o && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onClick={close}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center p-10 outline-none data-[state=open]:animate-in data-[state=open]:zoom-in-95 data-[state=open]:fade-in-0"
        >
          <DialogPrimitive.Title className="sr-only">{state?.alt || "图片"}</DialogPrimitive.Title>
          {state && (
            <img
              src={state.src}
              alt={state.alt}
              onClick={(e) => e.stopPropagation()}
              className="max-h-full max-w-full cursor-default rounded-[8px] border-2 border-[var(--paper)] object-contain shadow-[8px_8px_0_var(--onair-pink)]"
            />
          )}
          <button
            type="button"
            onClick={close}
            aria-label="关闭"
            className="absolute top-4 right-4 flex size-9 items-center justify-center rounded-[4px] border-2 border-white/30 bg-black/50 text-white backdrop-blur hover:bg-[var(--onair-pink)] hover:text-[#16050c]"
          >
            <X className="size-5" />
          </button>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
