import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Search,
  Sparkles
} from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState, PageHeader, Section } from "../components/ui";
import {
  categoryLabels,
  categoryOrder,
  getMethod,
  methods,
  pageLabels
} from "../data/methods";
import { useRouter } from "../router";
import type { MethodCategory, Page } from "../types";

export function MethodLibraryPage() {
  const { location, navigate } = useRouter();
  const methodId = location.params.get("method");
  const selectedMethod = getMethod(methodId);
  const initialCategory = location.params.get("category") as MethodCategory | null;
  const [category, setCategory] = useState<MethodCategory | "all">(
    initialCategory && categoryOrder.includes(initialCategory)
      ? initialCategory
      : "all"
  );
  const [query, setQuery] = useState("");

  const visibleMethods = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return methods.filter((method) => {
      const matchesCategory = category === "all" || method.category === category;
      const matchesQuery =
        !normalized ||
        method.name.toLowerCase().includes(normalized) ||
        method.one_liner.toLowerCase().includes(normalized) ||
        method.when_to_use.toLowerCase().includes(normalized) ||
        method.steps.some((step) => step.toLowerCase().includes(normalized)) ||
        method.trigger_signals.some((signal) =>
          signal.toLowerCase().includes(normalized)
        ) ||
        method.id.toLowerCase().includes(normalized);
      return matchesCategory && matchesQuery;
    });
  }, [category, query]);

  if (selectedMethod) {
    const toolDestination = destinationForPage(selectedMethod.page);
    return (
      <>
        <PageHeader
          eyebrow={`${selectedMethod.category} · ${selectedMethod.category_label}`}
          title={selectedMethod.name}
          description={selectedMethod.one_liner}
          actions={
            <button
              type="button"
              className="button button--secondary"
              onClick={() => navigate(`/methods?category=${selectedMethod.category}`)}
            >
              <ArrowLeft size={16} />
              返回列表
            </button>
          }
        />

        {selectedMethod.referral ? (
          <section className="method-warning">
            <AlertTriangle size={18} />
            <div>
              <strong>只读参考，涉及专业支持</strong>
              <p>这个方法可能触及医疗、深层心理或安全议题，工具不会给出进一步建议。</p>
            </div>
          </section>
        ) : null}

        <div className="method-detail-grid">
          <article className="method-detail-main">
            <Section title="什么时候用" description={selectedMethod.when_to_use}>
              <div className="signal-list">
                {selectedMethod.trigger_signals.map((signal) => (
                  <span key={signal}>{signal}</span>
                ))}
              </div>
            </Section>
            <Section title="步骤">
              <ol className="method-steps">
                {selectedMethod.steps.map((step, index) => (
                  <li key={step}>
                    <span>{index + 1}</span>
                    <p>{step}</p>
                  </li>
                ))}
              </ol>
            </Section>
          </article>

          <aside className="method-detail-side">
            <span className="status-label">方法信息</span>
            <dl>
              <div>
                <dt>编号</dt>
                <dd>{selectedMethod.id}</dd>
              </div>
              <div>
                <dt>来源</dt>
                <dd>
                  {selectedMethod.source_chapter} · {selectedMethod.source_page}
                </dd>
              </div>
              <div>
                <dt>对应页面</dt>
                <dd>{pageLabels[selectedMethod.page]}</dd>
              </div>
              <div>
                <dt>对应工具</dt>
                <dd>{selectedMethod.tool}</dd>
              </div>
            </dl>
            {toolDestination ? (
              <button
                type="button"
                className="button button--primary"
                onClick={() => navigate(toolDestination)}
              >
                <Sparkles size={16} />
                去使用该工具
              </button>
            ) : null}
          </aside>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="应对方法"
        title="63 个方法，按需查一个"
        description="这里只读，不要求照着全部做。只挑一个能放进当前情境的方法。"
      />

      <div className="library-toolbar">
        <div className="search-field">
          <Search size={17} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索方法、编号或问题"
            aria-label="搜索方法"
          />
        </div>
        <span>当前显示 {visibleMethods.length} 个</span>
      </div>

      <nav className="category-tabs" aria-label="方法分类">
        <button
          type="button"
          className={category === "all" ? "is-active" : ""}
          onClick={() => setCategory("all")}
        >
          全部
        </button>
        {categoryOrder.map((item) => (
          <button
            type="button"
            key={item}
            className={category === item ? "is-active" : ""}
            onClick={() => setCategory(item)}
          >
            {item} · {categoryLabels[item]}
          </button>
        ))}
      </nav>

      {visibleMethods.length === 0 ? (
        <EmptyState
          title="没有匹配的方法"
          description="换一个关键词，或者清空分类再看一次。"
          icon={<BookOpen size={22} />}
        />
      ) : (
        <div className="method-grid">
          {visibleMethods.map((method) => (
            <button
              type="button"
              key={method.id}
              className="method-card"
              onClick={() => navigate(`/methods?method=${method.id}`)}
            >
              <span className="method-card__topline">
                <strong>{method.id}</strong>
                <small>{method.category_label}</small>
              </span>
              <h2>{method.name}</h2>
              <p>{method.one_liner}</p>
              <span className="method-card__link">
                查看步骤
                <ArrowRight size={16} />
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function destinationForPage(page: Page) {
  const destinations: Record<Page, string | null> = {
    assistant: "/assistant",
    tasks: "/tasks",
    home: "/assistant",
    inbox: "/inbox",
    task_clarifier: "/clarify",
    task_detail: "/task",
    ai_clarifier: "/assistant?mode=clarify",
    ai_planner: "/schedule",
    start_mode: "/start",
    rescue_mode: "/rescue",
    method_library: null
  };
  return destinations[page];
}
