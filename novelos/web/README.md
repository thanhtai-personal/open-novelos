# NovelOS Web

Frontend React/TypeScript của NovelOS.

Package/deploy root của NovelOS Studio là **`novelos/web/`**. Dependencies và `node_modules` của Studio không dùng chung với `novelos/server/`.

Boundary:

- `src/`: UI, routes, query/state và server functions của TanStack Start.
- `../server/`: NestJS API dùng chung; không đặt backend NestJS trong web.
- `../engine/`, `../bin/`, `../scripts/`, `../projects/`: runtime/tooling/story source của NovelOS, không phải frontend source.
- `../projects/demo-story/web/`: website public của truyện, là application khác.

Chạy từ repository root:

```powershell
npm run novelos:dev
npm run novelos:build
```

Hoặc chạy trực tiếp package NovelOS Web:

```powershell
npm --prefix novelos/web run dev
npm --prefix novelos/web run build
```
