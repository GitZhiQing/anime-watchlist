import { useEffect, useState } from "react";
import { Toaster } from "sonner";

/**
 * 跟随应用主题的全局 toast 容器。
 * - 主题切换是通过 <html> 上的 dark class 实现的，sonner 不感知 class 变化，
 *   故用 MutationObserver 监听后同步 theme prop
 * - 位置：右下角（桌面应用惯例）。居中会以整个窗口为基准，被侧边栏带偏、
 *   并正好压在内容区中部的卡片上
 * - 不显示关闭按钮：sonner 的 × 固定在左上角很突兀；toast 会自动消失、悬停暂停，
 *   需要时可横向滑走
 */
export function ThemedToaster() {
  const [dark, setDark] = useState(
    document.documentElement.classList.contains("dark"),
  );

  useEffect(() => {
    const sync = () =>
      setDark(document.documentElement.classList.contains("dark"));
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => obs.disconnect();
  }, []);

  return (
    <Toaster
      theme={dark ? "dark" : "light"}
      position="bottom-right"
      offset={{ bottom: 20, right: 24 }}
      gap={8}
      visibleToasts={3}
      duration={4500}
      toastOptions={{
        classNames: {
          toast: "!w-[340px] !rounded-xl !border-border !bg-popover !text-[13px] !text-popover-foreground !shadow-lg",
          actionButton: "!bg-primary !text-primary-foreground !font-medium",
        },
      }}
    />
  );
}
