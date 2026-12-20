import { createFileRoute } from '@tanstack/react-router';
import { AdminInternalDocsPage } from '@/modules/admin-docs/presentation/pages/AdminInternalDocsPage';

export const Route = createFileRoute('/admin/docs')({
  component: AdminInternalDocsPage,
});
