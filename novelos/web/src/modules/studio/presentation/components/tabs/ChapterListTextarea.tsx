import { useLayoutEffect, useRef, type ChangeEvent } from "react";

export function AutoGrowTextarea({
  value,
  onChange,
  expanded,
  collapsedRows,
  placeholder,
  className,
}: {
  value: string;
  onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  expanded: boolean;
  collapsedRows: number;
  placeholder: string;
  className: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const collapsedHeight = getTextareaCollapsedHeight(element, collapsedRows);
    if (!expanded) {
      element.style.height = `${collapsedHeight}px`;
      return;
    }
    const currentHeight = element.getBoundingClientRect().height || collapsedHeight;
    element.style.height = `${currentHeight}px`;
    const nextHeight = Math.max(element.scrollHeight, collapsedHeight);
    window.requestAnimationFrame(() => {
      element.style.height = `${nextHeight}px`;
    });
  }, [collapsedRows, expanded, value]);

  function resizeLive(element: HTMLTextAreaElement) {
    const collapsedHeight = getTextareaCollapsedHeight(element, collapsedRows);
    element.style.height = `${Math.max(element.scrollHeight, collapsedHeight)}px`;
  }

  return (
    <textarea
      ref={ref}
      value={value}
      rows={collapsedRows}
      onChange={(event) => {
        onChange(event);
        if (expanded) resizeLive(event.currentTarget);
      }}
      placeholder={placeholder}
      className={`${className} resize-none overflow-hidden outline-none transition-[height,border-color,background-color] duration-200 ease-out focus:border-emerald-300/50 focus:bg-slate-950/95`}
    />
  );
}

function getTextareaCollapsedHeight(element: HTMLTextAreaElement, rows: number) {
  const style = window.getComputedStyle(element);
  const lineHeight = Number.parseFloat(style.lineHeight) || 20;
  const paddingTop = Number.parseFloat(style.paddingTop) || 0;
  const paddingBottom = Number.parseFloat(style.paddingBottom) || 0;
  const borderTop = Number.parseFloat(style.borderTopWidth) || 0;
  const borderBottom = Number.parseFloat(style.borderBottomWidth) || 0;
  return Math.ceil((lineHeight * rows) + paddingTop + paddingBottom + borderTop + borderBottom);
}
