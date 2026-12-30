import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FolderOpen,
  HardDriveDownload,
  HardDriveUpload,
  Loader2,
  LogOut,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PageHeader, PageScroll, Segmented } from "@/components/page";
import { ExternalLinkButton } from "@/components/ExternalLinkButton";
import { OnAirMark } from "@/components/layout/OnAirMark";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useOAuthFlow, type OAuthMode } from "@/hooks/useOAuthFlow";
import { REDIRECT_URI } from "@/lib/bgm";
import {
  parseBackupPayload,
  pickBackupDir,
  planRestore,
  runBackup,
  runRestore,
  type BackupPayload,
  type RestoreMode,
  type RestorePlan,
} from "@/lib/backup";
import { resolveCoverSrc } from "@/lib/cover";
import { usePrefs } from "@/lib/prefs";
import { activateProxy, testProxy } from "@/lib/proxy";
import { qk } from "@/lib/queries";
import { StoreKeys, clearAuth, deleteStore, getStore, setStore, type ProxyConfig } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { cn, fmtDateTime } from "@/lib/utils";

const SECTIONS = [
  { id: "account", label: "账号" },
  { id: "prefs", label: "偏好" },
  { id: "network", label: "网络" },
  { id: "data", label: "数据" },
  { id: "about", label: "关于" },
];

function errText(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export function SettingsPage() {
  return (
    <PageScroll className="max-w-[920px]">
      <PageHeader title="设置" />
      <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-10">
        <nav className="sticky top-6 h-fit space-y-0.5 text-sm">
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#set-${s.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(`set-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="block rounded-[4px] border-2 border-transparent px-3 py-1.5 font-semibold text-muted-foreground hover:border-[var(--line-strong)] hover:bg-card hover:text-foreground"
            >
              {s.label}
            </a>
          ))}
        </nav>
        <div className="space-y-12">
          <AccountSection />
          <PrefsSection />
          <ProxySection />
          <DataSection />
          <AboutSection />
        </div>
      </div>
    </PageScroll>
  );
}

function Block({
  id,
  title,
  desc,
  children,
}: {
  id: string;
  title: string;
  desc?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={`set-${id}`} className="scroll-mt-6">
      <h2 className="section-title text-[15px] font-extrabold">{title}</h2>
      {desc && <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{desc}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Row({ label, desc, children }: { label: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-dashed py-3.5 last:border-b-0">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        {desc && <div className="mt-0.5 text-xs text-muted-foreground">{desc}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

// ===== 账号 =====

function AccountSection() {
  const { user, needsReLogin, setUser } = useAuthUser();
  const qc = useQueryClient();
  if (user) {
    return (
      <Block id="account" title="账号">
        <div className="onair-panel flex items-center gap-4 p-5">
          <img
            src={resolveCoverSrc(user.avatar.large)}
            alt=""
            className="size-16 rounded-full bg-muted object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <div className="min-w-0 truncate text-lg font-extrabold">{user.nickname}</div>
              <ExternalLinkButton
                url={`https://bgm.tv/user/${user.username}`}
                label="在 Bangumi 打开"
                size="icon-xs"
                className="h-[1.75rem] w-[1.75rem]"
              />
            </div>
            <div className="text-sm text-muted-foreground">@{user.username}</div>
            {user.sign && <div className="mt-1 line-clamp-2 text-sm text-muted-foreground">{user.sign}</div>}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              await clearAuth();
              setUser(null);
              for (const k of ["library", "watching", "eps", "home"]) qc.removeQueries({ queryKey: [k] });
              toast("已退出登录");
            }}
          >
            <LogOut className="size-3.5" />
            退出登录
          </Button>
        </div>
      </Block>
    );
  }
  return (
    <Block
      id="account"
      title="登录 Bangumi"
      desc={
        needsReLogin ? (
          <span className="text-destructive">登录已失效，请重新授权。</span>
        ) : (
          "应用不内置任何凭据：用你自己创建的 Bangumi 应用授权登录，数据只在你的电脑和 Bangumi 之间流动。"
        )
      }
    >
      <LoginWizard />
    </Block>
  );
}

function Step({
  n,
  title,
  done,
  action,
  children,
}: {
  n: number;
  title: string;
  done?: boolean;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex gap-4 pb-6 last:pb-0">
      <div className="flex flex-col items-center">
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-[4px] border-2 border-[var(--btn-line)] font-display text-xs font-black shadow-[2px_2px_0_var(--btn-shadow)]",
            done ? "bg-st-done text-white" : "bg-primary text-primary-foreground",
          )}
        >
          {done ? <Check className="size-4" /> : n}
        </span>
        <span className="mt-1 w-[2px] flex-1 bg-[var(--line-strong)]" />
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold">{title}</div>
          {action}
        </div>
        <div className="mt-2 text-sm text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}

function LoginWizard() {
  const { phase, start, cancel, submitManualCode, reset } = useOAuthFlow();
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [mode, setMode] = useState<OAuthMode>("auto");
  const [fixedPort, setFixedPort] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void (async () => {
      setClientId((await getStore<string>(StoreKeys.clientId)) ?? "");
      setClientSecret((await getStore<string>(StoreKeys.clientSecret)) ?? "");
      setFixedPort((await getStore<boolean>(StoreKeys.oauthFixedPort)) ?? false);
    })();
  }, []);

  useEffect(() => {
    if (phase.kind === "waiting-code" && phase.mode === "manual" && phase.receivedCode && !manualCode)
      setManualCode(phase.receivedCode);
  }, [phase, manualCode]);

  const k = phase.kind;
  const inFlow = k !== "idle" && k !== "success" && k !== "error" && k !== "cancelled";
  const credsOk = !!clientId.trim() && !!clientSecret.trim();

  async function begin() {
    try {
      await setStore(StoreKeys.clientId, clientId.trim());
      await setStore(StoreKeys.clientSecret, clientSecret.trim());
      await setStore(StoreKeys.oauthFixedPort, fixedPort);
    } catch (e) {
      toast.error("保存凭据失败", { description: errText(e) });
      return;
    }
    setManualCode("");
    await start(mode, fixedPort).catch((e) => toast.error("启动授权失败", { description: errText(e) }));
  }

  return (
    <div className="onair-panel p-5">
      <Step
        n={1}
        title="在 Bangumi 创建一个应用（约 1 分钟）"
        done={credsOk}
        action={
          <ExternalLinkButton
            url="https://bgm.tv/dev/app"
            label="打开 Bangumi 开发者平台"
            size="icon-xs"
            className="size-5"
          />
        }
      >
        <p>
          打开开发者平台，点击 <strong className="font-semibold text-foreground">创建新应用</strong>，名称随意（比如
          <span className="font-semibold text-foreground">个人追番</span>），其余保持默认——默认模式下
          <strong className="font-semibold text-foreground">无需登记回调地址</strong>。
        </p>
      </Step>
      <Step n={2} title="填入 App ID 与 App Secret" done={credsOk}>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="cid" className="text-xs">App ID</Label>
            <Input id="cid" value={clientId} onChange={(e) => setClientId(e.target.value)} disabled={inFlow} autoComplete="off" spellCheck={false} placeholder="bgm…" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="csec" className="text-xs">App Secret</Label>
            <Input id="csec" type="password" value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} disabled={inFlow} autoComplete="off" spellCheck={false} />
          </div>
        </div>
      </Step>
      <Step n={3} title="在浏览器中授权">
        {k === "waiting-code" && phase.mode === "auto" ? (
          <div className="flex items-center gap-2">
            <Button disabled className="flex-1">
              <Loader2 className="size-4 animate-spin" />
              <span>
                请在浏览器中点击 <strong className="font-bold">允许</strong>… {phase.remaining}s
              </span>
            </Button>
            <Button variant="outline" onClick={cancel}>取消</Button>
          </div>
        ) : k === "starting-server" || k === "exchanging" || k === "fetching-profile" ? (
          <Button disabled className="w-full">
            <Loader2 className="size-4 animate-spin" />
            {k === "starting-server" ? "准备中…" : k === "exchanging" ? "换取令牌…" : "读取用户资料…"}
          </Button>
        ) : k === "waiting-code" && phase.mode === "manual" ? (
          <div className="space-y-2">
            <p className="text-xs">授权后从浏览器地址栏复制 <code>code=</code> 后面的值粘贴到这里：</p>
            <div className="flex gap-2">
              <Input value={manualCode} onChange={(e) => setManualCode(e.target.value)} placeholder="授权码" className="font-mono" />
              <Button disabled={!manualCode.trim()} onClick={() => void submitManualCode(manualCode)}>提交</Button>
              <Button variant="outline" onClick={cancel}>取消</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {k === "error" && (
              <p className="text-sm text-destructive selectable">
                {phase.message}
                {phase.tokenAlreadyStored && "（已获取授权，但读取资料失败，重启应用后会自动补全）"}
              </p>
            )}
            {k === "cancelled" && <p className="text-sm">已取消授权。</p>}
            <Button
              className="w-full"
              size="lg"
              disabled={!credsOk}
              onClick={() => {
                if (k !== "idle") reset();
                void begin();
              }}
            >
              {k === "error" || k === "cancelled" ? "重新授权" : "登录并授权"}
            </Button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setAdvanced((v) => !v)}
          className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ChevronDown className={cn("size-3.5 transition-transform", !advanced && "-rotate-90")} />
          高级选项
        </button>
        {advanced && (
          <div className="mt-3 space-y-3 rounded-[5px] border-2 border-[var(--line)] bg-muted/60 p-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span>授权方式：自动（推荐）接收回调；手动需自己粘贴授权码</span>
              <Segmented
                size="sm"
                value={mode}
                onChange={setMode}
                items={[
                  { value: "auto", label: "自动" },
                  { value: "manual", label: "手动" },
                ]}
              />
            </div>
            <label className="flex items-center gap-2">
              <Checkbox
                checked={fixedPort}
                disabled={inFlow}
                onCheckedChange={(v) => {
                  setFixedPort(v === true);
                  void setStore(StoreKeys.oauthFixedPort, v === true);
                }}
              />
              固定回调端口 7359（需在开发者平台登记回调地址）
            </label>
            {fixedPort && (
              <div className="flex items-center gap-2">
                <Input value={REDIRECT_URI} readOnly className="h-8 font-mono text-xs" />
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="复制回调地址"
                  onClick={() =>
                    void navigator.clipboard.writeText(REDIRECT_URI).then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    })
                  }
                >
                  {copied ? <Check className="size-3.5 text-st-done" /> : <Copy className="size-3.5" />}
                </Button>
              </div>
            )}
          </div>
        )}
      </Step>
    </div>
  );
}

// ===== 偏好 =====

function PrefsSection() {
  const [theme, setTheme] = useTheme();
  const [prefs, setPrefs] = usePrefs();
  return (
    <Block id="prefs" title="偏好">
      <div className="onair-panel px-5">
        <Row label="外观">
          <Segmented
            size="sm"
            value={theme}
            onChange={setTheme}
            items={[
              { value: "light", label: "亮色" },
              { value: "dark", label: "暗色" },
              { value: "system", label: "跟随系统" },
            ]}
          />
        </Row>
        <Row label="新收藏默认仅自己可见" desc="只影响新加入的收藏；已有收藏保持 Bangumi 上的公开设置">
          <Switch checked={prefs.defaultPrivate} onCheckedChange={(v) => setPrefs({ defaultPrivate: v })} />
        </Row>
        <Row label="模糊 R18 封面">
          <Switch checked={prefs.blurNsfw} onCheckedChange={(v) => setPrefs({ blurNsfw: v })} />
        </Row>
        <Row label="屏蔽其他人的吐槽" desc="条目页不再显示吐槽箱和日志评论；你自己的短评仍可查看和编辑">
          <Switch checked={prefs.hideComments} onCheckedChange={(v) => setPrefs({ hideComments: v })} />
        </Row>
        <Row label="侧边栏收起为图标">
          <Switch checked={prefs.sidebarCollapsed} onCheckedChange={(v) => setPrefs({ sidebarCollapsed: v })} />
        </Row>
      </div>
    </Block>
  );
}

// ===== 代理 =====

function ProxySection() {
  const [url, setUrl] = useState("");
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [saved, setSaved] = useState<ProxyConfig | null>(null);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void getStore<ProxyConfig>(StoreKeys.proxy).then((p) => {
      setSaved(p ?? null);
      setUrl(p?.url ?? "");
      setUser(p?.username ?? "");
      setPass(p?.password ?? "");
    });
  }, []);

  const dirty = useMemo(
    () => url.trim() !== (saved?.url ?? "") || user.trim() !== (saved?.username ?? "") || pass !== (saved?.password ?? ""),
    [url, user, pass, saved],
  );

  async function save() {
    setMsg(null);
    try {
      if (!url.trim()) {
        await deleteStore(StoreKeys.proxy);
        await activateProxy(null);
        setSaved(null);
        setMsg({ ok: true, text: "已关闭代理，恢复直连" });
        return;
      }
      const cfg: ProxyConfig = { url: url.trim(), username: user.trim(), password: pass };
      await setStore(StoreKeys.proxy, cfg);
      await activateProxy(cfg);
      setSaved(cfg);
      setMsg({ ok: true, text: "已保存，对所有请求立即生效" });
    } catch (e) {
      setMsg({ ok: false, text: `保存失败：${errText(e)}` });
    }
  }

  async function test() {
    setMsg(null);
    setTesting(true);
    const r = await testProxy({ url, username: user, password: pass }).catch((e) => ({ ok: false as const, message: errText(e) }));
    setTesting(false);
    setMsg(r.ok ? { ok: true, text: "代理可用，已连通 Bangumi" } : { ok: false, text: r.message });
  }

  return (
    <Block
      id="network"
      title="网络代理"
      desc="访问 Bangumi 不稳定时，可让所有请求（含封面图片）经代理转发。留空保存即关闭。"
    >
      <div className="onair-panel space-y-3 p-5">
        <div className="space-y-1.5">
          <Label htmlFor="purl" className="text-xs">代理地址</Label>
          <Input id="purl" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://127.0.0.1:7890 或 socks5://127.0.0.1:1080" spellCheck={false} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="puser" className="text-xs">用户名（可选）</Label>
            <Input id="puser" value={user} onChange={(e) => setUser(e.target.value)} autoComplete="off" spellCheck={false} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ppass" className="text-xs">密码（可选）</Label>
            <Input id="ppass" type="password" value={pass} onChange={(e) => setPass(e.target.value)} />
          </div>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <Button variant="outline" size="sm" disabled={testing || !url.trim()} onClick={() => void test()}>
            {testing && <Loader2 className="size-3.5 animate-spin" />}
            测试连接
          </Button>
          <Button size="sm" disabled={!dirty} onClick={() => void save()}>
            保存
          </Button>
          {msg && (
            <span className={cn("text-xs", msg.ok ? "text-st-done" : "text-destructive")}>{msg.text}</span>
          )}
          {!msg && saved && !dirty && <span className="text-xs text-muted-foreground">当前使用：{saved.url}</span>}
        </div>
      </div>
    </Block>
  );
}

// ===== 数据 =====

function DataSection() {
  const { user } = useAuthUser();
  const qc = useQueryClient();
  const [dir, setDir] = useState("");
  const [last, setLast] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ path: string; payload: BackupPayload; plan: RestorePlan } | null>(null);
  const [mode, setMode] = useState<RestoreMode>("skip");
  const [restoring, setRestoring] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    void (async () => {
      setDir((await getStore<string>(StoreKeys.backupDir)) ?? "");
      setLast((await getStore<number>(StoreKeys.backupLastTime)) ?? null);
    })();
    return () => {
      mounted.current = false;
    };
  }, []);

  if (!user)
    return (
      <Block id="data" title="数据备份与恢复" desc="登录后可把全部收藏导出为本地 JSON 文件，或从备份恢复。">
        <div />
      </Block>
    );

  async function backup() {
    if (busy) return;
    setBusy(true);
    try {
      let d = dir;
      if (!d) {
        const picked = await pickBackupDir();
        if (!picked) return;
        d = picked;
        setDir(d);
        await setStore(StoreKeys.backupDir, d);
      }
      const { path, total } = await runBackup(user!.username, d, qc);
      const now = Date.now();
      setLast(now);
      await setStore(StoreKeys.backupLastTime, now);
      toast.success(`已备份 ${total} 条收藏`, { description: path });
    } catch (e) {
      toast.error("备份失败", { description: errText(e) });
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function pickRestore() {
    try {
      const picked = await open({
        multiple: false,
        directory: false,
        title: "选择备份文件",
        filters: [{ name: "备份 JSON", extensions: ["json"] }],
      });
      if (!picked || Array.isArray(picked)) return;
      const text = await invoke<string>("read_text_file", { path: picked });
      const payload = parseBackupPayload(text);
      const plan = await planRestore(user!.username, payload, qc);
      setMode("skip");
      setPreview({ path: picked, payload, plan });
    } catch (e) {
      toast.error("读取备份失败", { description: errText(e) });
    }
  }

  async function restore() {
    if (!preview || restoring) return;
    setRestoring(true);
    setProgress({ done: 0, total: 0 });
    try {
      const r = await runRestore(preview.plan, mode, (done, total) => setProgress({ done, total }));
      setPreview(null);
      const notes = [
        r.failed.length ? `${r.failed.length} 条失败（可切换到覆盖模式重跑补齐）` : null,
        r.tagsDropped ? `${r.tagsDropped} 条的个人标签未恢复` : null,
      ].filter(Boolean);
      toast.success(`恢复完成：新增 ${r.added} 条${mode === "overwrite" ? `、覆盖 ${r.patched} 条` : ""}`, {
        description: notes.join("；") || undefined,
      });
    } catch (e) {
      toast.error("恢复失败", { description: errText(e) });
    } finally {
      await qc.invalidateQueries({ queryKey: qk.library(user!.username) });
      await qc.invalidateQueries({ queryKey: qk.watching(user!.username) });
      setRestoring(false);
      setProgress(null);
    }
  }

  return (
    <Block
      id="data"
      title="数据备份与恢复"
      desc="把全部收藏（状态、评分、进度、短评、标签、可见性）导出为带时间戳的 JSON 文件，每次生成新文件不覆盖。"
    >
      <div className="onair-panel px-5">
        <Row label="备份目录" desc={dir || "首次备份时选择"}>
          <div className="flex gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                const d = await pickBackupDir(dir || undefined).catch(() => null);
                if (d) {
                  setDir(d);
                  await setStore(StoreKeys.backupDir, d);
                }
              }}
            >
              更改
            </Button>
            {dir && (
              <Button variant="ghost" size="icon-sm" aria-label="打开目录" onClick={() => void openPath(dir).catch((e) => toast.error(errText(e)))}>
                <FolderOpen className="size-4" />
              </Button>
            )}
          </div>
        </Row>
        <Row label="立即备份" desc={last ? `上次备份：${fmtDateTime(last)}` : "还没有备份过"}>
          <Button size="sm" disabled={busy} onClick={() => void backup()}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <HardDriveDownload className="size-3.5" />}
            备份
          </Button>
        </Row>
        <Row label="从备份恢复" desc="补回缺失的收藏，可选择是否覆盖已有条目；不会删除任何收藏">
          <Button size="sm" variant="outline" onClick={() => void pickRestore()}>
            <HardDriveUpload className="size-3.5" />
            选择文件
          </Button>
        </Row>
      </div>

      <Dialog open={!!preview} onOpenChange={(o) => !o && !restoring && setPreview(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>从备份恢复</DialogTitle>
            <DialogDescription className="break-all">{preview?.path}</DialogDescription>
          </DialogHeader>
          {preview && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-3 gap-2 text-center">
                <Stat label="备份条目" value={preview.plan.total} />
                <Stat label="将新增" value={preview.plan.toAdd.length} />
                <Stat label="已存在" value={preview.plan.toPatch.length} />
              </div>
              <div className="text-xs text-muted-foreground">
                来自 @{preview.payload.username} · {fmtDateTime(preview.payload.exportedAt)}
              </div>
              <Segmented
                value={mode}
                onChange={setMode}
                items={[
                  { value: "skip", label: "跳过已收藏" },
                  { value: "overwrite", label: "用备份覆盖" },
                ]}
              />
              {progress && progress.total > 0 && (
                <div className="space-y-1">
                  <div className="h-1 overflow-hidden bg-muted">
                    <div className="h-full bg-primary transition-[width]" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {progress.done} / {progress.total}
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" disabled={restoring} onClick={() => setPreview(null)}>
              取消
            </Button>
            <Button disabled={restoring} onClick={() => void restore()}>
              {restoring && <Loader2 className="size-3.5 animate-spin" />}
              开始恢复
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Block>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[4px] border-2 border-[var(--line)] bg-muted px-2 py-2.5">
      <div className="font-display text-xl font-black tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

// ===== 关于 =====

const SHORTCUTS: [string, string][] = [
  ["Ctrl K 或 /", "搜索"],
  ["Ctrl 1–5", "切换页面"],
  ["Alt ← / 鼠标侧键 / Esc", "后退"],
  ["Alt →", "前进"],
  ["Ctrl ,", "设置"],
  ["右键条目", "更多操作"],
];

function AboutSection() {
  return (
    <Block id="about" title="关于">
      <div className="onair-panel p-5">
        <div className="flex items-center gap-3">
          <OnAirMark className="size-14" />
          <div>
            <div className="font-display text-[16px] font-extrabold">追番计划</div>
            <div className="text-xs text-muted-foreground">v{import.meta.env.VITE_APP_VERSION} · 基于 Bangumi API 的追番桌面应用</div>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{v}</span>
              <kbd className="rounded-[3px] border-2 border-[var(--line)] bg-card px-1.5 py-0.5 font-display text-[11px] font-bold shadow-[1.5px_1.5px_0_var(--hard-shadow)]">
                {k}
              </kbd>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {[
            ["项目仓库", "https://github.com/GitZhiQing/anime-watchlist"],
            ["问题反馈", "https://github.com/GitZhiQing/anime-watchlist/issues"],
            ["Bangumi", "https://bgm.tv"],
          ].map(([l, h]) => (
            <Button key={h} variant="outline" size="sm" onClick={() => void openUrl(h)}>
              {l}
              <ExternalLink className="size-3" />
            </Button>
          ))}
        </div>
        <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
          条目数据来自 Bangumi 番组计划，版权归 Bangumi 及其贡献者所有；你的收藏数据存储在 Bangumi
          账号中，本应用只在本地保存登录凭据与偏好。本应用为第三方开源项目，与 Bangumi 无官方隶属关系。
        </p>
      </div>
    </Block>
  );
}
