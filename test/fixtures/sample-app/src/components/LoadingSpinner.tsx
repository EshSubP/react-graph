import React from 'react';

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  message?: string;
}

// This component is intentionally unused (dead code)
export default function LoadingSpinner({ size = 'md', message }: LoadingSpinnerProps) {
  return (
    <div className={`spinner spinner--${size}`}>
      <div className="spinner__circle" />
      {message && <p className="spinner__message">{message}</p>}
    </div>
  );
}
