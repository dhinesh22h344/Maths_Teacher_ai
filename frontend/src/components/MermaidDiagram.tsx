import { useEffect, useRef, useState } from "react";
import mermaid from "mermaid";

mermaid.initialize({
  startOnLoad: false,
  theme: "dark",
  securityLevel: "loose",
  fontFamily: "inherit",
});

interface Props {
  chart: string;
  className?: string;
}

export function MermaidDiagram({ chart, className = "" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    if (!chart.trim() || !ref.current) return;
    setError(null);
    const id = "mermaid-" + Math.random().toString(36).slice(2);
    mermaid
      .render(id, chart)
      .then(({ svg: s }) => {
        setSvg(s);
      })
      .catch((e) => {
        setError(e.message || "Failed to render diagram");
        setSvg(null);
      });
  }, [chart]);

  if (error) {
    return (
      <div className={`text-amber-400 text-sm p-2 rounded bg-slate-800/50 ${className}`}>
        Diagram error: {error}
      </div>
    );
  }
  if (svg) {
    return (
      <div
        ref={ref}
        className={`mermaid-diagram overflow-x-auto my-2 ${className}`}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  }
  return (
    <div ref={ref} className={`text-slate-500 text-sm p-2 ${className}`}>
      Rendering diagram...
    </div>
  );
}
