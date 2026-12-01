# AI 访谈 v3：UI 收敛与 GitHub 部署开发指令

## 目标

在现有 `feature/ai-interview-planning` 分支上：

1. 降低 AI 访谈页的信息密度；
2. 将任务树改为可折叠图示；
3. 明确删除“核心流程不需要 AI”；
4. 通过 GitHub Actions 部署到腾讯云 CloudBase；
5. 不再把 Vercel 当作主部署方案。

---

## 一、访谈页 UI

### 只显示一次问题

采用：

> AI 气泡中显示问题，下面直接跟回答选项。

禁止：

- AI 气泡显示一次问题；
- 下方再次用黑体重复同一问题；
- 再放一张阶段小结卡重复上下文。

### 阶段小结位置

桌面端：

- 移到右侧“已确认信息”栏；
- 显示阶段、信息覆盖度、已确认字段、待确认字段、阶段小结。

移动端：

- 不常驻显示；
- 改为“已确认 4/7 · 查看”可展开面板。

聊天区只保留：

- 当前 AI 问题；
- 快捷回答；
- 输入框、语音、发送；
- “生成初版任务树”。

### 删除

从侧边栏底部删除：

> 核心流程不需要 AI。

可以保留：

> 遇到医疗或危机信号时，只做转介。

---

## 二、任务树可视化

不要继续使用长条卡片列表。

改为：

- 桌面端：可折叠横向树图；
- 移动端：带连接线的折叠大纲；
- 默认只展开当前工作包；
- 点击节点后，在侧栏显示节点详情和编辑字段；
- 当前动作使用浅蓝底、蓝字和柔和光晕；
- 已完成节点使用绿色状态，不使用高饱和填充。

节点层级：

```text
goal
└─ deliverable
   └─ work_package
      └─ action
```

交互：

- 展开/折叠；
- 聚焦当前路径；
- 桌面端缩放/拖拽；
- 移动端不强制拖拽；
- 选择某个 action 作为当前动作；
- 编辑标题、动作、完成标准、材料、开始线索和停点。

---

## 三、正式部署目标

本项目以腾讯云 CloudBase 为唯一正式目标：

- 静态托管：Vite `dist/`
- 云函数：
  - `deepseek`
  - `files-extract`
- 前端接口：
  - `/api/deepseek/*`
  - `/api/files/extract`

Vercel 不是当前必需目标；`api/files/extract.ts` 是否删除，需在确认不再使用 Vercel 后处理。

---

## 四、GitHub Actions 部署

### GitHub Secrets

配置：

```text
TENCENTCLOUD_SECRETID
TENCENTCLOUD_SECRETKEY
CLOUDBASE_ENV_ID
DEEPSEEK_API_KEY
```

不得把任何密钥写入：

- 前端代码；
- `cloudbaserc.json`；
- GitHub 仓库；
- 构建产物。

### 工作流

触发：

- push 到 `main`；
- 手动 `workflow_dispatch`。

步骤：

1. checkout；
2. 安装 Node.js 20；
3. `npm ci`；
4. `npm run lint`；
5. `npm run build`；
6. 安装/调用 CloudBase CLI；
7. 使用 SecretID/SecretKey 登录；
8. 在 `cloudfunctions/files-extract` 安装生产依赖；
9. 部署 `deepseek` 云函数；
10. 部署 `files-extract` HTTP 云函数；
11. 部署 `dist` 到 CloudBase Hosting；
12. 配置 HTTP 路由；
13. 部署后健康检查。

### 部署命令

```powershell
tcb login --apiKeyId "$env:TENCENTCLOUD_SECRETID" --apiKey "$env:TENCENTCLOUD_SECRETKEY"
tcb fn deploy deepseek -e "$env:CLOUDBASE_ENV_ID" --force
tcb fn deploy files-extract -e "$env:CLOUDBASE_ENV_ID" --force --httpFn --path /api/files/extract
tcb hosting deploy ./dist -e "$env:CLOUDBASE_ENV_ID" --safe --verify --entry index.html
```

### 必须确认的路由

```text
/api/deepseek/*       → deepseek 云函数
/api/files/extract    → files-extract 云函数
```

---

## 五、密钥安全

当前需要立即处理：

1. 不在 `cloudbaserc.local.json` 或 `cloudbaserc.json` 中保存明文 DeepSeek key；
2. GitHub Actions 通过 Secret 注入；
3. CloudBase 函数环境变量在部署平台中配置；
4. 如果密钥曾经写入本地配置或可能被泄露，应在 DeepSeek 控制台轮换；
5. `.env`、`cloudbaserc.local.json`、`.tools/` 继续保持在 `.gitignore`。

---

## 六、验收

- AI 问题只出现一次；
- 阶段小结不再插入聊天记录；
- 桌面端右侧显示已确认信息；
- 移动端可折叠查看；
- 侧边栏不再出现“核心流程不需要 AI”；
- 任务树以横向树图/折叠大纲显示；
- 当前节点和节点编辑正常；
- `npm run lint` 通过；
- `npm run build` 通过；
- GitHub Actions 可完成构建；
- CloudBase 静态托管和两个云函数可部署；
- `/api/deepseek` 与 `/api/files/extract` 路由可访问；
- 部署后附件和 AI 访谈可用；
- 无密钥进入 Git 历史或前端 bundle。
