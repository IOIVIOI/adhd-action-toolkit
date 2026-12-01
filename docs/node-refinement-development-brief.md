# 节点细化开发指令

## 目标

修复“继续细化选中节点”点击后没有出现对话、页面始终停留在任务树结果卡的问题。

改为：

> 用户在任务树页面内进入“节点级细化模式”，通过少量问答细化当前节点；AI 先返回子树提案，用户确认后再合并到任务树。

不新增独立页面，不跳回全局 AI 访谈页。

---

## 当前问题

1. `refineWorkPackage()` 是一次性调用，直接返回完整任务树；
2. 没有返回问题或对话状态；
3. loading 只显示在上方聊天记录中，可能不在可视区域；
4. 结果卡不变化，用户认为按钮没有反应；
5. 没有“细化前 / 细化后”的预览和确认。

---

## 目标交互

当前页面保持三栏：

```text
左侧：任务树
中间：节点细化对话
右侧：当前节点详情 / 已确认信息
```

点击按钮后：

1. 当前节点保持高亮；
2. 中间结果卡切换为“节点细化”子模式；
3. 显示面包屑：

```text
任务树 > 工作流模板 > 继续细化
```

4. AI 一次只问一个问题；
5. 提供 2–4 个快捷回答；
6. 支持文字和语音；
7. 显示细化进度；
8. 访谈结束后显示子树提案；
9. 用户点击“应用细化”后才修改任务树。

---

## 节点类型对应的提问

### work_package

询问：

- 包含哪些 action；
- 动作顺序或依赖；
- 每个 action 的完成标准；
- 需要哪些材料、确认或外部信息。

### action

询问：

- 当前仍然太大的原因；
- 是范围、标准、材料还是开始线索不清；
- 是否拆成更小的 action；
- 2 分钟备用动作；
- 停点和下次动作。

### deliverable

询问：

- 包含哪些 work package；
- 是否可并行；
- 关键路径和前置依赖。

---

## 状态模型

```ts
interface RefineState {
  nodeId: string;
  messages: InterviewMessage[];
  question: ClarifyQuestion | null;
  proposal: TaskNode[] | null;
  phase: "question" | "preview" | "applying";
}
```

页面状态：

```text
tree-ready
  → refining-node
  → refine-preview
  → tree-ready
```

---

## AI 输出契约

### 提问

```json
{
  "status": "question",
  "message": "这个工作包最想先确定哪一部分？",
  "options": ["决策步骤", "分支条件", "记忆/判断标注"],
  "progress": 35
}
```

### 提案

```json
{
  "status": "ready",
  "summary": "将工作流模板拆成 3 个动作",
  "nodes": [
    {
      "id": "new-node-1",
      "parent_id": "selected-node-id",
      "level": "action",
      "title": "列出 N1–N5 决策步骤",
      "action": "打开空白文档，列出 5 个决策步骤",
      "criteria": "文档中有 5 个编号步骤",
      "minutes": 5,
      "materials": ["电脑"],
      "start_cue": "打开空白文档",
      "stop_point": "列完第 5 步就停",
      "dependencies": [],
      "status": "todo",
      "order": 1
    }
  ],
  "unknowns": []
}
```

AI 不得直接覆盖现有任务树。

---

## 合并规则

应用细化时：

1. 保留现有所有节点；
2. 保留原节点 ID、父子关系和顺序；
3. 新节点 `parent_id` 必须指向当前节点或现有合法节点；
4. 新 action 的 `order` 接在当前节点子节点末尾；
5. 不生成重复 ID；
6. 合并后自动展开当前分支；
7. 新节点短暂高亮；
8. 默认选择提案中的第一个 action 为当前动作；
9. 用户可以取消应用，任务树不变。

---

## UI 反馈

### loading

按钮和内容区都必须显示：

```text
正在细化这个节点…
```

不要只在聊天记录上方显示 loading。

### 预览

```text
将新增 3 个动作
├─ 列出 N1–N5 决策步骤
├─ 给每步补充记忆/判断标注
└─ 补充分叉条件
```

按钮：

```text
[应用细化]
[继续补充]
[取消]
```

### 错误

- AI 不可用；
- DeepSeek Key 异常；
- CloudBase 免费额度耗尽；
- 返回格式无效。

每种错误都提供：

```text
[重试]
[手动编辑节点]
[返回任务树]
```

---

## 实施文件

- `src/pages/AIClarifierPage.tsx`
- `src/lib/interview.ts`
- `src/types.ts`
- `src/styles.css`
- 云函数无需新增；复用现有 `deepseek` 代理。

---

## 验收

- 点击“继续细化选中节点”后进入明确的细化模式；
- 不跳转独立页面；
- AI 只问当前节点相关问题；
- 一次只显示一个问题；
- 有可见 loading；
- 返回子树提案前不修改任务树；
- 应用后新增节点正确挂到父节点；
- 当前分支自动展开；
- 当前动作可切换；
- 取消后任务树不变；
- AI/额度错误有重试和手动出口；
- `npm run lint` 通过；
- `npm run build` 通过；
- 完成浏览器验证。

## Git 约束

- 分支：`feature/ai-interview-planning`
- 不修改 `main`
- 不覆盖 `v0.1.0-site-baseline`
- 不提交 `.env`、`cloudbaserc.local.json`、`.tools/`
