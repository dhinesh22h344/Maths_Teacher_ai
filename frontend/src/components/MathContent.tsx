import { BlockMath, InlineMath } from "react-katex";
import "katex/dist/katex.min.css";

/** Renders text with inline $...$ and block $$...$$ LaTeX. */
export function MathContent({ content }: { content: string }) {
  const parts: React.ReactNode[] = [];
  let key = 0;
  let pos = 0;

  const regex = /\$\$([\s\S]*?)\$\$|\$(?!\$)([^$\n]+)\$/g;

  for (const m of content.matchAll(regex)) {
    const before = content.slice(pos, m.index);
    if (before) parts.push(<span key={`t-${key++}`}>{before}</span>);
    try {
      if (m[1] !== undefined) {
        parts.push(
          <span key={`m-${key++}`} className="block my-2">
            <BlockMath math={m[1].trim()} />
          </span>
        );
      } else if (m[2] !== undefined) {
        parts.push(
          <span key={`m-${key++}`} className="inline">
            <InlineMath math={m[2].trim()} />
          </span>
        );
      }
    } catch {
      parts.push(<span key={`m-${key++}`}>{m[0]}</span>);
    }
    pos = (m.index ?? 0) + (m[0]?.length ?? 0);
  }
  if (pos < content.length) {
    parts.push(<span key={`t-${key++}`}>{content.slice(pos)}</span>);
  }

  return <span className="math-content whitespace-pre-wrap">{parts}</span>;
}
