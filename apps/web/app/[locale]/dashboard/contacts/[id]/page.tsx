import { ContactsPage } from '@getmunin/dashboard-pages';

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ContactsPage selectedId={id} />;
}
