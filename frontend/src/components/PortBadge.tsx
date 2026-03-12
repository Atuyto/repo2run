import React from 'react'
import { DockerPort } from '../types'
import { ExternalLink } from 'lucide-react'

interface Props {
  port: DockerPort
}

export default function PortBadge({ port }: Props) {
  const host = window.location.hostname
  const url = `http://${host}:${port.PublicPort}`

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-mono hover:bg-blue-100 transition-colors border border-blue-200"
      title={`Ouvrir ${url}`}
    >
      <ExternalLink size={10} />
      {port.PublicPort}→{port.PrivatePort}/{port.Type}
    </a>
  )
}
