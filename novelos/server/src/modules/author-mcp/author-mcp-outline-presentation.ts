export type OutlineActionInput = {
  outline?: Record<string, unknown> | null;
  sufficiency?: Record<string, unknown> | null;
  projectedOutlineCount?: number;
  projectedPendingCount?: number;
};

export type OutlinePresentationMode =
  | 'overview'
  | 'current'
  | 'empty'
  | 'pending'
  | 'historical'
  | 'owner-unresolved'
  | 'activity'
  | 'selection-missing';

export type OutlinePresentationAction = {
  id: string;
  label: string;
  disabled: boolean;
};

export type OutlinePresentationInput = {
  outline?: unknown;
  units?: unknown;
  selectedNode?: unknown;
  selectionMissing?: boolean;
  selectionRequested?: boolean;
  sufficiency?: unknown;
  projection?: unknown;
  activities?: unknown;
};

export type OutlinePresentation = {
  mode: OutlinePresentationMode;
  selectedNode: Record<string, unknown> | null;
  primaryAction: OutlinePresentationAction | null;
  canValidate: boolean;
  readOnlyReason: string | null;
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function values(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function deriveOutlineNextAction(input: OutlineActionInput) {
  if (!input.outline && Number(input.projectedPendingCount ?? 0) > 0) {
    return { id: 'open_review', label: 'Mở Review', disabled: false };
  }
  if (!input.outline && Number(input.projectedOutlineCount ?? 0) > 0) {
    return {
      id: 'resolve_outline_authority',
      label: 'Kiểm tra đồng bộ dàn ý',
      disabled: true,
    };
  }
  if (!input.outline) {
    return { id: 'create_outline', label: 'Bắt đầu dàn ý', disabled: false };
  }
  if (text(input.outline.status).toUpperCase() === 'PENDING_REVIEW') {
    return { id: 'open_review', label: 'Mở Review', disabled: false };
  }
  if (input.sufficiency?.readyForChapterMap === true) {
    return { id: 'validate_outline', label: 'Kiểm tra dàn ý', disabled: false };
  }
  return { id: 'refine_outline', label: 'Refine phạm vi này', disabled: false };
}

export function deriveOutlinePresentation(
  input: OutlinePresentationInput,
): OutlinePresentation {
  if (input.selectionMissing) {
    return {
      mode: 'selection-missing',
      selectedNode: null,
      primaryAction: {
        id: 'select_current',
        label: 'Chọn node hiện hành',
        disabled: false,
      },
      canValidate: false,
      readOnlyReason: 'Node đã đổi hoặc không còn truy cập được.',
    };
  }

  const outline = record(input.outline);
  const selected = record(input.selectedNode);
  const sufficiency = record(input.sufficiency);
  const projection = record(input.projection);
  const counts = record(projection.counts);
  const projectedCurrent = Number(counts.current ?? 0);
  const projectedPending = Number(counts.pending ?? 0);
  const running = values(input.activities).find(
    (activity) => activity.status === 'RUNNING',
  );
  const interrupted = values(input.activities).find(
    (activity) => activity.status === 'INTERRUPTED',
  );
  const activity = running ?? interrupted;
  if (activity) {
    return {
      mode: 'activity',
      selectedNode: Object.keys(selected).length ? selected : null,
      primaryAction: {
        id:
          activity.status === 'INTERRUPTED'
            ? 'retry_activity'
            : 'open_activity',
        label:
          activity.status === 'INTERRUPTED'
            ? 'Thử lại công việc'
            : 'Mở công việc',
        disabled: false,
      },
      canValidate: false,
      readOnlyReason: 'Công việc dàn ý đang được NovelOS theo dõi.',
    };
  }

  const hasOwner = Object.keys(outline).length > 0;
  const statusGroup = text(selected.statusGroup).toLowerCase();
  if (!hasOwner && projectedPending > 0) {
    return {
      mode: 'pending',
      selectedNode: Object.keys(selected).length ? selected : null,
      primaryAction: { id: 'open_review', label: 'Mở Review', disabled: false },
      canValidate: false,
      readOnlyReason: 'Proposal đang chờ tác giả quyết định.',
    };
  }
  if (!hasOwner && projectedCurrent > 0) {
    return {
      mode: 'owner-unresolved',
      selectedNode: Object.keys(selected).length ? selected : null,
      primaryAction: {
        id: 'resolve_outline_authority',
        label: 'Kiểm tra đồng bộ dàn ý',
        disabled: true,
      },
      canValidate: false,
      readOnlyReason: 'Chưa xác định được owner workflow hiện hành.',
    };
  }
  if (!hasOwner && values(input.units).length === 0) {
    return {
      mode: 'empty',
      selectedNode: null,
      primaryAction: {
        id: 'create_outline',
        label: 'Bắt đầu dàn ý',
        disabled: false,
      },
      canValidate: false,
      readOnlyReason: null,
    };
  }
  if (
    statusGroup === 'pending' ||
    text(outline.status).toUpperCase() === 'PENDING_REVIEW'
  ) {
    return {
      mode: 'pending',
      selectedNode: Object.keys(selected).length ? selected : null,
      primaryAction: { id: 'open_review', label: 'Mở Review', disabled: false },
      canValidate: false,
      readOnlyReason: 'Proposal đang chờ tác giả quyết định.',
    };
  }
  if (statusGroup === 'rejected' || statusGroup === 'superseded') {
    return {
      mode: 'historical',
      selectedNode: selected,
      primaryAction: {
        id: 'select_current',
        label: 'Chọn node hiện hành',
        disabled: false,
      },
      canValidate: false,
      readOnlyReason: 'Node lịch sử chỉ có thể đọc.',
    };
  }

  return {
    mode: input.selectionRequested ? 'current' : 'overview',
    selectedNode: Object.keys(selected).length ? selected : null,
    primaryAction: deriveOutlineNextAction({
      outline,
      sufficiency,
      projectedOutlineCount: projectedCurrent,
      projectedPendingCount: projectedPending,
    }),
    canValidate: Object.keys(selected).length > 0,
    readOnlyReason: null,
  };
}
