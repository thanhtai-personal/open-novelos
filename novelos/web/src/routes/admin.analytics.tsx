import { createFileRoute } from '@tanstack/react-router';
import { AdminAnalyticsPage } from '@/modules/analytics/presentation/pages/AdminAnalyticsPage';

export const Route = createFileRoute('/admin/analytics')({
  component: AdminAnalyticsPage,
});
