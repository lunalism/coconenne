'use client';

import { Avatar, Menu, UnstyledButton } from '@mantine/core';
import Link from 'next/link';
import { defaultLocale, localePath, type Locale } from '@/lib/i18n/config';
import { fill, messages } from '@/lib/i18n/messages';
import s from '@/app/site.module.css';

/**
 * Signed-in account control. Receives name and email only (never tokens or a
 * profile photo): the avatar is the first letter of the name or email.
 * Mantine Menu gives the button aria-haspopup/aria-expanded, arrow-key and
 * Escape handling, and returns focus to the button when it closes.
 */
export function AccountMenu({ name, email, locale = defaultLocale, links = [] }: { name: string | null; email: string | null; locale?: Locale; links?: readonly { href: string; label: string }[] }) {
  const shell = messages[locale].shell;
  const label = name ?? email ?? shell.member;
  const initial = Array.from(label.trim())[0]?.toUpperCase() ?? '?';
  return <Menu position="bottom-end" width={240} shadow="md" withinPortal>
    <Menu.Target>
      <UnstyledButton className={s.accountButton} aria-label={fill(shell.accountMenu, { name: label })}>
        <Avatar alt="" size={34} radius="xl" color="fern">{initial}</Avatar>
      </UnstyledButton>
    </Menu.Target>
    <Menu.Dropdown>
      <div className={s.accountSummary}>
        {name && <p className={s.accountName}>{name}</p>}
        {email && <p className={s.accountEmail}>{email}</p>}
      </div>
      <Menu.Divider />
      {links.map(({ href, label }) => <Menu.Item key={href} component={Link} href={href}>{label}</Menu.Item>)}
      <Menu.Item component={Link} href={localePath(locale, '/account')}>{shell.accountSettings}</Menu.Item>
      <form method="post" action="/auth/logout">
        {locale !== defaultLocale && <input type="hidden" name="locale" value={locale} />}
        <Menu.Item component="button" type="submit">{shell.logout}</Menu.Item>
      </form>
    </Menu.Dropdown>
  </Menu>;
}
