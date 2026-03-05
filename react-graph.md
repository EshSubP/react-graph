# React Codebase Graph

Generated: 2026-03-04T13:20:20.161Z
Root: `/Users/eshwar-prasad/Dev/react-graph/test/fixtures/sample-app`

## Summary

- **Total Files**: 20
- **Total Components**: 22
- **Dead Components**: 1
- **Prop Drilling Warnings**: 0
- **Circular Imports**: 0

## Components (8)

### App

- **Path**: `src/App.tsx`
- **Line**: 10
- **Type**: functional
- **Renders**: AuthProvider, ThemeProvider, MainLayout, HomePage, DashboardPage, ProfilePage

### Avatar

- **Path**: `src/components/Avatar.tsx`
- **Line**: 33
- **Type**: functional
- **Props**: name, src, size
- **Rendered By**: ProfilePage, Header

### Button

- **Path**: `src/components/Button.tsx`
- **Line**: 34
- **Type**: functional
- **Directive**: `use client`
- **Props**: children, variant, size, isLoading, disabled, className, ...rest
- **Rendered By**: ProfilePage, HomePage, Header

### Card

- **Path**: `src/components/Card.tsx`
- **Line**: 17
- **Type**: functional
- **Props**: children, title, className
- **Rendered By**: ProfilePage, HomePage, DashboardPage

### Footer

- **Path**: `src/components/Footer.tsx`
- **Line**: 12
- **Type**: functional
- **Rendered By**: MainLayout

### Header

- **Path**: `src/components/Header.tsx`
- **Line**: 39
- **Type**: functional
- **Hooks**:
  - `useAuth` — Custom hook
  - `useTheme` — Custom hook
- **Rendered By**: MainLayout
- **Renders**: Button, Avatar

### LoadingSpinner ⚠️ *Dead*

- **Path**: `src/components/LoadingSpinner.tsx`
- **Line**: 17
- **Type**: functional
- **Props**: size, message

### Sidebar

- **Path**: `src/components/Sidebar.tsx`
- **Line**: 44
- **Type**: functional
- **Hooks**:
  - `useAuth` — Custom hook
- **Rendered By**: MainLayout

## Utilities (3)

### formatters

- **Path**: `src/utils/formatters.ts`
- **Type**: N/A

### index

- **Path**: `src/hooks/index.ts`
- **Type**: N/A

### index

- **Path**: `src/components/index.ts`
- **Type**: N/A

## Pages (3)

### DashboardPage

- **Path**: `src/pages/DashboardPage.tsx`
- **Line**: 83
- **Type**: functional
- **Hooks**:
  - `useAuth` — Custom hook
  - `useLocalStorage` — Custom hook("dashboard-period", "7d")
  - `useFetch` — Custom hook(`...`)
  - `useMemo` — Memoized value, deps: [data]
  - `useEffect` — Effect: deps: [user], with cleanup
- **Rendered By**: App
- **Renders**: Card

### HomePage

- **Path**: `src/pages/HomePage.tsx`
- **Line**: 40
- **Type**: functional
- **Hooks**:
  - `useAuth` — Custom hook
- **Rendered By**: App
- **Renders**: Card, Button

### ProfilePage

- **Path**: `src/pages/ProfilePage.tsx`
- **Line**: 53
- **Type**: functional
- **Hooks**:
  - `useAuth` — Custom hook
  - `useState` — State "isEditing" (initial: false)
- **Rendered By**: App
- **Renders**: Card, Avatar, Button

## Hooks (5)

### useAuth

- **Path**: `src/contexts/AuthContext.tsx`
- **Line**: 56
- **Type**: functional
- **Hooks**:
  - `useContext` — Consumes AuthContext

### useDebounce

- **Path**: `src/hooks/useDebounce.ts`
- **Line**: 19
- **Type**: functional
- **Hooks**:
  - `useState` — State "debouncedValue" (initial: value)
  - `useEffect` — Effect: deps: [value, delay], with cleanup

### useFetch

- **Path**: `src/hooks/useFetch.ts`
- **Line**: 54
- **Type**: functional
- **Hooks**:
  - `useState` — State "state" (initial: {...})
  - `useCallback` — Memoized callback, deps: [url]
  - `useEffect` — Effect: calls fetchData(), deps: [fetchData]

### useLocalStorage

- **Path**: `src/hooks/useLocalStorage.ts`
- **Line**: 37
- **Type**: functional
- **Hooks**:
  - `useState` — State "storedValue" (initial: () => ...)
  - `useCallback` — Memoized callback, deps: [key, storedValue]

### useTheme

- **Path**: `src/contexts/ThemeContext.tsx`
- **Line**: 37
- **Type**: functional
- **Hooks**:
  - `useContext` — Consumes ThemeContext

## Contexts (2)

### AuthProvider

- **Path**: `src/contexts/AuthContext.tsx`
- **Line**: 56
- **Type**: functional
- **Props**: children
- **Hooks**:
  - `useState` — State "user" (initial: null)
  - `useCallback` — Memoized callback
  - `useCallback` — Memoized callback
- **Rendered By**: App

### ThemeProvider

- **Path**: `src/contexts/ThemeContext.tsx`
- **Line**: 37
- **Type**: functional
- **Props**: children
- **Hooks**:
  - `useState` — State "theme" (initial: "light")
- **Rendered By**: App

## Layouts (1)

### MainLayout

- **Path**: `src/components/MainLayout.tsx`
- **Line**: 25
- **Type**: functional
- **Props**: children
- **Hooks**:
  - `useTheme` — Custom hook
- **Rendered By**: App
- **Renders**: Header, Sidebar, Footer

## Warnings

### Dead Components

These components are exported but never imported or rendered:

- `LoadingSpinner` in `src/components/LoadingSpinner.tsx`

## Dependency Tree

```
├── App
│   ├── AuthProvider
│   ├── ThemeProvider
│   ├── MainLayout
│   │   ├── Header
│   │   │   ├── Button
│   │   │   └── Avatar
│   │   ├── Sidebar
│   │   └── Footer
│   ├── HomePage
│   │   ├── Card
│   │   └── Button
│   │       └── (circular)
│   ├── DashboardPage
│   │   └── Card
│   │       └── (circular)
│   └── ProfilePage
│       ├── Card
│       │   └── (circular)
│       ├── Avatar
│       │   └── (circular)
│       └── Button
│           └── (circular)
└── LoadingSpinner (dead)
```