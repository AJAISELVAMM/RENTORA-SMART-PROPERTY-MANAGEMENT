import { mockUsers } from './users'
import { mockProperties } from './properties'
import { mockEnquiries, mockReports } from './enquiries'
import { mockAgreements } from './agreements'
import { mockPayments } from './payments'
import { mockMaintenance } from './maintenance'
import { mockDocuments } from './documents'
import { mockNotifications } from './notifications'
import { mockStorage, mockStorageFiles } from './storage'
import { mockActivity } from './activity'

export {
  mockUsers,
  mockProperties,
  mockEnquiries,
  mockReports,
  mockAgreements,
  mockPayments,
  mockMaintenance,
  mockDocuments,
  mockNotifications,
  mockStorage,
  mockStorageFiles,
  mockActivity,
}

export const buildSeedDatabase = () => ({
  version: 3,
  users: structuredClone(mockUsers),
  properties: structuredClone(mockProperties),
  enquiries: structuredClone(mockEnquiries),
  reports: structuredClone(mockReports),
  agreements: structuredClone(mockAgreements),
  payments: structuredClone(mockPayments),
  maintenance: structuredClone(mockMaintenance),
  documents: structuredClone(mockDocuments),
  notifications: structuredClone(mockNotifications),
  storage: structuredClone(mockStorage),
  storageFiles: structuredClone(mockStorageFiles),
  activity: structuredClone(mockActivity),
})
