# C Ji 个人主页

1-bit 像素风个人主页：黑白墨水 + 抖动灰调、像素字体、按北京实时天气变的像素天空条、可点的时间线、About / 书架 / 厨房 / 篇章 / 访客五个子页。

设计基于 [xinrui-z.github.io](https://github.com/xinrui-z/xinrui-z.github.io)（Xinrui Zhou，MIT 协议），内容已全部换成 C Ji 自己的。

## 部署（Cloudflare + GitHub）

1. 把本目录推到 GitHub 仓库。
2. Cloudflare 后台 → Workers & Pages → Connect to Git，选择该仓库。
3. 构建命令留空，输出目录填 `.`（纯静态，无构建步骤）。

旧的霜花风格单页版在 git 历史里（`8f931f6` 之前），需要可回退。
