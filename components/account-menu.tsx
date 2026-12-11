'use client';

import { Avatar, Menu, UnstyledButton } from '@mantine/core';
import s from '@/app/site.module.css';

/**
 * Signed-in account control. Receives display fields only (never tokens).
 * Mantine Menu gives the button aria-haspopup/aria-expanded, arrow-key and
 * Escape handling, and returns focus to the button when it closes.
 */
export function AccountMenu({ name, email, avatarUrl }: { name: string | null; email: string | null; avatarUrl: string | null }) {
  const label = name ?? email ?? '회원';
  const initial = Array.from(label.trim())[0]?.toUpperCase() ?? '?';
  return <Menu position="bottom-end" width={240} shadow="md" withinPortal>
    <Menu.Target>
      <UnstyledButton className={s.accountButton} aria-label={`계정 메뉴: ${label}`}>
        <Avatar src={avatarUrl} alt="" size={34} radius="xl" color="fern" imageProps={{ referrerPolicy: 'no-referrer' }}>{initial}</Avatar>
      </UnstyledButton>
    </Menu.Target>
    <Menu.Dropdown>
      <div className={s.accountSummary}>
        {name && <p className={s.accountName}>{name}</p>}
        {email && <p className={s.accountEmail}>{email}</p>}
      </div>
      <Menu.Divider />
      <form method="post" action="/auth/logout">
        <Menu.Item component="button" type="submit">로그아웃</Menu.Item>
      </form>
    </Menu.Dropdown>
  </Menu>;
}
