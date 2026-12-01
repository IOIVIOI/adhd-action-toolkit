# CloudBase 测试版部署开发指令

## 目标

在当前 CloudBase 免费体验环境中新增 `/beta/` 测试版，供组员小范围测试。

正式站保持：

```text
/
```

测试版：

```text
/beta/
```

不得覆盖正式站。

---

## 必须修改

### 1. Vite base 路径

`vite.config.ts` 增加：

```ts
const basePath = env.VITE_BASE_PATH || "/";
```

并设置：

```ts
base: basePath
```

PWA 同步：

```ts
start_url: basePath
scope: basePath
```

保证 `/beta/` 下 JS、CSS、图标和 manifest 路径正确。

### 2. Beta 构建

新增 `.env.beta`：

```text
VITE_BASE_PATH=/beta/
VITE_STORAGE_PREFIX=adhd_action_toolkit_beta
```

新增脚本：

```json
"build:beta": "tsc -b && vite build --mode beta"
```

测试版构建输出到：

```text
dist-beta/
```

正式 `dist/` 不受影响。

### 3. localStorage 隔离

禁止正式版和 `/beta/` 共用 key。

统一通过：

```ts
const prefix = import.meta.env.VITE_STORAGE_PREFIX || "adhd_action_toolkit";
```

需要隔离：

- tasks/sessions；
- DailyPlan；
- timer；
- active today；
- welcome 状态；
- 其他 localStorage key。

建议：

```text
正式：adhd_action_toolkit_v1
测试：adhd_action_toolkit_beta_v1
```

---

## 部署

CloudBase 环境：

```text
adhd-toolkit-d0gfjf96d9047ede2
```

构建：

```powershell
npm run build:beta
```

部署静态文件：

```powershell
tcb hosting deploy ./dist-beta /beta -e adhd-toolkit-d0gfjf96d9047ede2 --safe --verify --entry index.html
```

测试地址：

```text
https://adhd-toolkit-d0gfjf96d9047ede2-1495858718.tcloudbaseapp.com/beta/
```

不得执行根路径覆盖：

```text
tcb hosting deploy ./dist-beta /
```

---

## 云函数与接口

测试版复用正式环境云函数：

- `deepseek`
- `files-extract`

必须确认：

```text
/api/deepseek/chat/completions
/api/files/extract
```

在测试版页面中可访问。

如果 `files-extract` 尚未部署，先部署该函数，但不要覆盖正式静态站。

---

## GitHub Actions

新增手动触发的：

```text
.github/workflows/deploy-beta.yml
```

触发：

```text
workflow_dispatch
```

步骤：

1. checkout；
2. Node 20；
3. `npm ci`；
4. `npm run lint`；
5. `npm run build:beta`；
6. CloudBase CLI 登录；
7. 部署云函数（如尚未部署）；
8. `tcb hosting deploy ./dist-beta /beta ...`；
9. 健康检查 `/beta/`。

Secrets：

```text
TENCENTCLOUD_SECRETID
TENCENTCLOUD_SECRETKEY
CLOUDBASE_ENV_ID
DEEPSEEK_API_KEY
CLOUDBASE_SITE_URL
```

---

## 组员测试范围

让组员测试：

1. 捕获任务；
2. AI 快速访谈；
3. 保存任务树；
4. 从任务列表重新打开任务树；
5. 编辑节点并保存；
6. 节点级细化；
7. 应用子树提案；
8. 上传 PDF/DOCX；
9. 保存任务树但不启动；
10. 再次进入详情页启动任务；
11. 删除任务并撤销；
12. 手机和桌面各走一遍。

---

## 验收

- `/beta/` 页面可打开；
- 静态资源不 404；
- 正式 `/` 完全不受影响；
- 测试版 localStorage 与正式版隔离；
- 测试版任务树能保存和恢复；
- 节点细化可完整应用；
- 附件接口可用；
- AI 接口可用；
- 返回、空状态、错误状态正常；
- `npm run lint` 通过；
- `npm run build` 通过；
- `npm run build:beta` 通过；
- 不提交 `.env`、`cloudbaserc.local.json`、`.tools/`；
- 密钥只使用 CloudBase 环境变量和 GitHub Secrets。

---

## Git

- 分支：`feature/ai-interview-planning`
- 不修改 `main`
- 不覆盖 `v0.1.0-site-baseline`
