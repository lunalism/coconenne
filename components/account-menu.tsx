'use client';

import { Avatar, Menu, UnstyledButton } from '@mantine/core';
import s from '@/app/site.module.css';

/**
 * Signed-in account control. Receives name and email only (never tokens or a
 * profile photo): the avatar is the first letter of the name or email.
 * Mantine Menu gives the button aria-haspopup/aria-expanded, arrow-key and
 * Escape handling, and returns focus to the button when it closes.
 */
export function AccountMenu({ name, email }: { name: string | null; email: string | null }) {
  const label = name ?? email ?? '회원';
  const initial = Array.from(label.trim())[0]?.toUpperCase() ?? '?';
  return <Menu position="bottom-end" width={240} shadow="md" withinPortal>
    <Menu.Target>
      <UnstyledButton className={s.accountButton} aria-label={`계정 메뉴: ${label}`}>
        <Avatar alt="" size={34} radius="xl" color="fern">{initial}</Avatar>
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
