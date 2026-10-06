import type { SVGProps } from 'react';
const paths: Record<string, string> = {
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  scan: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 12h10',
  voice: 'M4 10v4m4-7v10m4-13v16m4-13v10m4-7v4',
  shield: 'M12 3 4 6v6c0 4 8 9 8 9s8-5 8-9V6l-8-3Zm-4 9 3 3 5-6',
  camera: 'M4 7h4l2-3h4l2 3h4v13H4V7Zm8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5',
  check: 'M5 12 10 17 20 7',
  close: 'm6 6 12 12M6 18 18 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  spark: 'm12 3 3 6 6 3-6 3-3 6-3-6-6-3 6-3 3-6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  history: 'M4 8a9 9 0 1 1-1 7M3 3v6h6m3-2v5l4 2',
  bolt: 'm14 2-9 12h6l-1 8 9-12h-6l1-8',
  lock: 'M5 10h14v11H5V10Zm3 0V6a4 4 0 0 1 8 0v4',
};
export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: string }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d={paths[name] ?? paths.spark} />
    </svg>
  );
}
