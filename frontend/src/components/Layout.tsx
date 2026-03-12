import React from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import ToastContainer from './Toast'

export default function Layout() {
  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar />
      <main className="flex-1 min-h-0 overflow-auto">
        <Outlet />
      </main>
      <ToastContainer />
    </div>
  )
}
