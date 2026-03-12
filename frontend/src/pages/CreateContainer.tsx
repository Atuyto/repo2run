import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, ChevronLeft, Plus, Minus, Rocket, Download, Layers, UploadCloud } from 'lucide-react'
import { ContainerTemplate, CreateContainerPayload, PortMappingInput, EnvVarInput, VolumeInput, DockerImage, DockerNetwork, StackTemplate, DeployStackPayload } from '../types'
import { containersApi } from '../api/containers'
import { apiClient } from '../api/client'
import { imagesApi } from '../api/images'
import { networksApi } from '../api/networks'
import { stacksApi } from '../api/stacks'
import { useToast } from '../store/ToastContext'

// ─── Linked services catalog ─────────────────────────────────────────────────
export interface LinkedServiceConfig {
  serviceId: string
  vars: Record<string, string>
}

const LINKED_SERVICES_CATALOG = [
  {
    id: 'postgres', label: 'PostgreSQL', icon: '🐘',
    vars: [
      { key: 'POSTGRES_PASSWORD', label: 'Mot de passe',   required: true,  secret: true,  default: '' },
      { key: 'POSTGRES_DB',       label: 'Nom de la base', required: false, secret: false, default: 'appdb' },
      { key: 'POSTGRES_USER',     label: 'Utilisateur',    required: false, secret: false, default: 'app' },
    ],
    injectsVars: ['SPRING_DATASOURCE_URL', 'SPRING_DATASOURCE_USERNAME', 'SPRING_DATASOURCE_PASSWORD', 'DATABASE_URL', 'DB_HOST'],
  },
  {
    id: 'mysql', label: 'MySQL', icon: '🐬',
    vars: [
      { key: 'MYSQL_ROOT_PASSWORD', label: 'Mot de passe root', required: true,  secret: true,  default: '' },
      { key: 'MYSQL_DATABASE',      label: 'Nom de la base',    required: false, secret: false, default: 'appdb' },
      { key: 'MYSQL_USER',          label: 'Utilisateur',       required: false, secret: false, default: 'app' },
      { key: 'MYSQL_PASSWORD',      label: 'Mot de passe user', required: false, secret: true,  default: '' },
    ],
    injectsVars: ['SPRING_DATASOURCE_URL', 'SPRING_DATASOURCE_USERNAME', 'SPRING_DATASOURCE_PASSWORD', 'DATABASE_URL', 'DB_HOST'],
  },
  {
    id: 'mongodb', label: 'MongoDB', icon: '🍃',
    vars: [
      { key: 'MONGO_INITDB_ROOT_PASSWORD', label: 'Mot de passe root', required: true,  secret: true,  default: '' },
      { key: 'MONGO_INITDB_ROOT_USERNAME', label: 'Utilisateur root',  required: false, secret: false, default: 'admin' },
      { key: 'MONGO_INITDB_DATABASE',      label: 'Base initiale',     required: false, secret: false, default: 'appdb' },
    ],
    injectsVars: ['SPRING_DATA_MONGODB_URI', 'MONGODB_URI', 'DB_HOST'],
  },
] as const

type CatalogId = typeof LINKED_SERVICES_CATALOG[number]['id']

// ─── Step 1: Template picker ─────────────────────────────────────────────────
function StepTemplate({ templates, stacks, selectedId, selectedType, onSelect }: {
  templates: ContainerTemplate[]
  stacks: StackTemplate[]
  selectedId: string
  selectedType: 'template' | 'stack'
  onSelect: (id: string, type: 'template' | 'stack') => void
}) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900 mb-1">Choisir un template</h2>
      <p className="text-sm text-gray-500 mb-4">Sélectionnez un template ou utilisez une image personnalisée.</p>

      {/* Stack templates */}
      {stacks.length > 0 && (
        <>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2 mt-1">
            <Layers size={12} className="inline mr-1" /> Stacks (plusieurs containers)
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5">
            {stacks.map((s) => (
              <button
                key={s.id}
                onClick={() => onSelect(s.id, 'stack')}
                className={`flex flex-col items-start gap-2 p-4 rounded-xl border-2 text-left transition-all relative ${
                  selectedType === 'stack' && selectedId === s.id
                    ? 'border-violet-600 bg-violet-50'
                    : 'border-gray-200 bg-white hover:border-violet-300 hover:bg-violet-50/30'
                }`}
              >
                <span className="absolute top-2 right-2 text-[10px] font-semibold bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded-full">
                  Stack
                </span>
                <span className="text-2xl">{s.icon}</span>
                <div>
                  <p className="font-semibold text-sm text-gray-900">{s.name}</p>
                  <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{s.description}</p>
                </div>
              </button>
            ))}
          </div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
            Containers individuels
          </p>
        </>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {templates.map((t) => (
          <button
            key={t.id}
            onClick={() => onSelect(t.id, 'template')}
            className={`flex flex-col items-start gap-2 p-4 rounded-xl border-2 text-left transition-all ${
              selectedType === 'template' && selectedId === t.id
                ? 'border-blue-600 bg-blue-50'
                : 'border-gray-200 bg-white hover:border-blue-300 hover:bg-blue-50/30'
            }`}
          >
            <span className="text-2xl">{t.icon}</span>
            <div>
              <p className="font-semibold text-sm text-gray-900">{t.name}</p>
              <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{t.description}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Step 2: Configuration ─────────────────────────────────────────────────
function StepConfig({ template, payload, onChange, localImages, networks, onCreateNetwork, jarFile, onJarChange, javaVersion, onJavaVersionChange, linkedServices, onLinkedServicesChange }: {
  template: ContainerTemplate
  payload: CreateContainerPayload
  onChange: (p: CreateContainerPayload) => void
  localImages: DockerImage[]
  networks: DockerNetwork[]
  onCreateNetwork: (name: string) => Promise<void>
  jarFile: File | null
  onJarChange: (f: File | null) => void
  javaVersion: string
  onJavaVersionChange: (v: string) => void
  linkedServices: LinkedServiceConfig[]
  onLinkedServicesChange: (s: LinkedServiceConfig[]) => void
}) {
  const set = (patch: Partial<CreateContainerPayload>) => onChange({ ...payload, ...patch })
  const jarInputRef = useRef<HTMLInputElement>(null)
  const isSpringBoot = template.id === 'spring-boot'

  const addPort = () => set({ ports: [...payload.ports, { container: 80, host: 8080, protocol: 'tcp' }] })
  const removePort = (i: number) => set({ ports: payload.ports.filter((_, idx) => idx !== i) })
  const updatePort = (i: number, p: Partial<PortMappingInput>) => {
    const ports = payload.ports.map((port, idx) => idx === i ? { ...port, ...p } : port)
    set({ ports })
  }

  const updateEnv = (i: number, e: Partial<EnvVarInput>) => {
    const envVars = payload.envVars.map((v, idx) => idx === i ? { ...v, ...e } : v)
    set({ envVars })
  }

  const addVolume = () => set({ volumes: [...payload.volumes, { host: '', container: '/data' }] })
  const removeVolume = (i: number) => set({ volumes: payload.volumes.filter((_, idx) => idx !== i) })
  const updateVolume = (i: number, v: Partial<VolumeInput>) => {
    const volumes = payload.volumes.map((vol, idx) => idx === i ? { ...vol, ...v } : vol)
    set({ volumes })
  }

  const [newNetName, setNewNetName] = useState('')
  const [creatingNet, setCreatingNet] = useState(false)

  const handleCreateNetwork = async () => {
    const n = newNetName.trim()
    if (!n) return
    setCreatingNet(true)
    await onCreateNetwork(n)
    set({ network: n })
    setNewNetName('')
    setCreatingNet(false)
  }

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-gray-900">Configuration</h2>

      {/* Basic */}
      <section className="space-y-3">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nom du container</label>
            <input
              type="text"
              value={payload.name ?? ''}
              onChange={(e) => set({ name: e.target.value || undefined })}
              placeholder="mon-container"
              className="input"
            />
          </div>
          <div>
            {isSpringBoot ? (
              <>
                <label className="block text-sm font-medium text-gray-700 mb-1">Fichier .jar *</label>
                <div
                  className={`border-2 border-dashed rounded-xl p-4 flex items-center gap-3 cursor-pointer transition-colors ${
                    jarFile ? 'border-blue-400 bg-blue-50' : 'border-gray-300 hover:border-blue-400 hover:bg-blue-50'
                  }`}
                  onClick={() => jarInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    const f = e.dataTransfer.files[0]
                    if (f?.name.endsWith('.jar')) onJarChange(f)
                  }}
                >
                  <UploadCloud size={22} className={jarFile ? 'text-blue-500 shrink-0' : 'text-gray-400 shrink-0'} />
                  {jarFile ? (
                    <div>
                      <p className="text-sm font-medium text-gray-800">{jarFile.name}</p>
                      <p className="text-xs text-gray-500">{(jarFile.size / 1024 / 1024).toFixed(1)} Mo</p>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">Cliquez ou glissez votre <strong>.jar</strong> ici</p>
                  )}
                </div>
                <input ref={jarInputRef} type="file" accept=".jar" className="hidden" onChange={(e) => onJarChange(e.target.files?.[0] ?? null)} />
                <div className="mt-2">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Version Java</label>
                  <select value={javaVersion} onChange={(e) => onJavaVersionChange(e.target.value)} className="input w-auto text-sm">
                    <option value="17">Java 17 (LTS)</option>
                    <option value="21">Java 21 (LTS)</option>
                    <option value="23">Java 23</option>
                  </select>
                </div>
              </>
            ) : (
              <>
                <label className="block text-sm font-medium text-gray-700 mb-1">Image Docker *</label>
                <input
                  type="text"
                  list="local-images-list"
                  value={payload.image}
                  onChange={(e) => set({ image: e.target.value })}
                  placeholder="nginx:alpine"
                  className="input"
                  required
                />
                <datalist id="local-images-list">
                  {localImages.flatMap((img) =>
                    img.RepoTags?.filter((t) => t !== '<none>:<none>').map((tag) => (
                      <option key={tag} value={tag} />
                    )) ?? []
                  )}
                </datalist>
                {localImages.length > 0 && (
                  <p className="text-xs text-gray-400 mt-1">
                    {localImages.flatMap((i) => i.RepoTags ?? []).filter((t) => t !== '<none>:<none>').length} image(s) locale(s) disponible(s) — ou saisissez n'importe quelle image Docker Hub
                  </p>
                )}
              </>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Politique de restart</label>
            <select
              value={payload.restartPolicy}
              onChange={(e) => set({ restartPolicy: e.target.value as CreateContainerPayload['restartPolicy'] })}
              className="input"
            >
              <option value="no">no</option>
              <option value="always">always</option>
              <option value="unless-stopped">unless-stopped</option>
              <option value="on-failure">on-failure</option>
            </select>
          </div>
        </div>

        {/* Network */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Réseau Docker</label>
          <div className="flex gap-2">
            <select
              value={payload.network ?? ''}
              onChange={(e) => set({ network: e.target.value || undefined })}
              className="input flex-1"
            >
              <option value="">Par défaut (bridge)</option>
              {networks.map((n) => (
                <option key={n.Id} value={n.Name}>
                  {n.Name} ({n.Driver}) — {n.Containers} container(s)
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 mt-2">
            <input
              type="text"
              value={newNetName}
              onChange={(e) => setNewNetName(e.target.value)}
              placeholder="Nouveau réseau…"
              className="input flex-1 text-sm"
              onKeyDown={(e) => e.key === 'Enter' && handleCreateNetwork()}
            />
            <button
              type="button"
              onClick={handleCreateNetwork}
              disabled={!newNetName.trim() || creatingNet}
              className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-medium disabled:opacity-50 transition-colors"
            >
              <Plus size={13} /> Créer
            </button>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            ⚠️ Pour que WordPress puisse contacter MySQL, placez-les sur le même réseau.
          </p>
        </div>
      </section>

      {/* Ports */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-800">Ports exposés</h3>
          <button onClick={addPort} className="btn-ghost text-xs">
            <Plus size={13} /> Ajouter
          </button>
        </div>
        {payload.ports.length === 0 && (
          <p className="text-xs text-gray-400 italic">Aucun port exposé</p>
        )}
        <div className="space-y-2">
          {payload.ports.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="number"
                value={p.host}
                onChange={(e) => updatePort(i, { host: Number(e.target.value) })}
                className="input w-28 font-mono"
                placeholder="Hôte"
                min={1}
                max={65535}
              />
              <span className="text-gray-400">→</span>
              <input
                type="number"
                value={p.container}
                onChange={(e) => updatePort(i, { container: Number(e.target.value) })}
                className="input w-28 font-mono"
                placeholder="Container"
                min={1}
                max={65535}
              />
              <select
                value={p.protocol}
                onChange={(e) => updatePort(i, { protocol: e.target.value as 'tcp' | 'udp' })}
                className="input w-20"
              >
                <option>tcp</option>
                <option>udp</option>
              </select>
              <button onClick={() => removePort(i)} className="text-red-400 hover:text-red-600">
                <Minus size={16} />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Env vars */}
      <section>
        <h3 className="text-sm font-semibold text-gray-800 mb-2">Variables d'environnement</h3>
        <div className="space-y-2">
          {payload.envVars.map((v, i) => {
            const def = template.envVars.find((d) => d.key === v.key)
            return (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="text"
                  value={v.key}
                  onChange={(e) => updateEnv(i, { key: e.target.value })}
                  className="input font-mono w-52"
                  placeholder="CLE"
                />
                <span className="text-gray-400">=</span>
                <input
                  type={def?.secret ? 'password' : 'text'}
                  value={v.value}
                  onChange={(e) => updateEnv(i, { value: e.target.value })}
                  className="input flex-1 font-mono"
                  placeholder={def?.description ?? 'valeur'}
                />
                <button
                  onClick={() => set({ envVars: payload.envVars.filter((_, idx) => idx !== i) })}
                  className="text-red-400 hover:text-red-600"
                >
                  <Minus size={16} />
                </button>
              </div>
            )
          })}
        </div>
        <button
          onClick={() => set({ envVars: [...payload.envVars, { key: '', value: '' }] })}
          className="btn-ghost text-xs mt-2"
        >
          <Plus size={13} /> Ajouter une variable
        </button>
      </section>

      {/* Volumes */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-800">Volumes montés</h3>
          <button onClick={addVolume} className="btn-ghost text-xs">
            <Plus size={13} /> Ajouter
          </button>
        </div>
        {payload.volumes.length === 0 && (
          <p className="text-xs text-gray-400 italic">Aucun volume monté</p>
        )}
        <div className="space-y-2">
          {payload.volumes.map((v, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="text"
                value={v.host}
                onChange={(e) => updateVolume(i, { host: e.target.value })}
                className="input flex-1 font-mono"
                placeholder="/host/chemin"
              />
              <span className="text-gray-400">:</span>
              <input
                type="text"
                value={v.container}
                onChange={(e) => updateVolume(i, { container: e.target.value })}
                className="input flex-1 font-mono"
                placeholder="/container/chemin"
              />
              <button onClick={() => removeVolume(i)} className="text-red-400 hover:text-red-600">
                <Minus size={16} />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* ── Linked services ── */}
      <section className="border-t border-gray-100 pt-5">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-gray-800">Services liés</h3>
          <p className="text-xs text-gray-400 mt-0.5">Ajoutez une base de données ou un cache — réseau partagé et variables d'environnement injectés automatiquement.</p>
        </div>

        {/* Picker */}
        <div className="flex flex-wrap gap-2 mb-3">
          {LINKED_SERVICES_CATALOG.filter((s) => !linkedServices.some((ls) => ls.serviceId === s.id)).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onLinkedServicesChange([
                ...linkedServices,
                { serviceId: s.id, vars: Object.fromEntries(s.vars.map((v) => [v.key, v.default])) },
              ])}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-dashed border-gray-300 hover:border-blue-400 hover:bg-blue-50 text-gray-500 hover:text-blue-600 transition-colors font-medium"
            >
              <span>{s.icon}</span> + {s.label}
            </button>
          ))}
        </div>

        {/* Service cards */}
        <div className="space-y-3">
          {linkedServices.map((ls, idx) => {
            const def = LINKED_SERVICES_CATALOG.find((s) => s.id === ls.serviceId)
            if (!def) return null
            return (
              <div key={ls.serviceId} className="border border-blue-100 rounded-xl p-4 bg-blue-50/40">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-gray-800">{def.icon} {def.label}</span>
                  <button
                    type="button"
                    onClick={() => onLinkedServicesChange(linkedServices.filter((_, i) => i !== idx))}
                    className="text-red-400 hover:text-red-600"
                  >
                    <Minus size={14} />
                  </button>
                </div>
                {(def.vars as ReadonlyArray<{ key: string; label: string; required: boolean; secret: boolean; default: string }>).map((v) => (
                  <div key={v.key} className="flex items-center gap-2 mb-2">
                    <label className="text-xs text-gray-600 w-36 shrink-0">
                      {v.label}{v.required && <span className="text-red-500 ml-0.5">*</span>}
                    </label>
                    <input
                      type={v.secret ? 'password' : 'text'}
                      value={ls.vars[v.key] ?? ''}
                      onChange={(e) => {
                        const updated = [...linkedServices]
                        updated[idx] = { ...ls, vars: { ...ls.vars, [v.key]: e.target.value } }
                        onLinkedServicesChange(updated)
                      }}
                      placeholder={v.default}
                      className="input flex-1 text-sm"
                    />
                  </div>
                ))}
                {def.injectsVars.length > 0 && (
                  <p className="text-xs text-gray-400 mt-2">
                    🔗 Variables auto-injectées :{' '}
                    {def.injectsVars.map((v) => (
                      <code key={v} className="bg-white border border-gray-200 px-1 rounded mr-1">{v}</code>
                    ))}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

// ─── Step 3: Review ───────────────────────────────────────────────────────
function StepStackConfig({ stack, payload, onChange }: {
  stack: StackTemplate
  payload: DeployStackPayload
  onChange: (p: DeployStackPayload) => void
}) {
  const namePreview = payload.stackName.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || '…'

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">{stack.icon} {stack.name}</h2>
        <p className="text-sm text-gray-500 mt-0.5">{stack.description}</p>
      </div>

      {/* Stack name */}
      <section className="space-y-2">
        <label className="block text-sm font-medium text-gray-700">
          Nom de la stack *
        </label>
        <input
          type="text"
          value={payload.stackName}
          onChange={(e) => onChange({ ...payload, stackName: e.target.value })}
          placeholder="monsite"
          className="input"
        />
        <p className="text-xs text-gray-400">
          Containers créés : 
          {stack.services.map((s, i) => (
            <span key={s.role}>
              {i > 0 && ', '}
              <code className="bg-gray-100 px-1 rounded">{namePreview}-{s.role}</code>
            </span>
          ))}
          {' '}— réseau : <code className="bg-gray-100 px-1 rounded">{namePreview}-net</code>
        </p>
      </section>

      {/* Stack vars */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-gray-800">Configuration</h3>
        {stack.stackVars.map((v) => (
          <div key={v.key}>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {v.description}{v.required && <span className="text-red-500 ml-0.5">*</span>}
              <span className="ml-2 text-xs text-gray-400 font-mono">{v.key}</span>
            </label>
            <input
              type={v.secret ? 'password' : 'text'}
              value={payload.vars[v.key] ?? ''}
              onChange={(e) => onChange({ ...payload, vars: { ...payload.vars, [v.key]: e.target.value } })}
              placeholder={v.defaultValue ?? ''}
              className="input"
            />
          </div>
        ))}
      </section>

      {/* Service preview */}
      <section>
        <h3 className="text-sm font-semibold text-gray-800 mb-2">Containers qui seront créés</h3>
        <div className="space-y-2">
          {stack.services.map((service, i) => (
            <div key={service.role} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
              <span className="w-5 h-5 rounded-full bg-violet-100 text-violet-700 text-xs flex items-center justify-center font-bold">{i + 1}</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-900">
                  {namePreview}-{service.role}
                </p>
                <p className="text-xs text-gray-500 font-mono truncate">{service.image}</p>
              </div>
              {service.ports.length > 0 && (
                <span className="text-xs text-gray-500">
                  :{service.ports.map((p) => payload.vars[p.hostVar ?? ''] || p.host).join(', ')}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

// ─── Step 3: Review ───────────────────────────────────────────────────────────
function StepReview({ payload }: { payload: CreateContainerPayload }) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Récapitulatif</h2>
      <pre className="bg-gray-900 text-gray-100 text-xs rounded-xl p-4 overflow-auto max-h-96">
        {JSON.stringify(payload, null, 2)}
      </pre>
    </div>
  )
}

// ─── Main wizard ──────────────────────────────────────────────────────────────
export default function CreateContainer() {
  const navigate = useNavigate()
  const { toast } = useToast()

  const [templates, setTemplates] = useState<ContainerTemplate[]>([])
  const [stacks, setStacks] = useState<StackTemplate[]>([])
  const [step, setStep] = useState(0)
  const [selectedId, setSelectedId] = useState('custom')
  const [selectedType, setSelectedType] = useState<'template' | 'stack'>('template')
  const [payload, setPayload] = useState<CreateContainerPayload>({
    name: '',
    image: '',
    ports: [],
    envVars: [],
    volumes: [],
    restartPolicy: 'no',
  })
  const [stackPayload, setStackPayload] = useState<DeployStackPayload>({
    templateId: '',
    stackName: '',
    vars: {},
  })
  const [launching, setLaunching] = useState(false)
  const [launchStatus, setLaunchStatus] = useState('')
  const [localImages, setLocalImages] = useState<DockerImage[]>([])
  const [networks, setNetworks] = useState<DockerNetwork[]>([])
  const [jarFile, setJarFile] = useState<File | null>(null)
  const [javaVersion, setJavaVersion] = useState('21')
  const [linkedServices, setLinkedServices] = useState<LinkedServiceConfig[]>([])

  const fetchNetworks = async () => {
    try { setNetworks(await networksApi.list()) } catch {}
  }

  useEffect(() => {
    containersApi.templates().then(setTemplates).catch(() => {})
    stacksApi.templates().then(setStacks).catch(() => {})
    imagesApi.list().then(setLocalImages).catch(() => {})
    fetchNetworks()
  }, [])

  const handleCreateNetwork = async (name: string) => {
    try {
      await networksApi.create(name)
      await fetchNetworks()
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    }
  }

  const handleSelect = (id: string, type: 'template' | 'stack') => {
    setSelectedId(id)
    setSelectedType(type)
    if (type === 'stack') {
      const s = stacks.find((st) => st.id === id)
      if (!s) return
      const defaultVars: Record<string, string> = {}
      for (const v of s.stackVars) defaultVars[v.key] = v.defaultValue ?? ''
      setStackPayload({ templateId: id, stackName: '', vars: defaultVars })
    } else {
      const t = templates.find((tmpl) => tmpl.id === id)
      if (!t) return
      setPayload({
        name: '',
        image: t.image,
        ports: t.defaultPorts.map((p) => ({ ...p })),
        envVars: t.envVars
          .filter((e) => e.required || e.defaultValue)
          .map((e) => ({ key: e.key, value: e.defaultValue ?? '' })),
        volumes: t.volumes.map((v) => ({ host: '', container: v.container })),
        restartPolicy: 'unless-stopped',
        cmd: t.cmd,
      })
    }
  }

  const handleLaunch = async () => {
    if (selectedType === 'stack') {
      if (!stackPayload.stackName.trim()) {
        toast('Le nom de la stack est requis', 'error')
        return
      }
      setLaunching(true)
      setLaunchStatus('Téléchargement des images et création des containers…')
      try {
        const result = await stacksApi.deploy(stackPayload)
        toast(`Stack déployée : ${result.containers.length} container(s) créé(s) sur ${result.network}`, 'success')
        navigate('/')
      } catch (err: any) {
        toast(err.response?.data?.error ?? err.message, 'error')
      } finally {
        setLaunching(false)
        setLaunchStatus('')
      }
      return
    }

    // Spring Boot from JAR — build image on the fly then create container
    if (selectedId === 'spring-boot' && jarFile) {
      if (!payload.name?.trim()) {
        toast('Le nom du container est requis', 'error')
        return
      }
      setLaunching(true)
      setLaunchStatus(linkedServices.length > 0
        ? 'Création du réseau + services liés… puis build du .jar…'
        : 'Build de l\'image depuis le .jar… (peut prendre une minute)')
      const form = new FormData()
      form.append('file', jarFile)
      form.append('config', JSON.stringify({ ...payload, javaVersion, linkedServices }))
      try {
        await apiClient.post('/containers/from-jar', form)
        toast('Container créé et démarré avec succès !', 'success')
        navigate('/')
      } catch (err: any) {
        toast(err.response?.data?.error ?? err.message, 'error')
      } finally {
        setLaunching(false)
        setLaunchStatus('')
      }
      return
    }

    if (!payload.image.trim()) {
      toast('L\'image Docker est requise', 'error')
      return
    }
    setLaunching(true)
    if (linkedServices.length > 0) {
      setLaunchStatus('Création du réseau + services liés…')
      try {
        await apiClient.post('/containers/with-services', { main: payload, services: linkedServices })
        toast('Container et services créés avec succès !', 'success')
        navigate('/')
      } catch (err: any) {
        toast(err.response?.data?.error ?? err.message, 'error')
      } finally {
        setLaunching(false)
        setLaunchStatus('')
      }
      return
    }
    const isLocal = localImages.some((img) => img.RepoTags?.includes(payload.image.trim()))
    setLaunchStatus(isLocal ? 'Création du container…' : 'Téléchargement de l\'image… (peut prendre quelques minutes)')
    try {
      await containersApi.create(payload)
      toast('Container créé et démarré avec succès !', 'success')
      navigate('/')
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    } finally {
      setLaunching(false)
      setLaunchStatus('')
    }
  }

  const template = templates.find((t) => t.id === selectedId) ?? templates[templates.length - 1]
  const stack = stacks.find((s) => s.id === selectedId)

  const steps = [
    { label: 'Template' },
    { label: 'Configuration' },
    { label: 'Lancement' },
  ]

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Créer un container</h1>
        <p className="text-sm text-gray-500 mt-1">Configurez et lancez un nouveau container Docker.</p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-0 mb-8">
        {steps.map((s, i) => (
          <React.Fragment key={i}>
            <div className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  i < step ? 'bg-blue-600 text-white' : i === step ? 'bg-blue-600 text-white ring-4 ring-blue-100' : 'bg-gray-200 text-gray-500'
                }`}
              >
                {i < step ? '✓' : i + 1}
              </div>
              <span className={`text-sm font-medium hidden sm:block ${i === step ? 'text-blue-600' : 'text-gray-500'}`}>
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={`flex-1 h-0.5 mx-3 ${i < step ? 'bg-blue-600' : 'bg-gray-200'}`} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Step content */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
        {step === 0 && (
          <StepTemplate
            templates={templates}
            stacks={stacks}
            selectedId={selectedId}
            selectedType={selectedType}
            onSelect={handleSelect}
          />
        )}
        {step === 1 && selectedType === 'template' && template && (
          <StepConfig
            template={template}
            payload={payload}
            onChange={setPayload}
            localImages={localImages}
            jarFile={jarFile}
            onJarChange={setJarFile}
            javaVersion={javaVersion}
            onJavaVersionChange={setJavaVersion}
            linkedServices={linkedServices}
            onLinkedServicesChange={setLinkedServices}
            networks={networks}
            onCreateNetwork={handleCreateNetwork}
          />
        )}
        {step === 1 && selectedType === 'stack' && stack && (
          <StepStackConfig
            stack={stack}
            payload={stackPayload}
            onChange={setStackPayload}
          />
        )}
        {step === 2 && selectedType === 'template' && <StepReview payload={payload} />}
        {step === 2 && selectedType === 'stack' && stack && (
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Récapitulatif de la stack</h2>
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-gray-700">
                <span className="font-medium">Réseau créé :</span>
                <code className="bg-gray-100 px-2 py-0.5 rounded font-mono">
                  {stackPayload.stackName.toLowerCase().replace(/[^a-z0-9-]/g, '-')}-net
                </code>
              </div>
              {stack.services.map((s, i) => {
                const cName = `${stackPayload.stackName.toLowerCase().replace(/[^a-z0-9-]/g, '-')}-${s.role}`
                return (
                  <div key={s.role} className="p-3 bg-gray-50 rounded-xl border border-gray-200">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-violet-100 text-violet-700 text-xs flex items-center justify-center font-bold">{i + 1}</span>
                      <span className="font-semibold text-sm">{cName}</span>
                      {s.ports.length > 0 && (
                        <span className="text-xs text-gray-500 ml-auto">
                          port {s.ports.map((p) => stackPayload.vars[p.hostVar ?? ''] || p.host).join(', ')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400 font-mono mt-1 ml-7">{s.image}</p>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Navigation */}
        <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-100">
          <button
            onClick={() => (step === 0 ? navigate('/') : setStep(step - 1))}
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ChevronLeft size={16} />
            {step === 0 ? 'Annuler' : 'Retour'}
          </button>

          {step < 2 ? (
            <button
              onClick={() => setStep(step + 1)}
              disabled={step === 0 && !selectedId}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors"
            >
              Suivant <ChevronRight size={16} />
            </button>
          ) : (
            <button
              onClick={handleLaunch}
              disabled={launching}
              className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              {launching ? <Download size={16} className="animate-bounce" /> : <Rocket size={16} />}
              {launching ? (launchStatus || 'Lancement…') : 'Lancer le container'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
