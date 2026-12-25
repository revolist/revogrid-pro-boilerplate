'use client';

import dynamic from 'next/dynamic';

// Grid plugins and Web Components use browser-only APIs. Keep their imports
// below this client boundary rather than evaluating them on the server.
const GridExample = dynamic(() => import('./grid-example'), {
  ssr: false,
  loading: () => <p role="status">Loading grid…</p>,
});

export default function Page() {
  return <GridExample />;
}
