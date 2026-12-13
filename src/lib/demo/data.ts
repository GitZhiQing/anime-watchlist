// 演示用户与收藏意图：条目全部使用真实 Bangumi ID（真实封面、评分、资料在线获取），
// 只有「用户是谁、看到第几话、评分与短评」是虚构的。人物设定：偏爱恋爱番的观众。
// 所有真实数据均以匿名方式读取公开接口，不携带、不修改任何真实账号数据。

// 虚构用户的头像（首字圆形头像；非番剧封面）
const DEMO_AVATAR = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f78fb3"/><stop offset="1" stop-color="#b03a5e"/></linearGradient></defs><rect width="96" height="96" rx="48" fill="url(#a)"/><text x="48" y="63" text-anchor="middle" font-family="Microsoft YaHei, sans-serif" font-size="42" font-weight="600" fill="#fff">恋</text></svg>`,
)}`;

export const DEMO_USER = {
  id: 900001,
  username: "demo_momoi",
  nickname: "桃井 恋",
  user_group: 10,
  avatar: { large: DEMO_AVATAR, medium: DEMO_AVATAR, small: DEMO_AVATAR },
  sign: "恋爱番补完计划中｜偏爱校园与青涩告白",
};

export interface DemoEntry {
  /** 真实 Bangumi 条目 ID */
  id: number;
  /** 1 想看 2 看过 3 在看 4 搁置 5 抛弃 */
  status: number;
  /** 已看话数（虚构） */
  watched: number;
  /** 我的评分（虚构，0 = 未评分） */
  rate: number;
  comment?: string;
  tags: string[];
  /** 多少天前更新（虚构，用于「最近更新」排序） */
  daysAgo: number;
}

export const DEMO_ENTRIES: DemoEntry[] = [
  // 本季正在播出
  { id: 548156, status: 3, watched: 8, rate: 9, comment: "羽毛球和恋爱都很好看，青春感拉满。", tags: ["恋爱", "校园", "本季"], daysAgo: 0 },
  { id: 665390, status: 3, watched: 4, rate: 8, comment: "群像很细腻，慢慢看。", tags: ["恋爱", "校园"], daysAgo: 1 },
  { id: 637802, status: 3, watched: 6, rate: 8, tags: ["恋爱", "喜剧"], daysAgo: 1 },
  { id: 634708, status: 3, watched: 10, rate: 0, comment: "追着玩的，意外地甜。", tags: ["恋爱", "校园"], daysAgo: 3 },
  // 补番中（已完结）
  { id: 394260, status: 3, watched: 5, rate: 9, comment: "为什么我现在才开始补这部。", tags: ["恋爱", "校园", "补番"], daysAgo: 2 },
  // 想看
  { id: 464376, status: 1, watched: 0, rate: 0, tags: ["恋爱", "喜剧"], daysAgo: 4 },
  { id: 393037, status: 1, watched: 0, rate: 0, tags: ["恋爱", "日常"], daysAgo: 5 },
  { id: 381793, status: 3, watched: 12, rate: 8, comment: "已追完，甜而不腻。", tags: ["恋爱", "校园"], daysAgo: 7 },
  { id: 621108, status: 1, watched: 0, rate: 0, tags: ["恋爱", "少女向"], daysAgo: 2 },
  // 看过
  { id: 100444, status: 2, watched: 22, rate: 10, comment: "结局之后很久都没能走出来。", tags: ["恋爱", "音乐", "催泪"], daysAgo: 6 },
  { id: 909, status: 2, watched: 25, rate: 10, comment: "龙虎一生推，掌中老虎最可爱。", tags: ["恋爱", "校园", "经典"], daysAgo: 9 },
  { id: 207573, status: 2, watched: 12, rate: 9, comment: "最干净的初恋，ED 一响就鼻酸。", tags: ["恋爱", "校园"], daysAgo: 12 },
  { id: 27364, status: 2, watched: 22, rate: 9, comment: "不是恋爱番却让我心动了很多次。", tags: ["校园", "推理", "青春"], daysAgo: 16 },
  { id: 100449, status: 2, watched: 12, rate: 9, comment: "每年都重看一遍，笑点不过时。", tags: ["恋爱", "喜剧"], daysAgo: 22 },
  { id: 248175, status: 2, watched: 12, rate: 9, comment: "头脑战名不虚传。", tags: ["恋爱", "喜剧"], daysAgo: 28 },
  { id: 240038, status: 2, watched: 13, rate: 8, comment: "麻衣学姐的魅力无法挡。", tags: ["恋爱", "奇幻"], daysAgo: 35 },
  { id: 219200, status: 2, watched: 12, rate: 8, comment: "被捉弄也是一种幸福。", tags: ["恋爱", "日常"], daysAgo: 44 },
  { id: 315069, status: 2, watched: 13, rate: 8, comment: "直球恋爱，看着很舒服。", tags: ["恋爱", "校园"], daysAgo: 52 },
  { id: 90880, status: 2, watched: 1, rate: 9, comment: "饼藏真的太好了。", tags: ["恋爱", "剧场版"], daysAgo: 60 },
  { id: 29648, status: 2, watched: 13, rate: 8, comment: "中二病也要好好谈恋爱。", tags: ["恋爱", "校园"], daysAgo: 75 },
  { id: 41488, status: 2, watched: 24, rate: 8, comment: "结局有点意难平，但值得看。", tags: ["恋爱", "校园", "催泪"], daysAgo: 90 },
  // 搁置 / 抛弃
  { id: 301541, status: 4, watched: 4, rate: 0, tags: ["恋爱", "喜剧"], daysAgo: 40 },
  { id: 256114, status: 5, watched: 2, rate: 5, comment: "不太对我的口味，先弃了。", tags: ["恋爱", "后宫"], daysAgo: 100 },
  // 在读（真实漫画）
  { id: 51158, status: 3, watched: 42, rate: 9, comment: "动画看完接着补漫画。", tags: ["漫画", "恋爱"], daysAgo: 2 },
];

export function interestOf(e: DemoEntry) {
  return {
    type: e.status,
    rate: e.rate,
    epStatus: e.watched,
    volStatus: 0,
    comment: e.comment ?? "",
    tags: e.tags,
    private: false,
    updatedAt: Math.floor(Date.now() / 1000) - e.daysAgo * 86400,
  };
}

export function entryById(id: number) {
  return DEMO_ENTRIES.find((e) => e.id === id);
}
