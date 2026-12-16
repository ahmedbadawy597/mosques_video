import { useCallback, useState } from 'react'

type ErrorMap<K extends string> = Partial<Record<K, string>>

export function useFormErrors<K extends string>(fieldKeys: readonly K[]) {
  const [errors, setErrors] = useState<ErrorMap<K>>({})
  const [touched, setTouched] = useState<Partial<Record<K, boolean>>>({})
  const [submitted, setSubmitted] = useState(false)

  const reset = useCallback(() => {
    setErrors({})
    setTouched({})
    setSubmitted(false)
  }, [])

  const touch = useCallback((key: K) => {
    setTouched((prev) => ({ ...prev, [key]: true }))
  }, [])

  const setFieldError = useCallback((key: K, message: string | null) => {
    setErrors((prev) => {
      if (!message) {
        if (!(key in prev)) return prev
        const next = { ...prev }
        delete next[key]
        return next
      }
      return { ...prev, [key]: message }
    })
  }, [])

  const validateField = useCallback(
    (key: K, validate: () => string | null) => {
      const message = validate()
      setFieldError(key, message)
      return message
    },
    [setFieldError],
  )

  const onBlur = useCallback(
    (key: K, validate: () => string | null) => {
      touch(key)
      validateField(key, validate)
    },
    [touch, validateField],
  )

  const showError = useCallback(
    (key: K): string | undefined => {
      if (!touched[key] && !submitted) return undefined
      return errors[key]
    },
    [errors, touched, submitted],
  )

  const validateAll = useCallback(
    (checks: Record<K, () => string | null>) => {
      setSubmitted(true)
      const allTouched = Object.fromEntries(
        fieldKeys.map((k) => [k, true]),
      ) as Partial<Record<K, boolean>>
      setTouched((prev) => ({ ...prev, ...allTouched }))

      const next: ErrorMap<K> = {}
      for (const key of fieldKeys) {
        const msg = checks[key]?.() ?? null
        if (msg) next[key] = msg
      }
      setErrors(next)
      return Object.keys(next).length === 0
    },
    [fieldKeys],
  )

  const hasVisibleErrors = Object.keys(errors).length > 0

  const shouldShow = useCallback(
    (key: K) => Boolean(touched[key] || submitted),
    [touched, submitted],
  )

  return {
    errors,
    touched,
    submitted,
    reset,
    touch,
    setFieldError,
    validateField,
    onBlur,
    showError,
    shouldShow,
    validateAll,
    hasVisibleErrors,
  }
}