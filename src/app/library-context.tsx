// 收藏索引上下文：App 层订阅一次收藏全集，全应用任意卡片 O(1) 查「我收藏了没 / 什么状态」。
import { createContext, useContext, type ReactNode } from "react";
import { useLibrary, type LibraryView } from "@/lib/queries";
import type { Interest } from "@/lib/model";

const Ctx = createContext<LibraryView | undefined>(undefined);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { data } = useLibrary();
  return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
}

export function useLibraryIndex(): LibraryView | undefined {
  return useContext(Ctx);
}

export function useMyInterest(subjectId: number): Interest | null {
  return useContext(Ctx)?.byId.get(subjectId)?.interest ?? null;
}
