import { Link } from "@tanstack/react-router";
import type { ComponentPropsWithoutRef } from "react";

type AppLinkProps = Omit<ComponentPropsWithoutRef<"a">, "href"> & {
  href: string;
  activeOptions?: { exact?: boolean };
};

/** Client-side navigation for internal NovelOS routes; keeps global stores alive. */
export function AppLink({ href, ...props }: AppLinkProps) {
  return <Link to={href as "/"} {...props} />;
}
