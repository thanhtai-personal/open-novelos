import { useState } from "react";

export function useToggleState(initial = false) {
  const [value, setValue] = useState(initial);
  return {
    value,
    setValue,
    open: () => setValue(true),
    close: () => setValue(false),
    toggle: () => setValue((current) => !current),
  };
}
