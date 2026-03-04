import React, { ReactNode } from 'react';
import Header from './Header';
import Sidebar from './Sidebar';
import Footer from './Footer';
import { useTheme } from '../contexts/ThemeContext';

interface MainLayoutProps {
  children: ReactNode;
}

export default function MainLayout({ children }: MainLayoutProps) {
  const { theme } = useTheme();

  return (
    <div className={`layout layout--${theme}`}>
      <Header />
      <div className="layout__body">
        <Sidebar />
        <main className="layout__content">{children}</main>
      </div>
      <Footer />
    </div>
  );
}
