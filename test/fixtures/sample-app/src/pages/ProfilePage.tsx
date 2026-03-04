import React, { useState } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Avatar from '../components/Avatar';
import { useAuth } from '../contexts/AuthContext';

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const [isEditing, setIsEditing] = useState(false);

  if (!user) {
    return (
      <div className="page profile-page">
        <p>Please log in to view your profile.</p>
      </div>
    );
  }

  return (
    <div className="page profile-page">
      <h1>Profile</h1>

      <Card>
        <div className="profile-page__header">
          <Avatar name={user.name} size="lg" />
          <div className="profile-page__info">
            <h2>{user.name}</h2>
            <p>{user.email}</p>
          </div>
        </div>

        <div className="profile-page__actions">
          <Button
            variant="secondary"
            onClick={() => setIsEditing(!isEditing)}
          >
            {isEditing ? 'Cancel' : 'Edit Profile'}
          </Button>
          <Button variant="danger" onClick={logout}>
            Logout
          </Button>
        </div>

        {isEditing && (
          <div className="profile-page__form">
            <p>Edit form would go here...</p>
          </div>
        )}
      </Card>
    </div>
  );
}
