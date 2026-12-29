"use client";

// Auto-growing textarea adapted from Julien Thibeaut's MIT-licensed Prompt Kit,
// components/prompt-kit/prompt-input.tsx at 5a9496635cc0e1bf7679fe2a9e35d9b36b99c08a.
// See docs/UI_COMPONENT_SOURCES.md for the notice.
import {
  useLayoutEffect,
  useImperativeHandle,
  useRef,
  type ComponentProps,
  type RefObject,
} from "react";

type Props = Omit<ComponentProps<"textarea">, "ref" | "value"> & {
  field: RefObject<HTMLTextAreaElement | null>;
  value: string;
  maxHeight?: number;
};

export function PromptTextarea({
  field,
  value,
  maxHeight = 220,
  ...props
}: Props) {
  const local = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(field, () => local.current!, []);
  useLayoutEffect(() => {
    const el = local.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, maxHeight) + "px";
  }, [value, maxHeight]);
  return <textarea {...props} rows={2} ref={local} value={value} />;
}
