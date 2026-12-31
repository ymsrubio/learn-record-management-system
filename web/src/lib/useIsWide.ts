import { useSyncExternalStore } from 'react';

// Wide enough for two columns beside the side nav. The same width as Tailwind's `lg`.
const wide = window.matchMedia('(min-width: 1024px)');
const subscribe = (onChange: () => void) => {
    wide.addEventListener('change', onChange);
    return () => wide.removeEventListener('change', onChange);
};

export const useIsWide = () => useSyncExternalStore(subscribe, () => wide.matches);
