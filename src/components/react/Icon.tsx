const paths: Record<string, string> = {
  price: 'M12 3v18M16.5 7.5c-.7-1.3-2.3-2-4.5-2-2.6 0-4.5 1.2-4.5 3.2 0 4.6 9.5 2.4 9.5 7 0 2-1.9 3.3-5 3.3-2.4 0-4.2-.8-5-2.3',
  key: 'M14.5 9.5a4 4 0 1 0-5.2 3.8L4 18.6V21h2.4l.8-.8V18.6h1.6l.8-.8v-1.6h1.6l1.5-1.5a4 4 0 0 0 1.8-5.2Z',
  hands: 'M4 13.5 8 10l3 2.5 5-4.5 4 3.5M3 17h18M7 21h10',
  balance: 'M12 3v18M5 21h14M6 7l-3 7h6L6 7Zm12 0-3 7h6l-3-7ZM6 7h12',
  cart: 'M3 4h2l2.4 11h10.2L20 8H6.2M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm8 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.1L3.5 17.2a1.8 1.8 0 0 0 2.6 2.6l5.8-5.8a4 4 0 0 0 5.1-5.4l-2.5 2.5-2.3-.4-.4-2.3 2.5-2.5Z',
  utensils: 'M6 3v8a2 2 0 0 0 2 2v8M10 3v8a2 2 0 0 1-2 2M8 3v6M17 21V3c-2 1-3 3.5-3 7 0 2 1 3 3 3',
  code: 'm8 7-5 5 5 5m8-10 5 5-5 5M14 4l-4 16',
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15ZM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5',
  sprout: 'M12 21v-8m0 0c0-4 2.5-6.5 7-7 0 4.5-2.5 7-7 7Zm0-2c0-3.5-2.2-5.5-6-6 0 3.8 2.2 5.8 6 6Z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.4 7.4 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.4 7.4 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
  cap: 'm2 9 10-5 10 5-10 5L2 9Zm4 2v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6',
  pulse: 'M3 12h4l2-5 4 10 2-5h6',
  phone: 'M5 4h3l2 5-2.5 1.5a11 11 0 0 0 5 5L14 13l5 2v3a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2Z',
  mail: 'M3 6h18v12H3V6Zm0 0 9 7 9-7',
  share: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm12 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  pin: 'M12 22s7-6.3 7-12a7 7 0 1 0-14 0c0 5.7 7 12 7 12Zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  doc: 'M7 3h7l5 5v13H7V3Zm7 0v5h5M10 13h6M10 17h6',
  check: 'm5 12 5 5 9-10',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  copy: 'M9 9h11v11H9V9Zm-5 6V4h11',
  lock: 'M6 11h12v10H6V11Zm2 0V8a4 4 0 0 1 8 0v3',
  open: 'M6 11h12v10H6V11Zm2 0V8a4 4 0 0 1 7.7-1.5',
  capitol: 'M3 21h18M5 21v-8m14 8v-8M9 21v-8m6 8v-8M4 13h16M6 13a6 6 0 0 1 12 0M12 7V3m-2 1h4',
};

export type IconName = keyof typeof paths;

export default function Icon({ name, size = 24, className, title }: { name: IconName | string; size?: number; className?: string; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      <path d={paths[name] ?? paths.doc} />
    </svg>
  );
}
