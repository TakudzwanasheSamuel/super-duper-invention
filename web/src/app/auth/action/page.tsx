import type { Metadata } from 'next';
import { AuthAction } from '@/components/AuthAction';

export const metadata: Metadata = { title: 'Account', robots: { index: false } };

type Params = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function Page({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  return <AuthAction mode={one(sp.mode)} oobCode={one(sp.oobCode)} />;
}
