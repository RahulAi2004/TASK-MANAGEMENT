// Edit a task's details (owner, 16 Nov 2026). Opened from the ✎ in the All Tasks table and
// from the Task Detail panel. Only what describes the work can change here — who does it
// and where it stands move through Assign and the status buttons, so history stays true.
// Server rule: admin or the task's creator, while the task is still open.
import { useState } from 'react'
import { X, Pencil, Trash2 } from 'lucide-react'
import { api } from '../../data/api'
import { taskMeta } from './taskMeta'
import { t as tr } from '../../i18n'

const inputCls =
  'focus-ring w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-tertiary'
const label = 'mb-1 block text-[12px] font-medium text-ink-secondary'

// <input type="datetime-local"> speaks local time without a zone.
const toLocalInput = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function canEditTask(t, user) {
  return !!t && !!user && (user.role === 'ADMIN' || t.createdBy?.id === user.id) && !['Completed', 'Cancelled'].includes(t.status)
}

export default function EditTaskDialog({ task, onClose, onSaved }) {
  const meta = taskMeta(task)
  const [f, setF] = useState({
    title: task.title || '',
    description: task.description || '',
    entityId: task.entityId || '',
    customerName: meta.customerName || '',
    priority: task.priority || 'Medium',
    dueAt: toLocalInput(task.dueAt),
    estimatedMinutes: task.estimatedMinutes ? String(task.estimatedMinutes) : '',
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  const save = async (e) => {
    e.preventDefault()
    setErr(null)
    if (!f.title.trim()) return setErr(tr('Title cannot be empty'))
    if (!f.entityId.trim()) return setErr(tr('Order / Ref cannot be empty'))
    const mins = f.estimatedMinutes.trim() ? Number(f.estimatedMinutes) : null
    if (mins !== null && (!Number.isInteger(mins) || mins <= 0)) return setErr(tr('Target time must be whole minutes'))
    // Send only what changed — the activity log then says exactly what was edited.
    const body = {}
    if (f.title.trim() !== task.title) body.title = f.title.trim()
    if ((f.description.trim() || null) !== (task.description || null)) body.description = f.description.trim() || null
    if (f.entityId.trim() !== task.entityId) body.entityId = f.entityId.trim()
    if ((f.customerName.trim() || null) !== (meta.customerName || null)) body.customerName = f.customerName.trim() || null
    if (f.priority !== task.priority) body.priority = f.priority
    const due = f.dueAt ? new Date(f.dueAt).toISOString() : null
    if (due !== (task.dueAt ? new Date(task.dueAt).toISOString() : null)) body.dueAt = due
    if (mins !== (task.estimatedMinutes ?? null)) body.estimatedMinutes = mins
    if (!Object.keys(body).length) return onClose()
    setBusy(true)
    try {
      const r = await api.updateTask(task.id, body)
      onSaved?.(r.task)
      onClose()
    } catch (ex) {
      setErr(ex.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={save} role="dialog" aria-label={tr('Edit task')} className="w-full max-w-lg rounded-card border border-border bg-surface shadow-pop">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <div>
            <div className="text-xs font-medium text-ink-tertiary">{task.taskNo}</div>
            <h2 className="text-lg font-semibold text-ink">{tr('Edit task')}</h2>
          </div>
          <button type="button" onClick={onClose} title={tr('Close')} className="focus-ring grid h-9 w-9 place-items-center rounded-control text-ink-secondary hover:bg-subtle">
            <X size={20} />
          </button>
        </div>
        <div className="max-h-[70vh] space-y-3 overflow-y-auto px-5 py-4">
          <div>
            <label className={label} htmlFor="et-title">{tr('Task')}</label>
            <input id="et-title" autoFocus className={inputCls} value={f.title} onChange={set('title')} maxLength={255} />
          </div>
          <div>
            <label className={label} htmlFor="et-desc">{tr('What to do')}</label>
            <textarea id="et-desc" className={inputCls + ' h-24 resize-y'} value={f.description} onChange={set('description')} maxLength={4000} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="et-ref">{tr('Order / Ref')}</label>
              <input id="et-ref" className={inputCls} value={f.entityId} onChange={set('entityId')} maxLength={120} />
            </div>
            <div>
              <label className={label} htmlFor="et-cust">{tr('Customer')}</label>
              <input id="et-cust" className={inputCls} value={f.customerName} onChange={set('customerName')} maxLength={160} />
            </div>
            <div>
              <label className={label} htmlFor="et-prio">{tr('Priority')}</label>
              <select id="et-prio" className={inputCls} value={f.priority} onChange={set('priority')}>
                {['Urgent', 'High', 'Medium', 'Low'].map((p) => <option key={p} value={p}>{tr(p)}</option>)}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="et-mins">{tr('Target time')} ({tr('minutes')})</label>
              <input id="et-mins" type="number" min="1" step="1" className={inputCls} value={f.estimatedMinutes} onChange={set('estimatedMinutes')} />
            </div>
            <div className="col-span-2">
              <label className={label} htmlFor="et-due">{tr('Due date')}</label>
              <input id="et-due" type="datetime-local" className={inputCls} value={f.dueAt} onChange={set('dueAt')} />
            </div>
          </div>
          <p className="text-[12px] text-ink-tertiary">{tr('To change who does it, use Assign. Every change is written to the task’s activity.')}</p>
          {err && <div className="rounded-control bg-status-dangersoft px-3 py-2 text-sm text-status-danger">{err}</div>}
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
          <button type="button" onClick={onClose} className="focus-ring rounded-control px-3 py-2 text-sm text-ink-secondary hover:bg-subtle">{tr('Cancel')}</button>
          <button type="submit" disabled={busy} className="focus-ring rounded-control bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60">
            {busy ? tr('Saving…') : tr('Save changes')}
          </button>
        </div>
      </form>
    </div>
  )
}

/** Admin-only delete with a reason. Soft delete on the server: hidden everywhere, history kept. */
export async function confirmDeleteTask(task) {
  const reason = window.prompt(
    `${tr('Delete')} ${task.taskNo} — ${task.title}?\n\n${tr('It disappears from Task Management, the CRM and Printshop for everyone. The record is kept for the audit trail.')}\n\n${tr('Reason (optional):')}`,
    ''
  )
  if (reason === null) return null
  return api.deleteTask(task.id, reason.trim() || undefined)
}

/** ✎ / 🗑 for one row. Shown only when the server would allow it. */
export function RowActions({ t, user, onEdit, onDelete }) {
  const edit = onEdit && canEditTask(t, user)
  const del = onDelete && user?.role === 'ADMIN'
  if (!edit && !del) return null
  const btn = 'focus-ring grid h-7 w-7 place-items-center rounded-control text-ink-secondary'
  return (
    <span className="inline-flex items-center gap-0.5 align-middle">
      {edit && (
        <button type="button" title={tr('Edit task')} aria-label={tr('Edit task') + ' ' + t.taskNo}
          onClick={(e) => { e.stopPropagation(); onEdit(t) }} className={btn + ' hover:bg-subtle hover:text-accent'}>
          <Pencil size={14} />
        </button>
      )}
      {del && (
        <button type="button" title={tr('Delete task')} aria-label={tr('Delete task') + ' ' + t.taskNo}
          onClick={(e) => { e.stopPropagation(); onDelete(t) }} className={btn + ' hover:bg-status-dangersoft hover:text-status-danger'}>
          <Trash2 size={14} />
        </button>
      )}
    </span>
  )
}
