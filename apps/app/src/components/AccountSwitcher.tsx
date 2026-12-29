'use client';

import { usePathname } from 'next/navigation';
import { LinkFilterSelect } from '@/components/FilterSelect';
import { ACCOUNTS, accountForPath } from '@/lib/accounts';

/** Moves between the show and Vincent's own channel. */
export function AccountSwitcher() {
  return (
    <LinkFilterSelect
      label="Account"
      className="w-full"
      value={accountForPath(usePathname())}
      options={ACCOUNTS.map(({ id, label }) => ({ label, value: id }))}
      hrefs={Object.fromEntries(ACCOUNTS.map(({ home, id }) => [id, home]))}
    />
  );
}
