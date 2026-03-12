import React from 'react'
import { X, CheckCircle, AlertCircle, Info, AlertTriangle } from 'lucide-react'
import { useToast } from '../store/ToastContext'

const iconMap = {
  success: <CheckCircle size={16} className="text-emerald-500" />,
  error:   <AlertCircle size={16} className="text-red-500" />,
  warning: <AlertTriangle size={16} className="text-yellow-500" />,
  info:    <Info size={16} className="text-blue-500" />,
}

const borderMap = {
  success: 'border-l-emerald-500',
  error:   'border-l-red-500',
  warning: 'border-l-yellow-500',
  info:    'border-l-blue-500',
}

export default function ToastContainer() {
  const { toasts, dismiss } = useToast()

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-3 bg-white rounded-xl shadow-lg border border-l-4 ${borderMap[t.type]} px-4 py-3 min-w-64 max-w-sm animate-in slide-in-from-right-5`}
        >
          <div className="mt-0.5">{iconMap[t.type]}</div>
          <p className="flex-1 text-sm text-gray-800">{t.message}</p>
          <button
            onClick={() => dismiss(t.id)}
            className="text-gray-400 hover:text-gray-600 shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
