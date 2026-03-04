import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import Button from './Button';
import Avatar from './Avatar';

export default function Header() {
  const { user, isAuthenticated, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="header">
      <div className="header__logo">
        <Link to="/">React Graph Demo</Link>
      </div>
      <nav className="header__nav">
        <Link to="/">Home</Link>
        <Link to="/dashboard">Dashboard</Link>
      </nav>
      <div className="header__actions">
        <Button onClick={toggleTheme} variant="ghost">
          {theme === 'light' ? '🌙' : '☀️'}
        </Button>
        {isAuthenticated ? (
          <>
            <Avatar name={user?.name || ''} />
            <Button onClick={logout} variant="secondary">
              Logout
            </Button>
          </>
        ) : (
          <Button variant="primary">Login</Button>
        )}
      </div>
    </header>
  );
}
