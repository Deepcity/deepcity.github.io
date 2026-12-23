export const SITE = {
  website: "https://deepcity.github.io/",
  author: "Gang Sun",
  profile: "https://github.com/Deepcity",
  desc: "Gang Sun的个人学术主页与技术博客——聚焦大语言模型系统、GPU性能仿真、分布式架构与AI基础设施研究。",
  title: "Gang Sun's Blog",
  ogImage: "og.png",
  lightAndDarkMode: true,
  postPerIndex: 5,
  postPerPage: 8,
  scheduledPostMargin: 15 * 60 * 1000, // 15 minutes
  showArchives: true,
  showBackButton: true,
  editPost: {
    enabled: true,
    text: "在 GitHub 上编辑",
    url: "https://github.com/Deepcity/deepcity.github.io/edit/main/",
  },
  dynamicOgImage: true,
  dir: "ltr",
  lang: "zh-CN",
  timezone: "Asia/Shanghai",
} as const;
