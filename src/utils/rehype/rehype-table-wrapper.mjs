import { visit } from "unist-util-visit";

function isHiddenMathNode(node) {
  if (node.type !== "element") return false;
  if (node.tagName === "math") return true;
  const className = node.properties?.className;
  if (Array.isArray(className)) {
    return className.includes("katex-mathml");
  }
  if (typeof className === "string") {
    return className.split(/\s+/).includes("katex-mathml");
  }
  return false;
}

function extractText(node) {
  if (!node || isHiddenMathNode(node)) return "";
  if (node.type === "text") {
    return (node.value ?? "").replace(/\u200b/g, "");
  }
  if (Array.isArray(node.children)) {
    return node.children.map(extractText).join("");
  }
  return "";
}

function getRowCells(row) {
  return (row.children ?? []).filter(
    child =>
      child.type === "element" &&
      (child.tagName === "th" || child.tagName === "td")
  );
}

function collectRows(tableNode) {
  const rows = [];
  for (const child of tableNode.children ?? []) {
    if (child.type !== "element") continue;
    if (child.tagName === "tr") {
      rows.push(child);
    } else if (
      child.tagName === "thead" ||
      child.tagName === "tbody" ||
      child.tagName === "tfoot"
    ) {
      for (const grand of child.children ?? []) {
        if (grand.type === "element" && grand.tagName === "tr") {
          rows.push(grand);
        }
      }
    }
  }
  return rows;
}

function classifyTable(tableNode) {
  const rows = collectRows(tableNode);
  const colCount = rows.reduce(
    (max, row) => Math.max(max, getRowCells(row).length),
    0
  );

  if (colCount <= 1) {
    return { colCount, kind: "single" };
  }

  if (colCount === 2) {
    const firstColLengths = rows
      .map(row => getRowCells(row)[0])
      .filter(Boolean)
      .map(cell => extractText(cell).trim().length);
    const maxFirstCol = firstColLengths.reduce((m, n) => Math.max(m, n), 0);
    return {
      colCount,
      kind: maxFirstCol <= 20 ? "kv" : "two-col",
    };
  }

  return { colCount, kind: "grid" };
}

/**
 * Rehype plugin: wrap Markdown tables in a scrollable container and classify
 * table structure (`kv`, `two-col`, `single`, `grid`) for clean typography.
 */
export default function rehypeTableWrapper() {
  return tree => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "table" || !parent || typeof index !== "number") {
        return;
      }

      if (
        parent.type === "element" &&
        parent.tagName === "div" &&
        Array.isArray(parent.properties?.className) &&
        parent.properties.className.includes("table-wrapper")
      ) {
        return;
      }

      const { colCount, kind } = classifyTable(node);
      node.properties = {
        ...(node.properties ?? {}),
        "data-cols": String(colCount),
        "data-table-kind": kind,
      };

      parent.children[index] = {
        type: "element",
        tagName: "div",
        properties: {
          className: ["table-wrapper"],
        },
        children: [node],
      };
    });
  };
}
