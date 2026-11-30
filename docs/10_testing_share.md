# 10 - 分享测试

## 国内正式测试环境

当前固定站点：

```text
https://adhd-toolkit-d0gfjf96d9047ede2-1495858718.tcloudbaseapp.com/
```

后续更新执行：

```powershell
npm run deploy:site
```

CloudBase 默认测试域名会显示一次风险确认页，正式对外应绑定已备案的自定义域名。

## 局域网测试

先构建，再启动允许局域网访问的预览服务：

```powershell
npm run build
npm run preview:share
```

同一 Wi-Fi 下的测试者打开终端显示的 `Network` 地址即可，例如：

```text
http://192.168.1.45:4175/
```

如果 Windows 防火墙询问是否允许 Node.js 访问网络，需要允许专用网络访问。

## 公网临时测试

保持 `preview:share` 运行，再开一个终端启动 Cloudflare 快速隧道：

```powershell
npm run tunnel:share
```

终端会输出一个 `https://*.trycloudflare.com` 地址。该地址无需账号，适合临时测试；关闭终端、电脑休眠或网络中断后地址会失效。

## DeepSeek 安全边界

- Key 保存在本机 `.env` 的 `DEEPSEEK_API_KEY`，不会进入前端构建产物。
- 浏览器只访问同源 `/api/deepseek/*`，由 Vite 预览服务代理到 DeepSeek。
- 不要把密钥改成 `VITE_DEEPSEEK_API_KEY`。
- 长期正式部署时，需要把 `/api/deepseek/*` 迁移到服务端或 Serverless Function。
