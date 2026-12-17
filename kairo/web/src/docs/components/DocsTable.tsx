import type { ReactNode } from "react";

interface DocsTableProps {
  caption: string;
  columns: string[];
  rows: ReactNode[][];
  rowHeaders?: boolean;
}

export function DocsTable({
  caption,
  columns,
  rows,
  rowHeaders = false,
}: DocsTableProps) {
  return (
    <div
      className="docs-table-wrap"
      role="region"
      aria-label={caption}
      tabIndex={0}
    >
      <table className="docs-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) =>
                rowHeaders && cellIndex === 0 ? (
                  <th key={cellIndex} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={cellIndex}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
