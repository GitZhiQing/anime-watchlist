import { Heart, UserRound } from "lucide-react";
import { EmptyState, ErrorState, LoadMore, Segmented, Spinner } from "@/components/page";
import { ExternalLinkButton } from "@/components/ExternalLinkButton";
import { openLightbox } from "@/components/Lightbox";
import { Cover } from "@/components/subject/Cover";
import { Poster } from "@/components/subject/Poster";
import { RichText } from "@/components/subject/RichText";
import { SUBJECT_ICONS } from "@/components/subject/meta";
import { nav, useEntryState, useScrollMemo } from "@/app/nav";
import { BgmError } from "@/lib/bgm";
import { CAREER_LABELS, ROLE_LABELS, SUBJECT_LABELS, titleOf, type PersonDetail } from "@/lib/model";
import { useCharacter, useCharacterCasts, usePerson, usePersonCasts, usePersonWorks } from "@/lib/queries";
import { cn } from "@/lib/utils";

export function PersonPage({
  kind,
  id,
  entryUid,
}: {
  kind: "character" | "person";
  id: number;
  entryUid: number;
}) {
  const charQ = useCharacter(kind === "character" ? id : 0);
  const personQ = usePerson(kind === "person" ? id : 0);
  const q = kind === "character" ? charQ : personQ;
  const { ref, onScroll } = useScrollMemo(entryUid, !!q.data);

  return (
    <div ref={ref} onScroll={onScroll} className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1180px] px-8 pt-8 pb-20">
        {q.isPending ? (
          <Spinner />
        ) : q.error ? (
          q.error instanceof BgmError && q.error.status === 404 ? (
            <EmptyState icon={UserRound} title="找不到这个人物" />
          ) : (
            <ErrorState error={q.error} onRetry={() => void q.refetch()} />
          )
        ) : (
          <>
            <Header p={q.data} />
            {kind === "character" ? (
              <CharacterAppearances id={id} />
            ) : (
              <PersonWorks id={id} entryUid={entryUid} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Header({ p }: { p: PersonDetail }) {
  const name = p.nameCn || p.name;
  const url = `https://bgm.tv/${p.kind}/${p.id}`;
  return (
    <div className="mb-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex gap-6">
        <button type="button" onClick={() => openLightbox(p.images, name)} className="shrink-0 -rotate-[1.2deg]" aria-label="查看大图">
          <Cover images={p.images} width={400} alt={name} portrait fallbackIcon={UserRound} className="aspect-[3/4] w-[150px] rounded-[6px] border-[3px] border-foreground shadow-[6px_6px_0_var(--onair-pink)]" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="rounded-[3px] border-2 border-[var(--line-strong)] bg-card px-1.5 py-0.5 font-bold">{p.kind === "character" ? "角色" : "人物"}</span>
            {p.career.map((c) => (
              <span key={c} className="rounded-[3px] border border-[var(--line)] bg-muted px-1.5 py-0.5 text-muted-foreground">
                {CAREER_LABELS[c] ?? c}
              </span>
            ))}
          </div>
          <div className="mt-2 flex items-start gap-1.5">
            <h1 className="selectable min-w-0 font-display text-[30px] leading-tight font-black tracking-tight [overflow-wrap:anywhere]">{name}</h1>
            <ExternalLinkButton url={url} label="在 Bangumi 打开" className="h-[38px] w-[36px]" />
          </div>
          {p.nameCn && p.nameCn !== p.name && <div className="selectable mt-1 text-sm text-muted-foreground">{p.name}</div>}
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {p.info && <span className="selectable">{p.info}</span>}
            {p.collects ? (
              <span className="inline-flex items-center gap-1">
                <Heart className="size-3" />
                {p.collects} 人收藏
              </span>
            ) : null}
          </div>
          {p.summary && <RichText text={p.summary} collapseAt={300} className="mt-6" />}
        </div>
      </div>
      {p.infobox.length > 0 && (
        <aside className="onair-panel h-fit p-4">
          <h3 className="section-title mb-3.5 text-[14px]">资料</h3>
          <dl className="data-scroll selectable -mr-4 max-h-[360px] space-y-2 overflow-y-auto overscroll-contain pr-2.5 text-[13px]">
            {p.infobox.map((r, i) => (
              <div key={`${r.key}-${i}`} className="grid grid-cols-[72px_minmax(0,1fr)] gap-3">
                <dt className="text-muted-foreground">{r.key}</dt>
                <dd className="break-words">{r.value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      )}
    </div>
  );
}

function CharacterAppearances({ id }: { id: number }) {
  const q = useCharacterCasts(id);
  if (q.isPending) return <Spinner />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data.length) return null;
  return (
    <section>
      <h2 className="mb-4 flex items-center gap-2.5">
        <span className="section-title text-[14px]">出演作品</span>
        <span className="rounded-[3px] border-[1.5px] border-[var(--btn-line)] bg-primary px-1.5 py-1 font-display text-[11px] leading-none font-extrabold text-primary-foreground">
          {q.data.length}
        </span>
      </h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
        {q.data.map((a) => (
          <div key={a.subject.id} className="flex gap-3 rounded-[5px] border-2 border-[var(--line)] bg-card p-2.5 shadow-[2px_2px_0_var(--hard-shadow)]">
            <button type="button" onClick={() => nav.subject(a.subject.id)} className="shrink-0">
              <Cover images={a.subject.images} width={200} alt="" fallbackIcon={SUBJECT_ICONS[a.subject.type]} className="aspect-[5/7] w-[52px] rounded-[3px] border-2 border-[var(--line-strong)]" />
            </button>
            <div className="min-w-0 flex-1 py-0.5">
              <button type="button" onClick={() => nav.subject(a.subject.id)} className="line-clamp-2 text-left font-display text-[13.5px] font-extrabold hover:text-accent-foreground">
                {titleOf(a.subject)}
              </button>
              <div className="mt-0.5 text-xs text-muted-foreground">{SUBJECT_LABELS[a.subject.type]}</div>
              {a.casts.length > 0 && (
                <div className="mt-1 truncate text-xs text-muted-foreground">
                  CV{" "}
                  {a.casts.map((p, i) => (
                    <span key={p.id}>
                      {i > 0 && "、"}
                      <button type="button" onClick={() => nav.person(p.id)} className="text-foreground/80 hover:text-primary hover:underline">
                        {p.nameCn || p.name}
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function PersonWorks({ id, entryUid }: { id: number; entryUid: number }) {
  const casts = usePersonCasts(id);
  const works = usePersonWorks(id);
  const castItems = casts.data?.pages.flatMap((p) => p.items) ?? [];
  const workItems = works.data?.pages.flatMap((p) => p.items) ?? [];
  const castTotal = casts.data?.pages[0]?.total ?? 0;
  const workTotal = works.data?.pages[0]?.total ?? 0;
  const [tab, setTab] = useEntryState<"casts" | "works">(entryUid, "ptab", "casts");
  const current = castTotal === 0 && workTotal > 0 ? "works" : tab;

  if (casts.isPending && works.isPending) return <Spinner />;
  if (castTotal === 0 && workTotal === 0) return null;

  return (
    <section>
      <Segmented
        className="mb-5"
        value={current}
        onChange={setTab}
        items={[
          ...(castTotal ? [{ value: "casts" as const, label: "配音角色", count: castTotal }] : []),
          ...(workTotal ? [{ value: "works" as const, label: "参与作品", count: workTotal }] : []),
        ]}
      />
      {current === "casts" ? (
        <>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
            {castItems.map((c, i) => (
              <div key={`${c.character.id}-${i}`} className="flex gap-3 rounded-[5px] border-2 border-[var(--line)] bg-card p-2.5 shadow-[2px_2px_0_var(--hard-shadow)]">
                <button type="button" onClick={() => nav.character(c.character.id)} className="shrink-0">
                  <Cover images={c.character.images} width={200} alt="" portrait fallbackIcon={UserRound} className="h-[72px] w-[54px] rounded-[4px] border-2 border-[var(--line-strong)]" />
                </button>
                <div className="min-w-0 flex-1 py-0.5">
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => nav.character(c.character.id)} className="truncate text-[13.5px] font-medium hover:text-primary">
                      {c.character.nameCn || c.character.name}
                    </button>
                    {c.character.role && ROLE_LABELS[c.character.role] && (
                      <span
                      className={cn(
                        "shrink-0 rounded-[2px] border px-1 text-[10px] leading-4 font-bold",
                        c.character.role === 1
                          ? "border-[var(--btn-line)] bg-primary text-primary-foreground"
                          : "border-[var(--line)] bg-muted text-muted-foreground",
                      )}
                    >
                        {ROLE_LABELS[c.character.role]}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {c.subjects.map((s, k) => (
                      <span key={s.id}>
                        {k > 0 && "、"}
                        <button type="button" onClick={() => nav.subject(s.id)} className="hover:text-primary hover:underline">
                          {titleOf(s)}
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <LoadMore hasMore={!!casts.hasNextPage} loading={casts.isFetchingNextPage} onMore={() => void casts.fetchNextPage()} />
        </>
      ) : (
        <>
          <div className="poster-grid">
            {workItems.map((w) => (
              <Poster key={w.subject.id} card={w.subject} caption={<span>{w.positions.join("、") || SUBJECT_LABELS[w.subject.type]}</span>} />
            ))}
          </div>
          <LoadMore hasMore={!!works.hasNextPage} loading={works.isFetchingNextPage} onMore={() => void works.fetchNextPage()} />
        </>
      )}
    </section>
  );
}
