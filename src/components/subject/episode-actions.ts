import { toast } from "sonner";
import { nav } from "@/app/nav";
import { useAuthUser } from "@/hooks/useAuthUser";
import { epCode, epTitle, titleOf, type Ep, type SubjectCard } from "@/lib/model";
import { mainEpisodes } from "@/lib/progress";
import { useMarkEpisodes, useSaveInterest } from "@/lib/queries";
import { CollectionType, EpisodeStatus } from "@/types/bgm";

/**
 * 剧集操作：单话看过 / 看到这里（批量）/ 撤销。
 * 全部「点了就生效」：缓存当帧更新、提示立即弹出，网络同步在后台按顺序进行；
 * 同步失败时由写引擎回滚并提示重试（lib/writes.ts）。
 * 主篇全部看完时提示「标为看过」。
 */
export function useEpisodeActions(card: SubjectCard) {
  const { user } = useAuthUser();
  const { mark } = useMarkEpisodes();
  const { save } = useSaveInterest();

  function requireLogin() {
    if (user) return true;
    toast("登录 Bangumi 后才能记录进度", {
      action: { label: "去登录", onClick: () => nav.root("settings") },
    });
    return false;
  }

  function afterDone(all: Ep[], changed: Set<number>) {
    const main = mainEpisodes(all);
    const finished =
      main.length > 0 &&
      main.every((e) => e.status === EpisodeStatus.Done || changed.has(e.id));
    if (!finished) return false;
    toast.success(`「${titleOf(card)}」全部看完了`, {
      id: `finished-${card.id}`,
      description: "要把它移到「看过」吗？",
      duration: 8000,
      action: { label: "标为看过", onClick: () => void save(card, { type: CollectionType.Done }) },
    });
    return true;
  }

  function watch(ep: Ep, all: Ep[]) {
    if (!requireLogin()) return;
    const prevStatus = ep.status;
    void mark(card, [ep.id], EpisodeStatus.Done);
    if (afterDone(all, new Set([ep.id]))) return;
    // 同一部番连续点：复用同一条提示（id 固定），不堆叠
    toast.success(`已看完 第 ${epCode(ep)} 话`, {
      id: `ep-${card.id}`,
      description: `${titleOf(card)}${epTitle(ep) ? ` · ${epTitle(ep)}` : ""}`,
      action: { label: "撤销", onClick: () => void mark(card, [ep.id], prevStatus) },
    });
  }

  function watchUpTo(ep: Ep, all: Ep[]) {
    if (!requireLogin()) return;
    const targets = mainEpisodes(all).filter(
      (e) => e.sort <= ep.sort && e.status !== EpisodeStatus.Done,
    );
    if (targets.length === 0) return;
    const ids = targets.map((e) => e.id);
    void mark(card, ids, EpisodeStatus.Done);
    if (afterDone(all, new Set(ids))) return;
    toast.success(`已看到 第 ${epCode(ep)} 话`, {
      id: `ep-${card.id}`,
      description: `${titleOf(card)} · 本次标记 ${ids.length} 话`,
      action: { label: "撤销", onClick: () => void mark(card, ids, EpisodeStatus.None) },
    });
  }

  function unwatch(ep: Ep) {
    if (!requireLogin()) return;
    void mark(card, [ep.id], EpisodeStatus.None);
    toast(`已撤销 第 ${epCode(ep)} 话`, {
      id: `ep-${card.id}`,
      description: titleOf(card),
      action: { label: "恢复", onClick: () => void mark(card, [ep.id], EpisodeStatus.Done) },
    });
  }

  return { watch, watchUpTo, unwatch };
}
