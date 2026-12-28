// H2-7 — moved unchanged from functions/import-html-exam.js: the small HTML parser and the DOM helpers of the exam import.


// ==========================================================
// HTML constants
// ==========================================================

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr"
]);


// ==========================================================
// HTML entities
// ==========================================================

function decodeEntities(value) {
  return String(value || "")
    .replace(
      /&nbsp;/gi,
      " "
    )
    .replace(
      /&amp;/gi,
      "&"
    )
    .replace(
      /&lt;/gi,
      "<"
    )
    .replace(
      /&gt;/gi,
      ">"
    )
    .replace(
      /&quot;/gi,
      "\""
    )
    .replace(
      /&#39;|&apos;/gi,
      "'"
    )
    .replace(
      /&#(\d+);/g,
      (_, number) =>
        String.fromCodePoint(
          Number(number)
        )
    )
    .replace(
      /&#x([0-9a-f]+);/gi,
      (_, number) =>
        String.fromCodePoint(
          parseInt(
            number,
            16
          )
        )
    );
}


// ==========================================================
// Parse HTML attributes
// ==========================================================

function parseAttrs(source) {
  const attrs = {};

  const regex =
    /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  let match;

  while (
    (match = regex.exec(source))
  ) {
    const key =
      String(
        match[1] || ""
      ).toLowerCase();

    if (
      !key ||
      key === "<" ||
      key.startsWith("/")
    ) {
      continue;
    }

    attrs[key] =
      decodeEntities(
        match[2] ??
        match[3] ??
        match[4] ??
        ""
      );
  }

  return attrs;
}


// ==========================================================
// Small HTML parser
//
// No external npm package required.
// We only need enough DOM structure for the exam HTML files.
// ==========================================================

function parseHtml(html) {
  const cleaned =
    String(html || "")
      .replace(
        /<!--([\s\S]*?)-->/g,
        ""
      )
      .replace(
        /<style\b[^>]*>[\s\S]*?<\/style>/gi,
        ""
      )
      .replace(
        /<script\b[^>]*>[\s\S]*?<\/script>/gi,
        ""
      );

  const root = {
    tag: "#root",
    attrs: {},
    children: [],
    parent: null
  };

  let current = root;

  const tokens =
    cleaned.match(
      /<[^>]+>|[^<]+/g
    ) || [];

  for (const token of tokens) {

    // ------------------------------------------------------
    // Closing tag
    // ------------------------------------------------------

    if (
      token.startsWith("</")
    ) {
      const match =
        token.match(
          /^<\/\s*([^\s>]+)/
        );

      const tag =
        match?.[1]
          ?.toLowerCase();

      if (!tag) {
        continue;
      }

      let node =
        current;

      while (
        node !== root &&
        node.tag !== tag
      ) {
        node =
          node.parent;
      }

      if (
        node !== root
      ) {
        current =
          node.parent;
      }

      continue;
    }


    // ------------------------------------------------------
    // Doctype etc.
    // ------------------------------------------------------

    if (
      token.startsWith("<!") ||
      token.startsWith("<?")
    ) {
      continue;
    }


    // ------------------------------------------------------
    // Opening tag
    // ------------------------------------------------------

    if (
      token.startsWith("<")
    ) {
      const match =
        token.match(
          /^<\s*([^\s/>]+)/
        );

      if (!match) {
        continue;
      }

      const tag =
        match[1]
          .toLowerCase();

      const attrText =
        token.slice(
          match[0].length,
          -1
        );

      const node = {
        tag,
        attrs:
          parseAttrs(
            attrText
          ),
        children: [],
        parent:
          current
      };

      current.children.push(
        node
      );

      if (
        !VOID_TAGS.has(tag) &&
        !token.endsWith("/>")
      ) {
        current =
          node;
      }

      continue;
    }


    // ------------------------------------------------------
    // Text node
    // ------------------------------------------------------

    current.children.push({
      tag: "#text",
      text:
        decodeEntities(
          token
        ),
      attrs: {},
      children: [],
      parent:
        current
    });
  }

  return root;
}


// ==========================================================
// DOM helpers
// ==========================================================

function classList(node) {
  return String(
    node?.attrs?.class || ""
  )
    .split(/\s+/)
    .filter(Boolean);
}


function hasClass(
  node,
  className
) {
  return classList(node)
    .includes(
      className
    );
}


function findAll(
  node,
  predicate,
  result = []
) {
  for (
    const child
    of node?.children || []
  ) {
    if (
      child.tag === "#text"
    ) {
      continue;
    }

    if (
      predicate(child)
    ) {
      result.push(
        child
      );
    }

    findAll(
      child,
      predicate,
      result
    );
  }

  return result;
}


function findFirst(
  node,
  predicate
) {
  for (
    const child
    of node?.children || []
  ) {
    if (
      child.tag === "#text"
    ) {
      continue;
    }

    if (
      predicate(child)
    ) {
      return child;
    }

    const found =
      findFirst(
        child,
        predicate
      );

    if (found) {
      return found;
    }
  }

  return null;
}


function textContent(node) {
  if (!node) {
    return "";
  }

  if (
    node.tag === "#text"
  ) {
    return node.text;
  }

  return (
    node.children || []
  )
    .map(
      textContent
    )
    .join(" ")
    .replace(
      /\s+/g,
      " "
    )
    .trim();
}


function escapeHtml(value) {
  return String(value || "")
    .replace(
      /&/g,
      "&amp;"
    )
    .replace(
      /</g,
      "&lt;"
    )
    .replace(
      />/g,
      "&gt;"
    )
    .replace(
      /"/g,
      "&quot;"
    );
}


function serializeNode(node) {
  if (
    node.tag === "#text"
  ) {
    return escapeHtml(
      node.text
    );
  }

  const attrs =
    Object
      .entries(
        node.attrs || {}
      )
      .map(
        ([key, value]) =>
          value === ""
            ? key
            : `${key}="${escapeHtml(
                value
              )}"`
      )
      .join(" ");

  const open =
    `<${node.tag}${
      attrs
        ? ` ${attrs}`
        : ""
    }>`;


  if (
    VOID_TAGS.has(
      node.tag
    )
  ) {
    return open;
  }

  return (
    open +
    (
      node.children || []
    )
      .map(
        serializeNode
      )
      .join("") +
    `</${node.tag}>`
  );
}


function innerHtml(node) {
  return (
    node?.children || []
  )
    .map(
      serializeNode
    )
    .join("");
}


function ancestors(node) {
  const result = [];

  for (
    let parent =
      node?.parent;
    parent;
    parent =
      parent.parent
  ) {
    result.push(
      parent
    );
  }

  return result;
}


module.exports = {
  parseHtml,
  hasClass,
  findAll,
  findFirst,
  textContent,
  innerHtml,
  ancestors
};
