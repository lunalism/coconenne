import { Button } from '@mantine/core';

/** Plain same-origin POST to the logout route handler. */
export function SignOut({ size = 'sm' }: { size?: 'xs' | 'sm' }) {
  return <form method="post" action="/auth/logout"><Button type="submit" variant="default" size={size}>로그아웃</Button></form>;
}
