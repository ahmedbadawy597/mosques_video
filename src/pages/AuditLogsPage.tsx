import { useCallback, useEffect, useMemo, useState } from 'react'
import { getAuthErrorMessage } from '@/app/providers/AuthProvider'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/common/Modal'
import { LoadingState } from '@/components/common/LoadingState'
import {
  fetchAuditSummary,
  getAuditLog,
  listAuditLogs,
  type AuditLogDetail,
  type AuditLogListItem,
  type AuditSummary,
} from '@/lib/api/auditApi'
import { listUsers, type ManagedUser } from '@/lib/api/usersApi'
import { APP_ROLES, ROLE_LABELS, type AppRole } from '@/lib/auth/permissions'
import './audit-logs.css'

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string') return value || '—'
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function formatWhen(iso: string): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

const EMPTY_SUMMARY: AuditSummary = {
  total: 0,
  creates: 0,
  updates: 0,
  deletes: 0,
  userManagement: 0,
  failures: 0,
}

const AUDIT_ACTION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'auth.login', label: 'تسجيل دخول' },
  { value: 'auth.login_failed', label: 'فشل تسجيل الدخول' },
  { value: 'auth.logout', label: 'تسجيل خروج' },
  { value: 'mosque.create', label: 'إنشاء مسجد' },
  { value: 'mosque.update', label: 'تحديث مسجد' },
  { value: 'mosque.delete', label: 'حذف مسجد' },
  { value: 'mosque.link_video', label: 'ربط فيديو بمسجد' },
  { value: 'mosque.index_sync', label: 'مزامنة فهرس المساجد' },
  { value: 'video.upload', label: 'رفع فيديو' },
  { value: 'video.delete', label: 'حذف فيديو' },
  { value: 'user.create', label: 'إنشاء مستخدم' },
  { value: 'user.update', label: 'تحديث مستخدم' },
  { value: 'user.role_change', label: 'تغيير دور مستخدم' },
  { value: 'user.password_reset', label: 'إعادة تعيين كلمة المرور' },
]

const AUDIT_ENTITY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'auth', label: 'المصادقة' },
  { value: 'mosque', label: 'مسجد' },
  { value: 'mosque_search_index', label: 'فهرس المساجد' },
  { value: 'video', label: 'فيديو' },
  { value: 'user', label: 'مستخدم' },
]

const ACTION_LABELS = Object.fromEntries(
  AUDIT_ACTION_OPTIONS.map((o) => [o.value, o.label]),
) as Record<string, string>

const ENTITY_LABELS = Object.fromEntries(
  AUDIT_ENTITY_OPTIONS.map((o) => [o.value, o.label]),
) as Record<string, string>

export function AuditLogsPage() {
  const [summary, setSummary] = useState<AuditSummary>(EMPTY_SUMMARY)
  const [rows, setRows] = useState<AuditLogListItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<AuditLogDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const [q, setQ] = useState('')
  const [actorRole, setActorRole] = useState('')
  const [actorId, setActorId] = useState('')
  const [roleUsers, setRoleUsers] = useState<ManagedUser[]>([])
  const [roleUsersLoading, setRoleUsersLoading] = useState(false)
  const [action, setAction] = useState('')
  const [entityType, setEntityType] = useState('')
  const [result, setResult] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const hasActiveFilters = Boolean(
    q || actorRole || actorId || action || entityType || result || from || to,
  )

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await fetchAuditSummary())
    } catch {
      setSummary(EMPTY_SUMMARY)
    }
  }, [])

  const loadRoleUsers = useCallback(async (role: string) => {
    if (!role) {
      setRoleUsers([])
      return
    }
    setRoleUsersLoading(true)
    try {
      const { data } = await listUsers({
        jobTitle: role,
        page: 1,
        pageSize: 100,
      })
      setRoleUsers(data)
    } catch {
      setRoleUsers([])
    } finally {
      setRoleUsersLoading(false)
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const resultData = await listAuditLogs({
        page,
        pageSize,
        q: q.trim() || undefined,
        actorRole: actorRole || undefined,
        actorId: actorId || undefined,
        action: action || undefined,
        entityType: entityType || undefined,
        result: result || undefined,
        from: from || undefined,
        to: to || undefined,
        sortBy: 'createdAt',
        sortDir: 'DESC',
      })
      setRows(resultData.data)
      setTotal(Number(resultData.meta?.total ?? resultData.data.length))
    } catch (err) {
      setError(getAuthErrorMessage(err))
      setRows([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [
    page,
    pageSize,
    q,
    actorRole,
    actorId,
    action,
    entityType,
    result,
    from,
    to,
  ])

  useEffect(() => {
    void loadSummary()
  }, [loadSummary])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    setActorId('')
    void loadRoleUsers(actorRole)
  }, [actorRole, loadRoleUsers])

  const resetFilters = () => {
    setQ('')
    setActorRole('')
    setActorId('')
    setAction('')
    setEntityType('')
    setResult('')
    setFrom('')
    setTo('')
    setPage(1)
  }

  async function openDetail(id: string) {
    setDetailLoading(true)
    setError('')
    try {
      setDetail(await getAuditLog(id))
    } catch (err) {
      setError(getAuthErrorMessage(err))
    } finally {
      setDetailLoading(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const metrics = useMemo(
    () => [
      { label: 'الإجمالي', value: summary.total },
      { label: 'إنشاء', value: summary.creates },
      { label: 'تحديث', value: summary.updates },
      { label: 'حذف', value: summary.deletes },
      { label: 'المستخدمون', value: summary.userManagement },
    ],
    [summary],
  )

  return (
    <div className="audit-page">
      <section className="audit-shell">
        <div className="audit-toolbar">
          <div className="audit-toolbar-head">
            <div className="audit-toolbar-copy">
              <h2>سجل التدقيق</h2>
              <p>
                تتبع أنشطة النظام بشكل للقراءة فقط. لا يمكن تعديل السجلات أو
                حذفها من الواجهة.
              </p>
            </div>
            <ul className="audit-metrics" aria-label="ملخص السجلات">
              {metrics.map((m) => (
                <li key={m.label}>
                  <span>{m.label}</span>
                  <strong>{m.value}</strong>
                </li>
              ))}
            </ul>
          </div>

          <div className="audit-filters">
            <div className="audit-filter-row primary">
              <label className="audit-field">
                <span>بحث</span>
                <input
                  value={q}
                  onChange={(e) => {
                    setPage(1)
                    setQ(e.target.value)
                  }}
                  placeholder="اسم المستخدم أو الكيان…"
                />
              </label>
              <label className="audit-field">
                <span>الدور</span>
                <select
                  value={actorRole}
                  onChange={(e) => {
                    setPage(1)
                    setActorRole(e.target.value)
                  }}
                >
                  <option value="">كل الأدوار</option>
                  {APP_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="audit-field">
                <span>المستخدم</span>
                <select
                  value={actorId}
                  disabled={!actorRole || roleUsersLoading}
                  onChange={(e) => {
                    setPage(1)
                    setActorId(e.target.value)
                  }}
                >
                  {!actorRole ? (
                    <option value="">اختر الدور أولاً</option>
                  ) : roleUsersLoading ? (
                    <option value="">جاري تحميل المستخدمين…</option>
                  ) : roleUsers.length === 0 ? (
                    <option value="">لا يوجد مستخدمون لهذا الدور</option>
                  ) : (
                    <>
                      <option value="">كل مستخدمي الدور</option>
                      {roleUsers.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.fullName} — {user.username}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </label>
            </div>

            <div className="audit-filter-row secondary">
              <label className="audit-field">
                <span>الإجراء</span>
                <select
                  value={action}
                  onChange={(e) => {
                    setPage(1)
                    setAction(e.target.value)
                  }}
                >
                  <option value="">كل الإجراءات</option>
                  {AUDIT_ACTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="audit-field">
                <span>الكيان</span>
                <select
                  value={entityType}
                  onChange={(e) => {
                    setPage(1)
                    setEntityType(e.target.value)
                  }}
                >
                  <option value="">كل الكيانات</option>
                  {AUDIT_ENTITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="audit-field">
                <span>النتيجة</span>
                <select
                  value={result}
                  onChange={(e) => {
                    setPage(1)
                    setResult(e.target.value)
                  }}
                >
                  <option value="">الكل</option>
                  <option value="SUCCESS">نجاح</option>
                  <option value="FAILURE">فشل</option>
                </select>
              </label>
              <label className="audit-field">
                <span>من</span>
                <input
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setPage(1)
                    setFrom(e.target.value)
                  }}
                />
              </label>
              <label className="audit-field">
                <span>إلى</span>
                <input
                  type="date"
                  value={to}
                  onChange={(e) => {
                    setPage(1)
                    setTo(e.target.value)
                  }}
                />
              </label>
              <div className="audit-filter-actions">
                <Button
                  type="button"
                  variant="muted"
                  disabled={!hasActiveFilters}
                  onClick={resetFilters}
                >
                  مسح
                </Button>
              </div>
            </div>
          </div>
        </div>

        <div className="audit-body">
          {error ? <div className="audit-error">{error}</div> : null}

          {loading ? (
            <LoadingState message="جاري تحميل سجلات التدقيق..." />
          ) : rows.length === 0 ? (
            <div className="audit-empty">
              <strong>لا توجد سجلات مطابقة</strong>
              جرّب تغيير الدور أو المستخدم أو مسح عوامل التصفية.
            </div>
          ) : (
            <>
              <ul className="audit-card-list" aria-label="سجلات التدقيق">
                {rows.map((row) => {
                  const role = row.actorRole as AppRole | null
                  const roleLabel =
                    role && ROLE_LABELS[role]
                      ? ROLE_LABELS[role]
                      : row.actorRole || '—'
                  return (
                    <li key={row.id} className="audit-card">
                      <div className="audit-card-top">
                        <time className="audit-time" dateTime={row.createdAt}>
                          {formatWhen(row.createdAt)}
                        </time>
                        <span
                          className={`audit-result ${row.result === 'FAILURE' ? 'is-failure' : ''}`}
                        >
                          {row.result === 'FAILURE' ? 'فشل' : 'نجاح'}
                        </span>
                      </div>
                      <div className="audit-action-label">
                        <strong>
                          {ACTION_LABELS[row.action] || row.action}
                        </strong>
                        <span>{row.action}</span>
                      </div>
                      <dl className="audit-card-meta">
                        <div>
                          <dt>المستخدم</dt>
                          <dd>
                            {row.actorDisplayName ||
                              row.actorUsername ||
                              '—'}
                            {roleLabel !== '—' ? (
                              <span className="audit-card-role">
                                {roleLabel}
                              </span>
                            ) : null}
                          </dd>
                        </div>
                        <div>
                          <dt>الكيان</dt>
                          <dd>
                            {ENTITY_LABELS[row.entityType] || row.entityType}
                            {row.entityName || row.entityId
                              ? ` · ${row.entityName || row.entityId}`
                              : ''}
                          </dd>
                        </div>
                        {row.ipAddress ? (
                          <div>
                            <dt>IP</dt>
                            <dd className="audit-ip">{row.ipAddress}</dd>
                          </div>
                        ) : null}
                      </dl>
                      <Button
                        type="button"
                        variant="soft"
                        className="audit-row-action"
                        onClick={() => void openDetail(row.id)}
                      >
                        تفاصيل
                      </Button>
                    </li>
                  )
                })}
              </ul>

              <div className="audit-table-wrap">
                <table className="audit-table">
                  <thead>
                    <tr>
                      <th>الوقت</th>
                      <th>المستخدم</th>
                      <th>الدور</th>
                      <th>الإجراء</th>
                      <th>الكيان</th>
                      <th>النتيجة</th>
                      <th>IP</th>
                      <th aria-label="إجراءات" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const role = row.actorRole as AppRole | null
                      return (
                        <tr key={row.id}>
                          <td className="audit-time">
                            {formatWhen(row.createdAt)}
                          </td>
                          <td>
                            <div className="audit-actor">
                              <strong>
                                {row.actorDisplayName ||
                                  row.actorUsername ||
                                  '—'}
                              </strong>
                              {row.actorUsername ? (
                                <span>{row.actorUsername}</span>
                              ) : null}
                            </div>
                          </td>
                          <td>
                            {role && ROLE_LABELS[role]
                              ? ROLE_LABELS[role]
                              : row.actorRole || '—'}
                          </td>
                          <td>
                            <div className="audit-action-label">
                              <strong>
                                {ACTION_LABELS[row.action] || row.action}
                              </strong>
                              <span>{row.action}</span>
                            </div>
                          </td>
                          <td>
                            {ENTITY_LABELS[row.entityType] || row.entityType}
                            {row.entityName || row.entityId
                              ? ` · ${row.entityName || row.entityId}`
                              : ''}
                          </td>
                          <td>
                            <span
                              className={`audit-result ${row.result === 'FAILURE' ? 'is-failure' : ''}`}
                            >
                              {row.result === 'FAILURE' ? 'فشل' : 'نجاح'}
                            </span>
                          </td>
                          <td className="audit-ip">{row.ipAddress || '—'}</td>
                          <td>
                            <Button
                              type="button"
                              variant="soft"
                              className="audit-row-action"
                              onClick={() => void openDetail(row.id)}
                            >
                              تفاصيل
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="audit-footer">
            <span className="audit-footer-meta">
              {total} سجل · صفحة {page} من {totalPages}
            </span>
            <div className="audit-footer-nav">
              <Button
                type="button"
                variant="muted"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                السابق
              </Button>
              <Button
                type="button"
                variant="muted"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                التالي
              </Button>
            </div>
          </div>
        </div>
      </section>

      <Modal
        open={Boolean(detail) || detailLoading}
        onClose={() => {
          if (!detailLoading) setDetail(null)
        }}
        title="تفاصيل الحدث"
        wide
      >
        {detailLoading || !detail ? (
          <LoadingState message="جاري تحميل التفاصيل..." />
        ) : (
          <div className="audit-detail">
            <div className="audit-detail-section">
              <h4>الحدث</h4>
              <div className="audit-detail-grid">
                <div className="audit-detail-item">
                  <span>الوقت</span>
                  <strong>{formatWhen(detail.createdAt)}</strong>
                </div>
                <div className="audit-detail-item">
                  <span>النتيجة</span>
                  <strong>
                    {detail.result === 'FAILURE' ? 'فشل' : 'نجاح'}
                  </strong>
                </div>
                <div className="audit-detail-item">
                  <span>الإجراء</span>
                  <strong>
                    {ACTION_LABELS[detail.action] || detail.action}
                  </strong>
                </div>
                <div className="audit-detail-item">
                  <span>الكيان</span>
                  <strong>
                    {ENTITY_LABELS[detail.entityType] || detail.entityType}
                    {detail.entityName || detail.entityId
                      ? ` · ${detail.entityName || detail.entityId}`
                      : ''}
                  </strong>
                </div>
              </div>
            </div>

            <div className="audit-detail-section">
              <h4>المستخدم</h4>
              <div className="audit-detail-grid">
                <div className="audit-detail-item">
                  <span>الاسم</span>
                  <strong>{detail.actorDisplayName || '—'}</strong>
                </div>
                <div className="audit-detail-item">
                  <span>اسم المستخدم</span>
                  <strong>{detail.actorUsername || '—'}</strong>
                </div>
                <div className="audit-detail-item">
                  <span>الدور وقت الحدث</span>
                  <strong>
                    {detail.actorRole
                      ? ROLE_LABELS[detail.actorRole as AppRole] ||
                        detail.actorRole
                      : '—'}
                  </strong>
                </div>
                <div className="audit-detail-item">
                  <span>عنوان IP</span>
                  <strong>{detail.ipAddress || '—'}</strong>
                </div>
                <div className="audit-detail-item full">
                  <span>الجهاز / المتصفح</span>
                  <strong>{detail.userAgent || '—'}</strong>
                </div>
              </div>
            </div>

            {detail.changes?.length ? (
              <div className="audit-detail-section">
                <h4>مقارنة الحقول</h4>
                <div className="audit-diff">
                  {detail.changes.map((change) => (
                    <div className="audit-diff-row" key={change.field}>
                      <strong>{change.field}</strong>
                      <div className="audit-diff-values">
                        <del>{formatValue(change.oldValue)}</del>
                        <ins>{formatValue(change.newValue)}</ins>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="audit-detail-section">
              <h4>مرجع تقني</h4>
              <div className="audit-detail-grid">
                <div className="audit-detail-item full">
                  <span>معرّف السجل</span>
                  <code>{detail.id}</code>
                </div>
                <div className="audit-detail-item full">
                  <span>Correlation ID</span>
                  <code>{detail.correlationId || '—'}</code>
                </div>
              </div>
              {detail.meta ? (
                <pre className="audit-meta-block">
                  {JSON.stringify(detail.meta, null, 2)}
                </pre>
              ) : null}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
