# C Ji 个人主页

霜花风格单页主页，纯静态、零依赖、无 AI 图片。

## 部署（Cloudflare + GitHub）

1. 把本目录推到 GitHub 仓库。
2. Cloudflare 后台 → Workers & Pages → Create → Connect to Git，选择该仓库。
3. 构建命令留空，部署命令 `npx wrangler deploy`（或用 Pages 时输出目录填 `.`）。
