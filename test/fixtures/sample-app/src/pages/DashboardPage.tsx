import React, { useState, useEffect, useMemo } from 'react';
import Card from '../components/Card';
import { useAuth } from '../contexts/AuthContext';
import { useFetch } from '../hooks/useFetch';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { formatDate } from '../utils/formatters';

interface DashboardData {
  totalUsers: number;
  activeUsers: number;
  revenue: number;
  growth: number;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [selectedPeriod, setSelectedPeriod] = useLocalStorage('dashboard-period', '7d');

  const { data, loading, error } = useFetch<DashboardData>(
    `/api/dashboard?period=${selectedPeriod}`
  );

  const formattedData = useMemo(() => {
    if (!data) return null;
    return {
      ...data,
      formattedRevenue: `$${data.revenue.toLocaleString()}`,
      formattedGrowth: `${data.growth > 0 ? '+' : ''}${data.growth}%`,
    };
  }, [data]);

  useEffect(() => {
    document.title = `Dashboard - ${user?.name || 'Guest'}`;
    return () => {
      document.title = 'React Graph Demo';
    };
  }, [user]);

  if (loading) {
    return <div className="page dashboard-page">Loading...</div>;
  }

  if (error) {
    return <div className="page dashboard-page">Error: {error.message}</div>;
  }

  return (
    <div className="page dashboard-page">
      <h1>Dashboard</h1>
      <p>Welcome back, {user?.name}!</p>
      <p>Last updated: {formatDate(new Date())}</p>

      <div className="dashboard-page__period">
        <select
          value={selectedPeriod}
          onChange={(e) => setSelectedPeriod(e.target.value)}
        >
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
        </select>
      </div>

      {formattedData && (
        <div className="dashboard-page__stats">
          <Card title="Total Users">
            <p className="stat">{formattedData.totalUsers}</p>
          </Card>
          <Card title="Active Users">
            <p className="stat">{formattedData.activeUsers}</p>
          </Card>
          <Card title="Revenue">
            <p className="stat">{formattedData.formattedRevenue}</p>
          </Card>
          <Card title="Growth">
            <p className="stat">{formattedData.formattedGrowth}</p>
          </Card>
        </div>
      )}
    </div>
  );
}
