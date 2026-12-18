import { toast } from 'sonner'

const base = {
  duration: 3800,
  style: {
    borderRadius: '12px',
  },
}

export const notify = {
  success: (message, description) => toast.success(message, { ...base, description }),
  error: (message, description) => toast.error(message, { ...base, description }),
  info: (message, description) => toast.info(message, { ...base, description }),
  warning: (message, description) => toast.warning(message, { ...base, description }),
  loading: (message) => toast.loading(message, base),
  dismiss: (id) => toast.dismiss(id),
  custom: (message) => toast(message, base),
}

export default function ToastHost() {
  return null
}
