# API Documentation

All success responses use:
`{"success": true, "message": "...", "data": ..., "meta": null}`.
Errors use the same envelope with `success=false`.

Authentication uses `Authorization: Bearer <access-token>`.

|Method|URL|Role|Notes|
|---|---|---|---|
|POST|`/api/v1/auth/register`|Public|Register OWNER, TENANT, or BUYER|
|POST|`/api/v1/auth/login`|Public|Body: email, password|
|POST|`/api/v1/auth/refresh`|Refresh token|Rotate refresh token|
|POST|`/api/v1/auth/logout`|Authenticated|Revoke refresh token|
|GET|`/api/v1/auth/me`|Authenticated|Current user|
|POST|`/api/v1/auth/forgot-password`|Public|Generic anti-enumeration response|
|POST|`/api/v1/auth/reset-password`|Configured reset provider|Not available until reset delivery is configured|
|POST|`/api/v1/properties`|OWNER/ADMIN|Create property|
|GET|`/api/v1/properties`|Public|Approved available listings; purpose/city/category/bedroom/furnishing/price filters|
|GET|`/api/v1/properties/{id}`|Public|Approved property|
|PUT/DELETE|`/api/v1/properties/{id}`|Owner/Admin|Ownership enforced|
|GET|`/api/v1/properties/my-properties`|Owner/Admin|Owned properties|
|POST|`/api/v1/properties/{id}/submit-for-approval`|Owner/Admin|Submit pending listing|
|POST|`/api/v1/admin/properties/{id}/approve`|ADMIN|Approval audit|
|POST|`/api/v1/admin/properties/{id}/reject`|ADMIN|Reason optional|
|GET/POST|`/api/v1/locations/geocode`|Public|Query q; Nominatim search results are cached and rate-limited to one upstream request per second|
|GET/POST|`/api/v1/locations/reverse-geocode`|Public|Query lat/lon; Nominatim; cached and rate-limited|
|PUT|`/api/v1/locations/property/{id}`|Owner/Admin|Validated GPS location|
|POST|`/api/v1/enquiries`|TENANT/BUYER|RENT requires adult_count, child_count, occupancy_type, expected_move_in_date, and additional_requirements; total_members is server-calculated and maximum_occupancy is enforced|
|GET/PUT|`/api/v1/enquiries/{id}`|Tenant/own enquiry; Owner/owned property|Tenant updates are limited to rental occupancy details; owner status updates notify the tenant|
|POST|`/api/v1/rentals`|Owner|Create tenant contract|
|GET|`/api/v1/rentals/my-rentals`|Owner/Tenant|Own contracts|
|POST|`/api/v1/rentals/{id}/terminate`|Owner|Release property|
|POST|`/api/v1/agreements`|Owner|Create agreement|
|POST|`/api/v1/agreements/{id}/upload`|Owner|PDF <=10 MB|
|POST|`/api/v1/agreements/{id}/send|accept|reject|request-changes`|Owner/Tenant|Agreement workflow|
|POST|`/api/v1/agreements/{id}/upload-signed-copy`|Owner/Tenant|Uploaded copy is not asserted as a valid e-signature|
|POST|`/api/v1/payments/submit`|Tenant|UPI/cash/other external payment|
|POST|`/api/v1/payments/{id}/proof`|Payment tenant|Private Supabase Storage upload; JPEG/PNG/WEBP/PDF, max 5 MB|
|GET|`/api/v1/payments/{id}/proof`|Payment owner/tenant/admin|Five-minute signed URL for the private proof|
|PUT|`/api/v1/payments/upi-settings`|OWNER|Save registered UPI ID; no PIN, OTP, or banking password is accepted|
|POST|`/api/v1/payments/upi-qr`|OWNER|Private QR image upload; requires configured Supabase Storage|
|GET|`/api/v1/payments/upi-details/{property_id}`|Active tenant/property owner/admin|UPI ID and short-lived QR URL; tenant requires an active contract|
|GET|`/api/v1/payments/my-payments`|Tenant|Own payments|
|GET|`/api/v1/payments/owner-payments`|Owner/Admin|Owner verification queue|
|POST|`/api/v1/payments/{id}/approve|reject`|Owner/Admin|Verification and audit|
|GET|`/api/v1/payments/{id}/receipt`|Owner/Tenant/Admin|Application-generated acknowledgement|
|GET|`/api/v1/payments/{id}/receipt.pdf`|Owner/Tenant/Admin|Download PDF only after owner approval|
|GET|`/api/v1/payments/summary`|Owner/Tenant/Admin|Monthly rent, collected this month, pending, and overdue totals|
|POST|`/api/v1/maintenance`|Tenant/Owner|Submit complaint|
|GET|`/api/v1/maintenance`|Role authorized|Own or managed requests|
|POST|`/api/v1/maintenance/{id}/assign|update-status|upload-image|add-expense`|Owner/party|Maintenance workflow|
|POST|`/api/v1/documents/upload`|Authenticated|Private PDF <=10 MB|
|GET/DELETE|`/api/v1/documents/{id}`|Document owner|Sensitive access enforced|
|GET|`/api/v1/storage/*`|ADMIN|Quota and storage metadata|
|GET|`/api/v1/notifications*`|Authenticated|In-app and device registration|
|GET|`/api/v1/analytics/*`|Role scoped|Owner, tenant, buyer, and admin analytics|
|POST|`/api/v1/ai/*`|Authenticated|Informational optional AI interfaces|
|GET|`/api/v1/admin/*`|ADMIN|Administration and audit|

Validation errors return HTTP 422. Authorization errors return 403. Authentication errors return 401.

Rental occupancy and owner UPI fields are added by Alembic revision `0003` (`alembic upgrade head`). Existing records remain valid because the new columns are nullable. Payment proof and owner QR uploads require a private Supabase Storage bucket configured with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET`.
