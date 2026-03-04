import React from 'react';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
}

export default function Avatar({ name, src, size = 'md' }: AvatarProps) {
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  if (src) {
    return (
      <img
        className={`avatar avatar--${size}`}
        src={src}
        alt={name}
      />
    );
  }

  return (
    <div className={`avatar avatar--${size} avatar--initials`}>
      {initials}
    </div>
  );
}
