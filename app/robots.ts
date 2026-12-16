import type { MetadataRoute } from 'next';
import { indexingMode } from '@/lib/seo/indexing';
import { robotsFile } from '@/lib/seo/robots';

// Read at request time so the indexing switch is the deployment's runtime environment (and the local simulation
// works on a server built without it). Pure computation: no database, nothing that can fail into a 5xx (Naver reads
// a robots.txt 5xx as "disallow everything").
export const dynamic = 'force-dynamic';

/** robots.txt (SEO Phase 2, DEC-087): see lib/seo/robots.ts. */
export default function robots(): MetadataRoute.Robots {
  return robotsFile(indexingMode());
}
