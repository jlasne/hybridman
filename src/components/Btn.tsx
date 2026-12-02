import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

// Label in two stacked copies so CSS can roll it on hover (.roll / .roll__a / .roll__b),
// exactly like the buttons on physiquebydiogo.com. The copy is aria-hidden.
export function Roll({ children }: { children: ReactNode }) {
  return (
    <span className="roll">
      <span className="roll__a">{children}</span>
      <span className="roll__b" aria-hidden="true">
        {children}
      </span>
    </span>
  );
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export function BtnLink({ children, className = "", ...rest }: LinkProps) {
  return (
    <a className={`btn ${className}`.trim()} {...rest}>
      <Roll>{children}</Roll>
    </a>
  );
}

export function Btn({ children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={`btn ${className}`.trim()} {...rest}>
      <Roll>{children}</Roll>
    </button>
  );
}
