import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import { LiveProvider } from './lib/live'
import Header from './components/Header'
import Trucks from './pages/Trucks'
import Yard from './pages/Yard'
import Trends from './pages/Trends'
import SortingBin from './pages/SortingBin'

// Loaded on their own because they bring in the large map library
const LiveMap = lazy(() => import('./pages/LiveMap'))
const RideAlong = lazy(() => import('./pages/RideAlong'))

function WithHeader() {
  return (
    <div className="app">
      <Header />
      <Outlet />
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <LiveProvider>
        <Suspense fallback={null}>
          <Routes>
            <Route element={<WithHeader />}>
              <Route index element={<LiveMap />} />
              <Route path="trucks" element={<Trucks />} />
              <Route path="yard" element={<Yard />} />
              <Route path="trends" element={<Trends />} />
              <Route path="sorting-bin" element={<SortingBin />} />
            </Route>
            <Route path="ride/:truckId" element={<RideAlong />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </LiveProvider>
    </BrowserRouter>
  )
}
