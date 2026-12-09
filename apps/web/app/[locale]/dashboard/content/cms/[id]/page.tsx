import { ContentPage } from '@getmunin/dashboard-pages';

export default async function ContentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ContentPage selectedId={id} />;
}
