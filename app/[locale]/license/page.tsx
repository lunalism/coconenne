import { PolicyPage, policyMetadata } from '@/components/policy-page';

type Props = { searchParams: Promise<{ version?: string }> };
export const generateMetadata = ({ searchParams }: Props) => policyMetadata('license', searchParams);

export default function License({ searchParams }: Props) {
  return <PolicyPage slug="license" searchParams={searchParams} />;
}
