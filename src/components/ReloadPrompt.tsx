import { useCallback, useEffect, useRef, useState } from "react";
import { registerSW } from "virtual:pwa-register";

/**
 * 检测到站点发布新版本时，提示用户刷新获取最新优化。
 * 注册必须常驻（否则 service worker 不会更新），提示本身按需显示。
 */
export function ReloadPrompt() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(
    null
  );

  useEffect(() => {
    if (updateSWRef.current) return;
    updateSWRef.current = registerSW({
      onNeedRefresh() {
        setNeedRefresh(true);
      }
    });
  }, []);

  const reload = useCallback(() => {
    updateSWRef.current?.(true);
    setNeedRefresh(false);
  }, []);

  if (!needRefresh) return null;

  return (
    <div className="update-toast" role="status">
      <span>有新版本，刷新后获得最新优化</span>
      <button
        type="button"
        className="button button--primary button--compact"
        onClick={reload}
      >
        立即刷新
      </button>
      <button
        type="button"
        className="button button--ghost button--compact"
        onClick={() => setNeedRefresh(false)}
      >
        稍后
      </button>
    </div>
  );
}
