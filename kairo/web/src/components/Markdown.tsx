import type { ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  return (
    <div className="code-block">
      <div className="code-lang">{lang || "code"}</div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

const components: Components = {
  code({ className, children }) {
    const text = String(children).replace(/\n$/, "");
    const language = /language-(\w+)/.exec(className || "")?.[1];
    if (language || text.includes("\n")) {
      return <CodeBlock code={text} lang={language} />;
    }
    return <code className="inline-code">{children}</code>;
  },
  pre({ children }) {
    return <>{children as ReactNode}</>;
  },
  table({ children }) {
    return (
      <div className="md-table-wrap" tabIndex={0}>
        <table>{children}</table>
      </div>
    );
  },
  a({ href, children }) {
    return (
      <a href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  },
};

export function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {children}
    </ReactMarkdown>
  );
}
