import { Check, Download, Eye, X } from 'lucide-react'
import { formatDate, INR } from '../../utils/format'
import { StatusBadge } from '../common/Badge'
import Tooltip from '../common/Tooltip'

export default function PaymentTable({ payments = [], perspective = 'owner', onView, onApprove, onReject, onReceipt }) {
  return (
    <div className="table-shell">
      <table className="data-table">
        <thead>
          <tr>
            <th>Period</th>
            <th>Property</th>
            {perspective === 'owner' ? <th>Tenant</th> : null}
            <th>Amount</th>
            <th>Due date</th>
            <th>Method / reference</th>
            <th>Status</th>
            <th className="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {payments.map((payment) => (
            <tr key={payment.id}>
              <td>
                <p className="font-semibold text-ink">{payment.period}</p>
                <p className="mt-0.5 text-[10.5px] text-muted">{payment.type}</p>
              </td>
              <td>
                <p className="max-w-[190px] truncate text-[12px] text-ink">{payment.property?.title || '—'}</p>
                <p className="mt-0.5 text-[10px] text-muted">{payment.property?.location?.city || ''}</p>
              </td>
              {perspective === 'owner' ? (
                <td>
                  <p className="text-[12px] font-medium text-ink">{payment.tenant?.name || '—'}</p>
                  <p className="mt-0.5 text-[10px] text-muted">{payment.tenant?.phone || ''}</p>
                </td>
              ) : null}
              <td className="font-semibold text-ink">{INR(payment.amount)}</td>
              <td className="whitespace-nowrap text-muted">{formatDate(payment.dueDate)}</td>
              <td>
                <p className="text-[11px] font-medium text-ink">{payment.method || '—'}</p>
                <p className="mt-0.5 max-w-[150px] truncate text-[10px] text-muted">{payment.transactionRef || 'No reference'}</p>
              </td>
              <td><StatusBadge status={payment.status} /></td>
              <td>
                <div className="flex items-center justify-end gap-0.5">
                  <Tooltip label="View payment">
                    <button type="button" onClick={() => onView?.(payment)} className="btn-icon h-8 w-8" aria-label="View payment details">
                      <Eye className="h-4 w-4" />
                    </button>
                  </Tooltip>
                  {perspective === 'owner' && payment.status === 'Verification Pending' ? (
                    <>
                      <Tooltip label="Approve payment">
                        <button type="button" onClick={() => onApprove?.(payment)} className="btn-icon h-8 w-8 text-success hover:bg-success-soft" aria-label="Approve payment">
                          <Check className="h-4 w-4" />
                        </button>
                      </Tooltip>
                      <Tooltip label="Reject payment">
                        <button type="button" onClick={() => onReject?.(payment)} className="btn-icon h-8 w-8 text-danger hover:bg-danger-soft" aria-label="Reject payment">
                          <X className="h-4 w-4" />
                        </button>
                      </Tooltip>
                    </>
                  ) : null}
                  {perspective === 'tenant' && payment.status === 'Paid' && onReceipt ? (
                    <Tooltip label="Download receipt">
                      <button type="button" onClick={() => onReceipt(payment)} className="btn-icon h-8 w-8" aria-label="Download receipt">
                        <Download className="h-4 w-4" />
                      </button>
                    </Tooltip>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
