import { PolicyPage, policyMetadata } from '@/components/policy-page';

type Props = { searchParams: Promise<{ version?: string }> };
export const generateMetadata = ({ searchParams }: Props) => policyMetadata('terms', searchParams);

export default function Terms({ searchParams }: Props) {
  return <PolicyPage slug="terms" searchParams={searchParams} />;
}
