import { forwardRef } from 'react'

const Textarea = forwardRef(function Textarea(
  { label, error, hint, id, className = '', rows = 4, required, ...props },
  ref,
) {
  const textareaId = id || props.name
  return (
    <div className={className}>
      {label ? (
        <label htmlFor={textareaId} className="label">
          {label}
          {required ? <span className="ml-0.5 text-danger">*</span> : null}
        </label>
      ) : null}
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${textareaId}-error` : hint ? `${textareaId}-hint` : undefined}
        className={`input resize-y ${error ? 'input-error' : ''}`}
        {...props}
      />
      {error ? (
        <p id={`${textareaId}-error`} className="field-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${textareaId}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  )
})

export default Textarea
