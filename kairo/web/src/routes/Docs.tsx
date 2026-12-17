import type { ComponentType } from "react";
import { Link } from "react-router-dom";
import { DocsLayout } from "../docs/DocsLayout";
import { DOC_PAGE_BY_ID, type DocPageId } from "../docs/navigation";
import { ArchitecturePage } from "../docs/pages/ArchitecturePage";
import { InstallPage } from "../docs/pages/InstallPage";
import { OverviewPage } from "../docs/pages/OverviewPage";
import { ScopePage } from "../docs/pages/ScopePage";
import { SecurityPage } from "../docs/pages/SecurityPage";
import { UsagePage } from "../docs/pages/UsagePage";
import "../docs/docs.css";

const PAGE_COMPONENTS: Record<DocPageId, ComponentType> = {
  overview: OverviewPage,
  architecture: ArchitecturePage,
  install: InstallPage,
  usage: UsagePage,
  security: SecurityPage,
  scope: ScopePage,
};

export function Docs({ page }: { page: DocPageId }) {
  const meta = DOC_PAGE_BY_ID[page];
  const Page = PAGE_COMPONENTS[page];

  return (
    <DocsLayout page={meta} pagerPageId={page}>
      <Page />
    </DocsLayout>
  );
}

export function DocsNotFound() {
  return (
    <DocsLayout
      page={{
        title: "Page not found",
        navLabel: "Not found",
        toc: [],
      }}
    >
      <header className="docs-page-header">
        <h1>Page not found</h1>
        <p className="docs-lede">
          That documentation page does not exist. Use the documentation
          navigation or return to the overview.
        </p>
      </header>
      <p>
        <Link to="/docs">Back to documentation overview</Link>
      </p>
    </DocsLayout>
  );
}
