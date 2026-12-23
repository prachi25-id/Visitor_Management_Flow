import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  boolean,
  json,
  date,
  index,
} from 'drizzle-orm/pg-core';

// ==================== Users Table ====================
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    username: text('username').notNull().unique(),
    password: text('password').notNull(),
    name: text('name').notNull(),
    email: text('email'),
    role: text('role').notNull(), // admin, receptionist, security, employee, visitor
    status: text('status').notNull().default('active'), // active, inactive
    employeeId: text('employee_id'),
    department: text('department'),
    phone: text('phone'),
    mustChangePassword: boolean('must_change_password').notNull().default(true),
    passwordChangedAt: timestamp('password_changed_at'),
    passwordExpiresAt: timestamp('password_expires_at'),
    lastPasswordChangeBy: text('last_password_change_by'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('users_role_idx').on(table.role),
    index('users_status_idx').on(table.status),
  ]
);

// ==================== Password History Table ====================
export const passwordHistory = pgTable('password_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  changedAt: timestamp('changed_at').notNull().defaultNow(),
  changedBy: text('changed_by').notNull(),
  changeType: text('change_type').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// ==================== Password Policy Table ====================
export const passwordPolicy = pgTable('password_policy', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().default('default'),
  minLength: integer('min_length').notNull().default(8),
  requireUppercase: boolean('require_uppercase').notNull().default(true),
  requireLowercase: boolean('require_lowercase').notNull().default(true),
  requireNumber: boolean('require_number').notNull().default(true),
  requireSpecialChar: boolean('require_special_char').notNull().default(true),
  specialChars: text('special_chars').default('!@#$%^&*()_+-=[]{}|;:,.<>?'),
  maxPasswordAge: integer('max_password_age').default(90),
  passwordExpiryWarningDays: integer('password_expiry_warning_days').default(7),
  passwordHistoryCount: integer('password_history_count').default(5),
  defaultPassword: text('default_password').default('123456'),
  forceChangeOnFirstLogin: boolean('force_change_on_first_login').notNull().default(true),
  maxLoginAttempts: integer('max_login_attempts').default(5),
  lockoutDuration: integer('lockout_duration').default(30),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ==================== System Settings Table ====================
export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ==================== Long-term Vehicles & Personnel ====================
export const longTermVehicles = pgTable('long_term_vehicles', {
  id: serial('id').primaryKey(),
  longTermCode: text('long_term_code').unique(),
  entryType: text('entry_type').notNull().default('vehicle'),
  licensePlate: text('license_plate'),
  vehicleModel: text('vehicle_model'),
  driverName: text('driver_name'),
  driverPhone: text('driver_phone'),
  company: text('company'),
  validFrom: timestamp('valid_from').notNull(),
  validTo: timestamp('valid_to').notNull(),
  status: text('status').notNull().default('active'),
  allowedAreas: text('allowed_areas'),
  notes: text('notes'),
  createdBy: text('created_by'),
  visitorType: text('visitor_type'),
  personName: text('person_name'),
  personIdCard: text('person_id_card'),
  personPhone: text('person_phone'),
  isOnSite: boolean('is_on_site').notNull().default(false),
  lastVisitRecordId: integer('last_visit_record_id'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ==================== Visitors Base Table ====================
export const visitors = pgTable(
  'visitors',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    idCard: text('id_card'),
    phone: text('phone').notNull(),
    email: text('email'),
    company: text('company'),
    department: text('department'),
    visitPurpose: text('visit_purpose').notNull(),
    visitObject: text('visit_object').notNull(),
    visitObjectPhone: text('visit_object_phone'),
    visitDate: timestamp('visit_date').notNull(),
    status: text('status').notNull().default('PENDING_APPROVAL'),
    isBlacklisted: boolean('is_blacklisted').notNull().default(false),
    phoneVerified: boolean('phone_verified').notNull().default(false),
    photoData: text('photo_data'),
    notes: text('notes'),
    visitorType: text('visitor_type'),
    visitorCategory: text('visitor_category'),
    totalVisitors: integer('total_visitors').notNull().default(1),
    vehicleInfo: json('vehicle_info').$type<
      Array<{
        licensePlate: string;
        vehicleModel: string;
        vehicleType: string;
      }>
    >(),
    entourageInfo: json('entourage_info').$type<
      Array<{
        name: string;
        phone: string;
        vehicleIds: number[];
        licensePlate: string;
      }>
    >(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('visitors_phone_idx').on(table.phone),
    index('visitors_status_idx').on(table.status),
  ]
);

// ==================== Appointments / Visitor Registrations Table ====================
export const appointments = pgTable(
  'appointments',
  {
    id: serial('id').primaryKey(),
    visitorCode: text('visitor_code').unique(),
    visitorId: integer('visitor_id'),
    visitorName: text('visitor_name').notNull(),
    visitorIdCard: text('visitor_id_card').notNull(),
    visitorPhone: text('visitor_phone').notNull(),
    visitorEmail: text('visitor_email'),
    visitorCount: integer('visitor_count').notNull().default(1),
    visitorType: text('visitor_type').notNull(),
    visitorCategory: text('visitor_category').notNull(),
    company: text('company'),
    department: text('department'),
    visitObject: text('visit_object').notNull(),
    visitObjectPhone: text('visit_object_phone'),
    visitPurpose: text('visit_purpose').notNull(),
    appointmentDate: timestamp('appointment_date').notNull(),
    appointmentTime: text('appointment_time').notNull(),
    expectedArrivalAt: timestamp('expected_arrival_at'),
    needMeal: boolean('need_meal').notNull().default(false),
    status: text('status').notNull().default('PENDING_APPROVAL'),
    applicantId: text('applicant_id').notNull(),
    applicantName: text('applicant_name').notNull(),
    createdBy: text('created_by').notNull().default('visitor'),
    // Receptionist / Host approval metadata
    deptApproverId: text('dept_approver_id'),
    deptApproverName: text('dept_approver_name'),
    deptApprovalTime: timestamp('dept_approval_time'),
    deptApprovalNotes: text('dept_approval_notes'),
    approvedByUserId: integer('approved_by_user_id'),
    approvedByRole: text('approved_by_role'),
    rejectionReason: text('rejection_reason'),
    secretOfficeApproverId: text('secret_office_approver_id'),
    secretOfficeApproverName: text('secret_office_approver_name'),
    secretOfficeApprovalTime: timestamp('secret_office_approval_time'),
    secretOfficeApprovalNotes: text('secret_office_approval_notes'),
    authorizedBy: text('authorized_by'),
    authorizedTime: timestamp('authorized_time'),
    // OTP & Identity metadata
    phoneVerified: boolean('phone_verified').notNull().default(false),
    phoneVerifiedAt: timestamp('phone_verified_at'),
    visitorPhoto: text('visitor_photo'),
    idProofType: text('id_proof_type'),
    statusLookupTokenHash: text('status_lookup_token_hash'),
    // Delivery/Logistics fields (retained for compatibility)
    vehicleHeight: text('vehicle_height'),
    vehicleLength: text('vehicle_length'),
    loadingDocs: text('loading_docs'),
    cargoVolume: text('cargo_volume'),
    deliveryPhoto: text('delivery_photo'),
    notes: text('notes'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('appointments_status_idx').on(table.status),
    index('appointments_phone_idx').on(table.visitorPhone),
    index('appointments_date_idx').on(table.appointmentDate),
  ]
);

// ==================== OTP Verifications Table (No raw OTP stored) ====================
export const otpVerifications = pgTable(
  'otp_verifications',
  {
    id: serial('id').primaryKey(),
    phoneE164: text('phone_e164').notNull(),
    provider: text('provider').notNull().default('twilio'),
    verificationSid: text('verification_sid'),
    status: text('status').notNull().default('pending'), // pending, approved, expired, failed, consumed
    sendAttempts: integer('send_attempts').notNull().default(1),
    verifyAttempts: integer('verify_attempts').notNull().default(0),
    lastSentAt: timestamp('last_sent_at').notNull().defaultNow(),
    verifiedAt: timestamp('verified_at'),
    consumedAt: timestamp('consumed_at'),
    verificationTokenHash: text('verification_token_hash'),
    expiresAt: timestamp('expires_at').notNull(),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('otp_phone_idx').on(table.phoneE164),
    index('otp_status_idx').on(table.status),
    index('otp_token_hash_idx').on(table.verificationTokenHash),
  ]
);

// ==================== QR Visitor Passes Table ====================
export const qrPasses = pgTable(
  'qr_passes',
  {
    id: serial('id').primaryKey(),
    passCode: text('pass_code').notNull().unique(),
    appointmentId: integer('appointment_id')
      .notNull()
      .references(() => appointments.id),
    visitorId: integer('visitor_id'),
    tokenHash: text('token_hash').notNull().unique(),
    encryptedToken: text('encrypted_token').notNull(),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE, USED, EXPIRED, REVOKED
    issuedByUserId: integer('issued_by_user_id'),
    issuedByName: text('issued_by_name'),
    issuedAt: timestamp('issued_at').notNull().defaultNow(),
    validFrom: timestamp('valid_from').notNull().defaultNow(),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    usedByGuardId: integer('used_by_guard_id'),
    visitRecordId: integer('visit_record_id'),
    revokedReason: text('revoked_reason'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('qr_passes_appointment_idx').on(table.appointmentId),
    index('qr_passes_status_idx').on(table.status),
  ]
);

// ==================== Blacklist Table ====================
export const blacklist = pgTable('blacklist', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  idCard: text('id_card').notNull().unique(),
  phone: text('phone'),
  reason: text('reason').notNull(),
  blacklistedBy: text('blacklisted_by').notNull(),
  isPermanent: boolean('is_permanent').notNull().default(false),
  expiryDate: timestamp('expiry_date'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ==================== Vehicles Table ====================
export const vehicles = pgTable('vehicles', {
  id: serial('id').primaryKey(),
  appointmentId: integer('appointment_id').notNull(),
  licensePlate: text('license_plate').notNull(),
  vehicleModel: text('vehicle_model'),
  vehicleType: text('vehicle_type').notNull(),
  vehiclePassColor: text('vehicle_pass_color').notNull(),
  passNumber: text('pass_number').notNull(),
  followerName: text('follower_name'),
  followerPhone: text('follower_phone'),
  status: text('status').notNull().default('pending'),
  entryTime: timestamp('entry_time'),
  exitTime: timestamp('exit_time'),
  isChecked: boolean('is_checked').notNull().default(false),
  checkNotes: text('check_notes'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ==================== Visit Records (Check-in / Check-out) ====================
export const visitRecords = pgTable(
  'visit_records',
  {
    id: serial('id').primaryKey(),
    visitorId: integer('visitor_id').notNull(),
    visitorName: text('visitor_name').notNull(),
    visitorIdCard: text('visitor_id_card').notNull(),
    visitorPhone: text('visitor_phone').notNull(),
    appointmentId: integer('appointment_id'),
    longTermVehicleId: integer('long_term_vehicle_id'),
    qrPassId: integer('qr_pass_id'),
    visitorType: text('visitor_type').notNull(),
    visitorCategory: text('visitor_category').notNull(),
    visitObject: text('visit_object').notNull(),
    visitPurpose: text('visit_purpose').notNull(),
    passNumber: text('pass_number').notNull(),
    passColor: text('pass_color').notNull(),
    checkInTime: timestamp('check_in_time').notNull(),
    checkOutTime: timestamp('check_out_time'),
    checkedInByUserId: integer('checked_in_by_user_id'),
    checkedInByName: text('checked_in_by_name'),
    checkedOutByUserId: integer('checked_out_by_user_id'),
    checkedOutByName: text('checked_out_by_name'),
    visitStatus: text('visit_status').notNull().default('visiting'), // visiting, completed
    riskLevel: text('risk_level').notNull().default('green'),
    notes: text('notes'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('visit_records_appointment_idx').on(table.appointmentId),
    index('visit_records_status_idx').on(table.visitStatus),
  ]
);

// ==================== Audit Logs Table ====================
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id'),
    actorUsername: text('actor_username'),
    actorRole: text('actor_role'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    details: json('details').$type<Record<string, unknown>>(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    index('audit_logs_action_idx').on(table.action),
    index('audit_logs_created_idx').on(table.createdAt),
  ]
);

// ==================== Safety Equipment Table ====================
export const safetyEquipment = pgTable('safety_equipment', {
  id: serial('id').primaryKey(),
  visitRecordId: integer('visit_record_id').notNull(),
  equipmentType: text('equipment_type').notNull(),
  equipmentName: text('equipment_name').notNull(),
  serialNumber: text('serial_number'),
  issueTime: timestamp('issue_time').notNull(),
  returnTime: timestamp('return_time'),
  status: text('status').notNull().default('issued'),
  notes: text('notes'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ==================== Host Contacts Directory Table ====================
export const hostContacts = pgTable('host_contacts', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  department: text('department').notNull(),
  phone: text('phone'),
  email: text('email'),
  position: text('position'),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ==================== Receipts Table ====================
export const receipts = pgTable('receipts', {
  id: serial('id').primaryKey(),
  visitRecordId: integer('visit_record_id').notNull(),
  receiptType: text('receipt_type').notNull(),
  receiptNumber: text('receipt_number').notNull(),
  visitorName: text('visitor_name').notNull(),
  visitorIdCard: text('visitor_id_card').notNull(),
  visitObject: text('visit_object').notNull(),
  signatoryId: text('signatory_id').notNull(),
  signatoryName: text('signatory_name').notNull(),
  signTime: timestamp('sign_time'),
  signatoryDepartment: text('signatory_department'),
  notes: text('notes'),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ==================== Visitor Code Sequence Table ====================
export const visitorCodeSequences = pgTable('visitor_code_sequences', {
  date: date('date').primaryKey(),
  lastSeq: integer('last_seq').notNull().default(0),
});

// ==================== Enums & Config ====================
export const VISITOR_CATEGORY = {
  BUSINESS: 'business',
  AFFAIRS: 'affairs',
  SPECIAL: 'special',
} as const;

export const VISITOR_TYPE = {
  CUSTOMER: 'customer',
  SUPPLIER: 'supplier',
  APPLICANT: 'applicant',
  DELIVERY: 'delivery',
  GOVERNMENT: 'government',
  VISIT: 'visit',
} as const;

export const PASS_COLOR = {
  GREEN: 'green',
  YELLOW: 'yellow',
  RED: 'red',
} as const;

export const USER_ROLE = {
  ADMIN: 'admin',
  RECEPTIONIST: 'receptionist',
  SECURITY: 'security',
  VISITOR: 'visitor',
  EMPLOYEE: 'employee',
} as const;

export const APPOINTMENT_STATUS = {
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CHECKED_IN: 'CHECKED_IN',
  CHECKED_OUT: 'CHECKED_OUT',
  CANCELLED: 'CANCELLED',
} as const;

export const SYSTEM_SETTING_KEYS = {
  AUTO_APPROVE: 'auto_approve',
  REVIEW_ENABLED: 'review_enabled',
  QR_PASS_EXPIRY_HOURS: 'qr_pass_expiry_hours',
  DATA_RETENTION_DAYS: 'data_retention_days',
  OTP_PROVIDER: 'otp_provider',
} as const;

export const VISITOR_TYPE_CONFIG: Record<
  string,
  {
    category: string;
    passColor: string;
    allowVehicle: boolean;
    vehiclePassColor?: string;
    allowedAreas: string[];
    needSafetyEquipment: boolean;
  }
> = {
  [VISITOR_TYPE.CUSTOMER]: {
    category: VISITOR_CATEGORY.BUSINESS,
    passColor: PASS_COLOR.GREEN,
    allowVehicle: true,
    vehiclePassColor: PASS_COLOR.GREEN,
    allowedAreas: ['customer_parking', 'meeting_room', 'showroom', 'designated_area'],
    needSafetyEquipment: false,
  },
  [VISITOR_TYPE.SUPPLIER]: {
    category: VISITOR_CATEGORY.AFFAIRS,
    passColor: PASS_COLOR.RED,
    allowVehicle: true,
    vehiclePassColor: PASS_COLOR.RED,
    allowedAreas: ['visitor_parking', 'meeting_room', 'designated_area'],
    needSafetyEquipment: false,
  },
  [VISITOR_TYPE.APPLICANT]: {
    category: VISITOR_CATEGORY.AFFAIRS,
    passColor: PASS_COLOR.RED,
    allowVehicle: false,
    allowedAreas: ['interview_room', 'waiting_area'],
    needSafetyEquipment: false,
  },
  [VISITOR_TYPE.DELIVERY]: {
    category: VISITOR_CATEGORY.AFFAIRS,
    passColor: PASS_COLOR.RED,
    allowVehicle: true,
    vehiclePassColor: PASS_COLOR.RED,
    allowedAreas: ['receiving_area', 'unloading_area', 'designated_area'],
    needSafetyEquipment: true,
  },
  [VISITOR_TYPE.GOVERNMENT]: {
    category: VISITOR_CATEGORY.AFFAIRS,
    passColor: PASS_COLOR.YELLOW,
    allowVehicle: true,
    vehiclePassColor: PASS_COLOR.YELLOW,
    allowedAreas: ['visitor_parking', 'meeting_room'],
    needSafetyEquipment: false,
  },
  [VISITOR_TYPE.VISIT]: {
    category: VISITOR_CATEGORY.SPECIAL,
    passColor: PASS_COLOR.YELLOW,
    allowVehicle: false,
    allowedAreas: ['designated_area'],
    needSafetyEquipment: false,
  },
};
