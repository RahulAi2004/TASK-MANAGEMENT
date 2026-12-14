// Alerts & SLA Monitor — the same tasks, asked a different question.
//
// All Tasks answers "what is there to do". This screen answers "what is running
// out of time, and has anyone looked at it". There is no separate alert record:
// every task is its own alert and its state comes from its own SLA thresholds
// (`slaStatus`), so a task that reads Delayed here reads Delayed everywhere.
//
// Acknowledgement is stored on the task's own `metadata`, next to the current
// status and delay notes — which is why the CRM and Printshop monitors show the
// same tick without a schema change.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RotateCw, Download, Search, ChevronDown, Play, Clock, Pause, Check } from 'lucide-react'
import AppShell from '../app/AppShell'
import useNow from '../features/tasks/useNow'
import {
  slaStatus, SLA_STYLE, elapsedMs, alertStage, STAGE_STYLE,
  slaTargetMs, exceededMs, fmtSla, ackOf, taskMeta, taskPanelPath,
} from '../features/tasks/taskMeta'
import { api } from '../data/api'
import { useAuth } from '../auth/AuthContext'
import { t as tr } from '../i18n'

// Time windows. An alert is counted from when the work started — or, if it has
// not started, from when the task was raised, because the clock runs either way.
const WINDOWS = [
  { key: 'hour', label: 'Last Hour' },
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This Week' },
  { key: 'all', label: 'All time' },
]
const SLA_STATES = ['Normal', 'Critical', 'Delayed']
const PRIORITIES = ['Urgent', 'High', 'Medium', 'Low']
const PRIORITY_STYLE = {
  Urgent: { bg: '#FDE7E9', fg: '#B42318' },
  High: { bg: '#FFE9E6', fg: '#C4320A' },
  Medium: { bg: '#FFF4E0', fg: '#B54708' },
  Low: { bg: '#E7F6EC', fg: '#1E7B34' },
}
const STAGE_ICON = { Started: Play, 'Yet to Start': Clock, Hold: Pause, Done: Check }

function windowRange(key) {
  const now = new Date()
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0)
  if (key === 'hour') return [new Date(now.getTime() - 3_600_000), null]
  if (key === 'today') return [midnight, null]
  if (key === 'yesterday') {
    const start = new Date(midnight); start.setDate(start.getDate() - 1)
    return [start, midnight]
  }
  if (key === 'week') {
    const start = new Date(midnight); start.setDate(start.getDate() - ((start.getDay() + 6) % 7)) // Monday
    return [start, null]
  }
  return [null, null]
}

function inWindow(t, [from, to]) {
  if (!from && !to) return true
  const at = new Date(t.startedAt || t.createdAt).getTime()
  if (from && at < from.getTime()) return false
  if (to && at >= to.getTime()) return false
  return true
}

const csvCell = (v) => {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()

function Pill({ style, children, title }) {
  return (
    <span title={title} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
      style={{ background: style.bg, color: style.fg }}>{children}</span>
  )
}

function Select({ value, onChange, children }) {
  return (
    <span className="relative inline-block">
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className="focus-ring h-10 appearance-none rounded-control border border-border-strong bg-surface pl-3 pr-9 text-sm text-ink">
        {children}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-secondary" />
    </span>
  )
}

export default function Alerts() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const now = useNow(15_000)
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [win, setWin] = useState('today')
  const [scope, setScope] = useState('mine')
  const [module, setModule] = useState('All')
  const [priority, setPriority] = useState('All')
  const [sla, setSla] = useState('All')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('latest')
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState('')

  const isAdmin = user.role === 'ADMIN'

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await api.tasks({ scope: isAdmin ? 'all' : 'mine', limit: 500 })
      setTasks(list.tasks || [])
      setError(null)
    } catch (e) { setError(e.message) } finally { setLoading(false) }
  }, [isAdmin])
  useEffect(() => { load() }, [load])

  const say = (m) => { setNotice(m); setTimeout(() => setNotice(''), 5000) }

  // Acknowledging changes nothing about the work — it only records that someone
  // looked. It can be withdrawn, and both directions land in the task Activity.
  const toggleAck = async (t) => {
    const on = !ackOf(t)
    setBusyId(t.id)
    try {
      const { task } = await api.acknowledgeAlert(t.id, on)
      setTasks((x) => x.map((z) => (z.id === t.id ? task : z)))
      say(on ? `${task.taskNo} acknowledged` : `Acknowledgement withdrawn on ${task.taskNo}`)
    } catch (e) { say(e.message || 'Could not save that') } finally { setBusyId(null) }
  }

  const range = useMemo(() => windowRange(win), [win])
  const windowed = useMemo(() => tasks.filter((t) => inWindow(t, range)), [tasks, range])
  const mine = useMemo(() => windowed.filter((t) => t.assignedUser?.id === user.id), [windowed, user])
  const team = useMemo(() => windowed.filter((t) => t.assignedUser?.id !== user.id), [windowed, user])
  const scoped = scope === 'mine' ? mine : scope === 'team' ? team : windowed

  const modules = useMemo(() => [...new Set(tasks.map((t) => t.department?.name).filter(Boolean))].sort(), [tasks])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const out = scoped.filter((t) => (
      (module === 'All' || t.department?.name === module)
      && (priority === 'All' || t.priority === priority)
      && (sla === 'All' || slaStatus(t, now) === sla)
      && (!needle || `${t.title} ${t.taskNo} ${t.entityId || ''} ${taskMeta(t).customerName || ''}`.toLowerCase().includes(needle))
    ))
    const by = {
      // Worst first is not SLA alone: within one state, the one furthest past
      // its threshold goes on top.
      worst: (a, b) => (SLA_STATES.indexOf(slaStatus(b, now)) - SLA_STATES.indexOf(slaStatus(a, now)))
        || ((exceededMs(b, now) || 0) - (exceededMs(a, now) || 0)),
      latest: (a, b) => new Date(b.startedAt || b.createdAt) - new Date(a.startedAt || a.createdAt),
      oldest: (a, b) => new Date(a.startedAt || a.createdAt) - new Date(b.startedAt || b.createdAt),
      elapsed: (a, b) => (elapsedMs(b, now) || 0) - (elapsedMs(a, now) || 0),
    }
    return out.sort(by[sort] || by.latest)
  }, [scoped, module, priority, sla, q, sort, now])

  const counts = useMemo(() => {
    const c = { total: rows.length, Normal: 0, Critical: 0, Delayed: 0, unack: 0 }
    rows.forEach((t) => {
      const s = slaStatus(t, now)
      if (s) c[s] += 1
      if (!ackOf(t)) c.unack += 1
    })
    return c
  }, [rows, now])

  const filtersOn = module !== 'All' || priority !== 'All' || sla !== 'All' || Boolean(q.trim())

  // Export hands over exactly what is on screen — same filters, same order.
  const exportCsv = () => {
    const head = ['Task No', 'Alert', 'Entity', 'Module', 'Priority', 'Owner', 'SLA state', 'Stage', 'SLA target', 'Elapsed', 'Exceeded by', 'Acknowledged by', 'Acknowledged at']
    const body = rows.map((t) => {
      const a = ackOf(t)
      return [t.taskNo, t.title, t.entityId || '', t.department?.name || '', t.priority,
        t.assignedUser?.name || 'Unassigned', slaStatus(t, now) || '—', alertStage(t),
        fmtSla(slaTargetMs(t)), fmtSla(elapsedMs(t, now)), fmtSla(exceededMs(t, now)),
        a?.byName || '', a?.at || ''].map(csvCell).join(',')
    })
    const blob = new Blob([[head.join(','), ...body].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const el = document.createElement('a')
    el.href = url
    el.download = `alerts-${new Date().toISOString().slice(0, 10)}.csv`
    el.click()
    URL.revokeObjectURL(url)
  }

  const scopes = [
    ['all', tr('All Alerts'), windowed.length],
    ['team', tr('Team Alerts'), team.length],
    ['mine', tr('My Alerts'), mine.length],
  ]
  const scopeLabel = scopes.find(([k]) => k === scope)[1]

  const th = 'px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-secondary'
  const td = 'px-3 py-2.5 align-middle'
  const num = ' text-right tabular-nums whitespace-nowrap'

  return (
    <AppShell
      title={tr('Alerts & SLA Monitor')}
      subtitle={tr('Every task is its own alert — the queue, sorted by how much of its time it has used.')}
      actions={(
        <button onClick={load} disabled={loading}
          className="focus-ring inline-flex items-center gap-2 rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-ink hover:bg-subtle disabled:opacity-50">
          <RotateCw size={16} /> {tr('Refresh')}
        </button>
      )}
    >
      {notice && <div className="mb-3 rounded-control border border-border bg-subtle px-3 py-2 text-sm text-ink">{notice}</div>}

      {/* Time window */}
      <div className="mb-3 flex gap-1.5 overflow-x-auto rounded-control bg-subtle p-1">
        {WINDOWS.map((w) => (
          <button key={w.key} onClick={() => setWin(w.key)}
            className={'focus-ring min-w-[110px] flex-1 whitespace-nowrap rounded-control px-3 py-2 text-sm '
              + (win === w.key ? 'bg-surface font-semibold text-accent shadow-sm' : 'text-ink-secondary')}>
            {tr(w.label)}
          </button>
        ))}
      </div>

      {/* Scope */}
      <div className="mb-3 flex flex-wrap gap-2.5">
        {scopes.map(([k, label, n]) => (
          <button key={k} onClick={() => setScope(k)}
            className={'focus-ring min-w-[170px] flex-1 rounded-control border px-4 py-2.5 text-sm '
              + (scope === k ? 'border-accent bg-accent/5 font-semibold text-accent' : 'border-border-strong bg-surface text-ink-secondary')}>
            {label} <b className="ml-2 tabular-nums">{n}</b>
          </button>
        ))}
      </div>

      <p className="mb-3 text-sm text-ink">
        {tr('Showing')}: <strong>{scopeLabel}</strong>{scope === 'mine' ? ` · ${user.name}` : ''}
        {!isAdmin && <span className="text-ink-secondary"> · {tr('you only see tasks assigned to you or raised by you')}</span>}
      </p>

      {/* Filters */}
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <Select value={module} onChange={setModule}>
          <option value="All">{tr('All modules')}</option>
          {modules.map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
        <Select value={priority} onChange={setPriority}>
          <option value="All">{tr('All priorities')}</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{tr(p)}</option>)}
        </Select>
        <Select value={sla} onChange={setSla}>
          <option value="All">{tr('All SLA states')}</option>
          {SLA_STATES.map((s) => <option key={s} value={s}>{tr(s)}</option>)}
        </Select>
        {filtersOn && (
          <button onClick={() => { setModule('All'); setPriority('All'); setSla('All'); setQ('') }}
            className="focus-ring text-sm font-medium text-accent underline">{tr('Clear filters')}</button>
        )}
      </div>

      {/* Counts. Each SLA card filters the queue below it. */}
      <div className="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-card border border-border bg-surface px-4 py-3">
          <div className="text-[12.5px] font-semibold text-ink-secondary">{tr('Total alerts')}</div>
          <div className="text-[26px] font-semibold tabular-nums text-ink">{counts.total}</div>
          <div className="text-xs text-ink-secondary">{tr('Within current filters')}</div>
        </div>
        {SLA_STATES.map((s) => (
          <button key={s} onClick={() => setSla(sla === s ? 'All' : s)}
            className={'focus-ring rounded-card border bg-surface px-4 py-3 text-left ' + (sla === s ? 'border-current' : 'border-border')}
            style={sla === s ? { color: SLA_STYLE[s].fg } : undefined}>
            <div className="text-[12.5px] font-semibold" style={{ color: SLA_STYLE[s].fg }}>{tr(s)}</div>
            <div className="text-[26px] font-semibold tabular-nums text-ink">{counts[s]}</div>
            <div className="text-xs text-ink-secondary">{tr(SLA_STYLE[s].hint)}</div>
          </button>
        ))}
        <div className="rounded-card border border-border bg-surface px-4 py-3">
          <div className="text-[12.5px] font-semibold text-ink-secondary">{tr('Unacknowledged')}</div>
          <div className="text-[26px] font-semibold tabular-nums text-ink">{counts.unack}</div>
          <div className="text-xs text-ink-secondary">{tr('Nobody has said they have seen it')}</div>
        </div>
      </div>

      <p className="mb-3.5 text-[11.5px] text-ink-secondary">
        <strong>{tr('SLA state')}:</strong> {SLA_STATES.join(' · ')}
        <span className="mx-2.5 opacity-50">|</span>
        <strong>{tr('Stage')}:</strong> Started · Yet to Start · Hold · Done
      </p>

      <section className="rounded-card border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <h2 className="text-[15px] font-semibold text-ink">{scopeLabel.replace('Alerts', tr('alert queue'))}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="relative">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-secondary" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search alerts, task numbers, orders…')}
                className="focus-ring h-10 w-[260px] rounded-control border border-border-strong bg-surface pl-9 pr-3 text-sm text-ink" />
            </span>
            <Select value={sort} onChange={setSort}>
              <option value="latest">{tr('Latest first')}</option>
              <option value="oldest">{tr('Oldest first')}</option>
              <option value="worst">{tr('Worst SLA first')}</option>
              <option value="elapsed">{tr('Longest running')}</option>
            </Select>
            <button onClick={exportCsv} disabled={!rows.length}
              className="focus-ring inline-flex items-center gap-2 rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-ink hover:bg-subtle disabled:opacity-50">
              <Download size={16} /> {tr('Export')}
            </button>
          </div>
        </div>

        {error ? <div className="px-4 py-14 text-center text-sm text-status-danger">{error}</div>
          : loading ? <div className="px-4 py-14 text-center text-sm text-ink-secondary">{tr('Loading…')}</div>
            : !rows.length ? (
              <div className="px-4 py-14 text-center text-sm text-ink-secondary">
                {tasks.length ? tr('Nothing in this window with these filters.') : tr('No tasks yet.')}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto border-t border-border">
                  <table className="w-full border-collapse text-sm">
                    <thead className="bg-subtle">
                      <tr>
                        <th className={th}>{tr('Alert / Order')}</th>
                        <th className={th}>{tr('Module')}</th>
                        <th className={th}>{tr('Priority')}</th>
                        <th className={th}>{tr('Owner')}</th>
                        <th className={th}>{tr('SLA state')}</th>
                        <th className={th}>{tr('Stage')}</th>
                        <th className={th + num}>{tr('SLA target')}</th>
                        <th className={th + num}>{tr('Elapsed')}</th>
                        <th className={th + num}>{tr('Exceeded by')}</th>
                        <th className={th}>{tr('Acknowledgement')}</th>
                        <th className={th}>{tr('Action')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((t) => {
                        const s = slaStatus(t, now) || 'Normal'
                        const stage = alertStage(t)
                        const StageIcon = STAGE_ICON[stage]
                        const over = exceededMs(t, now)
                        const ack = ackOf(t)
                        return (
                          <tr key={t.id} className="border-t border-border hover:bg-subtle">
                            <td className={td}>
                              <div className="font-medium text-ink">{t.title}</div>
                              <div className="text-[11px] text-ink-secondary">{t.entityId || t.taskNo}</div>
                            </td>
                            <td className={td + ' text-ink-secondary'}>{t.department?.name || '—'}</td>
                            <td className={td}><Pill style={PRIORITY_STYLE[t.priority] || PRIORITY_STYLE.Medium}>{tr(t.priority)}</Pill></td>
                            <td className={td}>
                              {t.assignedUser ? (
                                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                  <span className="grid h-5 w-5 place-items-center rounded-full text-[9px] font-semibold text-white"
                                    style={{ background: t.assignedUser.color || '#64748b' }}>{initials(t.assignedUser.name)}</span>
                                  {t.assignedUser.name}
                                </span>
                              ) : <span className="text-ink-tertiary">{tr('Unassigned')}</span>}
                            </td>
                            <td className={td}><Pill style={SLA_STYLE[s]} title={tr(SLA_STYLE[s].hint)}>{tr(s)}</Pill></td>
                            <td className={td}>
                              <Pill style={STAGE_STYLE[stage]}><StageIcon size={12} /> {tr(stage)}</Pill>
                            </td>
                            <td className={td + num + ' text-ink-secondary'}>{fmtSla(slaTargetMs(t))}</td>
                            <td className={td + num + ' text-ink'}>{fmtSla(elapsedMs(t, now))}</td>
                            <td className={td + num + (over ? ' font-semibold text-status-danger' : ' text-ink-secondary')}>{fmtSla(over)}</td>
                            <td className={td}>
                              <button onClick={() => toggleAck(t)} disabled={busyId === t.id}
                                title={ack ? `${ack.byName} · ${new Date(ack.at).toLocaleString()} — ${tr('click to withdraw')}` : tr('Mark that you have seen this')}
                                className={'focus-ring whitespace-nowrap rounded-full border px-3 py-1 text-[11.5px] font-semibold disabled:opacity-50 '
                                  + (ack ? 'border-[#a7f3d0] bg-[#d1fae5] text-[#047857]' : 'border-border-strong bg-surface text-ink-secondary hover:bg-subtle')}>
                                {ack ? `✓ ${tr('Acknowledged')}` : `⌄ ${tr('Unacknowledged')}`}
                              </button>
                            </td>
                            <td className={td}>
                              <button onClick={() => navigate(taskPanelPath(user, t.id))}
                                className="focus-ring rounded-control bg-accent px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-accent-hover">
                                {tr('Open')}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-ink-secondary">
                  <span>{rows.length} {rows.length === 1 ? tr('alert') : tr('alerts')} · {scopeLabel}</span>
                  <span>{tr('Time format HH:MM:SS · refreshes every 15s')}</span>
                </div>
              </>
            )}
      </section>
    </AppShell>
  )
}
