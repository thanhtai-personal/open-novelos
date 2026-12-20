import { useState } from "react";

export function useMobileDetailState(initial = false) {
  return useState(initial);
}
