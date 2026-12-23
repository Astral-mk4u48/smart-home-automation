import { HomeDashboard } from '@/components/HomeDashboard';
import { buildDashboardPayload } from '@/lib/http';
import { readHomeState } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const state = await readHomeState();
  const initialData = buildDashboardPayload(state, '24h');

  return <HomeDashboard initialData={initialData} />;
}
