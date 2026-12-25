const P = ({ d, size = 20 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
export const Close = () => <P d="M6 6l12 12M18 6L6 18" />;
export const Gear = () => <P d="M4 7h9M19 7h1M4 17h1M11 17h9M16 4.8v4.4M8 14.8v4.4" />;
export const Reel = () => <P d="M4 5.5h16v13H4zM8.5 5.5v13M15.5 5.5v13" />;
export const Plus = () => <P d="M12 5v14M5 12h14" size={24} />;
export const Swap = () => <P d="M4 9h15l-4-4M20 15H5l4 4" size={18} />;
export const Bin = () => <P d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7" />;
export const Down = () => <P d="M12 4v11M7 11l5 5 5-5M5 20h14" />;
export const Send = () => <P d="M12 15V4M8 7.5L12 4l4 3.5M6 11v9h12v-9" />;
export const Pen = () => <P d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5" />;
export const Next = () => <P d="M4 5.5h9v13H4zM16 12h5M18.5 9.5L21 12l-2.5 2.5" />;
export const Chev = () => <P d="M7 10l5 5 5-5" size={14} />;
