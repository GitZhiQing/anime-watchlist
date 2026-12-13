import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { cn } from "@/lib/utils";

// Bangumi 简介常见 BBCode 清洗：[img] 剥离、[url=]文字[/url] 保留文字、其余标记去掉；
// 裸链接可点击（排除集含全角标点，中文句号不吞进 URL）。
const IMG_BLOCK = /\[img\]([\s\S]*?)\[\/img\]/gi;
const URL_TAG = /\[url=(https?:\/\/[^\]\s]+)\]([\s\S]*?)\[\/url\]/gi;
const OTHER_BBCODE =
  /\[\/?(?:b|i|u|s|size|color|font|align|left|center|right|quote|hide|code|list|metadata|thumb|mask)[^\]]*\]/gi;
const BARE_URL = /(https?:\/\/[^\s<>"')\]。，、；：！？》〉』」）]+)/g;

function parse(raw: string): string[] {
  let text = raw.replace(IMG_BLOCK, "");
  text = text.replace(URL_TAG, (_m, href: string, label: string) => {
    const l = label.trim();
    return l && l !== href ? `${l}（${href}）` : href;
  });
  text = text.replace(OTHER_BBCODE, "");
  text = text.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return text ? text.split(/\n{2,}/) : [];
}

function Para({ text }: { text: string }) {
  const parts = useMemo(() => text.split(BARE_URL), [text]);
  return (
    <p className="whitespace-pre-line">
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={part}
            onClick={(e) => {
              e.preventDefault();
              void openUrl(part);
            }}
            className="break-all text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
          >
            {part.length > 60 ? `${part.slice(0, 60)}…` : part}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  );
}

/** 长文自动折叠（渐隐 + 展开全文） */
export function RichText({
  text,
  collapseAt = 220,
  className,
}: {
  text?: string;
  collapseAt?: number;
  className?: string;
}) {
  const paras = useMemo(() => (text ? parse(text) : []), [text]);
  const [open, setOpen] = useState(false);
  if (paras.length === 0) return null;
  const long = (text?.length ?? 0) > collapseAt || paras.length > 4;
  const collapsed = long && !open;
  return (
    <div className={cn("selectable", className)}>
      <div className="relative">
        <div
          className={cn(
            "space-y-3 text-[14px] leading-7 text-foreground/85",
            collapsed && "max-h-[8.5rem] overflow-hidden",
          )}
        >
          {paras.map((p, i) => (
            <Para key={i} text={p} />
          ))}
        </div>
        {collapsed && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-background to-transparent" />
        )}
      </div>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          {open ? "收起" : "展开全文"}
          <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </button>
      )}
    </div>
  );
}
