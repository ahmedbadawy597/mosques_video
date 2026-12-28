import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { getAuthErrorMessage } from '@/app/providers/AuthProvider'
import { Button } from '@/components/ui/Button'
import { FieldError } from '@/components/ui/FieldError'
import { Modal } from '@/components/common/Modal'
import { LoadingState } from '@/components/common/LoadingState'
import { useFormErrors } from '@/hooks/useFormErrors'
import {
  validateEmail,
  validateFullName,
  validatePassword,
  validateUsername,
} from '@/utils/validation'
import {
  createUser,
  deactivateUser,
  listUsers,
  resetUserPassword,
  updateUser,
  type ManagedUser,
} from '@/lib/api/usersApi'
import { APP_ROLES, ROLE_LABELS, type AppRole } from '@/lib/auth/permissions'
import './admin.css'

type ModalMode = 'create' | 'edit' | 'password' | null

const ROLE_HINTS: Record<AppRole, string> = {
  admin: 'صلاحيات كاملة بما فيها إدارة المستخدمين وسجلات التدقيق',
  assistant: 'تشغيل المنصة: إدارة المساجد ورفع الفيديوهات',
  dronetech_staff: 'إدارة المساجد فقط — كل صلاحيات المساجد والفيديوهات',
  minister: 'عرض فقط — الرئيسية والتقارير',
}

const emptyCreate = {
  username: '',
  email: '',
  password: '',
  fullName: '',
  jobTitle: 'assistant' as AppRole,
  mustChangePassword: true,
}

function formatWhen(iso: string | null): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function AdminUsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(20)
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<ModalMode>(null)
  const [selected, setSelected] = useState<ManagedUser | null>(null)
  const [createForm, setCreateForm] = useState(emptyCreate)
  const [editForm, setEditForm] = useState({
    fullName: '',
    email: '',
    jobTitle: 'assistant' as AppRole,
    isActive: true,
  })
  const [passwordForm, setPasswordForm] = useState({
    newPassword: '',
    mustChangePassword: true,
  })

  const createFields = useFormErrors([
    'username',
    'email',
    'fullName',
    'password',
  ] as const)
  const editFields = useFormErrors(['fullName', 'email'] as const)
  const passwordFields = useFormErrors(['newPassword'] as const)

  const createFormValid = useMemo(
    () =>
      !validateUsername(createForm.username) &&
      !validateEmail(createForm.email) &&
      !validateFullName(createForm.fullName) &&
      !validatePassword(createForm.password),
    [createForm],
  )

  const editFormValid = useMemo(
    () =>
      !validateFullName(editForm.fullName) &&
      !validateEmail(editForm.email),
    [editForm],
  )

  const passwordFormValid = useMemo(
    () => !validatePassword(passwordForm.newPassword),
    [passwordForm.newPassword],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await listUsers({
        page,
        pageSize,
        q: q.trim() || undefined,
        jobTitle: roleFilter || undefined,
        isActive:
          activeFilter === '' ? undefined : activeFilter === 'true',
      })
      setUsers(result.data)
      setTotal(Number(result.meta?.total ?? result.data.length))
    } catch (err) {
      setError(getAuthErrorMessage(err))
      setUsers([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, q, roleFilter, activeFilter])

  useEffect(() => {
    void load()
  }, [load])

  const metrics = useMemo(() => {
    const active = users.filter((u) => u.isActive).length
    const admins = users.filter(
      (u) => (u.jobTitle || u.role) === 'admin',
    ).length
    return [
      { label: 'الإجمالي', value: total },
      { label: 'المعروض', value: users.length },
      { label: 'نشطون', value: active },
      { label: 'مسؤولون', value: admins },
    ]
  }, [users, total])

  function openCreate() {
    setCreateForm(emptyCreate)
    createFields.reset()
    setFormError('')
    setMode('create')
  }

  function openEdit(user: ManagedUser) {
    setSelected(user)
    setEditForm({
      fullName: user.fullName,
      email: user.email,
      jobTitle: (user.jobTitle || user.role) as AppRole,
      isActive: user.isActive,
    })
    editFields.reset()
    setFormError('')
    setMode('edit')
  }

  function openPassword(user: ManagedUser) {
    setSelected(user)
    setPasswordForm({ newPassword: '', mustChangePassword: true })
    passwordFields.reset()
    setFormError('')
    setMode('password')
  }

  function closeModal() {
    if (busy) return
    setMode(null)
    setSelected(null)
    setFormError('')
    createFields.reset()
    editFields.reset()
    passwordFields.reset()
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    const ok = createFields.validateAll({
      username: () => validateUsername(createForm.username),
      email: () => validateEmail(createForm.email),
      fullName: () => validateFullName(createForm.fullName),
      password: () => validatePassword(createForm.password),
    })
    if (!ok) return
    setBusy(true)
    setFormError('')
    try {
      await createUser(createForm)
      setMode(null)
      await load()
    } catch (err) {
      setFormError(getAuthErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onEdit(e: FormEvent) {
    e.preventDefault()
    if (!selected) return
    const ok = editFields.validateAll({
      fullName: () => validateFullName(editForm.fullName),
      email: () => validateEmail(editForm.email),
    })
    if (!ok) return
    setBusy(true)
    setFormError('')
    try {
      await updateUser(selected.id, editForm)
      setMode(null)
      await load()
    } catch (err) {
      setFormError(getAuthErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onResetPassword(e: FormEvent) {
    e.preventDefault()
    if (!selected) return
    const ok = passwordFields.validateAll({
      newPassword: () => validatePassword(passwordForm.newPassword),
    })
    if (!ok) return
    setBusy(true)
    setFormError('')
    try {
      await resetUserPassword(
        selected.id,
        passwordForm.newPassword,
        passwordForm.mustChangePassword,
      )
      setMode(null)
      await load()
    } catch (err) {
      setFormError(getAuthErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onDeactivate(user: ManagedUser) {
    if (!window.confirm(`تعطيل حساب «${user.username}»؟`)) return
    setBusy(true)
    setError('')
    try {
      await deactivateUser(user.id)
      await load()
    } catch (err) {
      setError(getAuthErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  function renderUserActions(user: ManagedUser) {
    return (
      <div className="admin-actions">
        <Button type="button" variant="soft" onClick={() => openEdit(user)}>
          تعديل
        </Button>
        <Button type="button" variant="muted" onClick={() => openPassword(user)}>
          كلمة المرور
        </Button>
        {user.isActive ? (
          <Button
            type="button"
            variant="danger"
            disabled={busy}
            onClick={() => void onDeactivate(user)}
          >
            تعطيل
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <div className="admin-page">
      <section className="admin-shell">
        <div className="admin-toolbar">
          <div className="admin-toolbar-head">
            <div className="admin-toolbar-copy">
              <h2>إدارة المستخدمين</h2>
              <p>
                إنشاء الحسابات وتعيين الأدوار وإدارة حالة التفعيل ضمن صلاحيات
                النظام.
              </p>
            </div>
            <Button type="button" onClick={openCreate}>
              <i className="fa-solid fa-user-plus" aria-hidden />
              مستخدم جديد
            </Button>
          </div>

          <ul className="admin-metrics" aria-label="ملخص المستخدمين">
            {metrics.map((m) => (
              <li key={m.label}>
                <span>{m.label}</span>
                <strong>{m.value}</strong>
              </li>
            ))}
          </ul>

          <div className="admin-filters">
            <label className="admin-field">
              <span>بحث</span>
              <input
                value={q}
                onChange={(e) => {
                  setPage(1)
                  setQ(e.target.value)
                }}
                placeholder="اسم المستخدم أو الاسم أو البريد"
              />
            </label>
            <label className="admin-field">
              <span>الدور</span>
              <select
                value={roleFilter}
                onChange={(e) => {
                  setPage(1)
                  setRoleFilter(e.target.value)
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
            <label className="admin-field">
              <span>الحالة</span>
              <select
                value={activeFilter}
                onChange={(e) => {
                  setPage(1)
                  setActiveFilter(e.target.value)
                }}
              >
                <option value="">الكل</option>
                <option value="true">نشط</option>
                <option value="false">معطّل</option>
              </select>
            </label>
            <div className="admin-field">
              <span>&nbsp;</span>
              <Button type="button" variant="muted" onClick={() => void load()}>
                تحديث
              </Button>
            </div>
          </div>
        </div>

        <div className="admin-body">
          {error ? <div className="admin-error">{error}</div> : null}

          {loading ? (
            <LoadingState message="جاري تحميل المستخدمين..." />
          ) : users.length === 0 ? (
            <div className="admin-empty">لا توجد نتائج مطابقة.</div>
          ) : (
            <>
              <ul className="admin-card-list" aria-label="قائمة المستخدمين">
                {users.map((user) => {
                  const role = (user.jobTitle || user.role) as AppRole
                  return (
                    <li key={user.id} className="admin-card">
                      <div className="admin-card-top">
                        <div className="admin-card-user">
                          <strong>{user.fullName}</strong>
                          <span>{user.username}</span>
                        </div>
                        <span
                          className={`admin-badge ${user.isActive ? 'is-active' : 'is-inactive'}`}
                        >
                          {user.isActive ? 'نشط' : 'معطّل'}
                        </span>
                      </div>
                      <dl className="admin-card-meta">
                        <div>
                          <dt>البريد</dt>
                          <dd>{user.email}</dd>
                        </div>
                        <div>
                          <dt>الدور</dt>
                          <dd>
                            <span className="admin-role-chip">
                              {ROLE_LABELS[role] || role}
                            </span>
                          </dd>
                        </div>
                        <div>
                          <dt>آخر دخول</dt>
                          <dd>{formatWhen(user.lastLoginAt)}</dd>
                        </div>
                      </dl>
                      {renderUserActions(user)}
                    </li>
                  )
                })}
              </ul>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>المستخدم</th>
                      <th>البريد</th>
                      <th>الدور</th>
                      <th>الحالة</th>
                      <th>آخر دخول</th>
                      <th>إجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => {
                      const role = (user.jobTitle || user.role) as AppRole
                      return (
                        <tr key={user.id}>
                          <td>
                            <div className="admin-user-cell">
                              <strong>{user.fullName}</strong>
                              <span>{user.username}</span>
                            </div>
                          </td>
                          <td>{user.email}</td>
                          <td>
                            <span className="admin-role-chip">
                              {ROLE_LABELS[role] || role}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`admin-badge ${user.isActive ? 'is-active' : 'is-inactive'}`}
                            >
                              {user.isActive ? 'نشط' : 'معطّل'}
                            </span>
                          </td>
                          <td>{formatWhen(user.lastLoginAt)}</td>
                          <td>{renderUserActions(user)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="admin-footer">
            <span className="admin-footer-meta">
              {total} مستخدم · صفحة {page} من {totalPages}
            </span>
            <div className="admin-actions">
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
        open={mode === 'create'}
        onClose={closeModal}
        title="إنشاء مستخدم"
        subtitle="أدخل بيانات الحساب وعيّن الدور المناسب"
        wide
      >
        <form className="admin-form" onSubmit={(e) => void onCreate(e)}>
          {formError ? <div className="admin-error">{formError}</div> : null}
          <div className="admin-form-grid">
            <label
              className={`admin-field${createFields.showError('username') ? ' is-invalid' : ''}`}
            >
              <span>اسم المستخدم</span>
              <input
                autoComplete="off"
                aria-invalid={Boolean(createFields.showError('username'))}
                aria-describedby={
                  createFields.showError('username')
                    ? 'create-username-error'
                    : undefined
                }
                value={createForm.username}
                onBlur={() =>
                  createFields.onBlur('username', () =>
                    validateUsername(createForm.username),
                  )
                }
                onChange={(e) => {
                  const username = e.target.value
                  setCreateForm((f) => ({ ...f, username }))
                  if (createFields.shouldShow('username')) {
                    createFields.validateField('username', () =>
                      validateUsername(username),
                    )
                  }
                }}
              />
              <FieldError
                id="create-username-error"
                message={createFields.showError('username')}
              />
            </label>
            <label
              className={`admin-field${createFields.showError('email') ? ' is-invalid' : ''}`}
            >
              <span>البريد الإلكتروني</span>
              <input
                type="email"
                autoComplete="off"
                aria-invalid={Boolean(createFields.showError('email'))}
                aria-describedby={
                  createFields.showError('email')
                    ? 'create-email-error'
                    : undefined
                }
                value={createForm.email}
                onBlur={() =>
                  createFields.onBlur('email', () =>
                    validateEmail(createForm.email),
                  )
                }
                onChange={(e) => {
                  const email = e.target.value
                  setCreateForm((f) => ({ ...f, email }))
                  if (createFields.shouldShow('email')) {
                    createFields.validateField('email', () =>
                      validateEmail(email),
                    )
                  }
                }}
              />
              <FieldError
                id="create-email-error"
                message={createFields.showError('email')}
              />
            </label>
            <label
              className={`admin-field full${createFields.showError('fullName') ? ' is-invalid' : ''}`}
            >
              <span>الاسم الكامل</span>
              <input
                aria-invalid={Boolean(createFields.showError('fullName'))}
                aria-describedby={
                  createFields.showError('fullName')
                    ? 'create-fullname-error'
                    : undefined
                }
                value={createForm.fullName}
                onBlur={() =>
                  createFields.onBlur('fullName', () =>
                    validateFullName(createForm.fullName),
                  )
                }
                onChange={(e) => {
                  const fullName = e.target.value
                  setCreateForm((f) => ({ ...f, fullName }))
                  if (createFields.shouldShow('fullName')) {
                    createFields.validateField('fullName', () =>
                      validateFullName(fullName),
                    )
                  }
                }}
              />
              <FieldError
                id="create-fullname-error"
                message={createFields.showError('fullName')}
              />
            </label>
            <label
              className={`admin-field${createFields.showError('password') ? ' is-invalid' : ''}`}
            >
              <span>كلمة المرور</span>
              <input
                type="password"
                autoComplete="new-password"
                aria-invalid={Boolean(createFields.showError('password'))}
                aria-describedby={
                  createFields.showError('password')
                    ? 'create-password-error'
                    : undefined
                }
                value={createForm.password}
                onBlur={() =>
                  createFields.onBlur('password', () =>
                    validatePassword(createForm.password),
                  )
                }
                onChange={(e) => {
                  const password = e.target.value
                  setCreateForm((f) => ({ ...f, password }))
                  if (createFields.shouldShow('password')) {
                    createFields.validateField('password', () =>
                      validatePassword(password),
                    )
                  }
                }}
              />
              <FieldError
                id="create-password-error"
                message={createFields.showError('password')}
              />
            </label>
            <label className="admin-field">
              <span>الدور</span>
              <select
                value={createForm.jobTitle}
                onChange={(e) =>
                  setCreateForm((f) => ({
                    ...f,
                    jobTitle: e.target.value as AppRole,
                  }))
                }
              >
                {APP_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
              <p className="admin-field-hint">
                {ROLE_HINTS[createForm.jobTitle]}
              </p>
            </label>
            <label className="admin-check">
              <input
                type="checkbox"
                checked={createForm.mustChangePassword}
                onChange={(e) =>
                  setCreateForm((f) => ({
                    ...f,
                    mustChangePassword: e.target.checked,
                  }))
                }
              />
              <span>إجبار تغيير كلمة المرور عند أول دخول</span>
            </label>
          </div>
          <div className="admin-form-footer">
            <Button type="submit" disabled={busy || !createFormValid}>
              {busy ? 'جاري الحفظ…' : 'إنشاء الحساب'}
            </Button>
            <Button type="button" variant="muted" onClick={closeModal}>
              إلغاء
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={mode === 'edit' && Boolean(selected)}
        onClose={closeModal}
        title="تعديل المستخدم"
        subtitle={selected ? `${selected.fullName} · ${selected.username}` : ''}
        wide
      >
        <form className="admin-form" onSubmit={(e) => void onEdit(e)}>
          {formError ? <div className="admin-error">{formError}</div> : null}
          <div className="admin-form-grid">
            <label
              className={`admin-field full${editFields.showError('fullName') ? ' is-invalid' : ''}`}
            >
              <span>الاسم الكامل</span>
              <input
                aria-invalid={Boolean(editFields.showError('fullName'))}
                aria-describedby={
                  editFields.showError('fullName')
                    ? 'edit-fullname-error'
                    : undefined
                }
                value={editForm.fullName}
                onBlur={() =>
                  editFields.onBlur('fullName', () =>
                    validateFullName(editForm.fullName),
                  )
                }
                onChange={(e) => {
                  const fullName = e.target.value
                  setEditForm((f) => ({ ...f, fullName }))
                  if (editFields.shouldShow('fullName')) {
                    editFields.validateField('fullName', () =>
                      validateFullName(fullName),
                    )
                  }
                }}
              />
              <FieldError
                id="edit-fullname-error"
                message={editFields.showError('fullName')}
              />
            </label>
            <label
              className={`admin-field${editFields.showError('email') ? ' is-invalid' : ''}`}
            >
              <span>البريد الإلكتروني</span>
              <input
                type="email"
                aria-invalid={Boolean(editFields.showError('email'))}
                aria-describedby={
                  editFields.showError('email') ? 'edit-email-error' : undefined
                }
                value={editForm.email}
                onBlur={() =>
                  editFields.onBlur('email', () => validateEmail(editForm.email))
                }
                onChange={(e) => {
                  const email = e.target.value
                  setEditForm((f) => ({ ...f, email }))
                  if (editFields.shouldShow('email')) {
                    editFields.validateField('email', () => validateEmail(email))
                  }
                }}
              />
              <FieldError
                id="edit-email-error"
                message={editFields.showError('email')}
              />
            </label>
            <label className="admin-field">
              <span>الدور</span>
              <select
                value={editForm.jobTitle}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    jobTitle: e.target.value as AppRole,
                  }))
                }
              >
                {APP_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
              <p className="admin-field-hint">{ROLE_HINTS[editForm.jobTitle]}</p>
            </label>
            <label className="admin-check">
              <input
                type="checkbox"
                checked={editForm.isActive}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, isActive: e.target.checked }))
                }
              />
              <span>الحساب نشط ويمكنه تسجيل الدخول</span>
            </label>
          </div>
          <div className="admin-form-footer">
            <Button type="submit" disabled={busy || !editFormValid}>
              {busy ? 'جاري الحفظ…' : 'حفظ التعديلات'}
            </Button>
            <Button type="button" variant="muted" onClick={closeModal}>
              إلغاء
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={mode === 'password' && Boolean(selected)}
        onClose={closeModal}
        title="إعادة تعيين كلمة المرور"
        subtitle={selected ? selected.username : ''}
        wide
      >
        <form className="admin-form" onSubmit={(e) => void onResetPassword(e)}>
          {formError ? <div className="admin-error">{formError}</div> : null}
          <div className="admin-form-grid">
            <label
              className={`admin-field full${passwordFields.showError('newPassword') ? ' is-invalid' : ''}`}
            >
              <span>كلمة المرور الجديدة</span>
              <input
                type="password"
                autoComplete="new-password"
                aria-invalid={Boolean(passwordFields.showError('newPassword'))}
                aria-describedby={
                  passwordFields.showError('newPassword')
                    ? 'password-reset-error'
                    : undefined
                }
                value={passwordForm.newPassword}
                onBlur={() =>
                  passwordFields.onBlur('newPassword', () =>
                    validatePassword(passwordForm.newPassword),
                  )
                }
                onChange={(e) => {
                  const newPassword = e.target.value
                  setPasswordForm((f) => ({ ...f, newPassword }))
                  if (passwordFields.shouldShow('newPassword')) {
                    passwordFields.validateField('newPassword', () =>
                      validatePassword(newPassword),
                    )
                  }
                }}
              />
              <FieldError
                id="password-reset-error"
                message={passwordFields.showError('newPassword')}
              />
            </label>
            <label className="admin-check">
              <input
                type="checkbox"
                checked={passwordForm.mustChangePassword}
                onChange={(e) =>
                  setPasswordForm((f) => ({
                    ...f,
                    mustChangePassword: e.target.checked,
                  }))
                }
              />
              <span>إجبار التغيير عند الدخول التالي</span>
            </label>
          </div>
          <div className="admin-form-footer">
            <Button type="submit" disabled={busy || !passwordFormValid}>
              {busy ? 'جاري الحفظ…' : 'تعيين كلمة المرور'}
            </Button>
            <Button type="button" variant="muted" onClick={closeModal}>
              إلغاء
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
