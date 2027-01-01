import type { BaseLayoutProps, LinkItemType } from 'fumadocs-ui/layouts/shared';
import { SearchTriggerFull, SearchTriggerIcon } from '@/components/search-trigger';
import { appName, gitConfig } from './shared';

export function Wordmark() {
  return (
    <span className="ep-mark" aria-label={appName}>
      <b>
        expo<span>pico</span>
      </b>
    </span>
  );
}

export const navLinks: LinkItemType[] = [
  { text: 'Docs', url: '/docs', active: 'nested-url' },
  { text: 'Quick start', url: '/docs/getting-started/quickstart', active: 'none' },
  { text: 'PICO SDK', url: '/docs/getting-started/pico-sdk', active: 'none' },
  { text: 'Packages', url: '/docs/packages/core', active: 'none' },
  { text: 'Test on PICO', url: '/docs/getting-started/testing-on-pico', active: 'none' },
  { text: 'Acceptance', url: '/docs/targets/acceptance-dashboard', active: 'none' },
];

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: <Wordmark />,
    },
    links: navLinks,
    // The same search trigger in every layout; see components/search-trigger.tsx.
    slots: { searchTrigger: { full: SearchTriggerFull, sm: SearchTriggerIcon } },
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  };
}
