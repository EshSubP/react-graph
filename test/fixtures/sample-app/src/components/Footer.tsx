import React from 'react';

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="footer">
      <p>&copy; {year} React Graph Demo. All rights reserved.</p>
    </footer>
  );
}
