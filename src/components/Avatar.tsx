import { useState } from 'react';
import { getInitials } from '../utils/formatters';

interface AvatarProps {
  name: string;
  sizeClass?: string;
}

const AVATAR_SRC = '/src/assets/images/avatar_alex_morgan_1797528414683.jpg';

export function Avatar({ name, sizeClass = 'w-10 h-10' }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-primary-container text-on-primary flex items-center justify-center font-display font-bold text-xs shrink-0`}
        aria-label={name}
      >
        {getInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={AVATAR_SRC}
      alt={`${name} profile portrait`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-full object-cover shrink-0 border border-outline-variant/40 dark:border-slate-700`}
    />
  );
}
