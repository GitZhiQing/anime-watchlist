import { useState } from "react";
import { ImageOff, type LucideIcon } from "lucide-react";
import { coverUrl } from "@/lib/cover";
import { cn } from "@/lib/utils";
import type { SubjectImages } from "@/types/bgm";

/**
 * 海报/头像图片：走 cover:// 协议（磁盘缓存 + 代理），淡入、裂图兜底。
 * 海报默认 object-cover 铺满；遇到方形/横版图（音乐专辑、三次元剧照）自动改为
 * 完整显示 + 同图模糊垫底，避免硬裁切。
 */
export function Cover({
  images,
  width = 400,
  alt,
  className,
  imgClassName,
  blur,
  fallbackIcon: FallbackIcon = ImageOff,
  portrait,
}: {
  images?: SubjectImages | null;
  width?: 200 | 400 | 800;
  alt: string;
  className?: string;
  imgClassName?: string;
  /** NSFW 模糊 */
  blur?: boolean;
  fallbackIcon?: LucideIcon;
  /** 人物头像：裁顶保脸，不做横图适配 */
  portrait?: boolean;
}) {
  const src = coverUrl(images ?? undefined, width);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [wide, setWide] = useState(false);

  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      {(!src || failed) && (
        <div className="absolute inset-0 flex items-center justify-center text-muted-foreground/40">
          <FallbackIcon className="size-1/4 min-h-5 min-w-5" strokeWidth={1.5} />
        </div>
      )}
      {src && !failed && wide && (
        <img
          src={src}
          alt=""
          aria-hidden
          className="absolute inset-0 size-full scale-125 object-cover opacity-50 blur-xl"
        />
      )}
      {src && !failed && (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (!portrait && img.naturalHeight > 0 && img.naturalWidth / img.naturalHeight > 0.86)
              setWide(true);
            setLoaded(true);
          }}
          onError={() => setFailed(true)}
          className={cn(
            "relative size-full transition-[opacity,filter] duration-300",
            portrait ? "object-cover object-top" : wide ? "object-contain" : "object-cover",
            loaded ? "opacity-100" : "opacity-0",
            blur && "blur-lg",
            imgClassName,
          )}
        />
      )}
    </div>
  );
}
