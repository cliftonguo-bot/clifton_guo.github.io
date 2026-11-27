# Clifton Guo 网站架构与发文规范

本文件给以后在这个仓库里改站点、写文章的人和代理使用。站点是静态的：Hugo 生成 HTML，GitHub Actions 部署到 GitHub Pages。不使用自有服务器、数据库或付费域名。

## 架构

| 部分 | 选择 |
| --- | --- |
| 生成器 | Hugo |
| 主题 | PaperMod，Git 子模块 `themes/PaperMod` |
| 配置 | 根目录 `hugo.yaml` |
| 托管 | GitHub Pages 项目站点 |
| 仓库 | `cliftonguo-bot/clifton_guo.github.io` |
| 线上地址 | `https://cliftonguo-bot.github.io/clifton_guo.github.io/` |
| 部署 | `.github/workflows/hugo.yaml` |
| 编辑后台（未接通） | 根目录 `.pages.yml`，供 Pages CMS 日后连接本仓库 |

`baseURL` 必须以仓库名结尾并带斜杠。这是项目站点，页面、CSS、图片和搜索索引都挂在 `/clifton_guo.github.io/` 下面，不能写成用户站点根路径。本地 `hugo server` 会改用本机地址，链接在预览里仍然可用。生产构建由 Actions 读取 Pages 的 base URL，去掉重复斜杠后再传给 `hugo --baseURL`。

默认语言是中文，地址不带 `/zh/`。英文在 `/en/`。语言开关已经接上。中文是工作副本，英文只翻译稳定下来的文章。

## 目录

```text
content/zh/posts/          中文文章
content/zh/about.md        关于我
content/zh/archives.md     归档
content/zh/search.md       搜索
content/zh/categories/     分类说明
content/en/                英文对照，结构相同
static/images/             站点图片，含个人照片
static/favicon.svg
assets/css/extended/       覆盖 PaperMod 的样式
layouts/_markup/           让图片链接带上项目子路径
.pages.yml                 Pages CMS 字段定义
```

`public/` 和 `.hugo_build.lock` 不要提交。主题放在子模块里，不要把 PaperMod 的文件复制进仓库。提交时带上子模块记录：`git add themes/PaperMod .gitmodules`。

## 六个分类

文章的 `categories` 只能使用下面的英文名，说明写在分类页，不要另起中文分类名。

| categories 字段 | 分类页说明 |
| --- | --- |
| Economics | 经济学与学术研究 |
| Investment | 投资与资产配置 |
| Industry | 产业与商业研究 |
| AI & Technology | 人工智能与技术 |
| Essays | 社会观察与个人随笔 |
| Logbook | 学习与实践记录 |

一篇文章放一个主分类。需要交叉时用标签，不堆多个主分类。

各分类写什么：

- Economics：可被证据否定的命题，以及还缺的证据。
- Investment：约束下的配置。不写目标价、仓位建议或收益承诺。
- Industry：需求来源、供给约束、结算方式。
- AI & Technology：模型改变了哪一步工作，以及失败案例。
- Essays：比一条新闻活得更久的观察。
- Logbook：可重复的做法。正式命题另开文章，并链回日志。

## 发布一篇文章

在仓库根目录：

```bash
hugo new content/zh/posts/文章短横线名.md
hugo server
```

确认本地预览后再把 `draft` 改为 `false`。只推 `main`。Actions 会安装与本机一致的 Hugo 0.170.1，递归拉取主题子模块，构建并部署。不要把 `public/` 手工推到分支。

Front matter：

```yaml
title: 标题
date: 2026-11-27T09:00:00+08:00
draft: true
description: 列表和搜索里使用的一两句摘要
categories:
  - Economics
tags:
  - 标签
ShowToc: true
TocOpen: false
translationKey: 同一篇文章的中英文共用一个键
```

- `description` 必填。它出现在列表、meta 和搜索摘要里。
- 有两个以上标题就打开目录。`ShowToc` 已在配置里默认开启。
- 中英文是同一篇时，两边使用相同的 `translationKey`、相同的日期和对应的分类。
- 正文用 Markdown。图片放进 `static/images/`，用根路径引用，例如 `![说明](/images/example.svg)`。说明文字写清图里有什么。站点的图片渲染会把路径接到项目子路径上。
- 个人照片替换 `static/images/profile.svg`。若改用 JPG 或 PNG，同时修改 `hugo.yaml` 两种语言里的 `profileMode.imageUrl`。
- 阅读时间依赖 `hasCJKLanguage: true`，中文按字数估算，不需要手填。
- RSS 由首页输出。中文订阅地址是 `https://cliftonguo-bot.github.io/clifton_guo.github.io/index.xml`，英文是同路径下的 `en/index.xml`。

草稿不要合并进准备发布的 `main`，除非明确希望线上隐藏。`draft: true` 的文章不会进入生产构建。

## 修改后的最低检查

```bash
hugo --gc --minify --baseURL "https://cliftonguo-bot.github.io/clifton_guo.github.io/"
```

构建必须没有错误。再抽查生成的 HTML：CSS、图片和文章链接都包含 `/clifton_guo.github.io/`。本地预览用 `hugo server`，默认地址是 `http://localhost:1313/`。

## 还没接通、以后再做

- GitHub 仓库 Settings → Pages → Build and deployment → Source 选 GitHub Actions。第一次推送 `main` 之后线上才会更新。
- 社交账号只配置了 GitHub 和 RSS。邮箱、LinkedIn、X 等有真实地址后再写入 `socialIcons`。
- Pages CMS：用 GitHub 账号在 [Pages CMS](https://pagescms.org) 打开本仓库即可。`.pages.yml` 已声明中英文文章和「关于我」的富文本字段。不需要自建后台。接通前仍直接改 Markdown。
- 英文正文按篇翻译，不要求六个分类一次补齐。
