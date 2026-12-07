import React, { useState } from 'react';
import { getInitials } from '../utils/format';

interface UserAvatarProps {
  photoURL?: string | null;
  displayName?: string | null;
  email?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

export function UserAvatar({ photoURL, displayName, email, size = 'md' }: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const sizeClass =
    size === 'sm'
      ? 'h-7 w-7 text-xs'
      : size === 'lg'
        ? 'h-16 w-16 text-lg'
        : 'h-8 w-8 text-xs';

  const canRenderImg = Boolean(photoURL && !imgFailed);

  if (canRenderImg) {
    return (
      <img
        src={photoURL!}
        alt={displayName || 'User profile avatar'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full border border-slate-200 object-cover dark:border-[#2A3242]`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-teal-700 font-display font-semibold text-white dark:bg-teal-600`}
      aria-label={displayName || 'User avatar'}
    >
      {getInitials(displayName, email)}
    </div>
  );
}
