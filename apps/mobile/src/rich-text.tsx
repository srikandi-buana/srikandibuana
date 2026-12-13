import { Linking, Text, type TextStyle } from "react-native";
import type { ReactNode } from "react";
import { theme } from "@/theme";

type Node = { tag: string; text?: string; href?: string; children: Node[] };
const BLOCKS = new Set(["p", "h2", "h3", "h4", "blockquote", "pre", "li"]);
const ALLOWED = new Set(["p", "br", "strong", "b", "em", "i", "u", "s", "strike", "h2", "h3", "h4", "ul", "ol", "li", "blockquote", "code", "pre", "a", "figure", "figcaption", "table", "thead", "tbody", "tr", "th", "td", "hr", "img"]);

function decodeEntities(input: string): string {
  return input.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, code: string) => {
    const key = code.toLowerCase();
    if (key === "amp") return "&";
    if (key === "lt") return "<";
    if (key === "gt") return ">";
    if (key === "quot") return '"';
    if (key === "apos") return "'";
    if (key === "nbsp") return " ";
    const value = key.startsWith("#x") ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
    return Number.isFinite(value) && value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : entity;
  });
}

function parseMarkup(input: string): Node {
  const root: Node = { tag: "root", children: [] };
  const stack = [root];
  const safe = input.replace(/<(script|style|iframe|object)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  const tokens = safe.match(/<[^>]*>|[^<]+/g) ?? [safe];
  for (const token of tokens) {
    if (!token.startsWith("<")) {
      if (token) stack[stack.length - 1].children.push({ tag: "#text", text: decodeEntities(token), children: [] });
      continue;
    }
    if (/^<!--/.test(token) || /^<!/.test(token) || /^<\?/.test(token)) continue;
    const closing = token.match(/^<\s*\/\s*([a-z0-9]+)/i);
    if (closing) {
      const tag = closing[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) { stack.length = i; break; }
      }
      continue;
    }
    const opening = token.match(/^<\s*([a-z0-9]+)/i);
    if (!opening) continue;
    const tag = opening[1].toLowerCase();
    if (!ALLOWED.has(tag)) continue;
    const attributes = token.slice(opening[0].length).replace(/\s*\/?\s*>$/, "");
    const hrefMatch = tag === "a" ? attributes.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) : null;
    const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3];
    const href = rawHref && /^(https?:\/\/|mailto:)/i.test(rawHref) ? decodeEntities(rawHref) : undefined;
    const imgAlt = tag === "img" ? attributes.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) : null;
    const node: Node = { tag, href, children: [] };
    if (tag === "img") node.children.push({ tag: "#text", text: `Gambar: ${decodeEntities(imgAlt?.[1] ?? imgAlt?.[2] ?? imgAlt?.[3] ?? "lampiran")}`, children: [] });
    stack[stack.length - 1].children.push(node);
    const selfClosing = /\/>$/.test(token) || ["br", "hr", "img"].includes(tag);
    if (!selfClosing) stack.push(node);
  }
  return root;
}

function tagStyle(tag: string): TextStyle | undefined {
  switch (tag) {
    case "strong": case "b": return { fontWeight: "800" };
    case "em": case "i": return { fontStyle: "italic" };
    case "u": return { textDecorationLine: "underline" };
    case "s": case "strike": return { textDecorationLine: "line-through" };
    case "h2": return { fontSize: 18, lineHeight: 25, fontWeight: "900", marginTop: 9, marginBottom: 3, color: theme.color.ink };
    case "h3": return { fontSize: 16, lineHeight: 23, fontWeight: "800", marginTop: 8, marginBottom: 3, color: theme.color.ink };
    case "h4": return { fontSize: 14, lineHeight: 21, fontWeight: "800", marginTop: 7, marginBottom: 2, color: theme.color.ink };
    case "blockquote": return { color: theme.color.muted, borderLeftWidth: 2, borderLeftColor: theme.color.border, paddingLeft: 9, fontStyle: "italic" };
    case "code": case "pre": return { fontFamily: "monospace", backgroundColor: "#F2F5F3", color: theme.color.inkSoft };
    case "a": return { color: theme.color.primary, textDecorationLine: "underline" };
    case "th": return { fontWeight: "800" };
    case "figcaption": return { color: theme.color.muted, fontSize: 11, fontStyle: "italic" };
    default: return undefined;
  }
}

function renderNodes(nodes: Node[], keyPath = "0"): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPath}-${index}`;
    if (node.tag === "#text") return node.text ?? "";
    if (node.tag === "br" || node.tag === "hr") return "\n";
    const children = renderNodes(node.children, key);
    let content: ReactNode = children;
    if (node.tag === "li") content = ["• ", ...children];
    if (node.tag === "img") content = ["\n", ...children, "\n"];
    if (node.tag === "a" && node.href) {
      const href = node.href;
      return <Text key={key} style={tagStyle(node.tag)} onPress={() => void Linking.openURL(href).catch(() => {})}>{content}</Text>;
    }
    const style = tagStyle(node.tag);
    if (style || BLOCKS.has(node.tag) || ["ul", "ol", "figure", "table", "tr", "td", "th"].includes(node.tag)) {
      const spacer = BLOCKS.has(node.tag) || node.tag === "ul" || node.tag === "ol" || node.tag === "figure";
      return <Text key={key} style={style}>{content}{spacer ? "\n" : ""}</Text>;
    }
    return <Text key={key}>{content}</Text>;
  });
}

/** Safe native rendering of stored forum rich-text HTML; unsupported media is represented by its alt text. */
export function RichText({ value, style, numberOfLines }: { value: string | null | undefined; style?: TextStyle; numberOfLines?: number }) {
  if (typeof value !== "string" || !value) return null;
  const tree = parseMarkup(value);
  return <Text style={style} numberOfLines={numberOfLines}>{renderNodes(tree.children)}</Text>;
}
