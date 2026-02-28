declare module "react-katex" {
  import { FC } from "react";
  interface BlockMathProps {
    math: string;
    errorColor?: string;
    renderError?: (error: Error) => React.ReactNode;
  }
  interface InlineMathProps {
    math: string;
    errorColor?: string;
    renderError?: (error: Error) => React.ReactNode;
  }
  export const BlockMath: FC<BlockMathProps>;
  export const InlineMath: FC<InlineMathProps>;
}
