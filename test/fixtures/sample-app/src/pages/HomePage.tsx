import React from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import { useAuth } from '../contexts/AuthContext';

export default function HomePage() {
  const { isAuthenticated, login } = useAuth();

  const handleGetStarted = async () => {
    if (!isAuthenticated) {
      await login('demo@example.com', 'password');
    }
  };

  return (
    <div className="page home-page">
      <h1>Welcome to React Graph Demo</h1>
      <p>This is a sample React application for testing the react-graph tool.</p>

      <div className="home-page__cards">
        <Card title="Feature One">
          <p>Description of feature one goes here.</p>
        </Card>
        <Card title="Feature Two">
          <p>Description of feature two goes here.</p>
        </Card>
        <Card title="Feature Three">
          <p>Description of feature three goes here.</p>
        </Card>
      </div>

      <div className="home-page__cta">
        <Button onClick={handleGetStarted} size="lg">
          Get Started
        </Button>
      </div>
    </div>
  );
}
