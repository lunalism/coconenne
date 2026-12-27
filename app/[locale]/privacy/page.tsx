import { PolicyPage, policyMetadata } from '@/components/policy-page';

type Props = { searchParams: Promise<{ version?: string }> };
export const generateMetadata = ({ searchParams }: Props) => policyMetadata('privacy', searchParams);

export default function Privacy({ searchParams }: Props) {
  return <PolicyPage slug="privacy" searchParams={searchParams} />;
}
