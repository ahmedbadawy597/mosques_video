import {
  GOVERNORATE_ENTRIES,
  formatGovernorateOption,
} from '@/constants/governorates'

interface GovernorateSelectProps {
  id?: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  /** Empty option label (filter vs create). */
  emptyLabel?: string
  /** Allow empty selection. */
  allowEmpty?: boolean
  className?: string
  'aria-label'?: string
}

/** Professional RTL governorate dropdown: code · name (from gov_code.xls). */
export function GovernorateSelect({
  id,
  value,
  onChange,
  disabled,
  emptyLabel = 'جميع المحافظات',
  allowEmpty = true,
  className = 'select',
  'aria-label': ariaLabel = 'المحافظة',
}: GovernorateSelectProps) {
  return (
    <select
      id={id}
      className={className}
      value={value}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
    >
      {allowEmpty ? <option value="">{emptyLabel}</option> : null}
      {GOVERNORATE_ENTRIES.map((gov) => (
        <option key={gov.code} value={gov.name}>
          {formatGovernorateOption(gov)}
        </option>
      ))}
    </select>
  )
}
