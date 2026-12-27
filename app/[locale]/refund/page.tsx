import { PolicyPage, policyMetadata } from '@/components/policy-page';

type Props = { searchParams: Promise<{ version?: string }> };
export const generateMetadata = ({ searchParams }: Props) => policyMetadata('refund', searchParams);

export default function Refund({ searchParams }: Props) {
  return <PolicyPage slug="refund" searchParams={searchParams} />;
}
